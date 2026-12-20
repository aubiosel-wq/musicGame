// One ideal line barrier and two authored test tones; not physical room acoustics.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const IDS=['a','b','c'], TYPES=['path','low','high'], PATHS=['clear','blocked','edge'];
const MODES=['draft','dry','uniform','scene'], PCTS=[0,25,50,75,100], DURATION=720;
const point=(x,z)=>({x,z});
const dry={low:100,high:100};
function make(id,title,a,b,positions,low,high,hz){
 return {study:{id,title,durationMs:DURATION,source:point(0,0),wall:{a,b},
  stations:IDS.map((id,i)=>({id,label:'听位 '+id.toUpperCase(),...point(...positions[i])})),
  percentOptions:PCTS,reference:{clear:dry,blocked:{low,high}}},hz};
}
const CASES=freeze({
 guide:make('guide','导练 · 侧墙听位',point(2,1),point(2,3),
  [[6,-6],[6,6],[6,3]],75,25,[240,2400]),
 transfer:make('transfer','迁移 · 转向屏风',point(-3,2),point(-1,2),
  [[-6,6],[6,6],[-6,4]],50,25,[300,3000])
});
const lookup=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
export const getStudy=id=>lookup(id)?.study??null;
const sub=(p,q)=>point(p.x-q.x,p.z-q.z), cross=(a,b)=>a.x*b.z-a.z*b.x;
export function pathEvidence(id,station){
 const s=getStudy(id),p=s?.stations.find(p=>p.id===station);
 if(!p)return null;
 const ray=sub(p,s.source),wall=sub(s.wall.b,s.wall.a),offset=sub(s.wall.a,s.source);
 const distanceSquared=ray.x*ray.x+ray.z*ray.z;
 let denom=cross(ray,wall),t=cross(offset,wall),u=cross(offset,ray);
 if(denom<0){denom=-denom;t=-t;u=-u;}
 // The open source-to-listener segment must meet the wall segment.
 if(t<=0||t>=denom||u<0||u>denom)return freeze({path:'clear',intersection:null,distanceSquared});
 const path=u===0||u===denom?'edge':'blocked';
 return freeze({path,intersection:point(s.source.x+ray.x*t/denom,s.source.z+ray.z*t/denom),distanceSquared});
}
function values(s,path){return path==='blocked'?s.reference.blocked:s.reference.clear;}
const receipts=new WeakSet();
function wrap(d){freeze(d);receipts.add(d);return d;}
const same=(id,d)=>receipts.has(d)&&d.caseId===id;
export function emptyDraft(id){
 return lookup(id)?wrap({caseId:id,rows:Object.fromEntries(IDS.map(key=>[key,{path:null,low:null,high:null}]))}):null;
}
function shape(a){
 if(!a||typeof a!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(a)))return false;
 const p=Object.getOwnPropertyDescriptors(a);
 return Reflect.ownKeys(p).length===3&&['type','station','value'].every(k=>Object.hasOwn(p,k)&&Object.hasOwn(p[k],'value'));
}
export function update(id,d,a){
 if(!same(id,d)||!shape(a))return null;
 const {type,station,value}=a;
 if(!IDS.includes(station)||!TYPES.includes(type)||(value!==null&&!(type==='path'?PATHS:PCTS).includes(value)))return null;
 const row=d.rows[station];
 return value===row[type]?d:wrap({...d,rows:{...d.rows,[station]:{...row,[type]:value}}});
}
export function grade(id,d){
 if(!same(id,d))return null;
 const s=getStudy(id);
 const rows=Object.fromEntries(IDS.map(key=>{
  const r=d.rows[key], evidence=pathEvidence(id,key), expected=values(s,evidence.path);
  const complete=TYPES.every(k=>r[k]!==null),path=r.path===evidence.path;
  const low=r.low===expected.low,high=r.high===expected.high;
  return [key,{complete,path,low,high,passed:complete&&path&&low&&high}];
 }));
 return freeze({complete:IDS.every(key=>rows[key].complete),rows,passed:IDS.every(key=>rows[key].passed)});
}
export function auditionPlan(id,d,station,mode='scene'){
 const c=lookup(id);
 if(!c||!IDS.includes(station)||!MODES.includes(mode)||(d!==null&&!same(id,d)))return null;
 const s=c.study;
 let low,high;
 if(mode==='uniform'){
  const b=s.reference.blocked;
  // Equal designed two-tone energy, not equal perceived loudness.
  low=high=Math.sqrt((b.low*b.low+b.high*b.high)/2);
 }else{
  const r=mode==='draft'?d?.rows[station]:mode==='scene'?values(s,pathEvidence(id,station).path):dry;
  if(!r||r.low===null||r.high===null)return null;
  ({low,high}=r);
 }
 const events=[['low',low],['high',high]].map(([band,percent],i)=>({
  band,atMs:60,endMs:660,hz:c.hz[i],gain:percent/100,attackMs:30,releaseMs:50,wave:'sine'
 }));
 return freeze({id,station,mode,durationMs:DURATION,events});
}
