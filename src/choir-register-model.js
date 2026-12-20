// Fictional distribution briefs on unchanged M323 timing; no claim about a real voice.
import {getStudy as baseStudy,auditionPlan as basePlan} from './choral-repertoire-model.js';

const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const IDS=['a','b'], VOICES=['upper','lower'], THRESHOLD={numerator:2,denominator:3};
const bounds=([minMidi,maxMidi])=>({minMidi,maxMidi});
function make(id,sourceCard,title,voice,i,j,upper,lower){
 const base=baseStudy(id),original=base.cards.find(c=>c.id===sourceCard);
 const both=Object.fromEntries(VOICES.map(v=>[v,original[v]]));
 const source=both[voice];
 const swapped=source.map((n,k)=>k===i||k===j?{...n,midi:source[k===i?j:i].midi}:n);
 const cards=IDS.map((cardId,k)=>({id:cardId,label:'谱卡 '+cardId.toUpperCase(),
  ...both,...(k===1?{[voice]:swapped}:{})}));
 return {sourceCard,voice,study:{
  id,title,durationMs:base.durationMs,tickMs:base.tickMs,ticksPerBar:base.ticksPerBar,
  limits:{upper:base.brief.upper,lower:base.brief.lower},bands:{upper:bounds(upper),lower:bounds(lower)},
  threshold:THRESHOLD,cards
 }};
}
const CASES=freeze({
 guide:make('guide','a','导练 · 晨窗时值比较', 'upper',2,3,[56,64],[52,60]),
 transfer:make('transfer','b','迁移 · 星桥时值复核', 'lower',1,2,[60,69],[53,57])
});
const lookup=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
export const getStudy=id=>lookup(id)?.study??null;
const find=(s,id)=>s?.cards.find(c=>c.id===id);
const owned=new WeakSet();
function wrap(d){freeze(d);owned.add(d);return d;}
const same=(id,d)=>owned.has(d)&&d.caseId===id;
export function emptyDraft(id){
 return lookup(id)?wrap({caseId:id,card:null,voice:null,inside:null,voiced:null}):null;
}
function shape(a){
 if(!a||typeof a!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(a)))return false;
 const p=Object.getOwnPropertyDescriptors(a);
 return Reflect.ownKeys(p).length===2&&['type','value'].every(k=>Object.hasOwn(p,k)&&Object.hasOwn(p[k],'value'));
}
export function update(id,d,action){
 if(!same(id,d)||!shape(action))return null;
 const {type,value}=action;
 if(type==='card'&&(value===null||IDS.includes(value))){
  return value===d.card?d:wrap({caseId:id,card:value,voice:null,inside:null,voiced:null});
 }
 if(type==='voice'&&(value===null||(d.card!==null&&VOICES.includes(value)))){
  return value===d.voice?d:wrap({...d,voice:value,inside:null,voiced:null});
 }
 if((type==='inside'||type==='voiced')&&(value===null||(d.voice!==null&&Number.isInteger(value)&&
     value>=0&&value<=3*getStudy(id).ticksPerBar))){
  return value===d[type]?d:wrap({...d,[type]:value});
 }
 return null;
}
function measure(notes,limits,band){
 const inBounds=(midi,b)=>midi>=b.minMidi&&midi<=b.maxMidi;
 const pitch=notes.map(n=>n.midi),inside=notes.filter(n=>inBounds(n.midi,band));
 const ticks=list=>list.reduce((sum,n)=>sum+n.endTick-n.atTick,0);
 const voicedTicks=ticks(notes),insideTicks=ticks(inside);
 return {minMidi:Math.min(...pitch),maxMidi:Math.max(...pitch),
  rangeOK:notes.every(n=>inBounds(n.midi,limits)),inBandNotes:inside.length,totalNotes:notes.length,
  insideTicks,voicedTicks,coverageOK:voicedTicks>0&&THRESHOLD.denominator*insideTicks>=THRESHOLD.numerator*voicedTicks};
}
export function report(id,card){
 const s=getStudy(id),c=find(s,card);
 return c?freeze(Object.fromEntries(VOICES.map(v=>[v,measure(c[v],s.limits[v],s.bands[v])]))):null;
}
export function grade(id,d){
 if(!same(id,d))return null;
 const r=report(id,d.card),complete=['card','voice','inside','voiced'].every(k=>d[k]!==null);
 const hardRange=Boolean(r?.upper.rangeOK&&r.lower.rangeOK),coverage=Boolean(r?.upper.coverageOK&&r.lower.coverageOK);
 const witnessVoice=d.voice===lookup(id).voice,selected=r?.[d.voice];
 const counts=Boolean(selected&&d.inside===selected.insideTicks&&d.voiced===selected.voicedTicks);
 return freeze({complete,hardRange,coverage,witnessVoice,counts,passed:complete&&hardRange&&coverage&&witnessVoice&&counts});
}
export function auditionPlan(id,cardId,scope='mix'){
 const entry=lookup(id),c=find(entry?.study,cardId);
 if(!c)return null;
 const plan=basePlan(id,entry.sourceCard,scope);
 if(!plan)return null;
 const index={upper:0,lower:0};
 const events=plan.events.map(e=>{
  const n=c[e.voice][index[e.voice]++];
  return e.midi===n.midi?e:{...e,midi:n.midi,hz:440*2**((n.midi-69)/12)};
 });
 return freeze({...plan,card:cardId,events});
}
