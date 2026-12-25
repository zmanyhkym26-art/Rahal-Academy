import {canonical,isId} from './replay.mjs';

const tracks = ['en','zh','neutral'];
const kinds = ['gate','probe','review','remedy','new','practice'];
function compareActivity(a,b) {
  const x=canonical(a), y=canonical(b);
  return x<y ? -1 : x>y ? 1 : 0;
}
const byNeed = (a,b) => a.due-b.due || a.diversity-b.diversity || a.skill-b.skill ||
  tracks.indexOf(a.track)-tracks.indexOf(b.track) || kinds.indexOf(a.kind)-kinds.indexOf(b.kind) ||
  compareActivity(a,b);

const nonnegative = n => Number.isSafeInteger(n) && n>=0;

// Preserve fixed protocol codes, IDs and numeric activity data. Never echo arbitrary text.
const codes = {
  reason:['resume','oldest',...kinds], pool:['gate','week','month'],
  subject:['languages','math','science'], zone:['UTC','Asia/Aden'], method:['choice','produce'],
  purpose:['practice','measure','diagnostic','lesson','remedy','week','month','gate'], mode:['week','month']
};
function candidate(c) {
  if (!c || Object.getPrototypeOf(c)!==Object.prototype || !tracks.includes(c.track) ||
      !kinds.includes(c.kind) || !Number.isSafeInteger(c.skill) || c.skill<=0 ||
      !nonnegative(c.due) || !Number.isSafeInteger(c.diversity) ||
      typeof c.ready!=='boolean' || typeof c.blocked!=='boolean') throw TypeError('INVALID_CANDIDATE');
  for (const [k,v] of Object.entries(c)) {
    if (k==='track' || k==='kind' || Number.isSafeInteger(v) || typeof v==='boolean') continue;
    if (Array.isArray(v) && Object.keys(v).length===v.length && [...v].every(Number.isSafeInteger)) continue;
    if (Object.hasOwn(codes,k) && codes[k].includes(v)) continue;
    if (['profileId','planId','sessionId'].includes(k) && isId(v)) continue;
    if (k==='day' && typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v)) continue;
    throw TypeError('INVALID_ACTIVITY');
  }
  return structuredClone(c);
}

// Needs are already sorted. Rotate equal deadlines between tracks before comparing
// individual skills; practice and new material have a release time, not a deadline.
function suggest(available,needs,lastTrack,preferred,deferrals) {
  const start = tracks.indexOf(lastTrack)+1;
  const rotation = [...tracks.slice(start),...tracks.slice(0,start)];
  if (!needs.length) return [preferred,...rotation].find(t=>available.some(c=>c.track===t)) ?? null;
  const promoted = needs.filter(c=>deferrals[c.track]>=2);
  const pool = promoted.length ? promoted : needs;
  return rotation.find(t=>pool.some(c=>c.track===t && c.due===pool[0].due));
}

const isNeed = c => c.kind!=='practice' && c.kind!=='new';

function reserve(local,pinned,short) {
  const queue = local.filter(isNeed);
  const selected = new Map(), used = new Set();
  const unused = c => !used.has(c.skill);
  function take(candidate,reason) {
    if (!candidate || !unused(candidate)) return;
    selected.set(candidate,reason);
    used.add(candidate.skill);
  }

  // One course per track. Gate readiness certifies all three goals and a complete form.
  const gate = pinned ? pinned.kind==='gate' : queue.some(c=>c.kind==='gate');
  let newBlock;
  if (pinned) take(pinned,'resume');
  if (gate) {
    if (!pinned) take(queue.find(c=>c.kind==='gate'),'gate');
  } else {
    const reviews = queue.filter(c=>c.kind!=='gate' && unused(c));
    // A resumed review consumes a review slot. A full day has separate new and
    // practice slots; on a short day any non-practice resume uses its one slot.
    const extra = (!short && pinned?.kind==='new') || pinned?.kind==='practice';
    const limit = (short ? 1 : 3) + Number(extra);
    const oldest = reviews[0];
    if (selected.size<limit) take(oldest,'oldest');
    for (const kind of ['probe','remedy']) {
      if (selected.size<limit && oldest?.kind!==kind && pinned?.kind!==kind) {
        take(reviews.find(c=>c.kind===kind && unused(c)),kind);
      }
    }
    for (const c of reviews) {
      if (selected.size>=limit) break;
      take(c,'review');
    }
    // A remedy is a blocking prerequisite; `blocked` instead means ineligible.
    const remedy = pinned?.kind==='remedy' || queue.some(c=>c.kind==='remedy');
    newBlock = queue.some(unused) ? 'backlog' : remedy ? 'remedy' : null;
    if (!newBlock && pinned?.kind!=='new') take(local.find(c=>c.kind==='new' && unused(c)),'new');
    if (pinned?.kind!=='practice') take(local.find(c=>c.kind==='practice' && unused(c)),'practice');
  }
  function localReason(c) {
    if (gate) return 'gate';
    if (c.kind==='gate') return 'resume_pending';
    if (!unused(c)) return 'duplicate';
    if (c.kind==='new' && newBlock) return newBlock;
    return 'capacity';
  }
  return {selected,localReason};
}

// One profile and one course per track. Caller filters prerequisites, exposure,
// fatigue and inventory; the planner never looks up history or consults a clock.
export function selectDay({now,minutes=10,writable=true,preferred=null,chosen=null,lastTrack=null,
  deferrals={},resume=null,candidates=[]}) {
  if (!nonnegative(now) || !Number.isSafeInteger(minutes) || minutes<1 || minutes>60 ||
      typeof writable!=='boolean' || ![preferred,chosen,lastTrack].every(t=>t===null || tracks.includes(t)) ||
      !deferrals || Object.getPrototypeOf(deferrals)!==Object.prototype ||
      !Object.entries(deferrals).every(([t,n])=>tracks.includes(t) && nonnegative(n))) {
    throw TypeError('INVALID_DAY');
  }
  const pinned = resume===null ? null : candidate(resume);
  // No per-activity durations: 3-9 minutes is short, 1-2 is practice only.
  // Due and time limits govern new starts only, never a confirmed in-flight step.
  const short = minutes<10;
  const pool = candidates.map(candidate).sort(byNeed);
  const all = pinned ? pool.filter(c=>canonical(c)!==canonical(pinned)) : pool;
  function unavailable(c) {
    if (!c.ready) return 'not_ready';
    if (c.blocked) return 'blocked';
    if (!writable && c.kind!=='practice') return 'unsafe';
    if (c===pinned) return;
    if (c.due>now) return 'not_due';
    if (minutes<3 && c.kind!=='practice') return 'short';
    if (short && ['gate','probe','new'].includes(c.kind)) return 'short';
  }
  if (pinned && unavailable(pinned)) {
    const deferred = [pinned,...all].map(c=>({...c,reason:unavailable(c) ?? 'resume_pending'}));
    return {track:pinned.track,tasks:[],deferred,deferrals:{...deferrals}};
  }
  const available = all.filter(c=>!unavailable(c));
  const needs = available.filter(isNeed);
  const track = pinned?.track ?? chosen ?? suggest(available,needs,lastTrack,preferred,deferrals);
  const {selected,localReason} = reserve(available.filter(c=>c.track===track),pinned,short);
  const tasks = Array.from(selected,([c,reason])=>({...c,reason}));
  const deferred = all.filter(c=>!selected.has(c)).map(c=>({
    ...c,reason:unavailable(c) ?? (c.track===track ? localReason(c) : 'other_track')
  }));
  const next = {...deferrals};
  // One tick per missed actionable track per served session, saturated at the threshold.
  if (writable && tasks.length) {
    const dueTracks = new Set(needs.map(c=>c.track));
    for (const t of dueTracks) {
      if (t!==track) next[t] = Math.min(2,(next[t] ?? 0)+1);
    }
    if (dueTracks.has(track) || Object.hasOwn(next,track)) next[track] = 0;
  }
  return {track,tasks,deferred,deferrals:next};
}
