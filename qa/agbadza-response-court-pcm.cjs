'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49202),base='http://127.0.0.1:'+port;
const standards={
 guide:{tick:250,duration:6000,bells:[0,2,4,8,10],tone2:[58,39],shiftCycle:0,
  draft:[['early',[[4,'open'],[7,'rim']]],['late',[[8,'rim'],[11,'open']]]],cross:4},
 transfer:{tick:220,duration:5280,bells:[0,2,3,5,8,9],tone2:[39,58],shiftCycle:1,
  draft:[['late',[[8,'rim'],[11,'open']]],['early',[[3,'open'],[6,'rim']]]],cross:5},
};
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=120)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage();await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());await p.goto(base);
  const observed=await p.evaluate(async standards=>{
   const {emptyDraft,update,grade,auditionPlan}=await import('/src/agbadza-response-model.js');
   const {renderAgbadzaResponseCourt}=await import('/src/agbadza-response-court-audio.js');
   const rate=48000,origin=.100,F=ms=>Math.round(ms*48+4800),hz=m=>440*2**((m-69)/12);
   function craft(id,rows){
    let d=emptyDraft(id);
    for(const [cycle,[claim,hits]] of rows.entries()){
     d=update(id,d,{type:'window',cycle,value:claim});
     for(const [phase,value] of hits)d=update(id,d,{type:'hit',cycle,phase,value});
    }
    return d;
   }
   async function render(id,d,scope){
    const plan=auditionPlan(id,d,scope),ctx=new OfflineAudioContext(1,F(plan.durationMs+100),rate),schedule=[];
    const create=ctx.createOscillator.bind(ctx),gainCreate=ctx.createGain.bind(ctx),gains=[];
    ctx.createGain=()=>{
     const n=gainCreate(),trace=[];gains.push(trace);
     for(const m of ['setValueAtTime','linearRampToValueAtTime']){
      const original=n.gain[m].bind(n.gain);
      n.gain[m]=(value,t)=>{trace.push([m,value,Math.round(t*rate)]);return original(value,t);};
     }
     return n;
    };
    ctx.createOscillator=()=>{
     const o=create(),start=o.start.bind(o),stop=o.stop.bind(o),f=o.frequency.setValueAtTime.bind(o.frequency),datum={};
     o.frequency.setValueAtTime=(hz,t)=>{datum.hz=hz;datum.intrinsic=o.frequency.value;return f(hz,t);};
     o.start=t=>{start(t);datum.on=Math.round(t*rate);datum.wave=o.type;};
     o.stop=t=>{stop(t);datum.off=Math.round(t*rate);};schedule.push(datum);
     return o;
    };
    renderAgbadzaResponseCourt(ctx,plan,origin);
    const output=await ctx.startRendering(),samples=new Float32Array(output.length);output.copyFromChannel(samples,0);
    return {samples,schedule,gains:gains.slice(1),rate:output.sampleRate};
   }
   const sub=(x,y)=>x.reduce((e,v,i)=>Math.max(e,Math.abs(v-y[i])),0);
   const mixErr=(x,ys)=>x.reduce((e,v,i)=>Math.max(e,Math.abs(v-ys.reduce((s,y)=>s+y[i],0))),0);
   function amp(x,f,from,to){
    let c=0,s=0,w=0;const lo=F(from),hi=F(to);
    for(let i=lo;i<hi;i++){
     const weight=.5-.5*Math.cos(2*Math.PI*(i-lo)/(hi-lo-1)),th=2*Math.PI*f*(i-lo)/rate;
     c+=Math.cos(th)*weight*x[i];s+=Math.sin(th)*weight*x[i];w+=weight;
    }
    return 2*Math.hypot(c,s)/w;
   }
   function silenceOutside(x,events){
    return x.reduce((max,v,i)=>events.some(e=>e.on<=i&&i<e.off)?max:Math.max(max,Math.abs(v)),0);
   }
   function maxInside(x,on,off){
    let largest=0;for(let i=on+48;i<off-48;i++)largest=Math.max(largest,Math.abs(x[i]));return largest;
   }
   // The first render quantum can initialize phase differently by fractional
   // output samples. Keep sample support and actual gain knots exact. Recover
   // the fundamental on signed attack/hold/release regions after that quantum.
   function fitBell(samples,{on,off,hz:f}){
    const w=2*Math.PI*f/rate;
    function region(lo,hi,env){
     let ss=0,cc=0,sc=0,ys=0,yc=0;const table=[];
     for(let k=lo;k<hi;k++){
      const a=env(k)*Math.sin(w*k),b=env(k)*Math.cos(w*k),y=samples[on+k];
      table.push([a,b,y]);ss+=a*a;cc+=b*b;sc+=a*b;ys+=a*y;yc+=b*y;
     }
     const det=ss*cc-sc*sc,u=(ys*cc-yc*sc)/det,v=(yc*ss-ys*sc)/det;
     return {level:Math.hypot(u,v),phase:Math.atan2(v,u),
      residual:table.reduce((m,[a,b,y])=>Math.max(m,Math.abs(y-a*u-b*v)),0)};
    }
    let first=-1,last=-1,earlyPeak=0;
    for(let k=0;k<off-on;k++){
     const v=samples[on+k];if(v!==0){if(first<0)first=k;last=k;}
     if(k<128)earlyPeak=Math.max(earlyPeak,Math.abs(v));
    }
    const fits=[region(2,64,k=>k/192),region(128,192,k=>k/192),region(192,2064,()=>1),region(2064,3024,k=>(3024-k)/960)];
    return {first,last,earlyPeak,fits};
   }
   const result={};
   for(const [id,z] of Object.entries(standards)){
    const d=craft(id,z.draft),cycle=z.shiftCycle,annotation=update(id,d,{type:'window',cycle,value:'late'});
    const shift=z.draft.map(([claim,hits],i)=>i===cycle?['late',hits.map(([phase,tone])=>[phase+z.cross,tone])]:[claim,hits]);
    const foil=craft(id,shift);
    const collected=[];
    for(const [scope,take] of [['bell',d],['lead',d],['melody',d],['response',d],['all',d],['source',d],['response',foil],['response',annotation],['response',emptyDraft(id)]]){
     collected.push(await render(id,take,scope));
    }
    const [bell,lead,melody,response,all,source,moved,relabel,blank]=collected;
    const mid=F(z.duration/2),start=F(0),last=F(z.duration);
    const first=cycle=>F((cycle*12+1)*z.tick);
    const byCycle=(x,a,b)=>x.subarray(a,b);
    const second=[2*z.tick,14*z.tick].map(t=>[amp(lead.samples,hz(39),t+25,t+65),amp(lead.samples,hz(58),t+25,t+65)]);
    const support=score=>score.schedule.map(e=>[e.on,e.off,e.wave,Math.round(69+12*Math.log2(e.hz/440))]);
    result[id]={rate:lead.rate,grade:[grade(id,d).passed,grade(id,foil).passed,grade(id,annotation).passed],
     counts:collected.map(x=>x.schedule.length),bell:support(bell),lead:support(lead),response:support(response),moved:support(moved),strength:second,
     bellWitness:bell.schedule.slice(0,z.bells.length).map((e,i)=>{
      const f=bell.schedule[i+z.bells.length],early=fitBell(bell.samples,e),late=fitBell(bell.samples,f);
      const d=late.fits[2].phase-early.fits[2].phase;
      return {early,late,phaseFrames:Math.atan2(Math.sin(d),Math.cos(d))/(2*Math.PI*e.hz/rate)};
     }),
     bellGain:bell.gains,
     initializedBellPitches:bell.schedule.every(e=>Math.abs(e.intrinsic-e.hz)<.0002),
     fixed:[
      sub(byCycle(bell.samples,start,mid),byCycle(bell.samples,mid,last)),
      sub(byCycle(melody.samples,start,mid),byCycle(melody.samples,mid,last)),
      sub(byCycle(lead.samples,first(0),first(0)+5520),byCycle(lead.samples,first(1),first(1)+5520)),
      sub(response.samples,relabel.samples),
     ],
     different:sub(response.samples,moved.samples),blank:blank.samples.reduce((m,x)=>Math.max(m,Math.abs(x)),0),
     mix:[mixErr(all.samples,[bell.samples,lead.samples,melody.samples,response.samples]),mixErr(source.samples,[bell.samples,lead.samples,melody.samples])],
     silence:collected.slice(0,4).map(x=>silenceOutside(x.samples,x.schedule)),
     actualStrikePeaks:response.schedule.map(e=>maxInside(response.samples,e.on,e.off)),
    };
   }
   return result;
  },standards);
  const F=ms=>Math.round(ms*48+4800);
  for(const [id,z] of Object.entries(standards)){
   const r=observed[id],count=z.bells.length*2+8;
   a.equal(r.rate,48000);a.deepEqual(r.grade,[true,false,false]);
   a.deepEqual(r.counts,[z.bells.length*2,4,4,4,count+4,count,4,4,0]);
   a.deepEqual(r.bell,[0,1].flatMap(c=>z.bells.map(p=>{
    const t=(c*12+p)*z.tick;return [F(t),F(t+63),'sine',88];
   })));
   a.deepEqual(r.lead,[0,1].flatMap(c=>[1,2].map(p=>{
    const t=(c*12+p)*z.tick;return [F(t),F(t+115),'triangle',p===1?45:z.tone2[c]];
   })));
   const signed=z.draft.flatMap(([,arr],cycle)=>arr.map(([p,n])=>{
    const t=(cycle*12+p)*z.tick;return [F(t),F(t+(n==='open'?95:55)),n==='open'?'triangle':'sine',n==='open'?60:75];
   }));
   a.deepEqual(r.response,signed);a.notDeepEqual(r.response,r.moved);
   for(const [c,f] of z.tone2.entries()){
    const dominant=f===58?1:0;
    a.ok(r.strength[c][dominant]>.07&&r.strength[c][dominant]>3*r.strength[c][1-dominant],JSON.stringify(r.strength[c]));
   }
   a.equal(r.initializedBellPitches,true);
   a.deepEqual(r.bellGain,r.bell.map(([on,off])=>[
    ['setValueAtTime',0,on],['linearRampToValueAtTime',.06,on+192],
    ['setValueAtTime',.06,off-960],['linearRampToValueAtTime',0,off],
   ]));
   for(const pair of r.bellWitness){
    a.ok(Math.abs(pair.phaseFrames)<=1.05,JSON.stringify(pair));
    for(const note of [pair.early,pair.late]){
     a.ok(note.first>=1&&note.first<=2&&note.last===3023&&note.earlyPeak<.041,JSON.stringify(note));
     a.ok(note.fits.every(f=>Math.abs(f.level-.06)<1e-5&&f.residual<2**-16),JSON.stringify(note));
    }
   }
   // fixed[0] retains the original full-cycle raw residual as diagnostics.
   a.ok(r.fixed.slice(1).every(v=>v<2**-19)&&r.mix.every(v=>v<2**-20),JSON.stringify(r));
   a.ok(r.actualStrikePeaks.every(v=>v>.05));a.ok(r.different>.05);a.equal(r.blank,0);
   a.deepEqual(r.silence,[0,0,0,0]);
  }
  console.log(JSON.stringify({engine,actualOscillatorClocks:true,leadContrastNotHarmonicPresence:true,fixedWithinEachCase:true,physical:false,...observed}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
