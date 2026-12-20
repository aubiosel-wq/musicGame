// The navigation graph is spatial, not course state. A door never carries data.
const point=(x,z)=>Object.freeze({x,z});
const room=(file,title,blurb,x,z)=>Object.freeze({file:'./'+file,title,blurb,portal:point(x,z)});
export const NODES=Object.freeze({
 bench:point(0,4.20),class:point(-2.18,2.95),rehearsal:point(2.18,2.95),
 rote:point(-3.34,1.29),echo:point(-1.84,-.72),loop:point(3.34,1.29),choir:point(1.84,-.72),
});
export const ROOMS=Object.freeze({
 rote:room('rote-to-note-classroom.html','听奏读谱教室','先按听到的真实起音与延续，写出两小节谱。',-4.34,1.29),
 echo:room('echo-answer-teaching-studio.html','回声答句教案台','保留同一个提示，试做两份不一样且可演奏的答句。',-1.84,-1.73),
 loop:room('teaching-loop-studio.html','教学循环素材台','剪出循环，给讲台与练习桌分别接入需要的材料。',4.34,1.29),
 choir:room('school-choir-release-room.html','合唱句尾排练室','分开两个声部的元音截止和收声，听下句怎样进入。',1.84,-1.73),
});
export const PLACE=Object.freeze({
 bench:Object.freeze(['备课桌','先选一侧：左边准备课堂素材，右边核对实际排练。']),
 class:Object.freeze(['课堂备课廊','要从听到写谱，走近门；要比较两份答句，向内院深处走。']),
 rehearsal:Object.freeze(['排练核对廊','要先备试听素材，走近门；要检查合唱句尾，向内院深处走。']),
});
export const PATHS=Object.freeze(Object.fromEntries(Object.entries({
 bench:{left:'class',right:'rehearsal'},
 class:{left:'rote',up:'echo',right:'bench'},rehearsal:{left:'bench',right:'loop',up:'choir'},
 rote:{right:'class'},echo:{down:'class'},loop:{left:'rehearsal'},choir:{down:'rehearsal'},
}).map(([k,v])=>[k,Object.freeze(v)])));
export const DIRECTION=Object.freeze(['up','left','down','right']);
export const WORLD=Object.freeze({minX:-5,maxX:5,minZ:-2.10,maxZ:5.85,radius:.24,doorRange:1.22,speed:2.8});
const rect=(minX,maxX,minZ,maxZ)=>Object.freeze({minX,maxX,minZ,maxZ});
export const SOLIDS=Object.freeze([
 rect(-.72,.72,.25,2.57),rect(-.91,.91,4.75,5.38),
 rect(-4.72,-3.74,2.30,3.42),rect(3.74,4.72,2.30,3.42),
 rect(-4.46,-4.22,.63,1.95),rect(4.22,4.46,.63,1.95),
 rect(-2.50,-1.18,-1.85,-1.61),rect(1.18,2.50,-1.85,-1.61),
]);
export function initialCourt(){return Object.freeze({at:'bench',motion:null});}
const node=id=>typeof id==='string'&&Object.hasOwn(NODES,id)?NODES[id]:null;
export function courtMove(state,direction,now,{instant=false}={}){
 if(state?.motion||!node(state?.at)||!DIRECTION.includes(direction)||!Number.isFinite(now)||!Object.hasOwn(PATHS[state.at],direction))return null;
 const next=PATHS[state.at][direction],from=node(state.at),to=node(next);
 if(instant)return Object.freeze({at:next,motion:null});
 const duration=Math.hypot(to.x-from.x,to.z-from.z)/WORLD.speed*1000;
 return Object.freeze({at:state.at,motion:Object.freeze({from:state.at,to:next,started:now,duration})});
}
export function courtAdvance(state,now) {
 if(!state?.motion||!Number.isFinite(now))return state;
 return now>=state.motion.started+state.motion.duration?Object.freeze({at:state.motion.to,motion:null}):state;
}
export function courtPosition(state,now){
 const from=node(state?.at);
 if(!from)return null;
 const motion=state.motion;
 if(!motion)return from;
 const isReturn=motion.returning===true;
 const to=node(isReturn?motion.via:motion.to);
 if(!to||!Number.isFinite(now))return from;
 if(isReturn&&now>=motion.started+motion.duration)return from;
 const duration=isReturn?motion.outwardDuration:motion.duration;
 const elapsed=isReturn?motion.duration-Math.max(0,now-motion.started):now-motion.started;
 const p=Math.max(0,Math.min(1,elapsed/duration));
 if(p===0)return from;if(p===1)return to;
 const fraction=p*p*(3-2*p);
 return point(from.x+(to.x-from.x)*fraction,from.z+(to.z-from.z)*fraction);
}
export function courtCancel(state){return state?.motion?Object.freeze({at:state.at,motion:null}):state;}

// Explicit navigation action; controller lifecycle stops still use courtCancel.
// The return clock retraces the visited part of the same easing curve, not a
// new path or a grant to the outbound destination.
export function courtReturn(state,now,{instant=false}={}){
 const m=state?.motion;
 if(!m||m.returning===true||!Number.isFinite(now)||!node(state.at)||m.from!==state.at
   ||!Object.values(PATHS[state.at]).includes(m.to)||!Number.isFinite(m.started)
   ||!Number.isFinite(m.duration)||m.duration<=0)return state;
 const spent=Math.min(m.duration,Math.max(0,now-m.started));
 if(instant||spent===0)return courtCancel(state);
 return Object.freeze({at:state.at,motion:Object.freeze({from:state.at,to:state.at,via:m.to,
   started:now,duration:spent,returning:true,outwardDuration:m.duration})});
}
export function courtDoor(state){
 if(!state||state.motion||!Object.hasOwn(ROOMS,state.at))return null;
 const at=node(state.at),door=ROOMS[state.at];
 if(!at||Math.hypot(at.x-door.portal.x,at.z-door.portal.z)>WORLD.doorRange)return null;
 return door;
}
export function courtClearance(x,z){
 if(!Number.isFinite(x)||!Number.isFinite(z))return -Infinity;
 const edge=Math.min(x-WORLD.minX,WORLD.maxX-x,z-WORLD.minZ,WORLD.maxZ-z);
 return Math.min(edge,...SOLIDS.map(b=>Math.hypot(Math.max(b.minX-x,0,x-b.maxX),Math.max(b.minZ-z,0,z-b.maxZ))));
}
