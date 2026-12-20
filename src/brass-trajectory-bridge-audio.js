import {createTrumpetLipSlurTransport} from './trumpet-lip-slur-audio.js';

/** A constant plateau is required in this comparison: otherwise different
 * carrier lengths would also change pre-seam loudness. Old rooms retain their
 * own sustain behavior. This remains a neutral oscillator, not brass audio. */
export function createBrassTrajectoryTransport(onInterruption){
  const audio=createTrumpetLipSlurTransport(onInterruption);
  return {
    start(plan){
      if(!Array.isArray(plan?.events))return Promise.resolve(null);
      return audio.start({...plan,events:plan.events.map(evt=>({...evt,sustainRatio:1}))});
    },
    stop:audio.stop,
  };
}
