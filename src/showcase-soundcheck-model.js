import { ORIGINAL } from './arrangement-atelier-model.js';
const freeze=Object.freeze;
// The exact, published source events from each of the arrangement's two phrases.
// Only local time zero and fixture pitch/attack defects are separate from the source.
function makeScene({id,title,span,tempo,pitchError,attackError,color,label}){
  const source=ORIGINAL.filter(n=>n.span===span).slice(0,6);
  const at0=source[0].at;
  return freeze({id,title,phrase:span,tempo,color,label,pitchError,attackError,source:freeze(source.map(n=>freeze({
    sourceEvent:n.i,at:n.at-at0,length:n.len,pitch:n.pitch,
  })))});
}
export const SCENES=freeze({
  guide:makeScene({id:'guide',title:'前句 · 初次校音',span:0,tempo:98,pitchError:2,attackError:3,color:'triangle',label:'乐句 A · 第 1–2 小节的最初六个起音'}),
  transfer:makeScene({id:'transfer',title:'后句 · 独立复核',span:1,tempo:112,pitchError:1,attackError:4,color:'sine',label:'乐句 B · 第 3–4 小节的最初六个起音'}),
});
export const noteName=m=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][m%12]+(Math.floor(m/12)-1);
export const cutPoint=n=>n.length>=1.25?1:n.length>=.75?.5:.25;
export function makeDraft(scene){
  return scene.source.map((n,i)=>({pitch:n.pitch+Number(i===scene.pitchError),split:i===scene.attackError}));
}
export function originalDraft(scene){
  return scene.source.map(n=>({pitch:n.pitch,split:false}));
}
const validDraft=(scene,d)=>Array.isArray(d)&&d.length===scene.source.length&&[...d].every(x=>
  x&&Number.isInteger(x.pitch)&&x.pitch>=48&&x.pitch<=86&&typeof x.split==='boolean');
export function applyRepair(scene,d,i,change){
  if(!validDraft(scene,d)||!Number.isInteger(i)||!d[i]||!['raise','lower','attack'].includes(change))return d;
  const e=d[i], pitch=e.pitch+(change==='raise'?1:change==='lower'?-1:0);
  if(pitch<48||pitch>86)return d;
  return d.map((n,j)=>j===i?{pitch,split:change==='attack'?!e.split:e.split}:n);
}
export function takeEvents(scene,d){
  if(!validDraft(scene,d))return [];
  return scene.source.flatMap((n,i)=>{
    const base={index:i,pitch:d[i].pitch,at:n.at,length:n.length};
    if(!d[i].split)return [base];
    const cut=cutPoint(n);
    return [{...base,length:cut},{...base,at:n.at+cut,length:n.length-cut}];
  });
}
const eventKey=e=>[e.index,e.pitch,e.at,e.length].join('/');
export function assessRepair(scene,d){
  if(!validDraft(scene,d))return {pass:false,pitch:false,attack:false,events:false};
  const pitch=d.every((n,i)=>n.pitch===scene.source[i].pitch);
  const attack=d.every(n=>!n.split);
  const want=takeEvents(scene,originalDraft(scene)).map(eventKey),got=takeEvents(scene,d).map(eventKey);
  const events=want.length===got.length&&want.every((n,i)=>n===got[i]);
  return {pass:pitch&&attack&&events,pitch,attack,events};
}
export function makePlan(scene,d,{reference=false,near=null}={}){
  const step=60/scene.tempo;
  const indices=near===null?scene.source.map((_,i)=>i):[near-1,near,near+1].filter(i=>Number.isInteger(i)&&scene.source[i]);
  if(!indices.length)return {voices:[],duration:0};
  const base=scene.source[indices[0]].at,end=scene.source[indices.at(-1)];
  return {duration:(end.at+end.length-base)*step+.18, voices:takeEvents(scene,d).filter(e=>indices.includes(e.index)).map(e=>({
    ...e,at:(e.at-base)*step,length:e.length*step, waveform:reference?'sine':scene.color,
    harmonic:reference?2:scene.phrase===0?3:4, undertone:reference?.016:.039,
  }))};
}
