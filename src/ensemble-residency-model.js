export const BPM=108,BEAT=60/BPM,ROOM_BEATS=16;
export const CHAIRS={
 flute:{name:'长笛',range:[60,86],color:'#a0e8d1',type:'sine',mix:.14},
 oboe:{name:'双簧管',range:[58,85],color:'#ffce9a',type:'triangle',mix:.31},
 viola:{name:'中提琴',range:[52,81],color:'#d2b9f2',type:'triangle',mix:.16},
 cello:{name:'大提琴',range:[41,63],color:'#b5cafa',type:'sine',mix:.33},
};
export const CHAIR_IDS=Object.freeze(Object.keys(CHAIRS));
export const LEVELS=Object.freeze([25,38,50,62,76]);
export const CUES=Object.freeze([0,.5,1,1.5,2,2.5,3,3.5]);
const notes=src=>Object.freeze(src.map(([at,midi,dur])=>Object.freeze({at,midi,dur})));
function scene(id,title,stage,offset,melody,anchor,bed,entry,clear,latest){
 return Object.freeze({id,title,stage,offset,melody:notes(melody),anchor:notes(anchor),bed:notes(bed),entry:Object.freeze(entry),clear,latest});
}
export const ROOMS=Object.freeze([
 scene('reading','签到：留出领奏入口','立谱前厅',0,
  [[1.5,74,.5],[2,76,1],[3,77,1],[4,81,1],[5,79,1],[6,76,1.5],[8,74,1],[9,71,.5],[9.5,69,.5],[10,65,1],[11,69,1],[12,74,1.5],[13.5,76,.5],[14,74,2]],
  [[0,50,2],[2,57,2],[4,53,2],[6,48,2],[8,50,2],[10,55,2],[12,57,2],[14,50,2]],
  [[4,65,1.5],[6,64,1.5],[8,65,1.5],[10,62,1.25],[12,64,1.5],[14,65,1.5]],
  [0,2,4,6],4,6),
 scene('arrange','合排：把主题交给另一席','配器排练厅',16,
  [[1,72,.5],[1.5,74,1],[2.5,76,.5],[3,79,1],[4,77,1.5],[5.5,74,.5],[6,72,1.5],[8,71,1],[9,72,1],[10,74,1],[11,76,1],[12,77,2],[14,76,.5],[14.5,72,1.5]],
  [[0,48,2],[2,55,2],[4,50,2],[6,57,2],[8,43,2],[10,50,2],[12,53,2],[14,48,2]],
  [[0,60,1.25],[2,64,1],[4,62,1],[5.5,65,1],[8,62,1.5],[10,65,1],[12,64,1],[14,60,1.5]],
  [0,2,4,5.5,8],4,5.5),
 scene('return','返场：新音区、新入口','返场厅',32,
  [[.5,60,.5],[1,62,.5],[1.5,65,1],[2.5,64,.5],[3,58,1],[4,60,2],[6,62,.5],[6.5,65,1.5],[8,67,1],[9,65,.5],[9.5,62,.5],[10,60,1],[11,58,1],[12,60,1.5],[13.5,62,.5],[14,60,2]],
  [[0,43,2],[2,50,2],[4,48,2],[6,53,2],[8,55,2],[10,50,2],[12,46,2],[14,48,2]],
  [[0,62,.75],[1,65,.75],[2,60,.75],[3,62,1.5],[5,64,1],[6.5,65,1],[8,67,1],[10,62,1],[12,65,1.5],[14,64,1.5]],
  [0,1,2,3,5,6.5,8],3,5),
]);
export function initial(){
 return ROOMS.map((r,i)=>({cue:null,lead:i===0?'flute':'',bed:i===0?'viola':'',inAt:i===0?4:0,weight:i===0?38:76}));
}
export function normalize(values){
 return initial().map((d,i)=>{
  const a=values?.[i],r=ROOMS[i];
  return {...d,cue:CUES.includes(a?.cue)?a.cue:null,...(i===0?{}:{
   lead:CHAIR_IDS.includes(a?.lead)?a.lead:'',
   bed:CHAIR_IDS.includes(a?.bed)?a.bed:'',
   inAt:r.entry.includes(a?.inAt)?a.inAt:d.inAt,
   weight:LEVELS.includes(a?.weight)?a.weight:d.weight,
  })};
 });
}
function fits(id,line){
 const range=CHAIRS[id]?.range;
 return !!range&&line.every(n=>n.midi>=range[0]&&n.midi<=range[1]);
}
// This projection is shared by the written score, projected rail, and audio scheduler.
export function backingAttacks(r,d){
 return r.bed.map(n=>({...n,status:n.at<d.inAt?'skipped':Object.hasOwn(CHAIRS,d.bed)?'sounding':'unassigned'}));
}
export function check(i,choices){
 const run=normalize(choices),d=run[i],r=ROOMS[i],prev=run[i-1];
 const cue=d.cue===r.melody[0].at;
 const lead=fits(d.lead,r.melody)&&d.lead!=='cello'&&(i===0||d.lead!==prev.lead);
 const body=r.bed.filter(n=>n.at>=d.inAt);
 const bed=body.length>=3&&d.bed!==d.lead&&d.bed!=='cello'&&fits(d.bed,body);
 const inAt=body[0]?.at===d.inAt&&d.inAt>=r.clear&&d.inAt<=r.latest;
 const balance=d.weight>=30&&d.weight<=56;
 return {cue,lead,bed,inAt,balance,firstActual:body[0]?.at??null,pass:cue&&(i===0||(lead&&bed&&inAt&&balance))};
}
export function unlocked(choices,confirmed=[false,false,false]){
 let n=0;
 for(const i of ROOMS.keys()){
  if(!confirmed[i]||!check(i,choices).pass)break;
  n++;
 }
 return n;
}
export function performance(choices,selection='all'){
 const plans=normalize(choices),events=[];
 const start=selection==='all'?0:ROOMS[selection].offset;
 for(const [i,r] of ROOMS.entries()){
  if(selection!=='all'&&i!==selection)continue;
  const d=plans[i],k=r.offset;
  const add=(line,id,role,gain)=>{
   if(!CHAIRS[id])return;
   for(const n of line){
    const delta=n.at+k,chair=CHAIRS[id];
    events.push({...n,role,chair:id,room:i,absolute:delta,time:(delta-start)*BEAT,length:n.dur*BEAT,
     gain,hz:440*2**((n.midi-69)/12),type:chair.type,mix:chair.mix,
     unsupported:n.midi<chair.range[0]||n.midi>chair.range[1]});
   }
  };
  add(r.anchor,'cello','anchor',.092);add(r.melody,d.lead,'lead',.205);
  // A desk with both jobs is still audible in a draft, but the independent checks reject it.
  add(backingAttacks(r,d).filter(n=>n.status==='sounding'),d.bed,'bed',.205*d.weight/100);
  if(d.cue!==null){const absolute=k+d.cue;events.push({at:d.cue,midi:84,dur:.10,role:'cue',chair:'signal',room:i,absolute,time:(absolute-start)*BEAT,length:.10*BEAT,gain:.037,hz:440*2**((84-69)/12),type:'sine',mix:0,unsupported:false});}
 }
 return {start,beat:BEAT,duration:(selection==='all'?48:ROOM_BEATS)*BEAT,
  events:events.sort((a,b)=>a.absolute-b.absolute||a.role.localeCompare(b.role))};
}
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const pitch=n=>NAMES[n%12]+(Math.floor(n/12)-1);
export function beatLabel(at){
 const bar=Math.floor(at/4)+1,v=at%4;
 return '第 '+bar+' 小节 · '+(Math.floor(v)+1)+(v%1===.5?' 拍后半':' 拍');
}
