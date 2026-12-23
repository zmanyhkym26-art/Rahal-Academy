import test from 'node:test';
import assert from 'node:assert/strict';
const core = await import('../p2/events.mjs').catch(e => {
  if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
  return {};
});

test('reservation binds a unique attempt to a versioned, immutable presentation', () => {
  assert.equal(typeof core.reserve, 'function');
  const sample = core.example();
  const event = core.reserve(sample);
  assert.equal(event.type, 'presented');
  assert.equal(new Set([event.eventId, event.attemptId, event.presentationId]).size, 3);
  assert.notEqual(core.reserve(sample).attemptId, event.attemptId);
  sample.order.reverse();
  assert.deepEqual(event.context.order, [2, 1]);
  assert.throws(() => event.context.order.reverse());
  assert.deepEqual(core.validate(JSON.parse(JSON.stringify(event))), event);
});

test('scope separates two profiles, tracks, subjects and skill versions', () => {
  const c = core.example();
  const variants = [c, {...c, profileId:crypto.randomUUID()}, {...c, track:'zh'}, {...c, subject:'math'}, {...c, skillVersion:2}];
  assert.equal(new Set(variants.map(x => JSON.stringify(core.skillKey(x)))).size, variants.length);
});

test('hint and answer retain attempt and presentation; zero is measured, null is not', () => {
  const p = core.reserve(core.example(), 10);
  const h = core.hint(p, 11);
  const a = core.answer(h, 0, 12);
  assert.equal(a.attemptId, p.attemptId);
  assert.equal(a.presentationId, p.presentationId);
  assert.equal(a.previous, h.eventId);
  assert.equal(h.previous, p.eventId);
  assert.equal(a.support, 1);
  assert.equal(a.score, 0);
  assert.equal(core.answer(p, null).reason, 'unmeasured');
  assert.equal(core.answer(p, 1).support, 0);
  assert.throws(() => core.answer(a, 1));
  assert.throws(() => core.answer(p, undefined));
});

test('reject unknown protocol, raw fields, nested strings and invalid evidence', () => {
  const p = core.reserve(core.example());
  for (const bad of [{schema:2},{type:'x'},{raw:'synthetic'},{time:-1},{eventId:p.attemptId}])
    assert.throws(() => core.validate({...p,...bad}));
  for (const bad of [{profileId:'name'},{item:'text'},{order:[1,1]}, {skill:0},
    {order:Object.assign([2,1],{note:'synthetic'})}])
    assert.throws(() => core.reserve({...p.context,...bad}));
  assert.throws(() => core.answer(p, 'sample'));
});

test('predecessor cannot alias reserved IDs and reason must match measurement', () => {
  const p = core.reserve(core.example());
  const a = core.answer(p, 0);
  assert.throws(() => core.validate({...a, reason:'unmeasured'}));
  assert.throws(() => core.validate({...a, score:null}));
  for (const previous of [a.eventId, a.attemptId, a.presentationId, p.context.profileId,
    p.context.sessionId, p.context.planId]) {
    assert.throws(() => core.validate({...a, previous}));
    assert.throws(() => core.validate({...core.hint(p), previous, eventId:a.eventId}));
  }
});
