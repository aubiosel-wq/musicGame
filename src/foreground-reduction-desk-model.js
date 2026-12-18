// Original finite evidence exercise, not a general theory of interpretation.
// The Open University, Voice-leading analysis of music 1: the foreground, Activity 12:
// https://www.open.edu/openlearn/history-the-arts/music/voice-leading-analysis-music-1-the-foreground/content-section-3.5
// The course motivates principal outer-line notes, broken-chord inner events,
// harmonic rate and legitimate alternative readings. No source score/audio used.
// This game preserves source note lengths (a sparse audition), not a traditional
// rewrite of the structural notes to longer values, or formal Schenker notation.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
export const VOICES=freeze([
 {id:'upper',label:'上声部',prefix:'u'},
 {id:'inner',label:'内声部',prefix:'i'},
 {id:'bass',label:'低声部',prefix:'b'}
]);
export const LANES=freeze(['upper','bass']);
export const EVIDENCE=freeze(['notated','audition-assisted']);
const SCALE=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=m=>Number.isInteger(m)&&m>=0&&m<=127?SCALE[m%12]+(Math.floor(m/12)-1):'—';
const VALUE_NAMES=freeze({.25:'sixteenth',.5:'eighth',.75:'dotted-eighth',1:'quarter',
 1.5:'dotted-quarter',2:'half',3:'dotted-half',4:'whole'});
const VALUES=[4,3,2,1.5,1,.75,.5,.25];
function notation(start,end,num,rest=false){
 const segments=[];
 for(let a=start;a<end;){
  const barEnd=(Math.floor(a/num)+1)*num;
  const nextStrong=Number.isInteger(a)?barEnd:Math.ceil(a);
  const limit=Math.min(end,barEnd,nextStrong);
  const duration=VALUES.find(v=>v<=limit-a);
  if(!duration)throw new Error('Expected an original sixteenth-grid position');
  segments.push({start:a,end:a+duration,duration,kind:VALUE_NAMES[duration]});
  a+=duration;
 }
 return {durationKind:segments.length===1?segments[0].kind:rest?'combined-rest':'tied',
  written:segments.map((n,i)=>({...n,tieIn:!rest&&i>0,tieOut:!rest&&i<segments.length-1}))};
}
function labels(at,num){return {bar:1+Math.floor(at/num),beat:1+at%num};}
function silence(items,total){
 const rests=[];
 let latest=0;
 for(const n of [...items].sort((a,b)=>a.start-b.start||a.end-b.end)){
  if(latest<n.start)rests.push({start:latest,end:n.start});
  latest=Math.max(latest,n.end);
 }
 if(latest<total)rests.push({start:latest,end:total});
 return rests;
}
function makeScore(events,total,num,sourceRests=null){
 return Object.fromEntries(VOICES.map(v=>{
  const notes=events.filter(e=>e.voice===v.id);
  const rests=[];
  for(const r of silence(notes,total)){
   // Preserve source vs omitted layer even where a longer new gap crosses both.
   const declared=sourceRests?.[v.id]??[];
   const breaks=[...new Set([r.start,r.end,...declared.flatMap(g=>[g.start,g.end])
    .filter(x=>r.start<x&&x<r.end)])].sort((a,b)=>a-b);
   for(let i=0;i<breaks.length-1;i++){
    let a=breaks[i],b=breaks[i+1];
    while(a<b){
     const end=Math.min(b,(Math.floor(a/num)+1)*num),duration=end-a;
     const printed=sourceRests==null||declared.some(g=>g.start<=a&&g.end>=end);
     rests.push({id:v.prefix+'-rest-'+(rests.length+1),voice:v.id,start:a,end,duration,
      ...notation(a,end,num,true),midi:null,note:'休止',rest:true,sourceRest:printed,...labels(a,num)});
     a=end;
    }
   }
  }
  return [v.id,[...notes,...rests].sort((a,b)=>a.start-b.start)];
 }));
}
function original(id,title,key,bpm,num,barCount,windows,score){
 const meter={num,den:4},total=num*barCount,seconds=total*60/bpm;
 const events=VOICES.flatMap(v=>score[v.id].map(([start,duration,midi],i)=>({
  id:v.prefix+(i+1),sourceId:v.prefix+(i+1),voice:v.id,start,end:start+duration,duration,midi,note:noteName(midi),
  rest:false,...notation(start,start+duration,num),...labels(start,num)
 }))).sort((a,b)=>a.start-b.start||VOICES.findIndex(x=>x.id===a.voice)-VOICES.findIndex(x=>x.id===b.voice));
 for(const v of VOICES){
  let previous=0;
  for(const e of events.filter(n=>n.voice===v.id)){
   if(e.start<previous||e.end>total||e.start>=e.end)throw new Error('Invalid original phrase '+id+': '+e.id);
   previous=e.end;
  }
 }
 return freeze({id,title,key,bpm,meter,total,seconds,voices:VOICES,
  bars:Array.from({length:barCount},(_,i)=>({id:i+1,start:i*num,end:(i+1)*num,meter})),
  frames:windows.map(([start,end,label],i)=>({id:'f'+(i+1),start,end,label,...labels(start,num)})),
  events,score:makeScore(events,total,num),rests:silence(events,total)});
}
export const CASES=freeze({
 guide:original('guide','盖住的低音 · 四拍导练','C大调',90,4,3,
  [[0,4,'开端'],[4,6,'展开'],[6,8,'走向属区'],[8,10,'终止准备'],[10,12,'落点']],
  {upper:[[0,.75,76],[.75,.5,77],[1.25,.75,76],[2,.5,79],[2.5,1,76],[4,.5,74],[4.5,.75,79],[5.25,.75,76],
    [6,.75,74],[6.75,.5,77],[7.25,.5,76],[8,.5,74],[8.5,.5,71],[9,.25,76],[9.25,.5,74],[10,1.5,72]],
   inner:[[0,1,55],[1,.75,52],[1.75,1,55],[2.75,.75,60],[4,.25,50],[4.25,.25,52],[4.5,1.25,55],[6,1.25,57],
    [7.25,.5,62],[8,1.25,62],[9.25,.5,59],[10,1.5,52]],
   bass:[[0,2.5,48],[2.5,.5,43],[3,.5,48],[4.5,1.25,52],[6,1.75,53],[8,1.75,55],[10,1.5,48]]}),
 transfer:original('transfer','跨过小节线 · 三拍换例','G小调',72,3,3,
  [[0,1.5,'开端'],[1.5,3,'展开'],[3,4.5,'延向属音'],[4.5,6,'终止准备'],[6,9,'落点']],
  {upper:[[0,.75,70],[.75,.25,69],[1,.5,70],[1.5,.5,70],[2,.5,72],[2.5,.5,75],[3,.75,74],[3.75,.75,70],
    [4.5,.25,74],[4.75,.5,78],[5.25,.5,81],[6,.25,78],[6.5,1.5,79],[8,.25,81],[8.25,.25,79]],
   inner:[[0,.5,50],[.5,.5,55],[1,.5,58],[1.5,.75,55],[2.25,.75,60],[3,.75,55],[3.75,.75,58],[4.5,.75,57],
    [5.25,.5,54],[6,.25,42],[6.25,.25,62],[6.5,1.25,58],[7.75,.75,62]],
   bass:[[0,1.25,43],[1.5,1.25,51],[3,1.25,50],[4.5,1.25,50],[6.5,2,43]]})
});
// Exercise-specific outer entries plus onset spans [lo, hi). These constraints
// are not exposed by the public view. In particular f2 admits two real chord
// tones in the upper trajectory, while the final tendency note is obligatory.
const RUBRIC=freeze({
 guide:[
  {upper:[[76],0,2],bass:[[48],0,1]},
  {upper:[[76,79],4.5,6],bass:[[52],4.5,5.5]},
  {upper:[[74],6,7],bass:[[53],6,7]},
  {upper:[[71],8,10],bass:[[55],8,9]},
  {upper:[[72],10,10.5],bass:[[48],10,10.5]}
 ],
 transfer:[
  {upper:[[70],0,1.5],bass:[[43],0,1]},
  {upper:[[72,75],1.5,3],bass:[[51],1.5,2]},
  {upper:[[74],3,4.5],bass:[[50],3,3.5]},
  {upper:[[78],4.5,6],bass:[[50],4.5,5.25]},
  {upper:[[79],6.5,7],bass:[[43],6.5,7]}
 ]
});
function resolve(c){
 if(c==='guide'||c===CASES.guide)return CASES.guide;
 if(c==='transfer'||c===CASES.transfer)return CASES.transfer;
 throw new TypeError('Unknown original foreground phrase');
}
export const publicMeta=c=>resolve(c);
export const newDraft=c=>freeze({caseId:resolve(c).id,rows:[]});
const cellId=(frame,lane)=>frame+':'+lane;
const get=(a,id)=>a.find(r=>r.id===id);
function writeable(c,row){
 return Boolean(row&&get(c.frames,row.frame)&&LANES.includes(row.lane)&&get(c.events,row.sourceId));
}
function validate(c,draft){
 const cells=new Map(),faults=[],seen=new Set();
 if(draft==null)return {cells,faults};
 if(draft.caseId!==c.id||!Array.isArray(draft.rows)||draft.rows.length>c.frames.length*LANES.length*2){
  faults.push({code:'invalid-draft'});return {cells,faults};
 }
 for(const n of draft.rows){
  if(!writeable(c,n)){faults.push({code:'invalid-row'});continue;}
  const {frame,lane,sourceId}=n,id=cellId(frame,lane);
  if(seen.has(id)){cells.delete(id);faults.push({code:'duplicate-cell',frame,lane});continue;}
  seen.add(id);cells.set(id,{frame,lane,sourceId});
 }
 const used=new Map();
 for(const row of cells.values()){
  if(used.has(row.sourceId))faults.push({code:'duplicate-source',...row,first:used.get(row.sourceId)});
  else used.set(row.sourceId,cellId(row.frame,row.lane));
 }
 return {cells,faults};
}
function commit(c,cells){
 return freeze({caseId:c.id,rows:c.frames.flatMap(({id})=>LANES.flatMap(lane=>{
  const row=cells.get(cellId(id,lane));
  return row?[row]:[];
 }))});
}
export function put(which,draft,action){
 const c=resolve(which);
 if(!writeable(c,action))return draft?.caseId===c.id?draft:newDraft(c);
 const {frame,lane,sourceId}=action,{cells}=validate(c,draft);
 cells.set(cellId(frame,lane),{frame,lane,sourceId});
 return commit(c,cells);
}
export function clear(which,draft,frame=null,lane=null){
 const c=resolve(which);
 if(frame==null)return newDraft(c);
 const {cells}=validate(c,draft);
 if(lane!=null)cells.delete(cellId(frame,lane));
 else for(const arm of LANES)cells.delete(cellId(frame,arm));
 return commit(c,cells);
}
// Even a wrong rack placement selects precisely its actual source event.
// A duplicate assignment is graded invalid and sounds the source only once.
export function reductionScore(which,draft){
 const c=resolve(which),{cells}=validate(c,draft),selected=[...cells.values()];
 const ids=new Set(selected.map(row=>row.sourceId)),events=c.events.filter(e=>ids.has(e.id));
 const sourceRests=Object.fromEntries(VOICES.map(v=>[v.id,silence(c.events.filter(e=>e.voice===v.id),c.total)]));
 return freeze({caseId:c.id,selected,events,score:makeScore(events,c.total,c.meter.num,sourceRests),
  rests:silence(events,c.total),sourceRests:c.rests});
}
export function auditionPlan(which,draft=null,{mode='source',voice='all'}={}){
 const c=resolve(which);
 if(!['source','draft'].includes(mode)||!(voice==='all'||VOICES.some(v=>v.id===voice)))
  throw new TypeError('Unknown foreground audition');
 const notes=mode==='source'?c.events:reductionScore(c,draft).events;
 const events=notes.filter(e=>voice==='all'||e.voice===voice).map(e=>({
  id:e.id,sourceId:e.sourceId,voice:e.voice,start:e.start*60/c.bpm,end:e.end*60/c.bpm,midi:e.midi,
  hz:440*2**((e.midi-69)/12),gain:{upper:.139,inner:.083,bass:.112}[e.voice]
 }));
 return freeze({mode,voice,seconds:c.seconds,events});
}
export function grade(which,draft,{evidence='notated'}={}){
 const c=resolve(which);
 if(!EVIDENCE.includes(evidence))throw new TypeError('Unknown evidence mode');
 const {cells,faults}=validate(c,draft),issues=[...faults];
 const rows=c.frames.flatMap((f,i)=>LANES.map(lane=>{
  const row=cells.get(cellId(f.id,lane)),e=row?get(c.events,row.sourceId):null;
  const [pitches,lo,hi]=RUBRIC[c.id][i][lane];
  const sourceVoice=Boolean(e&&e.voice===lane);
  const window=Boolean(e&&e.start>=f.start&&e.start<f.end);
  const pitch=Boolean(e&&pitches.includes(e.midi));
  const cue=Boolean(window&&e&&e.start>=lo&&e.start<hi);
  const item={frame:f.id,lane,sourceId:e?.id??null,event:e,voice:sourceVoice,window,pitch,cue};
  const errors=!e?['missing-cell']:[...(sourceVoice?[]:['foreign-voice']),...(window?[]:['outside-window']),
   ...(pitch?[]:['wrong-harmonic-tone']),...(window&&!cue?['missed-cue-onset']:[])];
  errors.forEach(code=>issues.push({code,frame:f.id,lane,sourceId:item.sourceId}));
  return {...item,pass:Boolean(e&&sourceVoice&&window&&pitch&&cue)};
 }));
 const upAt=frame=>rows.find(n=>n.frame===frame&&n.lane==='upper');
 const bassAt=frame=>rows.find(n=>n.frame===frame&&n.lane==='bass');
 const previous=upAt('f4'),end=upAt('f5'),under=bassAt('f5');
 const tendency=Boolean(previous.pass&&end.pass&&end.event.midi-previous.event.midi===1);
 const closure=Boolean(end.pass&&under.pass&&end.event.start===under.event.start);
 if(!tendency)issues.push({code:'no-leading-tone-to-tonic',frame:'f4',lane:'upper'});
 if(!closure)issues.push({code:'closure-not-grounded',frame:'f5'});
 const checks={complete:rows.every(r=>r.event),integrity:!faults.length,voice:rows.every(r=>r.voice),
  window:rows.every(r=>r.window),pitch:rows.every(r=>r.pitch),cue:rows.every(r=>r.cue),tendency,closure};
 return freeze({pass:Object.values(checks).every(Boolean),checks,issues,rows,evidence,
  performanceMeasured:false,hearingVerified:false});
}
