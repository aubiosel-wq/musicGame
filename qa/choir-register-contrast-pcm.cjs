'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49289),base='http://127.0.0.1:'+port;
const pins={
 guide:{tick:170,length:2180,part:'upper',clock:[760,1270,1440],window:[[825,1080],[1295,1385]],midi:[64,67],voiceGain:.11,altGain:.08,n:12,duty:[[9,12],[7,12]],other:[9,11]},
 transfer:{tick:220,length:2100,part:'lower',clock:[520,740,1180],window:[[565,680],[815,1045]],midi:[55,62],voiceGain:.08,altGain:.11,n:10,duty:[[5,9],[6,9]],other:[6,8]},
};
const F=t=>4800+48*t,hz=m=>440*2**((m-69)/12);
const approx=(v,n,eps,k)=>a.ok(Math.abs(v-n)<=eps,JSON.stringify({k,v,n,eps}));
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=145)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  const p=await b.newPage();
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  a.equal((await p.goto(base+'/choral-repertoire-hall.html')).status(),200);
  const data=await p.evaluate(async pins=>{
   const {auditionPlan}=await import('/src/choir-register-model.js');
   const {scheduleChoralRepertoire}=await import('/src/choral-repertoire-hall-audio.js');
   const A=window.OfflineAudioContext||window.webkitOfflineAudioContext,rate=48000,origin=.1;
   const F=t=>4800+48*t,frame=t=>Math.round(t*rate),hz=m=>440*2**((m-69)/12);
   async function render(plan){
    if(!plan)throw Error('Missing annex audition plan');
    const c=new A(1,F(plan.durationMs+100),rate),sign=[],markers=[];
    const native=c.createOscillator.bind(c),makeClock=c.createConstantSource.bind(c);
    c.createOscillator=()=>{
     const o=native(),event={};sign.push(event);
     const on=o.start.bind(o),off=o.stop.bind(o);
     o.start=t=>{event.start=frame(t);event.hz=o.frequency.value;event.wave=o.type;return on(t);};
     o.stop=t=>{event.stop=frame(t);return off(t);};
     return o;
    };
    c.createConstantSource=()=>{
     const o=makeClock(),ev={};markers.push(ev);
     const on=o.start.bind(o),off=o.stop.bind(o);
     o.start=t=>{ev.start=frame(t);ev.zero=o.offset.value;return on(t);};
     o.stop=t=>{ev.stop=frame(t);return off(t);};
     return o;
    };
    const job=scheduleChoralRepertoire(c,plan,{start:origin});
    if(!job)throw Error('Audio refused the real annex plan');
    const buffer=await c.startRendering(),samples=buffer.getChannelData(0);let peak=0,offSupport=0;
    for(let i=0;i<samples.length;i++){
     const level=Math.abs(samples[i]);peak=Math.max(peak,level);
     if(sign.every(e=>i<e.start-2||i>=e.stop+2))offSupport=Math.max(offSupport,level);
    }
    return {samples,sign,markers,peak,offSupport,rate:buffer.sampleRate,end:job.end};
   }
   function amp(buf,m,w){
    const left=F(w[0]),right=F(w[1]);let cc=0,ss=0,cs=0,cy=0,sy=0;
    const om=2*Math.PI*hz(m)/rate;
    for(let i=left;i<right;i++){
     const c=Math.cos(om*(i-left)),s=Math.sin(om*(i-left)),y=buf[i];
     cc+=c*c;ss+=s*s;cs+=c*s;cy+=c*y;sy+=s*y;
    }
    const d=cc*ss-cs*cs;
    return Math.hypot((cy*ss-sy*cs)/d,(sy*cc-cy*cs)/d);
   }
   function diff(x,y,keep=()=>true,z=null){
    let r=0;for(let i=0;i<x.length;i++)if(keep(i))r=Math.max(r,Math.abs(x[i]-y[i]-(z?.[i]??0)));return r;
   }
   const result={};
   for(const [id,s] of Object.entries(pins)){
    const out={},r={},report={};
    const other=s.part==='upper'?'lower':'upper';
    for(const c of ['a','b']){
     const scope=['mix',s.part,other];
     const list=[];
     for(const name of scope){
      const plan=auditionPlan(id,c,name);
      if(!plan)throw Error('Annex rejects '+id+' '+c+' '+name);
      list.push(await render(plan));
     }
     const [mix,changed,fixed]=list;out[c]={mix,changed,fixed};
     r[c]={
      projection:s.window.map((w,i)=>{
       const k=c==='a'?i:1-i;
       return {wanted:amp(changed.samples,s.midi[k],w),other:amp(changed.samples,s.midi[1-k],w)};
      }),
      additive:diff(mix.samples,changed.samples,()=>true,fixed.samples),
      traces:list.map(({samples,...plain})=>plain),
     };
    }
    const x=out.a.changed.samples,y=out.b.changed.samples;
    report.scoped=r;
    report.fixedNull=diff(out.a.fixed.samples,out.b.fixed.samples);
    report.outsideChangedNull=diff(x,y,i=>i<F(s.clock[0])||i>=F(s.clock[2]));
    report.windowDelta=s.window.map(([start,end])=>diff(x,y,i=>i>=F(start)&&i<F(end)));
    result[id]=report;
   }
   return result;
  },pins);
  for(const [id,s] of Object.entries(pins)){
   const r=data[id],first=F(s.clock[0]),mid=F(s.clock[1]),last=F(s.clock[2]);
   a.ok(r.fixedNull<2e-7&&r.outsideChangedNull<2e-7&&r.windowDelta.every(x=>x>.05),JSON.stringify({id,r}));
   for(const [j,c] of ['a','b'].entries()){
    const v=r.scoped[c];a.ok(v.additive<2e-6);
    for(const [i,k] of v.projection.entries()){
     approx(k.wanted,s.voiceGain,.001,id+c+i);
     // Non-integer finite observation window has bounded leakage into the wrong MIDI,
     // deliberately not used as a proof of zero broadband energy.
     a.ok(k.other<.025,JSON.stringify({id,c,i,k}));
    }
    const [m,d,f]=v.traces;
    a.equal(m.sign.length,s.n);a.equal(d.sign.length,s.n/2);a.equal(f.sign.length,s.n/2);
    for(const t of v.traces){
     a.equal(t.rate,48000);approx(t.end,.1+s.length/1000,1e-10,'clock');
     a.ok(t.offSupport<1e-7&&t.peak<=.191&&t.sign.every(e=>e.wave==='sine'));
     a.deepEqual(t.markers,[{start:4800,zero:0,stop:F(s.length)}]);
    }
    const pieces=d.sign.filter(e=>e.start===first||e.start===mid).sort((x,y)=>x.start-y.start);
    a.deepEqual(pieces.map(e=>[e.start,e.stop]),[[first,mid],[mid,last]]);
    pieces.forEach((e,i)=>approx(e.hz,hz(s.midi[j===0?i:1-i]),4e-5,id+c+i+' actual initialized oscillator'));
    if(j===1){
     const aTrace=r.scoped.a.traces[1].sign,bTrace=d.sign;
     const clock=xs=>xs.map(x=>[x.start,x.stop]);
     a.deepEqual(clock(aTrace),clock(bTrace));
     a.deepEqual(aTrace.map(x=>x.hz).sort((a,b)=>a-b),bTrace.map(x=>x.hz).sort((a,b)=>a-b));
     a.deepEqual(r.scoped.a.traces[2].sign,f.sign);
    }
   }
  }
  console.log(JSON.stringify({engine,version:b.version(),nativeSampleRate:48000,
   fixedCardTimingAndPitchBag:true,nativeWeightedDurationFoils:true,modelOnlyDutyRatios:pins,
   unaffectedStemAndOutsideSwapNull:true,liveCancellationNotTestedHere:true,
   naturalVoicesOrSingerHealth:false,physical:false,data}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});