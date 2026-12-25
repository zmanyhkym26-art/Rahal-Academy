import {card,DAY,key,policy} from './learning.mjs';
import {learningDay} from './events.mjs';
import {canonical} from './replay.mjs';

// Replay a dated withdrawal at its cutoff; an undated withdrawal has no known valid window.
const removedAt=b=>b.withdrawnAt??(b.withdrawn?-Infinity:Infinity);
// Only the lab's versioned item pool can designate a reserved question.
function options(bank,target,state,pool,transfer,t) {
  return bank.filter(b=>b.pool===pool && key(b)===key(target) && b.unit===target.unit &&
    b.bundle===target.bundle && b.ready!==false && t<removedAt(b) &&
    !state.history.some(f=>f.item===b.item || f.family===b.family || (transfer && f.situation===b.situation)))
    .sort((a,b)=>a.item-b.item||a.revision-b.revision);
}
export function probe(events,target,now,bank,transfer=false) {
  const s=card(events,target,now);
  if(s.first===null || s.clockUnsafe || now-s.last<DAY || ['rest','switch'].includes(s.intervention.kind)) return null;
  const age=now-s.first, gap=now-s.last;
  const mode=age>=30*DAY?'month':age>=7*DAY?'week':null;
  if(!mode||s.history.some(f=>f.valid && f.mode===mode && f.age>=(mode==='month'?30:7)*DAY)) return null;
  const item=options(bank,target,s,mode,transfer,now)[0];
  if(!item) return {reason:'stock',mode};
  return {policy,item,mode,age,gap,merged:s.due!==null&&s.due<=now,
    transfer:!s.history.some(f=>f.situation===item.situation)};
}
// F/R/U in the canteen adapter. Replay only verified profile histories, not arbitrary UI totals.
export function challenge(events,targets,bank,now) {
  const base=targets[0], keys=targets.map(key);
  if(keys.length!==3||new Set(keys).size!==3||targets.some(c=>['profileId','subject','track','course','unit','zone','bundle'].some(k=>c[k]!==base[k]))) throw Error('INVALID_GATE');
  const unit=canonical([base.profileId,base.subject,base.track,base.course,base.unit,keys,policy]);
  const credits=new Map(), taken=new Map(), log=[];
  const matches=(b,c)=>key(b)===key(c) && ['item','revision','unit','family','situation','bundle','form'].every(k=>b[k]===c[k]);
  let stamp=null, batch=null, resume=null, plan=null;
  function expire(t) {
    for(const [k,v] of credits) if(t-v.at>=7*DAY || t<v.at || v.removedAt<=t) credits.delete(k);
  }
  function offer(t) {
    expire(t);
    const items=[], cards=targets.map(c=>card(log,c,t));
    for(const [i,s] of cards.entries()) {
      if(s.clockUnsafe || s.status!=='stable' || ['rest','switch','remedy'].includes(s.intervention.kind)) return {reason:'prerequisite',items:[]};
      if(credits.has(keys[i])) {
        if(s.due!==null&&s.due<=t) return {reason:'review',items:[]};
        continue;
      }
      if(s.last===null || t-s.last<DAY) return {reason:'wait',items:[]};
      const item=options(bank,targets[i],s,'gate',i===2,t)[0];
      if(!item) return {reason:'stock',items:[]};
      items.push(item);
    }
    return {reason:'gate',items};
  }
  for(const e of events) {
    if(e.schema===4 && e.context.profileId===base.profileId) plan=e;
    if(e.schema!==3||e.context.profileId!==base.profileId) continue;
    const c=e.context,k=key(c),t=e.time;
    const gate=c.purpose==='gate', relevant=keys.includes(k)&&c.unit===base.unit;
    const label=canonical([c.planId,c.sessionId,c.track,c.unit,c.course,c.bundle]);
    if(gate && e.type==='presented') {
      const day=learningDay(t,base.zone);
      if(!taken.has(day)) {
        taken.set(day,label);
        // Continue the reserved stock, not a fresh offer against the partially answered form.
        if(!batch?.pinned || batch.label!==label) {
          const items=relevant?offer(t).items:[];
          batch={label,pending:new Map(items.map(b=>[key(b),b]))};
        }
      }
      if(relevant) resume=e;
    }
    if(gate && e.type==='answered' && plan?.context.planId===c.planId && batch?.label===label) {
      batch.pinned=c.slot<plan.tasks.length;
      taken.set(learningDay(t,base.zone),label);
    }
    if(!relevant) continue;
    log.push(e);
    if(gate && e.type==='hinted') resume=e;
    if(e.type!=='answered') continue;
    expire(t);
    const f=card(log,c,t).history.at(-1);
    if(f.valid && !f.score) credits.delete(k);
    if(!gate) continue;
    resume=null;
    const b=batch?.pending.get(k);
    if(!b || batch.label!==label || !matches(b,c) || taken.get(c.day)!==label) continue;
    batch.pending.delete(k);
    if(f.valid&&f.score && f.gap>=DAY && (k!==keys[2]||f.novel)) {
      credits.set(k,{eventId:e.eventId,item:c.item,revision:c.revision,at:t,removedAt:removedAt(b)});
    }
    expire(t);
    if(!stamp && credits.size===3 && !batch.pending.size) {
      stamp={unit,at:t,evidence:keys.map(q=>credits.get(q).eventId)};
    }
  }
  const today=learningDay(now,base.zone);
  if(stamp) return {policy,stamp,items:[],reason:'earned',resume:null};
  if(resume) return {policy,stamp,items:[],reason:'resume',resume};
  if(taken.has(today) || batch?.pinned) {
    const items=[...batch.pending.values()].filter(b=>now<removedAt(b));
    return {policy,stamp,items,reason:'daily-limit',resume:null};
  }
  return {policy,stamp,resume:null,...offer(now)};
}
