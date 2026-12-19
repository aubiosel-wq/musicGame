// Educational 4x peak estimate for stereo 48 kHz Float32 PCM.
// Uses the band-limited interpolation approach described by ITU-R BS.1770-5 Annex 2.
// https://www.itu.int/dms_pubrec/itu-r/rec/bs/R-REC-BS.1770-5-202311-I%21%21PDF-E.pdf#page=20
// Custom Blackman-windowed sinc (not copied ITU example coefficients nor a compliance meter).
const RATE=48000, OVER=4, RADIUS=16, FRAMES=2*RATE, START=48000, END=48012;
const EPS=1e-7, MUTED=true, BASE=.96/Math.SQRT2;
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}
 return x;
};
const CHANNELS=freeze(['left','right']), VERDICTS=freeze(['within','above']), GAIN=freeze(Array.from({length:19},(_,i)=>(i-12)/2));
const LABELS=freeze([{id:'a',label:'信号 A'},{id:'b',label:'信号 B'}]);
const cfg=freeze({
 guide:{id:'guide',title:'同样的样点峰值，不同的估计真峰值',ceilingDbtp:-1,minDeliveryDbtp:-4.6},
 transfer:{id:'transfer',title:'换一组信号，在另一条声道复验',ceilingDbtp:-2.9,minDeliveryDbtp:-5.5},
});
// Each [frequency, phase, desired sample peak] produces a deliberately muted calibration.
const recipe=freeze({
 guide:[
  [[12000,0,BASE],[12000,Math.PI/2,BASE*.80]],
  [[12000,Math.PI/4,BASE],[12000,0,BASE*.86]],
 ],
 transfer:[
  [[8000,Math.PI/2,10**(-4.7/20)],[6000,0,10**(-6/20)]],
  [[8000,Math.PI/2,BASE*.80],[16000,0,BASE]],
 ],
});
const sinc=x=>x===0?1:Math.sin(Math.PI*x)/(Math.PI*x);
const coeff=freeze(Array.from({length:OVER},(_,phase)=>{
 // The cardinal phase is an exact identity, rather than floating sinc residue.
 if(!phase)return [[0,1]];
 const f=phase/OVER,taps=[];
 for(let k=-RADIUS+1;k<=RADIUS;k++){
  const d=f-k,w=.42+.5*Math.cos(Math.PI*d/RADIUS)+.08*Math.cos(2*Math.PI*d/RADIUS);
  taps.push([k,sinc(d)*w]);
 }
 const norm=taps.reduce((n,t)=>n+t[1],0);
 return taps.map(([k,v])=>[k,v/norm]);
}));
const db=p=>p>0?20*Math.log10(p):null;
const amp=g=>10**(g/20);
function caseOf(id){
 if(!Object.hasOwn(cfg,id))throw TypeError('Unknown intersample study');
 return cfg[id];
}
function indexOf(i){if(i!==0&&i!==1)throw TypeError('Unknown take');return i;}
function channelOf(k){const i=CHANNELS.indexOf(k);if(i<0)throw TypeError('Unknown stereo channel');return i;}
function gainOf(g){if(!GAIN.includes(g))throw RangeError('Gain not on authored grid');return g;}
function inter(source,q){
 const k=Math.floor(q/OVER),phase=q-k*OVER;
 if(!phase)return source[k]??0;
 let sum=0;
 for(const [delta,w] of coeff[phase])sum+=(source[k+delta]??0)*w;
 return sum;
}
function channelPeak(source){
 let peak=0,reconstructed=0;
 for(const v of source){
  if(!Number.isFinite(v)||Math.abs(v)>16)throw RangeError('Invalid PCM sample');
  peak=Math.max(peak,Math.abs(v));
 }
 // Coefficients use support on both sides; scan their complete zero-padded
 // pre/post roll and don't assume the cropped visual window is the global maximum.
 for(let q=-RADIUS*OVER;q<(source.length+RADIUS)*OVER;q++)
  reconstructed=Math.max(reconstructed,Math.abs(inter(source,q)));
 return {peak,reconstructed};
}
function reading(peaks,g,ceiling=null){
 const scale=amp(g),rows=Object.fromEntries(peaks.map(({peak,reconstructed},i)=>[CHANNELS[i],
  {samplePeakDbfs:db(peak*scale),truePeakDbtp:db(reconstructed*scale)}]));
 const p=db(Math.max(...peaks.map(v=>v.peak))*scale),t=db(Math.max(...peaks.map(v=>v.reconstructed))*scale);
 return freeze({samplePeakDbfs:p,truePeakDbtp:t,
  sampleMarginDb:p===null||ceiling===null?null:ceiling-p,truePeakMarginDb:t===null||ceiling===null?null:ceiling-t,
  channels:rows,sampleRate:RATE,oversampleRate:RATE*OVER,truePeakIsEstimate:true,physicalPeakMeasured:false});
}
export function measureStereo(left,right,gainDb=0){
 if(!(left instanceof Float32Array)||!(right instanceof Float32Array)||left.length!==right.length||
  left.length<1||left.length>5*RATE)throw TypeError('Expected same-length 48 kHz stereo Float32');
 return reading([channelPeak(left),channelPeak(right)],gainOf(gainDb));
}
function channelSignal(f,phase,desired){
 const x=new Float32Array(FRAMES), fade=RATE*.075;
 let max=0;
 for(let n=0;n<FRAMES;n++){
  const edge=Math.max(0,Math.min(1,n/fade,(FRAMES-1-n)/fade)),envelope=(1-Math.cos(Math.PI*edge))*.5;
  // Integer modular phase suppresses long-clip trigonometric phase drift.
  x[n]=envelope*Math.sin(2*Math.PI*((n*f)%RATE)/RATE+phase);
  max=Math.max(max,Math.abs(x[n]));
 }
 const g=desired/max;
 for(let n=0;n<FRAMES;n++)x[n]*=g;
 return x;
}
const cache=new Map();
function programme(study,index){
 const id=caseOf(study).id,i=indexOf(index),tag=id+':'+i;
 if(!cache.has(tag)){
  const channels=recipe[id][i].map(params=>channelSignal(...params)),peaks=channels.map(channelPeak);
  cache.set(tag,{channels,peaks});
 }
 return cache.get(tag);
}
export function calibrationPcm(study,index){
 return {channels:programme(study,index).channels.map(x=>x.slice()),sampleRate:RATE,frameCount:FRAMES,calibrationMuted:MUTED};
}
export function getStudy(id){
 return freeze({...caseOf(id),sampleRate:RATE,oversampleRate:RATE*OVER,oversampleFactor:OVER,frameCount:FRAMES,seconds:FRAMES/RATE,
  startFrame:START,endFrame:END,channels:CHANNELS,takes:LABELS,gainSteps:GAIN,verdicts:VERDICTS,calibrationMuted:MUTED});
}
export function measure(id,index,gainDb=0){
 return reading(programme(id,index).peaks,gainOf(gainDb),caseOf(id).ceilingDbtp);
}
export function waveform(id,index,channel='left',gainDb=0){
 const signal=programme(id,index).channels[channelOf(channel)],g=amp(gainOf(gainDb)), samples=[],reconstructed=[];
 for(let frame=START;frame<=END;frame++)samples.push({frame,value:signal[frame]*g});
 for(let quarterIndex=START*OVER;quarterIndex<=END*OVER;quarterIndex++)
  reconstructed.push({quarterIndex,frame:quarterIndex/OVER,value:inter(signal,quarterIndex)*g,isBetween:quarterIndex%OVER!==0});
 return freeze({samples,reconstructed,startFrame:START,endFrame:END,sampleRate:RATE,oversampleFactor:OVER,channel,gainDb,calibrationMuted:MUTED});
}
const keys=(v,n)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===n.length&&n.every(k=>Object.hasOwn(v,k));
const choice=(v,domain)=>v===null||domain.includes(v);
const blank=()=>({gainDb:null,verdict:null,witness:null});
const validWitness=v=>v===null||v==='none'||keys(v,['channel','quarterIndex'])&&CHANNELS.includes(v.channel)&&
 Number.isInteger(v.quarterIndex)&&v.quarterIndex>=START*OVER&&v.quarterIndex<=END*OVER;
function valid(c,d){
 return keys(d,['study','takes'])&&d.study===c.id&&Array.isArray(d.takes)&&d.takes.length===2&&Object.hasOwn(d.takes,0)&&Object.hasOwn(d.takes,1)&&
  d.takes.every(x=>keys(x,['gainDb','verdict','witness'])&&choice(x.gainDb,GAIN)&&choice(x.verdict,VERDICTS)&&validWitness(x.witness));
}
export function emptyDraft(study){
 return freeze({study:caseOf(study).id,takes:[blank(),blank()]});
}
export function update(study,d,action){
 const c=caseOf(study);if(!valid(c,d))return emptyDraft(study);
 if(!keys(action,['kind','index','value'])||![0,1].includes(action.index)||!['gain','verdict','witness'].includes(action.kind))return d;
 const {kind,index,value}=action,k=kind==='gain'?'gainDb':kind;
 if(kind==='witness'&&!validWitness(value))return d;
 const v=kind==='witness'&&value&&value!=='none'?{channel:value.channel,quarterIndex:value.quarterIndex}:value;
 const next={study,takes:d.takes.map((x,i)=>i===index?{...x,[k]:v}:x)};
 return valid(c,next)&&JSON.stringify(next)!==JSON.stringify(d)?freeze(next):d;
}
export function grade(id,d){
 const c=caseOf(id),integrity=valid(c,d),saved=integrity?d:emptyDraft(id);
 const takes=saved.takes.map((take,i)=>{
  const raw=measure(id,i),above=raw.truePeakDbtp!==null&&raw.truePeakDbtp>c.ceilingDbtp+EPS;
  const w=take.witness;
  let demonstrates=false;
  if(typeof w==='object'&&w!==null&&w.quarterIndex%OVER!==0){
   const source=programme(id,i).channels[channelOf(w.channel)],j=Math.floor(w.quarterIndex/OVER),limit=amp(c.ceilingDbtp+EPS);
   demonstrates=Math.abs(source[j])<=limit&&Math.abs(source[j+1])<=limit&&Math.abs(inter(source,w.quarterIndex))>limit;
  }
  const verdict=take.verdict===(above?'above':'within');
  const witness=above?demonstrates:w==='none';
  const proposed=take.gainDb===null?null:measure(id,i,take.gainDb).truePeakDbtp;
  const ceiling=proposed!==null&&proposed<=c.ceilingDbtp+EPS,retained=proposed!==null&&proposed>=c.minDeliveryDbtp-EPS;
  return {verdict,witness,ceiling,retained,pass:verdict&&witness&&ceiling&&retained};
 });
 return freeze({integrity,takes,pass:integrity&&takes.every(r=>r.pass),scope:'4x-stereo-true-peak-estimate-on-muted-calibrations',
  truePeakIsEstimate:true,physicalPeakMeasured:false,calibrationMuted:MUTED});
}
