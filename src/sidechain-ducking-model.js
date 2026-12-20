// Original synthetic signals. This bounded digital gain stage is not a DAW
// compressor model: no ratio/knee, proprietary detector, or physical claims.
// Trigger: causal previous 20 ms block's sample peak. Slew: finite linear dB.
export const SAMPLE_RATE=48000;
export const BLOCK_MS=20;
const FRAMES_PER_MS=SAMPLE_RATE/1000;
const BLOCK_FRAMES=FRAMES_PER_MS*BLOCK_MS;
const THRESHOLD=.075;
const DIRECT_SEND=.28;
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.values(value).forEach(freeze);Object.freeze(value);
 }
 return value;
};
const PORTS=freeze([{id:'cue',label:'外部 A'},
 {id:'decoy',label:'外部 B'},{id:'program',label:'节目自身'},{id:'off',label:'不接键控'}]);
// Keep the acoustic event IDs stable; change the learner-facing socket order
// and labels on transfer so the practiced visible choice cannot be copied.
const TRANSFER_PORTS=freeze([{id:'decoy',label:'外部 A'},{id:'cue',label:'外部 B'},...PORTS.slice(2)]);
const OUTLETS=freeze([{id:'silent',label:'仅键控，不进总线'},{id:'mix',label:'另送总线'}]);
const OPTIONS=freeze({attackMs:[40,80,120,220],releaseMs:[80,140,200,280,520],limitDb:[4,7,9,12]});
const TARGETS=freeze({minReductionDb:6,maxReductionDb:10,recoveredDb:1.5});
const SCOPES=['mix','wet','dry','foreground','cue','decoy','detector'];
const midiHz=midi=>440*2**((midi-69)/12);
const event=(startMs,endMs,midi,wave,amplitude,attackMs,releaseMs)=>({
 startMs,endMs,midi,hz:midiHz(midi),wave,amplitude,attackMs,releaseMs,
});
const windows=rows=>rows.map(([startMs,endMs])=>({startMs,endMs}));
function makeStudy(id,title,rowMs,low,high,cueRows,decoyOffset,protect,recover){
 const program=low.flatMap((midi,i)=>[
  event(i*rowMs,(i+1)*rowMs,midi,'triangle',.135,18,22),
  event(i*rowMs,(i+1)*rowMs,high[i],'sine',.055,18,22),
 ]);
 const cue=cueRows.map(([a,b,midi])=>event(a,b,midi,'sine',.12,10,12));
 const foreground=protect.map(([a,b],i)=>event(a,b,(id==='guide'?[64,61]:[61,66,65])[i],'sine',.065,8,20));
 const decoy=cue.map(({startMs,endMs,...rest})=>({...rest,startMs:startMs+decoyOffset,endMs:endMs+decoyOffset}));
 return {public:freeze({id,title,durationMs:rowMs*low.length,sampleRate:SAMPLE_RATE,blockMs:BLOCK_MS,
  ports:id==='guide'?PORTS:TRANSFER_PORTS,outlets:OUTLETS,options:OPTIONS,targets:TARGETS,
  windows:{protection:windows(protect),recovery:windows(recover)}}),signals:freeze({program,foreground,cue,decoy})};
}
const CASES=Object.freeze({
 guide:makeStudy('guide','导练 · 让节目留出两次入口',600,[48,52,55,53,57,55],[55,60,64,60,64,62],
  [[620,1020,76],[1760,2140,79]],300,[[780,980],[1920,2100]],[[200,500],[1260,1500],[2460,2980]]),
 transfer:makeStudy('transfer','迁移 · 三次提示与回响',700,[50,53,57,55,58,57],[57,62,65,62,65,64],
  [[460,740,73],[1540,1880,81],[2740,3040,77]],260,[[600,700],[1660,1840],[2860,3000]],
  [[160,360],[920,1200],[2080,2400],[3260,3820]]),
});
const getCase=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
export const getStudy=id=>getCase(id)?.public??null;
const fields=Object.freeze({source:PORTS.map(p=>p.id),keyOutput:OUTLETS.map(p=>p.id),...OPTIONS});
const keys=Object.keys(fields);
const brands=new WeakSet();
function branded(value){Object.freeze(value);brands.add(value);return value;}
const matches=(id,draft)=>brands.has(draft)&&draft.caseId===id;
export function emptyDraft(id){
 return getStudy(id)?branded({caseId:id,source:null,keyOutput:null,attackMs:null,releaseMs:null,limitDb:null}):null;
}
export function update(id,draft,action){
 if(!matches(id,draft)||!action||typeof action!=='object'||
  (Object.getPrototypeOf(action)!==Object.prototype&&Object.getPrototypeOf(action)!==null)||
  Reflect.ownKeys(action).length!==2||!Object.hasOwn(action,'type')||!Object.hasOwn(action,'value'))return null;
 const {type,value}=action;
 if(typeof type!=='string'||!Object.hasOwn(fields,type)||(value!==null&&!fields[type].includes(value)))return null;
 return draft[type]===value?draft:branded({...draft,[type]:value});
}
const isComplete=draft=>Boolean(draft&&keys.every(key=>draft[key]!==null));
const rawCache=new Map();
function rawSignals(id){
 if(!rawCache.has(id)){
  const c=getCase(id),raw={};
  const frames=c.public.durationMs*FRAMES_PER_MS;
  for(const [role,events] of Object.entries(c.signals)){
   const signal=new Float32Array(frames),peaks=[];
   for(const ev of events){
    const start=ev.startMs*FRAMES_PER_MS,n=(ev.endMs-ev.startMs)*FRAMES_PER_MS;
    for(let i=0;i<n;i++){
     const sine=Math.sin(2*Math.PI*ev.hz*i/SAMPLE_RATE);
     const shape=ev.wave==='triangle'?2*Math.asin(sine)/Math.PI:sine;
     const env=Math.min(1,i/(FRAMES_PER_MS*ev.attackMs),(n-1-i)/(FRAMES_PER_MS*ev.releaseMs));
     signal[start+i]+=shape*ev.amplitude*env;
    }
   }
   for(let offset=0;offset<frames;offset+=BLOCK_FRAMES){
    let peak=0;
    for(let i=offset;i<offset+BLOCK_FRAMES;i++)peak=Math.max(peak,Math.abs(signal[i]));
    peaks.push(peak);
   }
   raw[role]={signal,peaks};
  }
  rawCache.set(id,raw);
 }
 return rawCache.get(id);
}
const asGain=db=>10**(-db/20);
const canProcess=d=>Boolean(d&&d.source&&d.source!=='off'&&d.attackMs&&d.releaseMs&&d.limitDb);
function measure(id,draft,includeTrace=false){
 const s=getStudy(id),raw=draft?.source&&draft.source!=='off'?rawSignals(id)[draft.source]:null;
 const processed=canProcess(draft),count=s.durationMs/BLOCK_MS;
 const reduction=[0],detector=[];
 let area=0;
 for(let i=0;i<count;i++){
  // A detector decision can never use samples at or after this block's start.
  const peak=i>0?(raw?.peaks[i-1]??0):0,active=peak>=THRESHOLD;
  const old=reduction[i];
  const step=processed?draft.limitDb*BLOCK_MS/(active?draft.attackMs:draft.releaseMs):0;
  let next=active?Math.min(draft?.limitDb??0,old+step):Math.max(0,old-step);
  if(Math.abs(next)<1e-10)next=0;
  if(processed&&Math.abs(next-draft.limitDb)<1e-10)next=draft.limitDb;
  area+=(old+next)*.5*BLOCK_MS;
  reduction.push(next);
  if(includeTrace)detector.push({atMs:i*BLOCK_MS,peak,active});
 }
 return {processed,reduction,detector,areaMsDb:area};
}
function at(knots,ms){
 const i=Math.floor(ms/BLOCK_MS);
 if(i===knots.length-1)return knots[i];
 const f=(ms-i*BLOCK_MS)/BLOCK_MS;
 return knots[i]+(knots[i+1]-knots[i])*f;
}
function stats(knots,{startMs,endMs}){
 let min=Infinity,max=-Infinity;
 // Gain reduction is continuous. Include its end-limit in a half-open span:
 // that limit is approached from inside and is not a new on/off sample.
 for(const ms of [startMs,endMs,...Array.from(
  {length:Math.max(0,Math.ceil(endMs/BLOCK_MS)-Math.floor(startMs/BLOCK_MS)-1)},
  (_,i)=>(Math.floor(startMs/BLOCK_MS)+i+1)*BLOCK_MS)]){
  const db=at(knots,ms);min=Math.min(min,db);max=Math.max(max,db);
 }
 return {startMs,endMs,minDb:min,maxDb:max};
}

export function grade(id,draft){
 const s=getStudy(id);
 if(!s||!matches(id,draft))return null;
 const complete=isComplete(draft),q=measure(id,draft);
 const guards=s.windows.protection.map(span=>stats(q.reduction,span));
 const returns=s.windows.recovery.map(span=>stats(q.reduction,span));
 const routing=draft.source==='cue',isolation=draft.keyOutput==='silent';
 const protection=q.processed&&guards.every(window=>
  window.minDb>=TARGETS.minReductionDb-1e-9&&window.maxDb<=TARGETS.maxReductionDb+1e-9);
 const recovery=q.processed&&returns.every(window=>window.maxDb<=TARGETS.recoveredDb+1e-9);
 return freeze({complete,routing,isolation,protection,recovery,
  metrics:{protection:guards,recovery:returns,areaMsDb:q.areaMsDb},
  passed:complete&&routing&&isolation&&protection&&recovery});
}

function pickScope(draft,scope){
 const processedBus=scope==='mix'||scope==='wet';
 const programAudible=processedBus||scope==='dry';
 const foregroundAudible=scope==='mix'||scope==='foreground';
 const routed=draft?.source&&draft.source!=='off'?draft.source:null;
 const audibleKey=scope==='mix'&&draft?.keyOutput==='mix'?routed:
  scope==='detector'?routed:scope==='cue'||scope==='decoy'?scope:null;
 return {processedBus,programAudible,foregroundAudible,audibleKey,keyGain:audibleKey?(scope==='mix'?DIRECT_SEND:1):0};
}

export function auditionPlan(id,draft=null,scope='mix'){
 const s=getStudy(id);
 if(!s||!SCOPES.includes(scope)||(draft!==null&&!matches(id,draft)))return null;
 const selectors=pickScope(draft,scope);
 const {processed,reduction,detector}=measure(id,selectors.processedBus?draft:null,true);
 return freeze({id,scope,sampleRate:SAMPLE_RATE,blockMs:BLOCK_MS,durationMs:s.durationMs,
  source:draft?.source??null,keyOutput:draft?.keyOutput??null,complete:isComplete(draft),
  processed,programAudible:selectors.programAudible,foregroundAudible:selectors.foregroundAudible,audibleKey:selectors.audibleKey,keyGain:selectors.keyGain,
  reduction:reduction.map((db,i)=>({atMs:i*BLOCK_MS,db,gain:asGain(db)})),detector});
}

export function renderPCM(id,draft=null,scope='mix'){
 const s=getStudy(id);
 if(!s||!SCOPES.includes(scope)||(draft!==null&&!matches(id,draft)))return null;
 const {processedBus,programAudible,foregroundAudible,audibleKey,keyGain}=pickScope(draft,scope);
 const raw=rawSignals(id),count=s.durationMs*FRAMES_PER_MS;
 const data=new Float32Array(count);
 const key=audibleKey?raw[audibleKey].signal:null;
 const program=programAudible?raw.program.signal:null;
 const foreground=foregroundAudible?raw.foreground.signal:null;
 if(!program&&foreground&&!key){data.set(foreground);return data;}
 if(!program&&!foreground&&key&&keyGain===1){data.set(key);return data;}
 const q=processedBus?measure(id,draft):null;
 if(program&&!key&&!foreground&&!q?.processed){data.set(program);return data;}
 for(let i=0;i<count;i++){
  let sample=program?.[i]??0;
  if(program&&q?.processed)sample*=asGain(at(q.reduction,i/FRAMES_PER_MS));
  data[i]=sample+(foreground?.[i]??0)+(key?key[i]*keyGain:0);
 }
 return data;
}
