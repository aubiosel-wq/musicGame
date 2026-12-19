// Pre-protection educational sample peak, not R128, true peak, hardware
// latency or an exact analog/theoretical settling certificate.
export const MIX_METER_TAU_SECONDS=.025;
export const MIX_METER_GUARD_TAU_COUNT=8;
export const MIX_METER_FFT_SIZE=2048;
export const MIX_METER_RENDER_FRAMES=256;
export const MIX_METER_WINDOW_SECONDS=.5;

const nonnegative=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const chainOK=chain=>chain==='A'||chain==='B';
const identityOK=id=>Number.isSafeInteger(id)&&id>=0||typeof id==='string'&&id.length>0&&id.length<=128;
const empty=Object.freeze([]);
const newer=prev=>Number.isSafeInteger(prev?.generation)&&prev.generation>=0&&prev.generation<Number.MAX_SAFE_INTEGER
  ? prev.generation+1 : 1;

export function mixMeterGuardSeconds(sampleRate,renderFrames=MIX_METER_RENDER_FRAMES){
  if(!nonnegative(sampleRate)||sampleRate===0||!Number.isInteger(renderFrames)||renderFrames<128||renderFrames>256)return null;
  // 8τ leaves exp(-8) of an individual scheduled parameter delta. Add the
  // native analyzer history plus a conservative render-block allowance;
  // native graph verification, not this math, establishes a measured result.
  const seconds=MIX_METER_TAU_SECONDS*MIX_METER_GUARD_TAU_COUNT+
    (MIX_METER_FFT_SIZE+renderFrames)/sampleRate;
  return Number.isFinite(seconds)?seconds:null;
}

function closed(generation){
  return Object.freeze({
    status:'closed',generation,chain:null,identity:null,sampleRate:null,audioAt:null,
    readyAt:null,guardSeconds:null,lastObservedAt:null,lastAcceptedAt:null,peak:null,samples:empty,
  });
}

export function createMixMeterClock(){
  return closed(0);
}

export function closeMixMeterEpoch(previous){
  return closed(newer(previous));
}

export function beginMixMeterEpoch(previous,options){
  const generation=newer(previous);
  const {audioAt,sampleRate,chain,identity,renderFrames=MIX_METER_RENDER_FRAMES}=options??{};
  const guardSeconds=mixMeterGuardSeconds(sampleRate,renderFrames);
  if(!nonnegative(audioAt)||guardSeconds===null||!chainOK(chain)||!identityOK(identity))return closed(generation);
  const readyAt=audioAt+guardSeconds;
  if(!Number.isFinite(readyAt)||readyAt<=audioAt)return closed(generation);
  return Object.freeze({
    status:'open',generation,chain,identity,sampleRate,audioAt,readyAt,guardSeconds,
    lastObservedAt:null,lastAcceptedAt:null,peak:null,samples:empty,
  });
}

const result=(epoch,reason)=>({epoch,accepted:reason==='admitted',reason,peak:epoch.peak});

export function observeMixMeter(epoch,observation){
  if(epoch?.status!=='open')return result(epoch?.status==='closed'?epoch:createMixMeterClock(),'closed');
  const {generation,chain,identity,audioNow,contextState,peak}=observation??{};
  if(generation!==epoch.generation||chain!==epoch.chain||identity!==epoch.identity)return result(epoch,'stale');
  if(contextState!=='running')return result(epoch,'inactive');
  if(!nonnegative(audioNow))return result(epoch,'invalid-clock');
  if(epoch.lastObservedAt!==null&&audioNow<=epoch.lastObservedAt)return result(epoch,'nonmonotonic');
  const observed=Object.freeze({...epoch,lastObservedAt:audioNow});
  if(audioNow<epoch.readyAt)return result(observed,'before-guard');
  if(!nonnegative(peak))return result(observed,'invalid-peak');
  // Admit only actually observed, current-epoch, fully post-guard sample
  // windows. Neither missing frames nor output silence are manufactured.
  const cutoff=audioNow-MIX_METER_WINDOW_SECONDS;
  const samples=Object.freeze([...epoch.samples.filter(s=>s.audioAt>cutoff),Object.freeze({audioAt:audioNow,peak})]);
  const top=samples.reduce((max,s)=>Math.max(max,s.peak),0);
  return result(Object.freeze({...observed,lastAcceptedAt:audioNow,peak:top,samples}),'admitted');
}
