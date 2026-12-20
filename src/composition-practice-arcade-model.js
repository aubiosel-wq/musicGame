// Static original composition concourse. It has no room draft, completion,
// score, sound or navigation side effect; opening returns only a local href.
const WALK=Symbol('composition-arcade-walk');
const SPEED=2.8;
const THRESHOLD=1.28;
const ARROWS=['north','east','south','west'];
const EPS=1e-9;

function freezeTree(value){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

const point=(x,z)=>({x,z});
const station=(id,label,x,z)=>({id,label,position:point(x,z)});
const waypoints=[
  station('entry','工坊长廊入口',0,5.65),
  station('concourse','作曲工坊中庭',0,3.45),
  station('row','音列镜廊门前',-3.8,.74),
  station('phase','双轨移相廊门前',0,-.98),
  station('spectrum','频谱织音台门前',3.8,.74),
  station('curriculum','课程证据台前',0,6.55),
];
const locations=Object.fromEntries(waypoints.map((entry)=>[entry.id,entry]));
const distance=(from,to)=>Math.hypot(to.x-from.x,to.z-from.z);
function directionVector(from,to){
  const length=distance(from,to);
  return length>0?point((to.x-from.x)/length,(to.z-from.z)/length):point(0,-1);
}

function edge(from,to,forward,back,knees=[]){
  const path=[locations[from].position,...knees.map(([x,z])=>point(x,z)),locations[to].position];
  const lengths=path.slice(1).map((p,index)=>distance(path[index],p));
  const totalDistance=lengths.reduce((sum,n)=>sum+n,0);
  return {from,to,path,lengths,totalDistance,durationMs:Math.ceil(totalDistance*1000/SPEED),
    directions:{forward,back}};
}
const edges=[
  edge('entry','concourse','north','south'),
  edge('entry','curriculum','south','north'),
  edge('concourse','row','west','east',[[-3,2.55]]),
  edge('concourse','phase','north','south',[[.99,2.67],[1.01,.33],[.60,-.63]]),
  edge('concourse','spectrum','east','west',[[3,2.55]]),
];

function door(id,label,kind,x,z,href){
  return {id,label,kind,position:point(x,z),approachThreshold:THRESHOLD,href};
}
const doorRoutes=freezeTree([
  door('row','十二音列镜廊','practice',-3.8,-.42,'./row-mirror-gallery.html'),
  door('phase','双轨移相廊','practice',0,-2.20,'./phase-walk-studio.html'),
  door('spectrum','频谱织音台','practice',3.8,-.42,'./spectral-voicing-studio.html'),
  door('curriculum','作曲研习翼 · 课程证据','reference',0,7.35,'./composition-study-wing.html'),
]);
const publicDoors=doorRoutes.map(({href,...entry})=>entry);
const outsideLinks=freezeTree(doorRoutes.map(({id,label,kind,href})=>({id,label,kind,href})));
const portal=({id,position:{x,z}})=>({id:'portal-'+id,kind:'portal',minX:x-.93,maxX:x+.93,minZ:z-.14,maxZ:z+.14,height:2.72});
const plinth=(id,minX,maxX,minZ,maxZ,height)=>({id,kind:'plinth',minX,maxX,minZ,maxZ,height});
const map=freezeTree({
  floor:{minX:-5.7,maxX:5.7,minZ:-3.4,maxZ:8.25},avatarRadius:.24,waypoints,edges,doors:publicDoors,
  obstacles:[
    plinth('central-process-plinth',-.68,.68,.58,1.68,.90),
    plinth('west-anthology-plinth',-2.60,-1.38,.55,1.40,.58),
    plinth('east-layers-plinth',1.38,2.60,.55,1.40,.58),
    ...doorRoutes.map(portal),
  ],
});

const oriented=Object.fromEntries(waypoints.map(({id})=>[id,edges.flatMap((edge)=>{
  if(id===edge.from)return [{id:edge.to,edge,direction:edge.directions.forward,path:edge.path,lengths:edge.lengths}];
  if(id===edge.to)return [{id:edge.from,edge,direction:edge.directions.back,path:[...edge.path].reverse(),
    lengths:[...edge.lengths].reverse()}];
  return [];
})]));
const moves=Object.fromEntries(waypoints.map(({id})=>[id,freezeTree(oriented[id].map(({id:next,edge,direction})=>
  ({id:next,label:locations[next].label,direction,durationMs:edge.durationMs})))]));
const noMoves=Object.freeze([]);

export function getArcade(){return map;}
export function getDirectLinks(){return outsideLinks;}

function token(value){
  return Object.freeze(Object.defineProperty({},WALK,{value:freezeTree(value)}));
}

function locate(id,facing){
  const position=locations[id].position;
  const door=publicDoors.find((entry)=>entry.id===id);
  return token({id,position,facing:door?directionVector(position,door.position):facing,motion:null});
}

export function enterArcade(){
  return locate('entry',point(0,-1));
}

function routeToward(id,to){
  return oriented[id].find((route)=>route.id===to);
}

export function startMove(state,to){
  const current=state?.[WALK];
  if(!current||current.motion)return null;
  const route=routeToward(current.id,to);
  if(!route)return null;
  const motion={
    from:current.id,to,direction:route.direction,durationMs:route.edge.durationMs,elapsedMs:0,
    totalDistance:route.edge.totalDistance,distance:0,segmentIndex:0,segmentProgress:0,
  };
  return token({...current,motion});
}

export function moveDirection(state,direction){
  const current=state?.[WALK];
  if(!current||current.motion||!ARROWS.includes(direction))return null;
  const route=oriented[current.id].find((entry)=>entry.direction===direction);
  return route?startMove(state,route.id):null;
}

function walkAt(route,amount){
  const {path,lengths}=route;
  let walked=0;
  for(let index=0;index<lengths.length;index++){
    const length=lengths[index],end=walked+length;
    if(amount<end-EPS||index===lengths.length-1){
      const part=Math.max(0,Math.min(1,(amount-walked)/length));
      const from=path[index],to=path[index+1];
      return {
        position:part===0?from:part===1?to:point(from.x+(to.x-from.x)*part,from.z+(to.z-from.z)*part),
        facing:directionVector(from,to),segmentIndex:index,segmentProgress:part,
      };
    }
    walked=end;
  }
}

export function advanceMove(state,elapsedMs){
  const current=state?.[WALK];
  const motion=current?.motion;
  if(!motion||typeof elapsedMs!=='number'||!Number.isFinite(elapsedMs)||elapsedMs<motion.elapsedMs)return null;
  if(elapsedMs===motion.elapsedMs)return state;
  const route=routeToward(current.id,motion.to);
  if(elapsedMs>=motion.durationMs)
    return locate(motion.to,directionVector(route.path.at(-2),route.path.at(-1)));
  const travelled=motion.totalDistance*(elapsedMs/motion.durationMs);
  const {position,facing,segmentIndex,segmentProgress}=walkAt(route,travelled);
  return token({...current,
    // Keep the last stationary facing as cancellation restores that pose.
    motion:{...motion,elapsedMs,distance:travelled,segmentIndex,segmentProgress},
    currentPosition:position,currentFacing:facing,
  });
}

export function cancelMove(state){
  const current=state?.[WALK];
  if(!current)return null;
  return current.motion?locate(current.id,current.facing):state;
}

function openable(current){
  if(!current||current.motion)return null;
  const room=doorRoutes.find(({id})=>id===current.id);
  return room&&distance(current.position,room.position)<=room.approachThreshold+EPS?room:null;
}

export function getView(state){
  const current=state?.[WALK];
  if(!current)return null;
  const {id,motion}=current;
  const door=openable(current);
  const initialRoute=motion?routeToward(id,motion.to):null;
  return freezeTree({
    id,label:locations[id].label,position:current.currentPosition??current.position,
    facing:current.currentFacing??(initialRoute?directionVector(initialRoute.path[0],initialRoute.path[1]):current.facing),
    moving:motion,moves:motion?noMoves:moves[id],door:door?publicDoors.find((entry)=>entry.id===door.id):null,
  });
}

export function openDoor(state,id){
  const door=openable(state?.[WALK]);
  return door&&door.id===id?door.href:null;
}
