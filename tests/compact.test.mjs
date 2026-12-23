import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,legacyBody} from './volume.mjs';
import {canonical,advance} from '../p2/replay.mjs';
import {reserve,answer,hint} from '../p2/events.mjs';
import {encode,decode,digest} from '../p2/backup.mjs';

const seal=async body=>canonical({body,digest:await digest(body)});

test('compact history: old imports, interleaved open attempts, no duplicated contexts',async()=>{
  const entries=fixture(true,160);
  const {state,rows}=entries[0], c=rows.at(-1).event.context;
  const p=reserve({...c,turn:2,item:555}), q=reserve({...rows[0].event.context,slot:999});
  const h=hint(p);
  const prior=rows.at(-1).event.attemptId;
  for(const e of [p,q,h,answer(q,null)]) rows.push(advance(state,e,crypto.randomUUID(),e===p?prior:null));
  const legacy=await seal(legacyBody(entries));
  const file=await encode(entries);
  assert.equal(JSON.parse(file).body.version,2);
  assert.ok(file.length<legacy.length*0.6);
  assert.deepEqual(await decode(legacy),entries);
  assert.deepEqual(await decode(file),entries);
  assert.equal(await encode(entries.toReversed()),file);
  assert.equal(await encode(await decode(file)),file);
});

test('compact file: reject truncation, re-signed corruption, noncanonical input and oversized structures',async()=>{
  const file=await encode(fixture(true,150));
  const {body}=JSON.parse(file);
  assert.equal(body.version,2);
  for (const change of [x=>x.count++,x=>x.version++,x=>x.entries.reverse(),x=>x.entries[0].rows.pop(),
    x=>x.entries[0].rows[1].push(1),x=>x.entries[0].rows.reverse(),x=>x.entries[0].rows[0][4]=true,
    x=>x.entries[0].state.head.localSeq++,x=>x.entries.push(x.entries[0]),x=>x.versions=[],
    x=>x.entries[0].rows[0][12]=[],x=>x.entries[0].rows=Array(30001).fill([])]) {
    const doc=structuredClone(body); change(doc);
    await assert.rejects(decode(await seal(doc)));
  }
  for(const bad of [file.slice(1),file+' ',file.replace('presented','answered'),file.replace('{','{"digest":0,')])
    await assert.rejects(decode(bad));
  await assert.rejects(decode('['.repeat(50000)+']'.repeat(50000)),/BACKUP_STRUCTURE/);
});