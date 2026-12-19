// Local independent 48 kHz verification. ebur128 runs in sample-peak mode, never true peak.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');

const RATE=48000,FRAMES=384000,CHANNELS=2,SAFETY=-.5;
const root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const out=process.env.QA_WAV_OUT?path.resolve(process.env.QA_WAV_OUT):null;
if(out)fs.mkdirSync(out,{recursive:true});
const ffmpeg=process.env.QA_FFMPEG||'ffmpeg',ffprobe=process.env.QA_FFPROBE||'ffprobe';
const SHA=b=>createHash('sha256').update(b).digest('hex');
const approx=(a,b,t)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,`${a} vs ${b} (tol ${t})`);
function run(command,args,input){
 const r=spawnSync(command,args,{input,timeout:15000,maxBuffer:20*1024*1024});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error(command+' failed: '+r.stderr.toString().slice(-2500));
 return {data:r.stdout,text:r.stderr.toString()};
}
function raw(l,r){
 assert.ok(l instanceof Float32Array&&r instanceof Float32Array&&l.length===r.length&&l.length>0);
 const b=Buffer.allocUnsafe(l.length*CHANNELS*4);
 for(let i=0;i<l.length;i++){
  assert.ok(Number.isFinite(l[i])&&Number.isFinite(r[i]));
  b.writeFloatLE(l[i],8*i);b.writeFloatLE(r[i],8*i+4);
 }
 return b;
}
function wav(pcm){
 const n=pcm.length,head=Buffer.alloc(58);
 head.write('RIFF',0);head.writeUInt32LE(n+50,4);head.write('WAVEfmt ',8);
 head.writeUInt32LE(18,16);head.writeUInt16LE(3,20);head.writeUInt16LE(CHANNELS,22);
 head.writeUInt32LE(RATE,24);head.writeUInt32LE(RATE*8,28);head.writeUInt16LE(8,32);
 head.writeUInt16LE(32,34);head.writeUInt16LE(0,36);
 head.write('fact',38);head.writeUInt32LE(4,42);head.writeUInt32LE(n/8,46);
 head.write('data',50);head.writeUInt32LE(n,54);
 return Buffer.concat([head,pcm]);
}
function rawPeak(buf){
 let max=0;for(let i=0;i<buf.length;i+=4)max=Math.max(max,Math.abs(buf.readFloatLE(i)));
 return max?20*Math.log10(max):null;
}
const rawInput=['-f','f32le','-ar',String(RATE),'-ac',String(CHANNELS),'-channel_layout','stereo','-i','pipe:0'];
const wavInput=['-f','wav','-i','pipe:0'];
function measureFF(input,format='raw'){
 const args=['-hide_banner','-nostats','-loglevel','info',...(format==='wav'?wavInput:rawInput),
  '-af','ebur128=peak=sample:framelog=verbose:dualmono=0','-f','null','-'];
 const {text}=run(ffmpeg,args,input);
 const output=text.slice(text.lastIndexOf('Summary:'));
 const spec=output.match(/Integrated loudness:\s*I:\s*(-?[\d.]+)\s*LUFS\s*Threshold:\s*(-?[\d.]+)\s*LUFS/);
 const peak=output.match(/Sample peak:\s*Peak:\s*(-?(?:[\d.]+|inf))\s*dBFS/i);
 assert.ok(spec&&peak,output);
 assert.doesNotMatch(output,/True peak|dBTP/i);
 return {ffLufs:+spec[1],ffThreshold:+spec[2],ffSamplePeak:peak[1].toLowerCase()==='-inf'?null:+peak[1]};
}
function verifyWave(pcm,b,expected){
 // ffprobe otherwise may close the stdin pipe once stream headers are known.
 const probe=JSON.parse(run(ffprobe,['-v','error','-f','wav','-i','pipe:0','-count_frames','-show_streams','-of','json'],b).data);
 assert.equal(probe.streams.length,1);
 const s=probe.streams[0];
 assert.equal(s.codec_name,'pcm_f32le');assert.equal(+s.sample_rate,RATE);assert.equal(s.channels,CHANNELS);
 assert.equal(b.readUInt32LE(46),pcm.length/8);
 const decoded=run(ffmpeg,['-v','error',...wavInput,'-acodec','pcm_f32le','-f','f32le','pipe:1'],b).data;
 assert.ok(decoded.equals(pcm),'WAV decode must preserve original Float32 interleaving exactly');
 const check=measureFF(b,'wav');assert.deepEqual(check,expected);
}
function audit(model,name,channels,{serialize=false,expectedFrames}={}){
 const [left,right]=channels;
 if(expectedFrames!=null)assert.equal(left.length,expectedFrames);
 const b=raw(left,right),peak=rawPeak(b),f=measureFF(b),m=model.measureStereo(left,right);
 if(m.lufs==null){
  // Version 7.1 printing -70.0 on no gated blocks is a display sentinel, never a measured quiet programme.
  assert.equal(m.gatedBlocks,0);assert.equal(f.ffLufs,-70);
 }else{
  approx(m.lufs,f.ffLufs,.11);assert.ok(m.gatedBlocks>0);
 }
 if(peak===null)assert.equal(f.ffSamplePeak,null);
 else{
  approx(m.samplePeakDbfs,peak,.003);approx(f.ffSamplePeak,peak,.051);
 }
 const metric={name,frames:left.length,modelLufs:m.lufs,modelSamplePeak:m.samplePeakDbfs,
  gatedBlocks:m.gatedBlocks,absoluteGatedBlocks:m.absoluteGatedBlocks,availableBlocks:m.availableBlocks,rawSamplePeak:peak,...f,rawSha256:SHA(b)};
 if(serialize) {
  const wave=wav(b);verifyWave(b,wave,f);metric.wavSha256=SHA(wave);
  if(out)fs.writeFileSync(path.join(out,name+'.wav'),wave,{flag:'wx'});
 }
 return {metric,bytes:b};
}
function tone(seconds,level,shape){
 const n=Math.round(seconds*RATE),l=new Float32Array(n),r=new Float32Array(n),a=10**(level/20),k=2*Math.PI*1000/RATE;
 for(let i=0;i<n;i++){
  const y=a*Math.sin(k*i);
  [l[i],r[i]]=shape(y,i);
 }
 return [l,r];
}
function injection(model){
 const run=(name,pcm)=>audit(model,name,pcm).metric;
 const left=run('independent-left-only',tone(2,-18,y=>[y,0]));
 const both=run('independent-correlated-stereo',tone(2,-18,y=>[y,y]));
 const reverse=run('independent-inverted-channel',tone(2,-18,y=>[y,-y]));
 approx(both.modelLufs-left.modelLufs,10*Math.log10(2),.01);
 approx(reverse.modelLufs,both.modelLufs,.001);
 approx(left.modelLufs,-21.01,.08);approx(both.modelLufs,-18,.08);
 approx(both.rawSamplePeak,left.rawSamplePeak,.000001);
 const quiet=run('independent-below-absolute-gate',tone(2,-100,y=>[y,y]));
 assert.equal(quiet.modelLufs,null);assert.equal(quiet.availableBlocks,17);
 const mixed=run('independent-relative-gate-quiet-tail',tone(8,-20,(y,i)=>i>=2*RATE&&i<6*RATE?[y,y]:[y*.0316227766,y*.0316227766]));
 assert.equal(mixed.availableBlocks,77);
 assert.ok(mixed.gatedBlocks>0&&mixed.gatedBlocks<mixed.availableBlocks-20,'reject quiet blocks, not just count entire programme');
 const empty=run('independent-silence',tone(2,0,()=>[0,0]));
 assert.equal(empty.modelLufs,null);assert.equal(empty.rawSamplePeak,null);
 return [left,both,reverse,quiet,mixed,empty];
}
function shift(channels,gainDb){
 const factor=10**(gainDb/20);
 return channels.map(c=>Float32Array.from(c,x=>x*factor));
}

const signed={
 guide:{raw:[[-11.912,-6,77],[-21.543,-6,61]],gains:[-11.5,-1.5],target:-23,tol:.5,ceiling:-6.5},
 transfer:{raw:[[-17.566,-9,77],[-26.071,-8,77]],gains:[-1.5,7],target:-19,tol:.5,ceiling:-4},
};
function inBand(lufs,grid){return Number.isFinite(lufs)&&Math.abs(lufs-grid.target)<=grid.tol;}

async function main(){
 const model=await import(pathToFileURL(path.join(root,'src/loudness-delivery-booth-model.js')).href);
 const fixtures=[],observedGuide=[],checked=[];
 for(const [id,s] of Object.entries(signed))for(const [index,g] of s.gains.entries()){
  const label=index===0?'a':'b';
  const src=model.auditionPlan(id,index,0);
  assert.ok(src.safeToPlay&&src.channels.length===2);
  assert.equal(src.sampleRate,RATE);assert.equal(src.seconds,8);
  const zero=audit(model,id+'-'+label+'-source',src.channels,{serialize:true,expectedFrames:FRAMES});
  const [l,p,n]=s.raw[index];
  approx(zero.metric.modelLufs,l,.02);approx(zero.metric.rawSamplePeak,p,.002);
  assert.equal(zero.metric.gatedBlocks,n);assert.equal(zero.metric.availableBlocks,77);
  const key=model.measure(id,index,0);approx(key.lufs,zero.metric.modelLufs,.002);approx(key.samplePeakDbfs,zero.metric.rawSamplePeak,.003);
  if(id==='guide')observedGuide.push(zero.metric);
  const draft=model.auditionPlan(id,index,g);
  assert.ok(draft.safeToPlay&&draft.channels.length===2);
  assert.equal(draft.sampleRate,RATE);assert.equal(draft.seconds,8);
  const gained=audit(model,id+'-'+label+'-draft',draft.channels,{serialize:true,expectedFrames:FRAMES});
  const expected=shift(src.channels,g),measured=raw(expected[0],expected[1]);
  let err=0;for(let i=0;i<measured.length;i+=4)err=Math.max(err,Math.abs(measured.readFloatLE(i)-gained.bytes.readFloatLE(i)));
  assert.ok(err<=1.25e-7,'draft samples have only stated gain');
  const meter=model.measure(id,index,g);
  approx(meter.lufs,gained.metric.modelLufs,.002);approx(meter.samplePeakDbfs,gained.metric.rawSamplePeak,.003);
  approx(gained.metric.modelLufs-zero.metric.modelLufs,g,.03);
  approx(gained.metric.rawSamplePeak-zero.metric.rawSamplePeak,g,.003);
  assert.ok(inBand(gained.metric.ffLufs,s),'target level via actual channel data and independent reading');
  const mustBlock=id==='transfer'&&index===1;
  assert.equal(gained.metric.rawSamplePeak<=s.ceiling,mustBlock===false);
  const sourceAgain=model.auditionPlan(id,index,0);
  assert.ok(raw(...sourceAgain.channels).equals(zero.bytes),'fixed source bit-for-bit preserved after draft render');
  fixtures.push({id,index,g,zero:zero.metric,gain:gained.metric,independentTarget:true,
   deliveryHeadroom:!mustBlock,immutableSource:true,maxGainCopyError:err});
  if(mustBlock){
   // Arithmetic target range and sample cap are independent. At highest sample-safe
   // delivery gain, the real programme still falls well short of the target.
   const bestCapGain=s.ceiling-zero.metric.rawSamplePeak;
   const lower=Math.min(...model.getStudy(id).gainSteps);
   const low=audit(model,'transfer-b-minimum-grid-gain',shift(src.channels,lower),{expectedFrames:FRAMES});
   // Every complete block is already comfortably admitted through the absolute gate
   // at the minimum gain. Increasing gain cannot change membership in that stage;
   // the relative gate follows one common scale, so loudness shifts by that gain.
   assert.equal(low.metric.absoluteGatedBlocks,77);
   assert.equal(low.metric.gatedBlocks,77);
   approx(low.metric.ffLufs-zero.metric.ffLufs,lower,.11);
   const cap=audit(model,'transfer-b-delivery-cap',shift(src.channels,bestCapGain),{expectedFrames:FRAMES});
   assert.ok(cap.metric.ffLufs<s.target-s.tol-1.5);
   const minTargetGain=s.target-s.tol-zero.metric.modelLufs, atTarget=raw(...shift(src.channels,minTargetGain));
   assert.ok(rawPeak(atTarget)>s.ceiling+1.5);
   checked.push({targetMinimumGainDb:minTargetGain,headroomMaximumGainDb:bestCapGain,
    lowerGridGainDb:lower,metersAtLowestAllowed:low.metric,metersAtDeliveryCap:cap.metric,targetMinSamplePeak:rawPeak(atTarget)});
   // This is a test-only Float32 array which is never sent to AudioContext.
   const unsafe=raw(...shift(src.channels,8)),level=rawPeak(unsafe),denied=model.auditionPlan(id,index,8);
   assert.ok(level>SAFETY);
   approx(model.measure(id,index,8).samplePeakDbfs,level,.003);
   assert.equal(denied.safeToPlay,false);
   assert.equal(denied.channels,null);
   assert.ok(typeof denied.reason==='string'&&denied.reason.length);
   checked.push({unsafeGainDb:8,unsafeRawSamplePeak:level,modelHasNumbersButNoPlayableBuffer:true});
  }
 }
 approx(observedGuide[0].rawSamplePeak,observedGuide[1].rawSamplePeak,.012);
 assert.ok(Math.abs(observedGuide[0].ffLufs-observedGuide[1].ffLufs)>8,
  'same sample peak must not be treated as the same loudness');
 const injections=injection(model);
 const receipt={softwareOnly:true,sampleRate:RATE,format:'48 kHz 2ch Float32 WAV and exact raw transport',
  ffmpeg:run(ffmpeg,['-version']).data.toString().split('\n')[0],
  explicitlyNotTruePeak:true,certification:null,guideIndependentDeltaLufs:observedGuide[0].ffLufs-observedGuide[1].ffLufs,
  fixtures,foils:checked,injections};
 const j=JSON.stringify(receipt)+'\n';
 if(out)fs.writeFileSync(path.join(out,'receipt.json'),j,{flag:'wx'});
 process.stdout.write(j);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
