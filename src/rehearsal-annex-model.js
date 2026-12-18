import {SEATS,ROUNDS,plan} from './choir-tuning-loft-model.js';
import {ROUNDS as REED_ROUNDS,schedule as reedSchedule} from './reed-breath-bridge-model.js';

const freeze=Object.freeze,point=(x,z)=>freeze([x,z]);
export const FLOOR=freeze({x0:-6.43,x1:7.43,z0:.55,z1:8.50});
export const DIVIDER=freeze({half:.22,near:2.69,far:4.46,clearance:.16});
export const LOFT_ORIGIN=point(3.85,.80);
export const loftPoint=([x,z])=>point(LOFT_ORIGIN[0]+x,LOFT_ORIGIN[1]+z);
export const CHOIR=freeze(ROUNDS.guide.spatial.map(loftPoint));
const mark=(id,number,label,pos,area,seat=null)=>freeze({id,number,label,pos,area,seat});
export const MARKS=freeze({
 arrival:mark('arrival','1','门厅起点',point(-4.55,1.18),'practice'),
 bench:mark('bench','2','练习长桌',point(-3.71,5.42),'practice'),
 west:mark('west','3','连廊西口',point(-.78,3.55),'threshold'),
 east:mark('east','4','连廊东口',point(.78,3.55),'threshold'),
 center:mark('center','5','中央参考席',loftPoint(SEATS[1]),'choir',1),
 right:mark('right','6','右翼近听席',loftPoint(SEATS[2]),'choir',2),
});
export const MAIN_PATH=freeze(['arrival','bench','west','east','center']);
const links=freeze([...MAIN_PATH.slice(1).map((m,i)=>freeze([MAIN_PATH[i],m])),freeze(['east','right']),freeze(['center','right'])]);
const safePoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const lerp=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function floorAllows(a,b){
 if(!safePoint(a)||!safePoint(b))return false;
 const {x0,x1,z0,z1}=FLOOR,{half,near,far,clearance}=DIVIDER;
 if([a,b].some(([x,z])=>x<=x0+clearance||x>=x1-clearance||z<=z0+clearance||z>=z1-clearance))return false;
 const x=half+clearance,dx=b[0]-a[0];
 let t0=0,t1=1;
 if(dx===0){
  if(Math.abs(a[0])>x)return true;
 }else{
  const u=(-x-a[0])/dx,v=(x-a[0])/dx;
  t0=Math.max(0,Math.min(u,v));t1=Math.min(1,Math.max(u,v));
  if(t0>t1)return true;
 }
 return [t0,t1].every(t=>{
  const z=lerp(a[1],b[1],t);return z>near+clearance&&z<far-clearance;
 });
}
export const roomAt=([x,z])=>Math.abs(x)<=DIVIDER.half&&z>DIVIDER.near&&z<DIVIDER.far?'threshold':x<0?'practice':'choir';
export function neighbors(id){
 if(!Object.hasOwn(MARKS,id))return [];
 return links.filter(pair=>pair.includes(id)).map(([a,b])=>a===id?b:a);
}
export function travel(from,to){
 if(!neighbors(from).includes(to))return null;
 const a=MARKS[from].pos,b=MARKS[to].pos;
 if(!floorAllows(a,b))return null;
 return freeze({from,to,a,b,ms:Math.round(dist(a,b)*1000/1.08)});
}
export function position(leg,amount){
 const u=Math.max(0,Math.min(1,amount)),t=u*u*(3-2*u);
 return [lerp(leg.a[0],leg.b[0],t),lerp(leg.a[1],leg.b[1],t)];
}
export function seatAt(pos){
 if(!safePoint(pos))return null;
 for(const code of ['center','right'])if(dist(pos,MARKS[code].pos)<=.20)return MARKS[code].seat;
 return null;
}
export function cueAt(pos){
 const seat=seatAt(pos);
 return seat===null?null:plan(ROUNDS.guide,{seat,voices:[0,1]},null,false);
}
export function stationAt(pos){
 if(!safePoint(pos))return null;
 if(dist(pos,MARKS.bench.pos)<=.20)return 'reed';
 return seatAt(pos)===null?null:'choir';
}
// Published M175 original guide pair. A differs from the legal B only in
// the second player's first breath; the original shared rest remains in both.
const REED_DRAFTS=freeze({
 a:freeze([freeze([6,23]),freeze([6,26])]),
 b:freeze([freeze([6,23]),freeze([9,26])]),
});
export const REED_EXCERPT=freeze({from:0,to:22});
export function reedExcerpt(key){
 if(!Object.hasOwn(REED_DRAFTS,key))return null;
 const source=reedSchedule(REED_ROUNDS.guide,REED_DRAFTS[key]),{from,to}=REED_EXCERPT;
 const segments=source.segments.filter(n=>n.from<to&&n.to>from).map(n=>{
  const a=Math.max(n.from,from)-from,b=Math.min(n.to,to)-from;
  return freeze({...n,from:a,to:b,when:a*source.step,stop:b*source.step});
 });
 return freeze({duration:(to-from)*source.step,step:source.step,segments:freeze(segments)});
}
export function preferredStep(id,forward){
 const i=MAIN_PATH.indexOf(id);
 return id==='right'?(forward?null:'east'):(i<0?null:MAIN_PATH[i+(forward?1:-1)]??null);
}
