'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||45001);
const base='http://127.0.0.1:'+port,start=100,frames=164160,chunk=8192;
const cases=['gA','gB','gC','gD','tA','tB','tC','tD'];
const frame=ms=>Math.round((start+ms)*48);
function rms(b,s,e){
 let energy=0;for(let i=frame(s);i<frame(e);i++){const n=b.readFloatLE(i*4);energy+=n*n;}
 return Math.sqrt(energy/(frame(e)-frame(s)));
}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage(), buffers=new Map(),sizes=new Map();
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.goto(base+'/portable-save.html');
  await p.exposeBinding('copyEnsembleTake',({page,frame:caller},key,at,b64)=>{
   a.ok(page===p&&caller===p.mainFrame()&&cases.includes(key));a.equal(at,sizes.get(key)||0);
   a.ok(at>=0&&at<frames&&at%chunk===0);
   const n=Math.min(chunk,frames-at),b=Buffer.from(b64,'base64');a.equal(b.length,4*n);
   for(let i=0;i<n;i++)a.ok(Number.isFinite(b.readFloatLE(i*4)));
   if(!buffers.has(key))buffers.set(key,Buffer.alloc(frames*4));
   b.copy(buffers.get(key),at*4);sizes.set(key,at+n);
  });
  const witnessed=await p.evaluate(async({start,frames,chunk})=>{
   const {createTrial,emptyDraft,update,auditionPlan}=await import('/src/rehearsal-rubric-model.js');
   const {renderRehearsalRubric}=await import('/src/rehearsal-rubric-audio.js');
   const Native=window.OfflineAudioContext||window.webkitOfflineAudioContext;
   if(!Native)throw Error('No original offline audio engine');
   const out={};
   for(const [short,id,seam,relation,from,to] of [['g','guide',2,'attack',4,6],['t','transfer',3,'carry',5,7]]){
    const trial=createTrial(id,0);let d=emptyDraft(trial);
    for(const i of [{type:'seam',tick:seam,relation},{type:'rest',atTick:from,endTick:to},{type:'lock'}])d=update(trial,d,i);
    for(const take of ['A','B','C','D']){
     const key=short+take,s=auditionPlan(trial,d,take),ledger=[],ctx=new Native(1,frames,48000),ms=t=>Math.round(t*48000);
     const real={
      get destination(){return ctx.destination;},
      createGain:()=>ctx.createGain(),
      createOscillator(){
       const n=ctx.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n),
        freq=n.frequency.setValueAtTime.bind(n.frequency),row={on:[],off:[],scheduled:[]};
       n.frequency.setValueAtTime=(hz,t)=>{const r=freq(hz,t);row.scheduled.push([hz,ms(t)]);return r;};
       ledger.push(row);n.start=t=>{start(t);row.on.push(ms(t));row.wave=n.type;};
       n.stop=t=>{stop(t);row.off.push(ms(t));};return n;
      },
     };
     renderRehearsalRubric(real,s,start/1000);
     const pcm=await ctx.startRendering();
     if(pcm.length!==frames||pcm.sampleRate!==48000||pcm.numberOfChannels!==1)throw Error('Bad actual PCM');
     for(let i=0;i<frames;i+=chunk){
      const f=new Float32Array(Math.min(chunk,frames-i));f.fill(NaN);pcm.copyFromChannel(f,0,i);
      const bytes=new Uint8Array(f.buffer);let enc='';
      for(let k=0;k<bytes.length;k+=4096)enc+=String.fromCharCode(...bytes.subarray(k,k+4096));
      await window.copyEnsembleTake(key,i,btoa(enc));
     }
     out[key]={observed:s.observed,ledger};
    }
   }
   return out;
  },{start,frames,chunk});
  const g=[1500,1750,55],t=[1890,2160,62];
  const expected={
   gA:[[0,500,60],[500,1000,60],g],gB:[[0,1000,60],g],gC:[[0,250,60],[500,1250,60],g],gD:[[0,500,60],[500,1000,60]],
   tA:[[540,1620,55],t],tB:[t],tC:[[270,1350,55],t],tD:[[270,810,55],[810,1350,55],t],
  };
  for(const key of cases){
   a.equal(sizes.get(key),frames);
   const signed=expected[key],log=witnessed[key].ledger;
   a.equal(log.length,signed.length);
   for(const [i,[s,z,m]] of signed.entries()){
    a.deepEqual(log[i].on,[frame(s)]);a.deepEqual(log[i].off,[frame(z)]);
    a.deepEqual(log[i].scheduled,[[440*2**((m-69)/12),frame(s)]]);
    a.equal(log[i].wave,s===(key[0]==='g'?1500:1890)?'sine':'triangle');
   }
  }
  a.deepEqual(witnessed.gD.observed,{atTick:0,endTick:4});
  a.deepEqual(witnessed.tB.observed,{atTick:5,endTick:12});
  const read=k=>buffers.get(k);
  function magnitude(b,s,e,hz){
   let r=0,j=0;
   for(let at=frame(s);at<frame(e);at++){
    const v=b.readFloatLE(at*4),theta=at*2*Math.PI*hz/48000;
    r+=v*Math.cos(theta);j+=v*Math.sin(theta);
   }
   return r*r+j*j;
  }
  for(const [key,from,to,midi] of [['gA',70,430,60],['gD',520,920,60],['tC',330,670,55],['tB',1930,2110,62]]){
   const b=read(key), hz=440*2**((midi-69)/12);
   a.ok(magnitude(b,from,to,hz)>20*magnitude(b,from,to,440),key+' real PCM frequency');
  }

  for(const [spill,quiet,from,to] of [['gC','gA',1080,1200],['tA','tC',1400,1550]]){
   a.ok(rms(read(spill),from,to)>.03);a.equal(rms(read(quiet),from,to),0);
  }
  a.equal(rms(read('gD'),1080,1200),0); // physically absent material, not positive observed rest
  a.equal(rms(read('tB'),1400,1550),0); // covered and quiet in this separate case
  for(const [carry,restart,left,right] of [['gB','gA',[493,499],[501,506]],['tC','tD',[803,809],[811,816]]]){
   const [l,r]=[left,right].map(w=>rms(read(carry),...w));a.ok(l>.04&&r>.04);
   a.ok(rms(read(restart),...left)<.35*l);a.ok(rms(read(restart),...right)<.65*r);
  }
  console.log(JSON.stringify({engine,native48000:true,cases:8,actualTiesAndRest:true,missingDistinctFromSilence:true,declaredCoverage:[witnessed.gD.observed,witnessed.tB.observed],human:false}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
