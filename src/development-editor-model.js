const f=Object.freeze;
const clip=(arr)=>f(arr.map(([at,length,pitch])=>f({at,length,pitch})));
export const PITCHES=f(Array.from({length:25},(_,i)=>i+55));
const types=[
 {id:'guide', name:'钟塔排练', tempo:99, tonic:60, meter:4, theme:[[0,2,60],[3,1,64],[4,2,62],[7,1,67]], answer:[[0,2,67],[2,2,65],[4,2,64],[6,2,62]], transpose:[2,5], close:[60,64,67]},
 {id:'transfer', name:'折桥委约', tempo:113, tonic:62, meter:4, theme:[[0,1,62],[1,2,65],[4,1,69],[6,2,64]], answer:[[0,2,69],[2,2,67],[4,2,65],[6,2,64]], transpose:[-3,3], close:[62,65,69]},
];
export const BRIEFS=f(Object.fromEntries(types.map(p=>[p.id,f({...p,theme:clip(p.theme),answer:clip(p.answer),transpose:f(p.transpose),close:f(p.close)})])));
export const ORDERS=f(['shift-first','stretch-first']);
export const BARS=8;
export const EDITABLE=f([2,3,4,5,6,7]);
export const pitchesName=p=>Number.isInteger(p)?['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][p%12]+(Math.floor(p/12)-1):'休止';
export function blankDraft(){return Array(BARS).fill(null).map(()=>[]);}
const isEvent=e=>e&&Number.isInteger(e.at)&&e.at>=0&&e.at<8&&(e.length===1||e.length===2||e.length===4)&&e.at+e.length<=8&&PITCHES.includes(e.pitch);
export function setNote(draft,bar,at,note){
 if(!EDITABLE.includes(bar)||!(note===null?Number.isInteger(at)&&at>=0&&at<8:note.at===at&&isEvent(note)))return draft;
 return draft.map((notes,i)=>i!==bar?notes:[...notes.filter(e=>e.at!==at),...(note?[{at:note.at,length:note.length,pitch:note.pitch}]:[])].sort((a,b)=>a.at-b.at));
}
const equal=(a,b)=>a.length===b.length&&a.every((value,i)=>value===b[i]);
const intervals=notes=>notes.slice(1).map((e,i)=>e.pitch-notes[i].pitch);
export function gradeScore(brief,draft,order) {
 if(!Array.isArray(draft)||draft.length!==BARS||!ORDERS.includes(order))return {pass:false,legal:false,first:null,second:null,return:null,finish:null};
 const legal=draft.every((bar,i)=>Array.isArray(bar)&&(EDITABLE.includes(i)||bar.length===0)&&bar.every((e,j)=>isEvent(e)&&(!j||bar[j-1].at+bar[j-1].length<=e.at)));
 if(!legal)return {pass:false,legal:false,first:null,second:null,return:null,finish:null};
 const inferred=block=>{
  const m=draft[block], space=draft[block+1], offset=m[0]?.pitch-brief.theme[0].pitch;
  const material=equal(intervals(m),intervals(brief.theme));
  // Both statements use the same motif: the shift preserves relative onsets and durations,
  // while the augmented statement truly doubles them across two advancing measures.
  const shifted=material&&brief.transpose.includes(offset)&&equal(m.map(e=>e.at),brief.theme.map(e=>e.at))&&equal(m.map(e=>e.length),brief.theme.map(e=>e.length));
  const joined=[...m,...space.map(e=>({...e,at:e.at+8}))];
  const stretched=equal(intervals(joined),intervals(brief.theme))&&equal(joined.map(e=>e.at),brief.theme.map(e=>e.at*2))&&equal(joined.map(e=>e.length),brief.theme.map(e=>e.length*2))&&joined[0]?.pitch===brief.theme[0].pitch;
  const bridge=space.length>0&&space.every(e=>brief.close.some(tone=>tone%12===e.pitch%12));
  return {shifted,stretched,bridge,material:material||equal(intervals(joined),intervals(brief.theme))};
 };
 const first=inferred(2),second=inferred(4);
 const procedures=order==='shift-first'?[first.shifted&&first.bridge,second.stretched]:[first.stretched,second.shifted&&second.bridge];
 const ref=draft[6],close=draft[7];
 const reprise=equal(ref.map(e=>e.pitch),brief.theme.map(e=>e.pitch))&&equal(ref.map(e=>e.at),brief.theme.map(e=>e.at))&&equal(ref.map(e=>e.length),brief.theme.map(e=>e.length));
 const final=close.at(-1);
 const finish=close.length>=2&&final?.pitch===brief.tonic&&final.at===4&&final.length===4;
 return {pass:!!(procedures.every(Boolean)&&reprise&&finish),legal,first:!!procedures[0],second:!!procedures[1],return:reprise,finish:!!finish,
  blocks:[first,second]};
}
export const bassPitchForBar=(brief,index)=>brief.tonic-12+([0,7,0,7,0,7,0,0][index]);
export function audioPlan(brief,draft,{single=null,fixed=false,count=BARS}={}){
 const seconds=60/brief.tempo/2,unit=8*seconds,start=single??0,bars=single===null?Math.min(BARS,count):1,events=[];
 for(let i=0;i<bars;i++){
  const j=start+i;
  const melody=j===0?brief.theme:j===1?brief.answer:(fixed?[]:draft[j]??[]);
  for(const e of melody.filter(isEvent))events.push({at:i*unit+e.at*seconds,length:e.length*seconds*.95,pitch:e.pitch,part:'upper1'});
  const bassPitch=bassPitchForBar(brief,j);
  events.push({at:i*unit,length:unit*.84,pitch:bassPitch,part:'bass'});
 }
 return {events,duration:unit*bars,unit};
}

export function demoDraft(brief,order='shift-first',alternate=false){
 const draft=blankDraft(),shift=order==='shift-first'?2:4,stretch=shift===2?4:2;
 draft[shift]=brief.theme.map(e=>({...e,pitch:e.pitch+brief.transpose[Number(alternate)]}));
 draft[shift+1]=[{at:0,length:4,pitch:brief.close[alternate?1:0]},{at:4,length:4,pitch:brief.close[2]}];
 for(const e of brief.theme){
  const at=e.at*2;
  draft[stretch+Math.floor(at/8)].push({at:at%8,length:e.length*2,pitch:e.pitch});
 }
 draft[6]=brief.theme.map(e=>({...e}));
 draft[7]=[{at:0,length:2,pitch:brief.tonic+(alternate?4:7)},{at:2,length:2,pitch:brief.tonic+2},{at:4,length:4,pitch:brief.tonic}];
 return draft;
}
export const scope='OVT-MOTIF-VARIATION-1';
export function exportComparison(brief,before,after,order,beforeOrder=order){
 return {schema:scope,brief:brief.id,tempo:brief.tempo,meter:'4/4',ticksPerBeat:2,baseline:[brief.theme,brief.answer],order,beforeOrder,
  draftBefore: before?structuredClone(before):null,draftAfter:structuredClone(after),checks:gradeScore(brief,after,order),
  limits:'仅记录八小节的有限动机变化约束；不自动判风格、整体曲式、艺术性或真实演出。'};
}

export const SCORE_IMPORT_LIMIT=24*1024;
const sameKeys=(v,allowed)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
 Object.keys(v).length===allowed.length&&allowed.every(k=>Object.hasOwn(v,k));
function unpackPart(value) {
 if(!Array.isArray(value)||value.length!==BARS)throw Error('草稿必须有八个小节。');
 return value.map((notes,index)=>{
  if(!Array.isArray(notes)||notes.length>8||index<2&&notes.length)throw Error('保留固定呈示，重复或越界编辑不接受。');
  if(!notes.every((e,i)=>sameKeys(e,['at','length','pitch'])&&isEvent(e)&&(!i||notes[i-1].at+notes[i-1].length<=e.at)))
   throw Error('有无效、越界或重叠的事件。');
  return notes.map(({at,length,pitch})=>({at,length,pitch}));
 });
}
/** Imports draft material only. A file's self-declared marks, metadata and timestamps are not evidence. */
export function parseComparison(input) {
 if(typeof input!=='string'||input.length>SCORE_IMPORT_LIMIT||new TextEncoder().encode(input).byteLength>SCORE_IMPORT_LIMIT)
  throw Error('本地修订文件过大。');
 const source=JSON.parse(input);
 if(!sameKeys(source,['schema','brief','tempo','meter','ticksPerBeat','baseline','order','beforeOrder','draftBefore','draftAfter','checks','limits'])||source.schema!==scope||
   typeof source.brief!=='string'||!Object.hasOwn(BRIEFS,source.brief))throw Error('不是本工坊的修订文件或版本不兼容。');
 const brief=BRIEFS[source.brief];
 const sameScore=(candidate,reference)=>Array.isArray(candidate)&&candidate.length===reference.length&&candidate.every((e,i)=>
  sameKeys(e,['at','length','pitch'])&&Object.keys(reference[i]).every(key=>e[key]===reference[i][key]));
 if(source.tempo!==brief.tempo||source.meter!=='4/4'||source.ticksPerBeat!==2||!Array.isArray(source.baseline)||source.baseline.length!==2||
  !sameScore(source.baseline[0],brief.theme)||!sameScore(source.baseline[1],brief.answer))
  throw Error('文件更改了固定原谱或节拍，未载入。');
 if(!ORDERS.includes(source.order)||!ORDERS.includes(source.beforeOrder))throw Error('无法识别的发展顺序。');
 const draft=unpackPart(source.draftAfter);
 const before=source.draftBefore===null?null:unpackPart(source.draftBefore);
 return {brief:brief.id,order:source.order,beforeOrder:source.beforeOrder,draft,before};
}
