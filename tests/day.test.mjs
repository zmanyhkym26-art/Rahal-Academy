import test from 'node:test';
import assert from 'node:assert/strict';
import {example} from '../p2/events.mjs';
import {present,respond,help,card,DAY} from '../p2/learning.mjs';
import {empty,advance,rebuild} from '../p2/replay.mjs';
import {planEvent,slotContext} from '../p2/schedule.mjs';
const {planDay}=await import('../p2/day.mjs').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND') throw e;return {};});
const at=d=>Date.UTC(2026,0,d,10), source=crypto.randomUUID(), c=example();
function fixture() {
 const rows=[],state=empty(c.profileId);
 const save=e=>rows.push(advance(state,e,source,null));
 const learn=(d,skill,track='en')=>{
   const p=present({...c,skill,track,slot:100*d+skill+(track==='zh'?50:0),item:d,family:d,situation:d},at(d));
   save(p);save(respond(p,1,at(d)));
 };
 return {rows,save,learn,state};
}
const target=(skill,track='en')=>({...c,skill,track});
const question=(t,pool='review',n=99)=>({...t,pool,item:n,family:n,situation:n});
const targets=[target(3),target(2),target(1),target(1,'zh')];
const bank=targets.flatMap(t=>[9,10,11,12].map(n=>question(t,'review',n)));
const day=(f,d,opts={})=>planDay({profile:c,rows:f.rows,now:at(d),targets,bank,...opts});
test('12 selection uses actual journal deadlines, not input order or fabricated caller reasons',()=>{
 assert.equal(typeof planDay,'function');
 const f=fixture(); f.learn(1,2); f.learn(2,1); f.learn(3,3);f.learn(3,1,'zh');
 const a=day(f,4,{preferred:'zh'});
 assert.deepEqual(a.plan.tasks.map(t=>[t[0],t[7]]),[[2,'oldest'],[1,'review'],[3,'review']]);
 assert.deepEqual(a.plan.deferrals,[0,1,0]);assert.equal(a.plan.after,f.rows.length);
 assert.deepEqual(day(f,4,{targets:[...targets].reverse(),bank:[...bank].reverse()}).plan.tasks,a.plan.tasks);
 f.save(a.plan);assert.deepEqual(day(f,4,{chosen:'zh'}).plan,a.plan);
 const b=day(f,5);f.save(b.plan);assert.deepEqual(b.plan.deferrals,[0,2,0]);
 const z=day(f,6);assert.equal(z.plan.context.track,'zh');assert.equal(z.plan.tasks.length,1);
 assert.equal(day(f,6,{chosen:'en'}).plan.context.track,'en');
 assert.equal(day(f,6,{writable:false}).plan,null);
 const changed=structuredClone(f.rows);changed.at(-1).event.deferrals[1]=0;
 assert.throws(()=>day({...f,rows:changed},6),/CORRUPT_HISTORY/);
});
test('12 a raw review order must not be mislabeled oldest by the serializer',()=>{
 const tasks=targets.slice(0,2).map(t=>({...t,kind:'review'}));
 const p=planEvent(c,at(1),10,{track:'en',tasks},empty(c.profileId));
 assert.equal(p.tasks[0][7],'review');
});
const unit=[1,2,3].map(skill=>target(skill));
test('12/14 a complete eligible gate replaces reviews and resumes with the same slots',()=>{
 const f=fixture();for(const d of [1,2]) for(const t of unit) f.learn(d,t.skill);
 const gate=unit.map(t=>question(t,'gate'));
 const opts={targets:unit,bank:[...bank,...gate],gates:[unit]};
 const p=day(f,5,opts).plan;
 assert.deepEqual(p.tasks.map(a=>[a[0],a[9]]),[[1,'gate'],[2,'gate'],[3,'gate']]);
 const short=day(f,5,{...opts,minutes:3}).plan;
 assert.equal(short.tasks.length,1);
 assert.equal(short.tasks[0][6],'review');assert.notEqual(short.tasks[0][9],'gate');
 f.save(p);const q=present(slotContext(p,1),at(5),'gate');f.save(q);
 assert.deepEqual(day(f,6,opts).resume,q);assert.deepEqual(day(f,6,opts).plan,p);
 assert.deepEqual(day(f,6,{...opts,writable:false}).plan,null);
});
test('12/13 probe substitutes due review and never consumes a second slot',()=>{
 const f=fixture();f.learn(1,1);
 const opts={targets:[c],bank:[...bank,question(c,'week')],sample:[c]};
 const p=day(f,8,opts).plan;
 assert.deepEqual(p.tasks.map(t=>t[9]),['week']);
 assert.equal(day(f,8,{...opts,minutes:3}).plan.tasks[0][9],'measure');
 assert.equal(day(f,8,{...opts,bank:[question(c,'week',1)]}).plan,null);
});
test('13 a retention probe may reuse a seen situation; transfer remains a separate policy',()=>{
 const f=fixture();f.learn(1,1);
 const bank=[{...question(c,'week',99),situation:1}];
 const plan=day(f,8,{targets:[c],bank,sample:[c]}).plan;
 assert.deepEqual(plan?.tasks.map(t=>t[9]),['week']);
});
test('10/12 begin at a missing prerequisite, then measure it; no free diagnostic stamp',()=>{
 const f=fixture();const path=unit.map((t,i)=>({...t,requires:i?[i]:[]}));
 const opts={targets:path,bank:[...bank,...unit.map(t=>question(t,'new'))]};
 const p=day(f,1,opts).plan;assert.deepEqual(p?.tasks.map(t=>[t[0],t[9]]),[[1,'lesson']]);
 f.save(p);const q=present(slotContext(p,1),at(1),'lesson');f.save(q);f.save(respond(q,1,at(1)));
 assert.deepEqual(day(f,2,opts).plan.tasks.map(t=>[t[0],t[9]]),[[1,'measure']]);
 assert.throws(()=>day(f,2,{...opts,targets:[{...path[0],requires:[1]}]}),/GRAPH_CYCLE/);
 const other={...c,profileId:crypto.randomUUID()};assert.throws(()=>day(f,2,{targets:[other]}),/INVALID_SCOPE/);
});
test('11/12 two matching errors select remedy, next day is a fresh measure, not another automatic cycle',()=>{
 const f=fixture();for(const d of [1,2]) {
  const q=present({...c,slot:d,item:d,family:d},at(d));f.save(q);f.save(respond(q,0,at(d),{error:'word'}));
 }
 const opts={targets:[c],bank:[...bank,question(c,'remedy')]};
 const p=day(f,3,opts).plan;assert.equal(p.tasks[0][9],'remedy');
 f.save(p);const q=present(slotContext(p,1),at(3),'remedy');f.save(q);f.save(respond(q,1,at(3)));
 assert.equal(day(f,4,opts).plan.tasks[0][9],'measure');
});
test('10/12 a diagnostic cannot strand a target or fabricate mastery; optional short practice',()=>{
 const f=fixture(),q=present(c,at(1),'diagnostic');f.save(q);f.save(respond(q,1,at(1)));
 const opts={targets:[c],bank:[question(c,'new'),question(c,'practice',6)]};
 assert.deepEqual(day(f,2,opts).plan?.tasks.map(t=>t[6]),['new']);
 assert.deepEqual(day(f,2,{...opts,minutes:3}).plan?.tasks.map(t=>t[6]),['practice']);
 assert.equal(day(f,2,{...opts,bank:[question(c,'practice',1)]}).plan,null);
});
test('12 stale scope, time or false safety signal cannot unlock another day',()=>{
 const f=fixture();f.learn(1,1);
 assert.throws(()=>day(f,2,{writable:'false'}));
 const p=day(f,2).plan;f.save(p);
 assert.equal(day(f,1).reason,'clock');
 const foreign={...c,unit:2};
 assert.equal(day(f,2,{profile:foreign,targets:[foreign]}).reason,'version');
});
test('12 an open attempt cannot bypass clock or zone guards and remains resumable',()=>{
 const f=fixture();f.learn(1,1);
 const p=day(f,2).plan;f.save(p);
 const q=present(slotContext(p,1),at(2));f.save(q);
 const before=f.rows.length;
 const stale=day(f,1);
 assert.equal(stale.plan,null); assert.equal(stale.reason,'clock');
 const zone=c.zone==='UTC'?'Asia/Aden':'UTC', foreign={...c,zone};
 const wrongZone=planDay({profile:foreign,rows:f.rows,now:at(2),targets:targets.map(t=>({...t,zone})),bank});
 assert.equal(wrongZone.plan,null); assert.equal(wrongZone.reason,'clock');
 const resumed=day(f,2);
 assert.equal(resumed.reason,'resume'); assert.equal(resumed.plan.eventId,p.eventId);
 assert.equal(resumed.resume.eventId,q.eventId); assert.equal(f.rows.length,before);
});
test('R14 an open presentation later than now cannot be resumed until the clock returns',()=>{
 const f=fixture();f.learn(1,1);
 const p=day(f,2).plan;f.save(p);
 const q=present(slotContext(p,1),at(2)+60*60000);f.save(q); // 11:00
 const early=day(f,2,{now:at(2)+30*60000}); // 10:30
 assert.equal(early.plan,null);assert.equal(early.reason,'clock');assert.equal(early.resume,undefined);
 const resumed=day(f,2,{now:at(2)+90*60000}); // 11:30
 assert.equal(resumed.reason,'resume');assert.equal(resumed.resume.eventId,q.eventId);
 const accepted=card([q,respond(q,1,at(2)+30*60000)],c,at(2)+30*60000);
 assert.equal(accepted.clockUnsafe,true);assert.equal(accepted.next,null);
});
test('R14 a hint later than now blocks resume even when its presentation is already in the past',()=>{
 const f=fixture();f.learn(1,1);
 const p=day(f,2).plan;f.save(p);
 const q=present(slotContext(p,1),at(2)+15*60000);f.save(q); // 10:15
 const h=help(q,'hint',at(2)+60*60000);f.save(h); // 11:00
 const early=day(f,2,{now:at(2)+30*60000}); // 10:30
 assert.equal(early.plan,null);assert.equal(early.reason,'clock');assert.equal(early.resume,undefined);
 const resumed=day(f,2,{now:at(2)+65*60000}); // 11:05
 assert.equal(resumed.reason,'resume');assert.equal(resumed.resume.eventId,h.eventId);
});
test('R14 an open attempt without a saved daily plan also waits for the clock before resuming',()=>{
 const f=fixture();
 const q=present({...c,slot:1,item:99,family:99,situation:99},at(2)+60*60000);f.save(q); // 11:00
 const early=day(f,2,{now:at(2)+30*60000}); // 10:30
 assert.equal(early.plan,null);assert.equal(early.reason,'clock');assert.equal(early.resume,undefined);
 const resumed=day(f,2,{now:at(2)+90*60000}); // 11:30
 assert.equal(resumed.plan,null);assert.equal(resumed.reason,'resume');assert.equal(resumed.resume.eventId,q.eventId);
});
test('R14 a hint on an open attempt without a saved plan blocks resume until the clock returns',()=>{
 const f=fixture();
 const q=present({...c,slot:1,item:99,family:99,situation:99},at(2)+15*60000);f.save(q); // 10:15
 const h=help(q,'hint',at(2)+60*60000);f.save(h); // 11:00
 const early=day(f,2,{now:at(2)+30*60000}); // 10:30
 assert.equal(early.plan,null);assert.equal(early.reason,'clock');assert.equal(early.resume,undefined);
 const resumed=day(f,2,{now:at(2)+65*60000}); // 11:05
 assert.equal(resumed.plan,null);assert.equal(resumed.reason,'resume');assert.equal(resumed.resume.eventId,h.eventId);
});
