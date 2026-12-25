import {learningDay} from './events.mjs';
import {empty,gateProgress,rebuild} from './replay.mjs';
import {challenge,probe} from './checks.mjs';
import {card,key,DAY} from './learning.mjs';
import {route} from './routes.mjs';
import {selectDay} from './planner.mjs';
import {planEvent} from './schedule.mjs';

const tracks=['en','zh','neutral'];
// Project only item metadata, not caller priorities, labels or answers.
function activity(b,kind,due,diversity) {
  const {profileId,subject,track,course,unit,bundle,skill,skillVersion,item,revision,family,situation,order,form}=b;
  return {profileId,subject,track,course,unit,bundle,skill,skillVersion,item,revision,family,situation,order,form,
    kind,due,diversity,ready:true,blocked:false};
}
export function planDay({profile,rows,targets,bank,now,gates=[],sample=[],minutes=10,writable=true,chosen=null,preferred=null}) {
  const state=rows.length?rebuild(rows):empty(profile.profileId);
  const old=state.plan, today=learningDay(now,profile.zone);
  if(state.profileId!==profile.profileId||new Set(targets.map(key)).size!==targets.length||
     targets.some(t=>['profileId','subject','course','unit','bundle','zone'].some(k=>t[k]!==profile[k]))) throw Error('INVALID_SCOPE');
  if(typeof writable!=='boolean') throw Error('INVALID_DAY');
  if(!writable) return {plan:null,reason:'unsafe'};
  const positions=Object.values(state.positions), open=positions.filter(e=>e.type!=='answered');
  const resume=open[0], gate=gateProgress(state), savedDay=gate?.day??old?.context.day;
  if(old && (savedDay===today||resume||gate?.pending) && ['subject','course','unit','bundle'].some(k=>old.context[k]!==profile[k]))
    return {plan:null,reason:'version'};
  if((old && (old.context.zone!==profile.zone||savedDay>today||old.time>now||gate?.time>now)) ||
     open.some(e=>e.context.zone!==profile.zone) || positions.some(e=>e.time>now)) return {plan:null,reason:'clock'};
  if(resume) return {plan:old??null,resume,reason:'resume'};
  if(gate?.pending) return {plan:old,reason:'resume',nextSlot:state.started+1};
  if(savedDay===today) return {plan:old,reason:'saved'};
  const events=rows.map(r=>r.event), candidates=[];
  const cards=new Map(targets.map(t=>[key(t),card(events,t,now)]));
  const forms=new Map(), sampled=new Set(sample.map(key)), gaps=[];
  const byTrack=new Map();
  for(const track of tracks) {
    const local=targets.filter(t=>t.track===track);
    if(!local.length) continue;
    // The same DAG rules apply to synthetic placement and new material.
    route({...profile,track,mode:'start',targets:local.map(({skill,skillVersion,requires=[]})=>({skill,skillVersion,requires}))});
    byTrack.set(track,new Map(local.map(t=>[t.skill,cards.get(key(t))])));
  }
  // An explicit F/R/U group must cover this whole track. No implicit promotion by skill ID.
  if(minutes>=10) for(const group of gates) {
    const track=group[0]?.track;
    if(forms.has(track)||group.length!==targets.filter(t=>t.track===track).length ||
       group.some(t=>!cards.has(key(t)) || t.bundle!==profile.bundle || t.unit!==profile.unit || t.zone!==profile.zone)) throw Error('INVALID_GATE');
    const g=challenge(events,group,bank,now);
    if(g.reason!=='gate'||!g.items.length) continue;
    const oldest=Math.min(now,...group.map(t=>cards.get(key(t)).due??now));
    const items=g.items.map(b=>activity(b,'gate',oldest,cards.get(key(b)).families));
    forms.set(track,items);
    candidates.push(items[0]);
  }
  for(const t of targets) {
    if(forms.has(t.track)) continue;
    const s=cards.get(key(t));
    if(['rest','switch'].includes(s.intervention.kind)) {
      gaps.push({skill:t.skill,track:t.track,reason:s.intervention.kind});continue;
    }
    const needsHelp=s.intervention.kind==='remedy' && s.history.at(-1)?.mode!=='remedy';
    if(!needsHelp && !s.clockUnsafe && minutes>=10 && sampled.has(key(t))) {
      const p=probe(events,t,now,bank);
      if(p?.item) {
        const at=s.first+(p.mode==='week'?7:30)*DAY;
        candidates.push({...activity(p.item,'probe',Math.min(s.due??at,at),s.families),mode:p.mode});
        continue;
      }
    }
    // Clock skew blocks new material and interval claims, not practice. A stock lookup
    // lets the learner keep training without deriving a retention verdict.
    const isNew=!s.clockUnsafe && s.measured===0 && s.next===null;
    if(isNew && !(t.requires??[]).every(k=>{
      const p=byTrack.get(t.track).get(k);
      return p.status==='stable' && !p.clockUnsafe && p.intervention.kind==='none';
    })) continue;
    if(!isNew && !needsHelp && !s.clockUnsafe && (s.next===null||s.next>now)) continue;
    const kind=needsHelp?'remedy':isNew?'new':s.clockUnsafe?'practice':'review';
    const choose=pool=>bank.filter(b=>key(t)===key(b) && b.bundle===t.bundle && b.unit===t.unit &&
      b.ready!==false && now<(b.withdrawnAt??(b.withdrawn?-Infinity:Infinity)) && b.pool===pool &&
      !s.history.some(f=>f.item===b.item || f.family===b.family))
      .sort((a,b)=>a.item-b.item||a.revision-b.revision)[0];
    const b=choose(kind);
    const practice=!needsHelp && kind!=='practice' && s.last!==null && choose('practice');
    if(practice) candidates.push(activity(practice,'practice',now,s.families));
    if(b) candidates.push(activity(b,kind,s.clockUnsafe?now:Math.min(now,s.due??s.next??now),s.families));
    else gaps.push({skill:t.skill,track:t.track,reason:'stock',kind});
  }
  // Missing remedial stock must never silently unlock new content.
  for(const b of candidates) if(b.kind==='new' && gaps.some(g=>g.track===b.track && g.kind==='remedy')) b.blocked=true;
  const deferrals=Object.fromEntries(tracks.map((t,i)=>[t,old?.deferrals[i]??0]));
  const choice=selectDay({now,minutes,chosen,preferred,deferrals,lastTrack:old?.context.track,candidates});
  if(choice.tasks[0]?.kind==='gate') choice.tasks=forms.get(choice.track);
  const plan=choice.tasks.length?planEvent(profile,now,minutes,choice,state):null;
  return {plan,reason:plan?'selected':'none',deferred:[...choice.deferred,...gaps]};
}
