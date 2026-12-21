import {renderRhythmicScalingSamples} from './rhythmic-scaling-audio.js';
import {renderFluteOctaveSamples} from './flute-octave-audio.js';
import {renderCompoundIntervalSamples} from './compound-interval-audio.js';

const rate = 48_000;
const renderers = new Map([
  ['rhythm',renderRhythmicScalingSamples],
  ['flute',renderFluteOctaveSamples],
  ['interval',renderCompoundIntervalSamples],
]);

// Only the source classroom's renderer defines samples. No variant-specific
// envelope, level adjustment, or replacement counterexample is added here.
export function renderEvidenceTransferSamples(clip) {
  const plan = clip?.plan, render = renderers.get(clip?.kind);
  if (!render || plan?.sampleRate!==rate || !Number.isSafeInteger(plan.durationSamples) ||
      plan.durationSamples<1 || plan.durationSamples>rate*20) return null;
  const samples=render(plan);
  return samples instanceof Float32Array && samples.length===plan.durationSamples?samples:null;
}
export function scheduleEvidenceTransferSamples(context, clip, {
  destination=context.destination, origin=context.currentTime+.075,
}={}) {
  const pcm=renderEvidenceTransferSamples(clip);
  if(!pcm || !Number.isFinite(origin) || origin<0)return null;
  const buffer=context.createBuffer(1,pcm.length,rate);
  buffer.getChannelData(0).set(pcm);
  const media=context.createBufferSource();media.buffer=buffer;media.connect(destination);
  let ended=false,stopped=false;
  media.addEventListener('ended',()=>{
    ended=!stopped;media.disconnect();
  },{once:true});
  try{media.start(origin);}catch(error){media.disconnect();throw error;}
  return {
    origin,durationSamples:pcm.length,
    completed:()=>ended&&!stopped,
    elapsedMs:()=>ended?1000*pcm.length/rate:1000*(context.currentTime-origin),
    stop(){if(stopped)return;stopped=true;try{media.stop();}catch{}try{media.disconnect();}catch{}},
  };
}
export function createEvidenceTransferTransport(onInterrupted=()=>{}) {
  let audio=null,current=null,revision=0;
  function stop(){
    revision++;
    const playing=current;current=null;playing?.stop();
  }
  async function start(clip){
    stop();const token=revision;
    const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw Error('Web Audio unavailable');
    if(!audio||audio.state==='closed'){
      const context=audio=new Audio({latencyHint:'interactive'});
      context.addEventListener('statechange',()=>{
        if(context===audio&&current&&context.state!=='running'){stop();onInterrupted();}
      });
    }
    const context=audio;
    if(context.state!=='running')await context.resume();
    if(token!==revision||context!==audio||context.state!=='running')return null;
    const active=current=scheduleEvidenceTransferSamples(context,clip);
    return active?{
      elapsedMs:()=>current===active&&context.state==='running'?active.elapsedMs():null,
      completed:()=>current===active&&context.state==='running'&&active.completed(),
    }:null;
  }
  return {start,stop};
}
