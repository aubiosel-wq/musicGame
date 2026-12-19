// Original synthesised preview only; one transport for the picture and the cue.
const settings = Object.freeze({
  wood: Object.freeze({ shape: 'sine', attack: .006, hold: .34, level: .26, pan: -.20 }),
  bow: Object.freeze({ shape: 'triangle', attack: .027, hold: .76, level: .17, pan: .20 }),
  felt: Object.freeze({ shape: 'triangle', attack: .010, hold: .32, level: .19, pan: -.12 }),
  glass: Object.freeze({ shape: 'sine', attack: .004, hold: .66, level: .22, pan: .12 }),
  reference: Object.freeze({ shape: 'sine', attack: .012, hold: .55, level: .22, pan: 0 }),
});
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

function addVoice(context, run, { atMs, durationMs, midi, instrument, pan, gain }) {
  const spec = settings[instrument] ?? settings.reference;
  const onset = run.start + atMs / 1000, note = durationMs / 1000, end = onset + note;
  const oscillator = context.createOscillator(), amp = context.createGain();
  const level = Number.isFinite(gain) ? Math.max(.002, Math.min(.28, gain)) : spec.level;
  const attack = onset + Math.min(note * .22, spec.attack);
  const middle = onset + note * .56;
  oscillator.type = spec.shape;
  oscillator.frequency.value = hz(midi);
  amp.gain.setValueAtTime(.0001, onset);
  amp.gain.exponentialRampToValueAtTime(level, attack);
  amp.gain.exponentialRampToValueAtTime(level * spec.hold, middle);
  amp.gain.exponentialRampToValueAtTime(.0001, end);
  const panner = context.createStereoPanner?.();
  oscillator.connect(amp);
  if (panner) {
    panner.pan.value = Number.isFinite(pan) ? Math.max(-.85, Math.min(.85, pan)) : spec.pan;
    amp.connect(panner).connect(run.master);
  } else amp.connect(run.master);
  run.voices.push(oscillator);
  oscillator.addEventListener('ended', () => {
    oscillator.disconnect();
    amp.disconnect();
    panner?.disconnect();
  }, { once: true });
  oscillator.start(onset);
  oscillator.stop(end);
}

function isPlan(plan) {
  return Number.isFinite(plan?.durationMs) && plan.durationMs > 0 && plan.durationMs <= 60_000 &&
    Array.isArray(plan.events) && plan.events.length > 0 && plan.events.length <= 16 &&
    plan.events.every(({ atMs, durationMs, midi }) =>
      Number.isFinite(atMs) && atMs >= 0 && Number.isFinite(durationMs) && durationMs >= 20 &&
      atMs + durationMs <= plan.durationMs && Number.isInteger(midi) && midi >= 0 && midi <= 127);
}

export function createScreenMotifTransport(onInterrupted = () => {}) {
  let context, active, generation = 0;
  function stop() {
    generation++;
    const old = active;
    active = null;
    if (!old) return;
    try { old.master.disconnect(); } catch { /* disconnected */ }
    for (const voice of old.voices) {
      try { voice.stop(); } catch { /* already ended */ }
    }
  }

  async function start(plan) {
    stop();
    if (!isPlan(plan)) return null;
    const token = generation;
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) throw Error('Web Audio unavailable');
    if (!context || context.state === 'closed') {
      const created = new Audio({ latencyHint: 'interactive' });
      context = created;
      created.addEventListener('statechange', () => {
        if (context !== created || !active || created.state === 'running') return;
        stop();
        onInterrupted();
      });
    }
    const requested = context;
    if (requested.state !== 'running') await requested.resume();
    if (token !== generation || requested !== context) return null;
    if (requested.state !== 'running') throw Error('No running audio clock');
    const master = requested.createGain();
    master.gain.value = .72;
    master.connect(requested.destination);
    const run = active = { master, voices: [], start: requested.currentTime + .11 };
    try {
      for (const event of plan.events) addVoice(requested, run, event);
      return Object.freeze({
        elapsedMs: () => active === run && requested.state === 'running'
          ? Math.max(0, (requested.currentTime - run.start) * 1000) : null,
      });
    } catch (error) {
      if (active === run) stop();
      throw error;
    }
  }
  return { start, stop };
}
