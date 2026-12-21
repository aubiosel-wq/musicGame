import {
  isSequenceStaircasePreview, NOTE_AMPLITUDE, NOTE_EDGE_FRAMES, SAMPLE_RATE, TOTAL_FRAMES,
} from './sequence-staircase-model.js';

const START_LEAD = .065;
const frequency = midi => 440 * 2 ** ((midi - 69) / 12);

export function createSequenceStaircaseBuffer(context,plan) {
  if (!isSequenceStaircasePreview(plan)) throw new RangeError('Invalid sequence staircase preview');
  const buffer = context.createBuffer(1,TOTAL_FRAMES,SAMPLE_RATE);
  const channel = buffer.getChannelData(0);
  for (const [index,note] of plan.notes.entries()) {
    const start = plan.frames[index];
    const end = plan.frames[index+1];
    const n = end - start;
    const step = 2 * Math.PI * frequency(note.midi) / SAMPLE_RATE;
    for (let k = 1; k < n - 1; k++) {
      const edge = Math.min(1,k / NOTE_EDGE_FRAMES,(n - 1 - k) / NOTE_EDGE_FRAMES);
      channel[start+k] = NOTE_AMPLITUDE * edge * Math.sin(step * k);
    }
  }
  return buffer;
}

function schedule(context,destination,buffer,when,beforeStart,ended) {
  if (!Number.isFinite(when) || when < 0) throw new RangeError('Invalid sequence staircase preview clock');
  const source = context.createBufferSource();
  source.buffer = buffer;
  try {
    source.connect(destination);
    source.addEventListener('ended',() => {
      source.disconnect();
      ended?.(source);
    },{once:true});
    beforeStart?.(source);
    // Source duration is the exact buffer length, not a second rounded clock.
    source.start(when);
  } catch (error) {
    source.disconnect();
    throw error;
  }
  return {source,endTime:when + buffer.duration};
}

export function scheduleSequenceStaircasePreview(context,destination,plan,when = 0) {
  return schedule(context,destination,createSequenceStaircaseBuffer(context,plan),when);
}

export function createSequenceStaircaseTransport(onInterrupted = () => {}) {
  let context = null;
  let active = null;
  let generation = 0;
  function stop() {
    generation++;
    const source = active;
    active = null;
    if (!source) return;
    source.disconnect();
    try { source.stop(); } catch { /* A native source may already have ended. */ }
  }
  async function play(plan,onEnded = () => {}) {
    stop();
    const token = generation;
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio unavailable');
    if (!context || context.state === 'closed') {
      const live = new Audio({latencyHint:'interactive'});
      context = live;
      live.addEventListener('statechange',() => {
        if (context === live && active && live.state !== 'running') {
          stop();
          onInterrupted();
        }
      });
    }
    const live = context;
    if (live.state !== 'running') {
      try { await live.resume(); }
      catch (error) {
        if (token !== generation) return null;
        throw error;
      }
    }
    if (token !== generation) return null;
    if (live.state !== 'running') throw new Error('Audio clock unavailable');
    const buffer = createSequenceStaircaseBuffer(live,plan);
    const start = live.currentTime + START_LEAD;
    try {
      const {endTime} = schedule(live,live.destination,buffer,start,
        source => {active = source;},
        source => {
          if (source !== active) return;
          active = null;
          // Identity and native completion matter; a main-thread currentTime
          // read can lag by one quantum on a naturally completed buffer.
          if (live.state === 'running') onEnded();
          else onInterrupted();
        });
      return {start,end:endTime};
    } catch (error) {
      active = null;
      throw error;
    }
  }
  return {play,stop,time:() => context?.currentTime ?? 0};
}
