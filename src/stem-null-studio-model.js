export const RATE=48_000;
export const FPS=24;
export const TICK=RATE/FPS;
export const LIMIT=6_008;
export const ROLES=Object.freeze({
 music:Object.freeze({name:'配乐',hue:'#f0c77d'}),
 fx:Object.freeze({name:'动作拟音',hue:'#99e4db'}),
 air:Object.freeze({name:'舱室环境',hue:'#c9b9fa'})
});
export const GAINS=Object.freeze({half:.5,unit:1,double:2});
const F=Object.freeze;
const source=(id,name,role,offset,sign,gain)=>F({id,name,role,offset,sign,gain});
const pocket=(from,to,key)=>F({from,to,key});
const gate=(from,to)=>F({from,to,start:from*TICK,end:to*TICK});
function make(raw){
 return F({...raw,
  roles:F(Object.keys(raw.packets)),sources:F(raw.sources),gates:F(raw.gates),shots:F(raw.shots),
  packets:F(Object.fromEntries(Object.entries(raw.packets).map(([r,g])=>[r,F(g)]))),
  edges:F(raw.edges),length:raw.frames*TICK
 });
}
export const CASES=F({
 guide:make({
  id:'guide',title:'琥珀舱 · 锁闩',frames:96, code:'01 / AMBER GATE',
  shots:[F({frame:24,label:'锁闩落下'}),F({frame:73,label:'备用锁回弹'})],
  gates:[gate(40,50)],
  packets:{music:[pocket(12,40,218),pocket(62,85,194)],fx:[pocket(24,29,151),pocket(73,78,173)]},
  edges:[F({role:'music',frame:40,side:-1,value:4})],
  // Config describes the correction, not the imported corruption.
  sources:[source('beryl','绿盒 · 短瞬态','fx',2000,-1,'unit'),source('ember','琥珀盒 · 延音','music',-2001,1,'half')]
 }),
 transfer:make({
  id:'transfer',title:'穿梭舱 · 双门',frames:144,code:'02 / TRANSFER LOCK',
  shots:[F({frame:33,label:'图像：封门启动'}),F({frame:88,label:'图像：滑车到站'})],
  gates:[gate(52,64),gate(126,132)],
  packets:{
   music:[pocket(9,51,244),pocket(70,120,183)],
   fx:[pocket(33,40,291),pocket(88,95,227)],
   air:[pocket(6,52,547),pocket(66,126,619)]
  },
  edges:[F({role:'air',frame:52,side:-1,value:4}),F({role:'air',frame:126,side:-1,value:-4})],
  sources:[source('quartz','石英盒 · 微声织层','air',1999,1,'unit'),source('nickel','银镍盒 · 短瞬态','fx',-4000,1,'half'),source('prism','棱镜盒 · 延音','music',2,-1,'double')]
 })
});
export const ms=n=>n/RATE*1000;
export const emptyPlan=c=>Object.fromEntries(c.roles.map(r=>[r,{source:'',offset:0,sign:1,gain:'unit'}]));
const cache=new WeakMap();
// Integer oscillator with a bounded triangular phase table; no platform-dependent trig in file synthesis.
const tri=(i,p)=>1024-Math.abs(Math.floor(i%p*4096/p)-2048);
const q4=v=>4*Math.trunc(v/4);
function voice(role,key,i,n){
 const edge=Math.min(256,Math.floor(i*256/Math.min(600,n)),Math.floor((n-i-1)*256/Math.min(n,1800)));
 let value;
 if(role==='music'){
  const mid=Math.trunc(key*3/4),high=Math.trunc(key*2/3);
  value=2*tri(i,key)+tri(i,mid)+Math.trunc(tri(i,high)/2);
 }else if(role==='fx'){
  const noise=(Math.imul((i+key)^(i>>>3),134775813)>>>15)&511;
  const hit=Math.max(0,2000-(i%7650));
  value=Math.trunc((16*(noise-256)+2*tri(i,94))*hit/2000);
 }else{
  const swell=768+Math.trunc(tri(i,key*11)/8);
  value=Math.trunc((tri(i,291)+Math.trunc(tri(i,437)/2))*swell/2048);
 }
 return q4(value*edge/256);
}
function referenceTrack(c,role){
 const out=new Int16Array(c.length);
 for(const {from,to,key} of c.packets[role]){
  const at=from*TICK,n=(to-from)*TICK;
  for(let i=0;i<n;i++)out[at+i]=voice(role,key,i,n);
 }
 for(const e of c.edges)if(e.role===role)out[e.frame*TICK+e.side]=e.value;
 return out;
}
function shift(input,n,outLength=input.length){
 const out=new Int16Array(outLength),from=Math.max(0,-n),to=Math.min(input.length,outLength-n);
 if(to>from)out.set(input.subarray(from,to),from+n);
 return out;
}
function scale(input,k){
 const out=new Int16Array(input.length);
 for(let i=0;i<input.length;i++){
  const v=input[i]*k;
  if(!Number.isInteger(v)||v < -32768||v > 32767)throw new RangeError('Rendered stem is not exact PCM16');
  out[i]=v;
 }
 return out;
}
export function setup(c){
 let m=cache.get(c);if(m)return m;
 const reference=Object.fromEntries(c.roles.map(r=>[r,referenceTrack(c,r)]));
 const raw=Object.fromEntries(c.sources.map(s=>{
  const input=shift(reference[s.role],-s.offset);
  return [s.id,scale(input,s.sign/GAINS[s.gain])];
 }));
 const master=sumSigned(Object.values(reference),c.length).pcm;
 m={raw,reference,master};cache.set(c,m);return m;
}
export function sumSigned(tracks,n){
 const pcm=new Int32Array(n);
 let clips=0,peak=0;
 for (let i=0;i<n;i++){
  let k=0;for(const p of tracks)k+=p[i];
  pcm[i]=k;peak=Math.max(peak,Math.abs(k));if(k < -32768||k > 32767)clips++;
 }
 return {pcm,peak,clips};
}
export function diffSigned(candidate,reference){
 if(candidate.length!==reference.length)throw new RangeError('PCM timeline mismatch');
 let min=0,max=0,nonzero=0,first=null,squares=0;
 const pcm=new Int32Array(reference.length);
 for(let i=0;i<reference.length;i++){
  const k=candidate[i]-reference[i];pcm[i]=k;
  if(k!==0){nonzero++;first??=i;}
  min=Math.min(min,k);max=Math.max(max,k);squares+=k*k;
 }
 return {pcm,min,max,peak:Math.max(max,-min),rms:Math.sqrt(squares/reference.length),nonzero,first};
}
export function firstSignal(pcm,from=0,to=pcm.length){
 for(let i=Math.max(0,from);i<Math.min(pcm.length,to);i++)if(pcm[i]!==0)return i;
 return null;
}
export function guardCheck(c,stems,master){
 return c.gates.map(({from,to,start,end})=>{
  const signals=[...c.roles.map(role=>[role,stems[role]]),['master',master]];
  const places=Object.fromEntries(signals.map(([r,p])=>[r,firstSignal(p,start,end)]));
  return {from,to,start,end,places,pass:Object.values(places).every(x=>x===null)};
 });
}
export function inspectSignals(c,stems,master){
 const lab=setup(c);
 const roles=Object.fromEntries(c.roles.map(r=>[r,diffSigned(stems[r],lab.reference[r])]));
 const signed=sumSigned(Object.values(stems),c.length);
 const mixNull=diffSigned(master,lab.master),stemSum=diffSigned(master,signed.pcm);
 const guards=guardCheck(c,stems,master);
 return {roles,mixNull,stemSum,guards,peak:signed.peak,clips:signed.clips,
  pass:Object.values(roles).every(x=>x.nonzero===0)&&mixNull.nonzero===0&&stemSum.nonzero===0&&
    !signed.clips&&guards.every(x=>x.pass)};
}
export function renderPlan(c,p){
 const lab=setup(c),seen=new Set(),inputs={};
 let complete=true;
 for(const role of c.roles){
  const q=p?.[role],raw=q&&Object.hasOwn(lab.raw,q.source)?lab.raw[q.source]:null;
  const valid=raw&&Number.isInteger(q.offset)&&Math.abs(q.offset)<=LIMIT&&
    (q.sign===1||q.sign===-1)&&Object.hasOwn(GAINS,q.gain);
  if(!valid||seen.has(q?.source))complete=false;
  if(!valid){inputs[role]=new Int16Array(c.length);continue;}
  seen.add(q.source);
  inputs[role]=scale(shift(raw,q.offset),q.sign*GAINS[q.gain]);
 }
 const master=sumSigned(Object.values(inputs),c.length);
 return {stems:inputs,master:master.pcm,complete,clips:master.clips};
}
export function cancellationDemo(c){
 const lab=setup(c),stems=Object.fromEntries(c.roles.map(r=>[r,lab.reference[r].slice()]));
 const start=c.gates[0].start+TICK,burst=Math.round(RATE*.10);
 for(let i=0;i<burst;i++){
  const tone=q4(tri(i,94)*Math.min(i,burst-i,120)/100);
  stems[c.roles[0]][start+i]=tone;stems[c.roles[1]][start+i]=-tone;
 }
 return {stems,master:sumSigned(Object.values(stems),c.length).pcm};
}
