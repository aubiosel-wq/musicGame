// Idealized monophonic study oscillator, not a measurement of a trumpet.
const ATTACK_MS = 15, RELEASE_MS = 25, LEVEL = .24, FLOOR = .0001, ORIGIN = .100;
export function validTrumpetLipSlurPlan(plan) {
  if (!Number.isFinite(plan?.durationMs) || plan.durationMs < 65 || plan.durationMs > 15000 ||
      !Array.isArray(plan.events) || !plan.events.length || plan.events.length > 12) return false;
  let previousEnd = 0;
  for (const event of plan.events) {
    if (!Number.isFinite(event?.atMs) || !Number.isFinite(event?.endMs) ||
        event.atMs < previousEnd || event.endMs - event.atMs < 65 || event.endMs > plan.durationMs ||
        (event.wave != null && event.wave !== 'triangle') ||
        (event.gain != null && (!Number.isFinite(event.gain) || event.gain <= .01 || event.gain > .30)) ||
        (event.sustainRatio != null && (!Number.isFinite(event.sustainRatio) || event.sustainRatio < .7 || event.sustainRatio > 1)) ||
        (event.attackMs != null && (!Number.isFinite(event.attackMs) || event.attackMs < 5 || event.attackMs > 30)) ||
        (event.releaseMs != null && (!Number.isFinite(event.releaseMs) || event.releaseMs < 10 || event.releaseMs > 50)) ||
        ((event.attackMs ?? ATTACK_MS) + (event.releaseMs ?? RELEASE_MS) >= event.endMs - event.atMs) ||
        !Array.isArray(event.points) || !event.points.length || event.points.length > 30) return false;
    let previousPoint = -1;
    for (let i = 0; i < event.points.length; i++) {
      const point = event.points[i];
      if (!Number.isFinite(point?.atMs) || !Number.isFinite(point?.hz) || point.hz < 40 || point.hz > 2200 ||
          point.atMs <= previousPoint || point.atMs < event.atMs || point.atMs > event.endMs ||
          (point.atMs === event.endMs && (i !== event.points.length - 1 || point.curve !== 'set' || point.hz !== event.points[i-1]?.hz)) ||
          !['set', 'exponential'].includes(point.curve) ||
          (i === 0 && (point.atMs !== event.atMs || point.curve !== 'set'))) return false;
      previousPoint = point.atMs;
    }
    previousEnd = event.endMs;
  }
  return true;
}

export function createTrumpetLipSlurTransport(onInterruption = () => {}) {
  let context, active, epoch = 0;
  function stop() {
    ++epoch;
    const run = active;
    active = null;
    if (!run) return;
    try { run.master.disconnect(); } catch {}
    for (const voice of run.voices) {
      try { voice.osc.stop(); } catch {}
      try { voice.osc.disconnect(); } catch {}
      try { voice.env.disconnect(); } catch {}
    }
  }
  async function start(plan) {
    stop();
    const token = epoch;
    if (!validTrumpetLipSlurPlan(plan)) return null;
    // The caller can continue editing its draft while AudioContext.resume is pending.
    const durationMs = plan.durationMs;
    const events = plan.events.map(e => ({ atMs:e.atMs, endMs:e.endMs, gain:e.gain ?? LEVEL,
      attackMs:e.attackMs ?? ATTACK_MS, releaseMs:e.releaseMs ?? RELEASE_MS,
      sustainRatio:e.sustainRatio ?? 19/24,
      points:e.points.map(p => ({atMs:p.atMs,hz:p.hz,curve:p.curve})) }));
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) throw Error('Audio unavailable');
    if (!context || context.state === 'closed') {
      const fresh = new Audio({ latencyHint: 'interactive' });
      context = fresh;
      fresh.addEventListener('statechange', () => {
        if (context === fresh && active && fresh.state !== 'running') {
          stop();
          onInterruption();
        }
      });
    }
    const c = context;
    if (c.state !== 'running') await c.resume();
    if (context !== c || token !== epoch) return null;
    if (c.state !== 'running') throw Error('Audio not running');
    const startTime = c.currentTime + ORIGIN;
    const master = c.createGain();
    master.gain.value = .57;
    const run = active = { master, voices:[] };
    try {
      master.connect(c.destination);
      for (const event of events) {
        const osc = c.createOscillator();
        const env = c.createGain();
        run.voices.push({osc,env});
        osc.type = 'triangle';
        const startAt = startTime + event.atMs / 1000;
        const endAt = startTime + event.endMs / 1000;
        for (const point of event.points) {
          const time = startTime + point.atMs / 1000;
          if (point.curve === 'set') osc.frequency.setValueAtTime(point.hz,time);
          else osc.frequency.exponentialRampToValueAtTime(point.hz,time);
        }
        const gain = env.gain;
        gain.setValueAtTime(FLOOR,startAt);
        gain.exponentialRampToValueAtTime(event.gain,startAt + event.attackMs / 1000);
        gain.exponentialRampToValueAtTime(event.gain * event.sustainRatio,endAt - event.releaseMs / 1000);
        gain.exponentialRampToValueAtTime(FLOOR,endAt);
        osc.connect(env).connect(master);
        osc.start(startAt);
        osc.stop(endAt);
      }
    } catch (error) {
      if (active === run) stop();
      throw error;
    }
    return {
      durationMs,
      elapsedMs: () => active === run && c.state === 'running' ? (c.currentTime-startTime)*1000 : null,
    };
  }
  return {start, stop};
}
