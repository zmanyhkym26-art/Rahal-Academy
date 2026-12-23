import test from 'node:test';
import assert from 'node:assert/strict';
import {example,reserve,hint,answer} from '../p2/events.mjs';
const core = await import('../p2/replay.mjs').catch(e=>{
  if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
  return {};
});

function fixture() {
  const c = example(), first = reserve(c,200), h = hint(first,100), a = answer(h,0,90);
  const second = reserve({...c,turn:2},80);
  const input = [first,h,a,second,answer(second,1,60)];
  const source = crypto.randomUUID();
  const state = core.empty(c.profileId);
  const rows = input.map((event,i)=>core.advance(state,event,source,i===3 ? first.attemptId : null));
  return {rows,state};
}

test('structured-clone corruption cannot alias JSON null or stall validation',()=>{
  const {rows,state}=fixture();
  for (const value of [NaN,Infinity,-Infinity,1n,undefined]) {
    const broken=structuredClone(rows);
    broken[0].priorAttempt=value;
    assert.throws(()=>core.rebuild(broken,state.head));
  }
  const cycle={}; cycle.self=cycle;
  assert.equal(core.equal(cycle,cycle),false);
  assert.equal(core.equal(null,NaN),false);
});

test('replay matches incremental and checkpoint + suffix under changed clock',()=>{
  assert.equal(typeof core.rebuild,'function');
  const {rows,state} = fixture();
  const prefix = core.rebuild(rows.slice(0,2));
  assert.deepEqual(core.rebuild(rows,state.head),state);
  assert.deepEqual(core.rebuild(rows,state.head,prefix),state);
  const [summary] = Object.values(state.skills);
  assert.deepEqual([summary.answers,summary.correct,summary.hints,summary.reward],[2,1,1,true]);
  assert.equal(rows[3].priorAttempt,rows[0].event.attemptId);
});

test('reject holes, truncation, reorder, collision, valid-looking score edit and altered snapshot',()=>{
  const {rows,state} = fixture();
  const changed = structuredClone(rows);
  changed[2].event.score = 1;
  for (const bad of [rows.slice(0,-1),[rows[0],...rows.slice(2)],rows.toReversed(),
    [...rows,rows[4]],changed]) assert.throws(()=>core.rebuild(bad,state.head));
  const prefix = core.rebuild(rows.slice(0,3));
  Object.values(prefix.skills)[0].answers++;
  assert.throws(()=>core.rebuild(rows,state.head,prefix));
});

test('reject semantic forks even with freshly computed integrity fields',()=>{
  const {rows,state} = fixture();
  const input = rows.map(r=>r.event);
  const rewrap = events => {
    const s = core.empty(state.profileId);
    const data = events.map((e,i)=>core.advance(s,e,rows[i].sourceId,rows[i].priorAttempt));
    core.rebuild(data,s.head);
  };
  assert.throws(()=>rewrap([...input.slice(0,3),reserve(input[0].context)]));
  assert.throws(()=>rewrap([input[0],input[1],answer(input[0],1)]));
  assert.throws(()=>rewrap([input[0],input[1],{...input[2],support:0}]));
});
