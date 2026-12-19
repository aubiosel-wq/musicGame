// Fixed 48 kHz stereo teaching meter from ITU-R BS.1770-5 Annex 1.
// https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1770-5-202311-I%21%21PDF-E.pdf
// EBU context: https://tech.ebu.ch/loudness/ . Local briefs are authored, not EBU delivery tests.
// No true-peak, compliance, LRA, perceptual, microphone or physical-device measurement.
export const RATE=48_000;
const SECONDS=8,FRAMES=SECONDS*RATE,HOP=RATE/10,BLOCK=4*HOP;
const MAX_INPUT=30*RATE, CEILING_MONITOR_DBFS=-.5, GATE_ABS_DB=-70, CALIBRATION=-.691;
const SAMPLE_ROUNDOFF_DB=1e-7;
const GATE_ABS_POWER=10**((GATE_ABS_DB-CALIBRATION)/10);
const SHELF=[1.53512485958697,-2.69169618940638,1.19839281085285,-1.69065929318241,.73248077421585];
const HIGH=[1,-2,1,-1.99004745483398,.99007225036621];
const freeze=v=>{
  if(v&&typeof v==='object'&&!Object.isFrozen(v)){Object.values(v).forEach(freeze);Object.freeze(v);}
  return v;
};
const STEPS=freeze(Array.from({length:61},(_,i)=>(i-36)/2)), DECISIONS=freeze(['deliver','rework']);
const publicTracks=freeze([{id:'a',label:'节目 A'},{id:'b',label:'节目 B'}]);
const studies=freeze({
  guide:{id:'guide',title:'同一个峰值，不同的响度',targetLufs:-23,toleranceLu:.5,maxSamplePeakDbfs:-6.5},
  transfer:{id:'transfer',title:'独立交付单：双指标复验',targetLufs:-19,toleranceLu:.5,maxSamplePeakDbfs:-4},
});
const convertPower=x=>x>0?CALIBRATION+10*Math.log10(x):null;
const peakDb=x=>x>0?20*Math.log10(x):null;
const playbackAllowed=peak=>peak===null||peak<=CEILING_MONITOR_DBFS+SAMPLE_ROUNDOFF_DB;
const rmsDb=(sum,n)=>sum>0?10*Math.log10(sum/n):null;
const amp=d=>10**(d/20);
const midiHz=m=>440*2**((m-69)/12);
function get(study){
  if(!Object.hasOwn(studies,study))throw TypeError('Unknown loudness delivery study');
  return studies[study];
}
export function getStudy(study){
  return freeze({...get(study),tracks:publicTracks,sampleRate:RATE,seconds:SECONDS,frameCount:FRAMES,
    gainSteps:STEPS,designations:DECISIONS,playbackCeilingDbfs:CEILING_MONITOR_DBFS,physicalDeliveryVerified:false});
}
function indexOf(index){
  if(index!==0&&index!==1)throw TypeError('Unknown programme');
  return index;
}
function allowed(gainDb){
  if(!STEPS.includes(gainDb))throw RangeError('gain outside teaching range');
  return gainDb;
}
const mean=(sum,n)=>n?sum/n:null;
function integrate(powers,peak,gainDb=0){
  const g=amp(gainDb),g2=g*g,samplePeakDbfs=peakDb(peak*g);
  let s=0,n=0;
  for(const p of powers){
    const weighted=g2*p;
    if(weighted>GATE_ABS_POWER){s+=weighted;n++;}
  }
  const abs=mean(s,n), threshold=abs===null?null:abs*.1, absCount=n;
  s=0;n=0;
  if(threshold!==null)for(const p of powers){
    const weighted=g2*p;
    if(weighted>GATE_ABS_POWER&&weighted>threshold){s+=weighted;n++;}
  }
  return freeze({lufs:convertPower(mean(s,n)),samplePeakDbfs,gatedBlocks:n,safeToPlay:playbackAllowed(samplePeakDbfs),playbackCeilingDbfs:CEILING_MONITOR_DBFS,
    absoluteGatedBlocks:absCount,availableBlocks:powers.length,relativeThresholdLufs:convertPower(threshold),
    sampleRate:RATE,blockFrames:BLOCK,hopFrames:HOP,truePeakMeasured:false});
}
function scan(left,right,withEnvelope){
  if(!(left instanceof Float32Array)||!(right instanceof Float32Array)||left.length!==right.length||
    left.length<1||left.length>MAX_INPUT)throw TypeError('Expected equal-duration, nonempty 48 kHz stereo Float32');
  const n=left.length, hops=Math.floor(n/HOP), blocks=new Float64Array(Math.max(0,hops-3));
  const hPower=new Float64Array(hops);
  let peak=0;
  const envelope=[];
  const raw=new Float64Array(4),stage=new Float64Array(8);
  let rawRmsL=0,rawRmsR=0,rawPeak=0,begin=0,hop=0,total=0;
  // Each channel has independent state, zero at the programme boundary.
  for(let i=0;i<n;i++){
    const l=left[i],r=right[i];
    if(!Number.isFinite(l)||!Number.isFinite(r)||Math.abs(l)>16||Math.abs(r)>16)throw RangeError('Invalid PCM sample');
    const a=Math.max(Math.abs(l),Math.abs(r));
    peak=Math.max(peak,a);
    let sum=0;
    for(let ch=0;ch<2;ch++){
      const x=ch?r:l, p=2*ch, z=4*ch;
      const shelf=SHELF[0]*x+SHELF[1]*raw[p]+SHELF[2]*raw[p+1]-SHELF[3]*stage[z]-SHELF[4]*stage[z+1];
      const y=HIGH[0]*shelf+HIGH[1]*stage[z]+HIGH[2]*stage[z+1]-HIGH[3]*stage[z+2]-HIGH[4]*stage[z+3];
      raw[p+1]=raw[p];raw[p]=x;stage[z+1]=stage[z];stage[z]=shelf;stage[z+3]=stage[z+2];stage[z+2]=y;
      sum+=y*y; // Annex 1: L=R=1.0; do not average the two channels or cancel phase between them.
    }
    total+=sum;
    if(withEnvelope){rawRmsL+=l*l;rawRmsR+=r*r;rawPeak=Math.max(rawPeak,a);}
    const end=i+1;
    if(end-begin===HOP||end===n){
      if(end-begin===HOP)hPower[hop++]=total;
      if(withEnvelope)envelope.push({fromMs:begin*1000/RATE,toMs:end*1000/RATE,
        rmsLeftDbfs:rmsDb(rawRmsL,end-begin),rmsRightDbfs:rmsDb(rawRmsR,end-begin),peakDbfs:peakDb(rawPeak)});
      begin=end;total=0;rawRmsL=0;rawRmsR=0;rawPeak=0;
    }
  }
  // Sum four consecutive non-overlapping 100-ms bins for each 400-ms window.
  // Ignore incomplete terminal windows for integrated loudness; peak includes all samples.
  for(let i=0;i<blocks.length;i++)blocks[i]=(hPower[i]+hPower[i+1]+hPower[i+2]+hPower[i+3])/BLOCK;
  return {blocks,peak,envelope};
}
export function measureStereo(left,right,gainDb=0){
  const g=allowed(gainDb),{blocks,peak}=scan(left,right,false);return integrate(blocks,peak,g);
}
const guideMelody=[62,66,69,66,64,67,70,67,65,69,72,69,67,71,74,71];
const transferMelody=[57,64,61,69,59,66,62,71,61,69,64,73,62,71,66,74];
const pairs=freeze({
  guide:[
    {mode:'held',samplePeakDbfs:-6,notes:guideMelody},
    {mode:'short',samplePeakDbfs:-6,notes:guideMelody},
  ],
  transfer:[
    {mode:'bloom',samplePeakDbfs:-9,notes:transferMelody},
    {mode:'transients',samplePeakDbfs:-8,notes:[...transferMelody.slice(8),...transferMelody.slice(0,8)]},
  ],
});
const cache=new Map();
function makeClip(settings){
  const channels=[new Float32Array(FRAMES),new Float32Array(FRAMES)];
  const two=2*Math.PI;
  const width=settings.mode==='held'?.467:settings.mode==='short'?.062:settings.mode==='bloom'?.319:.026;
  const release=settings.mode==='transients'?.018:Math.min(.095,width*.45);
  const attack=Math.min(.013,width*.22);
  let peak=0;
  // A private authored 16-note miniature, independently phased stereo harmonics.
  // The excerpts intentionally share sample peaks in the guide, not programme energy.
  for(let i=0;i<FRAMES;i++){
    const time=i/RATE,steps=time*2,step=Math.floor(steps),local=(steps-step)*.5;
    const hz=midiHz(settings.notes[step]), valid=local>=0&&local<width;
    const gate=valid?Math.min(1,local/attack,(width-local)/release):0;
    const stepAmp=.71+.25*(step%4===0)+.04*Math.sin(step*2.1);
    const harmonics=(p,q)=>Math.sin(two*hz*local+p)*.57+Math.sin(two*hz*2*local+q)*.20+
      Math.sin(two*hz*3*local-.41)*.12+Math.sin(two*hz*.5*local+q)*.11;
    let l=gate*stepAmp*harmonics(.21,.59),r=gate*(.86+.10*Math.cos(step*.81))*harmonics(-.32,.13);
    if(settings.mode==='bloom'){const curve=.72+.22*Math.sin((local/width)*Math.PI);l*=curve;r*=curve;}
    if(settings.mode==='transients'){
      const bed=.084*(Math.min(1,time/.04,(SECONDS-time)/.06));
      l+=bed*(Math.sin(two*midiHz(45)*time)+.27*Math.sin(two*midiHz(57)*time));
      r+=bed*(Math.sin(two*midiHz(52)*time-.27)+.31*Math.sin(two*midiHz(64)*time));
    }
    channels[0][i]=l;channels[1][i]=r;
    peak=Math.max(peak,Math.abs(channels[0][i]),Math.abs(channels[1][i]));
  }
  const normalization=amp(settings.samplePeakDbfs)/peak;
  for(const channel of channels)for(let i=0;i<channel.length;i++)channel[i]*=normalization;
  return {channels,...scan(...channels,true)};
}
function program(study,index){
  const id=get(study).id,k=indexOf(index),tag=id+':'+k;
  if(!cache.has(tag))cache.set(tag,makeClip(pairs[id][k]));
  return cache.get(tag);
}
export function measure(study,index,gainDb=0){
  const g=allowed(gainDb),p=program(study,index);
  return integrate(p.blocks,p.peak,g);
}
export function envelope(study,index,gainDb=0){
  const g=allowed(gainDb),p=program(study,index),scaled=v=>v===null?null:v+g;
  return freeze(p.envelope.map(({fromMs,toMs,rmsLeftDbfs,rmsRightDbfs,peakDbfs})=>
    ({fromMs,toMs,rmsLeftDbfs:scaled(rmsLeftDbfs),rmsRightDbfs:scaled(rmsRightDbfs),peakDbfs:scaled(peakDbfs)})));
}
export function auditionPlan(study,index,gainDb=0){
  const amplitude=amp(allowed(gainDb)),p=program(study,index),actualPeak=peakDb(p.peak*amplitude);
  const safeToPlay=playbackAllowed(actualPeak);
  return {channels:safeToPlay?p.channels.map(channel=>channel.map(sample=>sample*amplitude)):null,
    sampleRate:RATE,seconds:SECONDS,safeToPlay,reason:safeToPlay?null:'above-audition-ceiling',
    samplePeakDbfs:actualPeak,truePeakMeasured:false};
}
const obj=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const blank=()=>({gainDb:null,decision:null});
export function emptyDraft(study){
  return freeze({study:get(study).id,tracks:[blank(),blank()]});
}
function valid(c,d){
  return obj(d,['study','tracks'])&&d.study===c.id&&Array.isArray(d.tracks)&&d.tracks.length===2&&
   Object.hasOwn(d.tracks,0)&&Object.hasOwn(d.tracks,1)&&d.tracks.every(t=>obj(t,['gainDb','decision'])&&
   (t.gainDb===null||STEPS.includes(t.gainDb))&&(t.decision===null||DECISIONS.includes(t.decision)));
}
export function update(study,draft,change){
  const c=get(study);
  if(!valid(c,draft))return emptyDraft(study);
  if(!obj(change,['kind','index','value'])||![0,1].includes(change.index)||!['gain','decision'].includes(change.kind))return draft;
  const {kind,index,value}=change,k=kind==='gain'?'gainDb':'decision';
  if(draft.tracks[index][k]===value)return draft;
  const candidate={study:c.id,tracks:draft.tracks.map((t,i)=>i===index?{...t,[k]:value}:t)};
  return valid(c,candidate)?freeze(candidate):draft;
}
const EPS=1e-7;
function checks(c,p){
  return {target:p.lufs!==null&&Math.abs(p.lufs-c.targetLufs)<=c.toleranceLu+EPS,
    headroom:p.samplePeakDbfs!==null&&p.samplePeakDbfs<=c.maxSamplePeakDbfs+EPS};
}
const solved=new Map();
function feasibility(c,i){
  const k=c.id+':'+i;
  if(!solved.has(k)){const p=program(c.id,i);solved.set(k,STEPS.some(g=>{
    const {target,headroom}=checks(c,integrate(p.blocks,p.peak,g));return target&&headroom;
  }));}
  return solved.get(k);
}
export function grade(study,draft){
  const c=get(study),integrity=valid(c,draft);
  const d=integrity?draft:emptyDraft(study);
  const tracks=d.tracks.map(({gainDb,decision},i)=>{
    const feasible=feasibility(c,i),chosen=decision!==null,complete=gainDb!==null&&chosen;
    const data=gainDb===null?null:measure(c.id,i,gainDb),write=data===null?{target:false,headroom:false}:checks(c,data);
    const correct=chosen&&(feasible?decision==='deliver':decision==='rework');
    return {complete,decision:correct,...write,pass:complete&&correct&&write.target&&(feasible?write.headroom:!write.headroom)};
  });
  return freeze({integrity,tracks,pass:integrity&&tracks.every(t=>t.pass),scope:'fixed-48k-stereo-static-gain-only',truePeakMeasured:false,physicalDeliveryVerified:false});
}
