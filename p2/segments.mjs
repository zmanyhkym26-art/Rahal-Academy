// Group A synthetic-only journal. Never open or upgrade the previous namespace.
import {validate} from './events.mjs';
import {reader,empty,advance,canonical,equal,scope,isId,retryLink,checksum,textSeal} from './replay.mjs';
import {encode,decode,MAX_PROFILES,MAX_EVENTS} from './backup.mjs';
export const WIDTH=64, MAX_ROWS=100000, PAGE_BYTES=128*1024;
const namespace='rahal.p2.synthetic.scale.', stores=['meta','pages','states'];
const uuid=()=>crypto.randomUUID();
const corrupt=()=>{throw Error('CORRUPT');};
const sealed=value=>({value,stamp:checksum(value)});
const book=()=>({source:uuid(),count:0,profiles:{}});
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
const key=(c,turn=c.turn)=>[c.profileId,c.planId,c.slot,turn].join(':');
const pos=n=>Math.floor((n-1)/WIDTH);
const keys=b=>Object.keys(b.profiles).sort().flatMap(id=>b.profiles[id].pages.map((_,i)=>[id,i]));
function connect(space,createOnly=false) {
  if(!isId(space)) throw Error('INVALID_SPACE');
  return new Promise((ok,no)=>{
    const r=indexedDB.open(namespace+space,1);
    let fresh=false;
    r.onupgradeneeded=()=>{
      fresh=true;
      for(const s of stores) r.result.createObjectStore(s);
      const meta=r.transaction.objectStore('meta');
      meta.add(sealed(book()),'book');
      meta.add(createOnly?'staging':'active','status');
    };
    r.onerror=()=>no(r.error);
    r.onsuccess=()=>{
      const db=r.result;
      if(!fresh && createOnly) {db.close();no(Error('TARGET_NOT_EMPTY'));return;}
      db.onversionchange=()=>db.close(); ok(db);
    };
  });
}
// Inside the callback await only requests from this same IDB transaction.
async function atomic(db,operation) {
  const tx=db.transaction(stores,'readwrite',{durability:'strict'});
  const finished=new Promise((ok,no)=>{
    tx.oncomplete=()=>ok(null);
    tx.onabort=()=>ok(tx.error??new DOMException('Aborted','AbortError'));
  });
  const api=Object.fromEntries(stores.map(k=>[k,tx.objectStore(k)]));
  let result;
  try {result=await operation(api);}
  catch(e) {
    try {tx.abort();} catch {throw await finished??e;}
    await finished; throw e;
  }
  const error=await finished;
  if(error) throw error;
  return result;
}
function directory(wrapped) {
  try {
    const b=wrapped.value;
    if(!equal(wrapped,sealed(b))||!isId(b.source)||!Number.isSafeInteger(b.count)||b.count<0||b.count>MAX_ROWS||
        Object.keys(b.profiles).length>MAX_PROFILES) corrupt();
    let total=0;
    for(const [id,p] of Object.entries(b.profiles)) {
      if(!isId(id)||!isId(p.owner)||!Number.isSafeInteger(p.generation)||p.generation<1||
         !Number.isSafeInteger(p.head.localSeq)||p.head.localSeq<1||!Array.isArray(p.pages)||
         p.pages.length!==pos(p.head.localSeq)+1) corrupt();
      total+=p.head.localSeq;
    }
    if(total!==b.count) corrupt();
    return b;
  } catch {corrupt();}
}
function unpack(text) {
  if(typeof text!=='string'||text.length>PAGE_BYTES||/[^ -~]/.test(text)) corrupt();
  const a=JSON.parse(text);
  if(!Array.isArray(a)||!a.length||a.length>WIDTH||canonical(a)!==text) corrupt();
  return a;
}
function verifyPage(b,id,i,text) {
  const p=b.profiles[id];
  if(typeof text!=='string'||text.length>PAGE_BYTES||textSeal(text)!==p.pages[i]) corrupt();
}
function witness(state,p) {
  if(!state || checksum(state)!==p.stamp || !equal(state.head,p.head)) corrupt();
}
function addressBook() {
  const events=new Map(), attempts=new Set(), presentations=new Set(), turns=new Map();
  return {events,turns,check(e) {
    if(events.has(e.eventId)) throw Error('EVENT_CONFLICT');
    if(e.type==='presented' && (attempts.has(e.attemptId)||presentations.has(e.presentationId)||turns.has(key(e.context))))
      throw Error('OPPORTUNITY_TAKEN');
  },index(row) {
    const e=row.event;
    this.check(e);
    const address=[e.context.profileId,row.localSeq];
    events.set(e.eventId,address);
    if(e.type==='presented') {attempts.add(e.attemptId);presentations.add(e.presentationId);}
    if(e.type!=='planned') turns.set(key(e.context),address);
  }};
}
// Rebuild all derived indexes from the log; no saved checkpoint is trusted here.
async function replay(s,b,visit,install=false) {
  const addresses=addressBook(), states=new Map();
  const order=keys(b);
  if(!equal(await req(s.pages.getAllKeys()),order) || !equal(await req(s.states.getAllKeys()),install?[]:Object.keys(b.profiles).sort())) corrupt();
  for(const id of Object.keys(b.profiles).sort()) {
    const p=b.profiles[id], verify=reader(id);
    for(let i=0;i<p.pages.length;i++) {
      const text=await req(s.pages.get([id,i]));
      verifyPage(b,id,i,text);
      const rows=unpack(text);
      if(rows.length!==Math.min(WIDTH,p.head.localSeq-i*WIDTH)) corrupt();
      for(const row of rows) addresses.index(verify.accept(row));
      visit?.(id,i,text,rows);
    }
    const state=verify.finish(p.head);
    if(install) {p.stamp=checksum(state); s.states.add(state,id);}
    else {
      witness(state,p);
      if(!equal(await req(s.states.get(id)),state)) corrupt();
    }
    states.set(id,state);
  }
  if(addresses.events.size!==b.count) corrupt();
  return {addresses,states};
}
function newProfile(owner) {return {owner,generation:1,head:empty(owner).head,pages:[],stamp:null};}
function checkCapacity(b) {
  if(b.count>MAX_ROWS||Object.keys(b.profiles).length>MAX_PROFILES) throw Error('CAPACITY');
}
// Fresh location only. Interrupted imports never acquire an active status.
export async function installPages(iterable,space=uuid(),expected) {
  const db=await connect(space,true), b=book();
  try {
    let last='';
    for await(const text of iterable) {
      const rows=unpack(text), id=rows[0].event.context.profileId;
      if(!isId(id)||id<last) throw Error('PAGE_ORDER');
      last=id;
      const p=b.profiles[id]??=newProfile(uuid());
      if(p.head.localSeq%WIDTH || rows[0].localSeq!==p.head.localSeq+1) throw Error('PAGE_ORDER');
      const n=p.pages.length;
      p.pages.push(textSeal(text));
      p.head={localSeq:p.head.localSeq+rows.length,seal:rows.at(-1).seal};
      b.count+=rows.length; checkCapacity(b);
      await atomic(db,s=>req(s.pages.add(text,[id,n])));
    }
    if(!b.count || (expected && (expected.count!==b.count || !equal(heads(b),expected.heads)))) throw Error('IMPORT_MISMATCH');
    await atomic(db,async s=>{
      if(await req(s.meta.get('status'))!=='staging') throw Error('TARGET_NOT_EMPTY');
      await replay(s,b,null,true);
      s.meta.put(sealed(b),'book'); s.meta.put('active','status');
    });
  } finally {db.close();}
  return openSegments(space);
}
function *pages(rows) {
  let group=[];
  for(const r of rows) {
    if(group.length && (group.length===WIDTH || r.event.context.profileId!==group[0].event.context.profileId)) {
      yield canonical(group); group=[];
    }
    group.push(r);
  }
  if(group.length) yield canonical(group);
}
function heads(b) {return Object.keys(b.profiles).sort().map(id=>[id,b.profiles[id].head]);}
export const importRows=(rows,space)=>installPages(pages(rows),space);
export async function importBackup(text,space) {
  const entries=await decode(text);
  return importRows(entries.flatMap(e=>e.rows),space);
}
// Capture only validated primitives before queuing any replay or visitor.
function readProfile(c) {
  const id=c?.profileId;
  if(!isId(id)) throw Error('INVALID_PROFILE');
  return id;
}
function readScope(c) {
  const profileId=readProfile(c), {subject,track}=c;
  if(!['languages','math','science'].includes(subject)||!['en','zh','neutral'].includes(track)) throw Error('INVALID_SCOPE');
  return scope({profileId,subject,track});
}
// Checkpoint = complete projection + independently sealed directory of page witnesses.
// A cold tab or a change by another writer invalidates the volatile identity index.
export async function openSegments(space=uuid()) {
  const db=await connect(space), token=uuid();
  let cache, closed=false, frozen=false, quarantineFailure, timer, chain=Promise.resolve(), cursor=0;
  function close() {closed=true;clearTimeout(timer);db.close();}
  async function execute(mode,fn,visit) {
    if(frozen) throw quarantineFailure??Error('CORRUPT');
    if(closed) throw Error('CLOSED');
    let result, next, indexRow, detected=false;
    try {
      result=await atomic(db,async s=>{
        const status=await req(s.meta.get('status'));
        if(status==='staging') throw Error('INCOMPLETE');
        if(status==='blocked') {frozen=true;corrupt();}
        let b, verified;
        try {
          if(status!=='active') corrupt();
          const record=await req(s.meta.get('book'));
          b=directory(record);
          const changed=!cache || cache.snapshot!==canonical(b);
          if(mode==='sweep' && changed) verified={};
          else if(mode==='full'||changed) verified=await replay(s,b,visit);
          else verified=cache;
          const page=async (id,i)=>{
            const text=await req(s.pages.get([id,i]));
            verifyPage(b,id,i,text);return text;
          };
          const state=async id=>{
            const value=await req(s.states.get(id));
            witness(value,b.profiles[id]);
            if(verified.states && !equal(value,verified.states.get(id))) corrupt();
            return value;
          };
          const save=(row,projection)=>{
            const wrap=sealed(b);
            s.meta.put(wrap,'book');
            next={...verified,snapshot:canonical(b)};
            if(row) indexRow={row,projection};
          };
          next=mode==='sweep'?cache:{...verified,snapshot:canonical(b)};
          return await fn({b,s,verified,page,state,save});
        } catch(e) {
          // Invalid user actions are not evidence of damaged storage. No journal write
          // is queued before every integrity check has passed.
          if((e instanceof DOMException || ['OPPORTUNITY_TAKEN','EVENT_CONFLICT','NOT_OWNER','INVALID_TURN',
            'STALE_GENERATION','STALE_PLAN','INVALID_TRANSITION','OPEN_ATTEMPT','CAPACITY','EXPORT_LIMIT'].includes(e.message)) && verified) throw e;
          frozen=detected=true;
          s.meta.put('blocked','status');
        }
      });
    } catch(e) {
      if(!detected) throw e;
      // A successful put can still roll back. Retry only the fence, never the operation.
      try {await atomic(db,s=>req(s.meta.put('blocked','status')));}
      catch(cause) {
        quarantineFailure=Error('QUARANTINE_FAILED',{cause});
        throw quarantineFailure;
      }
    }
    if(detected) {
      // The fence has committed. A diagnostic request abort cannot undo it.
      try {await atomic(db,async s=>replay(s,directory(await req(s.meta.get('book')))));}
      catch { /* preserve original bytes */ }
      corrupt();
    }
    if(indexRow) {
      next.addresses.index(indexRow.row);
      next.states.set(indexRow.projection.profileId,indexRow.projection);
    }
    cache=next;
    return structuredClone(result);
  }
  function run(mode,fn,visit) {
    const pending=chain.then(()=>execute(mode,fn,visit));
    chain=pending.catch(()=>{}); return pending;
  }
  const full=(fn,visit)=>run('full',fn,visit);
  const fast=fn=>run('incremental',fn);
  async function sweep() {
    if(closed||frozen) return;
    try {
      const more=await run('sweep',async ({b,s,page,state})=>{
        const order=keys(b);
        if(!equal(await req(s.pages.getAllKeys()),order)||!equal(await req(s.states.getAllKeys()),Object.keys(b.profiles).sort())) corrupt();
        const group=order.slice(cursor,cursor+8);
        const ids=new Set(group.map(pair=>pair[0]));
        await Promise.all([...group.map(pair=>page(...pair)),...[...ids].map(id=>state(id))]);
        cursor+=group.length;
        if(cursor>=order.length) cursor=0;
        return cursor>0;
      });
      if(!closed&&!frozen) timer=setTimeout(sweep,more?16:1000);
    } catch(e) {
      if(closed||frozen) return;
      frozen=true;
      try {await atomic(db,s=>req(s.meta.put('blocked','status')));}
      catch(cause) {quarantineFailure=Error('QUARANTINE_FAILED',{cause});}
    }
  }
  try { await full(()=>true); }
  catch(e) {close();throw e;}
  timer=setTimeout(sweep,1000);
  return Object.freeze({space,close,blocked:()=>frozen,
    async audit(c) {
      const id=readProfile(c);
      return full(({verified:v})=>v.states.get(id)??empty(id));
    },
    async summary(c) {
      const id=readProfile(c);
      return full(({verified:v})=>v.states.get(id)??null);
    },
    scopes:()=>full(({verified:v})=>[...v.states.values()].flatMap(state=>Object.values(state.positions).map(e=>{
      const {profileId,subject,track}=e.context;return {profileId,subject,track};
    }))),
    async timeline(c) {
      const profile=readProfile(c), out=[];
      await full(()=>true,(id,i,text,rows)=>{if(id===profile) out.push(...rows);});
      return out;
    },
    async history(c) {
      const target=readScope(c), out=[];
      await full(()=>true,(id,i,text,rows)=>{if(id===target[0]) for(const r of rows) if(equal(scope(r.event.context),target)) out.push(r);});
      return out;
    },
    async resume(c) {
      const target=readScope(c);
      let last=null;
      await full(()=>true,(id,i,text,rows)=>{if(id===target[0]) for(const r of rows) if(r.event.type!=='planned'&&equal(scope(r.event.context),target)) last=r;});
      return last;
    },
    async exportParts() {
      const {writer}=await import('./parts.mjs');
      const output=writer();
      let failure;
      const cut=await full(({b})=>({count:b.count,heads:heads(b)}),(id,i,text)=>{
        if(!failure) try {output.add(text);} catch(e) {failure=e;}
      });
      if(failure) throw failure;
      if(!cut.count) throw Error('EMPTY_HISTORY');
      return output.finish(cut);
    },
    async exportBackup(version) {
      const byId=new Map();
      let collected=0;
      const entries=await full(({verified:v,b})=>{
        if(b.count>MAX_EVENTS) throw Error('EXPORT_LIMIT');
        return [...v.states.values()].map(state=>({state,rows:byId.get(state.profileId)}));
      },(id,i,text,rows)=>{
        if((collected+=rows.length)>MAX_EVENTS) {byId.clear();return;}
        if(!byId.has(id)) byId.set(id,[]);
        byId.get(id).push(...rows);
      });
      return encode(entries,version);
    },
    async ownership(c) {
      const id=readProfile(c);
      return fast(({b})=>{
        const p=b.profiles[id]; return {generation:p?.generation??0,writable:!p||p.owner===token};
      });
    },
    async takeOver(c,expected) {
      const id=readProfile(c);
      // Ownership changes must not write metadata to a journal whose state or tail is corrupt.
      const generation=await full(({b,save})=>{
        const p=b.profiles[id];
        if(!p||p.generation!==expected||!Number.isSafeInteger(expected+1)) throw Error('STALE_GENERATION');
        p.owner=token;p.generation++;save();return p.generation;
      });
      return generation;
    },
    async append(input) {
      const event=validate(input), c=event.context, id=c.profileId;
      return fast(async ({s,b,verified:v,page,state,save})=>{
        const p=b.profiles[id], n=p?.head.localSeq??0;
        if(!p) {
          const pageKey=IDBKeyRange.bound([id],[id,[]]);
          if(await req(s.states.count(id)) || await req(s.pages.count(pageKey))) corrupt();
        } else if(n%WIDTH===0 && await req(s.pages.count([id,n/WIDTH]))) corrupt();
        const projection=p?await state(id):empty(id);
        const tail=n?unpack(await page(id,pos(n))):[];
        if(n && (!equal(p.head,{localSeq:tail.at(-1).localSeq,seal:tail.at(-1).seal})||tail.length!==(n-1)%WIDTH+1)) corrupt();
        async function lookup([profile,num]) {
          const rows=profile===id && pos(num)===pos(n)?tail:unpack(await page(profile,pos(num)));
          const row=rows[(num-1)%WIDTH];
          if(row?.localSeq!==num||row.event.context.profileId!==profile) corrupt();
          return row;
        }
        const duplicate=v.addresses.events.get(event.eventId);
        if(duplicate) {
          const row=await lookup(duplicate);
          if(!equal(row.event,event)) throw Error('EVENT_CONFLICT');
          return row;
        }
        if(p && p.owner!==token) throw Error('NOT_OWNER');
        v.addresses.check(event);
        let prior=null;
        if(c.turn>1 && event.type==='presented') {
          const loc=v.addresses.turns.get(key(c,c.turn-1));
          prior=retryLink(c,loc?(await lookup(loc)).event:null);
        }
        const row=advance(projection,event,b.source,prior), number=pos(row.localSeq);
        const text=canonical(n%WIDTH?[...tail,row]:[row]);
        const entry=b.profiles[id]??=newProfile(token);
        entry.pages[number]=textSeal(text);entry.head=projection.head;entry.stamp=checksum(projection);
        b.count++;checkCapacity(b);
        if(text.length>PAGE_BYTES) throw Error('CAPACITY');
        s.pages.put(text,[id,number]);s.states.put(projection,id);
        save(row,projection);return row;
      });
    }
  });
}
