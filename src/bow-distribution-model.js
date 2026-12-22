// Original, silent diagrams of one constant-rate movement along a finite rail.
// Positions and durations are abstract integer units, not real bow strokes,
// physical lengths, timbral predictions, or an instruction to use this rate in
// every musical phrase.
const railMax = 24;

function makeCase(id, label, start, end, durations, minimumReserve) {
  const sign = Math.sign(end - start);
  const direction = sign > 0 ? 'toward-tip' : 'toward-frog';
  const reserve = sign > 0 ? railMax - end : end;
  const distance = Math.abs(end - start);
  const totalDuration = durations.reduce((sum, n) => sum + n, 0);
  if (![start, end].every(n => Number.isInteger(n) && 0 <= n && n <= railMax) ||
      sign === 0 || durations.length !== 3 ||
      !durations.every(n => Number.isInteger(n) && n > 0) ||
      !Number.isInteger(minimumReserve) || minimumReserve < 0 || reserve < minimumReserve ||
      durations.some(n => (distance * n) % totalDuration !== 0)) {
    throw new RangeError('An original bow case requires ordered feasible fixed endpoints, integral allocations and room before the edge');
  }
  // The endpoint fixes travel and residual rail. Moving internal joints cannot
  // use or earn additional reserve; it is not a third independent grade.
  return Object.freeze({
    id, label, railMax, start, end,
    durations: Object.freeze([...durations]), direction, minimumReserve, reserve,
  });
}

export const BOW_DISTRIBUTION_CASES = Object.freeze([
  makeCase('guide', '导练 · 向弓尖', 2, 14, [2, 3, 1], 6),
  makeCase('transfer', '换谱 · 向弓根', 22, 4, [1, 3, 2], 4),
]);

const cases = new Map(BOW_DISTRIBUTION_CASES.map(c => [c.id, c]));

export const emptyBowDistributionDraft = () => ({ first: null, second: null });

export function gradeBowDistribution(caseId, draft) {
  const c = cases.get(caseId);
  if (!c) throw new RangeError('Select an original bow distribution case');
  const { first, second } = draft ?? emptyBowDistributionDraft();
  const totalDistance = Math.abs(c.end - c.start);
  const totalDuration = c.durations.reduce((sum, n) => sum + n, 0);
  const sign = Math.sign(c.end - c.start);

  // Read distances in the direction of travel. Absolute segment length alone
  // could otherwise turn a backward move into an apparently usable allocation.
  const divisions = Number.isInteger(first) && Number.isInteger(second)
    ? [sign * (first - c.start), sign * (second - first), sign * (c.end - second)]
    : null;
  const order = divisions !== null && divisions.every(n => n > 0 && n < totalDistance);
  const allocations = order ? divisions : null;
  // Integer cross-products express the constant distance/duration relationship
  // without rounding or equating 'same sum' with 'same speed'.
  const proportional = order &&
    allocations.every((n, i) => n * totalDuration === c.durations[i] * totalDistance);

  return { passed: order && proportional, checks: { order, proportional }, allocations, totalDistance, totalDuration };
}
