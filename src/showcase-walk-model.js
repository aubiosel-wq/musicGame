import {STOPS,readShowcase} from './showcase-journey-model.js';

// World x/z names match the original Showcase room anchors. Walk across the
// aisle plane toward a doorstep, never through a portal or onto a new page.
const HUB={x:0,z:6.4};
const AISLE={x:0,z:4.8};
const WALK_RADIUS=.24;
const FLOOR={minX:-8,maxX:8,minZ:-3,maxZ:9};
const EPS=1e-9;
const distanceBetween=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const copy=p=>({...p});
const usableStation=i=>Number.isInteger(i)&&i>=0&&i<DOORS.length;
const validDistance=d=>typeof d==='number'&&Number.isFinite(d)&&d>=0;
const STATES=['idle','walking','paused','cancelled','arrived'];

function door(index,x,z,points){
  const path=[HUB,AISLE,...points.map(([x,z])=>({x,z}))];
  const segmentLengths=path.slice(1).map((p,i)=>distanceBetween(path[i],p));
  return {
    index,stopId:STOPS[index].id,x,z,approach:path.at(-1),path,segmentLengths,
    length:segmentLengths.reduce((sum,i)=>sum+i,0),
    obstacle:{minX:x-1.09,maxX:x+1.09,minZ:z-.02,maxZ:z+.48}
  };
}

const DOORS=[
  door(0,-3.2,.82,[[-2,4],[-3.2,3],[-3.2,1.60]]),
  door(1,0,-.2,[[0,2.6],[0,.60]]),
  door(2,3.2,.82,[[2,4],[3.2,3],[3.2,1.60]])
];

export function showcaseWalkGeometry(){
  return {
    hub:copy(HUB),aisle:copy(AISLE),floor:copy(FLOOR),avatarRadius:WALK_RADIUS,
    doors:DOORS.map(d=>({...d,approach:copy(d.approach),path:d.path.map(copy),
      segmentLengths:[...d.segmentLengths],obstacle:copy(d.obstacle)}))
  };
}

function at(door,amount){
  const {path,segmentLengths,length:totalDistance}=door;
  const distance=Math.min(amount,totalDistance);
  let travelled=0;
  for(const [segmentIndex,length] of segmentLengths.entries()){
    const last=segmentIndex===segmentLengths.length-1;
    const boundary=travelled+length;
    if(distance<=boundary||last){
      const fraction=distance===boundary||distance===totalDistance&&last?1:
        Math.max(0,Math.min(1,(distance-travelled)/length));
      const a=path[segmentIndex],b=path[segmentIndex+1];
      const position=fraction===0?copy(a):fraction===1?copy(b):
        {x:a.x+(b.x-a.x)*fraction,z:a.z+(b.z-a.z)*fraction};
      return {position,distance,totalDistance,progress:distance/totalDistance,segmentIndex,segmentProgress:fraction};
    }
    travelled+=length;
  }
}

export function showcaseWalkAt(station,distance){
  return usableStation(station)&&validDistance(distance)?at(DOORS[station],distance):null;
}

function active(routeState){
  const route=readShowcase(routeState);
  if(!route||route.done.length>=STOPS.length||
    !STOPS.slice(0,route.done.length).every((stop,i)=>route.done[i]===stop.id))return null;
  const station=route.done.length;
  if(!usableStation(station))return null;
  return {token:route.token,station,stopId:STOPS[station].id};
}

function state(current,status,distance){
  return {...current,status,...at(DOORS[current.station],distance),arrived:status==='arrived'};
}

export function createShowcaseWalk(routeState){
  const current=active(routeState);
  return current?state(current,'idle',0):{
    status:'unavailable',station:null,stopId:null,token:null,
    position:copy(HUB),distance:0,totalDistance:0,progress:0,segmentIndex:null,segmentProgress:0,arrived:false
  };
}

function matches(w,current){
  if(!w||w.token!==current.token||w.station!==current.station||w.stopId!==current.stopId||
    !STATES.includes(w.status)||!validDistance(w.distance))return false;
  const {position,segmentIndex,totalDistance,progress,segmentProgress}=at(DOORS[current.station],w.distance);
  if(w.distance>totalDistance||w.totalDistance!==totalDistance||w.segmentIndex!==segmentIndex||
    w.progress!==progress||w.segmentProgress!==segmentProgress)return false;
  if(typeof w.position?.x!=='number'||typeof w.position?.z!=='number'||
    !Number.isFinite(w.position.x)||!Number.isFinite(w.position.z)||
    Math.abs(w.position.x-position.x)>EPS||Math.abs(w.position.z-position.z)>EPS)return false;
  if(w.status==='idle'&&w.distance!==0)return false;
  if(w.status==='arrived'&&w.distance!==totalDistance)return false;
  if((w.status==='walking'||w.status==='paused')&&w.distance===totalDistance)return false;
  return w.arrived===(w.status==='arrived');
}

export function updateShowcaseWalk(routeState,walk,action){
  const current=active(routeState);
  const {kind,distance}=action??{};
  if(!current||kind==='reset')return createShowcaseWalk(routeState);
  const w=matches(walk,current)?walk:state(current,'idle',0);
  if(kind==='start'&&(w.status==='idle'||w.status==='paused'))return state(current,'walking',w.distance);
  if(kind==='stop'&&w.status==='walking')return state(current,'paused',w.distance);
  if(kind==='cancel'&&['walking','paused','arrived'].includes(w.status))return state(current,'cancelled',w.distance);
  if(kind==='advance'&&w.status==='walking'&&validDistance(distance)&&distance>0){
    const max=DOORS[current.station].length;
    const next=distance>=max-w.distance-EPS?max:w.distance+distance;
    return state(current,next===max?'arrived':'walking',next);
  }
  return state(current,w.status,w.distance);
}

export function showcaseWalkArrived(routeState,walk){
  const current=active(routeState);
  return !!current&&walk?.status==='arrived'&&matches(walk,current);
}
