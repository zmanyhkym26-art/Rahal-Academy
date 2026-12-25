// Synthetic B durability probes. No application data, no external network.
import {openSegments} from '../p2/segments.mjs';
import {planEvent,slotContext} from '../p2/schedule.mjs';
import {present,respond} from '../p2/learning.mjs';
import {example} from '../p2/events.mjs';
import {equal} from '../p2/replay.mjs';

const at=Date.UTC(2026,0,1,10);
function fixture(){
  const c=example(), tasks=[1,2,3].map(skill=>({...c,skill,kind:'review',item:10+skill,family:skill,situation:skill,pool:'lesson'}));
  return {c,tasks};
}
export async function quota(){
  const {c,tasks}=fixture(), j=await openSegments();
  try{
    const p=planEvent(c,at,10,{track:c.track,tasks},await j.audit(c));
    await j.append(p);
    const q=present(slotContext(p,1),at,'measure');
    await j.append(q);
    const beforeRows=await j.timeline(c), before=beforeRows.map(r=>r.event.eventId);
    const proto=IDBObjectStore.prototype, put=proto.put;
    let thrown=false, caught=null;
    proto.put=function(...args){
      if(!thrown&&this.name==='pages'){thrown=true;throw new DOMException('synthetic quota','QuotaExceededError');}
      return put.apply(this,args);
    };
    let a=respond(q,1,at);
    try{await j.append(a);caught='NO_ERROR';}
    catch(e){caught=(e.name||'')+':'+(e.message||String(e));}
    finally{proto.put=put;}
    const afterRows=await j.timeline(c), after=afterRows.map(r=>r.event.eventId);
    const blocked=j.blocked();
    const retry=await j.append(respond(q,1,at+1));
    const finalRows=await j.timeline(c), final=finalRows.map(r=>r.event.eventId);
    return {caught,thrown,before,after,beforeRows,afterRows,finalRows,blocked,retry:retry.localSeq,final,head:(await j.audit(c)).head};
  }finally{j.close();}
}
export async function prep(){
  const {c,tasks}=fixture(), j=await openSegments();
  try{
    const p=planEvent(c,at,10,{track:c.track,tasks},await j.audit(c));
    await j.append(p);
    const q1=present(slotContext(p,1),at,'measure');
    await j.append(q1);await j.append(respond(q1,1,at));
    const q2=present(slotContext(p,2),at,'measure');
    await j.append(q2);
    const audit=await j.audit(c), rows=await j.timeline(c);
    return {space:j.space,c,plan:p,q2,head:audit.head,count:rows.length,
            ids:rows.map(r=>r.event.eventId)};
  }finally{j.close();}
}
export async function takeoverAfterDamage(){
  const {c,tasks}=fixture(), j=await openSegments();
  try{
    const owner=async()=>{
      const db=await new Promise((resolve,reject)=>{
        const r=indexedDB.open('rahal.p2.synthetic.scale.'+j.space);
        r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
      });
      try{
        return await new Promise((resolve,reject)=>{
          const tx=db.transaction('meta','readonly'), r=tx.objectStore('meta').get('book');
          tx.oncomplete=()=>{const p=r.result?.value?.profiles?.[c.profileId];resolve(p?{owner:p.owner,generation:p.generation}:null);};
          tx.onabort=()=>reject(tx.error);
        });
      } finally {db.close();}
    };
    const p=planEvent(c,at,10,{track:c.track,tasks},await j.audit(c));
    await j.append(p);
    const q=present(slotContext(p,1),at,'measure');await j.append(q);
    const own=await j.ownership(c), before=await owner();
    const db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open('rahal.p2.synthetic.scale.'+j.space);
      r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    });
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('states','readwrite'), s=tx.objectStore('states'), r=s.get(c.profileId);
        tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
        r.onsuccess=()=>s.put({...r.result,skills:{}},c.profileId);
      });
    }finally{db.close();}
    let result,error=null;
    try{result=await j.takeOver(c,own.generation);}
    catch(e){error=e.message||String(e);}
    const after=await owner();
    return {generationBefore:own.generation,generationAfter:after?.generation??null,
      ownerUnchanged:!!before&&!!after&&equal(before,after),result:result??null,error,blocked:j.blocked()};
  }finally{j.close();}
}
export async function verify(s){
  const j=await openSegments(s.space);
  try{
    const audit=await j.audit(s.c), rows=await j.timeline(s.c);
    const before={plan:equal(audit.plan,s.plan),head:equal(audit.head,s.head),
      rows:rows.length===s.count&&rows.every((r,i)=>r.event.eventId===s.ids[i]&&r.localSeq===i+1)};
    const own=await j.ownership(s.c);
    if(!own.writable)await j.takeOver(s.c,own.generation);
    const a=respond(s.q2,1,at+1000);
    const row=await j.append(a);
    const end=await j.audit(s.c), final=await j.timeline(s.c);
    return {before,appended:row.localSeq,end:end.head.localSeq,final:final.length,
      planStillEqual:equal(end.plan,s.plan),blocked:j.blocked(),takeover:!own.writable};
  }finally{j.close();}
}
