export const SAMPLE_RATE=48000;
export const MONITOR_PAD=.065;
export const THRESHOLD=Object.freeze([-38,-16]);
export const RATIOS=Object.freeze([1,2,3,4,5,6,8]);
export const MAKEUP=Object.freeze([-8,3]);
const ticket=(id,name,threshold,ratio,signal,probes,listen)=>Object.freeze({id,name,threshold,ratio,signal,probes:Object.freeze(probes),listen:Object.freeze(listen)});
export const TASKS=Object.freeze({
 guide:ticket('guide','脉冲工单 ⟡ 01',-24,4,'sine',[-40,-29,-26,-24,-22,-12,-6],[-33,-25,-22,-12,-6]),
 transfer:ticket('transfer','复合音工单 ⟡ 02',-30,3,'complex',[-45,-36,-32,-30,-28,-21,-9],[-40,-34,-28,-16,-8])
});
export const DEFAULTS=Object.freeze({threshold:-20,ratio:2,makeup:0});
const evenly=(n,lo,hi)=>Math.min(hi,Math.max(lo,Number.isFinite(n)?Math.round(n):lo));
export function fixedKnobs(item={}){
 return {threshold:evenly(item.threshold??DEFAULTS.threshold,...THRESHOLD),
  ratio:RATIOS.includes(Number(item.ratio))?Number(item.ratio):DEFAULTS.ratio,makeup:evenly(item.makeup??0,...MAKEUP)};
}
export const amp=db=>10**(db/20);
export const level=amplitude=>amplitude>0?20*Math.log10(amplitude):-Infinity;
export function hardKnee(inputDb,threshold,ratio){
 return inputDb<=threshold?inputDb:threshold+(inputDb-threshold)/ratio;
}
export function samplePeak(data,lo=0,hi=data.length){
 let max=0;for(let i=lo;i<hi;i++)max=Math.max(max,Math.abs(data[i]));return max;
}
function plate(nominal,signal,duration,index){
 const len=Math.round(duration*SAMPLE_RATE),data=new Float32Array(len),edge=Math.ceil(.027*SAMPLE_RATE);
 const f=signal==='sine'?286+(index%3)*39:191+(index%4)*28;
 for(let i=0;i<len;i++){
  const t=i/SAMPLE_RATE,env=Math.min(1,i/edge,(len-i-1)/edge);
  const raw=signal==='sine'?Math.sin(2*Math.PI*f*t):
   .65*Math.sin(2*Math.PI*f*t)+.27*Math.sin(2*Math.PI*f*1.5*t)+.16*Math.sin(2*Math.PI*f*2.5*t+.42);
  data[i]=env*raw;
 }
 const ref=samplePeak(data,edge,len-edge),gain=amp(nominal)/ref;
 for(let i=0;i<len;i++)data[i]*=gain;
 return {samples:data,edge};
}
const cache=new Map();
function madePlate(nominal,signal,duration,index){
 const key=JSON.stringify([nominal,signal,duration,index]);
 if(!cache.has(key))cache.set(key,plate(nominal,signal,duration,index));
 return cache.get(key);
}
export function compressBlock(samples,params,edge=0){
 const v=fixedKnobs(params),peak=samplePeak(samples,edge,samples.length-edge);
 const input=level(peak),beforeMakeup=hardKnee(input,v.threshold,v.ratio);
 const comp=peak>0?amp(beforeMakeup-input):1, makeup=amp(v.makeup);
 const output=new Float32Array(samples.length);
 for(let i=0;i<output.length;i++)output[i]=samples[i]*comp*makeup;
 const actual=level(samplePeak(output,edge,output.length-edge));
 return {output,inputDb:input,actualDb:actual,compressionDb:level(comp),makeupDb:v.makeup};
}
function measured(nominal,signal,duration,index,knobs){
 const {samples,edge}=madePlate(nominal,signal,duration,index);
 return {nominal,samples,process:compressBlock(samples,knobs,edge),edge};
}
export function audition(task,knobs){
 const quiet=Math.round(SAMPLE_RATE*.052),settings=fixedKnobs(knobs),segments=task.listen.map((db,i)=>measured(db,task.signal,.26,i,settings));
 const size=segments.reduce((n,o)=>n+o.samples.length+quiet,0),dry=new Float32Array(size),wet=new Float32Array(size),slots=[];
 let offset=0;
 for(const p of segments){
  const s=p.process;
  dry.set(p.samples,offset);wet.set(s.output,offset);
  slots.push({start:offset,end:offset+p.samples.length,inputDb:s.inputDb,outputDb:s.actualDb,nominal:p.nominal});
  offset+=p.samples.length+quiet;
 }
 return {dry,wet,slots,sampleRate:SAMPLE_RATE,seconds:size/SAMPLE_RATE};
}
const SWEEP=Object.freeze([-51,-43,-39,-36,-32,-29,-26,-23,-20,-17,-14,-11,-5]);
export function probe(task,knobs){
 const v=fixedKnobs(knobs);
 const toRow=(n,i)=>{const p=measured(n,task.signal,.12,i,v),q=p.process;return {nominal:p.nominal,input:q.inputDb,output:q.actualDb,gain:q.actualDb-q.inputDb};};
 const test=task.probes.map(toRow),sweep=SWEEP.map(toRow);
 const line=(one,two)=>{const m=(two.output-one.output)/(two.input-one.input);return {m,b:one.output-m*one.input};};
 const lo=line(sweep[0],sweep[1]),hi=line(sweep.at(-2),sweep.at(-1)),contrast=lo.m-hi.m;
 return {test,sweep,lo,hi,knee:contrast>.0001?(hi.b-lo.b)/contrast:null,ratio:hi.m>.0001?1/hi.m:null,
  inputDomain:'sample-peak',model:'hard-knee/steady-plateaus'};
}
const near=(a,b,t)=>Number.isFinite(a)&&Math.abs(a-b)<=t;
export function gradeCompression(task,measurement){
 const below=measurement.test.filter(n=>n.nominal<task.threshold);
 const above=measurement.test.filter(n=>n.nominal>task.threshold);
 const at=measurement.test.find(n=>n.nominal===task.threshold);
 const checks={
  knee:near(measurement.knee,task.threshold,.20),
  slope:near(measurement.ratio,task.ratio,.14),
  below:below.every(n=>near(n.output,n.input,.15)),
  boundary:at&&near(at.output,at.input,.15),
  above:above.every(n=>near(n.output,hardKnee(n.input,task.threshold,task.ratio),.18))
 };
 return {pass:Object.values(checks).every(Boolean),checks,test:measurement.test.map(n=>({...n,target:hardKnee(n.input,task.threshold,task.ratio)}))};
}
