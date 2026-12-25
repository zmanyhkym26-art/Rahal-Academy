import test from 'node:test';
import assert from 'node:assert/strict';
import {example} from '../p2/events.mjs';
import {DAY,card,present,respond,help} from '../p2/learning.mjs';
const api=await import('../p2/checks.mjs').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND') throw e;return {};});
const at=d=>Date.UTC(2026,0,d,9), c=example();
const targets=[1,2,3].map(skill=>({...c,skill}));
const item=(skill,n,pool='gate')=>({...c,skill,item:100*skill+n,family:n,situation:n,pool});
function trial(d,skill,score=1,purpose='measure',options={}) {
 const p=present({...c,...itemContext(skill,d),slot:10*d+skill,...options},at(d),purpose);
 return [p,respond(p,score,at(d))];
}
function itemContext(skill,d){const {pool,...rest}=item(skill,d);return rest;}
test('13 week and month distinguish elapsed from no exposure, merge due and do not repeat',()=>{
 assert.equal(typeof api.probe,'function');
 const start=[1,2,5].flatMap(d=>trial(d,1));const week=item(1,8,'week');
 const pick=(es,d,pool)=>api.probe(es,c,at(d),pool);
 assert.equal(pick(start,7,[week]),null);
 assert.equal(pick(start,8,[{...week,item:101},{...week,family:1}]).reason,'stock');
 const plan=pick(start,8,[week]);assert.equal(plan.age,7*DAY);assert.equal(plan.gap,3*DAY);assert.equal(plan.merged,false);
 const log=[...start,...trial(8,1,1,'week')];assert.equal(card(log,c,at(8)).due,at(12));
 assert.equal(pick(log,9,[week]),null);
 log.push(...trial(12,1),...trial(26,1));const month=pick(log,31,[item(1,31,'month')]);
 assert.equal(month.age,30*DAY);assert.equal(month.gap,5*DAY);assert.equal(month.transfer,true);
 const u=[2,3,5,8].flatMap(d=>trial(d,3));
 const familiar=api.probe(u,targets[2],at(9),[{...item(3,9,'week'),situation:2}]);
 assert.equal(familiar.item.item,309);assert.equal(familiar.transfer,false);
 assert.equal(api.probe(u,targets[2],at(9),[{...item(3,9,'week'),situation:2}],true).reason,'stock');
 const du=[...trial(2,3),...trial(3,3),...trial(6,3,0),...trial(7,3,0),...trial(8,3)];
 const combined=api.probe(du,targets[2],at(9),[item(3,9,'week')]);
 assert.equal(combined.merged,true);assert.equal(card([...du,...trial(9,3,1,'week')],targets[2],at(9)).due,at(12));
 assert.equal(api.probe(u,targets[2],at(9),[{...item(3,9,'week'),situation:3}],true).reason,'stock');
});
const bank=targets.flatMap(t=>[5,8,11,13].map(i=>item(t.skill,i)));
const steady=[1,2].flatMap(d=>targets.flatMap(t=>trial(d,t.skill)));
const result=(es,d=5,pool=bank)=>api.challenge(es,targets,pool,at(d));
const gate=(d,s,v=1,o={})=>trial(d,s,v,'gate',o);
test('14 partial gate retains only valid passes and retries U only after recovery',()=>{
 assert.equal(typeof api.challenge,'function');
 assert.equal(result([]).reason,'prerequisite');assert.equal(result(steady,5,bank.filter(b=>b.skill!==3)).reason,'stock');
 assert.deepEqual(result(steady).items.map(b=>b.skill),[1,2,3]);
 const partial=[...steady,...gate(5,1),...gate(5,2),...gate(5,3,0)];
 assert.equal(result(partial).stamp,null);assert.equal(result(partial,6).reason,'prerequisite');
 const recovered=[...partial,...trial(6,3),...trial(7,3)];
 assert.deepEqual(result(recovered,8).items.map(b=>b.skill),[3]);
 assert.equal(result(recovered,13).items.length,3);
 const done=[...recovered,...gate(8,3)];const stamp=result(done,8).stamp;
 assert.equal(stamp.evidence.length,3);assert.equal(stamp.at,at(8));
 for(const removal of [{withdrawn:true},{withdrawn:true,withdrawnAt:at(8)}]) {
  const withdrawn=bank.map(b=>b.item===205?{...b,...removal}:b);
  assert.deepEqual(result(recovered,8,withdrawn).items.map(b=>b.item),[208,308]);
  assert.equal(result(done,8,withdrawn).stamp,null);
 }
 assert.deepEqual(result([...done,...trial(9,3,0)],19).stamp,stamp);
});
test('14 a later withdrawal preserves the original gate stamp and evidence',()=>{
 const done=[...steady,...gate(5,1),...gate(5,2),...gate(5,3)];
 const stamp=result(done).stamp;
 assert.equal(stamp.at,at(5));
 const withdrawn=bank.map(b=>b.item===205?{...b,withdrawn:true,withdrawnAt:at(6)}:b);
 assert.deepEqual(result(done,8,withdrawn).stamp,stamp);
});
test('14 a withdrawal excludes new and pending gate questions at the cutoff',()=>{
 const now=at(5)+1;
 const withdrawn=bank.map(b=>b.item===205?{...b,withdrawn:true,withdrawnAt:now}:b);
 const fresh=api.challenge(steady,targets,withdrawn,now);
 assert.deepEqual(fresh.items.map(b=>b.item),[105,208,305]);
 const started=api.challenge([...steady,...gate(5,1)],targets,withdrawn,now);
 assert.equal(started.reason,'daily-limit');
 assert.deepEqual(started.items.map(b=>b.item),[305]);
});
test('14 mismatched reserved U is refused; novelty is a redundant guard after offer filtering',()=>{
 const passed=[...steady,...gate(5,1),...gate(5,2)];const [p]=gate(5,3),h=help(p,'hint',p.time);
 assert.equal(result([...passed,p]).resume.eventId,p.eventId);
 assert.equal(result([...passed,p,h]).resume.eventId,h.eventId);
 assert.equal(result([...passed,p,h,respond(h,1,p.time)]).stamp,null);
 assert.equal(result([...passed,...gate(5,3,1,{situation:1})]).stamp,null);
 assert.equal(result([...passed,...gate(5,3,1,{item:333})]).stamp,null);
 assert.equal(result([...passed,...gate(5,3,1,{planId:crypto.randomUUID()})]).stamp,null);
 assert.equal(result([...passed,...gate(5,3)]).stamp.evidence.length,3);
 assert.equal(result([...gate(5,1),...gate(5,2),...gate(5,3)]).stamp,null);
});
