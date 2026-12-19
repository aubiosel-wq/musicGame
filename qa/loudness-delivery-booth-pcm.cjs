// Proof of the AudioBuffer/monitor boundary, not a physical-device or hearing test.
'use strict';
const A=require('node:assert/strict'), PW=require('playwright'), {readFileSync}=require('node:fs'),{join}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',origin='http://loudness-fixture.test';
const allowed=['loudness-delivery-booth-model.js','loudness-delivery-booth-audio.js'];
(async()=>{
 const b=await PW[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
 const page=await b.newPage(),wrong=[];
 try{
  await page.route('**/*',r=>{
   const u=new URL(r.request().url()),name=u.pathname.slice(1);
   if(u.origin!==origin||name&&!allowed.includes(name)){wrong.push(u.href);return r.abort();}
   return r.fulfill(name?{contentType:'text/javascript',body:readFileSync(join(__dirname,'../src',name),'utf8')}:
    {contentType:'text/html',body:'<!doctype html><title>Programme monitor PCM audit</title>'});
  });
  await page.goto(origin+'/');
  const out=await page.evaluate(async()=>{
   const {auditionPlan,measure}=await import('/loudness-delivery-booth-model.js');
   const {makeBoothBuffer,BOOTH_MONITOR_GAIN}=await import('/loudness-delivery-booth-audio.js');
   const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext,sr=48000,checks=[];
   for(const [id,index,g] of [['guide',0,-11],['guide',1,-1.5],['transfer',0,-1],['transfer',1,7]]){
    const plan=auditionPlan(id,index,g),ctx=new Offline(2,8*sr,sr);
    const buffer=makeBoothBuffer(ctx,plan),source=ctx.createBufferSource(),outGain=ctx.createGain();
    source.buffer=buffer;source.connect(outGain);outGain.connect(ctx.destination);outGain.gain.value=BOOTH_MONITOR_GAIN;source.start();
    const pcm=await ctx.startRendering();
    let copyError=0,monitorError=0,sourcePeak=0,monitorPeak=0,width=0;
    for(let c=0;c<2;c++){
     const x=plan.channels[c],pre=buffer.getChannelData(c),post=pcm.getChannelData(c),opposite=buffer.getChannelData(1-c);
     for(let i=0;i<x.length;i++){
      copyError=Math.max(copyError,Math.abs(pre[i]-x[i]));
      monitorError=Math.max(monitorError,Math.abs(post[i]-x[i]*BOOTH_MONITOR_GAIN));
      sourcePeak=Math.max(sourcePeak,Math.abs(x[i]));monitorPeak=Math.max(monitorPeak,Math.abs(post[i]));
      width=Math.max(width,Math.abs(pre[i]-opposite[i]));
     }
    }
    checks.push({id,index,g,frames:buffer.length,sr:buffer.sampleRate,copyError,monitorError,sourcePeak,monitorPeak,width,
     meterPeak:measure(id,index,g).samplePeakDbfs});
   }
   const unsafe=auditionPlan('transfer',1,8);
   let rejected=false;
   try{makeBoothBuffer(new Offline(2,8*sr,sr),unsafe);}catch(e){rejected=e instanceof TypeError;}
   const pk=measure('transfer',1,8);
   return {checks,unsafeBlocked:unsafe.safeToPlay===false&&unsafe.channels===null&&rejected,
    unsafeNumericsStillDefined:Number.isFinite(pk.lufs)&&Number.isFinite(pk.samplePeakDbfs),monitor:BOOTH_MONITOR_GAIN};
  });
  A.deepEqual(wrong,[]);A.equal(out.checks.length,4);A.ok(out.unsafeBlocked&&out.unsafeNumericsStillDefined);
  A.ok(out.monitor>0&&out.monitor<=.5);
  for(const r of out.checks){
   A.equal(r.frames,384000);A.equal(r.sr,48000);A.equal(r.copyError,0);
   A.ok(r.monitorError<2e-7&&Math.abs(r.monitorPeak-r.sourcePeak*out.monitor)<2e-7,JSON.stringify(r));
   A.ok(r.monitorPeak>.002&&r.width>.003&&Math.abs(20*Math.log10(r.sourcePeak)-r.meterPeak)<1e-5,JSON.stringify(r));
  }
  console.log(JSON.stringify({engine,version:b.version(),scope:'offline 48k stereo monitor graph, not speaker or true peak',...out}));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
