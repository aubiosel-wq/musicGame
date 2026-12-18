// Neutral practice-wing topology. This is not historical seating or acoustic reconstruction.
// Both previews are whole, original synth studies imported from the two existing guide models.
import {ROUNDS as KANGEN,referencePlan as kangenReference} from './kangen-winds-model.js';
import {ROUNDS as NOH,baselinePlan as nohBaseline,changedPlan as nohChanged} from './noh-phrase-weave-model.js';

const freeze=Object.freeze;
const point=(x,z)=>freeze([x,z]);
export const FLOOR=freeze({x0:-7.5,x1:7.5,z0:.65,z1:8.9});
export const DIVIDER=freeze({half:.22,near:3.15,far:5.05,clearance:.18});
export const ARRIVAL_RADIUS=.20;
const WALK_SPEED=1.08;
const fixed=(id,number,label,x,z,area,station=null)=>freeze({id,number,label,pos:point(x,z),area,station});
export const MARKS=freeze({
  arrival:fixed('arrival','1','传习廊入口',-6.15,1.45,'arrival'),
  gagaku:fixed('gagaku','2','雅乐管絃试听席',-4.25,2.8,'gagaku','kangen'),
  west:fixed('west','3','门洞西侧',-.9,4.1,'threshold'),
  east:fixed('east','4','门洞东侧',.9,4.1,'threshold'),
  noh:fixed('noh','5','能乐囃子试听席',4.1,5.25,'noh','noh'),
});
export const ROUTE=freeze(['arrival','gagaku','west','east','noh']);
const NO_NEIGHBORS=freeze([]);
const known=new Map(ROUTE.map((id,i)=>[id,freeze([i>0?ROUTE[i-1]:null,i+1<ROUTE.length?ROUTE[i+1]:null].filter(Boolean))]));
const solid=freeze([
  freeze({x0:-DIVIDER.half,x1:DIVIDER.half,z0:FLOOR.z0,z1:DIVIDER.near}),
  freeze({x0:-DIVIDER.half,x1:DIVIDER.half,z0:DIVIDER.far,z1:FLOOR.z1}),
]);
const isPoint=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
const clamp01=x=>Math.max(0,Math.min(1,x));
const dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);

// Closed line segment / closed convex rectangle. Door rim and the exterior wall faces are solid:
// grazing is obstruction. A camera may stand outside the walkable floor projected in the scene.
function hitsRect(a,b,rect,margin){
  let u0=0,u1=1;
  for(const [axis,lo,hi] of [[0,rect.x0-margin,rect.x1+margin],[1,rect.z0-margin,rect.z1+margin]]){
    const start=a[axis],d=b[axis]-start;
    if(d===0){ if(start<lo||start>hi)return false; continue; }
    const p=(lo-start)/d,q=(hi-start)/d;
    u0=Math.max(u0,Math.min(p,q));
    u1=Math.min(u1,Math.max(p,q));
    if(u0>u1)return false;
  }
  return true;
}
export function lineOfSight(a,b,opts={}){
  if(!opts||typeof opts!=='object')return false;
  const {margin=0}=opts;
  if(!isPoint(a)||!isPoint(b)||!Number.isFinite(margin)||margin<0)return false;
  return !solid.some(rect=>hitsRect(a,b,rect,margin));
}
export function floorAllows(a,b){
  if(!isPoint(a)||!isPoint(b))return false;
  const c=DIVIDER.clearance;
  const inside=([x,z])=>x>=FLOOR.x0+c&&x<=FLOOR.x1-c&&z>=FLOOR.z0+c&&z<=FLOOR.z1-c;
  return inside(a)&&inside(b)&&lineOfSight(a,b,{margin:c});
}

export const neighbors=id=>known.get(id)??NO_NEIGHBORS;
const legs=new Map(),legSet=new Set();
for(const from of ROUTE)for(const to of neighbors(from)){
  const a=MARKS[from].pos,b=MARKS[to].pos;
  if(!floorAllows(a,b)||dist(a,b)<2*ARRIVAL_RADIUS)throw new Error('Invalid wing path');
  const leg=freeze({from,to,a,b,ms:Math.round(dist(a,b)*1000/WALK_SPEED)});
  legs.set(from+'>'+to,leg);
  legSet.add(leg);
}
export function travel(from,to){
  if(!known.has(from)||!known.has(to))return null;
  return legs.get(from+'>'+to)??null;
}
export function position(leg,fraction){
  if(!legSet.has(leg)||!Number.isFinite(fraction))return null;
  const p=clamp01(fraction);
  if(p===0)return leg.a;
  if(p===1)return leg.b;
  const t=p*p*(3-2*p);
  return point(leg.a[0]+t*(leg.b[0]-leg.a[0]),leg.a[1]+t*(leg.b[1]-leg.a[1]));
}
export function arrivalAt(p){
  if(!isPoint(p)||!floorAllows(p,p))return null;
  return ROUTE.find(id=>dist(MARKS[id].pos,p)<=ARRIVAL_RADIUS+1e-12)??null;
}
const heldPlan=(id,label,p)=>freeze({id,label,plan:freeze({...p,events:freeze(p.events.map(n=>freeze({...n})))})});
const REFS=new Map();
function referenceFor(family){
  if(!REFS.has(family)){
    if(family==='kangen')REFS.set(family,freeze({
      station:'kangen',family:'kangen',lesson:'./kangen-winds.html',
      cleanLabel:'试听现有管絃课程的导练全段。三种管乐功能为原创合成，不是雅乐现场演奏、实际笙合竹、库藏曲目或真实排座。',
      variants:freeze([heldPlan('reference','听三管功能：原创导练',kangenReference(KANGEN.guide))]),
    }));
    if(family==='noh')REFS.set(family,freeze({
      station:'noh',family:'noh',lesson:'./noh-phrase-weave.html',
      cleanLabel:'试听现有能乐囃子课程的一段原创节奏对照。合成敲击与无字短音只示意联动／保持，并非能乐表演、人物发声、传统鼓谱或规定唱腔。',
      variants:freeze([
        heldPlan('before','听同一原创片段：拉动拍点前',nohBaseline(NOH.guide,{take:'A'})),
        heldPlan('probe','听同一原创片段：拉动拍点后',nohChanged(NOH.guide,{take:'A'})),
      ]),
    }));
  }
  return REFS.get(family)??null;
}
// Hit eligibility and audio eligibility differ: seeing a chair does not put the observer in it.
// An already sounding or pending plan must still be stopped/cancelled by the controller on departure.
export function plans(markId,p,opts={}){
  if(!known.has(markId)||!opts||typeof opts!=='object'||
     (opts.moving!==undefined&&opts.moving!==false)||arrivalAt(p)!==markId)return null;
  const family=MARKS[markId].station;
  return family===null?null:referenceFor(family);
}
