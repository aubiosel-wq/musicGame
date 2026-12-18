/**
 * Ideal transverse string fixed at x=0 and x=L, with uniform mass density
 * and constant tension. x is normalized to the vibrating length.
 * https://openstax.org/books/university-physics-volume-1/pages/16-6-standing-waves-and-resonance
 */
export const LAB_FUNDAMENTAL = 110;
export const MAX_HARMONIC = 6;
export const PICKUP_STEP = .005;
export const NODE_TOLERANCE = .015;

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function requireHarmonic(n) {
  if (!Number.isInteger(n) || n < 1 || n > MAX_HARMONIC) {
    throw new RangeError('Mode must be an integer from 1 to ' + MAX_HARMONIC);
  }
}

export function limitedPickup(x) {
  if (!Number.isFinite(x)) return .5;
  return Math.round(clamp(x, 0, 1) / PICKUP_STEP) * PICKUP_STEP;
}

export function modeDisplacement(n, x) {
  requireHarmonic(n);
  if (!Number.isFinite(x) || x < 0 || x > 1) throw new RangeError('x must be on the string');
  const displacement = Math.sin(n * Math.PI * x);
  // Treat analytic nodes as exactly zero instead of leaking floating-point error.
  return Math.abs(displacement) < 1e-12 ? 0 : displacement;
}

export function modeNodes(n) {
  requireHarmonic(n);
  return Array.from({ length: n + 1 }, (_, index) => index / n);
}

export function modeAntinodes(n) {
  requireHarmonic(n);
  return Array.from({ length: n }, (_, index) => (index + .5) / n);
}

export function modeReadout(n, position, f1 = LAB_FUNDAMENTAL) {
  if (!Number.isFinite(f1) || f1 <= 0) throw new RangeError('Fundamental must be positive');
  const signed = modeDisplacement(n, position);
  return { hz: n * f1, wavelengthByLength: 2 / n, signed, amplitude: Math.abs(signed) };
}

export function frequencyForString(lengthMeters, tensionNewtons, densityKgPerMeter) {
  if (![lengthMeters, tensionNewtons, densityKgPerMeter].every(value => Number.isFinite(value) && value > 0)) {
    throw new RangeError('Length, tension, and linear density must be positive');
  }
  return Math.sqrt(tensionNewtons / densityKgPerMeter) / (2 * lengthMeters);
}

export const PRACTICE = Object.freeze([
  { id: 'null', harmonic: 2, positionCheck: (amp) => amp <= .1 },
  { id: 'restore', harmonic: 2, positionCheck: (amp) => amp >= .9 },
  { id: 'contrast', harmonic: 1, positionCheck: (amp) => amp >= .9 },
].map(Object.freeze));

export function practiceEvidence(index, harmonic, position, excited) {
  const goal = PRACTICE[index];
  if (!goal) return { pass: false, reason: 'finished' };
  if (!excited) return { pass: false, reason: 'idle' };
  if (goal.harmonic !== harmonic) return { pass: false, reason: 'mode' };
  return goal.positionCheck(modeReadout(harmonic, position).amplitude)
    ? { pass: true, reason: null }
    : { pass: false, reason: 'position' };
}

export const TRIALS = Object.freeze([
  { id: 'amber-k7', fundamental: 140, harmonic: 3, internalNode: 2 },
  { id: 'alder-w2', fundamental: 96, harmonic: 4, internalNode: 1 },
  { id: 'mica-r6', fundamental: 98, harmonic: 5, internalNode: 3 },
  { id: 'copper-u9', fundamental: 82, harmonic: 6, internalNode: 5 },
  { id: 'linen-q8', fundamental: 128, harmonic: 5, internalNode: 1 },
  { id: 'slate-y1', fundamental: 104, harmonic: 6, internalNode: 2 },
].map(Object.freeze));

export function trialOrder(random = Math.random) {
  const order = TRIALS.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function trialSpec(trial) {
  return {
    id: trial.id, fundamental: trial.fundamental, measuredHz: trial.fundamental * trial.harmonic,
    internalNode: trial.internalNode, tolerance: NODE_TOLERANCE,
  };
}

export function gradeTrial(trial, harmonic, position) {
  const expectedPosition = trial.internalNode / trial.harmonic;
  const validPosition = Number.isFinite(position) && position > 0 && position < 1;
  const positionError = validPosition ? position - expectedPosition : null;
  const harmonicPass = harmonic === trial.harmonic;
  const nodePass = validPosition && Math.abs(positionError) <= NODE_TOLERANCE + Number.EPSILON;
  return {
    pass: harmonicPass && nodePass, harmonicPass, nodePass,
    expectedHarmonic: trial.harmonic, expectedPosition, positionError,
  };
}
