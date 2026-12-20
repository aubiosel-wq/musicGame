'use strict';
const a=require('node:assert/strict'), pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44969),origin='http://127.0.0.1:'+port;
function raw(b,frames){
 a.equal(b.length,frames*4);
 const out=new Float32Array(frames);
 for(let i=0;i<frames;i++){const n=b.readFloatLE(4*i);a.ok(Number.isFinite(n));out[i]=n;}
 return out;
}
function rms(m,aMs,bMs,offset=100){
 let sum=0, n=0;
 for(let i=Math.round(48*(offset+aMs));i<Math.round(48*(offset+bMs));i++){
  for(const track of m)sum+=track[i]**2;
  n+=m.length;
 }
 return Math.sqrt(sum/n);
}
(async()=>{
 let browser;const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});const p=await browser.newPage();
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await p.goto(origin+'/portable-save.html');
  // Stream bounded raw Float32 chunks rather than returning the whole audio
  // bank in one evaluate result. Do bounded byte comparisons in Node so a
  // differing sample can never format a multi-megabyte assertion diff.
  const frames=79200, chunk=8192, slots=new Map(), received=new Map();
  const expected=new Set(['goodSelf','gatesSelf','lateSelf','g0','w0','g1','w1','g2','w2','masking','heldF','heldP']);
  await p.exposeBinding('copyCsrPcm',({page,frame},key,channel,offset,encoded)=>{
   a.ok(page===p&&frame===p.mainFrame(),'PCM source is the isolated test page');
   a.ok(expected.has(key)&&[0,1].includes(channel));
   const id=key+':'+channel, before=received.get(id)??0;
   a.ok(Number.isInteger(offset)&&offset===before&&offset%chunk===0&&offset<frames);
   const count=Math.min(chunk,frames-offset);
   a.equal(encoded.length,Math.ceil(count*4/3)*4);
   const part=Buffer.from(encoded,'base64');a.equal(part.length,count*4);
   if(!slots.has(id))slots.set(id,Buffer.alloc(frames*4));
   part.copy(slots.get(id),offset*4);received.set(id,before+count);
  });
  const o=await p.evaluate(async({frames,chunk})=>{
   const m=await import('/src/clarinet-section-articulation-model.js'),audio=await import('/src/clarinet-section-articulation-audio.js');
   const Native=window.OfflineAudioContext??window.webkitOfflineAudioContext;if(!Native)throw Error('Missing actual OfflineAudioContext');
   const row=(anchor,headGate,runGate,shift=0)=>({anchor,headGate,runGate,shift});
   const g=[row('flute',2,3),row('principal',6,2)], held=[row('principal',4,1),row('flute',6,3)];
   const wrongAnchor=[row('principal',2,3),g[1]], wrongGates=[row('flute',6,2),row('principal',2,3)], moved=[row('flute',2,3,1),g[1]];
   async function render(key,id,draft,scope){
    const offline=new Native(2,frames,48000), graph=[];
    class NativeProxy {
     get state(){return 'running';}
     get currentTime(){return offline.currentTime;}
     get destination(){return offline.destination;}
     addEventListener(){}
     createGain(){return offline.createGain();}
     createStereoPanner(){return offline.createStereoPanner();}
     createOscillator(){
      const o=offline.createOscillator(), set=o.start.bind(o),cut=o.stop.bind(o),r=[];
      graph.push(r);o.start=at=>{r.push(Math.round(at*48000));return set(at);};
      o.stop=at=>{r.push(Math.round(at*48000));return cut(at);};
      return o;
     }
    }
    const a=audio.createClarinetSectionTransport({audio:()=>NativeProxy});
    const plan=m.auditionPlan(id,draft,scope);
    const h=await a.start(plan);if(!h)throw Error('No native plan');
    const b=await offline.startRendering();
    if(b.sampleRate!==48000||b.numberOfChannels!==2||b.length!==frames)throw Error('Wrong sample format');
    for(const channel of [0,1]){
     for(let offset=0;offset<frames;offset+=chunk){
      const samples=new Float32Array(Math.min(chunk,frames-offset));samples.fill(NaN);
      b.copyFromChannel(samples,channel,offset);
      const bytes=new Uint8Array(samples.buffer);let str='';
      for(let j=0;j<bytes.length;j+=4096)str+=String.fromCharCode(...bytes.subarray(j,j+4096));
      await window.copyCsrPcm(key,channel,offset,btoa(str));
     }
    }
    return {graph,events:plan.events,nativeCount:h.eventsScheduled};
   }
   const inputs=[
    ['goodSelf','guide',g,'self'],['gatesSelf','guide',wrongGates,'self'],
    ['lateSelf','guide',moved,'self'],
    ...[0,1,2].flatMap(i=>[['g'+i,'guide',g,'all'],['w'+i,'guide',wrongAnchor,'all']]),
    ['masking','guide',wrongGates,'all'],
    ['heldF','transfer',held,'flute'],['heldP','transfer',held,'principal'],
   ];
   const output={};
   for(const [key,...args] of inputs)output[key]=await render(key,...args);
   return output;
  },{frames,chunk});
  a.deepEqual(Object.keys(o).sort(),[...expected].sort());
  for(const k of expected)for(const ch of [0,1])a.equal(received.get(k+':'+ch),frames);
  const take=key=>[0,1].map(ch=>raw(slots.get(key+':'+ch),frames));
  const {goodSelf:good,gatesSelf:gates,lateSelf:late,masking,heldF,heldP}=Object.fromEntries(Object.keys(o).map(k=>[k,take(k)]));
  a.equal(o.goodSelf.nativeCount,10);a.equal(o.g0.nativeCount,30);
  // Separate OfflineAudioContexts can differ by ordinary Float32 mixer
  // round-off. Check three independently repeated matching pairs as a control
  // and phase-interleave the annotation-only variant. This full-scale cap is
  // only for this equivalence check; silence and timing assertions stay exact.
  const cap=2**-22;
  const compare=(leftKey,rightKey,group)=>{
   a.deepEqual(o[leftKey].events,o[rightKey].events);
   a.deepEqual(o[leftKey].graph,o[rightKey].graph);
   let n=0,unequalWords=0,peak=0,squares=0,firstMismatch=null;
   for(const ch of [0,1]){
    const l=slots.get(leftKey+':'+ch),r=slots.get(rightKey+':'+ch);
    for(let start=0;start<l.length;start+=4){
     const difference=Math.abs(l.readFloatLE(start)-r.readFloatLE(start));n++;
     const leftBits=l.readUInt32LE(start),rightBits=r.readUInt32LE(start);
     if(leftBits!==rightBits){unequalWords++;firstMismatch??={channel:ch,frame:start/4,leftBits,rightBits};}
     peak=Math.max(peak,difference);squares+=difference*difference;
    }
   }
   a.equal(n,frames*2);
   const record={group,leftKey,rightKey,n,unequalWords,peak,rms:Math.sqrt(squares/n),firstMismatch};
   a.ok(peak<=cap,JSON.stringify({cap,...record}));
   return record;
  };
  const repeatCalibration=[];
  for(const [i,j] of [[0,1],[0,2],[1,2]]){
   repeatCalibration.push(compare('g'+i,'g'+j,'same-guide'),compare('w'+i,'w'+j,'same-explanation'));
  }
  for(const i of [0,1,2])repeatCalibration.push(compare('g'+i,'w'+i,'annotation-only'));
  a.deepEqual(o.goodSelf.graph.map(([on])=>on-4800),[0,12000,18000,24000,30000,36000,48000,54000,60000,66000]);
  for(let i=1;i<=4;i++){
   a.equal(o.lateSelf.graph[i][0]-o.goodSelf.graph[i][0],1500);
   a.equal(o.lateSelf.graph[i][1]-o.goodSelf.graph[i][1],1500);
  }
  a.equal(rms(good,85,155),0);a.ok(rms(gates,85,155)>.020);
  a.ok(rms(good,320,331)>.020);a.equal(rms(gates,320,331),0);
  a.ok(rms(good,845,900)>.020);a.equal(rms(gates,845,900),0);
  a.ok(rms(masking,845,900)>.020,'fixed ensemble can mask absent second chair');
  a.equal(rms(good,1072,1082),0);a.ok(rms(gates,1072,1082)>.020);
  a.ok(rms(good,258,266)>.020);a.equal(rms(late,258,266),0);
  const loud=rms(heldP,770,794), quiet=rms(heldF,770,794);
  a.ok(quiet>.01&&loud>1.25*quiet,JSON.stringify({quiet,loud}));
  console.log(JSON.stringify({engine,version:browser.version(),nativeOffline48k:true,roleIsolated:true,
   wrongReferenceExactEventsAndSchedule:true,wrongReferencePcmEquivalentWithin:cap,repeatCalibration,sameTotalGateDifferentPCM:true,independentLateTicks:true,maskingPreventedMisread:true,heldWrongReferenceRMS:loud,heldTrueReferenceRMS:quiet,physical:false}));
 }finally{await browser?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
