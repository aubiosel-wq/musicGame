// Original written B-flat clarinet pairs; neutral estimated pitches, not instrumental technique.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const IDS=['a','b','c'], WINDOWS=['m1','m2','m3'], LEAD=80, TRANSPOSE=-2;
const EXERCISES=[
 {id:'as-written',label:'隔离原谱这两音，保留连线与接缝'},
 {id:'reattack',label:'把接缝另作一次新起音'},
 {id:'rest',label:'在接缝另加停顿'}
];
function make(id,title,tickMs,width,direction,written,times,joins,variants){
 const ticks=3*width,windows=WINDOWS.map((id,i)=>({id,label:'第 '+(i+1)+' 小节',fromTick:i*width,toTick:(i+1)*width}));
 const cards=IDS.map((id,k)=>({id,label:'谱卡 '+id.toUpperCase(),
  notes:times.map((bounds,i)=>{
   const [atTick,endTick]=variants[k][i]??bounds,writtenMidi=written[i];
   return {id:'n'+(i+1),atTick,endTick,writtenMidi,concertMidi:writtenMidi+TRANSPOSE};
  }),
  joins:joins[k].map((connection,i)=>({windowId:WINDOWS[i],connection}))
 }));
 return {id,title,ticks,tickMs,durationMs:2*LEAD+ticks*tickMs,
  brief:{direction,connection:'slur',writtenToConcert:TRANSPOSE},windows,cards,exercises:EXERCISES};
}
const CASES=freeze({
 guide:make('guide','导练 · 向上跨过换区处',180,4,'up',[72,74,69,71,69,71],
  [[0,2],[2,4],[4,6],[6,8],[8,9],[10,12]],
  [['slur','reattack','rest'],['slur','slur','rest'],['slur','rest','rest']],[{},{},{2:[4,5]}]),
 transfer:make('transfer','迁移 · 向下回到喉音区',220,3,'down',[71,70,72,71,71,70],
  [[0,1],[2,3],[3,4],[4,6],[6,7],[7,9]],
  [['rest','slur','reattack'],['rest','slur','rest'],['rest','slur','slur']],[{},{5:[8,9]},{}])
});
export const getStudy=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
const find=(s,id)=>s?.cards.find(c=>c.id===id);
const owned=new WeakSet();
function wrap(d){freeze(d);owned.add(d);return d;}
const same=(id,d)=>owned.has(d)&&d.caseId===id;
export function emptyDraft(id){
 return getStudy(id)?wrap({caseId:id,card:null,window:null,exercise:null}):null;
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
  return d.card===value?d:wrap({caseId:id,card:value,window:null,exercise:null});
 }
 if(type==='window'&&(value===null||(d.card!==null&&WINDOWS.includes(value)))){
  return d.window===value?d:wrap({...d,window:value,exercise:null});
 }
 if(type==='exercise'&&(value===null||(d.window!==null&&EXERCISES.some(e=>e.id===value)))){
  return d.exercise===value?d:wrap({...d,exercise:value});
 }
 return null;
}
const throat=m=>m>=67&&m<=70,clarion=m=>m>=71&&m<=74;
export function windowProof(id,cardId,windowId){
 const c=find(getStudy(id),cardId),i=WINDOWS.indexOf(windowId);
 if(!c||i<0)return null;
 const [a,b]=c.notes.slice(i*2,i*2+2),m=a.writtenMidi,n=b.writtenMidi,gapTicks=b.atTick-a.endTick;
 return freeze({written:[m,n],concert:[a.concertMidi,b.concertMidi],direction:m<n?'up':m>n?'down':'same',
  crossing:throat(m)&&clarion(n)||clarion(m)&&throat(n),adjacent:gapTicks===0,
  connection:c.joins[i].connection,gapTicks});
}
export function grade(id,d){
 if(!same(id,d))return null;
 const p=windowProof(id,d.card,d.window),b=getStudy(id).brief;
 const complete=d.card!==null&&d.window!==null&&d.exercise!==null;
 const direction=p?.direction===b.direction,crossing=p?.crossing??false,adjacent=p?.adjacent??false,
  slur=p?.connection===b.connection,exercise=d.exercise==='as-written';
 return freeze({complete,direction,crossing,adjacent,slur,exercise,
  passed:complete&&direction&&crossing&&adjacent&&slur&&exercise});
}
export function auditionPlan(id,d,scope='part'){
 if(!same(id,d)||!['part','excerpt','practice'].includes(scope))return null;
 const s=getStudy(id),c=find(s,d.card),i=WINDOWS.indexOf(d.window);
 if(!c||scope!=='part'&&i<0||scope==='practice'&&d.exercise===null)return null;
 const all=scope==='part',first=all?0:i*2,last=all?c.notes.length:first+2;
 const begin=all?0:s.windows[i].fromTick,finish=all?s.ticks:s.windows[i].toTick;
 const tickMs=s.tickMs*(scope==='practice'?1.5:1),convert=t=>LEAD+(t-begin)*tickMs;
 const events=[];
 for(let k=first;k<last;k++){
  const n=c.notes[k],atMs=convert(n.atTick),endMs=convert(n.endTick),hz=440*2**((n.concertMidi-69)/12);
  const point={atMs,hz},lastEvent=events.at(-1);
  if(k%2===1&&c.joins[(k-1)/2].connection==='slur'&&lastEvent?.endMs===atMs){
   lastEvent.endMs=endMs;lastEvent.points.push(point);
  }else{
   events.push({atMs,endMs,points:[point],gain:.103,attackMs:16,releaseMs:36,wave:'sine'});
  }
 }
 return freeze({id,scope,card:d.card,window:all?null:d.window,durationMs:2*LEAD+(finish-begin)*tickMs,events});
}
