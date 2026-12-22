// The same authored envelope is used for explicit browser preview and offline evidence.
// Frames belong to the model's 48 kHz time grid, not to a claim about hardware rate.
export function scheduleHarmonicNodes(context, plan, startAt = context.currentTime) {
  if (!plan || plan.sampleRate !== 48000 || !Number.isFinite(startAt) || !Array.isArray(plan.partials)
      || plan.partials.length !== 3 || !Number.isSafeInteger(plan.onsetFrame)) {
    throw new TypeError('Invalid harmonic preview plan');
  }
  let resolveEnded;
  const ended = new Promise(resolve => { resolveEnded = resolve; });
  const nodes = [];
  const time = frame => startAt + frame / plan.sampleRate;
  let remaining = plan.partials.length, settled = false;
  const disconnect = ({oscillator,gain}) => {
    oscillator.onended = null;
    try { oscillator.disconnect(); } catch { /* already detached */ }
    try { gain.disconnect(); } catch { /* already detached */ }
  };
  function settle(natural) {
    if (settled) return;
    settled = true;
    nodes.forEach(disconnect);
    resolveEnded(natural);
  }
  function stop() {
    if (settled) return;
    const now = context.currentTime;
    for (const {oscillator,gain} of nodes) {
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(0, now);
        oscillator.stop(now);
      } catch { /* disconnection is still immediate */ }
    }
    settle(false);
  }
  try {
    for (const partial of plan.partials) {
      const {hz,peak,attackFrame,settleFrame,settleGain,releaseFrame,endFrame} = partial;
      if (![hz,peak,settleGain].every(Number.isFinite) || hz <= 0 || peak < 0 || settleGain < 0
          || ![attackFrame,settleFrame,releaseFrame,endFrame].every(Number.isSafeInteger)
          || !(plan.onsetFrame < attackFrame && attackFrame <= settleFrame
            && settleFrame < releaseFrame && releaseFrame < endFrame)) {
        throw new TypeError('Invalid harmonic partial');
      }
      const oscillator = context.createOscillator(), gain = context.createGain();
      nodes.push({oscillator,gain,partial});
      const now = context.currentTime;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(hz, now);
      gain.gain.setValueAtTime(0, now);
      gain.gain.setValueAtTime(0, time(plan.onsetFrame));
      gain.gain.linearRampToValueAtTime(peak, time(attackFrame));
      gain.gain.linearRampToValueAtTime(settleGain, time(settleFrame));
      gain.gain.setValueAtTime(settleGain, time(releaseFrame));
      gain.gain.linearRampToValueAtTime(0, time(endFrame));
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => { if (--remaining === 0) settle(true); };
      oscillator.start(time(plan.onsetFrame));
      oscillator.stop(time(endFrame));
    }
  } catch (error) {
    stop();
    throw error;
  }
  return {nodes,stop,ended};
}
