import {advance,empty,canonical,equal,rebuild} from '../p2/replay.mjs';
import {encode,decode,MAX_BYTES} from '../p2/backup.mjs';

// Deterministic UUID-shaped synthetic fixtures. No browser profile or external data needed.
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
export function fixture(hints=true,n=10000) {
  const entries=[1,2].map(k=>({state:empty(id(k)),rows:[]}));
  for(let i=0;i<n;i++) {
    const {state,rows}=entries[i%2], t=1700000000000+10*i, base=100000+i*10;
    const context={profileId:state.profileId,planId:id(10+i%4),sessionId:id(100+Math.floor(i/100)),
      day:'2026-01-01',zone:'UTC',subject:'languages',track:i%4<2?'en':'zh',course:1,unit:1,
      skill:1+i%7,skillVersion:1+i%3,item:i+1,revision:1+i%2,family:1,situation:1,form:1,
      bundle:1+i%3,policy:1+i%2,planVersion:1,slot:i+1,turn:1,order:[2,1],purpose:'practice'};
    const p={schema:1,type:'presented',eventId:id(base),presentationId:id(base+1),attemptId:id(base+2),context,time:t};
    const push=e=>rows.push(advance(state,e,id(5),null));
    push(p);
    const support=Number(hints && i%5===0);
    if(support) push({...p,eventId:id(base+3),type:'hinted',previous:p.eventId,time:t+1});
    const score=i%23===0?null:Number(i%3!==0);
    push({...p,eventId:id(base+4),type:'answered',previous:support?id(base+3):p.eventId,time:t+2,
      score,reason:score===null?'unmeasured':null,response:'choice',support});
  }
  return entries;
}
export function legacyBody(entries) {
  const rows=entries.flatMap(x=>x.rows);
  const versions=new Set(rows.map(({event:{context:c}})=>canonical([c.course,c.bundle,c.policy,c.skillVersion,c.revision])));
  return {format:'rahal-synthetic',version:1,reader:1,contract:1,count:rows.length,
    versions:[...versions].sort().map(s=>JSON.parse(s)),entries};
}
if(typeof process!=='undefined' && process.argv[1]?.endsWith('volume.mjs')) {
  let failed=false;
  for(const hints of [true,false]) {
    const entries=fixture(hints), body=legacyBody(entries);
    const before=Buffer.byteLength(canonical(body));
    const result={attempts:10000,events:body.count,hints,legacyBodyBytes:before,limit:MAX_BYTES};
    const start=performance.now();
    try {
      const file=await encode(entries);
      result.exportMs=Math.round(performance.now()-start);
      result.fileBytes=Buffer.byteLength(file);
      const t=performance.now(), copy=await decode(file);
      result.decodeMs=Math.round(performance.now()-t);
      if (!equal(copy,entries)) throw Error('NOT_IDENTICAL');
      for(const {state,rows} of copy) {
        const checkpoint=rebuild(rows.slice(0,Math.floor(rows.length/2)));
        if(!equal(rebuild(rows,state.head,checkpoint),state)) throw Error('CHECKPOINT');
      }
      result.allRowsAndCheckpoints=true;
    } catch(e) {result.error=e.message;failed=true;}
    result.processPeakRSSKiB=process.resourceUsage().maxRSS;
    console.log(JSON.stringify(result));
  }
  if(failed) process.exitCode=1;
}
