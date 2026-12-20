'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49218),base='http://127.0.0.1:'+port;
const signed={
 guide:{valve:'open',partials:[2,3,4,3],notes:[58,65,70,65],times:[200,600,1000,1400,2000],duration:2400,bend:[268,304]},
 transfer:{valve:'v2',partials:[4,3,2,3,4],notes:[69,64,57,64,69],times:[240,480,960,1680,1920,2640],duration:2880,bend:[365,400]},
};
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let j=0;;j++){if((await fetch(base).catch(()=>null))?.ok)break;if(j>=125)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage();
  await p.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  await p.goto(base);
  const output=await p.evaluate(async signed=>{
   const {emptyDraft,update,grade,auditionPlan}=await import('/src/trumpet-lip-slur-model.js');
   const {createTrumpetLipSlurTransport}=await import('/src/trumpet-lip-slur-audio.js');
   const rate=48000,F=ms=>Math.round(4800+48*ms);
   function draft(id,z){
    let d=emptyDraft(id);
    for(let slot=0;slot<z.partials.length;slot++){
     for(const [type,value] of [['valve',z.valve],['partial',z.partials[slot]],...(slot?[['join','step']]:[])])
      d=update(id,d,{type,slot,value});
    }
    return d;
   }
   async function raw(plan){
    const ac=new OfflineAudioContext(1,F(plan.durationMs+60),rate), osc=[], gains=[];
    const shim={
     state:'running',currentTime:0,destination:ac.destination,addEventListener(){},
     createOscillator(){
      const o=ac.createOscillator(), d={pitch:[]};osc.push(d);
      for(const method of ['setValueAtTime','exponentialRampToValueAtTime']){
       const original=o.frequency[method].bind(o.frequency);
       o.frequency[method]=(hz,t)=>{d.pitch.push([method,hz,Math.round(t*rate)]);return original(hz,t);};
      }
      for(const [method,key] of [['start','on'],['stop','off']]){
       const f=o[method].bind(o);
       o[method]=t=>{d[key]=Math.round(t*rate);d.shape=o.type;return f(t);};
      }
      return o;
     },
     createGain(){
      const g=ac.createGain(), flags=[];gains.push(flags);
      for(const method of ['setValueAtTime','exponentialRampToValueAtTime']){
       const original=g.gain[method].bind(g.gain);
       g.gain[method]=(value,t)=>{flags.push([method,value,Math.round(t*rate)]);return original(value,t);};
      }
      return g;
     },
    };
    const native=globalThis.AudioContext;globalThis.AudioContext=function(){return shim;};
    let run;
    try{run=await createTrumpetLipSlurTransport().start(plan);}
    finally{globalThis.AudioContext=native;}
    if(!run)throw Error('Production transport rejected plan');
    const pcm=await ac.startRendering(), x=new Float32Array(pcm.length);pcm.copyFromChannel(x,0);
    return {x,osc,gains,rate:pcm.sampleRate};
   }
   function rms(x,s,e){
    let sum=0;const start=F(s),end=F(e);
    for(let i=start;i<end;i++)sum+=x[i]*x[i];
    return Math.sqrt(sum/(end-start));
   }
   function periods(x,s,e){
    const t=[];
    for(let i=F(s)+1;i<F(e);i++)if(x[i-1]<0&&x[i]>=0)t.push(i-1-x[i-1]/(x[i]-x[i-1]));
    return t.slice(1).map((cur,i)=>rate/(cur-t[i]));
   }
   const maxDiff=(x,y)=>x.reduce((m,v,i)=>Math.max(m,Math.abs(v-y[i])),0);
   const median=n=>[...n].sort((a,b)=>a-b)[Math.floor(n.length/2)];
   const ans={};
   for(const [id,z] of Object.entries(signed)){
    const d=draft(id,z);
    const reattack=update(id,d,{type:'join',slot:1,value:'reattack'});
    const glide=update(id,d,{type:'join',slot:1,value:'glide'});
    const wrong=update(id,d,{type:'partial',slot:id==='guide'?1:2,value:id==='guide'?2:3});
    const fork=id==='guide'?update(id,update(id,d,{type:'valve',slot:2,value:'v23'}),{type:'partial',slot:2,value:5}):null;
    const p=await raw(auditionPlan(id,d,'draft')),q=await raw(auditionPlan(id,reattack,'draft')),
     g=await raw(auditionPlan(id,glide,'draft')),w=await raw(auditionPlan(id,wrong,'draft')),
     r=await raw(auditionPlan(id,null,'reference')),alt=fork&&await raw(auditionPlan(id,fork,'draft'));
    const seam=z.times[1], lower=seam-8,upper=seam+8;
    const ratio=x=>[rms(x,lower,seam-1)/rms(p.x,seam-58,seam-18),rms(x,seam+1,upper)/rms(p.x,seam+18,seam+58)];
    const notes=z.notes.map((_,i)=>{
      const k=z.times[i], l=z.times[i+1];return median(periods(p.x,(k+l)/2-30,(k+l)/2+30));
    });
    const wrongIndex=id==='guide'?1:2, m=(z.times[wrongIndex]+z.times[wrongIndex+1])/2;
    ans[id]={rate:p.rate,grade:[d,reattack,glide,wrong].map(x=>grade(id,x).passed),
     forkGrade:fork&&Object.fromEntries(['pitch','fixedValve','crossPartial','singleAttack','discrete','passed'].map(k=>[k,grade(id,fork)[k]])),sameFork:alt&&maxDiff(p.x,alt.x),change:maxDiff(p.x,w.x),
     onset:p.osc.map(x=>[x.on,x.off,x.shape]),tongue:q.osc.map(x=>[x.on,x.off,x.shape]),
     reference:r.osc.map(x=>[x.on,x.off,x.shape]),freq:p.osc[0].pitch,
     tonguePitch:q.osc.flatMap(x=>x.pitch),referencePitch:r.osc.flatMap(x=>x.pitch),
     glideOnset:g.osc.map(x=>[x.on,x.off,x.shape]),
     envelope:p.gains[1],tongueEnvelopes:q.gains.slice(1),
     glideShape:g.osc[0].pitch.slice(0,4),ratios:[ratio(p.x),ratio(q.x),ratio(g.x)],
     steady:notes, wrongCenter:median(periods(w.x,m-30,m+30)),
     before:[periods(p.x,seam-56,seam-34),periods(g.x,seam-56,seam-34)],
     after:[median(periods(p.x,seam+24,seam+54)),median(periods(g.x,seam+24,seam+54))],
     silence:[rms(p.x,0,z.times[0]-2),rms(p.x,z.times.at(-1)+2,z.duration)],
    };
   }
   return ans;
  },signed);
  const F=ms=>Math.round(4800+48*ms), Hz=n=>440*2**((n-69)/12);
  for(const [id,z] of Object.entries(signed)){
   const o=output[id], seam=z.times[1], commonStart=z.times[0],last=z.times.at(-1);
   a.equal(o.rate,48000);a.deepEqual(o.grade,[true,false,false,false]);
   if(id==='guide'){a.deepEqual(o.forkGrade,{pitch:true,fixedValve:false,crossPartial:true,singleAttack:true,discrete:true,passed:false});a.ok(o.sameFork<2**-21,JSON.stringify(o));}
   a.ok(o.change>.025);a.deepEqual(o.silence,[0,0]);
   a.deepEqual(o.onset,[[F(commonStart),F(last),'triangle']]);a.deepEqual(o.glideOnset,o.onset);
   a.deepEqual(o.tongue,[[F(commonStart),F(seam),'triangle'],[F(seam),F(last),'triangle']]);
   a.deepEqual(o.reference,z.notes.map((_,i)=>[F(z.times[i]),F(z.times[i+1]),'triangle']));
   a.deepEqual(o.freq.map(p=>[p[0],p[2]]),z.times.map(t=>['setValueAtTime',F(t)]));
   a.deepEqual(o.referencePitch.map(p=>[p[0],p[2]]),z.notes.flatMap((_,i)=>[['setValueAtTime',F(z.times[i])],['setValueAtTime',F(z.times[i+1])]]));
   a.deepEqual(o.tonguePitch.map(p=>[p[0],p[2]]),z.times.flatMap((t,i)=>Array.from({length:i===1?2:1},()=>['setValueAtTime',F(t)])));
   for(const [i,n] of z.notes.entries()){
    a.ok(Math.abs(o.freq[i][1]-Hz(n))<1e-7);
    a.ok(Math.abs(o.referencePitch[i*2][1]-Hz(n))<1e-7&&Math.abs(o.referencePitch[i*2+1][1]-Hz(n))<1e-7);
    a.ok(Math.abs(o.tonguePitch[i+(i?1:0)][1]-Hz(n))<1e-7);a.ok(Math.abs(o.steady[i]-Hz(n))<1.3,JSON.stringify(o.steady));
   }
   a.deepEqual(o.envelope.map(x=>x[2]),[F(commonStart),F(commonStart+18),F(last-35),F(last)]);
   a.deepEqual(o.tongueEnvelopes.map(g=>g.map(x=>x[2])),[[F(commonStart),F(commonStart+18),F(seam-35),F(seam)],[F(seam),F(seam+18),F(last-35),F(last)]]);
   a.ok(Math.abs(o.wrongCenter-Hz(id==='guide'?58:64))<1.3,JSON.stringify(o));
   a.deepEqual(o.glideShape.slice(0,3).map(x=>[x[0],x[2]]),[
    ['setValueAtTime',F(commonStart)],['setValueAtTime',F(seam-90)],['exponentialRampToValueAtTime',F(seam)]]);
   for(const [i,r] of o.ratios.entries())a.ok(r.every(x=>i===1?x<.15:x>.72),JSON.stringify(o.ratios));
   a.ok(o.before[0].length>=3&&o.before[0].every(f=>Math.abs(f-Hz(z.notes[0]))<1.3),JSON.stringify(o.before));
   a.ok(o.before[1].length>=3&&o.before[1].every(f=>f>=z.bend[0]&&f<=z.bend[1]),JSON.stringify(o.before));
   a.ok(o.after.every(f=>Math.abs(f-Hz(z.notes[1]))<1.3),JSON.stringify(o.after));
  }
  console.log(JSON.stringify({engine,version:b.version(),actualOfflineWebAudio:true,testedRate:48000,proof:'fixed-valve-step vs reattack vs glide and equal-audio valve foil',physical:false,output}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
