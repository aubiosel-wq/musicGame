'use strict';
// Exact software-generated phase/clip timing; never a live instrument or recording.
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6513),root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port;
(async()=>{
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let b;
 try{
  A.ok(await Promise.race([once(s.stdout,'data').then(([x])=>String(x).includes(origin)),once(s,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  const p=await b.newPage();await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():r.abort());await p.goto(origin+'/koto-practice-corridor.html');
  const result=await p.evaluate(async()=>{
   const m=await import('/src/koto-practice-corridor-model.js'),{renderKotoPracticeCorridor:render}=await import('/src/koto-practice-corridor-audio.js');
   const rate=48000,zero=.061,base=293.6647679174076,raised=311.12698372208087,ix=ms=>Math.round((zero+ms/1000)*rate),ok=(v,t)=>{if(!v)throw Error(t);};
   async function renderPlan(plan){
    const ctx=new OfflineAudioContext(2,ix(1540),rate);render(ctx,plan,zero);const real=await ctx.startRendering();
    ok(real.sampleRate===rate&&real.numberOfChannels===2,'native stereo');
    return real.getChannelData(0);
   }
   const rms=(data,from,to)=>{let s=0;for(let i=ix(from);i<ix(to);i++)s+=data[i]*data[i];return Math.sqrt(s/(ix(to)-ix(from)));};
   function spectrum(x,lo,hi,phase){
    let ss=0,cc=0,wSum=0;const a=ix(lo),n=ix(hi)-a;
    for(let k=0;k<n;k++){const w=.5-.5*Math.cos(2*Math.PI*k/(n-1)),f=phase((a+k)/rate-zero);ss+=w*x[a+k]*Math.sin(f);cc+=w*x[a+k]*Math.cos(f);wSum+=w;}
    return 2*Math.hypot(ss,cc)/wSum;
   }
   const tone=(x,lo,hi,f)=>spectrum(x,lo,hi,t=>2*Math.PI*f*t);
   const chirp=(x,start,end,a,b)=>{
    const k=Math.log(end/start)/.36;
    return spectrum(x,a,b,t=>2*Math.PI*start*Math.expm1(k*(t-.420))/k);
   };
   function arrived(station){
    let w=m.updateWalk(m.createWalk(),{kind:'request',target:station});w=m.updateWalk(w,{kind:'depart'});
    for(let i=0;i<12&&!w.arrived;i++)w=m.updateWalk(w,{kind:'step'});
    ok(w.arrived&&w.at===station,'enter test uses an actual reached station');return w;
   }
   const [up,down,early,late,guide]=await Promise.all([
    ['press','up','natural'],['release','down','natural'],['press','up','early'],['release','down','late'],['lineage',null,null]
   ].map(([station,direction,damping])=>renderPlan(m.demoPlan(arrived(station),{direction,cutoff:damping}))));
   const endings=[tone(up,825,1015,raised),tone(up,825,1015,base),tone(down,825,1015,base),tone(down,825,1015,raised)];
   const starts=[tone(up,221,390,base),tone(up,221,390,raised),tone(down,221,390,raised),tone(down,221,390,base)];
   ok(starts[0]>starts[1]*2.7&&starts[2]>starts[3]*2.7&&endings[0]>endings[1]*2.7&&endings[2]>endings[3]*2.7,'both directions and absolute register verified');
   const continuous=[chirp(up,base,raised,434,759),chirp(down,raised,base,434,759)];
   ok(continuous[0]>Math.max(tone(up,434,759,base),tone(up,434,759,raised))*1.45&&continuous[1]>Math.max(tone(down,434,759,base),tone(down,434,759,raised))*1.45,'continuous modulation genuinely rendered');
   const stopped=[rms(early,618,780),rms(late,948,1120),rms(up,948,1110),rms(early,560,579)];
   ok(stopped[0]===0&&stopped[1]===0&&stopped[2]>.003&&stopped[3]>.003,'respective damping actually closes native signal');
   const neutral=[rms(guide,40,110),rms(guide,133,190),rms(guide,242,350),rms(guide,393,460),rms(guide,500,560)];
   ok(neutral[0]===0&&neutral[1]>.003&&neutral[2]===0&&neutral[3]>.003&&neutral[4]===0,'two separate neutral docent cues only');
   return {rate,starts,endings,continuous,stopped,neutral};
  });
  console.log(JSON.stringify({engine,version:b.version(),result,physicalInstrumentAcceptance:false}));
 }finally{if(b)await b.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
