import {createAudioEventClock} from './timing-calibration-model.js';

// No score reaches this module: only neutral metronome pulses and actual player keys.
export function createReleaseKeysAudio({onInterruption = () => {}} = {}) {
  const voices = new Map(), nodes = new Set();
  let context = null, bus = null, epoch = 0, armed = false;
  const clock = createAudioEventClock(() => context);

  function dispose(n) {
    if (!nodes.delete(n)) return;
    if (voices.get(n.token) === n) voices.delete(n.token);
    try { n.osc.disconnect(); n.gain.disconnect(); } catch { /* disconnected */ }
  }
  function stop() {
    epoch++;
    armed = false;
    for (const n of nodes) {
      try { n.osc.stop(); } catch { /* ended */ }
      dispose(n);
    }
    voices.clear();
  }
  async function unlock() {
    const id = epoch;
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (typeof Audio !== 'function' || document.hidden) return false;
    try {
      if (!context || context.state === 'closed') {
        context = new Audio({latencyHint:'interactive'});
        bus = context.createGain();
        bus.gain.value = .57;
        bus.connect(context.destination);
        const watched = context;
        watched.addEventListener('statechange',()=>{
          if (watched === context && armed && watched.state !== 'running') {
            stop();
            onInterruption();
          }
        });
      }
      if (context.state !== 'running') {
        await context.resume();
        clock.markResume(context);
      }
      return id === epoch && !document.hidden && context.state === 'running';
    } catch { return false; }
  }
  function tone(token, hz, hand, start, end = null) {
    const osc = context.createOscillator(), gain = context.createGain();
    const peak = hand === 'pulse' ? .13 : hand === 'left' ? .16 : .136;
    osc.type = hand === 'right' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(hz,start);
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(peak,start+.012);
    osc.connect(gain).connect(bus);
    const n = {osc,gain,token,peak,start};
    nodes.add(n);
    osc.addEventListener('ended',()=>dispose(n),{once:true});
    osc.start(start);
    if (end !== null) {
      gain.gain.setValueAtTime(peak,end-.025);
      gain.gain.linearRampToValueAtTime(0,end);
      osc.stop(end+.004);
    }
    return n;
  }
  function arm({pulseSeconds,countIn,beats,perBar}) {
    if (context?.state !== 'running' || document.hidden ||
      !Number.isFinite(pulseSeconds) || pulseSeconds < .25 || pulseSeconds > 2 ||
      ![countIn,beats,perBar].every(Number.isInteger) || countIn<1 || countIn>8 ||
      beats<1 || beats>64 || perBar<1 || perBar>12) return null;
    const lead = context.currentTime+.19;
    armed = true;
    for (let i=0;i<countIn+beats;i++) {
      const t=lead+i*pulseSeconds, count=i<countIn, first=(i-countIn)%perBar===0;
      tone('pulse:'+i,count?652:first?956:526,'pulse',t,t+.067);
    }
    return lead+countIn*pulseSeconds;
  }
  function press(token, hand, midi) {
    if (context?.state !== 'running' || document.hidden || voices.has(token) ||
      !['left','right'].includes(hand) || !Number.isInteger(midi) || midi<21 || midi>108) return;
    voices.set(token,tone(token,440*2**((midi-69)/12),hand,context.currentTime+.006));
  }
  function release(token) {
    const n=voices.get(token);
    if (!n || !context) return;
    voices.delete(token);
    const now=context.currentTime, p=n.gain.gain;
    try {
      if (now<=n.start) { n.osc.stop(now); return; }
      if (typeof p.cancelAndHoldAtTime==='function') p.cancelAndHoldAtTime(now);
      else {
        p.cancelScheduledValues(now);
        p.setValueAtTime(n.peak*Math.min(1,(now-n.start)/.012),now);
      }
      p.linearRampToValueAtTime(0,now+.035);
      n.osc.stop(now+.04);
    } catch { dispose(n); }
  }
  return {unlock,arm,press,release,stop,read:(event)=>clock.read(event)};
}
