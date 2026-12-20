'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const dir=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49261),base='http://127.0.0.1:'+port;
const signs={
 guide:{base:174.61411571650194,labels:['A','B','C'],early:[140,215],late:[450,790],core:[140,1110],strike:[[140,220],[146,234]],tail:[[278,915],[300,940]]},
 transfer:{base:220,labels:['B','C','A'],early:[190,278],late:[530,880],core:[190,1220],strike:[[190,270],[196,284]],tail:[[352,1020],[375,1050]]},
};
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:dir,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=150)throw Error('No local server');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage();await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());await p.goto(base);
  const data=await p.evaluate(async signs=>{
   const {getStudy,auditionPlan,referencePlan}=await import('/src/shamisen-witness-model.js');
   const {renderShamisenWitness}=await import('/src/shamisen-witness-audio.js');
   const rate=48000,F=ms=>Math.round(4800+48*ms);
   async function render(plan){
    const ctx=new OfflineAudioContext(1,F(plan.durationMs+70),rate),native=ctx.createOscillator.bind(ctx),events=[];
    ctx.createOscillator=()=>{
     const o=native(),set=o.frequency.setValueAtTime.bind(o.frequency),on=o.start.bind(o),off=o.stop.bind(o),v={};events.push(v);
     o.frequency.setValueAtTime=(hz,t)=>{v.hz=hz;v.intrinsic=o.frequency.value;v.at=Math.round(t*rate);return set(hz,t);};
     o.start=t=>{v.first=Math.round(t*rate);v.wave=o.type;return on(t);};
     o.stop=t=>{v.last=Math.round(t*rate);return off(t);};
     return o;
    };
    renderShamisenWitness(ctx,plan,.1);
    const pcm=await ctx.startRendering(),x=new Float32Array(pcm.length);
    pcm.copyFromChannel(x,0);return {x,events,rate:pcm.sampleRate};
   }
   function amp(x,f,u,v){
    const from=F(u),to=F(v);let c=0,s=0,w=0;
    for(let i=from;i<to;i++){
     const weight=.5-.5*Math.cos(2*Math.PI*(i-from)/(to-from-1)),phase=2*Math.PI*(i-from)*f/rate;
     c+=weight*Math.cos(phase)*x[i];s+=weight*Math.sin(phase)*x[i];w+=weight;
    }
    return 2*Math.hypot(c,s)/w;
   }
   function diff(xs,ys,u=0,v=xs.length,fn=(x,y)=>x-y){
    let result=0;for(let i=u;i<v;i++)result=Math.max(result,Math.abs(fn(xs[i],ys[i],i)));return result;
   }
   function out(x,events){
    let max=0;for(let i=0;i<x.length;i++)if(!events.some(e=>e.first<=i&&i<e.last))max=Math.max(max,Math.abs(x[i]));
    return max;
   }
   const result={};
   for(const [id,k] of Object.entries(signs)){
    const [basic,late,bright]=k.labels,trip=[basic,late,bright];
    const plans=trip.map(card=>auditionPlan(id,card,'mix'));
    const mixes=[],cores=[],colors=[],refs=[];
    for(const [i,c] of trip.entries()){
     mixes.push(await render(plans[i]));
     cores.push(await render(auditionPlan(id,c,'core')));
     colors.push(await render(auditionPlan(id,c,'color')));
    }
    const choices=getStudy(id).pitches;
    for(const choice of choices)refs.push(await render(referencePlan(id,choice.id)));
    const core=cores[0].x,l0=F(k.late[0]),l1=F(k.late[1]),e0=F(k.early[0]),e1=F(k.early[1]);
    result[id]={
     rate:cores[0].rate,cores:cores.map(c=>c.events),colors:colors.map(c=>c.events),mixes:mixes.map(c=>c.events),refs:refs.map(c=>c.events),
     fr:cores.map(x=>amp(x.x,k.base,...k.late)),
     strong: colors.map(x=>[amp(x.x,k.base*6.37,...k.late),amp(x.x,k.base*8.21,...k.late)]),
     coreResidual:cores.map(c=>diff(c.x,core)),prefix:diff(mixes[0].x,mixes[1].x,0,F(k.tail[0][0])),
     scale:diff(colors[2].x,colors[0].x,e0,e1,(x,y)=>x-2*y),lateSilent:[0,2].map(n=>diff(colors[n].x,core,l0,l1,x=>x)),
     additive:mixes.map((m,i)=>diff(m.x,cores[i].x,0,m.x.length,(x,y,j)=>x-y-colors[i].x[j])),
     supports:[...cores,...colors,...mixes,...refs].map(t=>out(t.x,t.events)),
     nativeInitialized:[...cores,...colors,...mixes,...refs].flatMap(t=>t.events).every(v=>v.wave==='sine'&&v.at===v.first&&Math.abs(v.intrinsic-v.hz)<.0002),
    };
   }
   return result;
  },signs);
  const F=t=>4800+48*t,hz=m=>440*2**((m-69)/12);
  for(const [id,k] of Object.entries(signs)){
   const r=data[id];
   a.equal(r.rate,48000);a.equal(r.nativeInitialized,true);
   a.deepEqual(r.cores.map(x=>x.map(v=>[v.first,v.last])),Array.from({length:3},()=>[k.core.map(F)]));
   const pairs=k.strike.map(x=>x.map(F));
   a.deepEqual(r.colors.map(list=>list.map(x=>[x.first,x.last])),[pairs,[...pairs,...k.tail.map(x=>x.map(F))],pairs]);
   for(const [i,v] of (id==='guide'?[52,53,54]:[56,57,58]).entries()){
    a.equal(r.refs[i].length,1);a.ok(Math.abs(r.refs[i][0].hz-hz(v))<1e-6);
   }
   a.ok(r.fr.every(x=>x>.025));
   a.ok(r.strong[1][0]>.010&&r.strong[1][1]>.008,JSON.stringify(r.strong));
   a.deepEqual(r.strong[0],[0,0]);a.deepEqual(r.strong[2],[0,0]);
   a.ok([...r.coreResidual,r.prefix,r.scale,...r.additive].every(x=>x<2**-19));
   a.deepEqual(r.lateSilent,[0,0]);a.ok(r.supports.every(x=>x===0));
  }
  console.log(JSON.stringify({engine,version:b.version(),separateCore:true,lateOutlastsBright:true,nativeSignedClocks:true,originalSynthetic:true,physical:false,data}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
