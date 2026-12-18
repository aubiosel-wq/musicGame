import {RATE,FPS,ROLES,inspectSignals,renderPlan} from './stem-null-studio-model.js';

const headerSize=44;
function four(view,at,label){for(let i=0;i<4;i++)view.setUint8(at+i,label.charCodeAt(i));}
function tag(view,at,label){return Array.from(label).every((c,i)=>view.getUint8(at+i)===c.charCodeAt(0));}
export function waveBytes(pcm){
 const bytes=new Uint8Array(headerSize+pcm.length*2),v=new DataView(bytes.buffer);
 four(v,0,'RIFF');v.setUint32(4,bytes.length-8,true);four(v,8,'WAVE');four(v,12,'fmt ');
 v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
 v.setUint32(24,RATE,true);v.setUint32(28,RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
 four(v,36,'data');v.setUint32(40,pcm.length*2,true);
 for(let i=0;i<pcm.length;i++){
  const q=pcm[i];if(!Number.isInteger(q)||q<-32768||q>32767)throw new RangeError('PCM16 range');
  v.setInt16(headerSize+i*2,q,true);
 }
 return bytes;
}
export function reparseWave(bytes,expectedSamples){
 // Only the exact canonically written layout for this exercise, not a general WAV importer.
 if(!(bytes instanceof Uint8Array)||bytes.length!==headerSize+expectedSamples*2)throw new Error('unexpected window length');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),is=(i,val)=>v.getUint16(i,true)===val;
 if(!tag(v,0,'RIFF')||!tag(v,8,'WAVE')||!tag(v,12,'fmt ')||!tag(v,36,'data')||
   v.getUint32(4,true)!==bytes.length-8||v.getUint32(16,true)!==16||!is(20,1)||!is(22,1)||
   v.getUint32(24,true)!==RATE||v.getUint32(28,true)!==RATE*2||!is(32,2)||!is(34,16)||
   v.getUint32(40,true)!==expectedSamples*2)throw new Error('unexpected wave type');
 const pcm=new Int16Array(expectedSamples);
 for(let i=0;i<pcm.length;i++)pcm[i]=v.getInt16(headerSize+i*2,true);
 return pcm;
}
export function inspectWritten(c,files){
 const required=[...c.roles,'master'];
 if(Object.keys(files).length!==required.length||!required.every(r=>Object.hasOwn(files,r)))throw new Error('incomplete local file set');
 const stems=Object.fromEntries(c.roles.map(r=>[r,reparseWave(files[r],c.length)]));
 return inspectSignals(c,stems,reparseWave(files.master,c.length));
}
const summary=({min,max,peak,rms,nonzero,first})=>({min,max,peak,rms,nonzero,first});
function digest(bytes){
 if(!globalThis.crypto?.subtle)throw new Error('Local SHA-256 unavailable');
 return crypto.subtle.digest('SHA-256',bytes).then(comp=>Array.from(new Uint8Array(comp),i=>i.toString(16).padStart(2,'0')).join(''));
}
export async function verifyExport(c,p){
 const mix=renderPlan(c,p);
 if(!mix.complete||mix.clips)return {files:{},report:null,analysis:inspectSignals(c,mix.stems,mix.master),complete:mix.complete};
 const source={...mix.stems,master:mix.master};
 const bytes=Object.fromEntries(Object.entries(source).map(([r,pcm])=>[r,waveBytes(pcm)]));
 const analysis=inspectWritten(c,bytes);
 if(!analysis.pass)return {files:{},report:null,analysis,complete:true};
 const files=Object.fromEntries(await Promise.all(Object.entries(bytes).map(async ([role,payload])=>{
  const name='overtone-'+c.id+'-'+role+'.wav';
  return [role,{payload,name,byteLength:payload.length,sha256:await digest(payload)}];
 })));
 const report={schema:'overtone-stem-null-1',fixture:c.id,timebase:{fps:FPS,sampleRate:RATE,channels:1,encoding:'pcm16-LE',frames:c.frames,samples:c.length},
  originalGeneratedTrainingAudio:true,certifiesProductionStandard:false,range:'entire picture timeline, [0, samples)',
  mastersMinusReference:summary(analysis.mixNull),writtenMasterMinusSignedStemSum:summary(analysis.stemSum),
  perRoleResidual:Object.fromEntries(c.roles.map(role=>[role,summary(analysis.roles[role])])),
  quietGuards:analysis.guards,mixPeak:analysis.peak,clippedSamples:analysis.clips,
  files:Object.fromEntries(Object.entries(files).map(([role,{name,byteLength,sha256}])=>[role,{name,byteLength,sha256}]))
 };
 return {files,report,analysis,complete:true};
}
export function compareTrack(pcm){
 let first=null,firstValue=null,peak=0;
 for(let i=0;i<pcm.length;i++){
  const v=pcm[i];
  if(v!==0&&first===null){first=i;firstValue=v;}
  peak=Math.max(peak,Math.abs(v));
 }
 return {first,firstValue,peak};
}
export function connectAudio(context,pcm,from=0){
 const data=context.createBuffer(1,pcm.length,RATE),samples=data.getChannelData(0);
 // Playback-only headroom; WAVs use the exact signed values, never playback rescaling.
 for(let i=0;i<pcm.length;i++)samples[i]=Math.max(-32768,Math.min(32767,pcm[i]))*(.77/32768);
 const source=context.createBufferSource();source.buffer=data;source.connect(context.destination);
 const at=context.currentTime+.025;
 source.start(at,from/RATE);
 return {source,at,from,duration:(pcm.length-from)/RATE};
}
export function fileDownload(payload,name,type='audio/wav'){
 const url=URL.createObjectURL(new Blob([payload],{type})),a=document.createElement('a');
 a.download=name;a.href=url;document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),800);
}
