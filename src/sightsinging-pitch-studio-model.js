// Original three-pitch pitch-presence exercises, not a continuous sight-
// singing judgment, vocal physiology analysis, or singer authentication.
// Cumulative normalized difference is inspired by de Cheveigné & Kawahara,
// JASA 111 (2002), doi:10.1121/1.1458024. No external implementation copied.
const FRAME_SIZE=4096,MIN_FRAME_MS=36,MIN_FREQ=85,MAX_FREQ=900;
const WINDOW_START=300,WINDOW_END=1500,ATTEMPT_MS=1650,SPACING=70;
const MIN_MATCH=5,MIN_SPAN=320,MIN_AGREEMENT=.60,TOLERANCE=45;
const RMS_MIN=.008, BAND_RMS_MIN=.004, LOW_PASS_HZ=2400, LOW_TROUGH=.23, EPS_MS=1e-7, EPS_CENTS=1e-7;
const PITCHES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const ESTIMATE=Symbol('local-pitch-estimate');
const ATTEMPT=Symbol('local-pitch-attempt');
const RESULT=Symbol('local-pitch-result');
const focus=Object.freeze({
  guide:{id:'guide',title:'先稳住三个上行音',midi:[60,62,64]},
  transfer:{id:'transfer',title:'读新谱：跳进再回落',midi:[55,63,58]},
});
const find=id=>id==='guide'||id==='transfer'?focus[id]:null;
const validI=(v,n)=>Number.isInteger(v)&&v>=0&&v<n;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const pitchName=m=>PITCHES[m%12]+(Math.floor(m/12)-1);
const branded=(value,key,marker=true)=>Object.freeze(Object.defineProperty(value,key,{value:marker}));
const targetFrequency=m=>440*2**((m-69)/12);
const exactMidi=f=>69+12*Math.log2(f/440);
const centsFrom=(f,m)=>1200*Math.log2(f/targetFrequency(m));

function score(study){
  return study.midi.map((midi,index)=>({id:'n'+(index+1),index,midi,pitch:pitchName(midi),atMs:index*540,durationMs:400}));
}
export function getStudy(id){
  const study=find(id);
  if(!study)return null;
  return {
    id,title:study.title,notes:score(study),frameSize:FRAME_SIZE,minFrameMs:MIN_FRAME_MS,
    minFrequencyHz:MIN_FREQ,maxFrequencyHz:MAX_FREQ,
    windowStartMs:WINDOW_START,windowEndMs:WINDOW_END,attemptDurationMs:ATTEMPT_MS,minimumFrameSpacingMs:SPACING,
    toleranceCents:TOLERANCE,minimumMatchingFrames:MIN_MATCH,minimumMatchSpanMs:MIN_SPAN,minimumVoicedAgreement:MIN_AGREEMENT,
    skill:'pitch-presence',capturesRaw:false,
  };
}

export function referencePlan(id,noteIndex=null){
  const study=find(id);
  if(!study||(noteIndex!==null&&!validI(noteIndex,study.midi.length)))return null;
  const notes=score(study);
  const events=noteIndex===null?notes:[{...notes[noteIndex],atMs:0}];
  const end=events.at(-1).atMs+events.at(-1).durationMs;
  return {id,noteIndex,durationMs:end+110,events};
}

function output(status,frameMs=null,rms=null,frequencyHz=null,confidence=null){
  const midi=frequencyHz===null?null:Math.round(exactMidi(frequencyHz));
  return branded({
    status,frequencyHz,midi,cents:midi===null?null:centsFrom(frequencyHz,midi),confidence,rms,frameMs,
    source:'periodicity',
  },ESTIMATE);
}

function trough(d,i){
  return d[i]<=d[i-1]&&d[i]<d[i+1];
}

function refine(d,i){
  const left=d[i-1],center=d[i],right=d[i+1],curve=left-2*center+right;
  const shift=curve>0?Math.max(-.5,Math.min(.5,(left-right)/(2*curve))):0;
  const depth=Math.max(0,center+(right-left)*shift*.5+curve*shift*shift*.5);
  return {period:i+shift,depth};
}

function periodicResidual(signal,period,compare){
  // Compare physically fractional shifts, not the raw integer grid: a
  // harmonic-rich true high octave can have its first trough at a half sample.
  const i0=Math.floor(period),f=period-i0;
  let mismatch=0,energy=0;
  for(let i=0;i<compare-2;i++){
    const j=i+i0,a=signal[j-1],b=signal[j],c=signal[j+1],d=signal[j+2];
    const shifted=b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
    const original=signal[i],delta=original-shifted;
    mismatch+=delta*delta;energy+=original*original+shifted*shifted;
  }
  return energy>0?mismatch/energy:1;
}

export function estimatePitchFrame(samples,sampleRate){
  if(!(samples instanceof Float32Array)||samples.length<1024||samples.length>8192||
    !finite(sampleRate)||sampleRate<8000||sampleRate>192000)return output('invalid');
  const frameMs=1000*samples.length/sampleRate;
  if(frameMs<MIN_FRAME_MS)return output('invalid',frameMs);
  let mean=0;
  for(let i=0;i<samples.length;i++){
    if(!Number.isFinite(samples[i]))return output('invalid',frameMs);
    mean+=samples[i];
  }
  mean/=samples.length;
  let energy=0;
  for(let i=0;i<samples.length;i++){const v=samples[i]-mean;energy+=v*v;}
  const rms=Math.sqrt(energy/samples.length);
  if(rms<RMS_MIN)return output('silence',frameMs,rms);
  const block=Math.max(1,Math.floor(sampleRate/12000));
  const workingRate=sampleRate/block,count=Math.floor(samples.length/block);
  // Anti-alias in the real-rate domain *before* dropping samples; box
  // averaging alone leaks strong out-of-band frequencies into target pitch.
  // Four cascaded one-pole low-passes, then a block mean and post-filter gate.
  const alpha=1-Math.exp(-2*Math.PI*LOW_PASS_HZ/sampleRate);
  const trim=Math.ceil(workingRate*.0025),n=count-trim;
  const signal=new Float64Array(n);
  let a=0,b=0,c=0,d=0,bandEnergy=0;
  for(let i=0;i<count;i++){
    let sum=0;
    for(let j=0;j<block;j++){
      const v=samples[i*block+j]-mean;
      a+=alpha*(v-a);b+=alpha*(a-b);c+=alpha*(b-c);d+=alpha*(c-d);
      sum+=d;
    }
    if(i>=trim){const v=sum/block;signal[i-trim]=v;bandEnergy+=v*v;}
  }
  if(Math.sqrt(bandEnergy/n)<BAND_RMS_MIN)return output('unvoiced',frameMs,rms);
  const largestLag=Math.ceil(workingRate/MIN_FREQ)+1;
  const compare=n-largestLag;
  if(compare<largestLag)return output('invalid',frameMs,rms);
  const dif=new Float64Array(largestLag+1);
  dif[0]=1;
  let running=0;
  for(let lag=1;lag<=largestLag;lag++){
    let total=0;
    for(let i=0;i<compare;i++){const delta=signal[i]-signal[i+lag];total+=delta*delta;}
    running+=total;
    dif[lag]=running>0?total*lag/running:1;
  }
  // Search short periods too, so a known above-range tone is normally
  // refused, not folded into the allowed register solely by ignoring its F0.
  let lag=0;
  for(let i=2;i<largestLag;i++){
    if(dif[i]<LOW_TROUGH&&trough(dif,i)){lag=i;break;}
  }
  if(!lag)return output('unvoiced',frameMs,rms);
  // Full-period evidence can restore a lower fundamental hidden by a strong
  // second harmonic; an isolated pure octave has two equally good minima
  // and is deliberately NOT divided by two without extra evidence.
  const first=refine(dif,lag);
  // No folding of a stable above-range candidate down to an authorized pitch.
  if(workingRate/first.period>MAX_FREQ)return output('unvoiced',frameMs,rms);
  let best=first,longer=null;
  for(let i=Math.max(lag+1,Math.floor(first.period*1.88));i<=Math.min(largestLag-1,Math.ceil(first.period*2.12));i++){
    if(!trough(dif,i))continue;
    const candidate=refine(dif,i);
    if(!longer||candidate.depth<longer.depth)longer=candidate;
  }
  if(longer&&longer.depth<.12&&first.depth-longer.depth>.016&&
    periodicResidual(signal,first.period,compare)-periodicResidual(signal,longer.period,compare)>.018)best=longer;
  const frequencyHz=workingRate/best.period;
  if(!finite(frequencyHz)||frequencyHz<MIN_FREQ||frequencyHz>MAX_FREQ)return output('unvoiced',frameMs,rms);
  return output('pitch',frameMs,rms,frequencyHz,1-best.depth);
}

function newAttempt(id,noteIndex){
  return {id,noteIndex,source:'microphone',status:'listening',
    lastElapsedMs:null,lastFrameEndMs:null,observedFrames:0,voicedFrames:0,matchingFrames:0,
    firstMatchMs:null,lastMatchMs:null,lastMidi:null,lastCents:null};
}
const attachAttempt=(data,history)=>branded(data,ATTEMPT,Object.freeze(history));
export function createPitchAttempt(id,noteIndex){
  const study=find(id);
  return study&&validI(noteIndex,study.midi.length)?attachAttempt(newAttempt(id,noteIndex),[]):null;
}

export function observePitchAttempt(attempt,observation){
  if(!attempt?.[ATTEMPT])return null;
  const {elapsedMs,estimate}=observation??{};
  if(!finite(elapsedMs)||elapsedMs<0||
    attempt.lastElapsedMs!==null&&elapsedMs<=attempt.lastElapsedMs)return attempt;
  const history=attempt[ATTEMPT],next={...attempt,lastElapsedMs:elapsedMs};
  if(!estimate?.[ESTIMATE]||estimate.status==='invalid'||history.includes(estimate)||
    !finite(estimate.frameMs)||elapsedMs-estimate.frameMs<WINDOW_START-EPS_MS||elapsedMs>WINDOW_END+EPS_MS||
    attempt.lastFrameEndMs!==null&&elapsedMs-attempt.lastFrameEndMs<Math.max(SPACING,estimate.frameMs)-EPS_MS)
    return attachAttempt(next,history);
  next.lastFrameEndMs=elapsedMs;next.observedFrames++;
  if(estimate.status==='pitch'){
    const study=find(attempt.id);
    const cents=centsFrom(estimate.frequencyHz,study.midi[attempt.noteIndex]);
    next.voicedFrames++;next.lastMidi=estimate.midi;next.lastCents=cents;
    if(Math.abs(cents)<=TOLERANCE+EPS_CENTS){
      next.matchingFrames++;next.firstMatchMs??=elapsedMs;next.lastMatchMs=elapsedMs;
    }
  }
  return attachAttempt(next,[...history,estimate]);
}

export function finishPitchAttempt(attempt,elapsedMs){
  if(!attempt?.[ATTEMPT])return null;
  const {id,noteIndex,source,observedFrames,voicedFrames,matchingFrames,firstMatchMs,lastMatchMs,lastMidi,lastCents}=attempt;
  const matchSpanMs=firstMatchMs===null?0:lastMatchMs-firstMatchMs;
  const agreement=voicedFrames?matchingFrames/voicedFrames:null;
  const completed=finite(elapsedMs)&&elapsedMs>=WINDOW_END-EPS_MS&&
    (attempt.lastElapsedMs===null||elapsedMs>=attempt.lastElapsedMs-EPS_MS);
  const pass=completed&&matchingFrames>=MIN_MATCH&&matchSpanMs>=MIN_SPAN-EPS_MS&&agreement>=MIN_AGREEMENT;
  return branded({id,noteIndex,source,status:!completed?'incomplete':pass?'pass':voicedFrames>=MIN_MATCH?'retry':'no-data',
    pass,completed,observedFrames,voicedFrames,matchingFrames,firstMatchMs,lastMatchMs,matchSpanMs,agreement,lastMidi,lastCents
  },RESULT);
}

export function grade(id,results){
  const study=find(id);
  if(!study)return null;
  const evidence=Array.isArray(results)&&results.length<=study.midi.length?Array.from(results):[];
  const notes=study.midi.map((_,index)=>{
    const candidates=evidence.filter(r=>r?.[RESULT]&&r.id===id&&r.noteIndex===index&&r.source==='microphone');
    const witnessed=candidates.length===1?candidates[0]:null;
    return {index,status:witnessed?.status??'not-practiced',pass:witnessed?.pass===true,result:witnessed};
  });
  const passed=notes.filter(n=>n.pass).length;
  return {id,pass:passed===notes.length,passed,count:notes.length,notes,source:'microphone'};
}

export function demoPitch(id,noteIndex,midi){
  const study=find(id);
  if(!study||!validI(noteIndex,study.midi.length)||!validI(midi,128))return null;
  const targetMidi=study.midi[noteIndex];
  return {id,noteIndex,source:'demo',assessment:false,midi,pitch:pitchName(midi),targetMidi,
    targetPitch:pitchName(targetMidi),pitchMatch:midi===targetMidi};
}
