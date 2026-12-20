// Render the serialized 12-TET note events. Written names are deliberately not inputs to audio.
const RATE = 48000;
const eventIds = ['lower', 'upper'];
const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const finite = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const msToSamples = n => Math.round(n * 48);

export function renderCompoundIntervalSamples(plan) {
  if (plan?.sampleRate !== RATE || !integer(plan.durationSamples, 1, RATE * 5) ||
      !finite(plan.durationMs, 1, 5000) || msToSamples(plan.durationMs) !== plan.durationSamples ||
      !Array.isArray(plan.events) || plan.events.length !== eventIds.length) return null;
  let previousEnd = 0;
  const mix = new Float64Array(plan.durationSamples);
  for (const [index,event] of plan.events.entries()) {
    if (!event || event.role !== 'note' || event.wave !== 'sine' || event.id !== eventIds[index] ||
        !integer(event.startSample, previousEnd, mix.length - 1) ||
        !integer(event.endSample, event.startSample + 1, mix.length) ||
        !finite(event.atMs, 0, plan.durationMs) || !finite(event.endMs, event.atMs, plan.durationMs) ||
        msToSamples(event.atMs) !== event.startSample || msToSamples(event.endMs) !== event.endSample ||
        !finite(event.attackMs, 0, 120) || !finite(event.releaseMs, 0, 180) ||
        !finite(event.hz, 25, 4000) || !finite(event.gain, .0001, .25)) return null;
    previousEnd = event.endSample;
    const length = event.endSample - event.startSample;
    const attack = msToSamples(event.attackMs), release = msToSamples(event.releaseMs);
    if (attack + release >= length) return null;
    const phase = 2 * Math.PI * event.hz / RATE;
    for (let i = 0; i < length; i++) {
      const envelope = Math.min(1, attack ? i / attack : 1, release ? (length - 1 - i) / release : 1);
      mix[event.startSample + i] += event.gain * envelope * Math.sin(phase * i);
    }
  }
  return Float32Array.from(mix);
}

export function scheduleCompoundIntervalSamples(context, plan, {
  destination = context.destination, origin = context.currentTime + .075,
} = {}) {
  const pcm = renderCompoundIntervalSamples(plan);
  if (!pcm || !Number.isFinite(origin) || origin < 0) return null;
  const buffer = context.createBuffer(1, pcm.length, RATE);
  buffer.getChannelData(0).set(pcm);
  const source = context.createBufferSource();
  let ended = false, cancelled = false;
  source.buffer = buffer;
  source.connect(destination);
  source.addEventListener('ended', () => {
    ended = !cancelled;
    source.disconnect();
  }, { once: true });
  try { source.start(origin); }
  catch (error) { source.disconnect(); throw error; }
  return {
    origin, durationSamples: pcm.length,
    elapsedMs: () => ended ? pcm.length / 48 : 1000 * (context.currentTime - origin),
    completed: () => ended && !cancelled,
    stop() {
      cancelled = true;
      try { source.stop(); } catch { /* already stopped */ }
      source.disconnect();
    },
  };
}

export function createCompoundIntervalTransport(onInterrupted = () => {}) {
  let context = null, active = null, revision = 0;
  function stop() {
    revision++;
    const old = active;
    active = null;
    old?.stop();
  }
  async function start(plan) {
    stop();
    const token = revision;
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (typeof Audio !== 'function') throw Error('No Web Audio support');
    if (!context || context.state === 'closed') {
      const current = context = new Audio({ latencyHint: 'interactive' });
      current.addEventListener('statechange', () => {
        if (context === current && active && current.state !== 'running') {
          stop();
          onInterrupted();
        }
      });
    }
    const c = context;
    if (c.state !== 'running') await c.resume();
    if (revision !== token || context !== c || c.state !== 'running') return null;
    const run = active = scheduleCompoundIntervalSamples(c, plan);
    if (!run) return null;
    return {
      elapsedMs: () => active === run && c.state === 'running' ? run.elapsedMs() : null,
      completed: () => active === run && c.state === 'running' && run.completed(),
    };
  }
  return { start, stop };
}
