import {example,reserve,answer} from '../p2/events.mjs';
import {advance,empty,scope} from '../p2/replay.mjs';
import {openJournal} from '../p2/storage.mjs';
import {raw} from './audit.mjs';

// Same workload for both engines. Initial data seeded outside timed samples.
export function *trace(c,count) {
  const source=crypto.randomUUID(), state=empty(c.profileId);
  for(let i=1;state.head.localSeq<count;i++) {
    const p=reserve({...c,slot:i,skill:1+i%11,item:i});
    yield advance(state,p,source,null);
    if(state.head.localSeq<count) yield advance(state,answer(p,0),source,null);
  }
}
export async function original(c,count) {
  const id=crypto.randomUUID(), j=await openJournal(id);
  const rows=[...trace(c,count)], {rebuild}=await import('../p2/replay.mjs');
  const state=rebuild(rows);
  await raw(id,s=>{
    s('meta').add(state.head,c.profileId);
    s('meta').add(state,['summary',c.profileId]);
    s('meta').add({token:crypto.randomUUID(),generation:1},['writer',c.profileId]);
    for(const row of rows) s('events').add(row);
    s('positions').add(rows.at(-1).event.eventId,scope(c));
  });
  return j;
}
const heap=()=>performance.memory?.usedJSHeapSize??0;
const round=x=>Math.round(x*100)/100;
export function stats(samples) {
  const a=[...samples].sort((x,y)=>x-y), n=a.length;
  return {n,median:round((a[(n-1)>>1]+a[n>>1])/2),p95:round(a[Math.ceil(n*.95)-1]),max:round(a[n-1])};
}
export async function run(stage,{size,repeats}) {
  const c=example(), old=stage==='baseline', incremental=stage==='growth';
  const engine=old?null:await import('../p2/segments.mjs');
  const j=old?await original(c,size):incremental?await engine.openSegments(crypto.randomUUID()):
    await engine.importRows(trace(c,size));
  try {
    if(!incremental) await j.takeOver(c,1);
    const startHeap=heap(), s=performance.now();
    const fresh=await j.audit(c);
    const cold=round(performance.now()-s);
    if(fresh.head.localSeq!==(incremental?0:size)) throw Error('initial count');
    let peak=heap();
    const answers=[], reservations=[], start=performance.now();
    for(let i=1;i<=repeats;i++) {
      const p=reserve({...c,slot:size+i,item:size+i,skill:1+i%11});
      const begin=performance.now();
      await j.append(p);
      reservations.push(performance.now()-begin);
      const a=answer(p,i%2), t=performance.now();
      const row=await j.append(a);
      answers.push(performance.now()-t);
      if(row.localSeq!==size+2*i) throw Error('sequence');
      peak=Math.max(peak,heap());
    }
    const elapsed=round(performance.now()-start);
    const final=await j.audit(c);
    if(final.head.localSeq!==size+2*repeats) throw Error('incomplete history');
    return {passed:[{stage,size,end:final.head.localSeq,elapsed,cold,startHeap,sampledHeap:peak,
      answers:stats(answers),reservations:stats(reservations),samples:answers.map(round)}],state:null};
  } finally {j.close();}
}
