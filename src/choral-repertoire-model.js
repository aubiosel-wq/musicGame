// Original two-voice miniature scores against fictional written briefs, not suitability for real singers.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const VOICES=['upper','lower'], IDS=['a','b','c','d'], WINDOWS=['m1','m2','m3'], LEAD=80;
const scoreRows=notes=>notes.map(([atTick,endTick,midi])=>({atTick,endTick,midi}));
const card=(id,upper,lower)=>({id,label:'谱卡 '+id.toUpperCase(),upper:scoreRows(upper),lower:scoreRows(lower)});
const alter=(notes,i,fn)=>notes.map((n,k)=>i===k?fn(n):n);
const at=(notes,i,start)=>alter(notes,i,([,end,midi])=>[start,end,midi]);
const pitch=(notes,i,value)=>alter(notes,i,([start,end])=>[start,end,value]);
function make(id,title,durationMs,tickMs,ticksPerBar,upper,lower,entrant,cards){
 const holder=entrant==='lower'?'upper':'lower';
 return {id,title,durationMs,tickMs,ticksPerBar,
  brief:{upper:{minMidi:upper[0],maxMidi:upper[1]},lower:{minMidi:lower[0],maxMidi:lower[1]},entrant,holder,minOverlapTicks:2},
  windows:WINDOWS.map((id,i)=>({id,label:'第 '+(i+1)+' 小节',fromTick:i*ticksPerBar,toTick:(i+1)*ticksPerBar})),cards};
}
const gU=[[0,2,55],[2,4,60],[4,7,64],[7,8,67],[8,10,62],[10,12,56]];
const gL=[[0,2,48],[2,4,52],[5,7,55],[7,8,57],[8,10,60],[10,12,53]];
const tU=[[0,2,57],[2,3,62],[3,5,65],[5,6,69],[7,9,61]];
const tL=[[0,2,50],[2,3,55],[3,5,62],[5,6,57],[6,9,53]];
const CASES=freeze({
 guide:make('guide','导练 · 晨窗合唱小组',2180,170,4,[55,67],[48,60],'lower',[
  card('a',gU,gL),card('b',pitch(gU,5,53),pitch(gL,5,56)),
  card('c',gU,at(gL,2,4)),card('d',at(gU,2,5),at(gL,2,4))
 ]),
 transfer:make('transfer','迁移 · 星桥分组排练',2100,220,3,[57,69],[50,62],'upper',[
  card('a',pitch(tU,4,53),pitch(tL,4,61)),card('b',tU,tL),card('c',at(tU,4,8),tL),
  card('d',[[1,3,60],[3,5,64],[5,6,68],[6,8,66],[8,9,57]],
   [[0,3,52],[3,5,55],[5,6,59],[6,8,60],[8,9,50]])
 ])
});
export const getStudy=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
const find=(s,id)=>s?.cards.find(c=>c.id===id);
const owned=new WeakSet();
function wrap(d){freeze(d);owned.add(d);return d;}
const same=(id,d)=>owned.has(d)&&d.caseId===id;
export function emptyDraft(id){
 return getStudy(id)?wrap({caseId:id,card:null,window:null}):null;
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
  return value===d.card?d:wrap({caseId:id,card:value,window:null});
 }
 if(type==='window'&&(value===null||(d.card!==null&&WINDOWS.includes(value)))){
  return value===d.window?d:wrap({...d,window:value});
 }
 return null;
}
function span(notes,required){
 const pitch=notes.map(n=>n.midi),minMidi=Math.min(...pitch),maxMidi=Math.max(...pitch);
 return {minMidi,maxMidi,inRange:minMidi>=required.minMidi&&maxMidi<=required.maxMidi};
}
export function evidence(id,cardId){
 const s=getStudy(id),c=find(s,cardId);
 if(!c)return null;
 const b=s.brief,witnesses=[];
 for(const newNote of c[b.entrant])for(const held of c[b.holder]){
  const entrantAtTick=newNote.atTick,holderAtTick=held.atTick;
  if(!(holderAtTick<entrantAtTick&&entrantAtTick<held.endTick))continue;
  const w=s.windows.find(w=>w.fromTick<=entrantAtTick&&entrantAtTick<w.toTick);
  const overlapTicks=w?Math.min(held.endTick,newNote.endTick,w.toTick)-entrantAtTick:0;
  if(overlapTicks>=b.minOverlapTicks)witnesses.push({windowId:w.id,entrantAtTick,holderAtTick,overlapTicks});
 }
 return freeze({upper:span(c.upper,b.upper),lower:span(c.lower,b.lower),witnesses});
}
export function grade(id,d){
 if(!same(id,d))return null;
 const e=evidence(id,d.card),complete=d.card!==null&&d.window!==null;
 const upper=e?.upper.inRange??false,lower=e?.lower.inRange??false,independent=Boolean(e?.witnesses.length);
 const window=Boolean(e?.witnesses.some(w=>w.windowId===d.window));
 return freeze({complete,upper,lower,independent,window,passed:complete&&upper&&lower&&independent&&window});
}
export function auditionPlan(id,cardId,scope='mix'){
 const s=getStudy(id),c=find(s,cardId);
 if(!c||!(scope==='mix'||VOICES.includes(scope)))return null;
 const events=VOICES.filter(v=>scope==='mix'||scope===v).flatMap(voice=>c[voice].map(n=>({
  voice,atMs:LEAD+n.atTick*s.tickMs,endMs:LEAD+n.endTick*s.tickMs,midi:n.midi,
  hz:440*2**((n.midi-69)/12),gain:voice==='upper'?.11:.08,attackMs:12,releaseMs:35,wave:'sine'
 }))).sort((a,b)=>a.atMs-b.atMs);
 return freeze({id,card:cardId,scope,durationMs:s.durationMs,events});
}
