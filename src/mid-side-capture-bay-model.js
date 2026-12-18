// Original virtual point-source / signed M-S arithmetic, not hardware,
// listening acuity or loudness grading. Course context: Berklee IR-205.
// Method: DPA Mic University "Stereo recording techniques and setups" and
// Shure Academy "Microphone Techniques for Recording", M-S stereo sections.
// This exercise fixes a cardioid Mid and ideal bidirectional Side. Media is
// newly synthesized; no microphone, room response, third-party recording, or
// device downmixer enters any result.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const x of Object.values(value))freeze(x);
    Object.freeze(value);
  }
  return value;
};
export const RATE=48000;
export const SPEED=343;
export const MAX_MONITOR_PEAK=.25;
export const MAX_MONITOR_GAIN=2;
export const PATTERNS=freeze(['cardioid','figure8','omni']);
export const BRANCH_SIGNS=freeze([-1,0,1]);
export const DELAYS=freeze([0,24,32,48,96]);
export const WIDTH_BANDS=freeze({narrow:[.30,.42],wide:[.68,.76],step:.01});
const NEAR_ZERO=1e-12, RESIDUAL=2e-6, MATCH_DB=.05, MIN_SEPARATION=2.5, MIN_WIDTH_CHANGE=3;
const EDGE=960;
const LANES=['C','L','R'];
const SLOT_OFFSETS=freeze({
  coincident:[0,0],leftSleeve:[.36,-90],rightSleeve:[.36,90],backSleeve:[.32,180],
});
const LABELS=freeze({coincident:'A · 轴线架',leftSleeve:'B · 左副架',rightSleeve:'C · 右副架',backSleeve:'D · 后副架',
  C:'中央声源',L:'舞台左侧声源',R:'舞台右侧声源'});
const isRecord=x=>Boolean(x&&typeof x==='object'&&!Array.isArray(x));
const knownSlot=slot=>typeof slot==='string'&&Object.hasOwn(SLOT_OFFSETS,slot);
const samples=ms=>Math.round(ms*RATE/1000);
const rad=deg=>deg*Math.PI/180;
const vec=yaw=>[Math.sin(rad(yaw)),Math.cos(rad(yaw))];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
function at(anchor,yaw,distance){
  const h=vec(yaw);
  return [anchor[0]+h[0]*distance,anchor[1]+h[1]*distance];
}
const GUIDE_SOURCE=freeze({
  title:"三站合奏台",
  anchor:[0,0],
  frontYaw:0,
  durationMillis:5000,
  sources:{"C":{"distance":2.4,"relativeYaw":0},"L":{"distance":2.0,"relativeYaw":-55},"R":{"distance":2.8,"relativeYaw":35}},
  events:{
    C:[[180,940,0.32,[[500,1],[1000,0.34]]],[2980,3220,0.16,[[261.625565,1]]],[3240,3480,0.16,[[329.627557,1]]],[3540,4090,0.16,[[391.995436,1]]]],
    L:[[1150,1720,0.25,[[330,1]]],[3060,3400,0.18,[[196,1]]],[3470,3870,0.15,[[220,1]]]],
    R:[[1950,2520,0.24,[[440,1]]],[3150,3590,0.18,[[523.251131,1]]],[3670,4210,0.12,[[293.664768,1]]]],
  },
  witness:{"centerMs":[320,800],"leftMs":[1280,1600],"rightMs":[2070,2400],"centerFundamental":500,"passHarmonic":1000,"badDelaySamples":48},
  id:"guide",
});
const TRANSFER_SOURCE=freeze({
  title:"旋向后的新台位",
  anchor:[1.25,-0.5],
  frontYaw:30,
  durationMillis:5500,
  sources:{"C":{"distance":2.75,"relativeYaw":0},"L":{"distance":2.2,"relativeYaw":-42},"R":{"distance":2.4,"relativeYaw":63}},
  events:{
    C:[[220,1000,0.3,[[750,1],[1500,0.34]]],[3030,3260,0.18,[[349.228231,1]]],[3350,3710,0.16,[[440,1]]],[3740,4320,0.16,[[523.251131,1]]]],
    R:[[1180,1710,0.23,[[390,1]]],[3100,3550,0.2,[[329.627557,1]]],[3740,4170,0.18,[[293.664768,1]]]],
    L:[[1920,2430,0.24,[[285,1]]],[3200,3570,0.14,[[174.614116,1]]],[3690,4250,0.17,[[261.625565,1]]]],
  },
  witness:{"centerMs":[360,840],"leftMs":[2040,2320],"rightMs":[1300,1580],"centerFundamental":750,"passHarmonic":1500,"badDelaySamples":32},
  id:"transfer",
});
function makeCase(source){
  const {id,title,anchor,frontYaw,durationMillis,witness}=source;
  const mounts=Object.fromEntries(Object.entries(SLOT_OFFSETS).map(([slot,[distance,yaw]])=>
    [slot,{id:slot,label:LABELS[slot],pos:at(anchor,frontYaw+yaw,distance)}]));
  const sources=Object.fromEntries(LANES.map(key=>{
    const {distance,relativeYaw}=source.sources[key];
    return [key,{id:key,label:LABELS[key],pos:at(anchor,frontYaw+relativeYaw,distance)}];
  }));
  const rack=Array.from({length:8},(_,i)=>frontYaw-180+i*45);
  // This transferred rig retains two exact absolute-world reference detents
  // from the guide, making a copied setting a possible nonzero wrong capture.
  const yaws=id==='transfer'?[...rack,-90,0].sort((a,b)=>a-b):rack;
  return freeze({id,title,sampleRate:RATE,frames:samples(durationMillis),seconds:durationMillis/1000,anchor,frontYaw,
    yaws,mounts,sources,
    widthBands:WIDTH_BANDS,branchSigns:BRANCH_SIGNS,delaySamples:DELAYS,
    witnessWindows:{centerMs:witness.centerMs,leftMs:witness.leftMs,rightMs:witness.rightMs},
  });
}
export const CASES=freeze({guide:makeCase(GUIDE_SOURCE),transfer:makeCase(TRANSFER_SOURCE)});
function room(which){
  if(which==='guide'||which===CASES.guide)return CASES.guide;
  if(which==='transfer'||which===CASES.transfer)return CASES.transfer;
  throw new TypeError('Unknown M/S recording plan');
}
export const publicMeta=which=>room(which);
const blankMic=()=>({slot:null,yaw:null,pattern:null});
export const emptyDraft=()=>({mid:blankMic(),side:blankMic(),L:[0,0,0,0],R:[0,0,0,0],widths:[0,0]});
const cloned=d=>({mid:{...d.mid},side:{...d.side},L:[...d.L],R:[...d.R],widths:[...d.widths]});
const keysOnly=(o,allowed)=>isRecord(o)&&Object.keys(o).every(k=>allowed.includes(k));
const validYaw=(c,y)=>c.yaws.includes(y);
const branch=a=>Array.isArray(a)&&a.length===4&&BRANCH_SIGNS.includes(a[0])&&BRANCH_SIGNS.includes(a[1])&&
  DELAYS.includes(a[2])&&DELAYS.includes(a[3]);
const validWidth=x=>Number.isFinite(x)&&0<=x&&x<=1&&Math.abs(x*100-Math.round(x*100))<1e-8;
function micInput(c,m,diagnostic=false,partial=false){
  if(!isRecord(m))return false;
  const slot=(partial&&m.slot===null)||knownSlot(m.slot);
  const yaw=(partial&&m.yaw===null)||validYaw(c,m.yaw);
  const pattern=(partial&&m.pattern===null)||PATTERNS.includes(m.pattern)||(diagnostic&&m.pattern==='unsigned8');
  return slot&&yaw&&pattern;
}
function usableDraft(c,d,partial=false){
  return isRecord(d)&&micInput(c,d.mid,false,partial)&&micInput(c,d.side,true,partial)&&branch(d.L)&&branch(d.R)&&
    Array.isArray(d.widths)&&d.widths.length===2&&d.widths.every(validWidth);
}
const yes=draft=>({ok:true,draft,reason:null});
const no=(draft,reason)=>({ok:false,draft,reason});
export function setCapsule(which,draft,lane,patch){
  const c=room(which);
  if(!usableDraft(c,draft,true)||!['mid','side'].includes(lane)||!keysOnly(patch,['slot','yaw','pattern']))
    return no(draft,'capsule-input');
  const candidate={...draft[lane],...patch};
  if(!micInput(c,candidate,false,true))return no(draft,'capsule-option');
  return yes({...cloned(draft),[lane]:candidate});
}
export function setBranch(which,draft,lane,patch){
  const c=room(which),keys=['mSign','sSign','mDelay','sDelay'];
  if(!usableDraft(c,draft,true)||!['L','R'].includes(lane)||!keysOnly(patch,keys))return no(draft,'patch-input');
  const p=keys.map((name,i)=>Object.hasOwn(patch,name)?patch[name]:draft[lane][i]);
  if(!branch(p))return no(draft,'patch-option');
  return yes({...cloned(draft),[lane]:p});
}
export function setWidth(which,draft,take,value){
  const c=room(which);
  if(!usableDraft(c,draft,true)||!['narrow','wide'].includes(take)||!validWidth(value))return no(draft,'width-input');
  const d=cloned(draft);
  d.widths[take==='narrow'?0:1]=Math.round(value*100)/100;
  return yes(d);
}

const historicalData=new Map();
function sourcesFor(c){
  const stored=historicalData.get(c.id);
  if(stored)return stored;
  const source=c.id==='guide'?GUIDE_SOURCE:TRANSFER_SOURCE, bank={};
  for(const k of LANES){
    const x=new Float64Array(c.frames);
    for(const [start,end,strength,partials] of source.events[k]){
      const from=samples(start),until=samples(end),n=until-from;
      for(let i=0;i<n;i++){
        const edge=Math.min(1,i/EDGE,(n-i)/EDGE);
        const env=.5*(1-Math.cos(Math.PI*edge));
        let a=0;
        for(const [hz,ratio] of partials)a+=ratio*Math.sin((2*Math.PI*hz*i)/RATE);
        x[from+i]+=strength*env*a;
      }
    }
    bank[k]=x;
  }
  // Intentionally raw intended Mid, not an exposed reference layout or track.
  const intended=capture(c,bank,{slot:'coincident',yaw:c.frontYaw,pattern:'cardioid'});
  let energy=0;
  for(const x of intended)energy+=x*x;
  const data={bank,intended,meanPower:energy/c.frames};
  historicalData.set(c.id,data);
  return data;
}
function capture(c,bank,mic){
  const output=new Float64Array(c.frames);
  if(!micInput(c,mic,true))return output;
  const {pos}=c.mounts[mic.slot], heading=vec(mic.yaw);
  for(const k of LANES){
    const displacement=c.sources[k].pos.map((v,i)=>v-pos[i]);
    const distance=Math.hypot(...displacement);
    const cosine=dot(displacement,heading)/distance;
    const polar={cardioid:(1+cosine)/2,figure8:cosine,omni:1,unsigned8:Math.abs(cosine)}[mic.pattern];
    const gain=polar/distance,arrival=Math.round(RATE*distance/SPEED), dry=bank[k];
    for(let i=arrival;i<c.frames;i++)output[i]+=dry[i-arrival]*gain;
  }
  return output;
}
const delayAt=(arr,i,d)=>i>=d?arr[i-d]:0;
const dbPower=(a,b)=>10*Math.log10(Math.max(a,1e-30)/Math.max(b,1e-30));
const peakOf=x=>{
  let val=0;
  for(const n of x)val=Math.max(val,Math.abs(n));
  return val;
};
function windowDb(winner,loser,[lo,hi]){
  let a=0,b=0;
  const start=samples(lo),end=samples(hi);
  for(let i=start;i<end;i++){a+=winner[i]**2;b+=loser[i]**2;}
  return dbPower(a,b);
}

function mix(c,data,draft,take,w,rawM,rawS){
  const L=new Float32Array(c.frames),R=new Float32Array(c.frames), fold=new Float32Array(c.frames);
  const M=Float32Array.from(rawM),S=Float32Array.from(rawS);
  const l=branch(draft?.L)?draft.L:[0,0,0,0],r=branch(draft?.R)?draft.R:[0,0,0,0];
  let selectedFoldResidual=0,intendedMidResidual=0,intendedFoldResidual=0,energy=0,midEnergy=0,rawPeak=0;
  for(let i=0;i<c.frames;i++){
    L[i]=l[0]*delayAt(rawM,i,l[2])+w*l[1]*delayAt(rawS,i,l[3]);
    R[i]=r[0]*delayAt(rawM,i,r[2])+w*r[1]*delayAt(rawS,i,r[3]);
    fold[i]=(L[i]+R[i])/2;
    rawPeak=Math.max(rawPeak,Math.abs(L[i]),Math.abs(R[i]));
    energy+=(L[i]**2+R[i]**2)/2;
    midEnergy+=M[i]**2;
    selectedFoldResidual=Math.max(selectedFoldResidual,Math.abs(fold[i]-M[i]));
    intendedMidResidual=Math.max(intendedMidResidual,Math.abs(M[i]-data.intended[i]));
    intendedFoldResidual=Math.max(intendedFoldResidual,Math.abs(fold[i]-data.intended[i]));
  }
  const power=energy/c.frames, silent=!(power>NEAR_ZERO);
  const need=silent?0:Math.sqrt(data.meanPower/power);
  const gain=silent?0:Math.min(need,MAX_MONITOR_GAIN,MAX_MONITOR_PEAK/rawPeak);
  const limited=!silent&&gain+1e-12<need;
  const a=new Float32Array(c.frames),b=new Float32Array(c.frames),f=new Float32Array(c.frames);
  let monitorEnergy=0,peak=0;
  for(let i=0;i<c.frames;i++){
    a[i]=L[i]*gain;b[i]=R[i]*gain;f[i]=(a[i]+b[i])/2;
    monitorEnergy+=(a[i]**2+b[i]**2)/2;
    peak=Math.max(peak,Math.abs(a[i]),Math.abs(b[i]));
  }
  const monitorPower=monitorEnergy/c.frames;
  const rms=Math.sqrt(monitorPower);
  const matched=!silent&&!limited&&Math.abs(dbPower(monitorPower,data.meanPower))<=MATCH_DB;
  const meters={selectedFoldResidual,intendedMidResidual,intendedFoldResidual,
    selectedMidRms:Math.sqrt(midEnergy/c.frames),rawRms:Math.sqrt(power),referenceRms:Math.sqrt(data.meanPower),
    leftDb:windowDb(L,R,c.witnessWindows.leftMs),rightDb:windowDb(R,L,c.witnessWindows.rightMs)};
  return {take,width:w,sampleRate:RATE,frames:c.frames,seconds:c.seconds,
    raw:{M,S,L,R,fold},
    monitor:{gain,matched,limited,silent,peak,rms,L:a,R:b,fold:f},meters};
}
function soundInputs(c,d){
  const data=sourcesFor(c);
  return {data,rawM:capture(c,data.bank,d?.mid),rawS:capture(c,data.bank,d?.side)};
}
function widthFor(d,take){
  const w=d?.widths?.[take==='narrow'?0:1];
  return validWidth(w)?w:0;
}
export function render(which,draft,{take='narrow'}={}){
  const c=room(which);
  if(!['narrow','wide'].includes(take))throw new TypeError('Unknown width take');
  const {data,rawM,rawS}=soundInputs(c,draft);
  return mix(c,data,draft,take,widthFor(draft,take),rawM,rawS);
}

const modes=['stereo','fold','mid','side','left','right'];
export function previewPlan(result,mode='stereo'){
  if(!modes.includes(mode))throw new TypeError('Unknown monitor view');
  const {frames,sampleRate,seconds,monitor,raw}=result??{};
  if(![CASES.guide.frames,CASES.transfer.frames].includes(frames)||sampleRate!==RATE||
      seconds!==frames/RATE||!monitor||!raw)throw new TypeError('Invalid monitor artifact');
  // Actual mono identity is computed and recorded in the matrix, never via a
  // playback device's downmix. Non-stereo views play that one known signal on
  // both destination channels as independent copies; no gain is introduced.
  const solo={fold:monitor.fold,mid:raw.M,side:raw.S,left:monitor.L,right:monitor.R};
  const choice=mode==='stereo'?[monitor.L,monitor.R]:[solo[mode],solo[mode]];
  if(choice.some(ch=>!(ch instanceof Float32Array)||ch.length!==frames))
    throw new TypeError('Invalid monitor channels');
  let peak=0;
  for(const ch of choice)for(const n of ch){
    if(!Number.isFinite(n))throw new TypeError('Non-finite monitor sample');
    peak=Math.max(peak,Math.abs(n));
  }
  const guard=peak>0?Math.min(1,MAX_MONITOR_PEAK/peak):1;
  const channels=choice.map(ch=>Float32Array.from(ch,n=>n*guard));
  const matched=mode==='stereo'&&guard===1&&monitor.matched===true;
  return {mode,sampleRate,frames,seconds,channels,peak:Math.max(...channels.map(peakOf)),matched};
}

const angleMatch=(angle,want)=>Math.abs(((angle-want+540)%360)-180)<1e-10;
const insideBand=(x,[lo,hi])=>validWidth(x)&&lo<=x&&x<=hi;
const takeSummary=p=>({width:p.width,seconds:p.seconds,meters:p.meters,monitor:{
  gain:p.monitor.gain,matched:p.monitor.matched,limited:p.monitor.limited,silent:p.monitor.silent,
  peak:p.monitor.peak,rms:p.monitor.rms,
}});
export function grade(which,draft){
  const c=room(which),d=draft;
  const {data,rawM,rawS}=soundInputs(c,d);
  const a=mix(c,data,d,'narrow',widthFor(d,'narrow'),rawM,rawS);
  const b=mix(c,data,d,'wide',widthFor(d,'wide'),rawM,rawS);
  const issues=[];
  const put=(section,code,info={})=>issues.push({section,code,...info});
  if(!usableDraft(c,d))put('input','incomplete-draft');
  if(d?.mid?.slot!=='coincident'||d?.mid?.pattern!=='cardioid'||d?.mid?.yaw!==c.frontYaw||
     a.meters.intendedMidResidual>RESIDUAL)
    put('mid','intended-mid',{residual:a.meters.intendedMidResidual});
  const left=angleMatch(d?.side?.yaw,c.frontYaw-90),right=angleMatch(d?.side?.yaw,c.frontYaw+90);
  if(!knownSlot(d?.mid?.slot)||d?.side?.slot!==d.mid.slot)put('side','coincidence');
  if(d?.side?.pattern!=='figure8')put('side','signed-figure8');
  if(!left&&!right)put('side','transverse-axis');
  const ll=d?.L,rr=d?.R;
  if(!branch(ll)||!branch(rr))put('decode','patch-input');
  else{
    if(ll[0]!==1||rr[0]!==1)put('decode','mid-signs');
    if(!ll[1]||ll[1]!==-rr[1])put('decode','opposed-side-signs');
    else if((left&&ll[1]!==1)||(right&&ll[1]!==-1))put('decode','side-orientation');
    if(ll[2]||rr[2])put('decode','mid-branch-delay');
    if(ll[3]||rr[3])put('decode',ll[3]===rr[3]?'shared-side-delay':'differential-side-delay');
    if(b.width>0&&(b.meters.leftDb<0||b.meters.rightDb<0))put('decode','speaker-map');
  }
  for(const p of [a,b]){
    if(!(p.meters.selectedMidRms>Math.sqrt(NEAR_ZERO)))put('mono','no-mid-signal',{take:p.take});
    else if(p.meters.selectedFoldResidual>RESIDUAL)put('mono','selected-mono-residual',
      {take:p.take,residual:p.meters.selectedFoldResidual});
    if(!insideBand(p.width,WIDTH_BANDS[p.take]))put('width','width-band',{take:p.take});
    if(p.meters.leftDb<MIN_SEPARATION||p.meters.rightDb<MIN_SEPARATION)
      put('width','stereo-separation',{take:p.take});
    if(!p.monitor.matched)put('monitor',p.monitor.silent?'silent-monitor':p.monitor.limited?'monitor-limited':'rms-unmatched',{take:p.take});
  }
  if(b.meters.leftDb-a.meters.leftDb<MIN_WIDTH_CHANGE||b.meters.rightDb-a.meters.rightDb<MIN_WIDTH_CHANGE)
    put('width','width-increase');
  const checks=Object.fromEntries(['input','mid','side','decode','mono','width','monitor'].map(s=>[
    s,!issues.some(i=>i.section===s),
  ]));
  return {pass:Object.values(checks).every(Boolean),checks,issues,takes:{narrow:takeSummary(a),wide:takeSummary(b)}};
}
