import test from 'node:test';
import assert from 'node:assert/strict';
import {example,reserve,answer} from '../p2/events.mjs';
import {advance,empty,canonical} from '../p2/replay.mjs';
const backup = await import('../p2/backup.mjs').catch(e=>{
  if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
  return {};
});
function fixture() {
  const c=example(), p=reserve(c), source=crypto.randomUUID(), state=empty(c.profileId);
  const rows=[p,answer(p,1)].map(e=>advance(state,e,source,null));
  return {rows,state};
}

test('unordered profiles yield one canonical file; noncanonical input is rejected',async()=>{
  const pair=[fixture(),fixture()].sort((x,y)=>x.state.profileId<y.state.profileId?-1:1);
  const ascending=await backup.encode(pair);
  const descending=await backup.encode([...pair].reverse());
  assert.ok(ascending===descending,'noncanonical profile order');
  const doc=JSON.parse(ascending);
  doc.body.entries.reverse();
  doc.digest=await backup.digest(doc.body);
  await assert.rejects(backup.decode(canonical(doc)));
});

test('canonical bounded backup roundtrip, with independent head and projection',async()=>{
  assert.equal(typeof backup.encode,'function');
  const entries=[fixture()];
  const text=await backup.encode(entries);
  assert.deepEqual(await backup.decode(text),entries);
  assert.equal(text,await backup.encode(entries));
  await assert.rejects(backup.decode(text.slice(0,-2)));
  await assert.rejects(backup.decode(text.replace('"score":1','"score":0')));
  await assert.rejects(backup.decode(' '.repeat(backup.MAX_BYTES+1)));
  await assert.rejects(backup.decode('{}'));
});
test('malformed backup syntax returns a domain error, not TypeError/SyntaxError',async()=>{
  const text=await backup.encode([fixture()]);
  for(const bad of [text.slice(0,-20), '{'])
    await assert.rejects(backup.decode(bad),{message:'UNKNOWN_BACKUP'});
});

test('even a recomputed digest cannot legitimize a gap or incompatible format',async()=>{
  const text=await backup.encode([fixture()]);
  for(const change of [x=>x.version++,x=>x.count++,x=>x.entries[0].rows.pop(),
    x=>x.entries[0].state.reader++,x=>x.entries[0].rows.reverse(),x=>x.entries[0].rows[0].event.name='synthetic',
    x=>x.entries[0].rows[0].event.context.policy++,x=>x.entries[0].rows.push(x.entries[0].rows[1]),
    x=>x.entries[0].rows[1].event.score=0,x=>x.entries.push(x.entries[0])]) {
    const bundle=JSON.parse(text);
    change(bundle.body);
    bundle.digest=await backup.digest(bundle.body);
    await assert.rejects(backup.decode(canonical(bundle)));
  }
});

test('null states, rows and entries fail with domain errors, not TypeError',async()=>{
  const base=fixture();
  await assert.rejects(backup.encode([{state:null,rows:base.rows}]), {message:'INVALID_ENTRY'});
  await assert.rejects(backup.encode([{state:{},rows:base.rows}]), {message:'INVALID_ENTRY'});
  await assert.rejects(backup.encode([{state:{profileId:null,head:null},rows:base.rows}]), {message:'INVALID_ENTRY'});
  await assert.rejects(backup.encode([{state:base.state,rows:[null]}]), {message:'INVALID_ROW'});
  await assert.rejects(backup.encode([{state:base.state,rows:base.rows},null]), {message:'INVALID_ENTRY'});
  const entry={state:base.state,rows:[{...base.rows[0],event:null}]};
  await assert.rejects(backup.encode([entry]), {message:'INVALID_ROW'});
  const text=await backup.encode([base]);
  for(const [label,change,code] of [
    ['state null',x=>{x.entries[0].state=null},'INVALID_ENTRY'],
    ['row null',x=>{x.entries[0].rows=[null]},'INVALID_ROW'],
    ['event null',x=>{x.entries[0].rows[0].event=null},'INVALID_ROW']]) {
    const bundle=JSON.parse(text);
    change(bundle.body);
    bundle.digest=await backup.digest(bundle.body);
    await assert.rejects(backup.decode(canonical(bundle)),{message:code},label);
  }
});
