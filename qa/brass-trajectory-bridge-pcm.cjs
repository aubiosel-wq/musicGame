'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49227),base='http://127.0.0.1:'+port;
const trials=[['guide',0,'GSR'],['guide',3,'SRG'],['transfer',4,'RGS'],['transfer',1,'GRS']];
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=125)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage();await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());await p.goto(base);
  const proof=await p.evaluate(async trials=>{
   const {auditionPlan}=await import('/src/brass-trajectory-bridge-model.js');
   const {createBrassTrajectoryTransport}=await import('/src/brass-trajectory-bridge-audio.js');
   const F=ms=>4800+48*ms,rate=48000;
   async function render(plan){
    const ac=new OfflineAudioContext(1,F(1870),rate),oscs=[],gains=[];
    const proxy={currentTime:0,state:'running',destination:ac.destination,addEventListener(){},
      createOscillator(){
       const osc=ac.createOscillator(),s={frequency:[]};oscs.push(s);
       for(const m of ['setValueAtTime','exponentialRampToValueAtTime']){
        const f=osc.frequency[m].bind(osc.frequency);
        osc.frequency[m]=(hz,time)=>{
         s.frequency.push([m,hz,Math.round(time*rate)]);return f(hz,time);
        };
       }
       for(const [m,key] of [['start','first'],['stop','last']]){
        const f=osc[m].bind(osc);
        osc[m]=t=>{s[key]=Math.round(t*rate);s.shape=osc.type;return f(t);};
       }
       return osc;
      },
      createGain(){
       const g=ac.createGain(),v=[];gains.push(v);
       for(const m of ['setValueAtTime','exponentialRampToValueAtTime']){
        const f=g.gain[m].bind(g.gain);
        g.gain[m]=(level,t)=>{v.push([m,level,Math.round(t*rate)]);return f(level,t);};
       }
       return g;
      },
    };
    const n=globalThis.AudioContext;globalThis.AudioContext=function(){return proxy;};
    let started;
    try{started=await createBrassTrajectoryTransport().start(plan);}
    finally{globalThis.AudioContext=n;}
    if(!started)throw Error('Production bridge transport rejected '+plan.card);
    const native=await ac.startRendering(),x=new Float32Array(native.length);native.copyFromChannel(x,0);
    return{x,oscs,gains,rate:native.sampleRate};
   }
   function hz(x,t){
    const crossing=[];for(let n=F(t-12)+1;n<F(t+12);n++){
     if(x[n-1]<0&&x[n]>=0)crossing.push(n-1-x[n-1]/(x[n]-x[n-1]));
    }
    const frequencies=crossing.slice(1).map((v,i)=>rate/(v-crossing[i])).sort((a,b)=>a-b);
    if(frequencies.length<4)throw Error('Too few complete positive crossings at '+t);
    return frequencies[Math.floor(frequencies.length/2)];
   }
   function rms(x,s,e){
    let sum=0;for(let i=F(s);i<F(e);i++)sum+=x[i]*x[i];
    return Math.sqrt(sum/(F(e)-F(s)));
   }
   const captures=[];
   for(const [id,order,roles] of trials){
    const by={};
    for(const [i,card] of ['A','B','C'].entries())by[roles[i]]=await render(auditionPlan(id,order,card));
    const item={id,order,roles};
    for(const [role,v] of Object.entries(by)){
     const x=v.x,s=by.S.x;
     let beforeDiff=0;
     for(let i=0;i<F(620)-2;i++)beforeDiff=Math.max(beforeDiff,Math.abs(x[i]-s[i]));
     item[role]={rate:v.rate,oscs:v.oscs,gains:v.gains.slice(1),beforeDiff,
      frequencies:[710,800,890,1200].map(t=>hz(x,t)),
      levels:[[430,580],[760,900],[1100,1450]].map(([a,b])=>rms(x,a,b)/rms(s,a,b)),
      seam:[[971,979],[981,989]].map(([a,b])=>rms(x,a,b)/rms(s,1100,1450)),
      silence:[rms(x,0,195),rms(x,1553,1840)]};
    }
    captures.push(item);
   }
   return captures;
  },trials);
  const F=ms=>4800+48*ms,set=(t,f)=>['setValueAtTime',f,F(t)],exp=(t,f)=>['exponentialRampToValueAtTime',f,F(t)];
  const s=(start,end,pitch)=>({frequency:pitch,first:F(start),shape:'triangle',last:F(end)});
  for(const item of proof){
   const [f0,f1]=item.id==='guide'?[300,450]:[450,300];
   a.deepEqual(item.G.oscs,[s(200,1550,[set(200,f0),set(620,f0),exp(980,f1),set(1550,f1)])]);
   a.deepEqual(item.S.oscs,[s(200,1550,[set(200,f0),set(980,f1),set(1550,f1)])]);
   a.deepEqual(item.R.oscs,[s(200,980,[set(200,f0),set(980,f0)]),s(980,1550,[set(980,f1),set(1550,f1)])]);
   for(const role of ['G','S','R']){
    const v=item[role];
    a.equal(v.rate,48000);a.deepEqual(v.silence,[0,0]);a.ok(v.beforeDiff<2**-21);
    a.ok(v.levels.every(r=>Math.abs(r-1)<.055),JSON.stringify(v));
    a.ok(v.seam.every(r=>role==='R'?r<.15:r>.72),JSON.stringify(v));
    for(const [i,t] of [710,800,890].entries()){
     const want=role==='G'?f0*(f1/f0)**((t-620)/360):f0;
     a.ok(Math.abs(v.frequencies[i]-want)<(role==='G'?6:1.3),JSON.stringify(v));
    }
    if(role==='G')for(let i=0;i<2;i++)a.ok(Math.sign(v.frequencies[i+1]-v.frequencies[i])===Math.sign(f1-f0));
    a.ok(Math.abs(v.frequencies[3]-f1)<1.3);
    const centres=role==='R'?[[200,980],[980,1550]]:[[200,1550]];
    for(const [i,[u,w]] of centres.entries()){
     const c=v.gains[i];a.deepEqual(c.map(x=>x[2]),[F(u),F(u+18),F(w-35),F(w)]);
     a.equal(c[1][1],.135);a.equal(c[2][1],.135);
    }
   }
  }
  console.log(JSON.stringify({engine,version:b.version(),scope:'neutral oscillator, not recorded brass',proof,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
