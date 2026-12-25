import test from 'node:test';
import assert from 'node:assert/strict';
import {example,validate,reserve,answer,hint} from '../p2/events.mjs';
import {empty,advance,rebuild} from '../p2/replay.mjs';
import {encode} from '../p2/backup.mjs';
import {planDay} from '../p2/day.mjs';
const api=await import('../p2/learning.mjs').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND') throw e;return {};});
const c=example(), base=Date.UTC(2026,0,1,10), D=86400000;
const at=d=>base+(d-1)*D;
const present=(k={},d=1,mode='measure',method='produce')=>api.present({...c,...k},at(d),mode,method);
const reply=(p,v=1,signals={},t=p.time)=>api.respond(p,v,t,signals);
const events=(p,...args)=>[p,reply(p,...args)];
function rows(es){const state=empty(c.profileId),s=crypto.randomUUID();return es.map(e=>advance(state,e,s,null));}
test('07 distinguish support, explicit uncertainty, choice, outage, unknown and first production',async()=>{
 assert.equal(typeof api.present,'function');
 const p=present(), h=api.help(p,'key',p.time);
 for(const [a,kind] of [[reply(p),'independent'],[reply(p,0,{error:'unknown'}),'independent'],[reply(h),'assisted'],[reply(p,1,{confidence:'guess'}),'guess'],[reply(p,1,{confidence:'low'}),'guess'],[reply(p,null,{reason:'audio'}),'unmeasured'],[reply(present({},1,'measure','choice')),'recognition'],[reply(present({turn:2})),'practice'],[answer(reserve(c),1),'recognition']]) assert.equal(api.classify(a),kind);
 const r=rows([p,h,reply(h)]); assert.equal(r.at(-1).reward,false);assert.deepEqual(rebuild(r).head.localSeq,3);
 assert.throws(()=>rows([p,h,reply(p)]));assert.throws(()=>rows([p,h,{...reply(h),help:'none'}]));
 assert.throws(()=>validate({...reply(p),text:'no free text'}));assert.throws(()=>reply(p,null));assert.throws(()=>reply(p,1,{error:'word'}));
 assert.throws(()=>validate({...p,context:{...p.context,policy:9}}));assert.throws(()=>validate({...p,context:{...p.context,day:'2026-02-01'}}));
 await assert.rejects(()=>encode([{state:rebuild(r),rows:r}]),/USE_PARTS/);
 const old=reserve(c);assert.equal(answer(hint(old),1).support,1);
});
const attempt=(d,skill=1,v=1,x={},signals={},mode='measure')=>events(present({skill,slot:100*d+skill,item:d*10+skill,family:d,...x},d,mode),v,signals);
const card=(es,target=c,now=at(40))=>api.card(es,target,now);
test('08 scoped four-opportunity evidence, independence and disclosure',()=>{
 assert.equal(typeof api.card,'function');
 const a=attempt(1), b=attempt(2), z={...c,track:'zh'};
 assert.equal(card(a,z).status,'unmeasured');assert.equal(card(a,{...c,skillVersion:2}).total,0);
 assert.equal(card([...a,...b]).status,'stable');assert.equal(card([...a,...b,...attempt(3,1,0)]).status,'review');
 assert.equal(card([...a,...attempt(2,1,1,{family:1})]).status,'initial');
 assert.equal(card([...a,...attempt(1,1,1,{item:48,slot:15,family:7})]).total,1);
 const h=api.help(a[0],'adult',at(1));const denied=[a[0],h,reply(h),...attempt(1,1,1,{slot:30,item:99,family:3})];
 assert.equal(card(denied).total,0);assert.equal(card(denied).supported,1);
 assert.equal(card([...attempt(1,1,null,{}, {reason:'input'}),...attempt(1,1,1,{item:81,slot:29})]).total,1);
 assert.equal(card([...a,...b,...attempt(3),...attempt(4),...attempt(5)]).total,4);
 assert.equal(card([...a,...a]).total,1); assert.throws(()=>card([...a,{...a[1],score:0,error:'word'}]),/CONFLICT/);
});
test('08 an unassisted diagnostic excludes only its exposed family for that learning day',()=>{
 const diagnostic=attempt(1,1,1,{}, {},'diagnostic');
 const sibling=attempt(1,1,1,{slot:102,item:12}), other=attempt(1,1,1,{slot:103,item:13,family:2});
 const exposed=[...diagnostic,...sibling];
 assert.equal(card(exposed).total,0);
 const qualified=card([...exposed,...other]);
 assert.deepEqual(qualified.recent.map(f=>f.item),[13]);
 assert.equal(qualified.retryAt,null);
 assert.equal(card([...diagnostic,...attempt(2,1,1,{family:1})]).total,1);
});
test('08/12 a diagnostic sibling schedules a fresh review only when no due exists',()=>{
 const exposed=d=>[...attempt(d,1,1,{}, {},'diagnostic'),...attempt(d,1,1,{slot:102,item:12})];
 const log=exposed(1), pending=card(log,c,at(1));
 assert.deepEqual([pending.measured,pending.total,pending.due],[1,0,null]);
 const bank=[{...c,pool:'review',item:13,family:1},{...c,pool:'review',item:14,family:2}];
 const options={profile:c,rows:rows(log),targets:[c],bank};
 assert.equal(planDay({...options,now:at(2)-1}).plan,null);
 const {plan}=planDay({...options,now:at(2)});
 assert.deepEqual(plan?.tasks.map(t=>[t[2],t[6]]),[[14,'review']]);
 assert.equal(pending.next,at(2));
 const scheduled=card([...attempt(1),...attempt(2),...exposed(3)]);
 assert.deepEqual([scheduled.total,scheduled.due,scheduled.retryAt],[2,at(5),null]);
});
test('09 section 6 calendar, recovery, early answer, absences and skew',()=>{
 const trace=(skill,days)=>days.flatMap(d=>attempt(Math.abs(d),skill,d>0?1:0));
 for(const [skill,days,due] of [[1,[1],2],[1,[1,2],5],[1,[1,2,5,8],12],[1,[1,2,5,8,12],26],[1,[1,2,5,8,12,26,31],56],
  [3,[2,3,5],6],[3,[2,3,5,-6,7],10],[3,[2,3,5,-6,-7,8],9],[3,[2,3,5,-6,-7,8,9,12,19],33],[3,[2,3,5,-6,-7,8,9,12,22],36]])
  assert.equal(card(trace(skill,days),{...c,skill},at(60)).due,at(due),days.join());
 const a=attempt(1),b=attempt(2,1,1,{}, {confidence:'low'});
 assert.equal(card([...a,...b]).due,at(2));assert.equal(card([...a,...b]).retryAt,at(3));
 const midnight=api.present({...c,item:77,zone:'Asia/Aden'},Date.UTC(2026,0,1,20,59));
 const after=api.present({...c,item:78,family:2,zone:'Asia/Aden'},midnight.time+120000);
 const m=card([...events(midnight),...events(after)]);assert.equal(m.total,2);assert.equal(m.status,'initial');
 assert.equal(m.due,midnight.time+D);assert.equal(m.next,after.time+D);
 const skew=card([...attempt(2),...attempt(1)]);assert.equal(skew.clockUnsafe,true);assert.equal(skew.next,null);
 assert.equal(skew.total,1);
 const jumped=card([...a,...attempt(400)]);assert.equal(jumped.clockUnsafe,true);assert.equal(jumped.next,null);
 assert.equal(jumped.due,at(2));
 assert.equal(card([...a,...attempt(8)]).due,at(11));
 assert.equal(card([...a,...attempt(2)],c,at(3)).strength,true);
 assert.equal(card([...a,...attempt(2)],c,at(6)).strength,false);
});
test('09 an abandoned presentation counts as the last exposure before a later answer',()=>{
 const first=attempt(1);
 const abandoned=api.present({...c,item:70,family:7,slot:701},at(2));
 const t=at(2)+23*3600000;
 const next=api.present({...c,item:71,family:8,slot:702},t);
 const log=[...first,abandoned,reply(abandoned,null,{reason:'audio'}),next,reply(next,1,{},t)];
 const result=card(log,c,at(4));
 assert.equal(result.recent.at(-1).gap,23*3600000);
 assert.equal(result.recent.at(-1).delayed,false);
 assert.equal(result.due,at(2));
});
test('09 a success 23 hours after a stable lapse leaves the three-day recovery pending',()=>{
 const failed=[...attempt(1),...attempt(2),...attempt(5),...attempt(6,1,0)];
 const early=api.present({...c,item:71,family:7,slot:701},at(7)-D/24);
 const log=[...failed,...events(early)], pending=card(log), recovered=card([...log,...attempt(8)]);
 assert.equal(pending.last,early.time);
 assert.equal(pending.next,early.time+D);
 assert.deepEqual([pending.status,pending.due,recovered.status,recovered.due],['review',at(7),'initial',at(11)]);
 assert.equal(card([...log,...attempt(8),...attempt(11)]).due,at(18));
});
test('11 matched errors, fading support and fatigue are local and reset after recovery',()=>{
 const bad=d=>attempt(d,1,0,{}, {error:'request'}), two=[...bad(1),...bad(2)];
 const cycle=d=>attempt(d,1,1,{slot:44+d,item:66+d},{},'remedy');
 const act=(es,d)=>card(es,c,at(d)).intervention;
 assert.equal(act(bad(1),1).kind,'contrast');assert.equal(act(two,2).kind,'remedy');
 assert.equal(act([...two,...cycle(2)],2).kind,'rest');
 const stuck=[...two,...cycle(2),...bad(3),...cycle(3)];
 assert.equal(act(stuck,4).kind,'switch');assert.equal(act([...stuck,...attempt(4)],5).kind,'none');
 // The second remediation cycle finishes on day 3: day 3 is still rest, not switch.
 assert.equal(act(stuck,3).kind,'rest');assert.equal(act(stuck,3).notify,false);
 assert.equal(act(stuck,4).notify,true);
 // The suspension is not indefinite: after its return day the skill can be scheduled again.
 assert.equal(act(stuck,5).kind,'remedy');
 const bank=[{...c,pool:'review',item:99,family:99}];
 const back=planDay({profile:c,rows:rows(stuck),targets:[c],bank,now:at(5)});
 assert.deepEqual(back.plan?.tasks.map(t=>[t[0],t[6]]),[[1,'review']]);
 assert.equal(back.deferred.some(x=>x.reason==='switch'),false);
 // Clock skew suspends interval evidence, but the policy still requires training to continue.
 const skewed=[...attempt(2),...attempt(1)];
 assert.equal(card(skewed,c,at(3)).clockUnsafe,true);
 const practice=[{...c,pool:'practice',item:99,family:99}];
 const resumed=planDay({profile:c,rows:rows(skewed),targets:[c],bank:practice,now:at(3)});
 assert.deepEqual(resumed.plan?.tasks.map(t=>[t[0],t[6]]),[[1,'practice']]);
 assert.equal(resumed.plan?.tasks.some(t=>t[9]==='new'),false);
 assert.equal(act([...bad(1),...attempt(2,1,0,{}, {error:'word'})],2).kind,'diagnose');
 const aid=d=>{const p=present({item:d,slot:d},d),h=api.help(p,'hint',at(d));return [p,h,reply(h)];};
 const support=[...aid(2),...aid(5)];assert.equal(act(support,5).kind,'none');
 assert.equal(act([...aid(2),...aid(3)],3).kind,'remedy');
 assert.equal(card(support).lastError,null);assert.equal(card(two,{...c,skill:2}).intervention.kind,'none');
 assert.equal(act([...bad(1),...attempt(2),...bad(3)],3).kind,'remedy');
 assert.equal(act([...two,...cycle(2),...attempt(3),...bad(4)],4).kind,'contrast');
});
test('11 any shared help type on consecutive practice days triggers support, not an error',()=>{
 const aid=(d,item,level)=>{
  const p=present({item,slot:item},d), h=api.help(p,level,p.time);
  return [p,h,reply(h)];
 };
 const dayOne=[...aid(1,1,'adult'),...aid(1,2,'hint')];
 const repeated=card([...dayOne,...aid(2,3,'adult')]);
 assert.equal(repeated.intervention.kind,'remedy');
 assert.equal(repeated.intervention.pattern,'support');
 assert.equal(repeated.lastError,null);
 assert.equal(card([...dayOne,...aid(2,3,'key')]).intervention.kind,'none');
 assert.equal(card([...dayOne,...attempt(2),...aid(3,4,'adult')]).intervention.kind,'none');
});
test('09 a same-day correction never resets interval; timed-out new day cannot establish overdue retention',()=>{
 const start=attempt(1),failed=attempt(2,1,0);const late=present({item:77,family:77,slot:89},3);
 const correction=attempt(2,1,1,{slot:77,family:77,item:77});
 assert.equal(card([...start,...failed,...correction]).due,at(3));
 const expired=card([...start,late,reply(late,1,{},at(4))]);
 assert.equal(expired.status,'initial');assert.equal(expired.due,at(2));
});
test('R15 first exposure has no fabricated gap',()=>{
 const p=present({},1);
 assert.equal(card([p,reply(p,1,{},at(1)+5000)],c,at(2)).history[0].gap,null);
});
test('R15 a hint on first exposure does not create a negative gap',()=>{
 const p=present({},1),h=api.help(p,'hint',at(1)+5000);
 assert.equal(card([p,h,reply(h,1,{},at(1)+10000)],c,at(2)).history.at(-1).gap,null);
});
test('R15 a normal hint preserves the real exposure gap and clock regression remains visible',()=>{
 const first=attempt(1);
 const p=present({item:71,family:7,slot:701},2),h=api.help(p,'hint',at(2)+5000);
 const normal=card([...first,p,h,reply(h,1,{},at(2)+10000)],c,at(3));
 assert.equal(normal.history.at(-1).gap,D);
 const back=api.present({...c,item:72,family:8,slot:702},at(1)-5000);
 const regressed=card([...first,back,reply(back,1,{},at(1)-4000)],c,at(3));
 assert.equal(regressed.clockUnsafe,true);assert.equal(regressed.next,null);
 assert.equal(regressed.history.at(-1).gap,-5000);
});
