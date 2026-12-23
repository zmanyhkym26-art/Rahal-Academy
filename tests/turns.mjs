import {example,reserve,answer} from '../p2/events.mjs';
import {canonical,advance,empty,equal,rebuild} from '../p2/replay.mjs';
import {digest} from '../p2/backup.mjs';
import {openJournal,restoreBackup} from '../p2/storage.mjs';

// Re-seal a v1 input independently of the exporter: integrity alone is not semantic validation.
async function historical(c,next) {
  const state=empty(c.profileId), source=crypto.randomUUID();
  const p=reserve(c), q=reserve(next);
  const rows=[p,answer(p,1),q,answer(q,1)].map((e,i)=>advance(state,e,source,i===2?p.attemptId:null));
  const versions=[...new Set([c,next].map(x=>canonical([x.course,x.bundle,x.policy,x.skillVersion,x.revision])))];
  const body={format:'rahal-synthetic',version:1,reader:1,contract:1,count:4,
    versions:versions.sort().map(v=>JSON.parse(v)),entries:[{state,rows}]};
  return {rows,file:canonical({body,digest:await digest(body)})};
}
export async function turns(check) {
  const changes={skill:2,skillVersion:2,course:2,unit:2,planVersion:2,bundle:2,policy:2,
    subject:'science',track:'zh',family:2,revision:2,situation:2};
  for (const [key,value] of Object.entries(changes)) {
    const c=example(), next={...c,turn:2,[key]:value};
    const j=await openJournal(crypto.randomUUID());
    try {
      const p=reserve(c), q=reserve(next);
      await j.append(p); await j.append(answer(p,1));
      const before=await j.exportBackup();
      const write=await j.append(q).then(()=> 'accepted',e=>e.message);
      let reward=false;
      if(write==='accepted') reward=(await j.append(answer(q,1))).reward;
      const {rows,file}=await historical(c,next);
      let replay='accepted';
      try { rebuild(rows); } catch(e) { replay=e.message; }
      const restore=await restoreBackup(file).then(()=> 'accepted',e=>e.message);
      if(write!=='INVALID_TURN'||!replay.includes('INVALID_TURN')||!restore.includes('INVALID_TURN'))
        throw Error(JSON.stringify({key,write,reward,replay,restore}));
      check(await j.exportBackup()===before,'invalid turn leaves original intact: '+key);
    } finally { j.close(); }
  }
  const c=example(), j=await openJournal(crypto.randomUUID());
  try {
    let prev;
    for (const [i,change] of [{},{form:2,order:[1,2]},{item:2,revision:3,situation:2,sessionId:crypto.randomUUID()}].entries()) {
      const row=await j.append(reserve({...c,...change,turn:i+1}));
      if(row.priorAttempt!==(prev??null)) throw Error('bad retry link');
      prev=row.event.attemptId;
      const r=await j.append(answer(row.event,1));
      if(r.reward!==(i===0)) throw Error('bad reward');
    }
    const fresh=await j.append(reserve({...c,slot:2,skill:2}));
    check(fresh.priorAttempt===null && (await j.append(answer(fresh.event,1))).reward,'new slot permits new goal');
    const file=await j.exportBackup(), copy=await openJournal((await restoreBackup(file)).space);
    try { check(equal(await copy.audit(c),await j.audit(c)) && await copy.exportBackup()===file,
      'same family form and item variants survive replay and restore'); } finally {copy.close();}
  } finally {j.close();}
}
