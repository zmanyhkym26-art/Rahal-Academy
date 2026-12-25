import {learningDay,validate,skillKey} from './events.mjs';

export function canonical(value) {
  return JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k,v[k]])) : v);
}
// IndexedDB may hold cyclic/non-JSON values. Do not stringify them into false matches.
export function equal(a,b,depth=0) {
  if (depth>24 || typeof a !== typeof b) return false;
  if (a===null || b===null || typeof a==='string' || typeof a==='boolean') return a===b;
  if (typeof a==='number') return Number.isFinite(a) && a===b;
  if (typeof a!=='object' || Array.isArray(a)!==Array.isArray(b)) return false;
  const keys=Object.keys(a);
  if (keys.length!==Object.keys(b).length) return false;
  if (Array.isArray(a)) {
    if (a.length!==b.length || keys.length!==a.length) return false;
  } else if (Object.getPrototypeOf(a)!==Object.prototype || Object.getPrototypeOf(b)!==Object.prototype) return false;
  return keys.every(k=>Object.hasOwn(b,k) && equal(a[k],b[k],depth+1));
}
export const scope = c => [c.profileId,c.subject,c.track];
export const isId = x => typeof x === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x);
// Synchronous CRC for accidental local damage, not authentication. Never await I/O inside IDB.
const table = Uint32Array.from({length:256},(_,v) => {
  for (let bit=0;bit<8;bit++) v = (v>>>1) ^ ((v&1) ? 0xedb88320 : 0);
  return v;
});
export const checksum=data=>textSeal(canonical(data));
export function textSeal(text) {
  let n = 0xffffffff;
  for (const b of new TextEncoder().encode(text)) n = table[(n^b)&255] ^ (n>>>8);
  return ((n^0xffffffff)>>>0).toString(16).padStart(8,'0');
}
export function empty(profileId) {
  if (!isId(profileId)) throw Error('INVALID_PROFILE');
  return {reader:1,profileId,head:{localSeq:0,seal:'00000000'},sources:{},skills:{},positions:{}};
}
// One teaching target per slot. Alternative items must stay within its pinned family.
const fixedTarget = 'profileId planId planVersion slot subject track course unit skill skillVersion family purpose bundle policy'.split(' ');
export function retryLink(c,previousAnswer) {
  const prev=previousAnswer?.context;
  if (previousAnswer?.type!=='answered' || prev.turn!==c.turn-1 || prev.method!==c.method || prev.zone!==c.zone ||
      fixedTarget.some(k=>prev[k]!==c[k]) ||
      (prev.item===c.item && (prev.revision!==c.revision || prev.situation!==c.situation)))
    throw Error('INVALID_TURN');
  return previousAnswer.attemptId;
}
export function checkTransition(event,prior) {
  if (event.type === 'presented') {
    if (prior && prior.type !== 'answered') throw Error('OPEN_ATTEMPT');
  } else if (!prior || prior.type === 'answered' || prior.eventId !== event.previous ||
      prior.attemptId !== event.attemptId || prior.presentationId !== event.presentationId ||
      prior.schema!==event.schema || !equal(prior.context,event.context) || (event.type === 'hinted' && prior.type !== 'presented') ||
      (event.schema===3 && event.type==='answered' && event.help!==(prior.help??'none')) ||
      (event.type === 'answered' && event.support !== Number(prior.type === 'hinted'))) {
    throw Error('INVALID_TRANSITION');
  }
}

// The plan keeps its creation day. Its last gate position also occupies the day of completion.
export function gateProgress({plan,started,positions}) {
  if(!started || plan.tasks[0][6]!=='gate') return null;
  const last=positions[canonical(scope(plan.context))];
  const day=learningDay(last.time,plan.context.zone);
  return {pending:started<plan.tasks.length,time:last.time,day:day<last.context.day?last.context.day:day};
}

// Mutates only the caller's isolated projection. No clock, random IDs or external effects.
export function advance(state,input,sourceId,priorAttempt) {
  return applyValidated(state,validate(input),sourceId,priorAttempt);
}
function applyValidated(state,event,sourceId,priorAttempt) {
  const c = event.context;
  if (c.profileId !== state.profileId || !isId(sourceId)) throw Error('INVALID_SOURCE');
  const gate=gateProgress(state);
  if(event.type==='planned') {
    const old=state.plan, sameDay=old?.context.day===c.day;
    const invalidRevision=sameDay && (!equal({...old.context,planVersion:old.context.planVersion+1},c) ||
      event.tasks.length>=old.tasks.length || event.tasks.length<Math.max(1,state.started)||old.tasks.some(a=>a[6]==='gate')||
      !equal(old.tasks.slice(0,event.tasks.length),event.tasks)||!equal(old.deferrals,event.deferrals)||old.minutes!==event.minutes);
    if(event.after!==state.head.localSeq || (old&&(old.context.day>c.day||old.context.zone!==c.zone||event.time<old.time)) ||
       Object.values(state.positions).some(p=>p.type!=='answered') || invalidRevision ||
       (gate && (gate.pending || gate.day>=c.day)) ||
       (!sameDay && (c.planVersion!==1||c.planId===old?.context.planId))) throw Error('STALE_PLAN');
    if(!sameDay) state.started=0;
    state.plan=event;
    return link(state,event,sourceId,null,false);
  }
  const position = canonical(scope(c)), key = canonical(skillKey(c));
  checkTransition(event,state.positions[position]);
  if(state.plan && event.type==='presented') {
    const p=state.plan, a=p.tasks[c.slot-1];
    // validate() binds day to the actual presentation time. Only a started gate may roll forward.
    if(gate && (event.time<gate.time || c.day<gate.day)) throw Error('STALE_PLAN');
    const pinned=gate?.pending?{...p.context,day:c.day}:p.context;
    if(!a||event.schema!==3||c.turn!==1||c.slot!==state.started+1||Object.entries(pinned).some(([k,v])=>c[k]!==v)||
       !equal(a.slice(0,6),[c.skill,c.skillVersion,c.item,c.revision,c.family,c.situation])||c.form!==(a[10]??1)||
       !equal(a[8],c.order)||a[9]!==c.purpose||c.method!=='produce') throw Error('STALE_PLAN');
    state.started=c.slot;
  }
  const skill = state.skills[key] ??= {answers:0,correct:0,measured:0,supported:0,hints:0,reward:false};
  // Schema 3 earns only the independently replayed challenge seal, never a legacy click reward.
  const reward = event.schema===1 && event.type === 'answered' && event.score === 1 && !event.support && !skill.reward;
  if (event.type === 'hinted') skill.hints++;
  if (event.type === 'answered') {
    skill.answers++;
    skill.correct += Number(event.score === 1);
    skill.measured += Number(event.score !== null);
    skill.supported += event.support;
    skill.reward ||= reward;
  }
  state.positions[position] = event;
  return link(state,event,sourceId,priorAttempt,reward);
}
function link(state,event,sourceId,priorAttempt,reward) {
  const localSeq = state.head.localSeq + 1;
  const sourceSeq = (state.sources[sourceId] ?? 0) + 1;
  if (!Number.isSafeInteger(localSeq) || !Number.isSafeInteger(sourceSeq)) throw Error('INVALID_SEQUENCE');
  const values = {event,sourceId,sourceSeq,localSeq,priorAttempt,reward,delivery:'local_only',previousSeal:state.head.seal};
  const seal = checksum(values);
  state.sources[sourceId] = sourceSeq;
  state.head = {localSeq,seal};
  return {...values,seal};
}

// Prefix verification is deliberate: cached snapshots never override history.
export function rebuild(rows,expected,checkpoint) {
  if (!Array.isArray(rows) || !rows.length) throw Error('EMPTY_HISTORY');
  const verifier=reader(rows[0].event.context.profileId,checkpoint);
  for(const row of rows) verifier.accept(row);
  return verifier.finish(expected);
}

// Keep verification state across bounded IDB pages, including turns spanning a boundary.
export function reader(profileId,checkpoint) {
  let state = empty(profileId), verified=0;
  const ids = new Set(), attempts = new Set(), presentations = new Set(), turns = new Map();
  const cut = checkpoint?.head?.localSeq;
  if (checkpoint !== undefined && !(Number.isSafeInteger(cut) && cut>0)) throw Error('BAD_SNAPSHOT');
  function accept(row) {
    try {
      const e = validate(row.event), c = e.context;
      if (ids.has(e.eventId)) throw Error('DUPLICATE_EVENT');
      ids.add(e.eventId);
      const turnKey = turn => canonical([c.planId,c.slot,turn]);
      let prior = null;
      if (e.type === 'presented') {
        if (attempts.has(e.attemptId) || presentations.has(e.presentationId) || turns.has(turnKey(c.turn))) throw Error('OPPORTUNITY_TAKEN');
        attempts.add(e.attemptId); presentations.add(e.presentationId);
        if (c.turn>1) {
          prior = retryLink(c,turns.get(turnKey(c.turn-1)));
        }
      }
      const calculated = applyValidated(state,e,row.sourceId,prior);
      if (!equal(calculated,row)) throw Error('BROKEN_CHAIN');
      if(e.type!=='planned') turns.set(turnKey(c.turn),e);
      if (cut === row.localSeq) {
        if (!equal(state,checkpoint)) throw Error('BAD_SNAPSHOT');
        state = structuredClone(checkpoint);
      }
      verified++;
      return calculated;
    } catch (cause) {
      const error = new Error('CORRUPT_HISTORY: '+cause.message);
      error.lastVerified = verified;
      throw error;
    }
  }
  function finish(expected) {
    if (cut>verified) throw Error('BAD_SNAPSHOT');
    if (expected !== undefined && !equal(state.head,expected)) {
      const error = Error('HEAD_MISMATCH');
      error.lastVerified = verified;
      throw error;
    }
    return state;
  }
  return {accept,finish};
}
