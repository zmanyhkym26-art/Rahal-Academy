import {learningDay,validate} from './events.mjs';
const uuid=()=>crypto.randomUUID();
export function planEvent(c,time,minutes,selection,state) {
  if(state.profileId!==c.profileId) throw Error('INVALID_PROFILE');
  const day=learningDay(time,c.zone);
  if(state.plan?.context.day===day) return validate(state.plan);
  const {profileId,subject,course,unit,bundle,zone}=c;
  const track=selection.track??c.track;
  const tasks=selection.tasks.map((t,i)=>{
    if(t.track!==track||t.profileId!==profileId||t.subject!==subject||t.course!==course||t.bundle!==bundle||t.unit!==unit) throw Error('INVALID_SCOPE');
    const purpose=({gate:'gate',probe:t.mode,remedy:'remedy',new:'lesson',practice:'lesson',review:'measure'})[t.kind];
    // Never manufacture an "oldest" explanation from array order.
    const oldest=t.reason==='oldest' && i===0 && Number.isSafeInteger(t.due) && t.due<=time &&
      ['review','probe','remedy'].includes(t.kind) && selection.tasks.every(q=>
        !['review','probe','remedy'].includes(q.kind) || q.due>=t.due);
    const reason=t.reason==='resume'?'resume':oldest?'oldest':t.kind;
    return [t.skill,t.skillVersion,t.item,t.revision,t.family,t.situation,t.kind,reason,t.order,purpose,t.form];
  });
  return validate({schema:4,type:'planned',eventId:uuid(),time,after:state.head.localSeq,minutes,tasks,
    deferrals:['en','zh','neutral'].map(k=>selection.deferrals?.[k]??0),
    context:{profileId,subject,track,course,unit,bundle,zone,day,sessionId:uuid(),planId:uuid(),planVersion:1,policy:2}});
}
export function slotContext(input,slot) {
  const p=validate(input);
  const [skill,skillVersion,item,revision,family,situation,,,order,purpose,form=1]=p.tasks[slot-1];
  return {...p.context,slot,turn:1,skill,skillVersion,item,revision,family,situation,form,order,purpose};
}
export function shorten(state,time,count) {
  const p=state.plan;
  if(!p || !Number.isSafeInteger(count) || count<1 || count<state.started || count>=p.tasks.length || p.tasks.some(a=>a[6]==='gate')) throw Error('STARTED');
  return validate({...p,eventId:uuid(),time,after:state.head.localSeq,tasks:p.tasks.slice(0,count),
    context:{...p.context,planVersion:p.context.planVersion+1}});
}
