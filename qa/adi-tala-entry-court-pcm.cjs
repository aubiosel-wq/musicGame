// Independent native software proof of synthetic neutral pulses and the authored phrase.
'use strict';
const A=require('node:assert/strict'),PW=require('playwright'),{readFileSync}=require('node:fs'),{join}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',origin='http://adi-entry-fixture.test';
const files=['adi-tala-entry-court-model.js','adi-tala-entry-court-audio.js','cadence-workshop-audio.js'];
const sign=[
 {id:'guide',ticks:64,ms:140,wrap:32,enter:5,hold:29,end:37,next:39,midi:64},
 {id:'transfer',ticks:48,ms:160,wrap:24,enter:2,hold:22,end:27,next:28,midi:60}
];
(async()=>{
 const b=await PW[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
 const p=await b.newPage(),outside=[];
 try{
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),n=u.pathname.slice(1);
   if(u.origin!==origin||n&&!files.includes(n)){outside.push(u.href);return r.abort();}
   return r.fulfill(n?{contentType:'text/javascript',body:readFileSync(join(__dirname,'../src',n),'utf8')}:
    {contentType:'text/html',body:'<!doctype html><title>Synthetic pulse and phrase check</title>'});
  });
  await p.goto(origin+'/');
  const rows=await p.evaluate(async specs=>{
   const {auditionPlan}=await import('/adi-tala-entry-court-model.js');
   const {renderAdiTalaCourt}=await import('/adi-tala-entry-court-audio.js');
   const sr=48000,base=.1,Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext,out=[];
   for(const w of specs){
    const at=t=>Math.round((base+t*w.ms/1000)*sr);
    const source=auditionPlan(w.id,'source'),click=auditionPlan(w.id,'pulse');
    const raw=source.events.filter(e=>e.voice==='phrase'),phase={...source,events:raw};
    async function render(plan){
     const ctx=new Offline(2,Math.ceil((base+source.durationMs/1000+.05)*sr),sr);
     renderAdiTalaCourt(ctx,plan,base);
     const done=await ctx.startRendering();return [done.getChannelData(0),done.getChannelData(1)];
    }
    function peak(ch,a,z){let p=0;for(let i=a;i<z;i++)p=Math.max(p,Math.abs(ch[i]));return p;}
    const c=await render(click),v=await render(phase);
    const taps=Array.from({length:w.ticks},(_,i)=>peak(c[0],at(i)+128,at(i)+1440));
    let pulsePcmDiff=0;
    for(const ch of c)for(let j=1;j<w.ticks;j++)for(let k=0;k<1680;k++)
     pulsePcmDiff=Math.max(pulsePcmDiff,Math.abs(ch[at(0)+k]-ch[at(j)+k]));
    const quiet=peak(v[1],at(w.end)+128,at(w.next)-128);
    const leadIn=peak(v[1],0,at(w.enter)-128);
    const mid=(a,win)=>{let q=0;for(let i=a-win;i<a+win;i++)q+=v[1][i]**2;return Math.sqrt(q/(2*win));};
    out.push({id:w.id,numberOfPulses:click.events.length,pulseOnly:click.events.every((e,i)=>e.voice==='pulse'&&e.midi===48&&
      e.startTick===i&&e.atMs===i*w.ms&&e.durationMs===35),sourcePulseUnchanged:JSON.stringify(source.events.filter(e=>e.voice==='pulse'))===JSON.stringify(click.events),
      phaseWitness:raw.filter(e=>e.startTick<w.wrap&&e.endTick>w.wrap).map(e=>[e.startTick,e.endTick,e.midi]),
      fresh:raw.filter(e=>e.startTick>=w.wrap)[0]?.startTick,first:raw[0]?.startTick,
      clickMin:Math.min(...taps),clickMax:Math.max(...taps),pulsePcmDiff,
      hold:[at(w.wrap)-1440,at(w.wrap),at(w.wrap)+1440].map(t=>mid(t,240)),
      leadIn,quiet,freshPeak:peak(v[1],at(w.next)+192,at(w.next)+1920)});
   }
   return out;
  },sign);
  A.equal(rows.length,2);
  for(const [i,r] of rows.entries()){
   const w=sign[i];
   A.equal(r.numberOfPulses,w.ticks);A.ok(r.pulseOnly&&r.sourcePulseUnchanged);
   A.deepEqual(r.phaseWitness,[[w.hold,w.end,w.midi]]);A.equal(r.fresh,w.next);A.equal(r.first,w.enter);
   A.ok(r.clickMin>.003&&r.clickMax-r.clickMin<1e-7&&r.pulsePcmDiff<1e-7,JSON.stringify(r));
   A.ok(r.hold.every(x=>x>.02)&&Math.max(...r.hold)<1.3*Math.min(...r.hold),JSON.stringify(r));
   A.equal(r.leadIn,0);A.equal(r.quiet,0);A.ok(r.freshPeak>.028);
  }
  A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),sampleRate:48000,scope:'synthetic timing only; no human performance',rows}));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
