import {canonical,equal,rebuild} from './replay.mjs';

// This is a synthetic interchange format. The checksum detects damage, not forgery.
export const MAX_BYTES = 16*1024*1024;
export const MAX_EVENTS=30000, MAX_PROFILES=512, PAGE=256;
const encoder = new TextEncoder();
async function hash(text) {
  const bytes = await crypto.subtle.digest('SHA-256',encoder.encode(text));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
export const digest=body=>hash(canonical(body));
function bounded(text) {
  // Both synthetic schemas are ASCII. Limit dense/deep input before JSON.parse or canonicalization.
  if (typeof text!=='string' || text.length>MAX_BYTES || /[^\x20-\x7e]/.test(text))
    throw Error('BACKUP_SIZE');
  let depth=0, containers=0, separators=0, inString=false, start=0;
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(inString) {
      if(i-start>512) throw Error('BACKUP_STRUCTURE');
      if(c==='\\') i++;
      else if(c==='"') inString=false;
    } else if(c==='"') {inString=true;start=i;}
    else if(c==='['||c==='{') {
      if(++depth>16 || ++containers>160000) throw Error('BACKUP_STRUCTURE');
    } else if(c===']'||c==='}') depth--;
    else if((c===','||c===':') && ++separators>1800000) throw Error('BACKUP_STRUCTURE');
  }
  return text;
}
function limits(entries,compact=false) {
  if (!Array.isArray(entries) || !entries.length || entries.length>MAX_PROFILES) throw Error('PROFILE_LIMIT');
  let count=0;
  for(const entry of entries) {
    if(!entry || typeof entry!=='object' || Array.isArray(entry) || !Array.isArray(entry.rows) || !entry.rows.length ||
       Object.keys(entry).length!==2 || !Object.hasOwn(entry,'state') ||
       !entry.state || typeof entry.state!=='object' || Array.isArray(entry.state) ||
       typeof entry.state.profileId!=='string' || !entry.state.head || typeof entry.state.head!=='object' || Array.isArray(entry.state.head)) throw Error('INVALID_ENTRY');
    if((count+=entry.rows.length)>MAX_EVENTS) throw Error('INVALID_ENTRY');
    for(const row of entry.rows) {
      if(compact && Array.isArray(row)) {
        if(row.length<13 || row.length>16) throw Error('INVALID_ROW');
        continue;
      }
      if(!row || typeof row!=='object' || Array.isArray(row) || !row.event || typeof row.event!=='object' || Array.isArray(row.event))
        throw Error('INVALID_ROW');
    }
  }
  return count;
}
function manifest(entries) {
  const count=limits(entries);
  const ids = new Set(), profiles = new Set(), attempts = new Set(), presentations = new Set();
  const versions = new Set();
  for (const entry of entries) {
    const {rows,state} = entry;
    if (profiles.has(state.profileId)) throw Error('DUPLICATE_PROFILE');
    profiles.add(state.profileId);
    if (!equal(rebuild(rows,state.head),state)) throw Error('STATE_MISMATCH');
    for (const {event:e} of rows) {
      if(e.schema!==1) throw Error('USE_PARTS');
      if (ids.has(e.eventId)) throw Error('DUPLICATE_EVENT');
      ids.add(e.eventId);
      if (e.type==='presented') {
        if (attempts.has(e.attemptId) || presentations.has(e.presentationId)) throw Error('DUPLICATE_ATTEMPT');
        attempts.add(e.attemptId); presentations.add(e.presentationId);
      }
      const c=e.context;
      versions.add(canonical([c.course,c.bundle,c.policy,c.skillVersion,c.revision]));
    }
  }
  const ordered=[...entries].sort((a,b)=>a.state.profileId<b.state.profileId ? -1 : 1);
  return {format:'rahal-synthetic',version:1,reader:1,contract:1,count,
    versions:[...versions].sort().map(s=>JSON.parse(s)), entries:ordered};
}
// Wire v2 only. Store context once, at presentation. All other fields are either
// explicit or constants of the validated v1 contract, never inferred from today's content.
const fields='profileId planId sessionId day zone subject track course unit skill skillVersion item revision family situation form bundle policy planVersion slot turn order purpose'.split(' ');
function pack(r) {
  const e=r.event;
  const a=[r.sourceId,r.sourceSeq,r.localSeq,r.priorAttempt,r.reward,r.previousSeal,r.seal,
    e.type,e.eventId,e.time,e.attemptId,e.presentationId];
  if(e.type==='presented') a.push(fields.map(k=>e.context[k]));
  else {
    a.push(e.previous);
    if(e.type==='answered') a.push(e.score,e.reason,e.support);
  }
  return a;
}
function expand(entry) {
  const open=new Map();
  const {rows}=entry;
  for(let i=0;i<rows.length;i++) {
    const a=rows[i];
    if(!Array.isArray(a) || a.length!==(a[7]==='answered'?16:13)) throw Error('INVALID_ROW');
    const [sourceId,sourceSeq,localSeq,priorAttempt,reward,previousSeal,seal,type,eventId,time,attemptId,presentationId,data]=a;
    const event={schema:1,type,eventId,time,attemptId,presentationId};
    if(type==='presented') {
      if(!Array.isArray(data)||data.length!==fields.length || open.size>=9 || open.has(attemptId)) throw Error('INVALID_CONTEXT');
      event.context=Object.fromEntries(fields.map((k,j)=>[k,data[j]]));
      if(!Array.isArray(event.context.order)||event.context.order.length>8) throw Error('INVALID_ORDER');
      open.set(attemptId,event.context);
    } else {
      const context=open.get(attemptId);
      if(!context || !['hinted','answered'].includes(type)) throw Error('UNKNOWN_ATTEMPT');
      event.context={...context,order:[...context.order]};
      event.previous=data;
      if(type==='answered') {
        Object.assign(event,{score:a[13],reason:a[14],support:a[15],response:'choice'});
        open.delete(attemptId);
      }
    }
    rows[i]={event,sourceId,sourceSeq,localSeq,priorAttempt,reward,previousSeal,seal,delivery:'local_only'};
  }
}
function serialize(entries,version) {
  const body=manifest(entries);
  if(version===undefined) version=body.count>PAGE?2:1;
  if(version===2 && body.count>PAGE) {
    body.version=2;
    body.entries=body.entries.map(({state,rows})=>({state,rows:rows.map(pack)}));
  } else if(version!==1) throw Error('UNKNOWN_BACKUP');
  return canonical(body);
}
export async function encode(entries,version) {
  // Capture verified bytes before the first await. No mutable input survives in the digest path.
  const body=serialize(entries,version);
  if(body.length>MAX_BYTES) throw Error('BACKUP_SIZE');
  return bounded(`{"body":${body},"digest":"${await hash(body)}"}`);
}
export async function verifiedBackup(text) {
  const input=bounded(text);
  let parsed;
  try { parsed=JSON.parse(input); } catch { throw Error('UNKNOWN_BACKUP'); }
  if (!parsed || parsed.body?.format!=='rahal-synthetic' || ![1,2].includes(parsed.body.version) ||
      typeof parsed.digest!=='string' || !/^[a-f0-9]{64}$/.test(parsed.digest)) throw Error('UNKNOWN_BACKUP');
  const {body,digest:expected}=parsed;
  if(limits(body.entries,body.version===2)!==body.count || (body.version===2 && body.count<=PAGE)) throw Error('INVALID_COUNT');
  // Canonical representation disallows duplicate keys, trailing data and unknown fields.
  const payload=canonical(body);
  if (`{"body":${payload},"digest":"${expected}"}`!==text || await hash(payload)!==expected) throw Error('DAMAGED_BACKUP');
  if(body.version===2) body.entries.forEach(expand);
  const checked=manifest(body.entries);
  checked.version=body.version;
  if (!equal(checked,body)) throw Error('INCONSISTENT_BACKUP');
  return {entries:body.entries,digest:expected,version:body.version};
}
export async function decode(text) {
  return (await verifiedBackup(text)).entries;
}
