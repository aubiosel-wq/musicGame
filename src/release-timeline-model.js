// Original fictional planning fixtures. A day means a boundary, not a
// promise that a real vendor accepts an intake or publishes a recording.
function task(id, label, readyDay, duration, dependsOn, startChoices) {
  return Object.freeze({
    id, label, readyDay, duration,
    dependsOn: Object.freeze(dependsOn),
    startChoices: Object.freeze(startChoices),
  });
}

function defineCase(id, title, goal, announcedDay, allowedReleaseDays, releaseChoices, tasks) {
  return Object.freeze({
    id, title, goal, announcedDay,
    allowedReleaseDays: Object.freeze(allowedReleaseDays),
    releaseChoices: Object.freeze(releaseChoices),
    tasks: Object.freeze(tasks),
  });
}

export const RELEASE_TIMELINE_CASES = Object.freeze({
  guide: defineCase(
    'guide', '保留原定发布日',
    '让母带与封面分别开工，只有两者都结束才校验；再走完接收工序，判断第 7 天能否保留。',
    7, [7], [6, 7, 8],
    [
      task('master', '母带整理', 0, 3, [], [0, 1, 2]),
      task('art', '封面资料', 0, 2, [], [0, 1, 2, 3]),
      task('validation', '交付包校验', 0, 2, ['master', 'art'], [1, 2, 3, 4]),
      task('intake', '分发接收', 0, 2, ['validation'], [3, 4, 5, 6]),
    ],
  ),
  transfer: defineCase(
    'transfer', '原定发布日受阻',
    '母带现在需要五天，封面资料第 2 天才开始可用。重排工序，明确保留第 8 天还是更改发布日期。',
    8, [9, 10], [8, 9, 10],
    [
      task('master', '母带整理', 0, 5, [], [0, 1, 2]),
      task('art', '封面资料', 2, 2, [], [0, 1, 2, 3, 4]),
      task('validation', '交付包校验', 0, 2, ['master', 'art'], [3, 4, 5, 6]),
      task('intake', '分发接收', 0, 2, ['validation'], [5, 6, 7, 8]),
    ],
  ),
});

function findCase(caseId) {
  return typeof caseId === 'string' && Object.hasOwn(RELEASE_TIMELINE_CASES, caseId)
    ? RELEASE_TIMELINE_CASES[caseId] : null;
}

function asRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function getOwn(record, key) {
  return record && Object.hasOwn(record, key) ? record[key] : undefined;
}

export function createReleaseTimelineDraft() {
  return {starts: {master: null, art: null, validation: null, intake: null}, releaseDay: null, decision: null};
}

function timeline(item, draft) {
  const starts = asRecord(getOwn(asRecord(draft), 'starts'));
  return item.tasks.map(({id, duration, startChoices}) => {
    const day = getOwn(starts, id);
    const start = startChoices.includes(day) ? day : null;
    return {id, start, end: start === null ? null : start + duration};
  });
}

function earliestIntake(item) {
  // Fixtures are topologically ordered: derive the earliest offered slot
  // after both resource availability and all predecessor end boundaries.
  const ends = new Map();
  for (const {id, readyDay, duration, dependsOn, startChoices} of item.tasks) {
    const predecessors = dependsOn.map(predecessor => ends.get(predecessor));
    const start = predecessors.some(end => typeof end !== 'number') ? undefined
      : startChoices.find(day => day >= Math.max(readyDay, ...predecessors));
    ends.set(id, start === undefined ? null : start + duration);
  }
  return ends.get('intake') ?? null;
}

export function getReleaseTimelinePlan(caseId, draft) {
  const item = findCase(caseId);
  if (!item) return {spans: [], earliestDay: null, intakeEndDay: null};
  const spans = timeline(item, draft);
  return {spans, earliestDay: earliestIntake(item), intakeEndDay: spans.find(({id}) => id === 'intake').end};
}

export function gradeReleaseTimeline(caseId, draft) {
  const item = findCase(caseId);
  if (!item) return {readiness: false, dependencies: false, frontier: false, decision: false, passed: false};

  const {spans, intakeEndDay} = getReleaseTimelinePlan(caseId, draft);
  const byId = new Map(spans.map(span => [span.id, span]));
  const readiness = item.tasks.every(task => {
    const {start} = byId.get(task.id);
    return start !== null && start >= task.readyDay;
  });
  const dependencies = item.tasks.every(task => {
    if (task.dependsOn.length === 0) return true;
    const {start} = byId.get(task.id);
    return start !== null && task.dependsOn.every(id => {
      const end = byId.get(id).end;
      // End is excluded: an event ending at day N does not occupy N.
      return end !== null && end <= start;
    });
  });

  const record = asRecord(draft);
  const releaseDay = getOwn(record, 'releaseDay');
  const offeredRelease = item.releaseChoices.includes(releaseDay);
  const frontier = offeredRelease && intakeEndDay !== null && releaseDay >= intakeEndDay;
  const expectedDecision = releaseDay === item.announcedDay ? 'keep' : 'move';
  const decision = offeredRelease && item.allowedReleaseDays.includes(releaseDay) &&
    getOwn(record, 'decision') === expectedDecision;
  return {readiness, dependencies, frontier, decision, passed: readiness && dependencies && frontier && decision};
}
