'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49182),base='http://127.0.0.1:'+port;
const signed={guide:{dimensions:3600,key:640,middle:680,hold:800,halfRelease:1110,end:1180,quiet:1260,
 shelf:[800,920],rawGate:[620,1020],late:940},transfer:{dimensions:4200,key:480,middle:520,hold:640,halfRelease:830,end:900,quiet:920,
 shelf:[620,680],rawGate:[460,740],late:740}};
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=120)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage();await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());await p.goto(base);
  const observed=await p.evaluate(async signed=>{
   const {emptyDraft,update,grade,auditionPlan,renderPCM}=await import('/src/sidechain-ducking-model.js');
   const {renderSidechainDucking}=await import('/src/sidechain-ducking-audio.js');
   const rate=48000,o=.100,baseFrame=4800;
   function draft(id,params){
    let d=emptyDraft(id);
    for(const [type,value] of Object.entries(params))d=update(id,d,{type,value});
    return d;
   }
   async function capture(id,d,scope){
    const digital=renderPCM(id,d,scope);
    if(!(digital instanceof Float32Array))throw Error('No actual samples for '+scope);
    const ctx=new OfflineAudioContext(1,baseFrame+digital.length+384,rate);
    const create=ctx.createBufferSource.bind(ctx),actual=[];
    ctx.createBufferSource=()=>{
     const v=create(),original=v.start.bind(v);
     v.start=(...args)=>{original(...args);actual.push([args[0],v.buffer.length,v.buffer.sampleRate]);};return v;
    };
    renderSidechainDucking(ctx,digital,o);
    const buf=await ctx.startRendering(),all=new Float32Array(buf.length);buf.copyFromChannel(all,0);
    let pre=0,post=0;
    for(let i=0;i<baseFrame;i++)pre=Math.max(pre,Math.abs(all[i]));
    for(let i=baseFrame+digital.length;i<all.length;i++)post=Math.max(post,Math.abs(all[i]));
    return {samples:all.subarray(baseFrame,baseFrame+digital.length),actual,pre,post};
   }
   function exact(x,y,also=null,gain=0){
    return x.reduce((max,v,i)=>Math.max(max,Math.abs(v-y[i]-(also?also[i]*gain:0))),0);
   }
   function peak(x){
    return x.reduce((max,v)=>Math.max(max,Math.abs(v)),0);
   }
   function dB(program,wet,t){
    const j=Math.round(t*48);let chosen=-1,level=0;
    for(let i=Math.max(0,j-20);i<j+20;i++)if(Math.abs(program[i])>level){level=Math.abs(program[i]);chosen=i;}
    if(chosen<0||level<.001)throw Error('No measurable programme sample near '+t);
    return -20*Math.log10(Math.abs(wet[chosen]/program[chosen]));
   }
   function residual(mix,companion,wet,raw=null){
    let err=0;
    for(let j=0;j<mix.length;j++)err=Math.max(err,Math.abs(mix[j]-companion[j]-wet[j]-(raw?.[j]??0)*.28));
    return err;
   }
   const out={};
   for(const [id,z] of Object.entries(signed)){
    const settings={source:'cue',keyOutput:'silent',attackMs:80,releaseMs:140,limitDb:9};
    const good=draft(id,settings),late=draft(id,{...settings,source:'decoy'}),off=draft(id,{...settings,source:'off'}),
     direct=draft(id,{...settings,keyOutput:'mix'}),slow=draft(id,{...settings,releaseMs:520});
    const results=[];
    for(const [d,scope] of [[good,'dry'],[good,'wet'],[good,'mix'],[good,'foreground'],[good,'cue'],[good,'detector'],
     [off,'wet'],[late,'wet'],[direct,'wet'],[direct,'mix'],[direct,'foreground'],[slow,'wet']]){
     results.push(await capture(id,d,scope));
    }
    const [dry,wet,mix,front,raw,det,quiet,shift,directWet,directMix,directFront,long]=results.map(r=>r.samples);
    const expected=auditionPlan(id,good,'mix'),shifted=auditionPlan(id,late,'mix');
    const area=plan=>plan.reduction.reduce((n,x,i,arr)=>n+(i?((x.db+arr[i-1].db)*.5)*(x.atMs-arr[i-1].atMs):0),0);
    const g=grade(id,good),l=grade(id,late),k=grade(id,direct),u=grade(id,slow);
    out[id]={native:results.map(x=>x.actual),edge:results.map(x=>[x.pre,x.post]),
     nulls:{key:exact(raw,det),off:exact(dry,quiet),mix:residual(mix,front,wet),wetAgainstLeaked:exact(wet,directWet),
      frontAgainstLeaked:exact(front,directFront),actualLeak:residual(directMix,front,wet,raw),mixChanged:exact(mix,directMix)},
     diagnosticPositive:[peak(raw),peak(front),peak(dry)],
     at:[z.key,z.middle,z.hold,z.halfRelease,z.end].map(t=>dB(dry,wet,t)),
     shiftedAt:dB(dry,shift,z.hold),longAt:dB(dry,long,z.quiet),
     area:[area(expected),area(shifted)],grade:[g.passed,l.passed,k.passed,u.passed],
     causes:[l.routing,l.protection,k.routing,k.isolation,k.protection,k.recovery,u.recovery]};
   }
   return out;
  },signed);
  for(const [id,r] of Object.entries(observed)){
   const z=signed[id];
   for(const s of r.native)a.deepEqual(s,[[.1,z.dimensions*48,48000]]);
   for(const edge of r.edge)a.deepEqual(edge,[0,0]);
   a.deepEqual(r.grade,[true,false,false,false]);a.deepEqual(r.causes,[false,false,true,false,true,true,false]);
   for(const k of ['key','off','mix','wetAgainstLeaked','frontAgainstLeaked','actualLeak'])a.ok(r.nulls[k]<2**-21,JSON.stringify(r.nulls));
   a.ok(r.nulls.mixChanged>.02&&Math.min(...r.diagnosticPositive)>.04,JSON.stringify(r));
   a.ok(r.at.every((d,i)=>Math.abs(d-[0,4.5,9,4.5,0][i])<.105),JSON.stringify(r.at));
   a.ok(r.shiftedAt<1&&r.longAt>4,JSON.stringify(r));
   const [first,second]=r.area;
   a.ok(Math.abs(first-second)<1e-5&&Math.abs(first-(id==='guide'?7560:9090))<.25,JSON.stringify(r.area));
  }
  console.log(JSON.stringify({engine,causalExternalPCM:true,fixedAudibleCompanion:true,sameAreaCanMiss:true,physical:false,...observed}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
