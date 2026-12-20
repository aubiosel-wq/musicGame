'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),P=require('node:path'),H=require('node:http'),C=require('node:crypto'),pw=require('playwright');
const base=P.resolve(process.env.PCM_SOURCE_ROOT||P.join(__dirname,'../src'));
const names=['large-form-rehearsal-model.js','orchestra-score-foundry-frames.js','orchestra-score-foundry-model.js','orchestra-score-foundry-audio.js'];
const blobs=Object.fromEntries(names.map(n=>['/'+n,fs.readFileSync(P.resolve(base,n))]));
const hash=x=>C.createHash('sha256').update(x).digest('hex'),eng=process.env.QA_BROWSER||'chromium';
const server=H.createServer((q,r)=>{
 if(q.url==='/'){r.writeHead(200,{'Content-Type':'text/html'});r.end('<!doctype html><meta charset=utf-8><title>Orchestra 48k PCM oracle</title>');}
 else if(Object.hasOwn(blobs,q.url)){r.writeHead(200,{'Content-Type':'text/javascript'});r.end(blobs[q.url]);}
 else{r.writeHead(404);r.end();}
});
(async()=>{
 let b;
 try {
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
  b=await pw[eng].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...eng==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage(),origin='http://127.0.0.1:'+server.address().port,err=[],outside=[];
  p.on('pageerror',e=>err.push(e.message));
  await p.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():(outside.push(route.request().url()),route.abort()));
  await p.goto(origin);
  const result=await p.evaluate(async()=>{
   const M=await import('/orchestra-score-foundry-model.js'),{createOrchestraScoreTransport}=await import('/orchestra-score-foundry-audio.js');
   const R=48000,eps=1e-7,fr=t=>Math.round((t+120)*48),Hz=n=>440*2**((n-69)/12);
   const T=t=>Math.min(t,64)*30000/104+Math.max(0,t-64)*30000/116;
   const must=(p,m)=>{if(!p)throw Error(m);},near=(a,b,e=eps)=>Math.abs(a-b)<e;
   const hzOf=(a,span,hz,ch=0)=>{
    let re=0,im=0,den=0;const f=fr(span[0]),n=fr(span[1])-f;
    for(let j=0;j<n;j++){
     const w=.5-.5*Math.cos(2*Math.PI*j/(n-1)),x=w*a[ch][f+j],v=2*Math.PI*hz*j/R;
     den+=w;re+=x*Math.cos(v);im+=x*Math.sin(v);
    }
    return 2*Math.hypot(re,im)/den;
   };
   const peak=(a,span)=>{
    let v=0;for(let ch=0;ch<2;ch++)for(let i=fr(span[0]);i<fr(span[1]);i++)v=Math.max(v,Math.abs(a[ch][i]));
    return v;
   };
   const traceEq=(a,b)=>a.length===b.length&&a.every((x,i)=>near(x.on,b[i].atMs)&&near(x.off,b[i].atMs+b[i].durationMs)
    && (b[i].kind==='pitched' ? near(x.hz,Hz(b[i].concertMidi),.0001) : x.hz===null) && (x.buffer===(b[i].kind==='unpitched')));
   async function capture(plan){
    const ctx=new OfflineAudioContext(2,fr(plan.durationMs+155),R),desc=Object.getOwnPropertyDescriptor(window,'AudioContext'),trace=[];
    let ctorCount=0;
    Object.defineProperty(window,'AudioContext',{configurable:true,value:class {
     constructor(){ctorCount++;}
     state='running';currentTime=0;sampleRate=ctx.sampleRate;destination=ctx.destination;addEventListener(){}
     createGain(){return ctx.createGain();}createStereoPanner(){return ctx.createStereoPanner();}
     createBuffer(...args){return ctx.createBuffer(...args);}createBiquadFilter(){return ctx.createBiquadFilter();}
     wrap(node,buffer){
      const start=node.start.bind(node),stop=node.stop.bind(node);let w;
      node.start=a=>{w={on:a*1000-120,hz:buffer?null:node.frequency.value,buffer};trace.push(w);return start(a);};
      node.stop=a=>{w.off=a*1000-120;return stop(a);};return node;
     }
     createOscillator(){return this.wrap(ctx.createOscillator(),false);}
     createBufferSource(){return this.wrap(ctx.createBufferSource(),true);}
    }});
    let run;
    try{run=await createOrchestraScoreTransport().start(plan);}
    finally{if(desc)Object.defineProperty(window,'AudioContext',desc);else delete window.AudioContext;}
    must(ctorCount===1&&run?.elapsedMs()===-120&&traceEq(trace,plan.events),'native source and absolute event clock');
    const audio=await ctx.startRendering();
    must(audio.numberOfChannels===2&&audio.sampleRate===R,'native stereo sample rate');
    const a=[audio.getChannelData(0),audio.getChannelData(1)];
    must(peak(a,[-120,-5])===0 && peak(a,[plan.durationMs+100,plan.durationMs+145])<1e-9,'no PCM beyond plan at stable-tail guard');
    return {a,trace};
   }
   const signed=[
    {name:'wind-string',leads:['P01','P19','P05','P19'],supports:['strings','woodwinds','brass','brass'],motion:['held','pulse','held','pulse']},
    {name:'string-wind',leads:['P19','P03','P19','P01'],supports:['woodwinds','strings','brass','strings'],motion:['pulse','held','pulse','held']},
   ],out=[];
   for(const {name,leads,supports,motion} of signed){
    let d=M.emptyDraft();
    for(let i=0;i<4;i++)for(const [field,value] of Object.entries({lead:leads[i],support:supports[i],motion:motion[i]}))d=M.update(d,{type:'segment',index:i,field,value});
    for(const [id,value] of Object.entries({'horn-a':64,'horn-b':67,'trumpet-a':69,'trumpet-b':66,'bass-final':48}))d=M.update(d,{type:'written',id,value});
    d=M.update(d,{type:'cue',sourcePartId:leads[2],startTick:92,writtenMidi:69});
    must(M.grade(d).passed,name+' structural native prerequisite');
    const plan=M.auditionPlan(d);
    must(near(plan.durationMs,35013.26259946949,.00002)&&plan.events.every(e=>near(e.atMs,T(e.sourceStartTick))&&near(e.durationMs,T(e.sourceEndTick)-T(e.sourceStartTick))),'two official model-tempo segments');
    const whole=await capture(plan),stems=[];
    for(const family of ['woodwinds','brass','percussion','strings']) stems.push(await capture(M.auditionPlan(d,family)));
    let familyResidual=0;
    for(let c=0;c<2;c++) for(let i=0;i<whole.a[c].length;i++)familyResidual=Math.max(familyResidual,Math.abs(whole.a[c][i]-stems[0].a[c][i]-stems[1].a[c][i]-stems[2].a[c][i]-stems[3].a[c][i]));
    must(familyResidual<1e-6,name+' native family balance checksum '+familyResidual);
    const hornPlan=M.auditionPlan(d,'P09','horn'),trPlan=M.auditionPlan(d,'P12','reentry'),donor=M.auditionPlan(d,leads[2],'reentry');
    const [horn,tr,carrier,bass,cym]=[await capture(hornPlan),await capture(trPlan),await capture(donor),
      await capture(M.auditionPlan(d,'P23')),await capture(M.auditionPlan(d,'P18'))];
    const anchor=(origin,beat)=>t=>T(beat)+t-T(origin),fromHorn=anchor(40,40),horn2=anchor(40,44),
      cue=anchor(88,92),entry1=anchor(88,96),entry2=anchor(88,98),b0=anchor(0,120);
    const a=(f)=>[f(105),f(420)],cb=(f)=>[f(200),f(600)];
    const bands=[hzOf(horn.a,a(fromHorn),Hz(57)),hzOf(horn.a,a(horn2),Hz(60)),hzOf(tr.a,a(entry1),Hz(67)),
      hzOf(tr.a,a(entry2),Hz(64)),hzOf(bass.a,cb(b0),Hz(36)),hzOf(carrier.a,a(cue),Hz(67))];
    const trSilence=peak(tr.a,[cue(12),cue(650)]);
    must(bands.every(x=>x>.007)&&trSilence===0&&tr.trace.length===2&&near(tr.trace[0].on,entry1(0))
      &&near(tr.trace[1].on,entry2(0)),name+' independently witnessed oscillator widths and silent receiver '+bands);
    must(carrier.trace.some(x=>near(x.on,cue(0))&&near(x.off,T(95)-T(88))&&near(x.hz,Hz(67),.0001)),'donor literal native G4');
    must(cym.trace.length===2&&cym.trace.every(e=>e.buffer)&&peak(cym.a,[T(62)+14,T(62)+300])>.001,'real unpitched native buffer sound');
    let w=M.update(d,{type:'written',id:'horn-a',value:57});
    w=M.update(w,{type:'written',id:'horn-b',value:60});
    w=M.update(w,{type:'written',id:'trumpet-a',value:67});
    w=M.update(w,{type:'written',id:'trumpet-b',value:64});
    w=M.update(w,{type:'written',id:'bass-final',value:60});
    const wh=await capture(M.auditionPlan(w,'P09','horn')),wt=await capture(M.auditionPlan(w,'P12','reentry')),wb=await capture(M.auditionPlan(w,'P23'));
    const checks=[[wh.a,a(fromHorn),50,57],[wh.a,a(horn2),53,60],[wt.a,a(entry1),65,67],[wt.a,a(entry2),62,64],[wb.a,cb(b0),48,36]];
    const wrongBands=checks.map(([data,span,wrong])=>hzOf(data,span,Hz(wrong)));
    const obsoleteTarget=checks.map(([data,span,,correct])=>hzOf(data,span,Hz(correct)));
    must(wrongBands.every((x,i)=>x>.007&&x>obsoleteTarget[i]*20),'actual wrong transposition heard, not automatic rescue');
    const badDonor=M.update(d,{type:'cue',sourcePartId:leads[2]==='P05'?'P19':'P05',startTick:92,writtenMidi:69});
    const bad=M.auditionPlan(badDonor,'P12','reentry'),badPCM=await capture(bad);
    must(!M.grade(badDonor).cueChecks.source&&JSON.stringify(bad)===JSON.stringify(trPlan),'wrong donor, equal audio, different evidence');
    for(let c=0;c<2;c++)for(let i=0;i<tr.a[c].length;i++)must(tr.a[c][i]===badPCM.a[c][i],'wrong donor must not alter sound');
    out.push({name,events:whole.trace.length,stemEvents:stems.map(x=>x.trace.length),cueDonor:leads[2],
     durationMs:plan.durationMs,heardSignedMIDI:[57,60,67,64,36,67],bandPeaks:bands,receiverCuePeak:trSilence,
     familyResidual,wrongWrittenActualMIDI:[50,53,65,62,48],wrongBands,obsoleteTarget,cymbalSources:cym.trace.length,
     wrongDonorRejectedSameSamples:true});
   }
   return out;
  });
  A.deepEqual(err,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine:eng,version:b.version(),rate:48000,physical:false,resolved:Object.fromEntries(names.map(n=>[n,hash(blobs['/'+n])])),routes:result}));
 } finally {await b?.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
