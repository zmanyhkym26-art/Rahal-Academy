import {isId} from './replay.mjs';

const positive = n => Number.isSafeInteger(n) && n > 0;
const validRow = (row, field) => row && Object.getPrototypeOf(row) === Object.prototype &&
  Object.keys(row).length === 3 && positive(row.skill) && positive(row.skillVersion) &&
  Array.isArray(row[field]);

function layers(targets) {
  if (!Array.isArray(targets) || !targets.length) throw TypeError('INVALID_GRAPH');
  const nodes = new Map();
  for (const t of targets) {
    if (!validRow(t, 'requires') || nodes.has(t.skill) ||
        new Set(t.requires).size !== t.requires.length) throw TypeError('INVALID_GRAPH');
    nodes.set(t.skill, {pending:t.requires.length, children:[]});
  }
  for (const t of targets) {
    for (const id of t.requires) {
      if (!nodes.has(id)) throw TypeError('INVALID_GRAPH');
      nodes.get(id).children.push(t);
    }
  }

  // Process the entire DAG, including disconnected components. Shorter prerequisite
  // depth comes first; equal depths use the smaller numeric ID, never input order.
  const levels = [];
  let ready = targets.filter(t => !t.requires.length), seen = 0;
  while (ready.length) {
    levels.push(ready.sort((a, b) => a.skill - b.skill));
    seen += ready.length;
    const next = [];
    for (const t of ready) {
      for (const child of nodes.get(t.skill).children) {
        if (--nodes.get(child.skill).pending === 0) next.push(child);
      }
    }
    ready = next;
  }
  if (seen !== targets.length) throw TypeError('GRAPH_CYCLE');
  return levels;
}

// A call covers just one profile/subject/track/course. Skill IDs are unique in
// that graph; a different semantic version must not inherit a placement score.
function scoresBySkill(targets, scores) {
  if (!Array.isArray(scores)) throw TypeError('INVALID_SCORES');
  const versions = new Map(targets.map(t => [t.skill, t.skillVersion]));
  const results = new Map();
  for (const row of scores) {
    if (!validRow(row, 'values') || versions.get(row.skill) !== row.skillVersion ||
        results.has(row.skill) || row.values.length > 3 ||
        ![...row.values].every(v => v === 0 || v === 1 || v === null)) {
      throw TypeError('INVALID_SCORES');
    }
    const complete = row.values.length === 3 && !row.values.includes(null);
    results.set(row.skill, complete ? row.values.filter(v => v === 1).length : null);
  }
  return results;
}

export function route({targets, track, profileId, subject, course, mode, scores = []}) {
  if (!isId(profileId) || !positive(course) || !['languages', 'math', 'science'].includes(subject) ||
      !['en', 'zh', 'neutral'].includes(track) || !['start', 'diagnostic'].includes(mode)) {
    throw TypeError('INVALID_ROUTE');
  }
  const levels = layers(targets);
  const results = scoresBySkill(targets, scores);
  // Start is an explicit choice. A diagnostic stays provisional if ANY target
  // lacks three measured answers, including when a later skill is unmeasured.
  const provisional = mode === 'diagnostic' && targets.some(t => results.get(t.skill) == null);
  const recommend = ({skill, skillVersion}, reason) =>
    ({profileId, track, subject, course, skill, skillVersion, provisional, reason});
  if (mode === 'start') return recommend(levels[0][0], 'start');

  // Placement only: skip a target with at least two correct out of three.
  // Never average skills. If all qualify, suggest practice at the deepest level
  // (lowest ID there), not mastery, a stamp or a move beyond this graph.
  for (const level of levels) {
    for (const t of level) {
      const correct = results.get(t.skill);
      if (correct == null) return recommend(t, 'incomplete');
      if (correct < 2) return recommend(t, 'below-threshold');
    }
  }
  return recommend(levels.at(-1)[0], 'practice');
}
