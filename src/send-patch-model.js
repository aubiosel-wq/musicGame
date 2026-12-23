import {OVERDUB_RATE, overdubPlan, overdubReceipt} from './overdub-handoff-model.js';
import {renderOverdubSamples} from './overdub-handoff-audio.js';

export const SEND_PATCH_RATE = OVERDUB_RATE;
export const SEND_PATCH_DELAY_FRAMES = 7200;
export const SEND_PATCH_LEVEL = .25;
export const SEND_PATCH_ROUTES = Object.freeze(['pre','post']);
export const SEND_PATCH_GAINS = Object.freeze([1,.5]);

export const SEND_PATCH_CASES = Object.freeze([
  Object.freeze({id:'guide',title:'潮灯 · 连回声一起收弱',brief:'制作人要留下叠录与回声，但推子收半时，两者都要随之减弱。底轨保持原样；先比较满位与半位，再提交派送走线。'}),
  Object.freeze({id:'transfer',title:'雨线 · 放轻叠录，保留回声',brief:'旁白要进入，叠录干声收半，但保留满位时的回声。不移动原音，也不改回声的时间或派送旋钮。'}),
]);

const acceptedRoute = new Map([['guide','post'],['transfer','pre']]);
const observations = Object.freeze(['native-audio','event-reading']);
const modes = Object.freeze(['master','return']);
const prepared = new WeakSet();

function equalEvents(actual, expected) {
  return Array.isArray(actual) && actual.length===expected.length && expected.every((e,i)=>{
    const a=actual[i];
    return a && a.track===e.track && a.at===e.at && a.length===e.length && a.midi===e.midi;
  });
}

// Validate the current host receipt's content against the original exercise.
// The host owns proof *liveness*; a structurally correct pasted object cannot
// establish a current view lease. Never synthesize from the supplied arrays.
function currentSession(proof) {
  if (!proof || typeof proof!=='object') return null;
  const {caseId,rate,frames,revision,bundle,placement,permission,bed,take}=proof;
  if (!acceptedRoute.has(caseId) || rate!==SEND_PATCH_RATE) return null;
  const accepted=overdubReceipt(caseId,{revision,bundle,placement,permission});
  if (!accepted || frames!==accepted.frames || !equalEvents(bed,accepted.bed) ||
      !equalEvents(take,accepted.take)) return null;
  return accepted;
}

function readPath(session,route,gain) {
  if (!session || !SEND_PATCH_ROUTES.includes(route) || !SEND_PATCH_GAINS.includes(gain)) return null;
  const {caseId,revision,bundle,placement,permission,rate,frames}=session;
  const takeEndFrame=session.take.reduce((end,e)=>Math.max(end,e.at+e.length),0);
  const returnEndFrame=takeEndFrame+SEND_PATCH_DELAY_FRAMES;
  if (returnEndFrame>frames) return null; // Reject instead of silently truncating the echo.
  return Object.freeze({
    caseId,revision,bundle,placement,permission,rate,frames,route,gain,
    delayFrames:SEND_PATCH_DELAY_FRAMES,sendLevel:SEND_PATCH_LEVEL,
    dryCoefficient:gain,wetCoefficient:SEND_PATCH_LEVEL*(route==='pre'?1:gain),
    takeEndFrame,returnEndFrame,
  });
}

export function inspectSendPatch(proof,route,gain) {
  return readPath(currentSession(proof),route,gain);
}

export function sendPatchPlan(proof,route,gain,mode='master') {
  if (!modes.includes(mode)) return null;
  const session=currentSession(proof), path=readPath(session,route,gain);
  if (!path) return null;
  const bedPlan=overdubPlan(session.caseId,session,'bed');
  const takePlan=overdubPlan(session.caseId,session,'take');
  if (!bedPlan || !takePlan) return null;
  const plan=Object.freeze({...path,mode,bedPlan,takePlan});
  prepared.add(plan);
  return plan;
}

export function renderSendPatchSamples(plan) {
  if (!prepared.has(plan)) throw new TypeError('Expected an authored send patch plan.');
  const out=new Float32Array(plan.frames), take=renderOverdubSamples(plan.takePlan);
  const {mode,delayFrames,dryCoefficient,wetCoefficient}=plan;
  if (mode==='return') {
    for(let i=delayFrames;i<out.length;i++) out[i]=wetCoefficient*take[i-delayFrames];
  } else {
    const bed=renderOverdubSamples(plan.bedPlan);
    for(let i=0;i<out.length;i++) {
      const wet=i<delayFrames?0:wetCoefficient*take[i-delayFrames];
      out[i]=bed[i]+dryCoefficient*take[i]+wet;
    }
  }
  return out;
}

export function gradeSendPatch(proof,route) {
  const session=currentSession(proof);
  if (!session) return {complete:false,passed:false,feedback:'需要当前案例有效的叠录交班。'};
  if (!SEND_PATCH_ROUTES.includes(route)) return {complete:false,passed:false,feedback:'先接好回声派送走线。'};
  const passed=route===acceptedRoute.get(session.caseId);
  const feedback=passed ? (route==='pre' ? '干声收半，回声按满位派送不变。' : '干声与回声都随推子减半。') :
    (route==='pre' ? '这条走线的回声没有跟随推子；本案要让干声和回声一同收弱。' : '这条走线把回声一起收弱了；本案要在放轻干声时保留回声。');
  return {complete:true,passed,feedback};
}

// The view certifies that both comparisons were observed with the active
// lease; this formats an already qualified local result, not standalone proof.
export function sendPatchReceipt(proof,route,modality) {
  if (!observations.includes(modality)) return null;
  const session=currentSession(proof);
  if (!session || acceptedRoute.get(session.caseId)!==route) return null;
  const {caseId,revision,bundle,placement,permission,rate,frames}=session;
  const unity=readPath(session,route,1), half=readPath(session,route,.5);
  if (!unity || !half) return null;
  return Object.freeze({caseId,revision,bundle,placement,permission,rate,frames,route,modality,
    delayFrames:SEND_PATCH_DELAY_FRAMES,sendLevel:SEND_PATCH_LEVEL,unity,half});
}

// One precomputed, exact-frame PCM source: no per-tap node timing, incorrect
// truncation at dry end, or callback on offline renders without a consumer.
export function playSendPatch(ctx,plan,{at=ctx.currentTime,destination=ctx.destination,onEnded}={}) {
  if (!Number.isFinite(at) || at<0) throw new TypeError('Expected a finite nonnegative audio clock time.');
  const samples=renderSendPatchSamples(plan);
  const buffer=ctx.createBuffer(1,samples.length,SEND_PATCH_RATE);
  buffer.getChannelData(0).set(samples);
  const source=ctx.createBufferSource();
  source.buffer=buffer;
  let done=false, listening=false;
  function disconnect() {
    if (listening) source.removeEventListener('ended',finish);
    listening=false;
    source.disconnect();
  }
  function finish(event) {
    if (done || event.isTrusted!==true) return;
    done=true;
    disconnect();
    onEnded();
  }
  function stop() {
    if (done) return;
    done=true;
    try { source.stop(); } finally { disconnect(); }
  }
  try {
    source.connect(destination);
    if (typeof onEnded==='function') {
      source.addEventListener('ended',finish);
      listening=true;
    }
    source.start(at);
  } catch(error) {
    done=true;
    disconnect();
    throw error;
  }
  return Object.freeze({stop});
}
