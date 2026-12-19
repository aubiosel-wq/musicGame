// Original local geometry. This corridor changes physical viewpoint only;
// the two rooms still own independent scores, choices, audio and progress.
const WALK = Symbol('pedal-corridor-walk');
const SPEED = 2.4;

function freezeTree(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

const point = (x,z) => ({x,z});
const world = (id,label,x,z) => ({id,label,position:point(x,z)});
const waypoints = [
  world('entry','排练廊入口',0,3.30),
  world('junction','双向分流点',0,1.10),
  world('center','中踏板门前',-2.60,-.32),
  world('right','右踏板门前',2.60,-.32),
];
const place = Object.fromEntries(waypoints.map((w)=>[w.id,w]));
const edge = (from,to) => {
  const a=place[from].position,b=place[to].position;
  return { from,to,durationMs:Math.ceil(1000*Math.hypot(b.x-a.x,b.z-a.z)/SPEED) };
};
const edges = [edge('entry','junction'),edge('junction','center'),edge('junction','right')];
const bounds = (id,minX,maxX,minZ,maxZ) => ({id,minX,maxX,minZ,maxZ});
const worldPlan = freezeTree({
  floor:{ minX:-4.20,maxX:4.20,minZ:-2.10,maxZ:4.05 },
  walkerRadius:.24,
  waypoints,edges,
  obstacles:[
    bounds('acoustic-screen',-.78,.78,-1.68,-.10),
    bounds('west-bench',-3.85,-3.22,-.60,.55),
    bounds('east-bench',3.22,3.85,-.60,.55),
  ],
});

const doors = freezeTree({
  center:{
    id:'center',label:'中踏板选择延音室',position:point(-2.60,-1.36),
    href:'./sostenuto-select-studio.html',
  },
  right:{
    id:'right',label:'右踏板延音练习室',position:point(2.60,-1.36),
    href:'./damper-pedal-rail.html',
  },
});

const accessibleDoor = (state) =>
  state && !state.motion && Object.hasOwn(doors,state.id) ? doors[state.id] : null;

const nearby = Object.fromEntries(waypoints.map(({id})=>[id,freezeTree(edges.flatMap(({from,to,durationMs})=>
  from===id ? [{id:to,label:place[to].label,durationMs}] :
    to===id ? [{id:from,label:place[from].label,durationMs}] : []))]));
const noMoves=Object.freeze([]);

// The immutable token encodes no caller data. It cannot be restored from an
// href, browser storage, or a plain object pretending to be an approach point.
function walkState(id,motion=null) {
  const state=freezeTree({id,motion});
  return Object.freeze(Object.defineProperty({},WALK,{value:state}));
}

export function getCorridor() {
  return worldPlan;
}

export function enterCorridor() {
  return walkState('entry');
}

export function startMove(state,to) {
  const current=state?.[WALK];
  if (!current || current.motion) return null;
  const route=nearby[current.id].find(({id})=>id===to);
  if (!route) return null;
  return walkState(current.id,{from:current.id,to,elapsedMs:0,durationMs:route.durationMs});
}

export function advanceMove(state,elapsedMs) {
  const current=state?.[WALK];
  const motion=current?.motion;
  if (!motion || typeof elapsedMs!=='number' || !Number.isFinite(elapsedMs) || elapsedMs<motion.elapsedMs)
    return null;
  if (elapsedMs>=motion.durationMs) return walkState(motion.to);
  if (elapsedMs===motion.elapsedMs) return state;
  return walkState(current.id,{...motion,elapsedMs});
}

export function cancelMove(state) {
  const current=state?.[WALK];
  if (!current) return null;
  return current.motion ? walkState(current.id) : state;
}

export function getView(state) {
  const current=state?.[WALK];
  if (!current) return null;
  const {id,motion}=current;
  const {label,position:start}=place[id];
  const door=accessibleDoor(current);
  let position=start;
  if (motion) {
    const goal=place[motion.to].position;
    const ratio=motion.elapsedMs/motion.durationMs;
    position=point(start.x+(goal.x-start.x)*ratio,start.z+(goal.z-start.z)*ratio);
  }
  return freezeTree({
    id,label,position,moving:motion,moves:motion?noMoves:nearby[id],
    door:door?{id:door.id,label:door.label,position:door.position}:null,
  });
}

export function openDoor(state,doorId) {
  const door=accessibleDoor(state?.[WALK]);
  return door && door.id===doorId ? door.href : null;
}
