'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49284),base='http://127.0.0.1:'+port;
const cases={
 guide:{h:[240,2400],clear:'a',wall:'b',edge:'c',loss:[.75,.25]},
 transfer:{h:[300,3000],clear:'b',wall:'a',edge:'c',loss:[.50,.25]},
};
const origin=.100,db=(amp)=>amp===0?null:20*Math.log10(amp);
const about=(got,want,eps,note)=>a.ok(Math.abs(got-want)<=eps,JSON.stringify({note,got,want,eps}));
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=145)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  const p=await b.newPage();
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  a.equal((await p.goto(base+'/occlusion-routing-corridor.html')).status(),200);

  const data=await p.evaluate(async ({cases,origin})=>{
   const {emptyDraft,update,auditionPlan}=await import('/src/occlusion-routing-model.js');
   const {scheduleOcclusion}=await import('/src/occlusion-routing-corridor-audio.js');
   const Native=window.OfflineAudioContext||window.webkitOfflineAudioContext;
   const rate=48000,F=time=>Math.round(time*rate),length=F(1.0),cutAt=.416;
   const span=[F(origin+.220),F(origin+.520)];
   const expect=(v,label)=>{if(!v)throw new Error(label);return v;};
   function draft(id,station,low,high){
    // Leave classification empty on purpose: band audition never decides geometry.
    const d=update(id,emptyDraft(id),{type:'low',station,value:low});
    return expect(update(id,d,{type:'high',station,value:high}),'unavailable written bands');
   }
   function metrics(x,frequencies,other,cut){
    let power=0,residual2=0,peak=0,outside=0,beforeCut=0,afterCut=0,last=-1;
    const [left,right]=span;
    function coefficients(hz){
     let i=0,q=0;
     for(let k=left;k<right;k++){
      const phase=2*Math.PI*(k-left)*hz/rate;
      i+=x[k]*Math.cos(phase);q+=x[k]*Math.sin(phase);
     }
     const m=2/(right-left);
     return [i*m,q*m];
    }
    const coeff=frequencies.map(coefficients);
    for(let k=left;k<right;k++){
     const sample=x[k];let fit=0;
     for(let j=0;j<frequencies.length;j++){
      const phase=2*Math.PI*(k-left)*frequencies[j]/rate;
      fit+=coeff[j][0]*Math.cos(phase)+coeff[j][1]*Math.sin(phase);
     }
     power+=sample*sample;residual2+=(sample-fit)**2;
    }
    for(let k=0;k<x.length;k++){
     const v=Math.abs(x[k]);peak=Math.max(peak,v);if(v>1e-6)last=k;
     if(k<F(origin+.060)-2||k>=F(origin+.660)+2)outside=Math.max(v,outside);
     if(cut&&k>=F(.330)&&k<F(.400))beforeCut=Math.max(v,beforeCut);
     if(cut&&k>=F(cutAt)+256)afterCut=Math.max(v,afterCut);
    }
    return {amp:coeff.map(x=>Math.hypot(...x)),unwanted:other.map(f=>Math.hypot(...coefficients(f))),
     rms:Math.sqrt(power/(right-left)),residual:Math.sqrt(residual2/(right-left)),peak,outside,last,beforeCut,afterCut};
   }
   async function render(plan,h,other,{cut=false}={}){
    const c=new Native(1,length,rate),original=c.createOscillator.bind(c),oscillators=[];
    const ends=[],clocks=[];
    const makeConstant=c.createConstantSource.bind(c);
    c.createConstantSource=()=>{
     const n=makeConstant(),on=n.start.bind(n),off=n.stop.bind(n),x={stops:[]};clocks.push(x);
     n.start=t=>{x.start=F(t);x.offset=n.offset.value;return on(t);};
     n.stop=t=>{x.stops.push(F(t??c.currentTime));return off(t);};return n;
    };
    c.createOscillator=()=>{
     const o=original(),rootStart=o.start.bind(o),rootStop=o.stop.bind(o),set=o.frequency.setValueAtTime.bind(o.frequency);
     const obs={stops:[],freq:[]};oscillators.push(obs);
     o.frequency.setValueAtTime=(v,t)=>{obs.freq.push([v,F(t)]);return set(v,t);};
     o.start=t=>{obs.start=F(t);obs.hz=o.frequency.value;obs.wave=o.type;return rootStart(t);};
     o.stop=t=>{obs.stops.push(F(t??c.currentTime));return rootStop(t);};
     return o;
    };
    const handle=scheduleOcclusion(c,expect(plan,'no real plan'),{start:origin,onEnd:reason=>{ends.push(reason);}});
    expect(handle&&typeof handle.stop==='function','missing audio handle');
    let actualCut=null;
    if(cut){
     expect(typeof c.suspend==='function','native OfflineAudioContext.suspend missing');
     const suspended=c.suspend(cutAt),done=c.startRendering();
     await suspended;actualCut=F(c.currentTime);handle.stop();await c.resume();
     var buffer=await done;
    }else var buffer=await c.startRendering();
    const samples=buffer.getChannelData(0);
    return {rate:buffer.sampleRate,origin:handle.start,end:handle.end,ends,markers:clocks,clock:oscillators,nativeCut:actualCut,
     ...metrics(samples,h,other,cut)};
   }
   const out={};
   for(const [id,k] of Object.entries(cases)){
    const other=Object.values(cases).find(x=>x!==k).h;
    const d=emptyDraft(id), per={};
    for(const [label,station,mode,edits] of [
     ['dry',k.wall,'dry'],['clear',k.clear,'scene'],['wall',k.wall,'scene'],['edge',k.edge,'scene'],
     ['uniform',k.wall,'uniform'],['uniformClear',k.clear,'uniform'],
     ['draftRight',k.wall,'draft',k.loss.map(x=>100*x)],
     ['noExtraLoss',k.wall,'draft',[k.loss[0]*100,100]],
     ['overkill',k.wall,'draft',[k.loss[0]*100,0]],
     ['zero',k.wall,'draft',[0,0]],['wallRegardlessDraft',k.wall,'scene',[0,0]],
    ]){
     const draftNow=edits?draft(id,station,...edits):d;
     per[label]=await render(auditionPlan(id,draftNow,station,mode),k.h,other);
    }
    per.cut=await render(auditionPlan(id,d,k.wall,'scene'),k.h,other,{cut:true});
    out[id]=per;
   }
   return out;
  },{cases,origin});

  for(const [id,k] of Object.entries(cases)){
   const fixed=Math.sqrt(k.loss.reduce((n,v)=>n+v*v,0)/2),r=data[id];
   const expected={dry:[1,1],clear:[1,1],wall:k.loss,edge:[1,1],uniform:[fixed,fixed],uniformClear:[fixed,fixed],
    draftRight:k.loss,noExtraLoss:[k.loss[0],1],overkill:[k.loss[0],0],zero:[0,0],wallRegardlessDraft:k.loss};
   a.equal(r.dry.amp.length,2);
   r.dry.amp.forEach((x,i)=>about(x,.12,.0004,id+' dry gain '+i));
   for(const [mode,amps] of Object.entries(expected)){
    const t=r[mode];a.equal(t.rate,48000);
    about(t.origin,.10,1e-10,id+' '+mode+' origin');about(t.end,.82,1e-10,id+' '+mode+' end');
    a.deepEqual(t.markers,[{stops:[39360],start:4800,offset:0}]);
    a.ok(t.ends.length<=1&&t.ends.every(v=>v==='ended'),JSON.stringify(t.ends));
    const ordered=t.clock.slice().sort((x,y)=>x.hz-y.hz);
    a.equal(ordered.length,2,JSON.stringify({id,mode,ordered}));
    for(const [i,x] of ordered.entries()){
     about(x.hz,k.h[i],.0001,id+' '+mode+' initialized pitch');
     a.deepEqual([x.wave,x.start,x.stops],['sine',7680,[36480]]);
     if(x.freq.length)a.deepEqual(x.freq,[[k.h[i],7680]]);
    }
    for(const [i,x] of t.amp.entries()){
     if(amps[i]===0)a.ok(x<2e-6,JSON.stringify({id,mode,i,amp:x}));
     else about(db(x/r.dry.amp[i]),db(amps[i]),.07,id+' '+mode+' relative band '+i);
    }
    a.ok(t.outside<1e-6&&t.peak<=.241&&t.residual<8e-5&&t.unwanted.every(x=>x<8e-5),
     JSON.stringify({id,mode,t}));
   }
   a.ok(r.wall.amp[0]>r.uniform.amp[0]&&r.wall.amp[1]<r.uniform.amp[1]);
   a.ok(r.zero.peak<1e-8&&r.zero.last===-1,JSON.stringify(r.zero));
   about(r.wall.rms,r.uniform.rms,.00003,'same RMS is not same spectrum');
   const cut=r.cut;
   a.ok(Math.abs(cut.nativeCut-19968)<=128,JSON.stringify(cut));
   a.ok(cut.beforeCut>.04&&cut.afterCut<1e-6&&cut.last<=cut.nativeCut+256&&JSON.stringify(cut.ends)==='["stop"]',JSON.stringify(cut));
  }
  console.log(JSON.stringify({engine,version:b.version(),nativeRate:48000,sourceClockAndPitchesInvariant:true,
   broadbandEqualEnergyNeverEqualSpectrum:true,stationGeometryAndDraftSeparated:true,nativeCutAtFrame19968:true,
   equalDistanceWallVsClear:true,syntheticOnly:true,physical:false,data}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});