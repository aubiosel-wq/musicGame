import { getStudy, frameSizeFor, emptyCapture, addObservation, observePitchFrame, grade } from './sightsinging-phrase-model.js';

const moduleURL=new URL('./sightsinging-phrase-worklet.js',import.meta.url);
const requestInput=()=>navigator.mediaDevices.getUserMedia({
  audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false,
});
const makeAudio=()=>new (globalThis.AudioContext??globalThis.webkitAudioContext)({latencyHint:'interactive'});
const live=t=>t?.readyState==='live'&&t.enabled===true&&t.muted===false;
const endTracks=stream=>{
  for(const track of stream?.getTracks?.()??[]) { try { track.stop(); } catch { /* already released */ } }
};

export function createSightSingingPhraseInput({requestMedia=requestInput,makeContext=makeAudio,
  makeMonitor=(context,options)=>new AudioWorkletNode(context,'overtone-phrase-monitor',options)}={}){
  let current=null;
  function clean(job) {
    if(current===job)current=null;
    clearTimeout(job.permissionDeadline);
    clearTimeout(job.liveDeadline);
    if(job.monitor){
      try { job.monitor.port.onmessage=null; job.monitor.port.postMessage('stop'); job.monitor.port.close?.(); } catch {}
      try { job.monitor.disconnect(); } catch {}
    }
    try { job.source?.disconnect(); } catch {}
    endTracks(job.stream);
    try { if(job.context?.state!=='closed')job.context?.close().catch(()=>{}); } catch {}
    job.capture=null;
    job.stream=null;job.source=null;job.monitor=null;job.context=null;
  }
  function stop(){if(current)clean(current);}
  function available(){
    return Boolean(globalThis.isSecureContext&&globalThis.navigator?.mediaDevices?.getUserMedia&&
      (globalThis.AudioContext||globalThis.webkitAudioContext)&&typeof globalThis.AudioWorkletNode==='function');
  }
  async function start(id,{onState,onProgress,onDone}={}){
    stop();
    const study=getStudy(id);
    if(!study||!available()||document.hidden){onState?.('unavailable');return false;}
    const job={capture:emptyCapture(id),origin:null,next:null,ready:false};
    if(!job.capture){onState?.('unavailable');return false;}
    current=job;
    function abandon(state) {
      if(current!==job)return;
      clean(job);onState?.(state);
    }
    onState?.('requesting');
    try {
      const context=job.context=makeContext();
      const armed=context.state==='running'?Promise.resolve(true):context.resume().then(()=>true,()=>false);
      const rate=context.sampleRate,size=frameSizeFor(rate),clip=study.durationMs;
      const frameMs=size/rate*1000;
      if(!context.audioWorklet||size!==study.frameSize){
        abandon('unavailable');return false;
      }
      job.permissionDeadline=setTimeout(()=>abandon('stopped'),45_000);
      let stream;
      try { stream=await requestMedia(); }
      catch (err) {
        abandon(['NotAllowedError','PermissionDeniedError','SecurityError'].includes(err?.name)?'denied':'unavailable');
        return false;
      }
      if(current!==job||document.hidden){
        endTracks(stream);abandon('stopped');return false;
      }
      clearTimeout(job.permissionDeadline);
      job.stream=stream;
      const tracks=stream.getAudioTracks(),track=tracks[0];
      if(tracks.length!==1||track.readyState!=='live'||!track.enabled){abandon('unavailable');return false;}
      job.liveDeadline=setTimeout(()=>abandon('stopped'),clip+4500);
      track.addEventListener?.('ended',()=>abandon('stopped'),{once:true});
      track.addEventListener?.('mute',()=>abandon('stopped'),{once:true});
      if(!(await armed)||context.state!=='running'){
        abandon('unavailable');return false;
      }
      if(current!==job||document.hidden||!live(track)){abandon('stopped');return false;}
      await context.audioWorklet.addModule(moduleURL);
      if(current!==job||document.hidden||context.state!=='running'||!live(track)){abandon('stopped');return false;}
      const source=job.source=context.createMediaStreamSource(stream);
      const monitor=job.monitor=makeMonitor(context,{
        numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit',
        processorOptions:{frameSize:size,frameLimit:Math.ceil(clip/frameMs)+3},
      });
      context.addEventListener?.('statechange',()=>{
        if(context.state!=='running')abandon('stopped');
      });
      monitor.addEventListener?.('processorerror',()=>abandon('unavailable'));
      monitor.port.onmessage=({data})=>{
        const pcm=data?.pcm;
        try {
          if(current!==job)return;
          if(document.hidden||!live(track)||context.state!=='running'){abandon('stopped');return;}
          if(data?.type==='ready'&&Number.isSafeInteger(data.origin)&&data.origin>=0&&!job.ready){
            job.ready=true;job.origin=data.origin;job.next=data.origin;
            onState?.('capturing');onProgress?.(0);return;
          }
          if(data?.type!=='frame'||!job.ready||
             !Number.isSafeInteger(data.first)||data.first!==job.next||
             !(pcm instanceof Float32Array)||pcm.length!==size){
            abandon('unavailable');return;
          }
          job.next=data.first+size;
          const start=(data.first-job.origin)*1000/rate;
          const center=start+frameMs/2;
          const elapsed=(job.next-job.origin)*1000/rate;
          if(start<clip){
            const obs=observePitchFrame(pcm,rate);
            if(!obs){abandon('unavailable');return;}
            const next=addObservation(id,job.capture,center,obs);
            if(!next||next===job.capture){abandon('unavailable');return;}
            job.capture=next;
          }
          if(elapsed>=clip){
            const verdict=grade(id,job.capture,elapsed);
            clean(job);onDone?.(verdict);
          } else onProgress?.(elapsed);
        } catch { abandon('unavailable'); }
        finally { if(pcm instanceof Float32Array)pcm.fill(0); }
      };
      source.connect(monitor);
      // A forced-silence processor plus a separate hard-zero output means
      // that the app does not monitor or play microphone input.
      const silent=context.createGain();silent.gain.value=0;
      monitor.connect(silent).connect(context.destination);
      onState?.('preparing');return true;
    } catch {
      abandon('unavailable');return false;
    }
  }
  return {available,start,stop};
}
