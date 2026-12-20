// Original synth studies for a nominal B-flat trumpet. Compare the established
// slide contrast: trombone-slide-studio holds a partial and travels through
// pitch by moving tubing; this lab holds the valves and changes partials.
// Not a model of playing technique, intonation, acoustical transients, or all slurs.
// Yamaha guide and chart, PALNI Brass Techniques and Pedagogy, ch.5:
// https://www.yamaha.com/en/musical_instrument_guide/trumpet/mechanism/mechanism002.html
// https://www.yamaha.com/en/musical_instrument_guide/common/images/trumpet/fingering.pdf
// https://pressbooks.palni.org/brasstechniquesandpedagogy/chapter/tone-production-fundamentals-on-brass-instruments/
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.values(value).forEach(freeze);Object.freeze(value);
 }
 return value;
};
const TICKS=12, GLIDE_MS=90;
const VOICE=Object.freeze({wave:'triangle',gain:.135,attackMs:18,releaseMs:35});
const TRANSPOSE=-2;
const VALVES=freeze([
 {id:'open',label:'空阀',pressed:[]},{id:'v2',label:'第二阀',pressed:[2]},
 {id:'v23',label:'第二、三阀',pressed:[2,3]},{id:'v13',label:'第一、三阀',pressed:[1,3]}
]);
const OFFSET=Object.freeze({open:0,v2:-1,v23:-4,v13:-5});
const PARTIALS=freeze([2,3,4,5]);
const OPEN_WRITTEN=Object.freeze({2:60,3:67,4:72,5:76});
const JOINS=freeze([
 {id:'step',label:'直接换分音，不再起音'},
 {id:'reattack',label:'重新起音'},
 {id:'glide',label:'连续滑过中间音高'}
]);
const NOTES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const noteName=midi=>NOTES[midi%12]+(Math.floor(midi/12)-1);
const hz=midi=>440*2**((midi-69)/12);
function details(writtenMidi){
 const concertMidi=writtenMidi+TRANSPOSE;
 return {writtenMidi,writtenName:noteName(writtenMidi),concertMidi,concertName:noteName(concertMidi)};
}
export function pitchFor(valve,partial){
 if(typeof valve!=='string'||!Object.hasOwn(OFFSET,valve)||!PARTIALS.includes(partial))return null;
 return freeze(details(OPEN_WRITTEN[partial]+OFFSET[valve]));
}
function make(id,title,tickMs,requiredValve,rows){
 return {id,title,tickMs,ticks:TICKS,durationMs:tickMs*TICKS,requiredValve,
  valveOptions:VALVES,partialOptions:PARTIALS,joinOptions:JOINS,glideMs:GLIDE_MS,
  slots:rows.map(([startTick,endTick,writtenMidi],index)=>({
   id:'n'+(index+1),index,startTick,endTick,atMs:startTick*tickMs,endMs:endTick*tickMs,
   ...details(writtenMidi)
  }))};
}
const STUDY=freeze({
 guide:make('guide','导练 · 空阀上行再回落',200,'open',[[1,3,60],[3,5,67],[5,7,72],[7,10,67]]),
 transfer:make('transfer','迁移 · 第二阀先下行再回升',240,'v2',
  [[1,2,71],[2,4,66],[4,7,59],[7,8,66],[8,11,71]])
});
export const getStudy=id=>typeof id==='string'&&Object.hasOwn(STUDY,id)?STUDY[id]:null;
const finiteIndex=(i,max)=>Number.isInteger(i)&&i>=0&&i<max;
const ACTIONS=freeze({valve:VALVES.map(v=>v.id),partial:PARTIALS,join:JOINS.map(j=>j.id)});
const drafts=new WeakSet();
function wrap(id,rows){
 const d=freeze({caseId:id,rows});drafts.add(d);return d;
}
export function emptyDraft(id){
 const s=getStudy(id);
 return s?wrap(id,s.slots.map(()=>({valve:null,partial:null,join:null}))):null;
}
const matches=(id,draft)=>drafts.has(draft)&&draft.caseId===id;
const shape=action=>Boolean(action&&typeof action==='object'
 &&(Object.getPrototypeOf(action)===Object.prototype||Object.getPrototypeOf(action)===null)
 &&Reflect.ownKeys(action).length===3&&['type','slot','value'].every(key=>Object.hasOwn(action,key)));
export function update(id,draft,action){
 if(!matches(id,draft)||!shape(action))return null;
 const {type,slot,value}=action;
 if(!finiteIndex(slot,draft.rows.length)||typeof type!=='string'||!Object.hasOwn(ACTIONS,type)
  ||(type==='join'&&slot===0)||(value!==null&&!ACTIONS[type].includes(value)))return null;
 if(draft.rows[slot][type]===value)return draft;
 return wrap(id,draft.rows.map((r,i)=>i===slot?{...r,[type]:value}:r));
}

function heardSlots(s,draft,reference){
 return s.slots.map((target,index)=>{
  const {id,startTick,endTick,atMs,endMs}=target;
  const r=reference?{valve:null,partial:null,join:null}:draft.rows[index];
  const d=reference?details(target.writtenMidi):pitchFor(r.valve,r.partial);
  return {id,index,startTick,endTick,atMs,endMs,valve:r.valve,partial:r.partial,join:r.join,
   writtenMidi:d?.writtenMidi??null,writtenName:d?.writtenName??null,
   concertMidi:d?.concertMidi??null,concertName:d?.concertName??null};
 });
}
const complete=(rows)=>rows.every((r,i)=>r.valve!==null&&r.partial!==null&&(i===0||r.join!==null));
export function grade(id,draft){
 const s=getStudy(id);
 if(!s||!matches(id,draft))return null;
 const rows=heardSlots(s,draft,false);
 const notes=rows.map((r,i)=>{
  const previous=rows[i-1];
  return {
   index:i, id:r.id,
   pitch:r.writtenMidi===null?null:r.writtenMidi===s.slots[i].writtenMidi,
   fixedValve:r.valve===null?null:r.valve===s.requiredValve,
   crossPartial:!previous||previous.partial===null||r.partial===null?null:previous.partial!==r.partial,
   singleAttack:!previous||r.join===null?null:r.join!=='reattack',
   discrete:!previous||r.join===null?null:r.join!=='glide'
  };
 });
 const pitch=notes.every(r=>r.pitch===true);
 const fixedValve=notes.every(r=>r.fixedValve===true);
 const crossPartial=notes.slice(1).every(r=>r.crossPartial===true);
 const singleAttack=notes.slice(1).every(r=>r.singleAttack===true);
 const discrete=notes.slice(1).every(r=>r.discrete===true);
 const filled=complete(rows);
 return freeze({complete:filled,pitch,fixedValve,crossPartial,singleAttack,discrete,notes,
  passed:filled&&pitch&&fixedValve&&crossPartial&&singleAttack&&discrete});
}
const point=(atMs,midi,curve='set')=>({atMs,midi,hz:hz(midi),curve});
function carrier(id,role,atMs,endMs,points){
 return {id,role,atMs,endMs,durationMs:endMs-atMs,...VOICE,points};
}
export function auditionPlan(id,draft=null,scope='draft'){
 const s=getStudy(id);
 if(!s||(scope!=='draft'&&scope!=='reference')||
  (draft!==null&&!matches(id,draft))||(scope==='draft'&&draft===null))return null;
 const ref=scope==='reference',slots=heardSlots(s,draft,ref);
 const filled=ref||complete(slots), events=[];
 const withAttack=slots.map((r,i)=>({...r,attack:filled&&(ref||i===0||r.join==='reattack')}));
 if(filled){
  let sequence=[],start=0;
  const close=(endMs,hold)=>{
   sequence.push(point(endMs,hold));
   events.push(carrier(scope+'-'+events.length,ref?'reference':'trumpet',start,endMs,sequence));
  };
  for(const [i,r] of withAttack.entries()){
   if(r.attack){
    if(i)close(r.atMs,withAttack[i-1].concertMidi);
    start=r.atMs;sequence=[point(start,r.concertMidi)];
   }else if(r.join==='glide'){
    sequence.push(point(r.atMs-GLIDE_MS,withAttack[i-1].concertMidi));
    sequence.push(point(r.atMs,r.concertMidi,'exponential'));
   }else{
    // The plateau boundary changes only frequency; the same envelope continues.
    sequence.push(point(r.atMs,r.concertMidi));
   }
  }
  const last=withAttack.at(-1);
  close(last.endMs,last.concertMidi);
 }
 return freeze({id,scope,durationMs:s.durationMs,tickMs:s.tickMs,complete:filled,
  attacks:events.length,slots:withAttack,events});
}
