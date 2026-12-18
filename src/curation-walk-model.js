const f=Object.freeze;
const node=(id,name,x,z)=>f({id,name,x,z});
export const NODES=f({
  foyer:node('foyer','入口',0,.15),
  lift:node('lift','升降平台',-.65,.34),
  ramp:node('ramp','外廊坡道',.7,.35),
  stair:node('stair','舞台台阶',0,.36),
  rest:node('rest','安静缓冲区',-.58,.68),
  arcade:node('arcade','内廊坡道',.7,.69),
  stage:node('stage','共赏席',0,.9),
});
const edge=(a,b,minutes,attributes={})=>f({a,b,id:[a,b].sort().join(':'),minutes,stepFree:true,quiet:true,...attributes});
export const EDGES=f([
  edge('foyer','lift',2),edge('lift','rest',1),edge('rest','stage',2),
  edge('foyer','ramp',3),edge('ramp','arcade',1),edge('arcade','stage',2),
  edge('foyer','stair',1,{stepFree:false}),edge('stair','stage',1,{stepFree:false}),
  edge('ramp','rest',2,{quiet:false}),edge('lift','arcade',2,{quiet:false}),
  edge('rest','arcade',3),
]);
const item=(id,label,cost,offers)=>f({id,label,cost,offers:f(offers)});
export const SUPPORT=f([
 item('dual','现场字幕＋纸本导览',4,['captions','paper']),
 item('paper','印制大字导览',2,['paper']),
 item('captions','现场字幕',3,['captions']),
 item('stream','线上转播',6,[]),
]);
const round=(o)=>f({...o,need:f(o.need),closed:f(o.closed),affected:f(o.affected)});
export const CASES=f({
 matinee:round({id:'matinee',label:'午间室内乐',budget:7,base:3,minutes:6,need:['captions','paper'],closed:['foyer:lift'],affected:['foyer:ramp'],brief:'午间演出需要字幕和纸本。突发演练：升降平台关闭，外廊仍开但临时扩声会影响已确认的低噪需求。'}),
 evening:round({id:'evening',label:'晚间新作导聆',budget:5,base:3,minutes:7,need:['paper'],closed:['foyer:ramp'],affected:['ramp:rest'],brief:'晚场资源只够满足纸本导览。突发演练：外廊入口关闭，内院扩声隔离仍未完成。'}),
});
// An open, separate approach avoids putting both plans through the same first gate.
// The second edge becomes quiet after a room-side mitigation scheduled by the curator.
export const MITIGATION=f({id:'side-isolation',label:'将临时扩声移出通过路径',cost:0});
const ids=new Set(Object.keys(NODES));
const matchEdge=(a,b)=>EDGES.find(e=>(e.a===a&&e.b===b)||(e.b===a&&e.a===b));

export function routeFor(c,path,emergency=false,mitigation=false){
 const issues=[],steps=[];let minutes=0;
 const add=(key)=>{if(!issues.includes(key))issues.push(key);};
 if(!Array.isArray(path)||path.some(x=>!ids.has(x)))return {issues:['invalid'],steps,minutes};
 if(path[0]!=='foyer'||path.at(-1)!=='stage'||path.length<3)add('endpoints');
 if(new Set(path).size!==path.length)add('loop');
 for(const [i,a] of path.slice(0,-1).entries()){
  const b=path[i+1],e=matchEdge(a,b);
  if(!e){add('disconnected');break;}
  if(!e.stepFree){add('stairs');break;}
  if(emergency&&c.closed.includes(e.id)){add('closed');break;}
  if(!e.quiet||(emergency&&c.affected.includes(e.id)&&!mitigation)){add('noise');break;}
  minutes+=e.minutes;steps.push({a,b,minute:minutes});
 }
 if(minutes>c.minutes)add('late');
 return {issues,steps,minutes};
}

export function assess(c,v){
 const supports=Array.isArray(v.support)?v.support:[];
 const chosen=SUPPORT.filter(s=>supports.includes(s.id));
 const resources=chosen.flatMap(x=>x.offers);
 const cost=c.base+chosen.reduce((a,x)=>a+x.cost,0);
 const covered=c.need.every(x=>resources.includes(x)),budget=cost<=c.budget;
 const both=Array.isArray(v.primary)&&Array.isArray(v.backup);
 const distinct=both&&v.primary[1]!==v.backup[1]&&v.primary[1]!=null&&v.backup[1]!=null;
 const normal=routeFor(c,v.primary),emergency=routeFor(c,v.backup,true,v.mitigation===true);
 return {covered,budget,cost,distinct,normal,emergency,accepted:covered&&budget&&distinct&&!normal.issues.length&&!emergency.issues.length};
}
