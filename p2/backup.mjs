import {canonical,equal,rebuild} from './replay.mjs';

// This is a synthetic interchange format. The checksum detects damage, not forgery.
export const MAX_BYTES = 16*1024*1024;
const encoder = new TextEncoder();
export async function digest(body) {
  const bytes = await crypto.subtle.digest('SHA-256',encoder.encode(canonical(body)));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
function bounded(text) {
  if (typeof text!=='string' || text.length>MAX_BYTES || encoder.encode(text).byteLength>MAX_BYTES)
    throw Error('BACKUP_SIZE');
  return text;
}
function manifest(entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length>512) throw Error('PROFILE_LIMIT');
  const ids = new Set(), profiles = new Set(), attempts = new Set(), presentations = new Set();
  const versions = new Set();
  let count=0;
  for (const entry of entries) {
    const {rows,state} = entry;
    if (!equal(entry,{rows,state}) || !Array.isArray(rows) || (count+=rows.length)>30000)
      throw Error('INVALID_ENTRY');
    if (profiles.has(state.profileId)) throw Error('DUPLICATE_PROFILE');
    profiles.add(state.profileId);
    if (!equal(rebuild(rows,state.head),state)) throw Error('STATE_MISMATCH');
    for (const {event:e} of rows) {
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
export async function encode(entries) {
  const body=manifest(structuredClone(entries));
  bounded(canonical(body));
  return bounded(canonical({body,digest:await digest(body)}));
}
export async function verifiedBackup(text) {
  const parsed=JSON.parse(bounded(text));
  if (!parsed || parsed.body?.format!=='rahal-synthetic' || parsed.body.version!==1 ||
      typeof parsed.digest!=='string' || !/^[a-f0-9]{64}$/.test(parsed.digest)) throw Error('UNKNOWN_BACKUP');
  const {body,digest:expected}=parsed;
  // Canonical representation disallows duplicate keys, trailing data and unknown fields.
  if (canonical({body,digest:expected})!==text || await digest(body)!==expected) throw Error('DAMAGED_BACKUP');
  if (!equal(manifest(body.entries),body)) throw Error('INCONSISTENT_BACKUP');
  return {entries:body.entries,digest:expected};
}
export async function decode(text) {
  return (await verifiedBackup(text)).entries;
}
