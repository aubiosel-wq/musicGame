// Two fictional score briefs. Printed cue notes never schedule another voice.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const IDS=['a','b','c'], WINDOWS=['m1','m2','m3'], MODES=['full','absent'], SCOPES=['mix','melody','bass'];
const LEAD=80;
const chairs=IDS.map(id=>({id,label:'演奏席 '+id.toUpperCase()}));
function make(id,title,tickMs,ticksPerBar,durationMs,absentChair,targetMeasure,melody,bass,backupByCard){
 const alternate=absentChair==='a'?'c':'a';
 const windows=WINDOWS.map((id,i)=>({id,label:'第 '+(i+1)+' 小节',fromTick:i*ticksPerBar,toTick:(i+1)*ticksPerBar}));
 const notes=[['melody',melody],['bass',bass]].flatMap(([role,rows])=>rows.map(([atTick,endTick,midi],i)=>({
  id:(role==='melody'?'lead':'bass')+(i+1),role,atTick,endTick,midi,measure:WINDOWS[Math.floor(atTick/ticksPerBar)]
 }))).sort((a,b)=>a.atTick-b.atTick);
 const printedCues=notes.filter(n=>n.measure===targetMeasure&&n.role==='melody').map(n=>({noteId:n.id,chair:alternate}));
 const cards=IDS.map((id,i)=>({id,label:'谱卡 '+id.toUpperCase(),
  assignments:Object.fromEntries(notes.map(n=>[n.id,n.role==='bass'?'b':backupByCard[i].includes(n.id)?alternate:absentChair])),
  printedCues
 }));
 return {id,title,durationMs,tickMs,ticksPerBar,brief:{absentChair,targetMeasure},chairs,windows,notes,cards};
}
const CASES=freeze({
 guide:make('guide','导练 · 松庭排练',150,4,1960,'a','m2',
  [[0,2,62],[2,4,64],[4,6,67],[6,8,65],[8,10,64],[10,12,62]],
  [[0,4,50],[4,8,48],[8,12,50]],[[],['lead3','lead4'],['lead3','lead5']]),
 transfer:make('transfer','迁移 · 河湾排练',190,3,1870,'c','m3',
  [[0,1,65],[1,3,69],[3,5,67],[5,6,66],[6,7,64],[7,9,62]],
  [[0,3,53],[3,6,50],[6,9,48]],[['lead5','lead6'],['lead4','lead6'],[]])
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
export function update(id,d,a){
 if(!same(id,d)||!shape(a))return null;
 const {type,value}=a;
 if(type==='card'&&(value===null||IDS.includes(value))){
  return value===d.card?d:wrap({caseId:id,card:value,window:null});
 }
 if(type==='window'&&(value===null||(d.card!==null&&WINDOWS.includes(value)))){
  return value===d.window?d:wrap({...d,window:value});
 }
 return null;
}
export function report(id,cardId){
 const s=getStudy(id),c=find(s,cardId);
 if(!c)return null;
 const {absentChair,targetMeasure:measure}=s.brief;
 const required=s.notes.filter(n=>n.measure===measure&&n.role==='melody').map(n=>n.id);
 const retained=required.filter(key=>c.assignments[key]!==absentChair);
 const missing=required.filter(key=>c.assignments[key]===absentChair);
 return freeze({measure,required,retained,missing,coverage:required.length>0&&missing.length===0});
}
export function grade(id,d){
 if(!same(id,d))return null;
 const r=report(id,d.card),complete=d.card!==null&&d.window!==null;
 const coverage=r?.coverage??false,window=Boolean(r&&r.measure===d.window);
 return freeze({complete,coverage,window,passed:complete&&coverage&&window});
}
export function auditionPlan(id,cardId,mode='full',scope='mix'){
 const s=getStudy(id),c=find(s,cardId);
 if(!c||!MODES.includes(mode)||!SCOPES.includes(scope))return null;
 const events=s.notes.filter(n=>
  (scope==='mix'||scope===n.role)&&(mode==='full'||c.assignments[n.id]!==s.brief.absentChair)
 ).map(n=>({id:n.id,role:n.role,chair:c.assignments[n.id],atMs:LEAD+n.atTick*s.tickMs,endMs:LEAD+n.endTick*s.tickMs,
  midi:n.midi,hz:440*2**((n.midi-69)/12),gain:n.role==='melody'?.09:.07,attackMs:12,releaseMs:38,wave:'sine'}));
 return freeze({id,card:cardId,mode,scope,durationMs:s.durationMs,events});
}
