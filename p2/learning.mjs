import {validate,learningDay,skillKey} from './events.mjs';
import {canonical,checkTransition,equal} from './replay.mjs';
export const DAY=86400000, policy='LEARN-P2.1';
const id=()=>crypto.randomUUID();
export const key=c=>canonical(skillKey(c));
export function present(c,time,purpose='measure',method='produce') {
  return validate({schema:3,type:'presented',context:{...c,day:learningDay(time,c.zone),policy:2,method,purpose},
    time,eventId:id(),presentationId:id(),attemptId:id()});
}
export function help(p,level,time) {
  if(validate(p).type!=='presented') throw Error('NOT_PRESENTED');
  return validate({...p,type:'hinted',previous:p.eventId,eventId:id(),help:level,time});
}
export function respond(p,score,time,{confidence='none',reason=null,error=score===0?'unknown':null}={}) {
  if(validate(p).type==='answered') throw Error('CLOSED');
  return validate({...p,type:'answered',previous:p.eventId,eventId:id(),time,score,confidence,reason,error,
    support:Number(p.type==='hinted'),help:p.help??'none',response:p.context.method});
}
export function classify(input) {
  const e=validate(input), c=e.context;
  if(e.type!=='answered') throw Error('NOT_ANSWERED');
  if(e.score===null) return 'unmeasured';
  if(e.support) return 'assisted';
  if(['low','guess'].includes(e.confidence)) return 'guess';
  if(e.response==='choice') return 'recognition';
  if(c.turn>1||['lesson','remedy','diagnostic'].includes(c.purpose)) return 'practice';
  return 'independent';
}
// Inputs in acknowledged local sequence order, never sorted by wall clock.
export function card(input,target,now) {
  const wanted=key(target), ids=new Map(), seen=new Set(), situations=new Set(), days=new Set();
  const diagnosticDay=new Map();
  const history=[], evidence=[], assistance=[], cycles=[];
  let prior, shown, last=null, supported=0, measured=0, status='unmeasured', lastError=null;
  const ladder=[1,3,7,14,30];
  let first=null,due=null,retryAt=null,level=-1,recover=0,clockUnsafe=false,clock=null,zone,exposureGap=null;
  learningDay(now,target.zone);
  for(const raw of input) {
    if(raw.schema!==3||key(raw.context)!==wanted) continue;
    const e=validate(raw), c=e.context, t=e.time, day=learningDay(t,c.zone);
    if(ids.has(e.eventId)) {
      if(!equal(ids.get(e.eventId),e)) throw Error('EVENT_CONFLICT');
      continue;
    }
    ids.set(e.eventId,e);
    checkTransition(e,prior);prior=e;
    zone??=c.zone;
    if(c.zone!==zone||(clock!==null&&(t<clock||t-clock>365*DAY))) clockUnsafe=true;
    clock=t;
    if(e.type==='presented') {
      shown=t;
      // Record exposure after capturing this item's opening gap; the current
      // presentation must not count as a prior exposure for itself.
      exposureGap=last===null?null:t-last;
      last=t;
      continue;
    }
    if(e.type==='hinted') {days.add(day);last=t;continue;}
    const kind=classify(e), fresh=!seen.has(c.item);
    const gap=exposureGap ?? (last===null||shown===undefined?null:shown-last);
    exposureGap=null;
    const exposed=diagnosticDay.get(c.family)===day;
    const valid=c.day===day && !clockUnsafe && kind==='independent' && fresh && !exposed && !days.has(day);
    const fact={id:e.eventId,day,time:t,kind,score:e.score,error:e.error,reason:e.reason,help:e.help,
      family:c.family,item:c.item,revision:c.revision,mode:c.purpose,situation:c.situation,
      novel:!situations.has(c.situation),gap,age:first===null?null:shown-first,valid,delayed:false};
    history.push(fact);
    if(e.score===null && !e.support) continue;
    seen.add(c.item);situations.add(c.situation);last=t;
    if(c.purpose==='diagnostic' && !e.support) {diagnosticDay.set(c.family,day);continue;}
    if(e.support) {assistance.push(fact);supported++;}
    if(e.score!==null) {measured++; if(status==='unmeasured') status='training';}
    // An exposed sibling can need a retry without using a fresh family's chance today.
    if(!exposed || kind!=='independent') days.add(day);
    if(!valid) {
      if(!clockUnsafe && (kind==='guess'||kind==='assisted'||due===null)) retryAt=t+DAY;
      continue;
    }
    retryAt=null;
    const prev=evidence.at(-1);
    evidence.push(fact);
    fact.before=due;
    if(!e.score) {
      recover=status==='stable'?1:0;
      lastError=fact;status='review';due=t+DAY;fact.after=due;continue;
    }
    const ready=due!==null && shown>=due && gap!==null && gap>=DAY;
    fact.delayed=first!==null && ready;
    if(due===null || ready) {
      level=status==='review'?recover:Math.min(level+1,ladder.length-1);
      due=t+ladder[level]*DAY;
    }
    first??=t;
    fact.after=due;
    if(status==='review') {
      if(ready) status='initial';
    } else if(status!=='stable') status=prev?.score===1 && prev.family!==c.family && (fact.delayed||prev.delayed)?'stable':'initial';
  }
  const recent=evidence.slice(-4);
  const intervention=remediation(history,cycles,learningDay(now,zone??target.zone));
  if(clock!==null && (now<clock||now-clock>365*DAY)) clockUnsafe=true;
  const next=clockUnsafe?null:due===null?retryAt:Math.max(due,retryAt??0,(last??0)+DAY);
  return {policy,key:wanted,status,total:recent.length,correct:recent.filter(f=>f.score).length,
    clockUnsafe,next,retryAt,level,strength:!clockUnsafe&&status==='stable'&&now<due,
    measured,supported,lastError,first,last,due,history,recent,assistance,cycles,intervention,
    families:new Set(recent.map(f=>f.family)).size,days:new Set(recent.map(f=>f.day)).size};
}
function remediation(history,cycles,today) {
  // A suspension is one learning day; the next day makes the skill available again.
  const nextDay=day=>new Date(Date.parse(day+'T00:00:00Z')+DAY).toISOString().slice(0,10);
  let attempts=[],practice=new Map(),treated=false,pattern=null;
  for(const f of history) {
    if(f.mode==='remedy' && f.score!==null) {
      if(!cycles.includes(f.day)) cycles.push(f.day);
      treated=true;continue;
    }
    if(f.score===null||f.mode==='diagnostic') continue;
    if(f.valid && f.score && treated) {
      cycles.length=0;attempts=[];practice.clear();treated=false;pattern=null;
    }
    if(f.valid) attempts.push(f);
    if(!practice.has(f.day)) practice.set(f.day,new Set());
    if(f.help!=='none') practice.get(f.day).add(f.help);
    if(!f.score && f.valid) pattern=f.error;
  }
  const last=attempts.at(-1), errors=attempts.slice(-3).filter(f=>!f.score);
  const practiceDays=[...practice.keys()].sort();
  const supported=practiceDays.slice(1).some((day,i)=>{
    const previous=practiceDays[i];
    return nextDay(previous)===day && [...practice.get(previous)].some(level=>practice.get(day).has(level));
  });
  const matching=last?.score===0 && pattern!=='unknown' && errors.filter(f=>f.error===pattern).length>=2;
  // The completion day still uses rest (one cycle per day); switch starts the next learning day.
  const suspended=cycles.length>=2 && today>cycles.at(-1) && today<=nextDay(cycles.at(-1));
  const kind=suspended?'switch':cycles.includes(today)?'rest':
    supported||matching?'remedy':last?.score===0?(errors.length>1?'diagnose':'contrast'):'none';
  return {kind,pattern:supported?'support':last?.score===0?pattern:null,
    steps:kind==='remedy'?['alternate-example','fade-hint','different-practice']:[],
    notify:kind==='switch'};
}
