import {reserve, example, hint, answer} from '../p2/events.mjs';
import {openJournal} from '../p2/storage.mjs';

const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
// Abort a REAL transaction after a selected successful write, not a mocked DB.
async function cut(journal, event, target) {
  const proto = IDBObjectStore.prototype;
  const method = target === 'events' ? 'add' : 'put';
  const original = proto[method];
  let cutSeen = false;
  proto[method] = function(...args) {
    const request = original.apply(this, args);
    if (this.name === target) request.addEventListener('success', () => {
      cutSeen = true;
      this.transaction.abort();
    });
    return request;
  };
  try { await journal.append(event); return false; }
  catch (e) { return cutSeen && e.name === 'AbortError'; }
  finally { proto[method] = original; }
}

// Discard the actual completion notification at the IDB boundary, then close Chrome.
async function loseReceipt(journal, event) {
  const proto = IDBDatabase.prototype;
  const original = proto.transaction;
  let settled = false;
  const committed = new Promise((resolve, reject) => {
    proto.transaction = function(...args) {
      const tx = original.apply(this, args);
      tx.addEventListener('complete', e => { e.stopImmediatePropagation(); resolve(); });
      tx.addEventListener('abort', () => reject(Error('commit unexpectedly aborted')));
      return tx;
    };
    journal.append(event).then(() => { settled = true; }, reject);
  });
  try { await committed; await new Promise(resolve => setTimeout(resolve, 15)); return !settled; }
  finally { proto.transaction = original; }
}

export async function run(stage, state) {
  const passed = [];
  function check(ok, name) {
    if (!ok) throw Error(name);
    passed.push(name);
  }
  async function rejects(op, name) {
    try { await op(); } catch { check(true,name); return; }
    throw Error('unexpected success: '+name);
  }
  const legacy = window.localStorage;
  if (stage === 'present') legacy.setItem('rahalV1','SYNTHETIC-DO-NOT-TOUCH');
  let touches = 0;
  Object.defineProperty(window,'localStorage',{get(){ touches++; throw Error('legacy access'); }});
  const journal = await openJournal();
  // Restore using only the durable scope, not the expected fixture passed by the harness.
  const scopes = await journal.scopes();
  check(scopes.length === (stage === 'present' ? 0 : 1), stage+': persisted scope discovery');
  if (stage === 'present') {
    await (await import('./audit.mjs')).auditChecks(check);
    await (await import('./turns.mjs')).turns(check);
    const p = reserve(example(), 100);
    const c = p.context;
    check(await cut(journal,p,'events'), 'abort reservation after event write');
    check(await journal.resume(c) === null,'no partial position after abort');
    const saved = await journal.append(p);
    check(saved.localSeq === 1 && same(saved.event,p),'reservation saved, first sequence reused');
    state = {p,saved};
  } else if (stage === 'unassisted') {
    const {p,saved} = state;
    const c = p.context;
    const beforeHint = await journal.resume(scopes[0]);
    check(same(beforeHint,saved) && answer(beforeHint.event,1).support === 0,'restart before hint: exact independent opportunity');
    await journal.takeOver(c,1);
    const h = hint(p,101);
    check(await cut(journal,h,'positions'),'abort hint after position write');
    check(same(await journal.resume(c),saved),'failed hint not disclosed');
    const helped = await journal.append(h);
    check(helped.localSeq === 2,'hint persisted');
    state = {p,h,helped};
  } else if (stage === 'submit') {
    const {p,h,helped} = state;
    const c = p.context;
    const previous = await journal.resume(scopes[0]);
    check(same(previous,helped),'launch 3: identical hint, question order and source');
    await journal.takeOver(c,2);
    const a = answer(previous.event,0,90); // reversed wall clock
    await rejects(()=>journal.append(answer(p,1)), 'reject bypassed hint');
    await rejects(()=>journal.append({...a,support:0}), 'reject false independence');
    await rejects(()=>journal.append({...a,context:{...c,item:3}}), 'reject switched question');
    await rejects(()=>journal.append(reserve(c)), 'cannot displace open attempt');
    for (const store of ['events','positions','meta']) {
      check(await cut(journal,a,store),'abort answer at '+store);
      check(same(await journal.resume(c),helped) && (await journal.history(c)).length === 2,
        'unchanged cursor and log after '+store);
    }
    check(await loseReceipt(journal,a),'no early success when completion notification is lost');
    state.a = a;
  } else {
    const {p,h,helped,a} = state;
    const c = p.context;
    const restored = await journal.resume(scopes[0]);
    check(same(restored.event,a) && restored.localSeq === 3 && restored.sourceId === helped.sourceId,
      'launch 4: complete answer after lost acknowledgement');
    check(restored.event.support === 1 && restored.event.score === 0,'hint and measured zero intact');
    check(same(await journal.append(a),restored),'lost receipt reread before takeover');
    await journal.takeOver(c,3);
    const history = await journal.history(c);
    check(same(history.map(r=>r.event),[p,h,a]) && same(history.map(r=>r.localSeq),[1,2,3]),
      'append-only history in local order despite clock rollback');
    await rejects(()=>journal.append(answer(h,1)), 'closed attempt protected');
    const other = example();
    const zh = {...c,track:'zh',planId:crypto.randomUUID()};
    check(await journal.resume(other) === null && await journal.resume(zh) === null,'other scopes initially empty');
    const foreign = await journal.append(reserve(other));
    const second = await journal.append(reserve(zh));
    check(foreign.localSeq === 1 && second.localSeq === 4, 'per-profile sequence across tracks');
    const result = await journal.append(answer(second.event,null));
    check(result.event.score === null && result.event.support === 0 && result.localSeq === 5,'unmeasured is not zero');
    check(same(await journal.resume(c),restored) && (await journal.history(c)).length === 3 &&
      (await journal.history(other)).length === 1 && (await journal.history(zh)).length === 2,'two profiles and tracks isolated');
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function() { throw new DOMException('Injected write failure','QuotaExceededError'); };
    try { await rejects(()=>journal.append(answer(foreign.event,1)),'synchronous write failure rejected'); }
    finally { IDBObjectStore.prototype.put = original; }
    check(same(await journal.resume(other),foreign) && (await journal.history(other)).length === 1, 'no partial write after synchronous failure');
    const next = answer(foreign.event,1);
    await rejects(()=>journal.append({...next,eventId:a.eventId}), 'unique constraint rejects event collision');
    check(same(await journal.resume(other),foreign), 'failed add rolls back position');
    const reordered = Object.fromEntries(Object.entries(next.context).reverse());
    const confirmed = await journal.append({...next,context:reordered});
    check(confirmed.localSeq === 2 && confirmed.event.score === 1, 'plain independent answer saved on retry');
    const repeat = await journal.append(next).then(r=>same(r,confirmed),e=>e.message);
    const reuse = await journal.append(reserve(other)).then(()=> 'accepted',e=>e.message);
    check(repeat === true && reuse === 'OPPORTUNITY_TAKEN',`retry=${repeat}, same opportunity=${reuse}`);
    const reason = op => op.then(()=>false,e=>e.message);
    check(await reason(journal.append({...next,score:0})) === 'EVENT_CONFLICT','conflicting replay refused');
    check(await reason(journal.append(reserve({...other,turn:3}))) === 'INVALID_TURN','no skipped turn');
    check(await reason(journal.append(reserve({...other,turn:2,track:'zh'}))) === 'INVALID_TURN','no cross-track retry');
    const fresh = await journal.append(reserve({...other,turn:2}));
    check(fresh.priorAttempt === foreign.event.attemptId,'intentional next turn linked');
    const retryAnswer = answer(fresh.event,1);
    const pair = await Promise.all([journal.append(retryAnswer),journal.append(retryAnswer)]);
    check(same(...pair) && pair[0].localSeq === 4 && confirmed.reward && !pair[0].reward,'double click returns one result and one reward');
    await (await import('./races.mjs')).races(journal,check);
  }
  journal.close();
  if (stage === 'resume') {
    const lab = await import('./lab.mjs').catch(() => null);
    check(!!lab,'synthetic visual path available');
    const panel = document.createElement('section');
    const failed = await lab.mount(panel);
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function(...args) {
      const req = add.apply(this,args);
      req.addEventListener('success',()=>this.transaction.abort());
      return req;
    };
    try { panel.querySelector('button').click(); await failed.finished; }
    finally { IDBObjectStore.prototype.add = add; }
    check(panel.dataset.stage === 'uncertain' && !panel.textContent.includes('محفوظ'),'lab does not claim failed save');
    const recovery = await lab.mount(panel);
    check(panel.dataset.stage === 'readonly','lab waits for explicit takeover');
    panel.querySelector('button').click();
    const machine = await recovery.transfer;
    check(panel.querySelectorAll('button').length === 2, 'lab displays only a reserved question');
    panel.querySelector('button').click();
    check(panel.dataset.stage === 'saving' && panel.querySelector('button').disabled, 'lab awaits commit');
    await machine.finished;
    check(panel.dataset.stage === 'saved' && panel.textContent.includes('محفوظ'), 'lab acknowledges committed result');
    await lab.mount(panel);
    check(panel.dataset.stage === 'saved' && !panel.querySelector('button'), 'lab reopens without submitting twice');
    await rejects(()=>journal.resume(state.p.context), 'closed storage does not fall back');
    const upgraded = await new Promise((resolve,reject)=>{
      const request = indexedDB.open('rahal.p2.synthetic.groupA',2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    upgraded.close();
    await rejects(openJournal,'newer database rejected, no reset');
  }
  check(touches === 0 && legacy.getItem('rahalV1') === 'SYNTHETIC-DO-NOT-TOUCH',stage+': legacy storage untouched');
  return {passed,state};
}
