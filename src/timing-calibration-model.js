// A single coordinate map: performance timeline <-> AudioContext sample time.
// No use of outputLatency/baseLatency: valid getOutputTimestamp already maps audible
// output to performance ticks; adding either latency would double-adjust it.
export function eventPerformanceMs(event, now, toleranceMs = 1000) {
  const stamp = event?.timeStamp;
  return Number.isFinite(stamp) && stamp > 0 && Math.abs(stamp - now) < toleranceMs ? stamp : now;
}

export function createAudioEventClock(getContext, { now = () => performance.now(), timestampToleranceMs = 1000 } = {}) {
  let resumedAt = -Infinity;
  let observedState;
  let observedContext;
  function observe(context, at) {
    if (context !== observedContext) {
      observedContext = context;
      observedState = context?.state;
      resumedAt = -Infinity;
    } else if (context?.state !== observedState) {
      if (context?.state === 'running') resumedAt = at;
      observedState = context?.state;
    }
  }
  function markResume(context = getContext()) {
    const at = now();
    observe(context, at);
    resumedAt = at;
  }
  function read(event) {
    const at = now(), context = getContext();
    observe(context, at);
    const performanceMs = eventPerformanceMs(event, at, timestampToleranceMs);
    if (!context || !Number.isFinite(context.currentTime)) return { performanceMs, seconds: performanceMs / 1000, source: 'performance' };
    const current = context.currentTime;
    let paired;
    try { if (context.state === 'running') paired = context.getOutputTimestamp?.(); } catch { /* deterministic fallback */ }
    if (paired && Number.isFinite(paired.contextTime) && Number.isFinite(paired.performanceTime) &&
      paired.contextTime > 0 && paired.performanceTime > 0 &&
      Math.abs(at - paired.performanceTime) < 1000 &&
      paired.performanceTime >= resumedAt - 2 &&
      paired.contextTime <= current + .125) {
      return { performanceMs, seconds: paired.contextTime + (performanceMs - paired.performanceTime) / 1000, source: 'output' };
    }
    return { performanceMs, seconds: current + (performanceMs - at) / 1000, source: 'fallback' };
  }
  return { read, markResume };
}

export function metronomePlan(start, step = .54) {
  const pulses = Array.from({ length: 12 }, (_, i) => start + i * step);
  return { pulses, targets: pulses.slice(2), step, duration: step * 12 };
}

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b), i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
}

export function estimateTapOffset(targets, events, { windowMs = 215, minSamples = 7 } = {}) {
  const slots = targets.map(() => []);
  let extras = 0;
  for (const { seconds, source } of events) {
    if (!Number.isFinite(seconds) || !['output','fallback'].includes(source)) continue;
    let best = -1;
    let closest = windowMs + 1e-6;
    for (let i = 0; i < targets.length; i++) {
      const distance = Math.abs(seconds - targets[i]) * 1000;
      if (distance < closest) { best = i; closest = distance; }
    }
    if (best < 0) { extras++; continue; }
    slots[best].push({ ms: (seconds - targets[best]) * 1000, source });
  }
  // Exclude ambiguous beats, rather than picking a duplicate that favors zero offset.
  const duplicateTargets = slots.filter((slot) => slot.length > 1).length;
  const candidates = slots.flatMap((slot) => slot.length === 1 ? slot : []);
  const center = median(candidates.map(({ ms }) => ms));
  const dispersion = center === null ? null : median(candidates.map(({ ms }) => Math.abs(ms - center)));
  const cutoff = Math.min(90, Math.max(25, (dispersion ?? 0) * 4.45));
  const inliers = center === null ? [] : candidates.filter(({ ms }) => Math.abs(ms - center) <= cutoff);
  const estimate = median(inliers.map(({ ms }) => ms));
  const spread = estimate === null ? null : median(inliers.map(({ ms }) => Math.abs(ms - estimate)));
  const clocks = [...new Set(inliers.map(({ source }) => source))];
  const source = clocks.length === 1 ? clocks[0] : clocks.length ? 'mixed' : null;
  const quality = inliers.length < minSamples ? 'insufficient' :
    (spread > 34 || Math.abs(estimate) > 160 || duplicateTargets > 2 || extras > 2) ? 'unstable' :
      source === 'mixed' ? 'clock-changed' : 'stable';
  return {
    valid: quality === 'stable', quality, source,
    offsetMs: estimate === null ? null : Math.round(estimate),
    madMs: spread === null ? null : Math.round(spread),
    used: inliers.length, targetCount: targets.length, duplicateTargets, extras,
    rejected: candidates.length - inliers.length, hardwareVerified: false,
  };
}

// Profile validity and source are checked by callers for the entire round.
export const correctedTaps = (times, profile, sameClock = true) =>
  profile?.valid && sameClock ? times.map((time) => time - profile.offsetMs / 1000) : times;
