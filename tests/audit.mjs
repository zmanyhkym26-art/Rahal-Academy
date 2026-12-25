import {example,reserve,answer,hint,skillKey} from '../p2/events.mjs';
import {openJournal} from '../p2/storage.mjs';
import {equal} from '../p2/replay.mjs';

// Each corruption probe uses only a newly-created synthetic sandbox, never the primary log.
export async function raw(space,fn) {
  const db = await new Promise((resolve,reject)=>{
    const r = indexedDB.open('rahal.p2.synthetic.groupA.'+space);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  try {
    await new Promise((resolve,reject)=>{
      const tx = db.transaction(['events','positions','meta'],'readwrite');
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      fn(k=>tx.objectStore(k));
    });
  } finally { db.close(); }
}
export async function auditChecks(check) {
  const space = crypto.randomUUID();
  const j = await openJournal(space);
  const c = example(), p = reserve(c), h = hint(p);
  try {
    await j.append(p);
    await j.append(h);
    const snapshot = await j.summary(c);
    const a = await j.append(answer(h,0));
    const fresh = await j.audit(c);
    check(equal(fresh,await j.summary(c)) && equal(fresh,await j.audit(c,snapshot)), 'saved, replayed and checkpoint states equal');
    check(fresh.head.localSeq===3 && (await j.history(c)).length===3,'no extra events during rebuild');
    await raw(space,s=>s('meta').put({broken:true},['summary',c.profileId]));
    check(await j.audit(c).then(()=>false,e=>e.message==='SUMMARY_MISMATCH'),'damaged projection detected');
    check(await j.summary(c).then(()=>false,e=>e.message==='SUMMARY_MISMATCH'),'bad summary not returned');
    check(equal(await j.repair(c),fresh) && equal(await j.audit(c),fresh),'summary repaired from verified history');
    const broken = {}; broken.self=broken;
    for (const bad of [broken,1n]) {
      await raw(space,s=>s('meta').put(bad,['summary',c.profileId]));
      check(equal(await j.repair(c),fresh),'repair non-JSON projection: '+typeof bad);
    }
    await raw(space,s=>s('events').put({...a,event:{...a.event,score:1}}));
    check(await j.audit(c).then(()=>false,e=>e.lastVerified===2),'corrupt log blocked at last verified sequence');
    check(await j.append(reserve({...c,turn:2})).then(()=>false,()=>true),'corrupt journal refuses further writes');
    check(await j.repair(c).then(()=>false,()=>true),'no repair from damaged history');
  } finally {j.close();}
  const missing = crypto.randomUUID(), k = await openJournal(missing);
  try {
    await k.append(p); await k.append(h);
    await raw(missing,s=>s('events').delete(h.eventId));
    check(await k.audit(c).then(()=>false,e=>e.message==='HEAD_MISMATCH'),'missing tail detected by independent head');
  } finally {k.close();}
  const damaged = crypto.randomUUID(), z = await openJournal(damaged);
  try {
    await z.append(p); await z.append(answer(p,1));
    await raw(damaged,s=>s('meta').put(crypto.randomUUID(),['reward',...skillKey(c),1]));
    check(await z.audit(c).then(()=>false,e=>e.message==='REWARD_MISMATCH'),'altered reward reference detected');
  } finally {z.close();}
  const safe = crypto.randomUUID(), q = await openJournal(safe);
  try {
    await q.append(p); await q.append(h);
    await raw(safe,s=>s('events').delete(h.eventId));
    check(await q.takeOver(c,1).then(()=>false,()=>true),'damaged legacy log refuses ownership transfer');
    check((await q.ownership(c)).generation===1,'damaged legacy log keeps owner generation');
    check(await q.ownership({profileId:{toString:null}}).then(()=>false,e=>e.message==='INVALID_PROFILE'),'invalid profile ownership input');
    check(await q.takeOver({profileId:{toString:null}},1).then(()=>false,e=>e.message==='INVALID_PROFILE'),'invalid profile takeover input');
  } finally {q.close();}
  const raceSpace=crypto.randomUUID(), ra=await openJournal(raceSpace), rb=await openJournal(raceSpace);
  try {
    const rc=example(), rp=reserve({...rc,slot:901,item:91,family:91});
    await ra.append(rp);
    const takeover=rb.takeOver(rc,1);
    const row=await rb.append(answer(rp,1));
    await takeover;
    check(row.localSeq===2 && (await rb.audit(rc)).head.localSeq===2,'unawaited legacy takeover allows same-handle append');
  } finally {ra.close();rb.close();}
}
