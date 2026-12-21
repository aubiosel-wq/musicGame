// Independent 48 kHz PCM audit of non-vocal score and cue audio.
'use strict';
const A=require('node:assert/strict'), {readFileSync}=require('node:fs'),{join}=require('node:path'),PW=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',host='http://lyric-bridge-fixture.test';
const paths=['german-lyric-bridge-model.js','cadence-workshop-audio.js'];
const sign=[
 {id:'guide',index:0,ms:128,at:4,tie:16,next:24,marker:21,midi:66},
 {id:'guide',index:1,ms:128,at:4,tie:16,next:24,marker:22,midi:66},
 {id:'transfer',index:0,ms:157,at:3,tie:12,next:17,marker:14,midi:69},
 {id:'transfer',index:1,ms:157,at:5,tie:12,next:20,marker:18,midi:67}
];
(async()=>{
 const browser=await PW[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{executablePath:process.env.BROWSER_EXECUTABLE||undefined});
 const p=await browser.newPage(),outside=[];
 try {
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),name=u.pathname.slice(1);
   if(u.origin!==host||(!paths.includes(name)&&name!=='')){outside.push(r.request().url());return r.abort();}
   return r.fulfill(name===''?{contentType:'text/html',body:'<!doctype html><title>Timing-proxy PCM audit</title>'}:
    {contentType:'text/javascript',body:readFileSync(join(__dirname,'../src',name),'utf8')});
  });
  await p.goto(host+'/');
  const checks=await p.evaluate(async specs=>{
   const {emptyDraft,update,auditionPlan}=await import('/german-lyric-bridge-model.js');
   const {renderCadence}=await import('/cadence-workshop-audio.js');
   const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext,sr=48000,base=.08;
   const convert={score:'soprano',piano:'bass',mark:'inner'};
   const out=[];
   for(const w of specs){
    const draft=update(w.id,emptyDraft(w.id),{index:w.index,kind:'bridge',value:w.marker});
    const raw=auditionPlan(w.id,draft,{index:w.index,mode:'reference'});
    const alt=auditionPlan(w.id,draft,{index:w.index,mode:'annotation'});
    async function render(take,scoreOnly=false){
     const events=take.events.filter(e=>!scoreOnly||e.line==='score').map(e=>({...e,role:convert[e.line]}));
     const ctx=new Offline(2,Math.ceil((take.seconds+base+.03)*sr),sr);
     renderCadence(ctx,{seconds:take.seconds,events},base);
     const result=await ctx.startRendering();
     return [result.getChannelData(0),result.getChannelData(1)];
    }
    const sample=t=>Math.round((base+t*w.ms/1000)*sr),[start,tie,next,mark]=[w.at,w.tie,w.next,w.marker].map(sample);
    const x=await render(raw),y=await render(alt),score=await render(raw,true);
    const cueEnd=sample(w.marker+.4);
    let unchanged=0,cue=0;
    for(const ch of [0,1])for(let i=0;i<x[ch].length;i++){
     const delta=Math.abs(x[ch][i]-y[ch][i]);
     if(i>=mark-128&&i<cueEnd+128)cue=Math.max(cue,delta);
     else unchanged=Math.max(unchanged,delta);
    }
    const hz=440*2**((w.midi-69)/12);
    function amplitude(buffer,middle){
     let re=0,im=0;const n=960;
     for(let j=0;j<n;j++){
      const phase=2*Math.PI*hz*j/sr,v=buffer[middle-n/2+j]*(.5-.5*Math.cos(2*Math.PI*j/(n-1)));
      re+=v*Math.cos(phase);im+=v*Math.sin(phase);
     }
     return 4*Math.hypot(re,im)/n;
    }
    let pre=0;for(let i=0;i<start-128;i++)pre=Math.max(pre,Math.abs(score[1][i]));
    const first=raw.events.filter(e=>e.line==='score'&&e.start<next/sr-base-1e-6);
    out.push({id:w.id,index:w.index,pre,cue,unchanged,firstCount:first.length,
     anchors:first.map(e=>[e.from,e.to,e.midi]),hold:[tie-960,tie,tie+960].map(t=>amplitude(score[1],t))});
   }
   return out;
  },sign);
  for(const [i,r] of checks.entries()){
   const w=sign[i];
   A.equal(r.pre,0);A.equal(r.firstCount,1);A.deepEqual(r.anchors,[[w.at,w.next,w.midi]]);
   A.ok(r.cue>.04&&r.unchanged<1e-6,JSON.stringify(r));
   A.ok(r.hold.every(x=>x>.039)&&Math.max(...r.hold)/Math.min(...r.hold)<1.12,JSON.stringify(r));
  }
  A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:browser.version(),sampleRate:48000,scope:'timing only, no spoken or sung vowel',checks}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
