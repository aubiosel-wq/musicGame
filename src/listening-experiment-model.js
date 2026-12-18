export const RATE=24000,NOTE=.286,GAP=.26,FACTORS=['spacing','pitch','timbre','level','length'];
export const LABELS={spacing:'起音间隔',pitch:'音高次序',timbre:'谐波配比 / 音色',level:'数字有效声段电平',length:'样本总长度'};
export const RESPONSE={isolated:'只改变目标因素',confounded:'改变目标，也改变其他因素',absent:'没有改变目标因素'};
export const CASES=Object.freeze({
 guide:{title:'琥珀舱 · 节奏变量',target:'spacing',start:[.16,.76,1.37,1.99],alternate:[.16,.59,1.51,1.99],pitches:[60,64,67,60],ordered:[60,67,64,60],harmonics:[1,.18,.085],seconds:2.57,
  bank:[{id:'Q1',patch:['spacing','level']},{id:'Q2',patch:['timbre']},{id:'Q3',patch:['spacing']}]},
 transfer:{title:'月光舱 · 音列变量',target:'pitch',start:[.22,.70,1.34,2.09],alternate:[.22,.54,1.55,2.09],pitches:[62,65,69,62],ordered:[62,69,65,62],harmonics:[1,.26,.06],seconds:2.68,
  bank:[{id:'R1',patch:['pitch']},{id:'R2',patch:['pitch','length']},{id:'R3',patch:['spacing','timbre']}]}
});
const hz=m=>440*2**((m-69)/12);
export function clipSpec(c,selected=[]){
 const s=new Set(selected);
 return{onsets:s.has('spacing')?c.alternate:c.start,pitches:s.has('pitch')?c.ordered:c.pitches,harmonics:s.has('timbre')?[1,.47,.11]:c.harmonics,
  seconds:c.seconds+(s.has('length')?.43:0),targetRms:s.has('level')?.085:.052};
}
export function renderClip(spec){
 const samples=new Float32Array(Math.round(spec.seconds*RATE)),n=Math.round(NOTE*RATE);
 for(const [j,s]of spec.onsets.entries()){
  const fractional=2*Math.PI*hz(spec.pitches[j])/RATE,start=Math.round(s*RATE);
  for(let i=0;i<n;i++){
   const t=i/RATE,env=Math.min(1,t/.024,(NOTE-t)/.045),x=i*fractional;
   let raw=0;for(const [k,a]of spec.harmonics.entries())raw+=a*Math.sin((k+1)*x);
   samples[start+i]=raw*env;
  }
 }
 let energy=0;for(const x of samples)energy+=x*x;
 const gain=spec.targetRms/Math.sqrt(energy/(spec.onsets.length*n));
 for(let i=0;i<samples.length;i++)samples[i]*=gain;
 return{samples,rate:RATE};
}
function fundamental(buffer,start,end,fs){
 let first=null,last=null,total=0;
 for(let i=start+1;i<=end;i++){
  const a=buffer[i-1],b=buffer[i];
  if(a<=0&&b>0){const z=i-1-a/(b-a);if(first===null)first=z;last=z;total++;}
 }
 return total>2?(total-1)*fs/(last-first):0;
}
function harmonicRatio(buffer,lo,hi,fs,f,h){
 let sy=0,sx=0,ty=0,tx=0;const w=2*Math.PI*f/fs,m=hi-lo;
 for(let i=lo;i<hi;i++){
  const t=i-lo,x=buffer[i]*(1-Math.cos(2*Math.PI*t/m)),a=w*t;
  sy+=x*Math.sin(a);sx+=x*Math.cos(a);ty+=x*Math.sin(h*a);tx+=x*Math.cos(h*a);
 }
 return Math.hypot(tx,ty)/Math.hypot(sx,sy);
}
// The following is measured from the samples, not from authoring flags or desired metadata.
export function measureClip(clip){
 const {samples:x,rate:fs}=clip;
 let energy=0,peak=0,last=null,first=null;
 const runs=[],gap=Math.round(.025*fs);
 for(let i=0;i<x.length;i++){
  const v=x[i],abs=Math.abs(v);energy+=v*v;peak=Math.max(peak,abs);
  if(abs<.000015)continue;
  if(last===null){first=i;}
  else if(i-last>gap){runs.push([first,last]);first=i;}
  last=i;
 }
 if(last!==null)runs.push([first,last]);
 const events=runs.map(([a,b])=>{
  const lo=a+Math.round(.044*fs),hi=b-Math.round(.056*fs);
  const f=hi>lo?fundamental(x,lo,hi,fs):0;
  return{onset:a/fs,duration:(b-a+1)/fs,hz:f,h2:f>0?harmonicRatio(x,lo,hi,fs,f,2):0,h3:f>0?harmonicRatio(x,lo,hi,fs,f,3):0};
 });
 const active=events.reduce((s,e)=>s+e.duration*fs,0);
 return{seconds:x.length/fs,rms:Math.sqrt(energy/x.length),activeRms:active?Math.sqrt(energy/active):0,peak,events};
}
export function actualDifferences(a,b){
 const zip=(p,tol)=>a.events.length===b.events.length&&a.events.every((e,i)=>Math.abs(e[p]-b.events[i][p])<=tol);
 const freq=c=>c.events.map(e=>e.hz).sort((p,q)=>p-q);
 const iois=c=>c.events.slice(1).map((e,i)=>e.onset-c.events[i].onset),ia=iois(a),ib=iois(b),fa=freq(a),fb=freq(b);
 return{spacing:ia.length!==ib.length||ia.some((t,i)=>Math.abs(t-ib[i])>.012),pitch:!zip('hz',.6),
  timbre:!zip('h2',.055)||!zip('h3',.055),level:Math.abs(a.activeRms-b.activeRms)>.002,
  length:Math.abs(a.seconds-b.seconds)>.002,eventWidth:!zip('duration',.004),
  delay:Math.abs((a.events[0]?.onset||0)-(b.events[0]?.onset||0))>.008,pitchSet:fa.length!==fb.length||fa.some((f,i)=>Math.abs(f-fb[i])>.6),
  eventCount:a.events.length!==b.events.length||a.events.length!==4};
}
export function classify(diff,goal){
 if(!diff[goal])return'absent';
 return Object.keys(diff).some(p=>p!==goal&&diff[p])?'confounded':'isolated';
}
export function orderedPair(c,flags){return[renderClip(clipSpec(c)),renderClip(clipSpec(c,flags))];}
export function orderedPreview(pair,order){
 if(!['AB','BA'].includes(order))throw new RangeError('no case order');
 let at=0;
 return [...order].map((letter,i)=>{const clip=pair[letter==='A'?0:1],x={letter,clip,at};at+=clip.samples.length/clip.rate+(i===0?GAP:0);return x;});
}
export function freshDesign(){return{flags:[],order:['','','',''],labels:['','','']};}
export function designAudit(c,design){
 const pair=orderedPair(c,design.flags),measure=pair.map(measureClip),diff=actualDifferences(...measure);
 const stimulus=classify(diff,c.target)==='isolated';
 const hist={AB:design.order.filter(x=>x==='AB').length,BA:design.order.filter(x=>x==='BA').length};
 const balance=design.order.length===4&&hist.AB===2&&hist.BA===2;
 const archival=c.bank.map((row,i)=>classify(actualDifferences(...orderedPair(c,row.patch).map(measureClip)),c.target)===design.labels[i]);
 return{stimulus,balance,hist,archival,pass:stimulus&&balance&&archival.every(Boolean),measures:measure};
}
export const fmtHz=x=>x.toFixed(1);
export const dB=x=>x>0?(20*Math.log10(x)).toFixed(1):'−∞';
