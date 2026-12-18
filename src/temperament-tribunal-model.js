// Ideal harmonic partials / engineering test, not a piano or historical temperament simulation.
export const TOL_HZ=.020, WITNESS_HZ=.12, RAIL_CENTS=32;
export const SECONDS=6.24,GAP=.34,ATTACK=.075,RELEASE=.14;
export const PAIRS=Object.freeze({third:Object.freeze([5,4]),fifth:Object.freeze([3,2])});
export const et=(root,steps)=>root*2**(steps/12);
export const cents=(f,base)=>1200*Math.log2(f/base);
const deep=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))deep(v);Object.freeze(x);}return x;};
export const CASES=deep({
 guide:{id:'guide',rootName:'A3',root:220,names:{third:'C♯4',fifth:'E4'},center:{third:276.6,fifth:331},
  seed:{a:{third:278.42,fifth:328.28},b:{third:274.15,fifth:331.31}},labels:{a:'纯比校准',b:'十二平均律'}},
 transfer:{id:'transfer',rootName:'C4',root:et(440,-9),names:{third:'E4',fifth:'G4'},center:{third:328.8,fifth:394.1},
  seed:{a:{third:328.56,fifth:394.2},b:{third:et(440,-5),fifth:390.88}},labels:{a:'纯比证物',b:'锁定 E4 共演'}},
});
const rounded=f=>Math.round(f*1000)/1000;
export function bounds(c,key){
 const base=c.center[key];
 return [Math.ceil((base*2**(-RAIL_CENTS/1200))*1000)/1000,Math.floor((base*2**(RAIL_CENTS/1200))*1000)/1000];
}
export function allowed(c,key,number){
 if(!Number.isFinite(number)||!PAIRS[key])return false;
 const [a,b]=bounds(c,key);
 return number>=a&&number<=b;
}
export function fromCents(c,key,offset){
 const [lo,hi]=bounds(c,key);
 return Math.max(lo,Math.min(hi,rounded(c.center[key]*2**(offset/1200))));
}
export const isLocked=(c,take,key)=>c.id==='transfer'&&take==='b'&&key==='third';
export function livePitches(c,take,raw){
 return {third:isLocked(c,take,'third')?et(c.root,4):raw.third,fifth:raw.fifth};
}
export function targets(c,take){
 const third=take==='a'?c.root*5/4:et(c.root,4);
 const fifth=take==='a'||c.id==='transfer'?c.root*3/2:et(c.root,7);
 return {third,fifth};
}
export function partials(c,p,tune){
 const [r,u]=PAIRS[p];
 return [r*c.root,u*tune[p]];
}
export function beat(c,key,tune){
 const [x,y]=partials(c,key,tune);return Math.abs(x-y);
}
export function evaluate(c,takes,claim){
 const checks={};
 for(const take of ['a','b']){
  const required=targets(c,take),raw=takes[take]??{},value=livePitches(c,take,raw);
  checks[take]=Object.fromEntries(Object.keys(PAIRS).map(key=>{
   const valid=allowed(c,key,value[key]),wanted=required[key],delta=valid?value[key]-wanted:null;
   return [key,{valid,pass:valid&&Math.abs(delta)<=TOL_HZ+1e-10,wanted,delta}];
  }));
 }
 const b=livePitches(c,'b',takes.b??{}),w={};
 for(const key of Object.keys(PAIRS)){
  const real=allowed(c,key,b[key])?beat(c,key,b):null,estimate=claim?.[key];
  w[key]={real,pass:Number.isFinite(real)&&Number.isFinite(estimate)&&estimate>=0&&Math.abs(real-estimate)<=WITNESS_HZ+1e-10};
 }
 const pitches=['a','b'].every(k=>Object.values(checks[k]).every(x=>x.pass));
 const evidence=Object.values(w).every(x=>x.pass);
 return {pass:pitches&&evidence,pitches,evidence,checks,w};
}
function tones(c,pitches,view){
 if(PAIRS[view])return partials(c,view,pitches).map(hz=>({hz,amp:.074}));
 if(view!=='chord')return [];
 return [c.root,pitches.third,pitches.fifth].flatMap(fundamental=>
  [1,.10,.27,.24,.23,.065].map((strength,i)=>({hz:fundamental*(i+1),amp:strength*.049})));
}
export function playPlan(c,takes,view,order){
 const events=[];
 for(const [i,take] of order.entries()){
  const p=livePitches(c,take,takes[take]);
  for(const tone of tones(c,p,view))events.push({...tone,take,on:i*(SECONDS+GAP),off:i*(SECONDS+GAP)+SECONDS});
 }
 return {events,duration:order.length*SECONDS+Math.max(0,order.length-1)*GAP};
}
