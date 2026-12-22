'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44990),origin='http://127.0.0.1:'+port;
const frames=151200,chunk=8192,anchorMs=100;
const first=ms=>Math.round(48*(anchorMs+ms));
const layouts={guide:{order:0,head:[[0,3,6,9],[0,2,4,6,8,10]],solo:[350,445],gap:[475,495]},
  transfer:{order:1,head:[[0,2,4,6,8,10],[0,3,6,9]],solo:[100,200],gap:[225,245]}};
function energy(buffer,lo=0,hi=3000){
 let total=0;for(let i=first(lo);i<first(hi);i++){const v=buffer.readFloatLE(i*4);total+=v*v;}return total;
}
const rms=(b,lo,hi)=>Math.sqrt(energy(b,lo,hi)/(first(hi)-first(lo)));
function residual(a,b,lo,hi){let max=0;for(let i=first(lo);i<first(hi);i++)max=Math.max(max,Math.abs(a.readFloatLE(i*4)-b.readFloatLE(i*4)));return max;}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});const p=await browser.newPage();
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await p.goto(origin+'/portable-save.html');
  const expected=new Set(Object.keys(layouts).flatMap(id=>['a','b'].flatMap(take=>['mix','lower'].flatMap(k=>[false,true].map(witness=>id+':'+take+':'+k+(witness?':end':''))))));
  const raw=new Map(),sizes=new Map();
  await p.exposeBinding('copyTideContrast',({page,frame},key,ch,offset,data)=>{
   a.ok(page===p&&frame===p.mainFrame()&&expected.has(key)&&[0,1].includes(ch));
   const id=key+'#'+ch,before=sizes.get(id)??0;
   a.ok(Number.isInteger(offset)&&offset===before&&offset<frames&&offset%chunk===0);
   const n=Math.min(chunk,frames-offset),b=Buffer.from(data,'base64');
   a.equal(b.length,n*4);a.equal(data.length,Math.ceil(n*4/3)*4);
   for(let i=0;i<n;i++)a.ok(Number.isFinite(b.readFloatLE(i*4)));
   if(!raw.has(id))raw.set(id,Buffer.alloc(frames*4));
   b.copy(raw.get(id),offset*4);sizes.set(id,offset+n);
  });
  const reports=await p.evaluate(async({frames,chunk,orders})=>{
   const m=await import('/src/compound-tide-metric-contrast-model.js');
   const {createTideMetricContrastTransport}=await import('/src/compound-tide-metric-contrast-audio.js');
   const Native=window.OfflineAudioContext??window.webkitOfflineAudioContext;if(!Native)throw Error('Native offline unavailable');
   async function one(key,plan,witness){
    const c=new Native(2,frames,48000),graph=[];let markers=0;
    class ActualNative {
     get state(){return 'running';}
     get currentTime(){return c.currentTime;}
     get destination(){return c.destination;}
     addEventListener(){}
     get sampleRate(){return c.sampleRate;}
     createGain(){return c.createGain();}
     createBuffer(...args){return c.createBuffer(...args);}
     createBufferSource(){markers++;return c.createBufferSource();}
     createConstantSource(){markers++;return c.createConstantSource();}
     createOscillator(){
      const o=c.createOscillator(),begin=o.start.bind(o),end=o.stop.bind(o),record=[];
      graph.push(record);o.start=t=>{record.push(Math.round(t*48000),o.frequency.value,o.type);return begin(t);};
      o.stop=t=>{record.push(Math.round(t*48000));return end(t);};
      return o;
     }
    }
    const t=createTideMetricContrastTransport({audio:()=>ActualNative}),h=await t.start(plan,()=>true,witness?()=>{}:undefined);
    if(!h)throw Error('Rejected actual audition plan');
    const b=await c.startRendering();
    if(b.length!==frames||b.sampleRate!==48000||b.numberOfChannels!==2)throw Error('Unsupported native buffer');
    for(const ch of [0,1])for(let start=0;start<frames;start+=chunk){
     const samples=new Float32Array(Math.min(chunk,frames-start));samples.fill(NaN);
     b.copyFromChannel(samples,ch,start);const bytes=new Uint8Array(samples.buffer);let encoded='';
     for(let i=0;i<bytes.length;i+=4096)encoded+=String.fromCharCode(...bytes.subarray(i,i+4096));
     await window.copyTideContrast(key,ch,start,btoa(encoded));
    }
    return {graph,count:h.eventsScheduled,markers};
   }
   const out={};for(const [id,order] of Object.entries(orders)){
    const trial=m.createTrial(id,order);
    for(const take of ['a','b'])for(const scope of ['mix','lower']){
     const key=id+':'+take+':'+scope,plan=m.auditionPlan(trial,{take,scope});
     for(const witness of [false,true]){
      const tag=key+(witness?':end':'');out[tag]=await one(tag,plan,witness);
     }
    }
   }
   return out;
  },{frames,chunk,orders:{guide:0,transfer:1}});
  a.deepEqual(new Set(Object.keys(reports)),expected);
  for(const key of expected)for(const i of [0,1])a.equal(sizes.get(key+'#'+i),frames);
  let exactMarkerSamples=0,differentZeroSignSamples=0;
  for(const key of expected)if(!key.endsWith(':end')){
   const plain=reports[key],marked=reports[key+':end'];
   a.equal(plain.markers,0);a.equal(marked.markers,1);
   a.deepEqual(marked.graph,plain.graph);a.equal(marked.count,plain.count);
   for(const channel of [0,1]){
    const original=raw.get(key+'#'+channel),withMarker=raw.get(key+':end#'+channel);
    for(let i=0;i<frames;i++){
     const x=original.readUInt32LE(i*4),y=withMarker.readUInt32LE(i*4);
     if(x===y)continue;
     // A silent sum can turn IEEE-754 -0 into +0 on WPE. Require identical
     // bits for every nonzero sample; zero sign is not an amplitude change.
     if((x&0x7fffffff)!==0||(y&0x7fffffff)!==0)
      a.fail('natural end marker changed nonzero PCM: '+key+'#'+channel+' @'+i);
     differentZeroSignSamples++;
    }
    exactMarkerSamples+=frames;
   }
  }
  const proofs=[];
  for(const [id,rule] of Object.entries(layouts)){
   const lower=t=>reports[id+':'+t+':lower'],mix=t=>reports[id+':'+t+':mix'];
   for(const take of ['a','b']){
    a.equal(lower(take).count,12);a.equal(mix(take).count,20);
    a.deepEqual(lower(take).graph,Array.from({length:12},(_,i)=>[4800+12000*i,180,'sine',9120+12000*i]));
   }
   a.deepEqual(mix('a').graph.filter(v=>v[1]!==180),mix('b').graph.filter(v=>v[1]!==180));
   for(const channel of [0,1]){
    const get=(t,k)=>raw.get(id+':'+t+':'+k+'#'+channel);
    const L=get('a','lower'),R=get('b','lower'),A=get('a','mix'),B=get('b','mix');
    let phase=[];
    for(const tick of Array.from({length:12},(_,i)=>i)){
     const t=tick*250,al=rms(L,t+20,t+60),bl=rms(R,t+20,t+60);
     a.ok(al>.017&&bl>.017);
     const gain=i=>rule.head[i].includes(tick)?.15:rule.head[i].length===4?Math.sqrt(.0075):.05;
     const ratio=al/bl,target=gain(0)/gain(1);
     a.ok(Math.abs(ratio-target)<.003,JSON.stringify({id,channel,tick,ratio,target}));
     a.equal(energy(L,t+95,t+240),0);a.equal(energy(R,t+95,t+240),0);
     phase.push(ratio);
    }
    const eA=energy(L),eB=energy(R);a.ok(Math.abs(eA/eB-1)<.000002);
    a.ok(rms(A,...rule.solo)>.01&&rms(B,...rule.solo)>.01);
    a.ok(residual(A,B,...rule.solo)<=2**-22);
    a.equal(energy(A,...rule.gap),0);a.equal(energy(B,...rule.gap),0);
    a.equal(energy(A,2975,2995),0);a.equal(energy(B,2975,2995),0);
    proofs.push({id,channel,eA,eB,phase,unchangedUpperResidual:residual(A,B,...rule.solo)});
   }
  }
  console.log(JSON.stringify({engine,version:browser.version(),nativeOffline48k:true,rolesShareClock:true,equalLowDigitalEnergy:true,exactMarkerSamples,differentZeroSignSamples,allNonzeroSamplesBitIdentical:true,proofs,physical:false}));
 }finally{await browser?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
