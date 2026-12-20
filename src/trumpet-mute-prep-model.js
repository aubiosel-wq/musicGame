// Original same-pitch teaching timbres and score clocks, not measured mutes.
// Juilliard's historical trumpet standards (p.43) are contextual, not credit.
// https://www.juilliard.edu/sites/default/files/technical_standards.pdf#page=43
// https://www.deniswick.com/blog/7-pro-tips-to-maximize-your-trumpet-mute-experience
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const TICKS=16;
const mutes=freeze([{id:'open',label:'不装弱音器'},{id:'straight',label:'直式弱音器'},{id:'cup',label:'杯式弱音器'}]);
const tickOptions=freeze(Array.from({length:TICKS},(_,i)=>i));
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const name=p=>names[p%12]+(Math.floor(p/12)-1);
const hz=p=>440*2**((p-69)/12);
const DESKS=freeze([{id:'desk-a',label:'谱台 A',pan:-.42},{id:'desk-b',label:'谱台 B',pan:.42}]);
const profiles=freeze(Object.fromEntries(Object.entries({
 open:[8,4,2,1,1],straight:[5,6,5,-3,2],cup:[10,3,2,1,-1]
}).map(([id,weights])=>{
 const norm=Math.sqrt(weights.reduce((n,x)=>n+x*x,0));
 return [id,weights.map(x=>x/norm)];
})));
function make(id,title,tickMs,initialMute,targetMute,midi,noteRows,deskTicks,ready,removeTicks,insertTicks,cueMidi){
 const notes=noteRows.map(([atTick,endTick],i)=>({
  id:i?'reentry':'outgoing',atTick,endTick,atMs:atTick*tickMs,endMs:endTick*tickMs,
  midi,hz:hz(midi),writtenMidi:midi+2,writtenName:name(midi+2),concertName:name(midi)
 }));
 const cues=DESKS.map((d,i)=>({id:d.id,label:d.label,tick:deskTicks[i],atMs:deskTicks[i]*tickMs}));
 const publicStudy={
  id,title,tickMs,ticks:TICKS,durationMs:TICKS*tickMs,initialMute,targetMute,
  muteOptions:mutes,tickOptions,notes,cues,readyCue:cues.find(c=>c.id===ready),
  operations:{removeTicks,insertTicks}
 };
 return {publicStudy,cueMidi};
}
const CASES=freeze({
 guide:make('guide','导练 · 直式换杯式',220,'straight','cup',65,[[1,5],[12,15]],[9,11],'desk-b',2,2,57),
 transfer:make('transfer','迁移 · 杯式换直式',270,'cup','straight',67,[[2,4],[11,14]],[9,10],'desk-a',1,3,62)
});
const lookup=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
export const getStudy=id=>lookup(id)?.publicStudy??null;
const fields=freeze({
 mute:mutes.map(m=>m.id),removeTick:tickOptions,insertTick:tickOptions,cue:DESKS.map(d=>d.id)
});
const branded=new WeakSet();
function wrap(object){freeze(object);branded.add(object);return object;}
export const emptyDraft=id=>getStudy(id)?wrap({caseId:id,mute:null,removeTick:null,insertTick:null,cue:null}):null;
const same=(id,draft)=>branded.has(draft)&&draft.caseId===id;
const shape=a=>Boolean(a&&typeof a==='object'
 &&(Object.getPrototypeOf(a)===Object.prototype||Object.getPrototypeOf(a)===null)
 &&Reflect.ownKeys(a).length===2&&['type','value'].every(k=>Object.hasOwn(a,k)));
export function update(id,draft,a){
 if(!same(id,draft)||!shape(a))return null;
 const {type,value}=a;
 if(typeof type!=='string'||!Object.hasOwn(fields,type)||(value!==null&&!fields[type].includes(value)))return null;
 return draft[type]===value?draft:wrap({...draft,[type]:value});
}
function intent(s,d){
 const desired=d?.mute??null,a=d?.removeTick??null,b=d?.insertTick??null,cue=d?.cue??null;
 const open=desired==='open',usesInsert=desired!==null&&!open;
 const requireEnd=a!==null&&(open?b===null:usesInsert&&b!==null);
 const complete=requireEnd&&cue!==null;
 const reentry=s.notes[1],silenceAt=s.notes[0].endTick,deadline=reentry.atTick;
 const removeEnd=a===null?null:a+s.operations.removeTicks;
 const insertEnd=b===null?null:b+s.operations.insertTicks;
 const removeFits=a!==null&&a>=silenceAt&&removeEnd<=deadline;
 const ordered=requireEnd&&(open||removeEnd<=b);
 const insertFits=usesInsert&&b!==null&&removeFits&&removeEnd<=b&&insertEnd<=deadline;
 const rest=removeFits&&(open?b===null:insertFits);
 let actual=s.initialMute;
 if(removeFits)actual='open';
 if(insertFits)actual=desired;
 const readyTick=rest?(open?removeEnd:insertEnd):null;
 const action=(id,atTick,endTick,applied,mute)=>({id,atTick,endTick,
  atMs:atTick*s.tickMs,endMs:endTick*s.tickMs,applied,mute});
 const actions=[
  ...(a===null?[]:[action('remove',a,removeEnd,removeFits,s.initialMute)]),
  ...(b===null?[]:[action('insert',b,insertEnd,insertFits,usesInsert?desired:null)])
 ];
 return {complete,ordered:Boolean(ordered),rest:Boolean(rest),identity:desired===s.targetMute,
  readyByCue:readyTick!==null&&readyTick<=s.readyCue.tick,cue:cue===s.readyCue.id,
  atEntry:actual===s.targetMute,readyTick,actions,entry:{atTick:deadline,atMs:reentry.atMs,mute:actual}};
}
export function grade(id,draft){
 const s=getStudy(id);
 if(!s||!same(id,draft))return null;
 const {complete,ordered,rest,identity,readyByCue,cue,atEntry,readyTick,entry}=intent(s,draft);
 return freeze({complete,identity,ordered,rest,readyByCue,cue,atEntry,readyTick,actualMute:entry.mute,
  passed:complete&&identity&&ordered&&rest&&readyByCue&&cue&&atEntry});
}
const playScopes=['mix','trumpet','target','ensemble','sample-open','sample-straight','sample-cup','sample-quiet-open'];
function trumpet(n,mute,scale=1){
 const {id,atTick,endTick,atMs,endMs,midi,hz}=n;
 return {id,role:'trumpet',desk:null,atTick,endTick,atMs,endMs,durationMs:endMs-atMs,midi,hz,
  wave:'periodic',harmonics:profiles[mute],mute,gain:.105*scale,pan:0,attackMs:24,releaseMs:50};
}
function cueTone(c,midi){
 return {id:c.id,role:'ensemble',desk:c.id,atTick:c.tick,endTick:null,atMs:c.atMs,endMs:c.atMs+100,durationMs:100,
  midi,hz:hz(midi),wave:'sine',harmonics:null,mute:null,gain:.072,
  pan:DESKS.find(d=>d.id===c.id).pan,attackMs:6,releaseMs:24};
}
export function auditionPlan(id,draft=null,scope='mix'){
 const c=lookup(id);
 if(!c||!playScopes.includes(scope)||(draft!==null&&!same(id,draft)))return null;
 const s=c.publicStudy,q=intent(s,draft),notes=[],[a,b]=s.notes;
 if(scope==='mix'||scope==='ensemble')notes.push(...s.cues.map(x=>cueTone(x,c.cueMidi)));
 if(scope==='mix'||scope==='trumpet')notes.push(trumpet(a,s.initialMute));
 if(scope==='mix'||scope==='trumpet'||scope==='target')notes.push(trumpet(b,q.entry.mute));
 if(scope.startsWith('sample-')){
  const quiet=scope==='sample-quiet-open';
  notes.push(trumpet(b,quiet?'open':scope.slice(7),quiet ? .5 : 1));
 }
 return freeze({id,scope,durationMs:s.durationMs,tickMs:s.tickMs,actions:q.actions,entry:q.entry,
  readyTick:q.readyTick,events:notes.sort((x,y)=>x.atMs-y.atMs||x.id.localeCompare(y.id))});
}
