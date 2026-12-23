// 48 kHz native witness of owner timing and a same-pitch new attack; no historical timbre claim.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5759),origin='http://127.0.0.1:'+port;
const tree=process.env.QA_TREE||path.resolve(__dirname,'..');
const score={
 guide:{tick:180,duration:3040,pitches:[67,65,64,62],priorEnd:4,ending:[9,16],bass:[[55,0,4],[60,4,8],[55,8,16]],
  variations:[{id:'correct',bounds:[4,6,8],join:'reattack'},{id:'early',bounds:[2,5,8],join:'reattack'},{id:'overrun',bounds:[4,6,9],join:'reattack'}]},
 transfer:{tick:150,duration:3760,pitches:[57,57,59,57],priorEnd:6,ending:[13,24],bass:[[50,0,6],[55,6,12],[50,12,24]],
  variations:[{id:'correct',bounds:[6,10,12],join:'reattack'},{id:'equal',bounds:[6,9,12],join:'reattack'},{id:'merge',bounds:[6,10,12],join:'merge'}]},
};
(async()=>{
 const child=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(([code])=>{throw Error('Server stopped '+code);})]);
  b=await P[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const p=await b.newPage(),errors=[],outside=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'
   ?r.continue():(outside.push(r.request().url()),r.abort()));
  A.equal((await p.goto(origin+'/appoggiatura-time-atelier.html')).status(),200);
  const result=await p.evaluate(async score=>{
   const M=await import('/src/appoggiatura-time-atelier-model.js');
   const {scheduleAppoggiaturaTime}=await import('/src/appoggiatura-time-atelier-audio.js');
   const sampleRate=48000,originMs=100,lead=80,gain=.09,epsilon=.0008;
   const ok=(test,message,detail)=>{if(!test)throw Error(message+' '+JSON.stringify(detail));};
   const eq=(l,r,msg)=>ok(JSON.stringify(l)===JSON.stringify(r),msg,{got:l,want:r});
   const frame=ms=>Math.round((originMs+ms)*sampleRate/1000),hz=m=>440*2**((m-69)/12);
   const sample=async plan=>{
    const ctx=new OfflineAudioContext(1,frame(plan.durationMs+80),sampleRate);
    const h=scheduleAppoggiaturaTime(ctx,plan,{start:originMs/1000});
    ok(h&&Math.abs((h.end-h.start)*1000-plan.durationMs)<1e-8,'common locked audio duration',h);
    const out=await ctx.startRendering();
    eq([out.sampleRate,out.numberOfChannels],[48000,1],'real native PCM format');
    return out.getChannelData(0);
   };
   const peak=(a,l,h)=>{
    let highest=0;for(let i=frame(l);i<frame(h);i++)highest=Math.max(highest,Math.abs(a[i]));return highest;
   };
   const fit=(a,l,h,f)=>{
    let ss=0,cc=0,cs=0,ys=0,yc=0;
    for(let i=frame(l);i<frame(h);i++){
     const q=i*f*2*Math.PI/sampleRate,s=Math.sin(q),c=Math.cos(q);
     ss+=s*s;cc+=c*c;cs+=c*s;ys+=a[i]*s;yc+=a[i]*c;
    }
    const q=ss*cc-cs*cs;return Math.hypot((cc*ys-cs*yc)/q,(ss*yc-cs*ys)/q);
   };
   const band=(a,s,tick,pitch)=>{
    const start=lead+tick*s.tick, v=fit(a,start+32,start+122,hz(pitch));
    ok(Math.abs(v-gain)<epsilon,'signed native carrier and constant plateau',{tick,pitch,v});return v;
   };
   const subtract=(a,b)=>Float32Array.from(a,(v,i)=>v-b[i]);
   const diff=(a,b)=>{let max=0;for(let i=0;i<a.length;i++)max=Math.max(max,Math.abs(a[i]-b[i]));return max;};
   const sig=(s,array,voice)=>array.map(([m,l,h])=>[voice,m,hz(m),lead+l*s.tick,lead+h*s.tick,gain,10,24,'sine']);
   const actual=plan=>plan.events.map(e=>[e.voice,e.midi,e.hz,e.atMs,e.endMs,e.gain,e.attackMs,e.releaseMs,e.wave]);
   const report={};
   for(const [id,s] of Object.entries(score)){
    const got={};
    for(const v of s.variations){
     let d=M.emptyDraft(id);const [start,resolve,end]=v.bounds;
     for(const [type,value] of Object.entries({start,resolve,end,join:v.join})){d=M.update(id,d,{type,value});ok(d,'signed edit accepted',{id,v,type});}
     const [prior,small,main,after]=s.pitches;
     const expected=v.join==='merge'?[[prior,0,resolve],[main,resolve,end],[after,...s.ending]]:
      [[prior,0,Math.min(start,s.priorEnd)],[small,start,resolve],[main,resolve,end],[after,...s.ending]];
     const melody=M.auditionPlan(id,d,'melody'),mix=M.auditionPlan(id,d,'mix');
     eq([melody.durationMs,mix.durationMs],[s.duration,s.duration],'same phase clock despite foil');
     eq(actual(melody),sig(s,expected,'melody'),'every independently signed melody event and envelope');
     eq(actual(mix).filter(a=>a[0]==='melody'),sig(s,expected,'melody'),'no mix timing or gain substitution');
     eq(actual(mix).filter(a=>a[0]==='bass'),sig(s,s.bass,'bass'),'same original bass notes in every draft');
     const melodyPcm=await sample(melody),mixPcm=await sample(mix),bassPcm=subtract(mixPcm,melodyPcm);
     for(const [pitch,t] of s.bass)band(bassPcm,s,t,pitch);
     for(const [,start] of expected)ok(peak(melodyPcm,lead+start*s.tick+30,lead+start*s.tick+100)>.087,
      'activity only from authored notes',{id,start,v});
     ok(peak(melodyPcm,-15,74)<2e-7&&peak(melodyPcm,s.duration-18,s.duration+35)<2e-7,'fixed lead/tail silence',{id,v});
     got[v.id]={melodyPcm,bassPcm,onsets:expected.map(x=>x[1])};
    }
    const fixedBass=Object.entries(got).map(([label,row])=>[label,diff(got.correct.bassPcm,row.bassPcm)]);
    for(const [label,residual] of fixedBass)ok(residual<1e-5,'actual common-clock bass unaffected by melody edit',{id,label,residual});
    const t=lead+s.priorEnd*s.tick;
    if(id==='guide'){
     const before=[band(got.correct.melodyPcm,s,3,67),band(got.early.melodyPcm,s,3,65)];
     const during=[band(got.correct.melodyPcm,s,4,65),band(got.correct.melodyPcm,s,6,64)];
     const quiet=peak(got.correct.melodyPcm,lead+8*s.tick+25,lead+8*s.tick+125);
     ok(quiet<2e-7,'owner end leaves original rest before ending',quiet);
     const overrun=band(got.overrun.melodyPcm,s,8,64);
     report[id]={fixedBass,anchor:t,before,during,quiet,overrun,onsets:Object.values(got).map(x=>x.onsets)};
    }else{
     const split=[band(got.correct.melodyPcm,s,9,57),band(got.equal.melodyPcm,s,9,59),band(got.correct.melodyPcm,s,10,59)];
     // Left and right diagnostic windows are inside the restart envelope, not a notated rest.
     const restart=[peak(got.correct.melodyPcm,t-13,t-4),peak(got.correct.melodyPcm,t+2,t+5)],
      sustained=[peak(got.merge.melodyPcm,t-13,t-4),peak(got.merge.melodyPcm,t+2,t+5)];
     ok(restart.every(v=>v<.056)&&sustained.every(v=>v>.087),'actual fresh same-pitch test vs same occupied ticks', {t,restart,sustained});
     band(got.correct.melodyPcm,s,5,57);band(got.correct.melodyPcm,s,6,57);band(got.merge.melodyPcm,s,6,57);
     report[id]={fixedBass,anchor:t,split,restart,sustained,onsets:Object.values(got).map(x=>x.onsets)};
    }
   }
   return report;
  },score);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),originalSyntheticOnly:true,sampleRate:48000,result}));
 }finally{await b?.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
