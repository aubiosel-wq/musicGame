// Original local two-voice readings, not a complete historical analytical method.
// Analytical links never rewrite the sound, reassign voices, or lengthen a note.
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.values(value).forEach(freeze);
  Object.freeze(value);
 }
 return value;
};
const VOICES=freeze(['upper','bass']);
const DIRECTIONS=freeze(['rise','fall']);
const BRANCHES=freeze(['first','second']);
const TICKS=24;
const GATE=freeze({upper:{wave:'triangle',gain:.11,attackMs:7,releaseMs:17},
 bass:{wave:'sine',gain:.11,attackMs:6,releaseMs:22}});
function event(voice,index,tickMs,[atTick,endTick,midi]){
 return {id:(voice==='upper'?'u':'b')+index,voice,atTick,endTick,midi,
  hz:440*2**((midi-69)/12),startMs:atTick*tickMs,endMs:endTick*tickMs,
  durationMs:(endTick-atTick)*tickMs,...GATE[voice]};
}
function piece(id,title,key,meter,tickMs,windows,upper,bass){
 const score={upper:upper.map((n,i)=>event('upper',i,tickMs,n)),
  bass:bass.map((n,i)=>event('bass',i,tickMs,n))};
 const notes=VOICES.flatMap(v=>score[v]);
 const lookup=Object.fromEntries(notes.map(n=>[n.id,n]));
 const anchors=windows.map(([startTick,endTick],i)=>({
  id:['opening','hinge','closing'][i],startTick,endTick,label:['开端','中继','落点'][i],
 }));
 const publicStudy={id,title,key,meter,tickMs,ticks:TICKS,durationMs:TICKS*tickMs,
  anchors,score,voices:VOICES,directions:DIRECTIONS,branches:BRANCHES};
 const plans=Object.fromEntries(['all',...VOICES].map(scope=>[scope,{
  id,scope,tickMs,durationMs:TICKS*tickMs,
  events:(scope==='all'?[...notes]:[...score[scope]])
   .sort((a,b)=>a.atTick-b.atTick||VOICES.indexOf(a.voice)-VOICES.indexOf(b.voice)||a.endTick-b.endTick),
 }]));
 return {publicStudy,lookup,plans};
}
const PIECES=freeze({
 guide:piece('guide','导练 · 松影','d 小调','4/4',240,[[0,2],[8,12],[16,18]],
  [[0,3,69],[3,8,67],[8,10,65],[10,11,67],[11,12,65],[12,16,64],[16,22,62]],
  [[0,2,50],[2,3,50],[3,5,52],[5,8,50],[8,11,50],[11,13,53],[13,16,50],[16,22,50]]),
 transfer:piece('transfer','迁移 · 晨桥','A 大调','3/4',270,[[1,3],[9,15],[18,20]],
  [[1,4,57],[4,7,59],[7,9,59],[9,12,61],[12,13,59],[13,15,61],[15,18,62],[18,22,64]],
  [[0,3,45],[3,5,42],[5,9,45],[9,13,45],[13,16,44],[16,18,45],[18,22,45]]),
});
const RULES=freeze({
 guide:{midi:[69,65,62],bassAnchor:50,steps:[0,2,3,5,7,8,10],direction:'fall'},
 transfer:{midi:[57,61,64],bassAnchor:45,steps:[0,2,4,5,7,9,11],direction:'rise'},
});
const get=id=>typeof id==='string'&&Object.hasOwn(PIECES,id)?PIECES[id]:null;
export const getStudy=id=>get(id)?.publicStudy??null;

const exact=(obj,keys)=>Boolean(obj&&typeof obj==='object'
 &&(Object.getPrototypeOf(obj)===Object.prototype||Object.getPrototypeOf(obj)===null)
 &&Reflect.ownKeys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key)));
const known=(p,id)=>typeof id==='string'&&Object.hasOwn(p.lookup,id);
const validPin=(p,id)=>id===null||known(p,id);
const validPins=(p,value)=>Array.isArray(value)&&value.length===3&&Reflect.ownKeys(value).length===4
 &&[0,1,2].every(i=>Object.hasOwn(value,i)&&validPin(p,value[i]));
const option=(value,options)=>value===null||options.includes(value);
const freshPins=()=>[null,null,null];
const freshLink=()=>({pins:freshPins(),branch:null});
const indexOK=index=>index===0||index===1||index===2;
const drafts=new WeakSet();
function createDraft(value){
 const d=freeze(value);
 drafts.add(d);
 return d;
}
const goodDraft=(id,p,d)=>drafts.has(d)&&exact(d,['caseId','parent','links'])&&d.caseId===id
 &&exact(d.parent,['pins','direction'])&&validPins(p,d.parent.pins)&&option(d.parent.direction,DIRECTIONS)
 &&exact(d.links,VOICES)&&VOICES.every(v=>exact(d.links[v],['pins','branch'])
  &&validPins(p,d.links[v].pins)&&option(d.links[v].branch,BRANCHES));
export function emptyDraft(id){
 return !get(id)?null:createDraft({caseId:id,parent:{pins:freshPins(),direction:null},
  links:{upper:freshLink(),bass:freshLink()}});
}
const copyPin=(pins,index,value)=>pins.map((next,i)=>i===index?value:next);
export function update(id,draft,action){
 const p=get(id);
 if(!p||!goodDraft(id,p,draft)||!action||typeof action!=='object')return null;
 const {type,index,value,lane}=action;
 const {parent,links}=draft;
 if(type==='parent'&&exact(action,['type','index','value'])&&indexOK(index)&&validPin(p,value)){
  return parent.pins[index]===value?draft:createDraft({...draft,parent:{...parent,pins:copyPin(parent.pins,index,value)}});
 }
 if(type==='direction'&&exact(action,['type','value'])&&option(value,DIRECTIONS)){
  return parent.direction===value?draft:createDraft({...draft,parent:{...parent,direction:value}});
 }
 if(type==='pin'&&exact(action,['type','lane','index','value'])&&VOICES.includes(lane)&&indexOK(index)&&validPin(p,value)){
  const row=links[lane];
  return row.pins[index]===value?draft:createDraft({...draft,links:{...links,[lane]:{...row,pins:copyPin(row.pins,index,value)}}});
 }
 if(type==='branch'&&exact(action,['type','lane','value'])&&VOICES.includes(lane)&&option(value,BRANCHES)){
  const row=links[lane];
  return row.branch===value?draft:createDraft({...draft,links:{...links,[lane]:{...row,branch:value}}});
 }
 return null;
}

const parsePins=(p,pins)=>pins.map(value=>p.lookup[value]??null);
export function graphView(id,draft){
 const p=get(id);
 if(!p||!goodDraft(id,p,draft))return null;
 const {parent,links}=draft;
 return freeze({parent:{...parent,pins:parsePins(p,parent.pins)},links:{
  upper:{...links.upper,pins:parsePins(p,links.upper.pins)},
  bass:{...links.bass,pins:parsePins(p,links.bass.pins)},
 }});
}

const allNotes=events=>events.every(Boolean);
const voiceOf=(events,voice)=>allNotes(events)&&events.every(n=>n.voice===voice);
const ordered=([a,b,c])=>Boolean(a&&b&&c&&a.atTick<b.atTick&&b.atTick<c.atTick);
function scalarIndex(rule,midi){
 const relative=midi-rule.bassAnchor;
 const step=rule.steps.indexOf((relative%12+12)%12);
 return step<0?null:7*Math.floor(relative/12)+step;
}
function relation(voice,events,rule,bassScore){
 if(!voiceOf(events,voice))return false;
 const [left,mid,right]=events;
 const ns=events.map(n=>scalarIndex(rule,n.midi));
 if(ns.some(n=>n===null))return false;
 const [a,b,c]=ns;
 if(voice==='upper')return Math.abs(b-a)===1&&c-b===b-a;
 // A named neighbor returns to the same note after one diatonic step.
 // A repeated establishing note is permitted before the same excursion.
 const index=bassScore.findIndex(n=>n.id===mid.id);
 return left.midi===right.midi&&Math.abs(b-a)===1&&c===a&&
  bassScore[index+1]?.id===right.id&&
  !bassScore.some(n=>left.atTick<n.atTick&&n.atTick<mid.atTick&&n.midi!==left.midi);
}
function membership(voice,child,parent){
 const i=BRANCHES.indexOf(child.branch);
 if(i<0||!allNotes(child.pins))return false;
 const l=parent.pins[i],r=parent.pins[i+1];
 if(!l||!r||l.atTick>=r.atTick)return false;
 if(!child.pins.every(n=>l.atTick<=n.atTick&&n.atTick<=r.atTick))return false;
 return voice!=='upper'||(child.pins[0].id===l.id&&child.pins[2].id===r.id);
}
function withPass(checks){return {...checks,passed:Object.values(checks).every(Boolean)};}
export function grade(id,draft){
 const p=get(id),v=graphView(id,draft);
 if(!p||!v)return null;
 const rule=RULES[id],{score,anchors}=p.publicStudy,{parent,links}=v;
 const [a,b,c]=parent.pins;
 const full=allNotes(parent.pins);
 const sign=parent.direction==='rise'?1:parent.direction==='fall'?-1:0;
 const parentResult=withPass({
  voice:voiceOf(parent.pins,'upper'),chronology:ordered(parent.pins),
  windows:full&&parent.pins.every((e,i)=>anchors[i].startTick<=e.atTick&&e.atTick<anchors[i].endTick),
  outline:full&&parent.pins.every((e,i)=>e.midi===rule.midi[i]),
  direction:full&&parent.direction===rule.direction&&
   Math.sign(b.midi-a.midi)===sign&&Math.sign(c.midi-b.midi)===sign,
  support:full&&parent.pins.every(n=>score.bass.some(e=>e.midi===rule.bassAnchor&&e.atTick<=n.atTick&&n.atTick<e.endTick)),
 });
 const childResult=Object.fromEntries(VOICES.map(voice=>{
  const child=links[voice],events=child.pins;
  return [voice,withPass({
   voice:voiceOf(events,voice),chronology:ordered(events),membership:membership(voice,child,parent),
   motion:relation(voice,events,rule,score.bass),
  })];
 }));
 const complete=full&&parent.direction!==null&&VOICES.every(voice=>links[voice].branch!==null&&allNotes(links[voice].pins));
 return freeze({complete,parent:parentResult,links:childResult,
  passed:complete&&parentResult.passed&&VOICES.every(v=>childResult[v].passed)});
}

export function auditionPlan(id,draft=null,scope='all'){
 const p=get(id);
 if(!p||typeof scope!=='string'||!Object.hasOwn(p.plans,scope)||
    (draft!==null&&!goodDraft(id,p,draft)))return null;
 return p.plans[scope];
}
