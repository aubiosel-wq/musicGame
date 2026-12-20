// The two lesson links are contextual; these are neutral original oscillators,
// not source notes, actual instrument ranges, or recorded playing.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const CLOCK=freeze({startMs:200,moveMs:620,seamMs:980,endMs:1550});
const DURATION=1840;
const MARKS=[200,620,710,800,890,980,1550];
const CARD=['A','B','C'];
const LABELS=freeze(CARD.map(id=>({id,label:'样本 '+id})));
const MODES=[
 ['glide','step','restart'],['glide','restart','step'],['step','glide','restart'],
 ['step','restart','glide'],['restart','glide','step'],['restart','step','glide']
];
const CASES={
 guide:{title:'导练 · 同一对频率上行',startHz:300,endHz:450},
 transfer:{title:'换序 · 同一对频率下行',startHz:450,endHz:300}
};
const list=rows=>rows.map(([id,label])=>({id,label}));
const options=freeze({
 held:list([['partial','分音层不变'],['valves','阀组／通路不变']]),
 changed:list([['tube','滑管位置／相对管长'],['partial','分音层']]),
 sound:list([['intermediate','经过中间频率'],['step','只换音高，不再起音'],['restart','边界再次起音']])
});
const markerOptions=freeze(MARKS.map(id=>({id,label:id+' ms'})));
const tuning=freeze({wave:'triangle',gain:.135,attackMs:18,releaseMs:35});
function study(id,order){
 if(typeof id!=='string'||!Object.hasOwn(CASES,id)||!Number.isInteger(order)
  ||order<0||order>=MODES.length)return null;
 return CASES[id];
}
function variant(id,order,card){
 return study(id,order)&&CARD.includes(card)?MODES[order][CARD.indexOf(card)]:null;
}
export function getStudy(id,order=0){
 const x=study(id,order);
 return x?freeze({id,order,...x,durationMs:DURATION,clock:CLOCK,cards:LABELS,markerOptions,options}):null;
}
const fresh=()=>({held:null,changed:null,sound:null,markerMs:null});
const fields=['held','changed','sound','markerMs'];
const branded=new WeakSet();
function wrap(caseId,order,rows){
 const d=freeze({caseId,order,rows});branded.add(d);return d;
}
const same=(id,order,d)=>branded.has(d)&&d.caseId===id&&d.order===order;
export function emptyDraft(id,order=0){
 return study(id,order)?wrap(id,order,Object.fromEntries(CARD.map(c=>[c,fresh()]))):null;
}
const shape=a=>Boolean(a&&typeof a==='object'
 &&(Object.getPrototypeOf(a)===Object.prototype||Object.getPrototypeOf(a)===null)
 &&Reflect.ownKeys(a).length===3&&['type','card','value'].every(k=>Object.hasOwn(a,k)));
export function update(id,order,d,a){
 if(!same(id,order,d)||!shape(a))return null;
 const {type,card,value}=a;
 if(!fields.includes(type)||!CARD.includes(card))return null;
 if(value!==null&&(type==='markerMs'?!MARKS.includes(value):!options[type].some(x=>x.id===value)))return null;
 if(d.rows[card][type]===value)return d;
 return wrap(id,order,{...d.rows,[card]:{...d.rows[card],[type]:value}});
}
const point=(atMs,hz,curve='set')=>({atMs,hz,curve});
const carrier=(id,atMs,endMs,points)=>({id,atMs,endMs,durationMs:endMs-atMs,...tuning,points});
export function auditionPlan(id,order,card){
 const k=variant(id,order,card);
 if(!k)return null;
 const {startHz:lo,endHz:hi}=CASES[id],{startMs,moveMs,seamMs,endMs}=CLOCK;
 let events;
 if(k==='restart')events=[
  carrier('tone-0',startMs,seamMs,[point(startMs,lo),point(seamMs,lo)]),
  carrier('tone-1',seamMs,endMs,[point(seamMs,hi),point(endMs,hi)])
 ];
 else events=[carrier('tone-0',startMs,endMs,[
  point(startMs,lo),...(k==='glide'?[point(moveMs,lo),point(seamMs,hi,'exponential')]:[point(seamMs,hi)]),
  point(endMs,hi)])];
 return freeze({id,order,card,durationMs:DURATION,events});
}
// Optional explanatory diagram after explicit user inspection. Levels are
// schematic ranks, not real tubing distances or physical partial numbers.
export function mechanismPlan(id,order,card){
 const k=variant(id,order,card);
 if(!k)return null;
 const rise=CASES[id].endHz>CASES[id].startHz;
 const level=(fromLevel,toLevel,curve)=>({fromLevel,toLevel,curve});
 return freeze({id,order,card,
  tube:k==='glide'?level(rise?2:1,rise?1:2,'continuous'):level(1,1,'steady'),
  partial:k==='glide'?level(1,1,'steady'):level(rise?1:2,rise?2:1,'discrete')});
}
function acoustic(plan){
 const {events}=plan;
 if(events.length===2)return {sound:'restart',target:events[1].atMs};
 const points=events[0].points,j=points.findIndex(p=>p.curve==='exponential');
 if(j>0)return {sound:'intermediate',lower:points[j-1].atMs,upper:points[j].atMs};
 return {sound:'step',target:points[1].atMs};
}
export function grade(id,order,d){
 if(!same(id,order,d))return null;
 const rows=Object.fromEntries(CARD.map(card=>{
  const r=d.rows[card], m=mechanismPlan(id,order,card), a=acoustic(auditionPlan(id,order,card));
  const complete=fields.every(k=>r[k]!==null);
  const fixedPartial=m.partial.fromLevel===m.partial.toLevel;
  const held=r.held===(fixedPartial?'partial':'valves'), changed=r.changed===(fixedPartial?'tube':'partial');
  const sound=r.sound===a.sound;
  const placement=r.markerMs!==null&&(a.sound==='intermediate'
   ?a.lower<r.markerMs&&r.markerMs<a.upper:r.markerMs===a.target);
  return [card,{complete,held,changed,sound,placement,passed:complete&&held&&changed&&sound&&placement}];
 }));
 const result={rows};
 for(const k of ['complete','held','changed','sound','placement','passed'])result[k]=CARD.every(c=>rows[c][k]);
 return freeze(result);
}
