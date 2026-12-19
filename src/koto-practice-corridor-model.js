// A purely local aisle, not a Showcase route, legacy room unlock or saved score.
// Synthetic demonstrations are newly authored, not real instruments/recordings.
const NODES=[
 {id:'hub',x:0,z:5.65},{id:'junction',x:0,z:3.35},
 {id:'west',x:-2,z:3.35},{id:'east',x:2,z:3.35},
 {id:'press',x:-3.25,z:1.60},{id:'release',x:3.25,z:1.60},
 {id:'middle',x:0,z:1.60},{id:'lineage',x:0,z:-.40},{id:'listening',x:-2.45,z:-.45},
];
const EDGES=[['hub','junction'],['junction','west'],['west','press'],['junction','east'],['east','release'],
 ['junction','middle'],['middle','lineage'],['middle','listening']];
const FLOOR={minX:-5.60,maxX:5.60,minZ:-2.50,maxZ:6.60},RADIUS=.22,ADVANCE_CAP=1.25,EPS=1e-9;
const STATIONS=[
 {id:'press',label:'拨后押弦',href:'./koto-press-studio.html',x:-3.25,z:.72,
  obstacle:{minX:-4.25,maxX:-2.25,minZ:.25,maxZ:1.12}},
 {id:'release',label:'松押余音',href:'./koto-release-studio.html',x:3.25,z:.72,
  obstacle:{minX:2.25,maxX:4.25,minZ:.25,maxZ:1.12}},
 {id:'lineage',label:'文献书架',href:'./koto-lineage-gallery.html',x:0,z:-1.38,
  obstacle:{minX:-1.05,maxX:1.05,minZ:-1.84,maxZ:-.94}},
 {id:'listening',label:'听证廊门',href:'./japanese-score-listening-desk.html',x:-2.45,z:-1.55,
  obstacle:{minX:-3.24,maxX:-1.66,minZ:-1.79,maxZ:-1.30}},
];
const OPTIONS={
 directions:[{id:'up',label:'拨响后上行（起始为空弦）'},{id:'down',label:'拨响后下行（起始已押高）'},{id:'steady',label:'本台起始音高不变'}],
 cutoffs:[{id:'natural',label:'自然余音'},{id:'late',label:'到达后较早止音'},{id:'early',label:'变化当中止音'}],
 docBadges:[{id:'model-only',label:'刚才是本廊的合成提示'},{id:'cannot-prove-origin',label:'不能据此证明原录音、起源或全部流派'}],
};
const CUT={natural:1160,late:940,early:610};
const WALK_META=new WeakMap(),PLAN_META=new WeakMap(),PROOF_META=new WeakMap();
const node=id=>NODES.find(p=>p.id===id);
const station=id=>STATIONS.find(s=>s.id===id);
const selectable=id=>id==='hub'||!!station(id);
const point=({x,z})=>({x,z});
const known=(a,key)=>a.some(v=>v.id===key);
const finite=d=>Number.isFinite(d)&&d>=0;
const deep=o=>{
 if(o&&typeof o==='object'&&!Object.isFrozen(o)){for(const v of Object.values(o))deep(v);Object.freeze(o);}
 return o;
};
export function getCorridor(){
 return {hub:{...node('hub')},nodes:NODES.map(n=>({...n})),edges:EDGES.map(e=>[...e]),
  stations:STATIONS.map(s=>({...s,approach:point(node(s.id)),obstacle:{...s.obstacle}})),
  floor:{...FLOOR},avatarRadius:RADIUS,advanceCap:ADVANCE_CAP,
  options:Object.fromEntries(Object.entries(OPTIONS).map(([k,a])=>[k,a.map(v=>({...v}))]))};
}
function pathBetween(from,target){
 if(!node(from)||!node(target))return null;
 const queue=[[from]],seen=new Set([from]);
 while(queue.length){
  const path=queue.shift(),last=path.at(-1);
  if(last===target){
   const points=path.map(node),ends=[0];
   for(const [i,p] of points.slice(1).entries())ends.push(ends.at(-1)+Math.hypot(p.x-points[i].x,p.z-points[i].z));
   return {from,target,points,ends,length:ends.at(-1)};
  }
  for(const edge of EDGES){
   const other=edge[0]===last?edge[1]:edge[1]===last?edge[0]:null;
   if(other&&!seen.has(other)){seen.add(other);queue.push([...path,other]);}
  }
 }
 return null;
}
function viewAt(route,requested){
 const {points,ends,length:totalDistance,from,target}=route;
 const distance=Math.min(requested,totalDistance),path=points.map(n=>({...n}));
 if(!totalDistance)return {from,target,path,position:point(points[0]),distance,totalDistance,
  progress:0,segmentIndex:null,segmentProgress:0};
 const index=ends.findIndex((end,i)=>i>0&&end>=distance-EPS);
 const start=points[index-1],end=points[index],local=(distance-ends[index-1])/(ends[index]-ends[index-1]);
 const f=Math.max(0,Math.min(1,local)),fraction=f<EPS?0:1-f<EPS?1:f;
 const position=fraction===0?point(start):fraction===1?point(end):
  {x:start.x+(end.x-start.x)*fraction,z:start.z+(end.z-start.z)*fraction};
 return {from,target,path,position,distance,totalDistance,progress:distance/totalDistance,
  segmentIndex:index-1,segmentProgress:fraction};
}
export function walkAt(from,to,distance){
 const route=pathBetween(from,to);
 return route&&finite(distance)?viewAt(route,distance):null;
}

function state(route,distance,status,at,direction,epoch=null){
 const geometry=viewAt(route,distance),value=deep({...geometry,status,at,direction,
  arrived:status==='arrived',journeyProgress:direction==='back'?1-geometry.progress:geometry.progress});
 WALK_META.set(value,{route,epoch});return value;
}
const still=(at,epoch=at==='hub'?null:{})=>state(pathBetween(at,at),0,at==='hub'?'idle':'arrived',at,'out',epoch);
export const createWalk=()=>still('hub');
function arrive(walk,meta,distance){
 const finish=walk.direction==='back'?meta.route.from:meta.route.target;
 return state(meta.route,distance,finish==='hub'?'idle':'arrived',finish,walk.direction,finish==='hub'?null:{});
}
export function updateWalk(walk,action){
 const meta=WALK_META.get(walk),{kind,target,distance}=action??{};
 if(!meta||kind==='reset')return createWalk();
 if(kind==='request'&&walk.at&&selectable(target)&&target!==walk.at&&['idle','arrived','requested'].includes(walk.status)){
  return state(pathBetween(walk.at,target),0,'requested',walk.at,'out',meta.epoch);
 }
 if(kind==='depart'&&(walk.status==='requested'||walk.status==='paused'))
  return state(meta.route,walk.distance,'walking',null,walk.direction);
 if(kind==='pause'&&walk.status==='walking')return state(meta.route,walk.distance,'paused',null,walk.direction);
 if(kind==='cancel'&&walk.status==='requested')return still(walk.at,meta.epoch);
 if(kind==='cancel'&&['walking','paused'].includes(walk.status)&&walk.direction==='out'){
  if(walk.distance<=EPS)return still(meta.route.from);
  return state(meta.route,walk.distance,walk.status,null,'back');
 }
 if(walk.status!=='walking')return walk;
 let next;
 if(kind==='step'){
  next=walk.direction==='back'?[...meta.route.ends].reverse().find(e=>e<walk.distance-EPS):
   meta.route.ends.find(e=>e>walk.distance+EPS);
 }else if(kind==='advance'&&finite(distance)&&distance>0){
  const amount=Math.min(distance,ADVANCE_CAP);
  next=walk.distance+(walk.direction==='back'?-amount:amount);
 }else return walk;
 const finish=walk.direction==='back'?0:meta.route.length;
 if(!Number.isFinite(next)||(walk.direction==='back'?next<=EPS:next>=finish-EPS))return arrive(walk,meta,finish);
 return state(meta.route,next,'walking',null,walk.direction);
}
function visited(walk){
 const meta=WALK_META.get(walk);
 return meta?.epoch&&walk.status==='arrived'&&station(walk.at)?{station:walk.at,epoch:meta.epoch}:null;
}
export function entryHref(walk,destination=walk?.at){
 const v=visited(walk);
 return v&&v.station===destination?station(destination).href:null;
}

const midi=62,baseHz=440*2**((midi-69)/12),attack=180,rampStart=420,rampEnd=780;
function technical(stop,choice){
 const {direction,cutoff}=choice??{};
 if(!known(OPTIONS.directions,direction)||!known(OPTIONS.cutoffs,cutoff))return null;
 const from=direction==='up'?0:direction==='down'?100:stop==='release'?100:0,to=direction==='up'?100:direction==='down'?0:from;
 const end=CUT[cutoff],motion=from!==to;
 const times=[attack,...(motion?[rampStart,rampEnd].filter(at=>at<end):[]),end];
 const knots=times.map(atMs=>{
  const cents=from+(to-from)*Math.max(0,Math.min(1,(atMs-rampStart)/(rampEnd-rampStart)));
  return {atMs,cents,hz:baseHz*2**(cents/1200)};
 });
 return {kind:'synthetic',scope:'pitch',station:stop,direction,cutoff,durationMs:1320,events:[
  {id:'pluck',voice:'main',string:5,midi,pitch:'D4',atMs:attack,durationMs:end-attack,knots},
 ]};
}
const document=()=>({kind:'synthetic',scope:'doc',station:'lineage',durationMs:620,events:[
 {id:'doc-model',voice:'score',part:'document',actor:null,midi:65,atMs:120,durationMs:95},
 {id:'doc-limit',voice:'score',part:'document',actor:null,midi:69,atMs:380,durationMs:95},
]});
export function demoPlan(walk,choice){
 const v=visited(walk);
 if(!v)return null;
 // Arrival opens navigation only at the quiet door. New doors must never
 // accidentally reuse the two technique benches' synthetic evidence.
 const plan=v.station==='lineage'?document():
  ['press','release'].includes(v.station)?technical(v.station,choice):null;
 if(!plan)return null;
 deep(plan);PLAN_META.set(plan,{...v,plan});return plan;
}
export function recordDemo(plan,completed){
 const meta=PLAN_META.get(plan);
 if(completed!==true||!meta)return null;
 const receipt=Object.freeze({});PROOF_META.set(receipt,meta);return receipt;
}
export function demoOutcome(walk,receipt,choice){
 const v=visited(walk),r=PROOF_META.get(receipt);
 if(!v||!r||r.station!==v.station||r.epoch!==v.epoch)return null;
 const p=r.plan;
 if(p.scope==='doc')return deep({station:p.station,scope:'doc',cueCount:p.events.length,historicalEvidence:false});
 if(choice&&(choice.direction!==p.direction||choice.cutoff!==p.cutoff))return null;
 const e=p.events[0],endMs=e.atMs+e.durationMs;
 return deep({station:p.station,scope:'pitch',direction:p.direction,cutoff:p.cutoff,attackCount:p.events.length,
  startCents:e.knots[0].cents,endCents:e.knots.at(-1).cents,atMs:e.atMs,endMs,durationMs:e.durationMs,
  reachedTarget:p.direction==='steady'||endMs>=rampEnd,historicalEvidence:false});
}
export function chooseDocBadge(walk,previous,id){
 if(visited(walk)?.station!=='lineage'||!known(OPTIONS.docBadges,id))return [];
 const old=Array.isArray(previous)?previous:[];
 return OPTIONS.docBadges.filter(b=>b.id===id||old.includes(b.id)).map(b=>b.id);
}
