// Original local rehearsal constraints, not a merit score, course standard,
// or real venue acoustics. A reflected path belongs to its original note.
const STATIONS=['dry','hall'],PARTS=['upper','lower'];
const SCOPES=['full','control','direct','fixed'];
const WINDOWS=['exchange','pause'],DIRECTIONS=['louder','softer','clears-reflection'];
const CHOICES={timingMs:[-65,-45,-25,0,25,45,65,85],levels:[40,50,60,70,80,90],
 gateMs:[60,75,85,90,110,130,140,165,190,210,250,290,330]};
const traces=new WeakMap(),playable=new WeakMap(),receipts=new WeakMap();
const deep=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const v of Object.values(value))deep(v);
  Object.freeze(value);
 }
 return value;
};
function make(id,title,meter,durationMs,source,target,paths,bands,direction){
 const notes=source.map(([id,part,midi,atMs,durationMs,level])=>({id,part,midi,atMs,durationMs,level}));
 const [timingNote,previousNote,accentNote,compareNote,gateNote,downbeatNote,pauseStartMs]=target;
 const downbeatMs=notes.find(n=>n.id===downbeatNote).atMs;
 const anchors={timingNote,previousNote,accentNote,compareNote,gateNote,downbeatNote,pauseStartMs,downbeatMs};
 const stations=[{id:'dry',title:'近席干声间',reflections:[]},{id:'hall',title:'木壁回声间',
  reflections:paths.map(([delayMs,factor],i)=>({id:i?'long':'short',delayMs,factor}))}];
 return {id,title,meter,durationMs,notes,anchors,stations,bands,direction};
}
const CASES={
 guide:make('guide','第一张排练谱 · 把回应递出去','4/4',2740,[
  ['n1','upper',60,0,270,58],['n2','upper',64,440,250,56],['n3','upper',67,880,260,60],
  ['n4','lower',62,880,300,50],['n5','upper',65,1320,320,56],['n6','lower',69,1760,270,57],
  ['n7','upper',64,2200,250,55],
 ],['n3','n2','n4','n3','n5','n6',1640],[[65,.32],[190,.16]],
 {dry:{timing:[25,45],level:[70,80],gate:[210,290]},hall:{timing:[45,65],level:[70,80],gate:[90,130]}},'louder'),
 transfer:make('transfer','换谱 · 为较低声部留下空间','3/4',2430,[
  ['x1','lower',55,0,310,59],['x2','lower',58,500,240,61],['x3','lower',60,1000,270,70],
  ['x4','upper',65,1000,225,65],['x5','lower',57,1200,210,58],['x6','upper',69,1500,300,55],
  ['x7','lower',55,1950,240,56],
 ],['x2','x1','x4','x3','x5','x6',1410],[[48,.30],[125,.18]],
 {dry:{timing:[-45,-25],level:[50,60],gate:[140,190]},hall:{timing:[-65,-45],level:[50,60],gate:[60,85]}},'softer'),
};
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;
const byNote=(s,id)=>s.notes.find(n=>n.id===id);
const copyBands=b=>Object.fromEntries(STATIONS.map(id=>[id,Object.fromEntries(
 Object.entries(b[id]).map(([k,a])=>[k,[...a]]))]));
export function getStudy(id){
 const s=find(id);
 return s?{id:s.id,title:s.title,meter:s.meter,durationMs:s.durationMs,notes:s.notes.map(n=>({...n})),
  stations:s.stations.map(r=>({...r,reflections:r.reflections.map(e=>({...e}))})),anchors:{...s.anchors},
  choices:{timingMs:[...CHOICES.timingMs],levels:[...CHOICES.levels],gateMs:[...CHOICES.gateMs]},
  parts:[...PARTS],windows:[...WINDOWS],directions:[...DIRECTIONS],
  guideBands:id==='guide'?copyBands(s.bands):null,
  syntheticOnly:true,artisticMeritAssessed:false}:null;
}
const blankReason=()=>({note:null,part:null,window:null,direction:null});
const blank=id=>({id,timing:{note:null,deltaMs:null},accent:{note:null,level:null},
 gate:{note:null,durationMs:null},rationale:blankReason()});
export function emptyDraft(id){
 if(!find(id))return null;
 const d={study:id,stations:STATIONS.map(blank)};
 revisions(d,d);
 return d;
}
const audioField={timing:'deltaMs',accent:'level',gate:'durationMs'};
const options={timing:CHOICES.timingMs,accent:CHOICES.levels,gate:CHOICES.gateMs};
function isEditable(s,n,kind){
 return !!n&&n.atMs<s.anchors.downbeatMs&&(kind!=='timing'||n.atMs!==s.notes[0].atMs);
}
function readEdit(s,kind,raw){
 const f=audioField[kind];
 return isEditable(s,byNote(s,raw?.note),kind)&&options[kind].includes(raw?.[f])
  ?{note:raw.note,[f]:raw[f]}:{note:null,[f]:null};
}
function readReason(s,raw){
 return {note:byNote(s,raw?.note)?.id??null,part:PARTS.includes(raw?.part)?raw.part:null,
  window:WINDOWS.includes(raw?.window)?raw.window:null,direction:DIRECTIONS.includes(raw?.direction)?raw.direction:null};
}
function read(s,draft){
 const out={study:s.id,stations:STATIONS.map(blank)};
 if(draft?.study!==s.id||!Array.isArray(draft.stations)||draft.stations.length!==STATIONS.length)return out;
 out.stations=out.stations.map((expected,i)=>{
  const row=draft.stations[i];
  if(row?.id!==expected.id)return expected;
  return {id:expected.id,timing:readEdit(s,'timing',row.timing),accent:readEdit(s,'accent',row.accent),
   gate:readEdit(s,'gate',row.gate),rationale:readReason(s,row.rationale)};
 });
 return out;
}
const signed=row=>JSON.stringify([row.timing,row.accent,row.gate]);
function revisionSet(d,prior){
 return Object.fromEntries(d.stations.map(row=>{
  const key=signed(row),same=prior?.[row.id]?.key===key;
  return [row.id,{key,stamp:same?prior[row.id].stamp:{}}];
 }));
}
function revisions(source,normalized){
 if(!source||typeof source!=='object'||source.study!==normalized.study)return revisionSet(normalized);
 const next=revisionSet(normalized,traces.get(source));
 traces.set(source,next);
 return next;
}
export function update(id,draft,action){
 const s=find(id);
 if(!s)return null;
 const out=read(s,draft),before=revisions(draft,out),{station,kind,note,value}=action??{};
 const row=out.stations.find(t=>t.id===station);
 if(row&&kind==='rationale'&&(value===null||value&&typeof value==='object'))row.rationale=readReason(s,value);
 else if(row&&Object.hasOwn(audioField,kind)){
  const f=audioField[kind];
  if(value===null)row[kind]={note:null,[f]:null};
  else if(isEditable(s,byNote(s,note),kind)&&options[kind].includes(value))row[kind]={note,[f]:value};
 }
 traces.set(out,revisionSet(out,before));
 return out;
}

const written=row=>Object.hasOwn(row,'timing')&&['timing','accent','gate'].every(k=>row[k].note!==null);
function realizedNotes(s,row,room,scope){
 const controlled=scope==='control'?(room==='dry'?'accent':'gate'):null,fixed=scope==='fixed';
 return s.notes.map(n=>{
  const atMs=n.atMs+(!fixed&&row.timing.note===n.id?row.timing.deltaMs:0);
  const level=!fixed&&controlled!=='accent'&&row.accent.note===n.id?row.accent.level:n.level;
  const durationMs=!fixed&&controlled!=='gate'&&row.gate.note===n.id?row.gate.durationMs:n.durationMs;
  return {...n,atMs,durationMs,endMs:atMs+durationMs,level};
 });
}
function route(notes,room,scope){
 const reflections=scope==='direct'?[]:room.reflections;
 return notes.flatMap(n=>{
  const event=(voice,reflector,delayMs,factor)=>({
   id:n.id+'-'+(reflector??'direct'),noteId:n.id,part:n.part,midi:n.midi,voice,
   atMs:n.atMs+delayMs,durationMs:n.durationMs,gain:n.level/500*factor,delayMs,reflector,
  });
  return [event('direct',null,0,1),...reflections.map(t=>event('reflection',t.id,t.delayMs,t.factor))];
 }).sort((a,b)=>a.atMs-b.atMs);
}
const eventEnd=e=>e.atMs+e.durationMs;
function metrics(s,notes,events){
 const a=s.anchors,get=id=>notes.find(n=>n.id===id),target=get(a.timingNote),previous=get(a.previousNote);
 const marked=get(a.accentNote),other=get(a.compareNote),gate=get(a.gateNote),first=notes[0],next=get(a.downbeatNote);
 const overlapStartMs=Math.max(marked.atMs,other.atMs),overlapEndMs=Math.min(marked.endMs,other.endMs);
 const occupied=events.filter(e=>e.gain>0&&e.atMs<a.downbeatMs&&eventEnd(e)>a.pauseStartMs)
  .map(e=>({eventId:e.id,noteId:e.noteId,voice:e.voice,reflector:e.reflector,startMs:e.atMs,endMs:eventEnd(e)}));
 const ends=events.filter(e=>e.noteId===gate.id&&e.voice==='reflection').map(eventEnd);
 return {firstAtMs:first.atMs,downbeatMs:next.atMs,
  timing:{note:target.id,previousNote:previous.id,expectedAtMs:byNote(s,target.id).atMs,atMs:target.atMs,
   deltaMs:target.atMs-byNote(s,target.id).atMs,spacingMs:target.atMs-previous.atMs},
  accent:{note:marked.id,compareNote:other.id,level:marked.level,compareLevel:other.level,
   deltaLevel:marked.level-other.level,overlapStartMs,overlapEndMs},
  pause:{startMs:a.pauseStartMs,endMs:a.downbeatMs,dryClear:!occupied.some(p=>p.voice==='direct'),
   soundedClear:occupied.length===0,directGateEndMs:gate.endMs,
   reflectedGateEndMs:ends.length?Math.max(...ends):null,occupied}};
}
function makePlan(s,row,scope){
 const room=s.stations.find(r=>r.id===row.id),notes=realizedNotes(s,row,room.id,scope),events=route(notes,room,scope);
 return {id:s.id,station:room.id,scope,durationMs:s.durationMs,complete:scope==='fixed'||written(row),
  notes,events,metrics:metrics(s,notes,events)};
}
export function auditionPlan(id,station,draft,{scope='full'}={}){
 const s=find(id);
 if(!s||!SCOPES.includes(scope)||!STATIONS.includes(station))return null;
 const d=read(s,draft),current=revisions(draft,d),row=d.stations.find(r=>r.id===station);
 const plan=deep(makePlan(s,row,scope));
 if(plan.complete&&(scope==='full'||scope==='control'))
  playable.set(plan,{id,station,scope,stamp:current[station].stamp});
 return plan;
}
export function recordAudition(plan,completed){
 const profile=playable.get(plan);
 if(completed!==true||!profile)return null;
 const receipt=Object.freeze({});
 receipts.set(receipt,profile);
 return receipt;
}
function currentReceipt(proof,id,station,scope,stamp){
 const got=receipts.get(proof);
 return !!got&&got.id===id&&got.station===station&&got.scope===scope&&got.stamp===stamp;
}
const between=(n,band)=>n>=band[0]&&n<=band[1];
function matchReason(r,n,w,d){return r.note===n.id&&r.part===n.part&&r.window===w&&r.direction===d;}
function check(s,row,proof,stamp){
 const plan=makePlan(s,row,'full'),control=makePlan(s,row,'control'),m=plan.metrics,c=control.metrics;
 const {timingNote,accentNote,gateNote}=s.anchors, bands=s.bands[row.id],complete=written(row);
 const timingPass=row.timing.note===timingNote&&between(m.timing.deltaMs,bands.timing)&&
  m.firstAtMs===s.notes[0].atMs&&m.downbeatMs===s.anchors.downbeatMs;
 const relative=m.accent.deltaLevel,overlap=m.accent.overlapEndMs>m.accent.overlapStartMs;
 const directed=s.direction==='louder'?relative>0:relative<0;
 const accentPass=row.accent.note===accentNote&&between(m.accent.level,bands.level)&&overlap&&directed;
 const gatePass=row.gate.note===gateNote&&between(row.gate.durationMs,bands.gate);
 const pausePass=m.pause.soundedClear;
 let comparisonPass,rationalePass;
 if(row.id==='dry'){
  comparisonPass=row.accent.note===accentNote&&overlap&&directed&&m.accent.level!==c.accent.level&&
   m.accent.compareLevel===c.accent.compareLevel&&
   (s.direction==='louder'?relative>c.accent.deltaLevel:relative<c.accent.deltaLevel);
  rationalePass=comparisonPass&&matchReason(row.rationale,byNote(s,accentNote),'exchange',s.direction);
 }else{
  comparisonPass=row.gate.note===gateNote&&pausePass&&c.pause.dryClear&&
   m.pause.directGateEndMs<c.pause.directGateEndMs&&c.pause.occupied.some(p=>p.noteId===gateNote&&p.voice==='reflection')&&
   m.pause.reflectedGateEndMs<=m.pause.startMs&&m.pause.reflectedGateEndMs<c.pause.reflectedGateEndMs;
  rationalePass=comparisonPass&&matchReason(row.rationale,byNote(s,gateNote),'pause','clears-reflection');
 }
 const fullHeard=currentReceipt(proof?.full,s.id,row.id,'full',stamp);
 const controlHeard=currentReceipt(proof?.control,s.id,row.id,'control',stamp);
 const heardPass=fullHeard&&controlHeard;
 return {id:row.id,complete,pass:complete&&timingPass&&accentPass&&gatePass&&pausePass&&rationalePass&&heardPass,
  timingPass,accentPass,gatePass,pausePass,comparisonPass,rationalePass,fullHeard,controlHeard,heardPass,
  metrics:m,controlMetrics:c};
}
export function grade(id,draft,proofs={}){
 const s=find(id);
 if(!s)return null;
 const d=read(s,draft),current=revisions(draft,d);
 const stations=d.stations.map(r=>check(s,r,proofs?.[r.id],current[r.id].stamp));
 return {id,complete:stations.every(r=>r.complete),pass:stations.every(r=>r.pass),stations};
}
