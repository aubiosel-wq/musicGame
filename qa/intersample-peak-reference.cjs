// Independent numeric calibration controls only: no playback, hardware or certification claim.
'use strict';
const A=require('node:assert/strict'), { spawnSync }=require('node:child_process');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const RATE=48000,N=48000;
const ref=[
 {id:'12k-aligned',l:[12000,0,-3.4],r:[12000,0,-3.4],expected:[-3.4,-3.4]},
 {id:'12k-half',l:[12000,45,-3.4],r:[12000,45,-3.4],expected:[-3.4,-.4]},
 {id:'8k-right',l:[8000,0,-6],r:[8000,30,-2,true],expected:[-2,-.8]},
 {id:'8k-left',r:[8000,0,-6],l:[8000,30,-2,true],expected:[-2,-.8]},
];
function make([f,angle,peak,invert]){
 const phase=Math.PI*angle/180,d=2*Math.PI*f/RATE;
 const discreteMax=Math.max(...Array.from({length:600},(_,i)=>Math.abs(Math.cos(i*d+phase))));
 const amp=(invert?-1:1)*10**(peak/20)/discreteMax;
 return Float32Array.from({length:N},(_,i)=>{
  const e=Math.sin(Math.PI/2*Math.min(1,i/4000,(N-i-1)/4000));
  return amp*e*e*Math.cos(i*d+phase);
 });
}
function run(left,right){
 const bytes=Buffer.alloc(left.length*8);
 let sample=0;
 for(let i=0;i<left.length;i++){
  bytes.writeFloatLE(left[i],i*8);bytes.writeFloatLE(right[i],i*8+4);
  sample=Math.max(sample,Math.abs(left[i]),Math.abs(right[i]));
 }
 const f=spawnSync(process.env.QA_FFMPEG||'ffmpeg',['-hide_banner','-nostdin','-f','f32le','-ar',String(RATE),'-ac','2',
  '-i','pipe:0','-af','ebur128=peak=sample+true:framelog=verbose','-f','null','-'],{input:bytes,encoding:'utf8',timeout:12000});
 if(f.error||f.status!==0)throw Error(String(f.error??f.stderr));
 const out=f.stderr.slice(f.stderr.lastIndexOf('Summary:'));
 // FFmpeg 7 may print dBFS even beneath "True peak"; distinguish by meter section.
 const lp=(re)=>{const x=out.match(re);if(!x)throw new Error(out);return Number(x[1]);};
 return {rawSample:20*Math.log10(sample),sha256:createHash('sha256').update(bytes).digest('hex'),
  ffSample:lp(/Sample peak:\s+Peak:\s+(-?\d+(?:\.\d+)?)/),
  ffTrue:lp(/True peak:\s+Peak:\s+(-?\d+(?:\.\d+)?)/)};
}
const near=(a,b,t)=>A.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,JSON.stringify({a,b,t}));
(async()=>{
 const root=process.env.QA_TREE||resolve(__dirname,'..');
 const {measureStereo,calibrationPcm,measure,waveform}=await import(pathToFileURL(resolve(root,'src/intersample-peak-lab-model.js')));
 const checks=[];
 for(const {id,l,r,expected} of ref){
  const left=make(l),right=make(r),m=measureStereo(left,right),f=run(left,right);
  near(f.ffSample,expected[0],.1);near(f.ffTrue,expected[1],.12);
  near(m.samplePeakDbfs,f.rawSample,1e-5);near(m.truePeakDbtp,f.ffTrue,.2);
  const swapped=measureStereo(right,left);near(swapped.samplePeakDbfs,m.samplePeakDbfs,1e-9);near(swapped.truePeakDbtp,m.truePeakDbtp,1e-9);
  checks.push({id,...f,samplePeakDbfs:m.samplePeakDbfs,truePeakDbtp:m.truePeakDbtp});
 }
 A.ok(checks[1].truePeakDbtp-checks[0].truePeakDbtp>2.7);
 const exactSources=[];
 for(const id of ['guide','transfer'])for(const index of [0,1]){
  const p=calibrationPcm(id,index),[left,right]=p.channels;
  A.equal(p.sampleRate,RATE);A.equal(p.frameCount,96000);A.equal(p.calibrationMuted,true);
  for(const gainDb of (index===1?[0,-1]:[0])){
   const gain=10**(gainDb/20),l=left.map(x=>x*gain),r=right.map(x=>x*gain);
   const f=run(l,r),m=measure(id,index,gainDb);
   near(m.samplePeakDbfs,f.rawSample,1e-5);near(m.truePeakDbtp,f.ffTrue,.2);
   exactSources.push({id,index,gainDb,...f,estimatePeak:m.truePeakDbtp});
  }
  for(const channel of ['left','right']){
   const w=waveform(id,index,channel,0),data=channel==='left'?left:right;
   A.equal(w.samples.length,13);A.equal(w.reconstructed.length,49);
   for(const [i,q] of w.reconstructed.entries()){A.equal(q.quarterIndex,w.startFrame*4+i);A.equal(q.frame,q.quarterIndex/4);}
   for(const p of w.samples){
    const card=w.reconstructed.find(q=>q.quarterIndex===p.frame*4);
    A.equal(card.isBetween,false);near(p.value,data[p.frame],1e-7);near(card.value,p.value,1e-7);
   }
  }
 }
 console.log(JSON.stringify({softwareOnly:true,calibrationPlayback:false,deviceVerified:false,checks,exactSources}));
})().catch(e=>{console.error(e);process.exitCode=1;});
