import {openSegments} from '../p2/segments.mjs';
import {restoreParts,split,container} from '../p2/parts.mjs';
import {present,respond,help,card} from '../p2/learning.mjs';
import {challenge} from '../p2/checks.mjs';
import {planDay} from '../p2/day.mjs';
import {example} from '../p2/events.mjs';
import {planEvent,slotContext} from '../p2/schedule.mjs';
import {equal} from '../p2/replay.mjs';
export async function run(_,s) {
  const passed=[],check=(ok,label)=>{if(!ok) throw Error(label);passed.push(label);};
  const at=d=>Date.UTC(2026,0,d,10);
  const c=s.c??example(), targets=[1,2,3].map(skill=>({...c,skill}));
  const items=(d,kind)=>targets.map(t=>({...t,kind,item:100*t.skill+d,family:d,situation:d,pool:kind}));
  const overnight=['pause','overnight'].includes(s.phase);
  const bank=items(5,'gate').map(b=>({...b,form:overnight?2:1}));
  const j=s.file?await restoreParts(await split(new Blob([s.file]))):await openSegments(s.space);
  const log=async()=>(await j.timeline(c)).map(r=>r.event);
  const gate=async d=>challenge(await log(),targets,bank,at(d));
  const schedule=async(d,tasks)=>{
    const p=planEvent(c,at(d),10,{track:'en',tasks},await j.audit(c));
    await j.append(p);return p;
  };
  async function automatic(d,expected,kind) {
    const pool=[...items(d,'review'),...(d===5?bank:[])];
    const propose=async()=>planDay({profile:c,rows:await j.timeline(c),targets,bank:pool,now:at(d),gates:[targets]});
    const {plan}=await propose();
    check(plan && equal(plan.tasks.map(a=>a[0]),expected) && plan.tasks.every(a=>a[6]===kind),`journal decision day ${d}`);
    await j.append(plan);
    check(equal((await propose()).plan,plan),`stable scheduling day ${d}`);
    return plan;
  }
  async function start(p,slot) {
    const ctx=slotContext(p,slot), q=present(ctx,p.time,ctx.purpose);
    await j.append(q);return q;
  }
  const finish=async(p,slot)=>j.append(respond(await start(p,slot),1,p.time));
  const next={space:j.space,c};
  try {
    if(s.phase==='pause') {
      for(const d of [1,2]) {
        const p=await schedule(d,items(d,'review'));
        for(const i of [1,2,3]) await finish(p,i);
      }
      const {plan}=planDay({profile:c,rows:await j.timeline(c),targets,bank,now:at(5),gates:[targets]});
      await j.append(plan);await finish(plan,1);next.p=plan;
      check((await j.audit(c)).started===1,'pause between gate questions');
    } else if(s.phase==='overnight') {
      const proposal=planDay({profile:c,rows:await j.timeline(c),targets,bank:[...bank,...items(6,'review')],
        now:at(6),minutes:3,gates:[targets]});
      check(equal(proposal.plan,s.p),'overnight pinned gate');
      await j.takeOver(c,1);
      for(const i of [2,3]) {
        const ctx=slotContext(s.p,i), q=present(ctx,at(6),'gate');
        check(ctx.form===2,`preserved form slot ${i}`);
        await j.append(q);await j.append(respond(q,1,at(6)));
      }
      const stamp=(await gate(6)).stamp;
      check(stamp?.evidence.length===3,'overnight stamp');
      const copy=await restoreParts(await j.exportParts());
      try {
        const recovered=challenge((await copy.timeline(c)).map(r=>r.event),targets,bank,at(7));
        check(equal(stamp,recovered.stamp),'overnight stamp restored');
      } finally {copy.close();}
    } else if(s.phase==='hint') {
      const peer=await openSegments(j.space);
      try {
        const outdated=planEvent(c,at(1),10,{track:'en',tasks:items(1,'review')},await peer.audit(c));
        const p=await schedule(1,items(1,'review'));
        await peer.takeOver(c,1);
        check(await peer.append(outdated).then(()=>false,e=>e.message==='STALE_PLAN')&&!peer.blocked(),'stale plan refused');
        await j.takeOver(c,2);
        await finish(p,1);await finish(p,2);const q=await start(p,3);
        await j.append(help(q,'key',p.time));next.p=p;
      } finally {peer.close();}
    } else if(s.phase==='mid') {
      const h=(await j.resume(c)).event;
      check(h.help==='key'&&equal((await j.audit(c)).plan,s.p),'hint persisted');
      await j.takeOver(c,3);
      const a=respond(h,1,h.time);await j.append(a);await j.append(a);
      check(card(await log(),targets[2],at(1)).total===0,'duplicate support has no mastery');
      const p=await automatic(2,[3,1,2],'review');for(const i of [1,2,3]) await finish(p,i);
      await finish(await automatic(3,[3],'review'),1);
      const ready=await gate(5);check(ready.items.length===3,'three stable goals');
      const g=await automatic(5,[1,2,3],'gate');await finish(g,1);next.q=await start(g,2);next.p=g;
    } else if(s.phase==='finish') {
      const r=await gate(5);check(equal(r.resume,s.q)&&!r.stamp,'gate resumed');
      await j.takeOver(c,4);await j.append(respond(s.q,1,at(5)));await finish(s.p,3);
      const done=await gate(5);check(done.stamp?.evidence.length===3,'one complete gate');
      const q=await start(await automatic(6,[3],'review'),1);
      await j.append(respond(q,0,q.time,{error:'request'}));
      const u=card(await log(),targets[2],at(6));check(u.status==='review'&&equal((await gate(6)).stamp,done.stamp),'stamp retained');
      next.file=await container(await j.exportParts()).text();next.head=(await j.audit(c)).head;next.stamp=done.stamp;
      check(await j.exportBackup().then(()=>false,e=>e.message==='USE_PARTS'),'no lossy downgrade');
    } else {
      check(j.space!==s.space && equal((await j.audit(c)).head,s.head)&&equal((await gate(6)).stamp,s.stamp)&&
        await container(await j.exportParts()).text()===s.file,'v3 restore exact');
      check((await j.timeline({...c,profileId:crypto.randomUUID()})).length===0,'profile isolated');
      check(card(await log(),targets[2],at(6)).due===at(7),'restored due date');
      const expected=planDay({profile:c,rows:await j.timeline(c),targets,bank:items(7,'review'),now:at(7)});
      check(expected.plan?.tasks.length===1 && expected.plan.tasks[0][0]===3 && expected.plan.tasks[0][7]==='oldest','restored priority from evidence');
    }
    return {passed,state:next};
  } finally {j.close();}
}
