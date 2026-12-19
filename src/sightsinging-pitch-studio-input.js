import {
  getStudy,createPitchAttempt,observePitchAttempt,finishPitchAttempt,estimatePitchFrame
} from './sightsinging-pitch-studio-model.js';
import {cadenceAudio,renderCadence} from './cadence-workshop-audio.js';

const samplesHz=midi=>440*2**((midi-69)/12);
const contextFactory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)({latencyHint:'interactive'});
const requestInput=()=>navigator.mediaDevices.getUserMedia({
  video:false,
  audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},
});
function endTracks(stream){
  if(!stream)return;
  for(const track of stream.getTracks())try{track.stop();}catch{}
}
// The input graph has no speaker connection and no recorder for this exercise.
// Only the current scratch frame exists; it is overwritten before review and
// never returned. The pure attempt object records pitch evidence, not samples.
export function createSightsingingInput({requestMedia=requestInput,makeContext=contextFactory}={}){
  let run=null;
  function cleanup(job){
    if(run===job)run=null;
    clearTimeout(job.timer);clearTimeout(job.limit);
    endTracks(job.stream);
    if(job.scratch)job.scratch.fill(0);
    try{job.source?.disconnect();}catch{}
    try{job.analyser?.disconnect();}catch{}
    if(job.context&&job.context.state!=='closed'){
      try{job.context.close().catch(()=>{});}catch{}
    }
    job.stream=null;job.source=null;job.analyser=null;job.scratch=null;job.context=null;
  }
  function stop(){
    if(run)cleanup(run);
  }
  function available(){
    return Boolean(globalThis.isSecureContext&&navigator.mediaDevices?.getUserMedia&&
      (globalThis.AudioContext||globalThis.webkitAudioContext));
  }
  async function start(id,noteIndex,{onState,onProgress,onDone}={}){
    stop();
    const study=getStudy(id),attempt=createPitchAttempt(id,noteIndex);
    if(!study||!attempt||!available()){onState?.('unavailable');return false;}
    const job={attempt,timer:0,limit:0,stream:null,origin:null,lastSample:null};
    run=job;onState?.('requesting');
    try{
      // Arm the separate silent context during the actual gesture, not
      // after the permission promise has spent transient user activation.
      const context=job.context=makeContext();
      const armed=context.state==='running'?Promise.resolve(true):context.resume().then(()=>true,()=>false);
      let stream;
      try{stream=await requestMedia();}
      catch(error){
        if(run===job){
          cleanup(job);
          onState?.(error?.name==='NotAllowedError'||error?.name==='PermissionDeniedError'||error?.name==='SecurityError'?'denied':'unavailable');
        }
        return false;
      }
      if(run!==job||document.hidden){endTracks(stream);if(run===job){cleanup(job);onState?.('stopped');}return false;}
      job.stream=stream;
      const tracks=stream.getAudioTracks().filter(track=>track.readyState!=='ended');
      if(!tracks.length)throw Error('No audio track');
      // Start the hardware lease timeout immediately after acquiring tracks,
      // including while waiting for an AudioContext to resume.
      job.limit=setTimeout(()=>{
        if(run===job){cleanup(job);onState?.('stopped');}
      },study.attemptDurationMs+1600);
      for(const track of tracks)track.addEventListener?.('ended',()=>{
        if(run===job){cleanup(job);onState?.('stopped');}
      },{once:true});
      const running=await armed;
      if(run!==job)return false;
      if(document.hidden){cleanup(job);onState?.('stopped');return false;}
      if(!running||context.state!=='running'){cleanup(job);onState?.('unavailable');return false;}
      const source=job.source=context.createMediaStreamSource(stream);
      const analyser=job.analyser=context.createAnalyser();
      analyser.fftSize=study.frameSize;analyser.smoothingTimeConstant=0;source.connect(analyser);
      const scratch=job.scratch=new Float32Array(study.frameSize),frameMs=study.frameSize/context.sampleRate*1000;
      job.origin=context.currentTime;
      context.addEventListener?.('statechange',()=>{
        if(run===job&&context.state!=='running'){cleanup(job);onState?.('stopped');}
      });
      onState?.('capturing');
      function poll(){
        if(run!==job)return;
        if(document.hidden||context.state!=='running'){
          cleanup(job);onState?.('stopped');return;
        }
        const elapsedMs=Math.max(0,(context.currentTime-job.origin)*1000);
        if(elapsedMs>=study.attemptDurationMs){
          const verdict=finishPitchAttempt(job.attempt,elapsedMs);
          cleanup(job);onDone?.(verdict);return;
        }
        if(elapsedMs>=study.windowStartMs+frameMs&&elapsedMs<=study.windowEndMs&&
           (job.lastSample===null||elapsedMs-job.lastSample>=Math.max(study.minimumFrameSpacingMs,frameMs)+1)){
          try{
            analyser.getFloatTimeDomainData(scratch);
            const estimate=estimatePitchFrame(scratch,context.sampleRate);
            job.attempt=observePitchAttempt(job.attempt,{elapsedMs,estimate});
            job.lastSample=elapsedMs;
          }catch{
            cleanup(job);onState?.('unavailable');return;
          }finally{scratch.fill(0);}
        }
        onProgress?.(elapsedMs);
        if(run===job)job.timer=setTimeout(poll,31);
      }
      poll();return true;
    }catch{
      if(run!==job)return false;
      cleanup(job);
      onState?.('unavailable');
      return false;
    }
  }
  return {available,start,stop};
}

export function sightsingingAudioPlan(source){
  return {seconds:source.durationMs/1000,events:source.events.map(e=>({
    id:e.id,role:'inner',gain:.109,hz:samplesHz(e.midi),start:e.atMs/1000,end:(e.atMs+e.durationMs)/1000
  }))};
}
export function renderSightsingingReference(ctx,source,origin=ctx.currentTime,target=ctx.destination){
  return renderCadence(ctx,sightsingingAudioPlan(source),origin,target);
}
export function createSightsingingReference(){
  const player=cadenceAudio();return {play:(source,callback)=>player.play(sightsingingAudioPlan(source),callback),stop:player.stop};
}
