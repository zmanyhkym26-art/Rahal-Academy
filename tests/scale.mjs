import {fixture} from './volume.mjs';
import {raw} from './audit.mjs';
import {reserve,answer,skillKey} from '../p2/events.mjs';
import {scope,equal} from '../p2/replay.mjs';
import {openJournal,restoreBackup} from '../p2/storage.mjs';

// Seed only the synthetic source via a bulk transaction. No calls to the restore path.
async function seed(space) {
  const entries=fixture();
  await raw(space,s=>{
    for(const {rows,state} of entries) {
      const id=state.profileId;
      s('meta').add(state.head,id);
      s('meta').add(state,['summary',id]);
      s('meta').add({token:crypto.randomUUID(),generation:1},['writer',id]);
      for(const row of rows) {
        s('events').add(row);
        if(row.reward) s('meta').add(row.event.eventId,['reward',...skillKey(row.event.context),1]);
      }
      for(const e of Object.values(state.positions)) s('positions').add(e.eventId,scope(e.context));
    }
  });
}
export async function run(stage,input) {
  const passed=[];
  async function measure(name,op) {
    const heap=()=>performance.memory?.usedJSHeapSize??0;
    const start=performance.now(), before=heap();
    let max=before;
    const timer=setInterval(()=>{max=Math.max(max,heap());},25);
    try {
      const result=await op();
      passed.push(`${stage}.${name}: ms=${Math.round(performance.now()-start)} heapStartBytes=${before} sampledHighBytes=${Math.max(max,heap())}`);
      return result;
    } finally {clearInterval(timer);}
  }
  if(stage==='bulk-export') {
    const space=crypto.randomUUID(), j=await openJournal(space);
    try {
      await seed(space);
      const file=await measure('export',()=>j.exportBackup());
      const bytes=new Blob([file]).size;
      passed.push(`synthetic file bytes=${bytes}; storage estimate bytes=${(await navigator.storage.estimate()).usage}`);
      return {passed,state:{file}};
    } finally {j.close();}
  }
  if(stage==='bulk-restore') {
    const result=await measure('restore',()=>restoreBackup(input.file));
    if(result.count!==22000 || result.repeated) throw Error('invalid restore');
    return {passed,state:{space:result.space,file:input.file}};
  }
  const j=await measure('open',()=>openJournal(input.space));
  try {
    if((await measure('reexport',()=>j.exportBackup()))!==input.file) throw Error('roundtrip mismatch');
    const entries=fixture();
    let count=0;
    for(const {rows,state} of entries) {
      if(!equal(await measure('audit'+count,()=>j.audit(state)),state)) throw Error('projection');
      for(const e of Object.values(state.positions)) {
        const expected=rows.filter(r=>r.event.context.track===e.context.track);
        if(!equal(await j.history(e.context),expected) || !equal((await j.resume(e.context)).event,e)) throw Error('history');
        count+=expected.length;
      }
    }
    if(count!==22000) throw Error('incomplete');
    passed.push('10000 attempts: 22000 rows, 4 cursors, summaries and bytes identical after restart');
    const c={...entries[0].rows[0].event.context,slot:11000};
    await j.takeOver(c,1);
    const p=reserve(c);
    const first=await measure('appendAt11000',()=>j.append(p));
    const next=await measure('appendAt11001',()=>j.append(answer(p,1)));
    if(first.localSeq!==11001 || next.localSeq!==11002 || (await j.audit(c)).head.localSeq!==11002) throw Error('append');
    return {passed,state:null};
  } finally {j.close();}
}
