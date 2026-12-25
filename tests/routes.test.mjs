import test from 'node:test';
import assert from 'node:assert/strict';
import {example, skillKey} from '../p2/events.mjs';
import {route} from '../p2/routes.mjs';

const {profileId, subject, track, course} = example();
const scope = {profileId, track, subject, course};
const target = (skill, requires = [], skillVersion = 1) => ({skill, skillVersion, requires});
const score = (skill, values, skillVersion = 1) => ({skill, skillVersion, values});

test('start chooses the lowest numbered root, not a dependent or a scored shortcut', () => {
  assert.equal(typeof route, 'function');
  const targets = [target(1, [12, 4]), target(12), target(4, [], 2)];
  const expected = {...scope, skill:4, skillVersion:2, provisional:false, reason:'start'};
  assert.deepEqual(route({...scope, targets, mode:'start'}), expected);
  assert.deepEqual(route({...scope, targets:targets.toReversed(), mode:'start',
    scores:[score(4, [1, 1, 1], 2)]}), expected);
});

test('rejects empty, ambiguous or malformed graphs before offering a root', () => {
  const root = target(1);
  for (const targets of [[], null, [null], [root, root], [root, target(1, [], 2)],
    [root, target(2, [1, 1])], [root, target(2, [3])], [root, target(2, ['1'])],
    [root, target(2, null)], [target(0)], [target(1.5)], [target('1')],
    [target(1, [], 0)], [target(1, [], Number.MAX_SAFE_INTEGER + 1)],
    [{...root, track:'zh'}]]) {
    assert.throws(() => route({...scope, targets, mode:'start'}), /INVALID_GRAPH/);
  }
});

test('rejects self-loops and cycles even outside the starting component', () => {
  for (const targets of [[target(1, [1])], [target(1), target(2, [3]), target(3, [2])]]) {
    assert.throws(() => route({...scope, targets, mode:'start'}), /CYCLE/);
  }
});

test('requires an explicit mode and a valid P2 scope', () => {
  const request = {...scope, targets:[target(1)], mode:'start'};
  for (const invalid of [{profileId:'not-an-id'}, {subject:'unknown'}, {track:''},
    {course:0}, {course:'1'}, {mode:undefined}, {mode:'gate'}]) {
    assert.throws(() => route({...request, ...invalid}), /INVALID_ROUTE/);
  }
});

test('accepts at most one bounded score row per exact target in this call only', () => {
  const request = {...scope, targets:[target(1)], mode:'diagnostic'};
  const row = score(1, [1, 1, 0]);
  for (const scores of [null, {}, [null], [row, row], [score(2, [1])], [score(1, [1], 2)],
    [{...row, track:'zh'}], [{...row, profileId:example().profileId}],
    [score(1, '101')], [score(1, [1, 0, 1, null])], [score(1, [1, , 1])],
    [score(1, ['1'])], [score(1, [true])], [score(1, [2])], [score(1, [undefined])]]) {
    assert.throws(() => route({...request, scores}), /INVALID_SCORES/);
  }
});

test('three tasks per skill give separate English, Chinese and second profile recommendations', () => {
  const targets = [target(2, [8], 3), target(8, [9]), target(9)];
  const chinese = {...scope, track:'zh'};
  const other = {...scope, profileId:example().profileId};
  const inputs = [
    [scope, [score(9, [1, 0, 1]), score(8, [1, 1, 1]), score(2, [0, 0, 1], 3)], 2, 3],
    [chinese, [score(9, [0, 1, 0]), score(8, [1, 1, 1]), score(2, [1, 1, 1], 3)], 9, 1],
    [other, [score(9, [1, 1, 1]), score(8, [0, 0, 0]), score(2, [1, 1, 1], 3)], 8, 1]
  ];
  const before = structuredClone({targets, inputs});
  for (const [identity, scores, skill, skillVersion] of inputs) {
    const result = route({...identity, targets, mode:'diagnostic', scores});
    assert.deepEqual(result, {...identity, skill, skillVersion, provisional:false, reason:'below-threshold'});
    assert.deepEqual(skillKey(result), skillKey({...identity, skill, skillVersion}));
  }
  assert.deepEqual({targets, inputs}, before);
});

test('a shared prerequisite comes first; all strong scores suggest deepest practice, never a stamp', () => {
  const targets = [target(3, [8, 7]), target(7, [15]), target(2, [8]), target(8, [15]), target(15)];
  const scores = targets.map(t => score(t.skill, [1, 1, 0]));
  const request = {...scope, targets, mode:'diagnostic', scores};
  const expected = {...scope, skill:2, skillVersion:1, provisional:false, reason:'practice'};
  assert.deepEqual(route(request), expected);
  assert.deepEqual(route({...request, targets:targets.toReversed(), scores:scores.toReversed()}), expected);
  scores[4] = score(15, [0, 0, 1]);
  scores[1] = score(7, [0, 0, 0]);
  assert.deepEqual(route(request), {...expected, skill:15, reason:'below-threshold'});
});

test('null, short and missing samples are provisional, not failures or permission to skip', () => {
  const request = {...scope, targets:[target(1, [8]), target(8)], mode:'diagnostic'};
  const expected = {...scope, skill:8, skillVersion:1, provisional:true, reason:'incomplete'};
  for (const values of [[1, null, 1], [0, 0, null], [1, 1], [0], []]) {
    assert.deepEqual(route({...request, scores:[score(8, values), score(1, [1, 1, 1])]}), expected);
  }
  assert.deepEqual(route({...request, scores:[]}), expected);
  assert.deepEqual(route({...request, scores:[score(8, [0, 0, 0])]}),
    {...expected, reason:'below-threshold'});
});

test('fraction comparison and material classification need no language axes, audio or story', () => {
  const math = {profileId, subject:'math', track:'neutral', course:5};
  const science = {...math, subject:'science'};
  // Compare fractions on a number line, then in a recipe.
  const fractions = route({...math, targets:[target(6), target(7, [6])], mode:'diagnostic',
    scores:[score(6, [1, 1, 0])]});
  assert.deepEqual(fractions, {...math, skill:7, skillVersion:1, provisional:true, reason:'incomplete'});
  // One independent classification target with the same numeric ID.
  const materials = route({...science, targets:[target(6)], mode:'diagnostic',
    scores:[score(6, [1, 0, 0])]});
  assert.deepEqual(materials, {...science, skill:6, skillVersion:1, provisional:false, reason:'below-threshold'});
});
