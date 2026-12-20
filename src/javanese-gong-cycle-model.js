// M341: original synthetic timing grids for a limited colotomic listening exercise.
// Context/course and documented structural roles are sourced separately from the authored grids.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const source={
  course:'MUS 311H',
  context:'https://manoa.hawaii.edu/music/about-us/ensembles/gamelan/',
  program:'https://music.washington.edu/events/2026-05-21/ethnomusicology-visiting-artist-concert-heri-purwanto',
  note:'UH Mānoa 的课程提供合奏与周期分层的语境，UW 节目单提供 16／32 拍个例和乐器分工。此处只有原创教学格与中性合成音，不是转录、爪哇锣音色或调律复原，也不代表所有作品。'
};
const versions=[{id:'a',label:'版本 A'},{id:'b',label:'版本 B'}];
const basisOptions=[
  {id:'source-stamp',label:'回接源号签'},
  {id:'count-gap',label:'按空白时长推算'},
  {id:'react-fast',label:'按我点击的快慢'}
];
function study(id,title,brief,beats,tickMs,interiorBeat,lastHeardBeat,resumeBeat,pauseMs,sourceLabel){
  return {id,title,brief,beats,tickMs,versions,question:{interiorBeat},
    evidence:{lastHeardBeat,resumeBeat,pauseMs,sourceLabel},
    nextEntry:{unwrappedBeat:beats+1,localBeat:1,kind:'projected'},basisOptions,source};
}
const cases=freeze({
  guide:study('guide','导练 · 一轮十六拍','听两版，找出能把内部分句与整轮终止分开的版本。局部断音后，依回接号签写出接回的源拍；再独立推定下一轮的第1拍。',16,200,8,6,8,720,'16 拍练习 · 断片回接号签'),
  transfer:study('transfer','迁移 · 一轮三十二拍','两版的脉冲、分句标记和终锣数量相同。比较第24拍和周期终点上的角色；失听的源拍不按空白时长补造。',32,150,24,20,24,900,'32 拍练习 · 断片回接号签')
});
// Internal fixture; the public study metadata does not mark either version as correct.
const authored=freeze({
  guide:{markers:[4,8,12],terminal:16,valid:'a'},
  transfer:{markers:[8,16,24],terminal:32,valid:'b'}
});
const voices=freeze({
  pulse:{hz:392,gain:.028,length:44,attackMs:5,releaseMs:16},
  marker:{hz:660,gain:.1,length:116,attackMs:7,releaseMs:34},
  gong:{hz:147,gain:.12,length:148,attackMs:12,releaseMs:62}
});
const leadMs=80,tailMs=120,samplesPerMs=48;
const own=(value,key)=>Object.hasOwn(value,key);
export const getStudy=id=>typeof id==='string'&&own(cases,id)?cases[id]:null;
const known=(options,id)=>typeof id==='string'&&options.some(option=>option.id===id);
const beatOK=(value,max)=>Number.isSafeInteger(value)&&value>=1&&value<=max;
const fields=['version','markerBeat','gongBeat','pickupBeat','nextBeat','basis'];
const exact=(value,keys)=>value!==null&&typeof value==='object'&&
  (Object.getPrototypeOf(value)===null||Object.getPrototypeOf(value)===Object.prototype)&&
  Reflect.ownKeys(value).length===keys.length&&keys.every(key=>own(Object.getOwnPropertyDescriptor(value,key)??{},'value'));
function fieldOK(s,name,value){
  if(value===null)return true;
  if(name==='version')return known(s.versions,value);
  if(name==='basis')return known(s.basisOptions,value);
  return beatOK(value,name==='nextBeat'?s.beats+1:s.beats);
}
const valid=(s,d)=>s&&exact(d,['caseId',...fields])&&d.caseId===s.id&&fields.every(key=>fieldOK(s,key,d[key]));
export function emptyDraft(id){
  return getStudy(id)?freeze({caseId:id,version:null,markerBeat:null,gongBeat:null,pickupBeat:null,nextBeat:null,basis:null}):null;
}
export function update(id,d,action){
  const s=getStudy(id);
  if(!valid(s,d)||!exact(action,['type','value'])||!fields.includes(action.type)||!fieldOK(s,action.type,action.value))return null;
  return freeze({...d,[action.type]:action.value});
}
function roleAt(s,version,beat){
  const pattern=authored[s.id];
  if(beat===s.question.interiorBeat)return version===pattern.valid?'marker':'gong';
  if(beat===pattern.terminal)return version===pattern.valid?'gong':'marker';
  return pattern.markers.includes(beat)?'marker':null;
}
export function grade(id,d){
  const s=getStudy(id);
  if(!valid(s,d))return null;
  const complete=fields.every(key=>d[key]!==null);
  const phase=d.version!==null&&roleAt(s,d.version,s.question.interiorBeat)==='marker'&&roleAt(s,d.version,s.beats)==='gong';
  const marker=d.version!==null&&d.markerBeat===s.question.interiorBeat&&roleAt(s,d.version,d.markerBeat)==='marker';
  const terminal=d.version!==null&&d.gongBeat===s.beats&&roleAt(s,d.version,d.gongBeat)==='gong';
  const pickup=d.pickupBeat===s.evidence.resumeBeat;
  const nextCycle=d.nextBeat===s.nextEntry.unwrappedBeat;
  const evidence=d.basis==='source-stamp';
  return freeze({complete,phase,marker,terminal,pickup,nextCycle,evidence,
    passed:complete&&phase&&marker&&terminal&&pickup&&nextCycle&&evidence});
}
function event(role,beat,atMs){
  const {hz,gain,length,attackMs,releaseMs}=voices[role],endMs=atMs+length;
  return {id:role+'-'+beat,role,beat,atMs,endMs,startSample:atMs*samplesPerMs,endSample:endMs*samplesPerMs,
    hz,gain,attackMs,releaseMs,wave:'sine'};
}
export function auditionPlan(id,version,scope='full'){
  const s=getStudy(id);
  if(!s||!known(s.versions,version)||!['full','return'].includes(scope))return null;
  const {beats,tickMs,evidence}=s;
  const pause=scope==='return'?{
    startMs:leadMs+evidence.lastHeardBeat*tickMs,
    endMs:leadMs+evidence.lastHeardBeat*tickMs+evidence.pauseMs,
    lastHeardBeat:evidence.lastHeardBeat,resumeBeat:evidence.resumeBeat
  }:null;
  const events=[];
  let finalOnset=0;
  for(let beat=1;beat<=beats;beat++){
    if(pause&&beat>pause.lastHeardBeat&&beat<pause.resumeBeat)continue;
    const atMs=pause&&beat>=pause.resumeBeat?pause.endMs+(beat-pause.resumeBeat)*tickMs:leadMs+(beat-1)*tickMs;
    events.push(event('pulse',beat,atMs));
    const role=roleAt(s,version,beat);
    if(role)events.push(event(role,beat,atMs));
    finalOnset=atMs;
  }
  const durationMs=finalOnset+tickMs+tailMs;
  return freeze({caseId:id,version,scope,beats,tickMs,durationMs,durationSamples:durationMs*samplesPerMs,pause,events});
}
