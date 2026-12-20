// Original bounded synthetic cases; no person or voice recording.
// An unavailable segment stays absent. It is not proof of an observed silence.
const between = (x, a, b) => Number.isFinite(x) && x >= a && x <= b;
const voices = new Set(['sine','triangle']);
const modes = new Set(['reference','take']);
function validate(plan, origin) {
  if (!modes.has(plan?.mode) || ![2000,3240].includes(plan.durationMs) ||
      ![250,270].includes(plan.tickMs) || !between(origin, 0, Number.MAX_SAFE_INTEGER) ||
      !Array.isArray(plan.events) || !plan.events.length || plan.events.length > 8) {
    throw new RangeError('Invalid rehearsal evidence plan');
  }
  const range=plan.observed;
  if(plan.mode==='reference' ? range!==null : (!range ||
    !Number.isInteger(range.atTick) || !Number.isInteger(range.endTick) ||
    range.atTick<0 || range.endTick<=range.atTick || range.endTick*plan.tickMs>plan.durationMs)) {
    throw new RangeError('Invalid material coverage');
  }
  const edges = [];
  for (const e of plan.events) {
    if (!e || !['ensemble','band'].includes(e.role) || !voices.has(e.wave) ||
        !between(e.startMs, range?range.atTick*plan.tickMs:0, plan.durationMs) ||
        !between(e.endMs, e.startMs + 20, range?range.endTick*plan.tickMs:plan.durationMs) ||
        !Number.isInteger(e.midi) || !between(e.midi, 0, 127) ||
        !between(e.hz, 35, 1800) || !between(e.gain, .001, .25) ||
        !between(e.attackMs, 1, 75) || !between(e.releaseMs, 1, 90) ||
        e.attackMs + e.releaseMs >= e.endMs - e.startMs) {
      throw new RangeError('Invalid rehearsal evidence cue');
    }
    edges.push([e.startMs,e.gain],[e.endMs,-e.gain]);
  }
  let gain = 0;
  for (const [ , delta ] of edges.sort((a,b) => a[0]-b[0] || a[1]-b[1])) {
    gain += delta;
    if (gain > .56) throw new RangeError('Too much simultaneous cue level');
  }
}
export function renderRehearsalRubric(ctx, plan, origin = ctx.currentTime, output = ctx.destination) {
  validate(plan, origin);
  const nodes = new Set(), bus = ctx.createGain();
  bus.connect(output);
  const time = ms => origin + ms/1000;
  let closed = false;
  const disconnect = n => {
    if (!nodes.delete(n)) return;
    try { n.osc.disconnect(); n.gain.disconnect(); } catch { /* ended */ }
  };
  const stop = (cut = true) => {
    if (closed) return;
    closed = true;
    for (const n of nodes) {
      if (cut) try { n.osc.stop(); } catch { /* ended */ }
      disconnect(n);
    }
    try { bus.disconnect(); } catch { /* ended */ }
  };
  try {
    for (const e of plan.events) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      const n = { osc, gain }, a = time(e.startMs), b = time(e.endMs);
      nodes.add(n);
      osc.type = e.wave;
      osc.frequency.setValueAtTime(e.hz, a);
      gain.gain.setValueAtTime(0, a);
      gain.gain.linearRampToValueAtTime(e.gain, time(e.startMs + e.attackMs));
      gain.gain.setValueAtTime(e.gain, time(e.endMs - e.releaseMs));
      gain.gain.linearRampToValueAtTime(0, b);
      osc.connect(gain).connect(bus);
      osc.addEventListener?.('ended', () => disconnect(n), { once:true });
      osc.start(a);
      osc.stop(b);
    }
  } catch (error) {
    stop();
    throw error;
  }
  return { seconds:plan.durationMs/1000, stop };
}
export function makeRehearsalRubricTransport(factory = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)()) {
  let ctx = null, active = null, revision = 0;
  function stop() {
    revision++;
    const own = active;
    active = null;
    if (!own) return;
    clearTimeout(own.timer);
    own.graph.stop();
  }
  async function start(plan, completed) {
    stop();
    const ticket = revision;
    if (!ctx || ctx.state === 'closed') {
      ctx = factory();
      const own = ctx;
      own.addEventListener?.('statechange', () => {
        if (ctx === own && active && own.state !== 'running') active.finish(false);
      });
    }
    const own = ctx;
    if (own.state !== 'running') await own.resume();
    if (revision !== ticket) return null;
    if (own.state !== 'running') throw Error('AudioContext not running');
    const origin = own.currentTime + .100;
    const graph = renderRehearsalRubric(own, plan, origin);
    const info = { graph, origin, plan, timer:null, finish(ok) {
      if (active !== info || revision !== ticket) return;
      active = null;
      clearTimeout(info.timer);
      graph.stop(!ok);
      completed?.(ok === true);
    } };
    active = info;
    const tick = () => {
      if (active !== info || revision !== ticket) return;
      if (own.state !== 'running') { info.finish(false); return; }
      const left = origin + graph.seconds - own.currentTime;
      if (left <= 0) info.finish(true);
      else info.timer = setTimeout(tick, Math.max(14, left*1000+7));
    };
    info.timer = setTimeout(tick, (graph.seconds+.110)*1000);
    return { plan, elapsed: () => active !== info || own.state !== 'running' ? null : (own.currentTime - origin)*1000 };
  }
  return { start, stop };
}
