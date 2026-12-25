import {example,reserve,hint,answer} from '../p2/events.mjs';
import * as storage from '../p2/storage.mjs';
import {decode,encode} from '../p2/backup.mjs';
import {fixture} from './volume.mjs';
import {equal} from '../p2/replay.mjs';

async function interrupt(text,space,target) {
  const proto=IDBObjectStore.prototype, add=proto.add;
  let aborted=false;
  proto.add=function(...args) {
    const request=add.apply(this,args);
    if(this.name===target && this.transaction.db.name.endsWith(space)) {
      request.addEventListener('success',()=>{
        if (!aborted) { aborted=true; this.transaction.abort(); }
      });
    }
    return request;
  };
  try { await storage.restoreBackup(text,space); return false; }
  catch(e) { return aborted && e.name==='AbortError'; }
  finally { proto.add=add; }
}
async function pages(check) {
  const [tiny]=fixture(false,2);
  tiny.rows.pop();
  const {rebuild}=await import('../p2/replay.mjs');
  tiny.state=rebuild(tiny.rows);
  check(await interrupt(await encode([tiny]),crypto.randomUUID(),'events'),'abort on last request preserves AbortError');
  const entries=fixture(true,300), file=await encode(entries), space=crypto.randomUUID();
  const store=IDBObjectStore.prototype, index=IDBIndex.prototype;
  const add=store.add, getAll=index.getAll;
  let pending=0, high=0, count=0, width=0;
  store.add=function(...args) {
    const req=add.apply(this,args);
    if(this.name==='events' && this.transaction.db.name.endsWith(space)) {
      high=Math.max(high,++pending);
      req.addEventListener('success',()=>{
        pending--;
        if(++count===257) this.transaction.abort();
      });
    }
    return req;
  };
  try {
    check(await storage.restoreBackup(file,space).then(()=>false,e=>e.name==='AbortError'&&count===257),
      'compact import aborted in second page');
  } finally {store.add=add;}
  index.getAll=function(...args) {
    if(this.name==='sequence') width=Math.max(width,args[1]??Infinity);
    return getAll.apply(this,args);
  };
  try {
    const copy=await storage.openJournal(space);
    try {
      check((await copy.scopes()).length===0,'no cursor after page abort');
      check((await storage.restoreBackup(file,space)).count===660 && await copy.exportBackup()===file,
        'atomic retry after page abort matches full file');
      check((await storage.restoreBackup(file,space)).repeated,'compact repeat matches original digest');
      check(high>0 && high<=256 && width>0 && width<=256,`bounded events: pending=${high}, read=${width}`);
    } finally {copy.close();}
  } finally { index.getAll=getAll; }
  const old=await encode(entries,1);
  const box=document.createElement('div');
  const {backupTools}=await import('./lab.mjs');
  const ui=backupTools(box,space);
  await ui.restore(new File([old],'old.json'));
  check(box.dataset.stage==='verified','legacy file above compact threshold verifies in lab');
}
export async function run(stage,state) {
  const passed=[];
  const check=(ok,label)=>{ if (!ok) throw Error(label); passed.push(label); };
  if (stage==='export') {
    const j=await storage.openJournal(crypto.randomUUID());
    try {
      const en=example(), zh={...en,track:'zh',planId:crypto.randomUUID()}, other=example();
      const p=reserve(en), q=reserve(zh), r=reserve(other);
      await j.append(p); await j.append(answer(p,1));
      await j.append(q); await j.append(hint(q)); await j.append(r);
      check(typeof j.exportBackup==='function','export API');
      const exporting=j.exportBackup();
      await j.append(answer(r,0));
      const file=await exporting, entries=await decode(file);
      check(entries.length===2 && entries.reduce((n,x)=>n+x.rows.length,0)===5,'consistent export before concurrent sixth event');
      check((await j.history(other)).length===2,'export leaves source writable');
      check(!file.includes('token') && !file.includes('generation'),'no writer credentials exported');
      return {passed,state:{file}};
    } finally {j.close();}
  }
  const {file}=state, entries=await decode(file);
  const heads=entries.flatMap(e=>Object.values(e.state.positions));
  const pending=heads.find(e=>e.type==='hinted');
  const space=state.space ?? crypto.randomUUID();
  if(stage==='restore') {
    await pages(check);
    // The second enumeration is inside the final verification, after all adds.
    const proto=IDBObjectStore.prototype, getKeys=proto.getAllKeys;
    let reads=0, lateAbort=false;
    proto.getAllKeys=function(...args) {
      const request=getKeys.apply(this,args);
      if(this.name==='meta' && this.transaction.db.name.endsWith(space) && ++reads===2) {
        request.addEventListener('success',()=>{ lateAbort=true; this.transaction.abort(); });
      }
      return request;
    };
    try {
      check(await storage.restoreBackup(file,space).then(()=>false,e=>e.name==='AbortError') && lateAbort,'abort during final snapshot verification');
    } finally { proto.getAllKeys=getKeys; }
    const afterAbort=await storage.openJournal(space);
    check((await afterAbort.scopes()).length===0 && (await afterAbort.history(pending.context)).length===0,
      'late rollback leaves no partial events or cursor');
    afterAbort.close();
    for(const target of ['events','positions','meta']) {
      check(await interrupt(file,space,target),'interrupted restore: '+target);
      const empty=await storage.openJournal(space);
      check((await empty.scopes()).length===0 && (await empty.history(pending.context)).length===0,'rollback empty: '+target);
      empty.close();
    }
    const outcome=await storage.restoreBackup(file,space);
    check(outcome.space===space && outcome.count===5 && !outcome.repeated,'restored into independent database');
    check((await storage.restoreBackup(file,space)).repeated,'identical restore has no second effect');
    const copy=await storage.openJournal(space);
    try {
      check(await copy.exportBackup()===file,'byte identical re-export');
      for(const [i,bad,code] of [[0,file.slice(0,-20),'UNKNOWN_BACKUP'],[1,file.replace('"score":1','"score":0'),'DAMAGED_BACKUP'],[2,'{}','UNKNOWN_BACKUP']]) {
        check(await storage.restoreBackup(bad,space).then(()=>false,e=>e.message===code) && await copy.exportBackup()===file,
          'bad input leaves good copy intact '+i);
      }
    } finally { copy.close(); }
    return {passed,state:{file,space}};
  }
  const j=await storage.openJournal(space);
  try {
    for (const {state:s,rows} of entries) {
      if (!equal(await j.audit(s),s)) throw Error('projection mismatch');
      for (const e of Object.values(s.positions)) {
        if (!equal((await j.resume(e.context)).event,e)) throw Error('resume mismatch');
      }
      if (s.head.localSeq!==rows.length) throw Error('length mismatch');
    }
    check(await j.exportBackup()===file,'reopened restored file: all IDs, projections, positions, rewards and seals');
    const c=pending.context;
    await j.takeOver(c,(await j.ownership(c)).generation);
    const added=await j.append(answer(pending,1));
    check(added.localSeq===5 && added.sourceSeq===1 && added.event.support===1 && !added.reward &&
      !entries.some(x=>x.rows.some(r=>r.sourceId===added.sourceId)),'new source continues old attempt without losing hint');
    const newer=await j.exportBackup();
    check(await storage.restoreBackup(newer,space).then(()=>false,e=>e.message==='TARGET_NOT_EMPTY'),
      'a newer self-export is not a duplicate import');
    check(await storage.restoreBackup(file,space).then(()=>false,e=>e.message==='TARGET_NOT_EMPTY') &&
      await j.exportBackup()===newer,'no overwrite of newer target');
    const round=await storage.restoreBackup(newer);
    const reopened=await storage.openJournal(round.space);
    try { check(await reopened.exportBackup()===newer,'second generation multiorigin roundtrip'); }
    finally {reopened.close();}
    const {backupTools}=await import('./lab.mjs');
    const box=document.createElement('div');
    const ui=backupTools(box,space);
    await ui.prepare();
    const link=box.querySelector('a[download]');
    check(link.href.startsWith('blob:') && link.download.endsWith('.json'),'manual export prepared locally');
    const report=await ui.restore(new File([newer],'synthetic.json'));
    check(report.count===6 && report.space!==space && box.dataset.stage==='verified','manual restore in distinct verified space');
    await ui.restore(new File(['bad'],'bad.json'));
    check(box.dataset.stage==='rejected' && await j.exportBackup()===newer,'manual bad file refused without overwrite');
  } finally { j.close(); }
  return {passed,state:null};
}
