import test from 'node:test';
import assert from 'node:assert/strict';
import {selectDay} from '../p2/planner.mjs';

const now = 1000;
const task = (skill,kind='review',overrides={}) => ({
  track:'en',skill,kind,due:skill,diversity:0,ready:true,blocked:false,...overrides
});
const skills = list => list.map(c=>c.skill);

test('return after absence: eight due goals reserve oldest, probe and remedy, not eight catch-ups',()=>{
  assert.equal(typeof selectDay,'function');
  const candidates = [task(7,'probe'),task(5),task(4),task(8,'remedy'),task(2),task(6),task(1),task(3)];
  const plan = selectDay({now,candidates});
  assert.equal(plan.track,'en');
  assert.deepEqual(skills(plan.tasks),[1,7,8]);
  assert.deepEqual(skills(plan.deferred),[2,3,4,5,6]);
  for (const {reason,...original} of [...plan.tasks,...plan.deferred]) {
    assert.match(reason,/^[A-Za-z][A-Za-z0-9_]*$/);
    assert.deepEqual(original,candidates.find(c=>c.skill===original.skill));
  }
});

test('a blocking prerequisite already oldest counts once; duplicate goals cannot use spare places',()=>{
  const candidates = [task(1,'remedy'),task(1,'review',{due:2}),task(3),task(4,'probe'),task(5)];
  const plan = selectDay({now,candidates});
  assert.deepEqual(skills(plan.tasks),[1,4,3]);
  assert.deepEqual(plan.tasks.map(c=>c.reason),['oldest','probe','review']);
  assert.deepEqual(plan.deferred.map(c=>c.reason),['duplicate','capacity']);
});

test('a resumed activity present in candidates is selected once, not also deferred as duplicate',()=>{
  const resume = task(7,'review',{due:1});
  const candidates = [task(7,'review',{due:1}), task(8,'review',{due:2})];
  const plan = selectDay({now,resume,candidates});
  assert.deepEqual(plan.tasks.map(c=>[c.skill,c.reason]),[[7,'resume'],[8,'oldest']]);
  assert.equal(plan.deferred.some(c=>c.skill===7),false);
});

test('ties use least evidence diversity, then numeric skill; the caller’s order is pinned, not shuffled',()=>{
  const candidates = Object.freeze([
    task(1,'review',{diversity:2}),task(11),task(2,'review',{item:9,revision:3,order:[3,1,2]}),task(4)
  ].map(c=>Object.freeze({...c,due:now})));
  const plan = selectDay({now,candidates});
  assert.deepEqual(skills(plan.tasks),[2,4,11]);
  assert.deepEqual(plan,selectDay({now,candidates:candidates.toReversed()}));
  assert.deepEqual(plan.tasks[0],{...candidates[2],reason:'oldest'});
  plan.tasks[0].order.reverse();
  assert.deepEqual(candidates[2].order,[3,1,2]);
});

test('only actionable needs compete: no early reviews, blocked branches or missing activities',()=>{
  const candidates = [task(1,'review',{ready:false}),task(2,'remedy',{blocked:true}),
    task(3,'probe',{due:now+1}),task(4,'review',{due:now})];
  const plan = selectDay({now,candidates});
  assert.deepEqual(skills(plan.tasks),[4]);
  assert.deepEqual(plan.deferred.map(c=>c.reason),['not_ready','blocked','not_due']);
  assert.deepEqual(selectDay({now}),{track:null,tasks:[],deferred:[],deferrals:{}});
  assert.equal(selectDay({now,candidates:candidates.slice(0,3)}).track,null);
});

test('unsafe writes permit only ready, ungraded practice and do not spend a deferral',()=>{
  const candidates = ['gate','review','probe','remedy','new','practice'].map((kind,i)=>task(i+1,kind));
  const deferrals = Object.freeze({en:1,zh:2});
  const plan = selectDay({now,writable:false,deferrals,candidates});
  assert.deepEqual(plan.tasks,[{...candidates[5],reason:'practice'}]);
  assert.deepEqual(plan.deferrals,deferrals);
  assert.deepEqual(plan.deferred.map(c=>c.reason),Array(5).fill('unsafe'));
  assert.deepEqual(selectDay({now,writable:false,candidates:[task(1)]}).tasks,[]);
});

test('the oldest actionable due track wins over preference and does not share today’s budget',()=>{
  const candidates = [task(1,'practice'),task(2,'review',{track:'neutral',blocked:true}),
    task(3,'review',{track:'zh'}),task(3,'review',{due:4})];
  const plan = selectDay({now,preferred:'en',candidates});
  assert.equal(plan.track,'zh');
  assert.deepEqual(plan.tasks,[{...candidates[2],reason:'oldest'}]);
  assert.deepEqual(plan.deferred.map(c=>c.reason),['other_track','blocked','other_track']);
  assert.equal(plan.deferrals.en,1);
  assert.equal(plan.deferrals.zh,0);
  assert.ok(!plan.deferrals.neutral);
});

test('equal deadlines rotate tracks before considering skill IDs, diversity or preference',()=>{
  const candidates = [task(1),task(2,'review',{track:'zh',due:1,diversity:4}),
    task(3,'probe',{track:'neutral',due:1})];
  for (const [lastTrack,expected] of [['en','zh'],['zh','neutral'],['neutral','en']]) {
    const plan = selectDay({now,preferred:'en',lastTrack,candidates});
    assert.equal(plan.track,expected);
    assert.deepEqual(selectDay({now,preferred:'en',lastTrack,candidates:candidates.toReversed()}),plan);
  }
  assert.equal(selectDay({now,lastTrack:'zh',candidates:candidates.slice(0,2)}).track,'en');
});

test('two missed sessions, not two items, promote a track; choice may still override',()=>{
  const candidates = [task(1),task(2,'review',{track:'zh'}),task(3,'review',{track:'zh'})];
  const first = selectDay({now,candidates});
  const second = selectDay({now,candidates,deferrals:first.deferrals,lastTrack:first.track});
  assert.equal(second.track,'en');
  assert.equal(second.deferrals.zh,2);
  const input = {now,candidates,deferrals:Object.freeze(second.deferrals),lastTrack:second.track};
  const third = selectDay(input);
  assert.equal(third.track,'zh');
  assert.deepEqual(third.deferrals,{en:1,zh:0});
  const choice = selectDay({...input,chosen:'en'});
  assert.equal(choice.track,'en');
  assert.ok(choice.deferrals.zh>=2);
  assert.deepEqual(skills(choice.deferred),[2,3]);
  assert.equal(selectDay({now,candidates,chosen:'zh'}).track,'zh');
});

test('without due needs honor an available preference, otherwise rotate; no phantom deferrals',()=>{
  const candidates = [task(1,'new'),task(2,'practice',{track:'zh'}),task(3,'review',{due:now+1})];
  const plan = selectDay({now,candidates,preferred:'zh',lastTrack:'zh'});
  assert.equal(plan.track,'zh');
  assert.deepEqual(plan.deferrals,{});
  assert.equal(selectDay({now,candidates,preferred:'neutral',lastTrack:'en'}).track,'zh');
  assert.equal(selectDay({now,candidates,lastTrack:'zh'}).track,'en');
});

test('a full but not overflowing review block permits one new goal then one distinct practice',()=>{
  const candidates = [task(1,'new'),task(2,'new'),task(3),task(4),task(5),
    task(4,'practice'),task(6,'practice'),task(7,'practice')];
  const plan = selectDay({now,candidates});
  assert.deepEqual(skills(plan.tasks),[3,4,5,1,6]);
  assert.deepEqual(plan.tasks.map(c=>c.reason),['oldest','review','review','new','practice']);
  assert.deepEqual(skills(plan.deferred),[2,4,7]);
  assert.deepEqual(skills(selectDay({now,candidates:candidates.slice(0,2)}).tasks),[1]);
});

test('block new content on review backlog or a due remedy, not on duplicate records',()=>{
  const fresh = task(9,'new');
  const reviews = [task(1),task(2),task(3)];
  for (const [due,reason] of [[[...reviews,task(4)],'backlog'],[[task(1,'remedy')],'remedy']]) {
    const plan = selectDay({now,candidates:[fresh,...due]});
    assert.ok(plan.tasks.every(c=>c.kind!=='new'));
    assert.deepEqual(plan.deferred.find(c=>c.kind==='new'),{...fresh,reason});
  }
  const deduped = selectDay({now,candidates:[fresh,...reviews,task(1,'probe')]});
  assert.deepEqual(skills(deduped.tasks),[1,2,3,9]);
});

test('a ready gate replaces the entire course review block as one atomic task, never an extra test',()=>{
  const gate = task(1,'gate',{due:now,form:4,order:[3,2,1]});
  const reviews = [task(1),task(2),task(3)];
  const plan = selectDay({now,candidates:[...reviews,gate,task(4,'new'),task(5,'practice')]});
  assert.deepEqual(skills(plan.tasks),[1]);
  assert.deepEqual(plan.tasks[0],{...gate,reason:'gate'});
  assert.deepEqual(plan.deferred.map(c=>c.reason),Array(5).fill('gate'));
  for (const excluded of [{ready:false},{blocked:true},{due:now+1}]) {
    const fallback = selectDay({now,candidates:[...reviews,{...gate,...excluded}]});
    assert.deepEqual(fallback.tasks.map(c=>c.kind),['review','review','review']);
  }
});

test('short day: one useful review and optional practice, no new goal or new test',()=>{
  const candidates = [task(1,'gate'),task(2,'probe'),task(3),task(4),task(5,'new'),
    task(6,'practice'),task(7,'practice')];
  const short = selectDay({now,minutes:3,candidates});
  assert.deepEqual(skills(short.tasks),[3,6]);
  assert.deepEqual(short.deferred.map(c=>c.reason),['short','short','capacity','short','capacity']);
  assert.deepEqual(selectDay({now,minutes:3,candidates:[task(1,'gate')]}).tasks,[]);
  assert.deepEqual(skills(selectDay({now,minutes:3,candidates:[task(1),task(2)]}).tasks),[1]);
});

test('shortening or choosing another track cannot replace a started gate or its order',()=>{
  const resume = task(3,'gate',{track:'zh',item:8,form:1,order:[2,3,1]});
  const candidates = [task(1),task(2,'review',{track:'zh'}),task(3,'practice',{track:'zh'})];
  const plan = selectDay({now,chosen:'en',minutes:3,deferrals:{en:2,zh:1},resume,candidates});
  assert.equal(plan.track,'zh');
  assert.deepEqual(plan.tasks,[{...resume,reason:'resume'}]);
  assert.deepEqual(plan.deferred.map(c=>c.reason),['other_track','gate','gate']);
  assert.equal(plan.deferrals.zh,0);
});

test('unsafe or unavailable resume stays pending, not silently swapped for a fresh assessment',()=>{
  const gate = task(1,'gate',{track:'zh',order:[2,1]});
  const deferrals = {en:1,zh:1};
  const candidates = [task(2,'review',{track:'zh'}),task(3)];
  for (const [resume,writable,reason] of [[gate,false,'unsafe'],[{...gate,ready:false},true,'not_ready'],
    [{...gate,blocked:true},true,'blocked']]) {
    const plan = selectDay({now,resume,writable,deferrals,candidates});
    assert.deepEqual(skills(plan.tasks),[]);
    assert.deepEqual(plan.deferred[0],{...resume,reason});
    assert.equal(plan.track,'zh');
    assert.deepEqual(plan.deferrals,deferrals);
  }
});

test('a resumed review spends one place and keeps its version ahead of a fresh gate or duplicate',()=>{
  const resume = task(9,'review',{revision:3,order:[2,1]});
  const candidates = [task(1),task(2),task(3,'probe'),task(4,'gate'),task(9,'review',{revision:4})];
  const plan = selectDay({now,resume,candidates});
  assert.deepEqual(skills(plan.tasks),[9,1,3]);
  assert.deepEqual(plan.tasks[0],{...resume,reason:'resume'});
  assert.deepEqual(plan.deferred.map(c=>c.reason),['capacity','resume_pending','duplicate']);
  const short = selectDay({now,minutes:3,resume,candidates});
  assert.deepEqual(short.tasks,[plan.tasks[0]]);
});

test('resuming does not double-book new or practice slots or bypass a remedy',()=>{
  const candidates = [task(1),task(2),task(3),task(4,'new'),task(5,'practice')];
  for (const [kind,expected] of [['new',[8,1,2,3,5]],['practice',[8,1,2,3,4]],['remedy',[8,1,2,5]]]) {
    const plan = selectDay({now,candidates,resume:task(8,kind)});
    assert.deepEqual(skills(plan.tasks),expected);
    assert.equal(plan.tasks[0].reason,'resume');
  }
  const remedy = selectDay({now,candidates:[task(1,'new')],resume:task(2,'remedy')});
  assert.deepEqual(skills(remedy.tasks),[2]);
});

test('equal goals cannot change from probe to review when the input enumeration changes',()=>{
  const candidates = [task(2),task(2,'probe'),task(3,'remedy'),task(1,'review',{track:'zh',due:2})];
  const plan = selectDay({now,candidates});
  assert.deepEqual(plan.tasks.map(c=>c.kind),['probe','remedy']);
  assert.deepEqual(selectDay({now,candidates:candidates.toReversed()}),plan);
});

test('same-target alternatives preserve a deterministic activity and order even if enumerated backwards',()=>{
  const candidates = [task(2,'review',{item:4,order:[2,1]}),task(2,'review',{item:2,order:[1,2]}),
    task(2,'review',{item:2,order:[2,1]})];
  const plan = selectDay({now,candidates});
  assert.deepEqual(plan.tasks,[{...candidates[1],reason:'oldest'}]);
  assert.deepEqual(selectDay({now,candidates:candidates.toReversed()}),plan);
});

test('invalid time, flags, track or counters cannot create a graded task or leak an arbitrary code',()=>{
  const candidates = [task(1)];
  for (const change of [{now:undefined},{now:-1},{now:NaN},{minutes:-1},{writable:'false'},
    {chosen:'other'},{preferred:'other'},{lastTrack:'other'},{deferrals:{en:-1}},{deferrals:{other:2}}]) {
    assert.throws(()=>selectDay({now,candidates,...change}),TypeError);
  }
});

test('reject malformed candidates and raw text even in deferred activities or resume',()=>{
  for (const change of [{skill:0},{skill:1.2},{due:-1},{due:Infinity},{diversity:1.5},
    {track:'other'},{kind:'unknown'},{ready:1},{blocked:null},{raw:'synthetic'},
    {order:[1,'synthetic']},{mode:'unknown'}]) {
    const bad = {...task(1),...change};
    assert.throws(()=>selectDay({now,candidates:[bad],chosen:'zh'}),TypeError);
    assert.throws(()=>selectDay({now,resume:bad}),TypeError);
  }
});

test('preserve synthetic activity identifiers and protocol codes for the caller’s pinned plan',()=>{
  const activity = task(8,'probe',{
    profileId:'10000000-0000-4000-8000-000000000001',planId:'10000000-0000-4000-8000-000000000002',
    sessionId:'10000000-0000-4000-8000-000000000003',day:'2026-01-01',zone:'UTC',subject:'languages',
    course:1,unit:2,skillVersion:1,item:12,revision:1,family:8,situation:1,form:1,bundle:2,policy:2,
    planVersion:1,slot:1,turn:1,order:[3,1,2],mode:'week',purpose:'week',method:'produce'
  });
  const plan = selectDay({now,candidates:[activity]});
  assert.deepEqual(plan.tasks,[{...activity,reason:'oldest'}]);
  const pending = selectDay({now,resume:activity,writable:false});
  assert.deepEqual(pending.deferred,[{...activity,reason:'unsafe'}]);
});

test('a pinned selection is valid as next resume without stripping the reserved pool or order',()=>{
  const candidate = task(6,'probe',{mode:'month',pool:'month',order:[2,1]});
  assert.doesNotThrow(()=>selectDay({now,candidates:[candidate]}));
  const [resume] = selectDay({now,candidates:[candidate]}).tasks;
  const next = selectDay({now,minutes:3,resume});
  assert.deepEqual(next.tasks,[{...candidate,reason:'resume'}]);
});

test('an empty explicit choice is not a session; a served resume clears its own due counter',()=>{
  const candidates = [task(1)];
  const deferrals = {en:1,zh:2};
  const empty = selectDay({now,chosen:'zh',candidates,deferrals});
  assert.equal(empty.track,'zh');
  assert.deepEqual(empty.tasks,[]);
  assert.deepEqual(empty.deferrals,deferrals);
  const resume = task(2,'gate',{track:'zh'});
  const served = selectDay({now,deferrals,candidates,resume});
  assert.deepEqual(served.deferrals,{en:2,zh:0});
});

test('below the short budget only practice can start; a pinned step still survives',()=>{
  const candidates = [task(1),task(2,'gate'),task(3,'practice')];
  assert.deepEqual(skills(selectDay({now,minutes:2,candidates}).tasks),[3]);
  const resume = task(4,'gate');
  assert.deepEqual(skills(selectDay({now,minutes:1,candidates,resume}).tasks),[4]);
  const pinned = selectDay({now,minutes:3,resume:task(5,'new'),candidates});
  assert.deepEqual(skills(pinned.tasks),[5,3]);
});
