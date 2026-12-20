// Original synthetic tones and neutral markers; no voice or pronunciation synthesis.
const roles = new Set(['voice', 'piano', 'marker']);
const waves = new Set(['sine', 'triangle']);
const finite = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;
const bounds = (plan, origin) => {
  if (!finite(origin, 0, Number.MAX_SAFE_INTEGER) ||
      !finite(plan?.durationMs, 100, 10000) ||
      !Array.isArray(plan.events) || plan.events.length > 24) {
    throw new RangeError('Invalid weak-e plan');
  }
  const edges = [];
  for (const n of plan.events) {
    if (!n || !roles.has(n.role) || !waves.has(n.wave) ||
        !finite(n.startMs, 0, plan.durationMs) ||
        !finite(n.endMs, n.startMs + 12, plan.durationMs) ||
        !finite(n.hz, 40, 1600) || !finite(n.gain, 0, .12) ||
        !finite(n.attackMs, 1, 30) || !finite(n.releaseMs, 1, 35) ||
        n.attackMs + n.releaseMs >= n.endMs - n.startMs ||
        !Array.isArray(n.steps) || (n.role === 'voice' ? !n.steps.length || n.steps.length > 6 : n.steps.length !== 0)) {
      throw new RangeError('Invalid weak-e event');
    }
    let at = -1;
    for (const [i, step] of n.steps.entries()) {
      if (!step || !finite(step.atMs, n.startMs, n.endMs - 1) ||
          !finite(step.hz, 40, 1600) || step.atMs <= at ||
          (!i && (step.atMs !== n.startMs || step.hz !== n.hz))) {
        throw new RangeError('Invalid weak-e carrier transition');
      }
      at = step.atMs;
    }
    edges.push([n.startMs, n.gain], [n.endMs, -n.gain]);
  }
  let peak = 0;
  for (const [, gain] of edges.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    peak += gain;
    if (peak > .45) throw new RangeError('Too much simultaneous cue level');
  }
};
export function renderFrenchWeakE(ctx, plan, origin = ctx.currentTime, target = ctx.destination) {
  bounds(plan, origin);
  const master = ctx.createGain(), nodes = new Set();
  master.connect(target);
  let dead = false;
  const unplug = n => {
    if (!nodes.delete(n)) return;
    try { n.osc.disconnect(); n.gain.disconnect(); } catch { /* already detached */ }
  };
  const release = (cut = false) => {
    if (dead) return;
    dead = true;
    for (const n of nodes) {
      if (cut) try { n.osc.stop(); } catch { /* already ended */ }
      unplug(n);
    }
    try { master.disconnect(); } catch { /* already detached */ }
  };
  const time = ms => origin + ms / 1000;
  try {
    for (const e of plan.events) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      const n = { osc, gain }, a = time(e.startMs), b = time(e.endMs);
      nodes.add(n);
      osc.type = e.wave;
      osc.frequency.setValueAtTime(e.hz, a);
      // An internal melismatic pitch changes frequency only. The existing gate stays open.
      for (const step of e.steps.slice(1)) osc.frequency.setValueAtTime(step.hz, time(step.atMs));
      gain.gain.setValueAtTime(0, a);
      gain.gain.linearRampToValueAtTime(e.gain, time(e.startMs + e.attackMs));
      gain.gain.setValueAtTime(e.gain, time(e.endMs - e.releaseMs));
      gain.gain.linearRampToValueAtTime(0, b);
      osc.connect(gain).connect(master);
      osc.addEventListener?.('ended', () => unplug(n), { once: true });
      osc.start(a);
      osc.stop(b);
    }
  } catch (err) {
    release(true);
    throw err;
  }
  return { seconds: plan.durationMs / 1000, release };
}

export function createFrenchWeakEAudio(create = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)()) {
  let context = null, active = null, revision = 0;
  const stop = () => {
    revision++;
    if (!active) return;
    const n = active;
    active = null;
    clearTimeout(n.timer);
    n.graph.release(true);
  };
  const play = async (plan, ended) => {
    stop();
    const key = revision;
    if (!context || context.state === 'closed') {
      context = create();
      const own = context;
      own.addEventListener?.('statechange', () => {
        if (context === own && active && own.state !== 'running') active.finish(false);
      });
    }
    const own = context;
    if (own.state !== 'running') await own.resume();
    if (key !== revision) return false;
    if (own.state !== 'running') throw new Error('Local weak-e audio unavailable');
    const t = own.currentTime + .100, graph = renderFrenchWeakE(own, plan, t);
    const cutoff = t + graph.seconds;
    const run = { graph, timer: null, finish(completed) {
      if (active !== run || revision !== key) return;
      active = null;
      clearTimeout(run.timer);
      graph.release(!completed);
      ended?.({ completed });
    } };
    active = run;
    const tick = () => {
      if (active !== run || revision !== key) return;
      if (own.state !== 'running') { run.finish(false); return; }
      const left = cutoff - own.currentTime;
      if (left <= 0) run.finish(true);
      else run.timer = setTimeout(tick, Math.max(12, left * 1000 + 5));
    };
    run.timer = setTimeout(tick, (graph.seconds + .110) * 1000);
    return true;
  };
  return { play, stop };
}
