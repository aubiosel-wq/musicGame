'use strict';
// M424 native OfflineAudioContext: mirrors must match as PCM; midpoint is not a
// quarter/third in this lowest-compatible-mode model. Not guitar recording QA.
const A=require('node:assert/strict'),{chromium,webkit}=require('playwright');
const {createServer}=require('node:http'),{readFile,realpath}=require('node:fs/promises'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium';
const stat=process.env.QA_STATIC_DIR, root=resolve(stat||process.env.QA_TREE||resolve(__dirname,'..'));
const assets=new Set(['guitar-harmonic-nodes-model.js','guitar-harmonic-nodes-audio.js']);
const rate=48000, offset=3840;
// Expected fundamental is independently derived from standard-tuned G3/A2 with A4=440.
const g=440*2**(-14/12), a=110;
const target=[
 ['guide','g3','one-third','d5',3,g],['guide','g3','two-thirds','d5',3,g],
 ['guide','g3','one-half','d5',2,g],['guide','g3','one-third',null,3,g],
 ['transfer','a2','one-quarter','a4',4,a],['transfer','a2','three-quarters','a4',4,a],
 ['transfer','a2','one-half','a4',2,a],['transfer','a2','one-quarter',null,4,a]
];
(async()=>{
 const disk=await realpath(root); let browser;
 const server=createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  if(pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<meta charset=utf-8><title>Native harmonic node QA</title>');return;}
  const name=pathname.startsWith('/src/')?pathname.slice(5):'';
  if(!assets.has(name)){res.writeHead(404).end();return;}
  try{const file=await realpath(resolve(disk,'src',name));A.equal(file,resolve(disk,'src',name));res.setHeader('Content-Type','text/javascript; charset=utf-8');res.end(await readFile(file));}
  catch{res.writeHead(404).end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(0,'127.0.0.1',yes));
 try{
  const Type={chromium,webkit}[engine]; A.ok(Type,'unsupported browser');
  browser=await Type.launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const p=await browser.newPage(); const errors=[];p.on('pageerror',e=>errors.push(e.message));
  A.equal((await p.goto('http://127.0.0.1:'+server.address().port)).status(),200);
  const data=await p.evaluate(async({target,rate,offset})=>{
   const {harmonicNodesPlan}=await import('/src/guitar-harmonic-nodes-model.js');
   const {scheduleHarmonicNodes}=await import('/src/guitar-harmonic-nodes-audio.js');
   const C=window.OfflineAudioContext||window.webkitOfflineAudioContext;
   const N=offset+57600;
   const max=(xs,from,to)=>{let value=0;for(let i=from;i<to;i++)value=Math.max(value,Math.abs(xs[i]));return value;};
   function amplitude(xs,hz,from,to){
    let cs=0,sn=0,weight=0;
    for(let i=from;i<to;i++){
     const w=.5-.5*Math.cos(2*Math.PI*(i-from)/(to-from-1));weight+=w;
     cs+=xs[i]*w*Math.cos(2*Math.PI*hz*i/rate);
     sn+=xs[i]*w*Math.sin(2*Math.PI*hz*i/rate);
    }
    return 2*Math.hypot(cs,sn)/weight;
   }
   function residual(x,y){let peak=0;for(let i=0;i<x.length;i++)peak=Math.max(peak,Math.abs(x[i]-y[i]));return peak;}
   const arrays=[], rows=[];
   for(const [caseId,string,node,pitch,mode,fundamental] of target){
    const plan=harmonicNodesPlan(caseId,{string,node,pitch});if(!plan)throw Error('no plan for '+[caseId,string,node,pitch]);
    const context=new C(1,N,rate);
    const graph=scheduleHarmonicNodes(context,plan,offset/rate);
    if(graph.nodes.length!==3)throw Error('expected one oscillator per authored partial');
    const out=await context.startRendering();const xs=out.getChannelData(0);arrays.push(xs);
    const from=offset+11000,to=offset+37800;
    rows.push({caseId,string,node,pitch,mode:plan.mode,hz:plan.frequencyHz,rate:out.sampleRate,samples:xs.length,
      early:max(xs,0,offset+2399),tail:max(xs,offset+50402,xs.length),peak:max(xs,0,xs.length),
      lowest:amplitude(xs,mode*fundamental,from,to),open:amplitude(xs,fundamental,from,to),
      octave:amplitude(xs,2*fundamental,from,to),
      secondPartial:amplitude(xs,2*mode*fundamental,from,to),
      thirdPartial:amplitude(xs,3*mode*fundamental,from,to)});
   }
   return {rows,mirrored:[residual(arrays[0],arrays[1]),residual(arrays[4],arrays[5])],
    predictionIndependent:[residual(arrays[0],arrays[3]),residual(arrays[4],arrays[7])],
    midpointAudiblyDifferent:[residual(arrays[0],arrays[2]),residual(arrays[4],arrays[6])]};
  },{target,rate,offset});
  A.deepEqual(errors,[]);A.equal(data.rows.length,8);
  for(let i=0;i<target.length;i++){
   const [, , , , mode,fundamental]=target[i],r=data.rows[i];
   A.equal(r.mode,mode);A.equal(r.rate,48000);A.equal(r.samples,61440);
   A.ok(Math.abs(r.hz-mode*fundamental)<1e-7,JSON.stringify(r));
   A.ok(r.early<1e-10&&r.tail<1e-7&&r.peak>0.03&&r.peak<.8,JSON.stringify(r));
   A.ok(r.lowest>.015&&r.open<r.lowest*.04&&r.secondPartial>.002&&r.thirdPartial>.0005,JSON.stringify(r));
   if(mode!==2)A.ok(r.octave<r.lowest*.04,JSON.stringify(r));
  }
  A.ok(data.mirrored.every(x=>x<1e-7));A.ok(data.predictionIndependent.every(x=>x<1e-7));
  A.ok(data.midpointAudiblyDifferent.every(x=>x>.025));
  console.log(JSON.stringify({engine,version:browser.version(),serve:stat?'static':'source',rate,physicalInstrumentVerified:false,errors,...data}));
 }finally{
  await browser?.close();
  await new Promise(r=>server.close(r));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
