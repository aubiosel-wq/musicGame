// Japan Arts Council, koto instrument guide, supervised by Ikuta player
// 米川裕枝. The Hira example uses strings 1 and 5 at unison. The same guide's
// Kumoi changes exactly strings 3/8 by -1 and 4/9 by +2 semitones.
// Registers below are the digital realization of that particular relative model.
const f=Object.freeze;
export const STRINGS=f(['一','二','三','四','五','六','七','八','九','十','斗','為','巾']);
export const HIRA=f([62,55,57,58,62,63,67,69,70,74,75,79,81]);
export const KUMOI=f(HIRA.map((n,i)=>n+({2:-1,3:2,7:-1,8:2}[i]??0)));
const finger=(symbol,pitch,mask)=>f({symbol,pitch,mask});
// Education Shuppan R07 中学器楽 p68: normal 1.8-shaku five-hole example,
// 乙 range. Mask bit zero is the lowest front hole; the fifth sits behind.
export const FINGERS=f([
 finger('ロ',62,0),finger('ツ',65,1),finger('レ',67,3),finger('チ',69,7),finger('ハ',72,12),
]);
export const noteName=m=>Number.isInteger(m)?['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][m%12]+(Math.floor(m/12)-1):'—';
export const fingerByMask=n=>FINGERS.find(f=>f.mask===n)??null;
export const LANES=f(['koto','tube']);
const windowed=(id,title,tempo,tuning,tuningName,source,cells)=>{
 let at=0;
 const entries=cells.map(([glyph,span])=>{const e=f({glyph,span,at});at+=span;return e;});
 return f({id,title,tempo,tuning,tuningName,source,entries:f(entries),length:at});
};
export const STUDIES=f({
 guide:windowed('guide','桥灯回响',92,HIRA,'平調子','koto', [['五',1],['七',2],['八',1],['休',1],['一',2],['七',1]]),
 transfer:windowed('transfer','雲井回廊',112,KUMOI,'雲井調子','tube', [['ハ',2],['レ',1],['ロ',1],['休',1],['チ',2],['ハ',1],['レ',2]]),
});
export const emptyTimeline=()=>({koto:[],tube:[]});
const intRange=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
export function readSource(brief,entry){
 if(!entry||entry.glyph==='休')return {kind:'rest',at:entry?.at,span:entry?.span};
 if(brief.source==='koto')return {kind:'tone',at:entry.at,span:entry.span,string:STRINGS.indexOf(entry.glyph)};
 return {kind:'tone',at:entry.at,span:entry.span,mask:FINGERS.find(f=>f.symbol===entry.glyph)?.mask};
}
export function sounding(brief,lane,entry){
 if(entry?.kind!=='tone')return null;
 return lane==='koto'?(brief.tuning[entry.string]??null):(fingerByMask(entry.mask)?.pitch??null);
}
const entryOK=(brief,lane,e)=>Boolean(e&&intRange(e.at,0,brief.length-1)&&intRange(e.span,1,2)&&e.at+e.span<=brief.length&&
 (e.kind==='rest'||(e.kind==='hold'&&lane==='koto')||(e.kind==='tone'&&(lane==='koto'?intRange(e.string,0,12):intRange(e.mask,0,31)))));
export function editTimeline(brief,timeline,lane,at,entry){
 if(!LANES.includes(lane)||!intRange(at,0,brief.length-1)||(entry&&(!entryOK(brief,lane,entry)||entry.at!==at)))return {timeline,error:'input'};
 const others=timeline[lane].filter(e=>e.at!==at);
 if(entry&&others.some(n=>entry.at<n.at+n.span&&n.at<entry.at+entry.span))return {timeline,error:'overlap'};
 return {timeline:{...timeline,[lane]:[...others,...(entry?[{...entry}]:[])].sort((a,b)=>a.at-b.at)}};
}
export function assess(brief,timeline){
 const incoming=brief.source==='koto'?'tube':'koto';
 const valid=Boolean(timeline&&LANES.every(lane=>Array.isArray(timeline[lane])&&[...timeline[lane]].every((e,i)=>
  entryOK(brief,lane,e)&&(i===0||timeline[lane][i-1].at+timeline[lane][i-1].span<=e.at))));
 if(!valid)return {pass:false,timing:false,source:false,receiving:false,rows:[]};
 const rows=brief.entries.map(ref=>{
  const original=readSource(brief,ref),a=timeline[brief.source].find(e=>e.at===ref.at),b=timeline[incoming].find(e=>e.at===ref.at);
  const pitch=sounding(brief,brief.source,original),rest=original.kind==='rest';
  const unavailable=!rest&&incoming==='koto'&&!brief.tuning.includes(pitch);
  return {timing:a?.span===ref.span&&b?.span===ref.span,
   source:a?.kind===original.kind&&(rest||(brief.source==='koto'?a?.string===original.string:a?.mask===original.mask)),
   receiving:rest?b?.kind==='rest':unavailable?b?.kind==='hold':b?.kind==='tone'&&sounding(brief,incoming,b)===pitch};
 });
 const timing=LANES.every(lane=>timeline[lane].length===brief.entries.length)&&rows.every(r=>r.timing);
 const source=rows.every(r=>r.source),receiving=rows.every(r=>r.receiving);
 return {pass:timing&&source&&receiving,timing,source,receiving,rows};
}
export function assessWitness(brief,timeline,stamp){
 if(brief.id!=='transfer'||!stamp)return {pass:false};
 const n=brief.entries.find(e=>e.at===stamp.at), original=n?readSource(brief,n):null;
 const tube=timeline?.tube?.find(e=>e.at===stamp.at),koto=timeline?.koto?.find(e=>e.at===stamp.at);
 const old=HIRA[stamp.string],now=brief.tuning[stamp.string],pitch=sounding(brief,'tube',original);
 const pass=Number.isInteger(old)&&n&&Number.isInteger(pitch)&&pitch===old&&now!==old&&!brief.tuning.includes(pitch)&&
   tube?.kind==='tone'&&tube.mask===original.mask&&tube.span===n.span&&koto?.kind==='hold'&&koto.span===n.span;
 return {pass:Boolean(pass),old,now,pitch};
}
export function plan(brief,timeline,mode){
 const step=30/brief.tempo,event=(lane,midi,at,span)=>({lane,midi,at:at*step,length:span*step});
 let events=[];
 if(mode==='source'){
  events=brief.entries.flatMap(e=>{const pitch=sounding(brief,brief.source,readSource(brief,e));return pitch===null?[]:[event(brief.source,pitch,e.at,e.span)];});
 }else{
  const lanes=mode==='both'?LANES:LANES.filter(lane=>lane===mode);
  events=lanes.flatMap(lane=>timeline[lane].flatMap(e=>{
    const pitch=sounding(brief,lane,e);return pitch===null?[]:[event(lane,pitch,e.at,e.span)];
  })).sort((a,b)=>a.at-b.at);
 }
 return {events,duration:brief.length*step+.10,step};
}
export function witnessPlan(brief,timeline,stamp){
 const current=tuningNote(brief.tuning,stamp.string);
 const tube=timeline.tube.find(e=>e.at===stamp.at),pitch=sounding(brief,'tube',tube);
 const voices=[['koto',tuningNote(HIRA,stamp.string),0],['koto',current,.70],['tube',pitch,1.40]];
 return {events:voices.flatMap(([lane,midi,at])=>midi===null?[]:[{lane,midi,at,length:.48}]),duration:2.04};
}
const tuningNote=(tuning,index)=>tuning[index]??null;
