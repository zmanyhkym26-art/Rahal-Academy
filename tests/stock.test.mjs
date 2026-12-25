import test from 'node:test';
import assert from 'node:assert/strict';
import {example} from '../p2/events.mjs';
import {planDay} from '../p2/day.mjs';
import {DAY,present,respond} from '../p2/learning.mjs';
import {empty,advance} from '../p2/replay.mjs';

const profile=example(), now=Date.UTC(2026,0,2,10);
const day=opts=>planDay({profile,rows:[],targets:[profile],now,...opts}).plan;

test('12 ordinary stock with a dated withdrawal stays selectable until the cutoff',()=>{
 const bank=[{...profile,pool:'new',withdrawn:true,withdrawnAt:now}];
 assert.equal(day({bank,now:now-1})?.tasks[0][2],profile.item);
 assert.equal(day({bank}),null);
});
test('12 a timestamp alone withdraws ordinary stock at the cutoff',()=>{
 const bank=[{...profile,pool:'new',withdrawnAt:now}];
 assert.equal(day({bank,now:now-1})?.tasks[0][2],profile.item);
 assert.equal(day({bank}),null);
 assert.equal(day({bank,now:now+1}),null);
});
test('12 undated withdrawn stock is never selectable',()=>{
 assert.equal(day({bank:[{...profile,pool:'new',withdrawn:true}]}),null);
});

const targets=[profile,{...profile,skill:2}];
const bank=targets.flatMap(t=>['new','practice'].map((pool,i)=>{
 const item=10*t.skill+i;
 return {...t,pool,item,family:item,situation:item};
}));
test('12 practice cannot introduce a second unseen target as a lesson',()=>{
 const plan=day({targets,bank});
 assert.deepEqual(plan?.tasks.map(t=>[t[6],t[9]]),[['new','lesson']]);
});
test('12 short days cannot introduce unseen targets through practice',()=>{
 for(const minutes of [3,1]) assert.equal(day({targets,bank,minutes}),null);
});
for(const purpose of ['measure','diagnostic']) {
 test(`12 short practice is limited to the target previously seen in a ${purpose}`,()=>{
  const state=empty(profile.profileId), source=crypto.randomUUID();
  const p=present(targets[1],now-DAY,purpose);
  const rows=[p,respond(p,1,p.time)].map(e=>advance(state,e,source,null));
  const plan=day({targets,bank,minutes:3,rows});
  assert.deepEqual(plan?.tasks.map(t=>[t[0],t[6]]),[[2,'practice']]);
 });
}