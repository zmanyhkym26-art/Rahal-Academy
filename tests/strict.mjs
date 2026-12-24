import * as engine from '../p2/segments.mjs';
import {reserve,answer,example} from '../p2/events.mjs';
import {trace} from './perf.mjs';
import {equal} from '../p2/replay.mjs';
export async function damage(space,store,key,change) {
  const db=await new Promise((resolve,reject)=>{
    const r=indexedDB.open('rahal.p2.synthetic.scale.'+space);
    r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
  });
  try {
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(store,'readwrite'), s=tx.objectStore(store), r=s.get(key);
      tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
      r.onsuccess=()=>s.put(change(r.result),key);
    });
  } finally {db.close();}
}
export async function run() {
  const passed=[];
  function check(value,msg) { if(!value) throw Error(msg); passed.push(msg); }
  const fails=(promise,code)=>promise.then(()=>false,e=>e.message===code);
  check(typeof engine.openSegments==='function','incremental storage available');
  const c=example(), probe=await engine.importRows(trace(c,130));
  const writer=await engine.openSegments(probe.space);
  const proto=IDBObjectStore.prototype, put=proto.put;
  try {
    await writer.takeOver(c,1);
    await damage(probe.space,'pages',[c.profileId,0],x=>x.replace('presented','damaged'));
    let cut=false;
    proto.put=function(...args) {
      const r=put.apply(this,args);
      if(!cut && this.name==='meta' && args[0]==='blocked') r.addEventListener('success',()=>{cut=true;this.transaction.abort();});
      return r;
    };
    await probe.audit(c).catch(()=>{});
    check(cut && await fails(writer.append(reserve({...c,slot:600})),'CORRUPT'),'retry quarantine after abort fences cached writer');
  } finally {proto.put=put;probe.close();writer.close();}
  const suspect=await engine.importRows(trace(c,130));
  const bystander=await engine.openSegments(suspect.space);
  const get=proto.get;
  try {
    await bystander.takeOver(c,1);
    await damage(suspect.space,'pages',[c.profileId,0],x=>x.replace('presented','damaged'));
    let fence, fenced=false, aborted=false;
    proto.put=function(...args) {
      if(this.name==='meta' && args[0]==='blocked') {
        fence=this.transaction;
        fence.addEventListener('complete',()=>{fenced=true;});
      }
      return put.apply(this,args);
    };
    proto.get=function(...args) {
      const r=get.apply(this,args);
      if(fence && this.transaction!==fence && !aborted && this.name==='meta' && args[0]==='book') {
        r.addEventListener('success',()=>{aborted=true;this.transaction.abort();});
      }
      return r;
    };
    const detected=await suspect.audit(c).then(()=>'accepted',e=>e.message);
    const refused=await bystander.append(reserve({...c,slot:601})).then(()=>'accepted',e=>e.message);
    if(!fenced || !aborted || detected!=='CORRUPT' || refused!=='CORRUPT')
      throw Error('diagnostic abort: '+JSON.stringify({fenced,aborted,detected,refused}));
    passed.push('diagnostic abort cannot roll back fence');
  } finally {proto.get=get;proto.put=put;suspect.close();bystander.close();}
  const invalid={profileId:{toString:null}}, errors=[];
  for(const name of ['ownership','takeOver']) {
    const owner=await engine.openSegments(), peer=await engine.openSegments(owner.space);
    try {
      const event=reserve(c);
      await owner.append(event);
      const rejects=await fails(owner[name](invalid,1),'INVALID_PROFILE');
      if(!rejects || owner.blocked()) errors.push(name);
      else {
        await peer.takeOver(c,1); await peer.append(answer(event,1));
        check((await owner.audit(c)).head.localSeq===2,'malformed '+name+' leaves both handles healthy');
      }
    } finally {owner.close();peer.close();}
  }
  if(errors.length) throw Error('malformed ownership input quarantined healthy DB: '+errors.join(','));
  const j=await engine.openSegments(crypto.randomUUID());
  const k=await engine.openSegments(j.space);
  try {
    for(const call of [()=>j.audit({profileId:'bad'}),()=>j.summary({}),()=>j.resume(null),()=>j.history({})]) {
      let code;
      try {await call();} catch(e) {code=e.message;}
      if(!code || code==='CORRUPT'||j.blocked()) throw Error('invalid caller froze healthy storage');
    }
    check(!j.blocked()&&!k.blocked(),'bad input not corruption');
    const p=reserve(c), a=answer(p,1);
    await j.append(p);
    const twin=await Promise.all([j.append(a),j.append(a)]);
    check(twin[0].reward && equal(twin[0],twin[1]) && (await j.audit(c)).head.localSeq===2,'one receipt and reward');
    check(await fails(j.append({...a,score:0}),'EVENT_CONFLICT'),'identity conflict');
    check(await fails(j.append(reserve(c)),'OPPORTUNITY_TAKEN'),'slot protected');
    check(await fails(j.append(reserve({...c,turn:2,skill:2})),'INVALID_TURN'),'skill switch denied');
    await k.takeOver(c,1);
    const retry=reserve({...c,turn:2,item:2});
    check(await fails(j.append(retry),'NOT_OWNER'),'stale tab fenced');
    check((await k.append(retry)).priorAttempt===p.attemptId,'retry linked after transfer');
    check(equal(await j.append(a),twin[0]),'stale receipt read only');
    const proto=IDBObjectStore.prototype, put=proto.put;
    for(const target of ['pages','states','meta']) {
      let cut=false;
      proto.put=function(...args) {
        const r=put.apply(this,args);
        if(this.name===target) r.addEventListener('success',()=>{ if(!cut){cut=true;this.transaction.abort();} });
        return r;
      };
      try {check(await k.append(answer(retry,1)).then(()=>false,e=>cut && e.name==='AbortError'),'rollback '+target);}
      finally {proto.put=put;}
      if((await k.audit(c)).head.localSeq!==3) throw Error('partial write');
    }
    check(!(await k.append(answer(retry,1))).reward,'no extra reward');
    const orphan=example();
    await damage(k.space,'pages',[orphan.profileId,0],()=> 'not ours');
    check(await fails(k.append(reserve(orphan)),'CORRUPT'),'never overwrite an unexpected page');
  } finally { j.close(); k.close(); }
  const mutation=x=>x.replace('presented','damaged');
  const times=[];
  for(const [kind,n] of [['old',0],['boundary',1],['fresh',2],['state',-1],['open',0],['export',0],['tail',2]]) {
    const source=await engine.importRows(trace(c,132)), space=source.space;
    await source.takeOver(c,1);
    const other=await engine.openSegments(space);
    try {
      const badKey=n<0?c.profileId:[c.profileId,n];
      await damage(space,n<0?'states':'pages',badKey,x=>n<0?{...x,skills:{}}:mutation(x));
      const t=performance.now(), newEvent=reserve({...c,slot:1001});
      if(kind==='open') check(await fails(engine.openSegments(space),'CORRUPT'),'full on open');
      else if(kind==='export') check(await fails(source.exportBackup(),'CORRUPT'),'full before export');
      else if(kind==='fresh'||kind==='state') check(await fails(source.append(newEvent),'CORRUPT'),'save detects '+kind);
      else {
        if(kind==='old') await source.append(newEvent);
        while(!source.blocked() && performance.now()-t<10000) await new Promise(r=>setTimeout(r,20));
        check(source.blocked(),'periodic detects '+kind);
        times.push(Math.ceil(performance.now()-t));
      }
      check(await fails(other.append(reserve({...c,slot:1002})),'CORRUPT'),'cross handle freeze '+kind);
      check(await fails(engine.openSegments(space),'CORRUPT'),'no auto repair '+kind);
    } finally {source.close();other.close();}
  }
  const large=await engine.importRows(trace(c,30000));
  try {
    await large.takeOver(c,1);
    const marker=performance.now();
    await damage(large.space,'pages',[c.profileId,455],mutation);
    const samples=[];
    for(let i=0;!large.blocked()&&performance.now()-marker<20000;i++) {
      const begin=performance.now();
      try {
        const p=reserve({...c,slot:20000+i});
        await large.append(p);await large.append(answer(p,0));
        samples.push(Math.round(performance.now()-begin));
      } catch(e) { if(e.message!=='CORRUPT') throw e; }
      await new Promise(r=>setTimeout(r,35));
    }
    check(large.blocked(),'old page detected with concurrent learning at 30k');
    times.push(Math.ceil(performance.now()-marker));
    passed.push('concurrent pairs='+samples.length+' maxPairMs='+Math.max(0,...samples));
    check(await fails(large.append(reserve({...c,slot:44444})),'CORRUPT'),'quarantined after detection');
  } finally {large.close();}
  passed.push('detectionMs='+times.join(',')+' maximum='+Math.max(...times));
  const peer=window.open('/peer','_blank');
  const tab=await engine.openSegments(crypto.randomUUID());
  try {
    for(let i=0;!peer?.openSecond && i<120;i++) await new Promise(r=>setTimeout(r,40));
    const remote=await peer.openSecond(tab.space), p=reserve(c);
    await tab.append(p);
    const race=await Promise.allSettled([remote.takeOver(c,1),tab.takeOver(c,1)]);
    check(race.filter(x=>x.status==='fulfilled').length===1,'one real window wins');
    const [winner,loser]=race[0].status==='fulfilled'?[remote,tab]:[tab,remote];
    const a=answer(p,1);
    check(await fails(loser.append(a),'NOT_OWNER'),'real window fenced');
    await Promise.all([winner.append(a),winner.append(a)]);
    check((await tab.history(c)).filter(r=>r.reward).length===1,'one cross-window reward');
    await damage(tab.space,'meta','book',x=>({...x,stamp:'bad'}));
    check(await fails(tab.append(reserve({...c,slot:2})),'CORRUPT')&&await fails(remote.append(a),'CORRUPT'),'real windows both quarantined');
    remote.close();
  } finally {tab.close();peer?.rahPeer?.close();peer?.close();}
  return {passed,state:null};
}
