// Actual 48k native browser PCM; proves synthetic closure/release timing, never pronunciation.
'use strict';
const A=require('node:assert/strict'),{chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6423),origin='http://127.0.0.1:'+port;
const root=process.env.QA_TREE||resolve(__dirname,'..');
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<150;i++){if(await fetch(origin+'/').then(x=>x.ok).catch(()=>false))break;if(i===149)throw Error('local fixture server not ready');await new Promise(r=>setTimeout(r,55));}
  const opts=engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:{executablePath:process.env.BROWSER_EXECUTABLE||undefined};
  b=await ({chromium,webkit})[engine].launch(opts);
  const p=await b.newPage();await p.goto(origin+'/');
  const proof=await p.evaluate(async()=>{
   const {getStudy,emptyDraft,update,auditionPlan}=await import('/src/italian-stop-diction-studio-model.js');
   const {renderItalianStopDiction,italianEventKind}=await import('/src/italian-stop-diction-studio-audio.js');
   const rate=48000,origin=.05;
   function plan(id,take,values){
    let d=emptyDraft(id);for(const [kind,value] of Object.entries(values))d=update(id,d,{kind,take,value});
    return auditionPlan(id,take,d);
   }
   async function pcm(p,allowed){
    const c=new OfflineAudioContext(2,Math.ceil((origin+p.durationMs/1000+.06)*rate),rate);
    renderItalianStopDiction(c,{...p,events:p.events.filter(e=>allowed.includes(italianEventKind(e)))},origin);
    const b=await c.startRendering();return [b.getChannelData(0),b.getChannelData(1)];
   }
   function bounds(x,lo,hi){
    const a=Math.round((origin+lo/1000)*rate),b=Math.round((origin+hi/1000)*rate);
    let total=0,peak=0;
    for(let i=a;i<b;i++){peak=Math.max(peak,Math.abs(x[i]));total+=x[i]*x[i];}
    return {rms:Math.sqrt(total/(b-a)),peak};
   }
   function diff(a,b){
    let peak=0;for(let c=0;c<2;c++)for(let i=0;i<a[c].length;i++)peak=Math.max(peak,Math.abs(a[c][i]-b[c][i]));
    return peak;
   }
   const result={};
   for(const [id,k] of Object.entries({guide:{a:14,b:11,alt:10,next:16},transfer:{a:18,b:14,alt:13,next:20}})){
    const study=getStudy(id);
    const a=plan(id,'a',{end:k.a,onset:k.next,release:'one'}),
     b=plan(id,'b',{end:k.b,onset:k.next,release:'one'}),
     d=plan(id,'b',{end:k.alt,onset:k.next,release:'two'}),
     late=plan(id,'b',{end:k.b+1,onset:k.next+1,release:'one'});
    const Voice=['vowel','burst'], Keys=['piano'];
    const [av,bv,dv,lv,ak,bk,dk,lk]=await Promise.all([
     pcm(a,Voice),pcm(b,Voice),pcm(d,Voice),pcm(late,Voice),pcm(a,Keys),pcm(b,Keys),pcm(d,Keys),pcm(late,Keys),
    ]);
    const aEnd=k.a*study.tickMs,bEnd=k.b*study.tickMs,next=k.next*study.tickMs;
    const firstBurst=next-study.burstMs,earlyBurst=firstBurst-study.tickMs;
    const beforeRelease=[firstBurst-23,firstBurst-4],afterRelease=[firstBurst+4,firstBurst+12];
    const afterVowel=[next+11,next+20],earlierExtra=[earlyBurst+4,earlyBurst+12];
    const firstVoiced=[bEnd+25,aEnd-26];
    result[id]={rate,shortMs:a.closure.durationMs,longMs:b.closure.durationMs,
     shortVoiceInLongGap:bounds(av[0],...firstVoiced),longGap:bounds(bv[0],...firstVoiced),
     beforeRelease:bounds(bv[0],...beforeRelease),afterRelease:bounds(bv[0],...afterRelease),
     duplicateActual:bounds(dv[0],...earlierExtra),normalNoDuplicate:bounds(bv[0],...earlierExtra),
     nextVowelCorrect:bounds(bv[0],...afterVowel),nextVowelShifted:bounds(lv[0],...afterVowel),
     shiftedActual:bounds(lv[0],next+study.tickMs+13,next+study.tickMs+28),
     pianoDelta:Math.max(diff(ak,bk),diff(ak,dk),diff(ak,lk))};
   }
   return result;
  });
  for(const [id,x] of Object.entries(proof)){
   A.equal(x.rate,48000);
   A.deepEqual([x.shortMs,x.longMs],id==='guide'?[84,249]:[68,252]);
   A.ok(x.shortVoiceInLongGap.rms>.012);A.equal(x.longGap.peak,0);
   A.equal(x.beforeRelease.peak,0);A.ok(x.afterRelease.rms>.008);
   A.ok(x.duplicateActual.rms>.008);A.equal(x.normalNoDuplicate.peak,0);
   A.ok(x.nextVowelCorrect.rms>.012&&x.shiftedActual.rms>.012);
   A.ok(x.nextVowelShifted.rms<x.nextVowelCorrect.rms*.35,JSON.stringify(x));
   A.ok(x.pianoDelta<=1e-7);
  }
  console.log(JSON.stringify({engine,browser:b.version(),proof}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
