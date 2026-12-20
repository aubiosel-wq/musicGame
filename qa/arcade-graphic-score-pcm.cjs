'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44985),origin='http://127.0.0.1:'+port;
const sampleRate=48000,frames=120000,chunk=8192,index=t=>Math.round(48*(100+t));
const names=['east','tail','other','west'];
function sampleRange(block,first,last,fn){
 for(let i=index(first);i<index(last);i++)fn(block.readFloatLE(i*4),i);
}
function rms(block,first,last){
 let sum=0;sampleRange(block,first,last,v=>sum+=v*v);return Math.sqrt(sum/(index(last)-index(first)));
}
function component(block,first,last,f){
 const k=2*Math.PI*f/sampleRate, n=index(last)-index(first);let r=0,i=0;
 sampleRange(block,first,last,(v,t)=>{r+=v*Math.cos(t*k);i+=v*Math.sin(t*k);});
 return 2*Math.hypot(r,i)/n;
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});const p=await browser.newPage();
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await p.goto(origin+'/portable-save.html');
  const raw=new Map(),written=new Map();
  await p.exposeBinding('copyGspPcm',({page,frame},key,ch,offset,encoded)=>{
   a.ok(page===p&&frame===p.mainFrame()&&names.includes(key)&&[0,1].includes(ch));
   const id=key+':'+ch,before=written.get(id)??0;
   a.ok(Number.isInteger(offset)&&offset===before&&offset<frames&&offset%chunk===0);
   const n=Math.min(chunk,frames-offset),b=Buffer.from(encoded,'base64');
   a.equal(b.length,n*4);a.equal(encoded.length,Math.ceil(n*4/3)*4);
   for(let i=0;i<n;i++)a.ok(Number.isFinite(b.readFloatLE(i*4)));
   if(!raw.has(id))raw.set(id,Buffer.alloc(frames*4));b.copy(raw.get(id),offset*4);written.set(id,offset+n);
  });
  const receipts=await p.evaluate(async ({frames,chunk})=>{
   const m=await import('/src/arcade-graphic-score-model.js'),{createGraphicScoreTransport}=await import('/src/arcade-graphic-score-audio.js');
   const Native=window.OfflineAudioContext??window.webkitOfflineAudioContext;if(!Native)throw Error('Native offline engine unavailable');
   const make=table=>{
    let s=m.emptyDraft('transfer');s=m.update('transfer',s,{type:'read',version:'a',direction:'east-west'});
    for(const [plate,[startTick,endTick,midi]] of Object.entries(table))s=m.update('transfer',s,{type:'write',version:'a',plate,startTick,endTick,midi});
    return m.auditionPlan('transfer',s,{version:'a',scope:'all'});
   };
   const east={p:[7,11,48],q:[6,8,67],r:[1,4,57],s:[5,6,74]}, inputs={east,tail:{...east,r:[1,5,57]},other:{...east,r:[1,4,60]},west:{p:[1,5,48],q:[4,6,67],r:[8,11,57],s:[6,7,74]}};
   async function render(key,table){
    const context=new Native(2,frames,48000), shape=[];
    class ProxyContext{
     get state(){return 'running';}get currentTime(){return context.currentTime;}get destination(){return context.destination;}
     addEventListener(){}
     createGain(){return context.createGain();}
     createStereoPanner(){return context.createStereoPanner();}
     createOscillator(){
      const node=context.createOscillator(),begin=node.start.bind(node),end=node.stop.bind(node),r={};
      shape.push(r);
      node.start=t=>{r.start=Math.round(t*48000);r.hz=node.frequency.value;r.wave=node.type;return begin(t);};
      node.stop=t=>{r.end=Math.round(t*48000);return end(t);};
      return node;
     }
    }
    const transport=createGraphicScoreTransport({audio:()=>ProxyContext});
    const handle=await transport.start(make(table));if(!handle)throw Error('No playable plan');
    const output=await context.startRendering();
    if(output.length!==frames||output.sampleRate!==48000||output.numberOfChannels!==2)throw Error('Not requested real PCM format');
    for(const ch of [0,1])for(let offset=0;offset<frames;offset+=chunk){
     const samples=new Float32Array(Math.min(chunk,frames-offset));samples.fill(NaN);
     output.copyFromChannel(samples,ch,offset);const u=new Uint8Array(samples.buffer);let string='';
     for(let i=0;i<u.length;i+=4096)string+=String.fromCharCode(...u.subarray(i,i+4096));
     await window.copyGspPcm(key,ch,offset,btoa(string));
    }
    return {shape,count:handle.eventsScheduled};
   }
   const receipts={};for(const [key,table] of Object.entries(inputs))receipts[key]=await render(key,table);
   return receipts;
  },{frames,chunk});
  a.deepEqual(Object.keys(receipts),names);
  for(const key of names){
   for(const ch of [0,1])a.equal(written.get(key+':'+ch),frames);
   a.equal(receipts[key].count,4);
  }
  const grid=key=>receipts[key].shape.map(n=>[n.start-4800,n.end-4800]);
  const expected=[[9600,38400],[48000,57600],[57600,76800],[67200,105600]];
  a.deepEqual(grid('east'),expected);a.deepEqual(grid('other'),expected);
  a.deepEqual(grid('tail'),[[9600,48000],...expected.slice(1)]);
  a.deepEqual(grid('west'),[[9600,48000],[38400,57600],[57600,67200],[76800,105600]]);
  function frequencies(key){return receipts[key].shape.map(n=>[n.hz,n.wave]);}
  const r57=[220,'triangle'],r60=[Math.fround(261.6255653005986),'triangle'];
  const p48=[Math.fround(130.8127826502993),'triangle'],q67=[Math.fround(391.99543598174927),'sine'],s74=[Math.fround(587.3295358348151),'sine'];
  a.deepEqual(frequencies('east'),[r57,s74,q67,p48]);
  a.deepEqual(frequencies('tail'),[r57,s74,q67,p48]);
  a.deepEqual(frequencies('other'),[r60,s74,q67,p48]);
  a.deepEqual(frequencies('west'),[p48,q67,s74,r57]);
  a.equal(receipts.east.shape[1].end,receipts.east.shape[2].start);
  a.equal(receipts.east.shape[2].end-receipts.east.shape[3].start,9600);
  const bands=[];
  for(const ch of [0,1]){
   const A=raw.get('east:'+ch),B=raw.get('other:'+ch),T=raw.get('tail:'+ch);
   a.equal(rms(A,800,1000),0);a.ok(rms(T,840,960)>.015);
   a.ok(rms(A,1035,1165)>.01&&rms(A,1235,1365)>.01&&rms(A,1650,2100)>.015);
   const fA=component(A,260,740,220),fB=component(B,260,740,261.6255653005986);
   const wrongA=component(A,260,740,261.6255653005986),wrongB=component(B,260,740,220);
   a.ok(fA>.020&&fB>.020&&fA>10*wrongA&&fB>10*wrongB);
   bands.push({channel:ch,fA,fB,wrongA,wrongB});
  }
  console.log(JSON.stringify({engine,version:browser.version(),nativeOffline48k:true,silentGapExact:true,authoredTailDestroysGap:true,
   signedTouchNoOverlap:true,signedOverlap9600:true,copyWestWrongTime:true,realDifferentAandBFundamentals:bands,physical:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
