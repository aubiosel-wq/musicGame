// Original teaching packets: this Web Audio-style schedule is not a DAW file,
// a real school lab connection, or evidence about any student's learning.
const makeIds=rows=>Object.freeze(rows.map(([id,label])=>Object.freeze({id,label})));
const tracks=makeIds([['pulse','拍点与接缝'],['backing','伴奏'],['answer','参考声音'],['score','参考谱']]);
const stations=makeIds([['teacher','教师示范台'],['learner','学生练习台']]);
const trackIds=tracks.map(x=>x.id),stationIds=stations.map(x=>x.id);
const seamOptions=Object.freeze(['next','both','none']);
const ints=(a,b)=>Object.freeze(Array.from({length:b-a+1},(_,i)=>a+i));
const region=(startTick,endTick)=>Object.freeze({startTick,endTick});
const study=(id,title,meter,tickMs,sourceTicks,loopTicks,starts,ends,pickup,tail)=>Object.freeze({
 id,title,meter,tickMs,sourceTicks,loopTicks,starts,ends,pickup,tail,seamOptions,stations,tracks,
});
const guide=study('guide','窗口的第一声','4/4',250,20,16,ints(0,4),ints(16,20),region(3,4),region(15,17));
const transfer=study('transfer','晚课的两枚弱起','6/8',210,16,12,ints(0,3),ints(12,15),region(2,4),region(11,13));
const ledger=rows=>Object.freeze(rows.map(Object.freeze));
const sources=Object.freeze({
 guide:Object.freeze({beatTicks:2,anchor:4,answer:ledger([[3,4,63],[4,6,60],[8,10,67],[13,14,65],[15,17,60]]),
  backing:ledger([[4,8,48],[8,12,55],[12,15,53],[15,17,48]])}),
 transfer:Object.freeze({beatTicks:3,anchor:4,answer:ledger([[2,3,62],[3,4,65],[4,7,69],[9,10,67],[11,13,62]]),
  backing:ledger([[4,7,50],[7,10,57],[10,13,50]])}),
});
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const validCut=(s,c)=>exact(c,['startTick','endTick'])&&s.starts.includes(c.startTick)&&s.ends.includes(c.endTick)&&c.startTick<c.endTick;
const validSeam=x=>x===null||seamOptions.includes(x);
function validRoutes(xs){
 if(!Array.isArray(xs)||xs.length>trackIds.length)return false;
 const seen=new Set();
 for(const x of xs){if(!trackIds.includes(x)||seen.has(x))return false;seen.add(x);}
 return true;
}
const validDraft=(s,d)=>exact(d,['cut','seam','matrix'])&&(d.cut===null||validCut(s,d.cut))&&validSeam(d.seam)&&
 exact(d.matrix,stationIds)&&stationIds.every(k=>validRoutes(d.matrix[k]));
const fixed=(cut,seam,matrix)=>Object.freeze({
 cut:cut&&Object.freeze({...cut}),seam,matrix:Object.freeze(Object.fromEntries(stationIds.map(st=>[st,Object.freeze(trackIds.filter(t=>matrix[st].includes(t)))]))),
});
export function getStudy(id){return id==='guide'?guide:id==='transfer'?transfer:null;}
export function emptyDraft(id){return getStudy(id)?fixed(null,null,{teacher:[],learner:[]}):null;}
export function update(id,draft,action){
 const s=getStudy(id);
 if(!s||!validDraft(s,draft))return null;
 if(action?.type==='cut'&&exact(action,['type','startTick','endTick'])){
  const {startTick,endTick}=action,next={startTick,endTick};
  if(startTick===null&&endTick===null)return fixed(null,draft.seam,draft.matrix);
  return validCut(s,next)?fixed(next,draft.seam,draft.matrix):null;
 }
 if(action?.type==='seam'&&exact(action,['type','value'])&&validSeam(action.value))return fixed(draft.cut,action.value,draft.matrix);
 if(action?.type==='route'&&exact(action,['type','station','track','enabled'])&&stationIds.includes(action.station)&&trackIds.includes(action.track)&&typeof action.enabled==='boolean'){
  const active=new Set(draft.matrix[action.station]);
  if(action.enabled)active.add(action.track);else active.delete(action.track);
  return fixed(draft.cut,draft.seam,{...draft.matrix,[action.station]:[...active]});
 }
 return null;
}
const contains=(cut,part)=>!!cut&&cut.startTick<=part.startTick&&cut.endTick>=part.endTick;
export function grade(id,draft){
 const s=getStudy(id);
 if(!s||!validDraft(s,draft))return null;
 const has=(st,t)=>draft.matrix[st].includes(t);
 const length=!!draft.cut&&draft.cut.endTick-draft.cut.startTick===s.loopTicks;
 const pickup=contains(draft.cut,s.pickup),tail=contains(draft.cut,s.tail),seam=draft.seam==='next';
 const teacherAudio=['pulse','backing','answer'].every(t=>has('teacher',t)),teacherScore=has('teacher','score');
 const learnerAudio=['pulse','backing'].every(t=>has('learner',t))&&!has('learner','answer'),learnerScore=!has('learner','score');
 return Object.freeze({length,pickup,tail,seam,teacherAudio,teacherScore,learnerAudio,learnerScore,
  passed:length&&pickup&&tail&&seam&&teacherAudio&&teacherScore&&learnerAudio&&learnerScore});
}

const sound=Object.freeze({
 pulse:Object.freeze({midi:81,gain:.033,wave:'sine',durationMs:35}),seam:Object.freeze({midi:84,gain:.07,wave:'sine',durationMs:55}),
 backing:Object.freeze({gain:.09,wave:'sine'}),answer:Object.freeze({gain:.16,wave:'triangle'}),
});
const freq=midi=>440*2**((midi-69)/12);
function clip(rows,lo,hi){
 return rows.flatMap(([sourceStartTick,sourceEndTick,midi],index)=>{
  const start=Math.max(lo,sourceStartTick),end=Math.min(hi,sourceEndTick);
  if(end<=start)return [];
  return [{id:String(index),atTick:start-lo,ticks:end-start,midi,sourceStartTick,sourceEndTick,trimStart:start>sourceStartTick,trimEnd:end<sourceEndTick}];
 });
}
export function auditionPlan(id,draft,station){
 const s=getStudy(id);
 if(!s||!stationIds.includes(station)||!validDraft(s,draft)||!draft.cut)return null;
 const source=sources[id],routes=draft.matrix[station],has=t=>routes.includes(t);
 const {startTick:lo,endTick:hi}=draft.cut,loopTicks=hi-lo,tickMs=s.tickMs,loopMs=loopTicks*tickMs;
 const durationMs=loopMs*2+100,events=[];
 const notes={answer:clip(source.answer,lo,hi),backing:clip(source.backing,lo,hi)};
 const scoreEvents=has('score')?notes.answer.map(n=>Object.freeze({...n,id:'score:'+n.id})):[];
 function add(role,track,cycle,atTick,midi,ms,key,src=null){
  const startMs=atTick*tickMs;
  events.push(Object.freeze({id:key,track,role,cycle,atTick,startMs,endMs:startMs+ms,durationMs:ms,midi,hz:freq(midi),
   gain:sound[role].gain,wave:sound[role].wave,sourceStartTick:src?.sourceStartTick??null,sourceEndTick:src?.sourceEndTick??null,
   trimStart:src?.trimStart??false,trimEnd:src?.trimEnd??false}));
 }
 for(let cycle=0;cycle<2;cycle++){
  const base=cycle*loopTicks;
  if(has('pulse')){
   for(let t=lo;t<hi;t++)if((t-source.anchor)%source.beatTicks===0){
    add('pulse','pulse',cycle,base+t-lo,sound.pulse.midi,sound.pulse.durationMs,'pulse:'+cycle+':'+t);
   }
   if(draft.seam==='next'||draft.seam==='both')add('seam','pulse',cycle,base,sound.seam.midi,sound.seam.durationMs,'seam:'+cycle+':in');
   if(draft.seam==='both'&&cycle===0)add('seam','pulse',cycle,base+loopTicks,sound.seam.midi,sound.seam.durationMs,'seam:'+cycle+':out');
  }
  for(const key of ['backing','answer'])if(has(key))for(const n of notes[key]){
   add(key,key,cycle,base+n.atTick,n.midi,n.ticks*tickMs,key+':'+cycle+':'+n.id,n);
  }
 }
 events.sort((a,b)=>a.atTick-b.atTick||a.id.localeCompare(b.id,'en'));
 return Object.freeze({id,station,loopTicks,tickMs,loopMs,durationMs,events:Object.freeze(events),scoreEvents:Object.freeze(scoreEvents)});
}
