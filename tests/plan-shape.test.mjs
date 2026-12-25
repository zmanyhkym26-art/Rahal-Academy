import test from 'node:test';
import assert from 'node:assert/strict';
import {example,validate} from '../p2/events.mjs';
import {advance,checksum,empty,rebuild} from '../p2/replay.mjs';

const {profileId,subject,track,course,unit,bundle,zone,day,planId,planVersion,sessionId}=example();
const task=(kind,purpose,skill=1)=>[skill,1,1,1,1,1,kind,kind,[2,1],purpose];
const plan={schema:4,type:'planned',eventId:crypto.randomUUID(),time:Date.UTC(2026,0,1),
  context:{profileId,subject,track,course,unit,bundle,zone,day,planId,planVersion,policy:2,sessionId},
  after:0,minutes:10,deferrals:[0,0,0],tasks:[task('review','measure')]};
const {seal,...row}=advance(empty(profileId),plan,crypto.randomUUID(),null);
function replay(event) {
  // Reseal the synthetic row so a broken chain cannot explain rejection.
  const body={...row,event};
  return rebuild([{...body,seal:checksum(body)}]).plan;
}

const allowed={gate:['gate'],probe:['week','month'],remedy:['remedy'],review:['measure'],
  new:['lesson'],practice:['lesson']};
const purposes=new Set(Object.values(allowed).flat());
for(const [check,error] of [[validate,/Invalid P2 contract/],[replay,/CORRUPT_HISTORY: Invalid P2 contract/]]) {
  for(const [kind,valid] of Object.entries(allowed)) {
    test(`${check.name} permits only ${valid.join('/')} for ${kind}`,()=>{
      for(const purpose of purposes) {
        const event={...plan,tasks:[task(kind,purpose)]};
        if(valid.includes(purpose)) assert.deepEqual(check(event),event);
        else assert.throws(()=>check(event),error,`${kind} with ${purpose}`);
      }
    });
  }
  test(`${check.name} rejects mixing gate and non-gate tasks in either order`,()=>{
    const gate=task('gate','gate'), probe=task('probe','week',2);
    for(const tasks of [[gate,task('gate','gate',2)],[task('review','measure'),probe]]) {
      const event={...plan,tasks};
      assert.deepEqual(check(event),event);
    }
    for(const tasks of [[gate,probe],[probe,gate]]) {
      assert.throws(()=>check({...plan,tasks}),error);
    }
  });
}
