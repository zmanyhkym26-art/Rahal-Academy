// Synthetic v1 protocol. IDs never derive from array position, text or clock.
const uuid = () => crypto.randomUUID();
const idPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
function requireValid(condition) {
  if (!condition) throw new TypeError('Invalid P2 contract');
}
function exact(obj, fields) {
  requireValid(obj && Object.getPrototypeOf(obj) === Object.prototype &&
    JSON.stringify(Object.keys(obj).sort()) === JSON.stringify(fields.split(' ').sort()));
}
function immutable(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(immutable);
    Object.freeze(value);
  }
  return value;
}
export function example() {
  return {profileId: uuid(), planId: uuid(), sessionId: uuid(), day: '2026-01-01',
    zone: 'UTC', subject: 'languages', track: 'en', course: 1, unit: 1, skill: 1,
    skillVersion: 1, item: 1, revision: 1, family: 1, situation: 1, form: 1,
    bundle: 1, policy: 1, planVersion: 1, slot: 1, turn: 1, order: [2, 1], purpose: 'practice'};
}
const positive = n => Number.isSafeInteger(n) && n > 0;
export function validate(input) {
  const event = structuredClone(input);
  const {type, score, reason, previous, support} = event;
  if(event.schema===4) return validatePlan(event);
  const lesson=event.schema===3;
  requireValid((event.schema === 1 || lesson) && ['presented','hinted','answered'].includes(type));
  const extra = type === 'presented' ? '' : type === 'hinted' ? ' previous' : ' previous score reason support response';
  const evidence=!lesson||type==='presented'?'':type==='hinted'?' help':' help confidence error';
  exact(event, 'schema type eventId attemptId presentationId time context' + extra + evidence);

  if (lesson) {
    const c=event.context;
    requireValid(c.policy===2 && ['produce','choice'].includes(c.method));
    requireValid(['measure','diagnostic','lesson','remedy','week','month','gate'].includes(c.purpose));
    requireValid(event.time<253402290000000 && (type!=='presented'||c.day===learningDay(event.time,c.zone)));
    if(type!=='presented') requireValid(['hint','key','adult'].includes(event.help)||(type==='answered'&&event.help==='none'));
    if(type==='answered') {
      requireValid([0,1,null].includes(score) && support===Number(event.help!=='none') && event.response===c.method);
      requireValid(['none','guess','low','certain'].includes(event.confidence));
      requireValid(score===null?['audio','input','ambiguous','exit','missing','withdrawn'].includes(reason):reason===null);
      requireValid(score===0?['unknown','concept','word','order','instruction','request'].includes(event.error):event.error===null);
    }
  } else if (type === 'answered') {
    requireValid([0, 1, null].includes(score) && reason === (score === null ? 'unmeasured' : null));
    requireValid([0, 1].includes(support) && event.response === 'choice');
  }
  const ids = [event.eventId, event.presentationId, event.attemptId];
  const c = event.context;
  const numbers = 'course unit skill skillVersion item revision family situation form bundle policy planVersion slot turn';
  exact(c, `profileId planId sessionId day zone subject track order purpose ${numbers}`+(lesson?' method':''));
  ids.push(c.profileId, c.planId, c.sessionId);
  if (type !== 'presented') ids.push(previous);
  requireValid(ids.every(x => typeof x === 'string' && idPattern.test(x)) && new Set(ids).size === ids.length);
  requireValid(Number.isSafeInteger(event.time) && event.time >= 0 && numbers.split(' ').every(k => positive(c[k])));
  requireValid(typeof c.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(c.day) &&
    new Date(c.day).toISOString().slice(0, 10) === c.day && (c.zone === 'UTC'||(lesson&&c.zone==='Asia/Aden')));
  requireValid(['languages','math','science'].includes(c.subject) && ['en','zh','neutral'].includes(c.track));
  requireValid((lesson||c.purpose === 'practice') && Array.isArray(c.order) && c.order.length >= 2 &&
    Object.keys(c.order).length === c.order.length && c.order.length <= 8 && new Set(c.order).size === c.order.length && [...c.order].every(positive));
  return immutable(event);
}
// Fixed lab offsets only; no dependence on the host timezone.
export function learningDay(time,zone) {
  requireValid(['UTC','Asia/Aden'].includes(zone) && Number.isSafeInteger(time) && time>=0);
  return new Date(time+(zone==='UTC'?0:10800000)).toISOString().slice(0,10);
}
export function reserve(context, time = Date.now()) {
  return validate({schema: 1, type: 'presented', eventId: uuid(), presentationId: uuid(),
    attemptId: uuid(), context, time});
}

export function skillKey(c) {
  return [c.profileId, c.subject, c.track, c.course, c.skill, c.skillVersion];
}
export function hint(presentation, time = Date.now()) {
  const p = validate(presentation);
  requireValid(p.type === 'presented');
  return validate({...p, type: 'hinted', eventId: uuid(), previous: p.eventId, time});
}
export function answer(prior, score, time = Date.now()) {
  const p = validate(prior);
  requireValid(p.type !== 'answered');
  return validate({...p, eventId: uuid(), type: 'answered', previous: p.eventId, time,
    score, reason: score === null ? 'unmeasured' : null, response: 'choice',
    support: p.type === 'hinted' ? 1 : 0});
}
const taskPurposes=new Map([
  ['gate',['gate']], ['probe',['week','month']], ['remedy',['remedy']],
  ['review',['measure']], ['new',['lesson']], ['practice',['lesson']]
]);
// Control records do not impersonate a presentation or create a reward.
function validatePlan(e) {
  exact(e,'schema type eventId time context after minutes tasks deferrals');
  const c=e.context;
  exact(c,'profileId subject track course unit bundle zone day planId planVersion policy sessionId');
  requireValid(e.type==='planned' && c.policy===2 && e.time<253402290000000 && learningDay(e.time,c.zone)===c.day);
  requireValid([e.eventId,c.planId,c.profileId,c.sessionId].every(v=>typeof v==='string' && idPattern.test(v)) && new Set([e.eventId,c.planId,c.profileId,c.sessionId]).size===4);
  requireValid(['languages','math','science'].includes(c.subject)&&['en','zh','neutral'].includes(c.track));
  requireValid([c.course,c.unit,c.bundle,c.planVersion,e.minutes].every(positive)&&e.minutes<=60 && Number.isSafeInteger(e.after)&&e.after>=0);
  const list=(a,n)=>Array.isArray(a)&&a.length===n&&Object.keys(a).length===n&&Array.from({length:n},(_,i)=>i).every(i=>Object.hasOwn(a,i));
  requireValid(list(e.deferrals,3)&&e.deferrals.every(n=>Number.isSafeInteger(n)&&n>=0));
  requireValid(e.tasks.length<=5 && list(e.tasks,e.tasks.length));
  let gates=0;
  for(const a of e.tasks) {
    // Legacy ten-field slots imply form 1; keep their original bytes for replay.
    requireValid((list(a,10)||(list(a,11)&&positive(a[10]))) &&
      a.slice(0,6).every(positive) && taskPurposes.get(a[6])?.includes(a[9]) &&
      ['oldest','probe','remedy','review','gate','new','practice','resume'].includes(a[7]) &&
      a[8].length>=2 && a[8].length<=8 && list(a[8],a[8].length) && a[8].every(positive) && new Set(a[8]).size===a[8].length);
    if(a[6]==='gate') gates++;
  }
  requireValid(gates===0 || gates===e.tasks.length);
  requireValid(JSON.stringify(e).length<=1500);
  return immutable(e);
}
