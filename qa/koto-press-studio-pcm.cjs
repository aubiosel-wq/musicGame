// Real 48 kHz browser OfflineAudioContext evidence. No mic, sample library or instrument device.
'use strict';
const A=require('node:assert/strict'),{chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6363),origin='http://127.0.0.1:'+port;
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
  const out=await p.evaluate(async()=>{
   const {getStudy,emptyDraft,update,auditionPlan}=await import('/src/koto-press-studio-model.js');
   const {renderKotoPress}=await import('/src/koto-press-studio-audio.js');
   const rate=48000,origin=.045;
   function authored(id,take,values){
    let d=emptyDraft(id);
    for(const [kind,value] of Object.entries(values))d=update(id,d,{kind,take,value});
    return auditionPlan(id,take,d);
   }
   const freq=m=>440*Math.pow(2,(m-69)/12);
   const at=(ticks,t)=>origin+ticks*t.tickMs/1000;
   async function pcm(plan){
    const a=new OfflineAudioContext(2,Math.ceil((origin+plan.durationMs/1000+.065)*rate),rate);
    renderKotoPress(a,plan,origin);
    const y=await a.startRendering();return [y.getChannelData(0),y.getChannelData(1)];
   }
   function coefficient(x,frequency,from,to){
    const start=Math.round(from*rate),count=Math.round((to-from)*rate);
    let s=0,c=0,w=0;
    for(let i=0;i<count;i++){
     const win=.5-.5*Math.cos(2*Math.PI*i/(count-1)),angle=2*Math.PI*frequency*i/rate;
     s+=x[start+i]*win*Math.sin(angle);c+=x[start+i]*win*Math.cos(angle);w+=win;
    }
    return 2*Math.hypot(s,c)/w;
   }
   function bendCoefficient(x,base,target,from,to){
    const k=Math.log(target/base)/(to-from),a=Math.round((from+.014)*rate),z=Math.round((to-.014)*rate);
    let sine=0,cosine=0,w=0;
    for(let i=a;i<z;i++){
     const win=.5-.5*Math.cos(2*Math.PI*(i-a)/(z-a-1)),at=i/rate-from;
     const angle=2*Math.PI*base*Math.expm1(k*at)/k;
     sine+=x[i]*win*Math.sin(angle);cosine+=x[i]*win*Math.cos(angle);w+=win;
    }
    return 2*Math.hypot(sine,cosine)/w;
   }
   function rms(x,from,to){
    const a=Math.round(from*rate),b=Math.round(to*rate);
    let y=0;for(let i=a;i<b;i++)y+=x[i]*x[i];return Math.sqrt(y/(b-a));
   }
   function compare(a,b,from,to){
    let peak=0;
    for(let c=0;c<2;c++)for(let i=Math.round(from*rate);i<Math.round(to*rate);i++)peak=Math.max(peak,Math.abs(a[c][i]-b[c][i]));
    return peak;
   }
   const result={};
   for(const [id,values] of Object.entries({guide:{a:[1,3],b:[6,8],repluck:9},transfer:{a:[0,2],b:[5,7],repluck:9}})){
    const t=getStudy(id),base=t.plucked.midi,cents=t.target.cents;
    const common={string:t.plucked.string,cents};
    const a=authored(id,'a',{...common,start:values.a[0],reach:values.a[1]}),
     rise=authored(id,'b',{...common,start:values.b[0],reach:values.b[1]}),
     wrong=authored(id,'b',{...common,string:t.reference.string,start:values.b[0],reach:values.b[1]}),
     extra=authored(id,'b',{...common,start:values.b[0],reach:values.b[1],repluck:values.repluck});
    const [pre,post,bad,again]=await Promise.all([pcm(a),pcm(rise),pcm(wrong),pcm(extra)]);
    const strike=at(t.plucked.startTick,t),press=at(values.b[0],t),reach=at(values.b[1],t),repluck=at(values.repluck,t),ref=at(t.reference.startTick,t);
    const early=[strike+.04,press-.028],later=[reach+.04,at(t.plucked.endTick,t)-.05];
    const tone=(x,span)=>[coefficient(x,freq(base),...span),coefficient(x,freq(t.target.midi),...span)];
    result[id]={rate,earlyBefore:tone(pre[0],early),earlyAfter:tone(post[0],early),lateAfter:tone(post[0],later),
      badLate:tone(bad[0],later),midBend:bendCoefficient(post[0],freq(base),freq(t.target.midi),press,reach),
      midStatic:tone(post[0],[press+.014,reach-.014]),bendContinuity:[rms(post[0],press-.025,press-.009),rms(post[0],press+.009,press+.025)],
      secondAttack:[rms(post[0],repluck+.016,repluck+.041),rms(again[0],repluck+.016,repluck+.041)],
      referenceAudioDelta:compare(pre,post,ref+.02,ref+.17),referenceWrongDelta:compare(bad,post,ref+.02,ref+.17),
      terminal:rms(post[0],post[0].length/rate-.039,post[0].length/rate-.006)};
   }
   return result;
  });
  for(const x of Object.values(out)){
   A.equal(x.rate,48000);
   A.ok(x.earlyBefore[1]>x.earlyBefore[0]*2.7,JSON.stringify(x));
   A.ok(x.earlyAfter[0]>x.earlyAfter[1]*2.7,JSON.stringify(x));
   A.ok(x.lateAfter[1]>x.lateAfter[0]*2.7,JSON.stringify(x));
   A.ok(x.badLate[0]>x.badLate[1]*2.7,JSON.stringify(x));
   A.ok(x.midBend>Math.max(...x.midStatic)*1.17,JSON.stringify(x));
   A.ok(x.bendContinuity.every(v=>v>.009)&&x.bendContinuity[1]<x.bendContinuity[0]*1.3,JSON.stringify(x));
   A.ok(x.secondAttack[1]>x.secondAttack[0]*1.4,JSON.stringify(x));
   A.ok(x.referenceAudioDelta<=1e-6&&x.referenceWrongDelta<=1e-6,JSON.stringify(x));
   A.equal(x.terminal,0);
  }
  console.log(JSON.stringify({engine,browser:b.version(),proof:out}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
