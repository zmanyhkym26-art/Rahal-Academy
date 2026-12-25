import test from 'node:test';
import assert from 'node:assert/strict';
import {example,validate} from '../p2/events.mjs';
import {present,respond} from '../p2/learning.mjs';
import {advance,checksum,empty,rebuild} from '../p2/replay.mjs';
import {planDay} from '../p2/day.mjs';
import {challenge} from '../p2/checks.mjs';
import {planEvent,slotContext} from '../p2/schedule.mjs';

const at=d=>Date.UTC(2026,0,d,10);
function fixture(form=1) {
  const profile=example(), source=crypto.randomUUID(), rows=[], state=empty(profile.profileId);
  const save=e=>{rows.push(advance(state,e,source,null));return e;};
  const unit=[1,2,3].map(skill=>({...profile,skill}));
  const targets=[...unit,{...profile,track:'zh'}];
  for(const d of [1,2]) for(const t of targets) {
    const q=save(present({...t,slot:d*10+t.skill+(t.track==='zh'?5:0),item:d,family:d,situation:d},at(d)));
    save(respond(q,1,q.time));
  }
  const stock=(t,pool,n)=>({...t,pool,form,item:n,family:n,situation:n});
  const bank=[...targets.map(t=>stock(t,'review',4)),...unit.flatMap(t=>[5,8].map(n=>stock(t,'gate',n)))];
  const day=(d,opts={})=>planDay({profile,targets,bank,rows,now:at(d),gates:[unit],...opts});
  const plan=day(5,{chosen:'en'}).plan;
  assert.deepEqual(plan.tasks.map(a=>a[6]),['gate','gate','gate']);
  const finish=(slot,d)=>{
    const q=save(present(slotContext(plan,slot),at(d),'gate'));
    return save(respond(q,1,q.time));
  };
  const gate=d=>challenge(rows.map(r=>r.event),unit,bank,at(d));
  return {profile,unit,source,bank,state,rows,save,day,plan,finish,gate};
}

test('between gate items a short next day resumes the saved slot without reselection or deferral',()=>{
  const f=fixture(); f.save(f.plan); f.finish(1,5);
  assert.deepEqual(f.plan.deferrals,[0,1,0]);
  const next=f.day(6,{minutes:3,chosen:'zh'});
  assert.equal(next.plan?.eventId,f.plan.eventId);
  assert.deepEqual(next.plan,f.plan);
  assert.equal(next.reason,'resume');
  assert.equal(next.nextSlot,2);
  assert.equal(next.deferred,undefined);
  assert.deepEqual(f.day(6,{bank:[],gates:[]}),next);
  assert.equal(f.day(6,{writable:false}).plan,null);
  assert.deepEqual(rebuild(f.rows),f.state);
});

function replacement(f,d,kind='gate') {
  const tasks=f.unit.map(t=>({...t,kind,track:'zh'}));
  return planEvent(f.profile,at(d),10,{track:'zh',tasks},f.state);
}
// Supply a correct link so rebuild must enforce the same contract as a direct write.
function replayWith(f,event) {
  const row={event,sourceId:f.source,sourceSeq:f.rows.length+1,localSeq:f.rows.length+1,
    priorAttempt:null,reward:false,delivery:'local_only',previousSeal:f.state.head.seal};
  return rebuild([...f.rows,{...row,seal:checksum(row)}]);
}
const direct=(f,event)=>advance(structuredClone(f.state),event,f.source,null);
for(const write of [direct,replayWith]) test(`${write.name} rejects a new day's plan between gate items`,()=>{
  const f=fixture(); f.save(f.plan); f.finish(1,5);
  for(const kind of ['review','gate']) assert.throws(()=>write(f,replacement(f,6,kind)),/STALE_PLAN/);
});

function refused(f,event) {
  for(const write of [direct,replayWith]) assert.throws(()=>write(f,event),/STALE_PLAN/);
}
test('only the exact next reserved gate item can cross days; F then R/U earn their actual answer IDs',()=>{
  const f=fixture(); f.save(f.plan);
  refused(f,present(slotContext(f.plan,1),at(6),'gate')); // not started
  const F=f.finish(1,5), checkpoint=rebuild(f.rows);
  const r=slotContext(f.plan,2);
  for(const change of [{item:8},{slot:3},{family:8},{sessionId:crypto.randomUUID()},
    {planId:crypto.randomUUID()},{planVersion:2},{order:[1,2]}]) {
    refused(f,present({...r,...change},at(6),'gate'));
  }
  refused(f,present(r,at(4),'gate'));
  const R=f.finish(2,6);
  assert.equal(f.day(6,{minutes:3}).nextSlot,3);
  refused(f,present(slotContext(f.plan,3),at(5),'gate'));
  const U=f.finish(3,6);
  assert.deepEqual([F,R,U].map(a=>a.context.day),['2026-01-05','2026-01-06','2026-01-06']);
  assert.deepEqual(rebuild(f.rows,f.state.head,checkpoint),f.state);
  const stamp=f.gate(6).stamp;
  assert.deepEqual(stamp?.evidence,[F.eventId,R.eventId,U.eventId]);
  assert.equal(stamp.at,at(6));
  const review=fixture(), p=review.save(replacement(review,5,'review'));
  const q=review.save(present(slotContext(p,1),at(5))); review.save(respond(q,1,q.time));
  refused(review,present(slotContext(p,2),at(6)));
});

test('the finishing learning day belongs to the resumed gate, even on another track',()=>{
  const f=fixture(); f.save(f.plan); f.finish(1,5); f.finish(2,6); f.finish(3,6);
  refused(f,replacement(f,6));
  assert.equal(f.day(6,{chosen:'zh'}).plan?.eventId,f.plan.eventId);
  assert.equal(f.day(5).reason,'clock');
  f.save(replacement(f,7,'review'));
  assert.deepEqual(rebuild(f.rows),f.state);
});

test('a stale F answer earns nothing across midnight but does not discard fresh R/U evidence',()=>{
  const f=fixture(); f.save(f.plan);
  const q=f.save(present(slotContext(f.plan,1),at(5),'gate'));
  assert.deepEqual(f.day(6,{minutes:3}).resume,q);
  f.save(respond(q,1,at(6)));
  f.finish(2,6); f.finish(3,6);
  assert.deepEqual(rebuild(f.rows),f.state);
  assert.equal(f.gate(6).stamp,null);
  assert.equal(f.gate(6).reason,'daily-limit');
  assert.deepEqual(f.gate(7).items.map(b=>[b.skill,b.item]),[[1,8]]);
});

test('seven days expires F credit, not the pinned stock or the two remaining slots',()=>{
  const f=fixture(); f.save(f.plan); f.finish(1,5);
  assert.deepEqual(f.gate(12).items.map(b=>[b.skill,b.item]),[[2,5],[3,5]]);
  f.finish(2,12); f.finish(3,12);
  assert.equal(f.gate(12).stamp,null);
  assert.deepEqual(f.gate(13).items.map(b=>[b.skill,b.item]),[[1,8]]);
  assert.deepEqual(rebuild(f.rows),f.state);
});

test('form 2 survives daily selection, serialization, replay and the cross-day stamp',()=>{
  const f=fixture(2); f.save(f.plan);
  const F=f.finish(1,5), R=f.finish(2,6), U=f.finish(3,6);
  assert.deepEqual(f.gate(6).stamp?.evidence,[F.eventId,R.eventId,U.eventId]);
  assert.equal(f.gate(6).stamp.at,U.time);
  assert.deepEqual([F,R,U].map(a=>a.context.form),[2,2,2]);
  assert.deepEqual(rebuild(f.rows).plan.tasks.map(a=>a[10]),[2,2,2]);
});

test('neither direct nor resealed writes may downgrade a pinned form to 1',()=>{
  const f=fixture(2); f.save(f.plan); f.finish(1,5);
  const r=slotContext(f.plan,2);
  refused(f,present({...r,form:1},at(6),'gate'));
  refused(f,present({...r,form:3},at(6),'gate'));
});

test('only legacy ten-field tasks imply form 1; explicit forms must be positive safe integers',()=>{
  const f=fixture();
  const legacy={...f.plan,tasks:f.plan.tasks.map(a=>a.slice(0,10))};
  const withForm=(...extra)=>({...legacy,tasks:legacy.tasks.map(a=>[...a,...extra])});
  assert.equal(slotContext(withForm(7),1).form,7);
  for(const form of [0,-1,1.5,Number.MAX_SAFE_INTEGER+1,'2',null,undefined]) {
    assert.throws(()=>validate(withForm(form)),/Invalid P2 contract/);
    assert.throws(()=>replayWith(f,withForm(form)),/Invalid P2 contract/);
    const tasks=[{...f.profile,kind:'gate',form}];
    assert.throws(()=>planEvent(f.profile,at(5),10,{tasks},f.state),/Invalid P2 contract/);
  }
  assert.throws(()=>validate(withForm(2,3)),/Invalid P2 contract/);
  f.save(legacy);
  assert.equal(slotContext(legacy,1).form,1);
  refused(f,present({...slotContext(legacy,1),form:2},at(5),'gate'));
  for(const slot of [1,2,3]) {
    const q=f.save(present(slotContext(legacy,slot),at(5),'gate'));
    f.save(respond(q,1,q.time));
  }
  assert.deepEqual(rebuild(f.rows).plan,legacy);
  assert.equal(f.gate(5).stamp?.evidence.length,3);
});
