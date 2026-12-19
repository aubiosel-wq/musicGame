export const POLYRHYTHM = Object.freeze({
  groupsA: Object.freeze([0, 2, 4]),
  groupsB: Object.freeze([0, 3]),
  step: .31,
});

const conductingPattern = (groups, step) => Object.freeze({
  groups: Object.freeze(groups), step, label: groups.join(' + '),
});
const TRANSFERS = [
  conductingPattern([3, 2, 2], .29),
  conductingPattern([2, 3, 2], .32),
  conductingPattern([2, 2, 3], .27),
  conductingPattern([3, 2, 2], .34),
  conductingPattern([2, 3, 2], .25),
  conductingPattern([2, 2, 3], .31),
];

export const CONDUCTING = Object.freeze({
  guided: conductingPattern([2, 2, 3], .36),
  transfer: TRANSFERS[0],
});

export function transferPattern(attempt) {
  return TRANSFERS[(Number.isSafeInteger(attempt) && attempt > 0 ? attempt : 0) % TRANSFERS.length];
}

export function groupStarts(groups) {
  let count = 0;
  return groups.map((size) => {
    const start = count;
    count += size;
    return start;
  });
}

export function roundPlan(pattern) {
  const subdivisions = pattern.groups.reduce((sum, size) => sum + size, 0);
  const accents = groupStarts(pattern.groups);
  const barSeconds = subdivisions * pattern.step;
  return {
    ...pattern, subdivisions, accents, barSeconds,
    targets: [1, 2].flatMap((bar) => accents.map((start) => (bar * subdivisions + start) * pattern.step)),
    duration: barSeconds * 3,
  };
}

export function scoreRound(targets, inputs, tolerance = .13) {
  const taps = inputs.filter(Number.isFinite).toSorted((a, b) => a - b);
  const ordered = targets.map((time, index) => ({ time, index })).sort((a, b) => a.time - b.time);
  // Match in chronological order, maximizing hit count before minimizing
  // absolute error. A duplicate cannot replace a better hit on the same beat.
  const rows = Array.from({ length: ordered.length + 1 }, () => Array(taps.length + 1));
  for (let i = ordered.length; i >= 0; i--) {
    for (let j = taps.length; j >= 0; j--) {
      if (i === ordered.length || j === taps.length) {
        rows[i][j] = { count: 0, error: 0, choice: 'end' };
        continue;
      }
      const skipTarget = rows[i + 1][j];
      const skipTap = rows[i][j + 1];
      const better = (a, b) => a.count > b.count || (a.count === b.count && a.error < b.error - 1e-12);
      let best = better(skipTarget, skipTap) ? { ...skipTarget, choice: 'target' } : { ...skipTap, choice: 'tap' };
      const target = ordered[i].time;
      const distance = Math.abs(taps[j] - target);
      const roundoff = Number.EPSILON * Math.max(1, Math.abs(target), Math.abs(taps[j]));
      if (distance <= tolerance + roundoff) {
        const next = rows[i + 1][j + 1];
        const hit = { count: next.count + 1, error: next.error + distance, choice: 'hit' };
        if (!better(best, hit)) best = hit;
      }
      rows[i][j] = best;
    }
  }
  const hits = targets.map(() => null);
  for (let i = 0, j = 0; i < ordered.length && j < taps.length;) {
    const { choice } = rows[i][j];
    if (choice === 'hit') {
      const { index, time } = ordered[i++];
      hits[index] = Math.round((taps[j++] - time) * 1000) || 0;
    } else if (choice === 'tap') j++;
    else i++;
  }
  const matched = hits.filter((hit) => hit !== null);
  const extras = taps.length - matched.length;
  const meanError = matched.length
    ? Math.round(matched.reduce((sum, hit) => sum + Math.abs(hit), 0) / matched.length)
    : null;
  return { hits, extras, meanError, matched: matched.length, passed: matched.length >= Math.ceil(targets.length * .8) && extras <= 1 };
}

export function visibleBeat(round, elapsed) {
  const count = round.subdivisions;
  const step = Math.max(0, Math.floor(elapsed / round.step));
  const localStep = step % count;
  const bar = Math.floor(step / count);
  const coached = bar === 0 || round.coached;
  return { bar, localStep, coached, accent: coached && round.accents.includes(localStep) };
}

// The pickup is genuinely accented in audio, but only the guided conductor
// may turn that pattern into stage lights. The visible bar/clock stays common.
export function conductingVisualBeat(round, elapsed) {
  const { bar, coached, accent } = visibleBeat(round, elapsed);
  const showGrouping = round.coached === true;
  return { bar, a: showGrouping && accent, b: showGrouping && coached && !accent };
}
