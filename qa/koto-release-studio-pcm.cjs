// Native OfflineAudioContext: one synthetic pluck, falling pitch or actual damped silence.
'use strict';
const A=require('node:assert/strict'),{chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6393),origin='http://127.0.0.1:'+port;
const root=process.env.QA_TREE||resolve(__dirname,'..');
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 let b;
 try{
  for(let i=0;i<120;i++){
   if(await fetch(origin+'/').then(x=>x.ok).catch(()=>false))break;
   if(i===119)throw Error('local server not ready');
   await new Promise(r=>setTimeout(r,55));
  }
  const opts=engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined;
  b=await ({chromium,webkit})[engine].launch(opts);
  const p=await b.newPage();await p.goto(origin+'/');
  const proof=await p.evaluate(async()=>{
   const {getStudy,emptyDraft,update,auditionPlan}=await import('/src/koto-release-studio-model.js');
   const {renderKotoRelease}=await import('/src/koto-release-studio-audio.js');
   const rate=48000,origin=.045;
   function plan(id,take,values){
    let d=emptyDraft(id);for(const [kind,value] of Object.entries(values))d=update(id,d,{kind,take,value});
    return auditionPlan(id,take,d);
   }
   async function pcm(plan){
    const ctx=new OfflineAudioContext(2,Math.ceil((origin+plan.durationMs/1000+.075)*rate),rate);
    renderKotoRelease(ctx,plan,origin);
    const b=await ctx.startRendering();return [b.getChannelData(0),b.getChannelData(1)];
   }
   const hz=m=>440*Math.pow(2,(m-69)/12);
   const at=(q,s)=>origin+s.tickMs*q/1000;
   function corr(x,from,to,phase){
    const a=Math.round(from*rate),z=Math.round(to*rate);let s=0,c=0,d=0;
    for(let i=a;i<z;i++){
     const win=.5-.5*Math.cos(2*Math.PI*(i-a)/(z-a-1)),theta=phase(i/rate);
     s+=x[i]*win*Math.sin(theta);c+=x[i]*win*Math.cos(theta);d+=win;
    }
    return 2*Math.hypot(s,c)/d;
   }
   function rms(x,from,to){
    const a=Math.round(from*rate),b=Math.round(to*rate);let y=0;
    for(let i=a;i<b;i++)y+=x[i]*x[i];
    return Math.sqrt(y/(b-a));
   }
   function peakDifference(a,b,from,to){
    let peak=0;
    for(let c=0;c<2;c++)for(let i=Math.round(from*rate);i<Math.round(to*rate);i++)peak=Math.max(peak,Math.abs(a[c][i]-b[c][i]));
    return peak;
   }
   const def={guide:{string:6,other:5,base:63,cents:100,pluck:4,end:12,ref:14,A:[1,3],B:[6,9],damp:10},
    transfer:{string:9,other:10,base:70,cents:200,pluck:5,end:15,ref:17,A:[2,4],B:[7,11],damp:13}}, result={};
   for(const [id,k] of Object.entries(def)){
    const st=getStudy(id),baseHz=hz(k.base),up=hz(k.base+k.cents/100);
    const x=plan(id,'a',{string:k.string,start:k.A[0],reach:k.A[1]});
    const y=plan(id,'b',{string:k.string,start:k.B[0],reach:k.B[1]});
    const z=plan(id,'b',{string:k.other,start:k.B[0],reach:k.B[1]});
    const c=plan(id,'b',{string:k.string,start:k.B[0],reach:k.B[1],mute:k.damp});
    const [pre,post,wrong,cut]=await Promise.all([pcm(x),pcm(y),pcm(z),pcm(c)]);
    const strike=at(k.pluck,st),begin=at(k.B[0],st),reach=at(k.B[1],st),end=at(k.end,st),ref=at(k.ref,st),damp=at(k.damp,st);
    const early=[strike+.03,begin-.027],late=[reach+.025,end-.04],middle=[begin+.02,reach-.02];
    const pitch=(arr,[lo,hi])=>[baseHz,up].map(f=>corr(arr[0],lo,hi,t=>2*Math.PI*f*(t-lo)));
    const bend=Math.log(baseHz/up)/(reach-begin),phase=t=>2*Math.PI*up*Math.expm1(bend*(t-begin))/bend;
    result[id]={rate,baseHz,raisedHz:up,earlyA:pitch(pre,early),earlyB:pitch(post,early),lateB:pitch(post,late),lateWrong:pitch(wrong,late),
     descending:corr(post[0],...middle,phase),staticCandidates:pitch(post,middle),
     uninterrupted:[rms(post[0],begin-.032,begin-.008),rms(post[0],begin+.008,begin+.032)],
     afterDamp:{kept:rms(post[0],damp+.026,damp+.105),cut:rms(cut[0],damp+.026,damp+.105)},
     sameLaterReference:Math.max(peakDifference(pre,post,ref+.021,ref+.183),peakDifference(cut,wrong,ref+.021,ref+.183)),
     terminal:rms(post[0],post[0].length/rate-.037,post[0].length/rate-.006)};
   }
   return result;
  });
  for(const x of Object.values(proof)){
   A.equal(x.rate,48000);
   A.ok(x.earlyA[0]>x.earlyA[1]*2.7&&x.earlyB[1]>x.earlyB[0]*2.7,JSON.stringify(x));
   A.ok(x.lateB[0]>x.lateB[1]*2.7&&x.lateWrong[1]>x.lateWrong[0]*2.7,JSON.stringify(x));
   A.ok(x.descending>Math.max(...x.staticCandidates)*1.22,JSON.stringify(x));
   A.ok(x.uninterrupted.every(v=>v>.009)&&x.uninterrupted[1]<x.uninterrupted[0]*1.3);
   A.ok(x.afterDamp.kept>.009);A.equal(x.afterDamp.cut,0);
   A.ok(x.sameLaterReference<1e-6);A.equal(x.terminal,0);
  }
  console.log(JSON.stringify({engine,browser:b.version(),proof}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
