'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44998);
const base='http://127.0.0.1:'+port,frames=296640,size=8192,originMs=100;
const cases=['guide-good','guide-late-cue','guide-block','transfer-good','transfer-early','transfer-copy','transfer-ring','transfer-missed','guide-sources','transfer-sources'];
const frame=ms=>(ms+originMs)*48;
function rms(b,a,z){
 let energy=0;for(let t=frame(a);t<frame(z);t++)energy+=b.readFloatLE(4*t)**2;
 return Math.sqrt(energy/(frame(z)-frame(a)));
}
function diff(a,b,f,t){
 let m=0;for(let i=frame(f);i<frame(t);i++)m=Math.max(m,Math.abs(a.readFloatLE(i*4)-b.readFloatLE(i*4)));
 return m;
}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage(), buffers=new Map(), cursors=new Map();
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.goto(base+'/portable-save.html');
  await p.exposeBinding('copyPercussionPcm',({page,frame:caller},key,offset,enc)=>{
   a.ok(page===p&&caller===p.mainFrame()&&cases.includes(key));a.equal(offset,cursors.get(key)||0);
   a.ok(offset>=0&&offset<frames&&offset%size===0);
   const count=Math.min(size,frames-offset),b=Buffer.from(enc,'base64');a.equal(b.length,count*4);
   for(let i=0;i<count;i++)a.ok(Number.isFinite(b.readFloatLE(i*4)));
   if(!buffers.has(key))buffers.set(key,Buffer.alloc(frames*4));
   b.copy(buffers.get(key),offset*4);cursors.set(key,offset+count);
  });
  const got=await p.evaluate(async({frames,size,originMs})=>{
   const {emptyDraft,update,auditionPlan,grade,walkAt}=await import('/src/percussion-change-walk-model.js');
   const {renderPercussionChangeWalk}=await import('/src/percussion-change-walk-audio.js');
   const Native=window.OfflineAudioContext||window.webkitOfflineAudioContext;
   if(!Native)throw Error('OfflineAudioContext unavailable');
   const out={}, signed=[
    ['guide-good','guide','east',17,'oboe'],
    ['guide-late-cue','guide','east',18,'oboe'],
    ['guide-block','guide','east',15,'oboe'],
    ['transfer-good','transfer','east',9,'flute'],
    ['transfer-early','transfer','east',9,'early'],
    ['transfer-copy','transfer','east',9,'cue-copy'],
    ['transfer-ring','transfer','east',9,'flute'],
    ['transfer-missed','transfer','west',16,'bassoon'],
    ['guide-sources','guide','east',17,'oboe'],
    ['transfer-sources','transfer','east',9,'flute'],
   ];
   const at=t=>Math.round(48000*t);
   for(const [key,id,pad,depart,cue] of signed){
    let d=emptyDraft(id);
    for(const [type,value] of [['pad',pad],['depart',depart],['cue',cue]])d=update(id,d,{type,value});
    let plan=auditionPlan(id,d,'draft');
    if(key==='transfer-ring')plan={...plan,events:plan.events.filter(x=>x.role==='cymbal')};
    if(key.endsWith('-sources'))plan=auditionPlan(id,null,'sources');
    const native=new Native(1,frames,48000),ledger=[];
    const capture=(n,type)=>{
     const start=n.start.bind(n),stop=n.stop.bind(n),record={type,start:[],stop:[]};
     ledger.push(record);
     // A scheduled future AudioParam step need not change its instantaneous value.
     // Capture the actual native scheduling call plus the resulting raw frequencies.
     if(type==='osc'){
      const freq=n.frequency.setValueAtTime.bind(n.frequency);record.commands=[];
      n.frequency.setValueAtTime=(hz,t)=>{const r=freq(hz,t);record.commands.push([hz,at(t)]);return r;};
     }
     n.start=t=>{start(t);record.start.push(at(t));if(type==='buffer')record.frames=n.buffer.length;else record.wave=n.type;};
     n.stop=t=>{stop(t);record.stop.push(at(t));};return n;
    };
    const ctx={sampleRate:native.sampleRate,destination:native.destination,
     createGain:()=>native.createGain(),createBuffer:(...x)=>native.createBuffer(...x),
     createOscillator:()=>capture(native.createOscillator(),'osc'),
     createBufferSource:()=>capture(native.createBufferSource(),'buffer')};
    renderPercussionChangeWalk(ctx,plan,originMs/1000);
    const b=await native.startRendering();
    if(b.length!==frames||b.sampleRate!==48000||b.numberOfChannels!==1)throw Error('Bad native PCM');
    for(let i=0;i<frames;i+=size){
     const f=new Float32Array(Math.min(size,frames-i));f.fill(NaN);b.copyFromChannel(f,0,i);
     const bytes=new Uint8Array(f.buffer);let text='';
     for(let k=0;k<bytes.length;k+=4096)text+=String.fromCharCode(...bytes.subarray(k,k+4096));
     await window.copyPercussionPcm(key,i,btoa(text));
    }
    out[key]={ledger,report:grade(id,d),pose:walkAt(id,d,2500)};
   }
   return out;
  },{frames,size,originMs});
  for(const key of cases)a.equal(cursors.get(key),frames);
  const graph=(key,expect)=>{
   a.ok(got[key].ledger.every(x=>x.start.length===1&&x.stop.length===1));
   a.deepEqual(got[key].ledger.map(x=>[x.type,x.start[0],x.stop[0],x.frames??null]),
     expect.map(([type,s,e])=>[type,frame(s),frame(e),type==='buffer'?(e-s)*48:null]));
  };
  const roll=Array.from({length:16},(_,i)=>['buffer',2000+i*125,i===15?4500:2375+i*125]);
  const guide=[...roll,['osc',3000,3250],['osc',4750,5000],['osc',5000,5250]].sort((a,b)=>a[1]-b[1]||(a[0]==='buffer'?-1:1));
  const trans=[['buffer',2000,4500],['osc',3000,3250],['osc',3750,4000],['osc',4250,4500]];
  graph('guide-good',[...guide,['buffer',5500,5750]]);
  graph('guide-late-cue',[...guide,['buffer',5500,5750]]);
  graph('guide-block',guide);
  graph('transfer-ring',trans.slice(0,1));
  graph('transfer-good',[...trans,['buffer',5000,5250]]);
  graph('transfer-early',[...trans,['buffer',5000,5250]]);
  graph('transfer-copy',[...trans,['buffer',5000,5250]]);
  graph('transfer-missed',trans);
  graph('guide-sources',guide.filter(x=>x[0]==='osc'));
  graph('transfer-sources',trans.filter(x=>x[0]==='osc'));
  for(const key of cases)if(key!=='transfer-ring'){
   const own=got[key].ledger.filter(x=>x.type==='osc');
   const signed=key.startsWith('guide')?[[58,'triangle'],[55,'triangle'],[72,'square']]:[[60,'triangle'],[76,'sine'],[50,'triangle']];
   a.equal(own.length,signed.length);
   for(const [i,[m,wave]] of signed.entries()){
    a.equal(own[i].wave,wave);
    a.deepEqual(own[i].commands,[[440*2**((m-69)/12),own[i].start[0]]]);
   }
  }
  a.equal(got['guide-good'].report.passed,true);a.equal(got['guide-late-cue'].report.missedReason,'late-for-cue');
  a.equal(got['guide-block'].report.missedReason,'hands-occupied');
  a.equal(got['transfer-good'].report.passed,true);a.equal(got['transfer-early'].report.missedReason,'cue-not-live-in-window');
  a.deepEqual([got['transfer-ring'].pose.x,got['transfer-ring'].pose.z,got['transfer-ring'].pose.phase],[1,0,'walking']);
  const isolated=[['guide-sources',[[3000,58],[4750,55],[5000,72]]],['transfer-sources',[[3000,60],[3750,76],[4250,50]]]];
  function tonePower(b,s,e,hz){
   let r=0,j=0;
   for(let i=frame(s);i<frame(e);i++){
    const d=b.readFloatLE(i*4), x=i*2*Math.PI*hz/48000;
    r+=d*Math.cos(x);j+=d*Math.sin(x);
   }
   return r*r+j*j;
  }
  for(const [key,tones] of isolated){
   const b=buffers.get(key);
   for(const [s,m] of tones){
    const hz=440*2**((m-69)/12);
    a.ok(tonePower(b,s+40,s+220,hz)>20*tonePower(b,s+40,s+220,440),key+' wrong audible pitch at '+s);
   }
  }
  const ring=buffers.get('transfer-ring'),value=rms(ring,2525,2575);
  a.ok(value>.006);a.ok(rms(ring,4350,4400)>1e-5);a.equal(rms(ring,4500,4550),0);
  for(const [good,foil,start,stop] of [['guide-good','guide-block',5525,5625],['transfer-good','transfer-missed',5025,5125]]){
   a.ok(rms(buffers.get(good),start,stop)>.01);a.equal(rms(buffers.get(foil),start,stop),0);
  }
  const gd=diff(buffers.get('guide-good'),buffers.get('guide-late-cue'),0,6000);
  const td=diff(buffers.get('transfer-good'),buffers.get('transfer-early'),0,6000);
  const cd=diff(buffers.get('transfer-good'),buffers.get('transfer-copy'),0,6000);
  a.equal(got['transfer-copy'].report.missedReason,'cue-not-live-in-window');
  a.ok([gd,td,cd].every(x=>x<=2**-22),'qualifier changes must not move real audio');
  console.log(JSON.stringify({engine,rawFrames:frames,rate:48000,cases:cases.length,confirmedCueFoilResidual:[gd,td,cd],ringRmsWhileWalking:value,neverMoveSnare:true,softwareOnly:true}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
