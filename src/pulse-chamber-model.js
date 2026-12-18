// Half-open loops: a boundary onset belongs to the next beat, never both.
export const MODES=Object.freeze({
 guide:Object.freeze({code:'01 / CEDAR LOFT',title:'木梁厅 · 组装第一条线路',tempo:84,groups:Object.freeze([2,1,3,4]),accent:Object.freeze([2,1])}),
 transfer:Object.freeze({code:'02 / COPPER DOME',title:'铜穹顶 · 新路线委托',tempo:96,groups:Object.freeze([4,3,1,2]),accent:Object.freeze([0,3])})
});
export const COUNTS=Object.freeze([1,2,3,4]),BEATS=4;
const countOK=n=>Number.isInteger(n)&&n>=1&&n<=4;
export const freshPatch=()=>({groups:[1,1,1,1],accent:null});
const validBeat=b=>Number.isInteger(b)&&b>=0&&b<BEATS;
const validStrike=(p,a)=>Array.isArray(a)&&a.length===2&&validBeat(a[0])&&Number.isInteger(a[1])&&a[1]>=0&&a[1]<p.groups[a[0]];
const same=(a,b)=>Boolean(a&&b&&a[0]===b[0]&&a[1]===b[1]);
function assertPatch(p){
 if(!Array.isArray(p?.groups)||p.groups.length!==BEATS||!p.groups.every(countOK)||!(p.accent===null||validStrike(p,p.accent)))throw new RangeError('invalid four-beat patch');
}
export function patchSize(p,b,n){
 assertPatch(p);if(!validBeat(b)||!countOK(n))return p;
 const q={groups:p.groups.map((v,i)=>i===b?n:v),accent:null};
 if(validStrike(q,p.accent))q.accent=[...p.accent];return q;
}
export function patchAccent(p,a){
 assertPatch(p);if(a!==null&&!validStrike(p,a))return p;
 return {groups:[...p.groups],accent:a?[...a]:null};
}
export const voiceHz=Object.freeze({grid:190,line:520});
export const voiceAmp=Object.freeze({grid:.15,line:.085,accent:.22});
export function pulsePlan(p,tempo,opt={}){
 assertPatch(p);
 const {cycles=2,grid=true,line=true}=opt;
 if(!Number.isFinite(tempo)||tempo<40||tempo>180||!Number.isInteger(cycles)||cycles<1||cycles>8)throw new RangeError('invalid pulse clock');
 const quarter=60/tempo,bar=BEATS*quarter,events=[];
 for(let c=0;c<cycles;c++)for(let b=0;b<BEATS;b++){
  const start=(c*BEATS+b)*quarter,n=p.groups[b];
  if(grid)events.push({kind:'grid',cycle:c,beat:b,offset:0,at:start,hz:voiceHz.grid,amp:voiceAmp.grid});
  if(line)for(let j=0;j<n;j++){
   const accent=same(p.accent,[b,j]);
   events.push({kind:'line',cycle:c,beat:b,offset:j/n,at:start+quarter*j/n,hz:voiceHz.line,amp:accent?voiceAmp.accent:voiceAmp.line,accent,strike:j});
  }
 }
 return {events,quarter,bar,cycles,duration:bar*cycles};
}
export function auditPulseGrid(plan,p,tempo){
 assertPatch(p);
 const near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-8;
 const q=60/tempo,one=q*BEATS;
 if(!Number.isInteger(plan?.cycles)||plan.cycles<1||plan.cycles>8||!near(plan.bar,one)||!near(plan.quarter,q)||!near(plan.duration,plan.cycles*one)||!Array.isArray(plan.events))return false;
 if(plan.events.length!==plan.cycles*(BEATS+p.groups.reduce((a,b)=>a+b,0)))return false;
 for(let c=0;c<plan.cycles;c++)for(let b=0;b<BEATS;b++){
  const row=plan.events.filter(e=>e.cycle===c&&e.beat===b);
  const grids=row.filter(e=>e.kind==='grid'),notes=row.filter(e=>e.kind==='line');
  if(grids.length!==1||notes.length!==p.groups[b]||!near(grids[0].at,(BEATS*c+b)*q))return false;
  if(!notes.every((e,j)=>e.strike===j&&near(e.at,(BEATS*c+b+j/p.groups[b])*q)))return false;
 }
 return plan.events.every(e=>e.at>=0&&e.at<plan.duration);
}
export function scorePatch(p,mode){
 assertPatch(p);
 const group=p.groups.map((n,b)=>n===mode.groups[b]),accent=same(p.accent,mode.accent);
 const grid=auditPulseGrid(pulsePlan(p,mode.tempo),p,mode.tempo);
 return{group,correct:group.filter(Boolean).length,accent,grid,pass:group.every(Boolean)&&accent&&grid};
}
export const countName=n=>({1:'一击',2:'二等分',3:'三等分',4:'四等分'}[n]);
export function routeScore(p){
 assertPatch(p);
 return p.groups.map((n,b)=>Array.from({length:n},(_,j)=>({strike:j,label:j===0?'拍头':j+'/'+n+' 拍',accent:same(p.accent,[b,j])})));
}
