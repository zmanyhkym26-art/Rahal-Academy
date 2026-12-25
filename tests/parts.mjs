import {openSegments,importRows,importBackup} from '../p2/segments.mjs';
import * as api from '../p2/parts.mjs';
import {trace,original} from './perf.mjs';
import {example,answer} from '../p2/events.mjs';
import {equal} from '../p2/replay.mjs';
import {encode} from '../p2/backup.mjs';
import {fixture} from './volume.mjs';

export async function run() {
  const passed=[];
  const check=(ok,msg)=>{if(!ok) throw Error(msg);passed.push(msg);};
  async function refused(fn,code) {
    if(!code) throw Error('refusal assertion requires an expected error code');
    try {await fn();return false;} catch(e) {return code.endsWith('*') ? (e.message||'').startsWith(code.slice(0,-1)) : (e.message===code || e.name===code);}
  }
  const c=example();
  check(typeof api.restoreParts==='function','archive API available');
  const ui=await import('./transfer.mjs');
  check(typeof ui.mountTransfer==='function','archive UI available');
  const box=document.createElement('div'), tools=ui.mountTransfer(box);
  const smallFile=await encode(fixture(true,20));
  const first=await tools.restore(new File([smallFile],'v1.json'));
  check(!!first && box.dataset.stage==='verified','manual legacy import');
  const download=await tools.prepare();
  check(download instanceof Blob && !!box.querySelector('a[download]'),'manual linked download');
  const next=await tools.restore(new File([download],'v3.rah'));
  check(!!next&&first!==next,'manual independent restore');
  await tools.restore(new File(['oops'],'bad.rah'));
  check(box.dataset.stage==='rejected' && (await tools.prepare()).size===download.size,'manual bad file keeps active source');
  const sacrificial=await importRows(trace(c,65));
  try {
    const archive=await sacrificial.exportParts(), space=crypto.randomUUID();
    const proto=IDBObjectStore.prototype, put=proto.put;
    let cancelled=false;
    proto.put=function(...args) {
      const r=put.apply(this,args);
      if(this.name==='meta' && args[0]==='active' && args[1]==='status' && this.transaction.db.name.endsWith(space))
        r.addEventListener('success',()=>{cancelled=true;this.transaction.abort();});
      return r;
    };
    try {check(await refused(()=>api.restoreParts(archive,space),'AbortError') && cancelled,'abort after activation request');}
    finally {proto.put=put;}
    check(await refused(()=>openSegments(space),'INCOMPLETE'),'activation rollback keeps staging inaccessible');
    check((await sacrificial.exportParts()).index===archive.index,'activation rollback leaves source intact');
  } finally {sacrificial.close();}
  // This malformed index must fail the depth budget *before* parsing.
  const malformed='{"label":" ] ] ] ] ","other":'+ '['.repeat(9)+'0'+']'.repeat(9)+'}';
  const parse=JSON.parse;
  let parsed=false;
  JSON.parse=function(text,...args) {if(text===malformed) parsed=true;return parse.call(this,text,...args);};
  try {check(await refused(()=>api.restoreParts({index:malformed,parts:[]}),'INVALID_ARCHIVE') && !parsed,'reject excess depth before JSON.parse');}
  finally {JSON.parse=parse;}
  check(await refused(()=>api.restoreParts({index:'null',parts:[]}),'INVALID_ARCHIVE'),'null index is a domain error');
  check(await refused(()=>api.container({index:'null',parts:[]}),'INVALID_ARCHIVE'),'null index container is a domain error');
  const badHead=await import('../p2/replay.mjs').then(r=>r.canonical({
    body:{format:'rahal-parts',version:3,count:1,heads:[[c.profileId,null]],blocks:[[0,1,'0'.repeat(64)]]},
    seal:'0'.repeat(64)
  }));
  check(await refused(()=>api.restoreParts({index:badHead,parts:[]}),'INVALID_ARCHIVE'),'null head state is a domain error');
  const legacy=await original(c,30001);
  try {
    check(await refused(()=>legacy.exportBackup(),'EXPORT_LIMIT'),'legacy single file refuses overflow');
    check(typeof legacy.exportParts==='function','old database bridge');
    const converted=await api.restoreParts(await legacy.exportParts());
    try {check(equal(await converted.audit(c),await legacy.audit(c)),'legacy 30001 bridge matches');}
    finally {converted.close();}
  } finally {legacy.close();}
  const j=await importRows(trace(c,30001));
  try {
    check(await refused(()=>j.exportBackup(),'EXPORT_LIMIT'),'old format remains bounded');
    const t=performance.now(), a=await j.exportParts(), {index,parts}=a;
    const ms=Math.round(performance.now()-t), big=api.container(a);
    check(parts.length>1 && parts.every(p=>p.size<=1048576),'bounded parts');
    const reloaded=await api.split(new File([big],'transfer.rah'));
    check(reloaded.parts.length===parts.length,'unified index');
    const broken=[...parts];
    broken[1]=new Blob(['x',parts[1].slice(1)]);
    for(const [label,bad] of [['missing',parts.slice(1)],['damaged',broken],['duplicate',[parts[0],...parts.slice(0,-1)]],
      ['order',parts.toReversed()],['oversize',[new Blob(['0'.repeat(1048577)]),...parts.slice(1)]]]) {
      check(await refused(()=>api.restoreParts({index,parts:bad}),'INVALID_ARCHIVE'),'refuse '+label);
    }
    check(await refused(()=>api.restoreParts({index:index.slice(0,-1),parts}),'INVALID_ARCHIVE'),'refuse truncated index');
    check(await refused(()=>api.split(big.slice(0,big.size-1)),'INVALID_ARCHIVE'),'container missing byte');
    check(await refused(()=>api.split(new Blob([big,'!'])),'INVALID_ARCHIVE'),'container extra byte');
    const small=await importRows(trace(example(),129));
    try {
      const bundle=await small.exportParts(), space=crypto.randomUUID(), proto=IDBObjectStore.prototype, add=proto.add;
      let events=0;
      proto.add=function(...args) {
        const r=add.apply(this,args);
        if(this.name==='pages' && this.transaction.db.name.endsWith(space) && ++events===2)
          r.addEventListener('success',()=>this.transaction.abort());
        return r;
      };
      try {check(await refused(()=>api.restoreParts(bundle,space),'AbortError') && events===2,'abort mid-restore');}
      finally {proto.add=add;}
      check(await refused(()=>openSegments(space),'INCOMPLETE'),'no partially visible journal');
      check(await refused(()=>api.restoreParts(bundle,j.space),'TARGET_NOT_EMPTY'),'do not overwrite original');
      const retry=await api.restoreParts(bundle);
      try {
        check(equal(await retry.audit(c),await small.audit(c)) && (await retry.exportParts()).index===bundle.index,
          'retry after mid-restore matches source');
      } finally {retry.close();}
      const parsed=JSON.parse(bundle.index), forgedOut=api.writer();
      let swapped=false;
      for(const part of bundle.parts) {
        const lines=(await part.text()).trimEnd().split('\n');
        if(!swapped && lines.length>1) {[lines[0],lines[1]]=[lines[1],lines[0]];swapped=true;}
        for(const line of lines) forgedOut.add(line);
      }
      const forged=await forgedOut.finish({count:parsed.body.count,heads:parsed.body.heads});
      let forgedError=null;
      try {await api.restoreParts(forged);} catch(e) {forgedError=e.message||e.name;}
      check(forgedError==='PAGE_ORDER','reject re-signed semantically corrupt archive: '+forgedError);
    } finally {small.close();}
    const started=performance.now(), copy=await api.restoreParts(reloaded), id=copy.space;
    copy.close();
    const restoredMs=Math.round(performance.now()-started);
    const reopened=await openSegments(id);
    try {
      const again=await reopened.exportParts();
      check(again.index===index,'re-export matches all part digests after restart');
      check(equal(await j.audit(c),await reopened.audit(c)),'identical verified summary');
      const last=await reopened.resume(c);
      check(last.localSeq===30001 && last.event.type==='presented','30001st event retained');
      await reopened.takeOver(c,1);
      check((await reopened.append(answer(last.event,1))).localSeq===30002,'resume restored attempt');
      check((await j.audit(c)).head.localSeq===30001,'source unchanged');
    } finally {reopened.close();}
    passed.push(`30001 events, parts=${parts.length} totalBytes=${big.size} exportMs=${ms} restoreMs=${restoredMs}`);
  } finally {j.close();}
  for(const version of [1,2]) {
    const file=await encode(fixture(true,160),version), old=await importBackup(file);
    try { check((await old.exportBackup(version))===file,`v${version} import byte-identical`); }
    finally {old.close();}
  }
  return {passed,state:null};
}
