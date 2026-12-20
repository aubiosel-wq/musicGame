'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49238),base='http://127.0.0.1:'+port;
const signed={
 guide:{opening:'straight',target:'cup',cue:'desk-b',freq:349.22823143300194,old:[220,1100],entry:[2640,3300],
  desks:[['desk-a',1980],['desk-b',2420]],good:[[5,7],[6,8],[7,9]],justEntry:[8,10],late:[8,11]},
 transfer:{opening:'cup',target:'straight',cue:'desk-a',freq:391.99543598174927,old:[540,1080],entry:[2970,3780],
  desks:[['desk-a',2430],['desk-b',2700]],good:[[4,5],[5,6],[4,6]],justEntry:[7,8],late:[7,9]},
};
const table={open:[.5,.25,.125,.125],straight:[1.2,1,.6,.4],cup:[.3,.2,.1,.1]};
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});let b;
 try{
  for(let j=0;;j++){if((await fetch(base).catch(()=>null))?.ok)break;if(j>=125)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage();await p.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());await p.goto(base);
  const values=await p.evaluate(async signed=>{
   const {auditionPlan,emptyDraft,update,grade}=await import('/src/trumpet-mute-prep-model.js');
   const {renderTrumpetMutePrep}=await import('/src/trumpet-mute-prep-audio.js');
   const rate=48000,F=ms=>Math.round(4800+48*ms);
   function craft(id,z,times,mute=z.target,cue=z.cue){
    let d=emptyDraft(id);
    for(const [type,value] of [['mute',mute],['removeTick',times[0]],['insertTick',times[1]],['cue',cue]])
     d=update(id,d,{type,value});
    return d;
   }
   async function render(plan){
    const ac=new OfflineAudioContext(2,F(plan.durationMs+100),rate),factory=ac.createOscillator.bind(ac),osc=[],waves=[];
    const wave=ac.createPeriodicWave.bind(ac);
    ac.createPeriodicWave=(real,imag,opts)=>{
     waves.push([Array.from(real),Array.from(imag),opts?.disableNormalization]);return wave(real,imag,opts);
    };
    ac.createOscillator=()=>{
     const native=factory(),item={};osc.push(item);
     const f=native.frequency.setValueAtTime.bind(native.frequency),start=native.start.bind(native),stop=native.stop.bind(native);
     native.frequency.setValueAtTime=(hz,t)=>{item.hz=hz;item.frequencyAt=Math.round(t*rate);return f(hz,t);};
     native.start=t=>{item.first=Math.round(t*rate);item.wave=native.type;return start(t);};
     native.stop=t=>{item.last=Math.round(t*rate);return stop(t);};return native;
    };
    renderTrumpetMutePrep(ac,plan,.100);
    const result=await ac.startRendering(),xs=[new Float32Array(result.length),new Float32Array(result.length)];
    xs.forEach((x,i)=>result.copyFromChannel(x,i));
    return {xs,osc,waves,rate:result.sampleRate};
   }
   function rms(x,s,e){
    let z=0;for(let i=F(s);i<F(e);i++)z+=x[i]*x[i];return Math.sqrt(z/(F(e)-F(s)));
   }
   function harmonic(x,f,at){
    const start=F(at+100),end=F(at+220),q=[];
    for(let h=1;h<=5;h++){
     let c=0,s=0,weight=0;
     for(let j=start;j<end;j++){
      const w=.5-.5*Math.cos(2*Math.PI*(j-start)/(end-start-1)),phase=2*Math.PI*f*h*(j-start)/rate;
      c+=w*x[j]*Math.cos(phase);s-=w*x[j]*Math.sin(phase);weight+=w;
     }
     q.push([Math.hypot(c,s)*2/weight,Math.atan2(s,c)]);
    }
    return{ratio:q.slice(1).map(v=>v[0]/q[0][0]),
      phaseSign:q.slice(1).map((v,i)=>Math.cos(v[1]-(i+2)*q[0][1]-(i+1)*Math.PI/2)),
      fundamental:q[0][0],rms:rms(x,at+100,at+220)};
   }
   function residual(x,y,s=0,e=Infinity){
    let max=0;for(let ch=0;ch<2;ch++)for(let i=s;i<Math.min(x.xs[ch].length,e);i++)
     max=Math.max(max,Math.abs(x.xs[ch][i]-y.xs[ch][i]));
    return max;
   }
   const data={};
   for(const [id,z] of Object.entries(signed)){
    const legal=z.good.map(v=>craft(id,z,v)), d=legal[0];
    const lateSame=craft(id,z,z.justEntry),lateWrong=craft(id,z,z.late);
    const wrong=craft(id,z,z.good[0],z.opening);
    const wrongCue=craft(id,z,z.good[0],z.target,z.cue==='desk-a'?'desk-b':'desk-a');
    const mix=await render(auditionPlan(id,d,'mix'));
    const variants=[];
    for(const dd of [...legal.slice(1),lateSame,lateWrong,wrong,wrongCue])variants.push(await render(auditionPlan(id,dd,'mix')));
    const solos=[];
    for(const dd of [d,lateSame,lateWrong,wrong])solos.push(await render(auditionPlan(id,dd,'trumpet')));
    const band=await render(auditionPlan(id,d,'ensemble'));
    const samples={};
    for(const mode of ['open','straight','cup','quiet-open']){
     const plan=auditionPlan(id,d,'sample-'+mode),x=await render(plan),e=plan.events[0];
     samples[mode]=harmonic(x.xs[0],e.hz,e.atMs);
    }
    const rows=[...legal,lateSame,lateWrong,wrong,wrongCue];
    const grades=rows.map(x=>{
     const g=grade(id,x);
     return [g.passed,g.readyByCue,g.cue,g.atEntry,g.identity,g.actualMute];
    });
    data[id]={rate:mix.rate,grades,clocks:solos.map(x=>x.osc),
     waves:solos.map(x=>x.waves),samples,
     audio:solos.map(x=>({old:harmonic(x.xs[0],z.freq,z.old[0]),entry:harmonic(x.xs[0],z.freq,z.entry[0])})),
     mixResidual:variants.map(x=>residual(mix,x)),leftRight:z.desks.map(([,s])=>[rms(band.xs[0],s+18,s+70),rms(band.xs[1],s+18,s+70)]),
     cueSchedule:band.osc,gap:solos.map(x=>rms(x.xs[0],z.old[1]+2,z.entry[0]-2))};
   }
   return data;
  },signed);
  const F=ms=>Math.round(4800+48*ms);
  function shaped(aud,name){
   a.ok(aud.fundamental>.018&&aud.rms>.02,JSON.stringify(aud));
   for(const [i,x] of table[name].entries())a.ok(Math.abs(aud.ratio[i]-x)<.02,JSON.stringify(aud));
   for(const [i,x] of aud.phaseSign.entries()){
    const negative=name==='straight'&&i===2||name==='cup'&&i===3;
    a.ok(negative?x<-.93:x>.93,JSON.stringify(aud));
   }
  }
  for(const [id,z] of Object.entries(signed)){
   const got=values[id];
   a.equal(got.rate,48000);
   for(const [i,v] of got.grades.entries()){
    if(i<3)a.deepEqual(v,[true,true,true,true,true,z.target]);
    else if(i===3)a.deepEqual(v,[false,false,true,true,true,z.target]);
    else if(i===4)a.deepEqual(v,[false,false,true,false,true,'open']);
    else if(i===5){a.equal(v[0],false);a.equal(v[4],false);a.equal(v[5],z.opening);}
    else if(i===6)a.deepEqual(v,[false,true,false,true,true,z.target]);
   }
   a.ok(got.mixResidual.slice(0,3).every(v=>v<2**-20),JSON.stringify(got.mixResidual));
   a.ok(got.mixResidual[3]>.02&&got.mixResidual[4]>.02);
   a.ok(got.mixResidual[5]<2**-20);
   a.deepEqual(got.gap,[0,0,0,0]);
   for(const [i,set] of got.clocks.entries()){
    a.equal(set.length,2);
    for(const [n,time] of [z.old,z.entry].entries()){
     a.deepEqual([set[n].first,set[n].last,set[n].frequencyAt,set[n].wave],[F(time[0]),F(time[1]),F(time[0]),'custom']);
     a.ok(Math.abs(set[n].hz-z.freq)<1e-7);
    }
    shaped(got.audio[i].old,z.opening);
    shaped(got.audio[i].entry,i<2?z.target:i===2?'open':z.opening);
    a.ok(got.waves[i].every(([real,imag,normalization])=>normalization&&real.every(x=>x===0)&&imag.length===6));
   }
   for(const [i,[desk,t]] of z.desks.entries()){
    a.deepEqual([got.cueSchedule[i].first,got.cueSchedule[i].last],[F(t),F(t+100)]);
    const [left,right]=got.leftRight[i];
    a.ok(desk==='desk-a'?left>right*1.6:right>left*1.6,JSON.stringify(got.leftRight));
   }
   for(const name of ['open','straight','cup','quiet-open'])shaped(got.samples[name],name==='quiet-open'?'open':name);
   a.ok(Math.abs(got.samples['quiet-open'].rms/got.samples.open.rms-.5)<.015);
  }
  console.log(JSON.stringify({engine,version:b.version(),originalTimedPart:true,frequencyStayed:true,relativeHarmonicColor:true,
   samePcmReadinessProof:true,stereoSoftwareCue:true,samples:values,realInstrument:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
