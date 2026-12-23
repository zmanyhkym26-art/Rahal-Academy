import {example,reserve,answer} from '../p2/events.mjs';

export async function races(local,check) {
  const peer = window.open('/peer','_blank');
  if (!peer) throw Error('peer not created');
  try {
    for (let i=0; !peer.rahPeer && i<100; i++) await new Promise(r=>setTimeout(r,40));
    const remote = peer.rahPeer;
    check(!!remote && peer !== window,'second same-origin window');
    const trial = reserve(example());
    await local.append(trial);
    const denied = await remote.append(answer(trial,1)).then(()=>false,e=>e.message === 'NOT_OWNER');
    check(denied,'second window defaults to read only');
    const old = trial.context;
    const result = await remote.takeOver(old,1);
    check(result === 2 && (await local.ownership(old)).writable === false,'generation transferred');
    check(await local.takeOver(old,1).then(()=>false,e=>e.message === 'STALE_GENERATION'),'stale transfer rejected');
    const accepted = await remote.append(answer(trial,1));
    check((await local.append(accepted.event)).localSeq === 2,'old owner may only reread existing receipt');
    check(await local.append(reserve({...old,turn:2})).then(()=>false,e=>e.message === 'NOT_OWNER'),'woken stale owner fenced');
    const competing = await Promise.allSettled([local.takeOver(old,2),remote.takeOver(old,2)]);
    check(competing.filter(r=>r.value === 3).length === 1 &&
      competing.filter(r=>r.reason?.message === 'STALE_GENERATION').length === 1,'only one simultaneous claimant');
    const runs = 100;
    for (const mode of ['commit-first','transfer-first','simultaneous']) {
      let saved = 0, fenced = 0;
      for (let i=0; i<runs; i++) {
        const c = example(), p = reserve(c), event = answer(p,1);
        await local.append(p);
        const submit = () => local.append(event).then(()=>true, e=>{
          if (e.message !== 'NOT_OWNER') throw e;
          return false;
        });
        const transfer = () => remote.takeOver(c,1);
        let success;
        if (mode === 'commit-first') { success = await submit(); await transfer(); }
        if (mode === 'transfer-first') { await transfer(); success = await submit(); }
        if (mode === 'simultaneous') {
          const pair = i%2 ? [submit(),transfer()] : [transfer(),submit()];
          success = (await Promise.all(pair))[i%2 ? 0 : 1];
        }
        if (success) saved++; else fenced++;
        const both = await Promise.all([remote.append(event),remote.append(event)]);
        const rows = await local.history(c);
        if (rows.length!==2 || rows.filter(r=>r.reward).length!==1 || both.some(r=>r.localSeq!==2) ||
            rows[1].event.eventId!==event.eventId || (await remote.resume(c)).localSeq!==2) throw Error(mode+' failed '+i);
      }
      check(saved+fenced===runs && (mode!=='commit-first'||saved===runs) && (mode!=='transfer-first'||fenced===runs),
        `${mode}: ${runs} verified; committed before transfer=${saved}; fenced=${fenced}`);
    }
  } finally { peer.rahPeer?.close(); peer.close(); }
}
