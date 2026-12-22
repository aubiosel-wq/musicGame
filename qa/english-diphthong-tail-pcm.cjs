'use strict';
// Verify the production synth's timing and color in real 48 kHz offline Web
// Audio. The two partials are not pronunciation or physiological evidence.
const A=require('node:assert/strict'),path=require('node:path'),pw=require('playwright');
const {readFile,realpath}=require('node:fs/promises'),{createServer}=require('node:http');
const engine=process.env.QA_BROWSER||'chromium',serve=process.env.QA_STATIC_DIR?'static':'source';
const root=path.resolve(process.env.QA_STATIC_DIR||path.resolve(__dirname,'..'));
const assets=new Set(['english-diphthong-tail-model.js','english-diphthong-tail-audio.js']);
const specs=[
 {id:'guide',locked:[[65,4800,52800]],firstTail:43200,last:52800,early:28800,before:[11000,20800],body:[33300,40500],suffix:[48300,51800]},
 {id:'transfer',locked:[[67,4800,28800],[69,28800,62400]],firstTail:52800,last:62400,early:21600,before:[9800,18000],body:[34200,47400],suffix:[57900,61400]},
];
(async()=>{
 const disk=await realpath(root);let browser;
 const server=createServer(async(req,res)=>{
  const asset=req.url?.startsWith('/src/')?req.url.slice(5):'';
  if(req.method!=='GET')return res.writeHead(405).end();
  if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end('<title>English vowel tail native audio</title>');
  if(!assets.has(asset))return res.writeHead(404).end();
  try{const file=path.resolve(disk,'src',asset);A.equal(await realpath(file),file);
   res.writeHead(200,{'Content-Type':'text/javascript'}).end(await readFile(file));}
  catch{res.writeHead(404).end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(0,'127.0.0.1',yes));
 try{
  A.ok(['chromium','webkit'].includes(engine));
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  A.equal((await p.goto('http://127.0.0.1:'+server.address().port)).status(),200);
  const rows=await p.evaluate(async specs=>{
   const {englishDiphthongAudioPlan}=await import('/src/english-diphthong-tail-model.js');
   const {scheduleEnglishDiphthongTail}=await import('/src/english-diphthong-tail-audio.js');
   const C=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext,rate=48000,shift=3840;
   const osc=OscillatorNode.prototype,start=osc.start;
   let recorded=null;
   osc.start=function(t,...a){recorded.push([Math.round(t*rate)-shift,this.frequency.value]);return start.call(this,t,...a);};
   const freq=m=>440*2**((m-69)/12);
   function amp(a,f,range){
    const [lo,hi]=range;let s=0,c=0,w=0;
    for(let i=lo;i<hi;i++){
     const weight=.5-.5*Math.cos(2*Math.PI*(i-lo)/(hi-lo-1)), angle=2*Math.PI*i*f/rate;
     c+=a[shift+i]*Math.cos(angle)*weight;s+=a[shift+i]*Math.sin(angle)*weight;w+=weight;
    }
    return 2*Math.hypot(s,c)/w;
   }
   function peak(a,from,to){let r=0;for(let i=from;i<to;i++)r=Math.max(r,Math.abs(a[i]));return r;}
   function residual(a,b,lo=0,hi=a.length){let r=0;for(let i=lo;i<hi;i++)r=Math.max(r,Math.abs(a[i]-b[i]));return r;}
   function energy(a,frame){let e=0;for(let i=shift+frame-48;i<shift+frame+48;i++)e+=a[i]**2;return Math.sqrt(e/96);}
   const output=[];
   for(const s of specs){
    const plans=[
     ['reference','tail-a','nucleus-offglide','continuous'],
     ['correct','tail-a','nucleus-offglide','continuous'],
     ['alternate','tail-b','nucleus-offglide','continuous'],
     ['early','early','nucleus-offglide','continuous'],
     ['reverse','tail-a','offglide-nucleus','continuous'],
     ['reattack','tail-a','nucleus-offglide','reattack'],
     ['blank',null,null,null],
    ];
    const arrays=[],variants=[];
    for(const [id,tail,direction,connection] of plans){
     const plan=englishDiphthongAudioPlan(s.id,{tail,direction,connection},id==='reference'?'reference':'draft');
     const ctx=new C(1,shift+plan.frames+1920,rate);
     recorded=[];
     const graph=scheduleEnglishDiphthongTail(ctx,ctx.destination,plan,shift/rate);
     const scheduled=recorded;
     const out=await ctx.startRendering(),a=out.getChannelData(0);arrays.push(a);
     const f0=freq(s.locked[0][0]),f1=freq(s.locked.at(-1)[0]);
     variants.push({id,samples:a.length,rate:out.sampleRate,scheduled,graph:graph.sources.length,
      locked:plan.notes.map(n=>[n.midi,n.start,n.end]),glide:plan.glide,reattack:plan.reattackAt,
      pre:peak(a,0,shift+s.locked[0][1]),post:peak(a,shift+s.last,a.length),
      before:[amp(a,f0,s.before),amp(a,f0*2,s.before)],body:[amp(a,f1,s.body),amp(a,f1*2,s.body)],
      suffix:[amp(a,f1,s.suffix),amp(a,f1*2,s.suffix)],boundaryEnergy:energy(a,s.firstTail)});
    }
    output.push({caseId:s.id,variants,correctDifference:residual(arrays[0],arrays[1]),
     earlyDifference:residual(arrays[1],arrays[3]),reattackDifference:residual(arrays[1],arrays[5],shift+s.firstTail-384,shift+s.firstTail+384)});
   }
   return output;
  },specs);
  A.deepEqual(errors,[]);A.equal(rows.length,2);
  for(const [i,r] of rows.entries()){
   const s=specs[i];A.equal(r.caseId,s.id);A.equal(r.variants.length,7);
   A.ok(r.correctDifference<1e-7&&r.earlyDifference>.045&&r.reattackDifference>.075,JSON.stringify(r));
   for(const v of r.variants){
    A.equal(v.rate,48000);A.deepEqual(v.locked,s.locked);
    A.ok(v.pre<1e-7&&v.post<1e-7&&v.before[0]>.1&&v.body[0]>.1&&v.suffix[0]>.1,JSON.stringify(v));
    const frames=[...s.locked.map(n=>n[1]),...(v.id==='reattack'?[s.firstTail]:[])].flatMap(x=>[x,x]);
    A.deepEqual(v.scheduled.map(x=>x[0]),frames);A.equal(v.graph,frames.length);
    const pitches=[...s.locked.map(n=>n[0]),...(v.id==='reattack'?[s.locked.at(-1)[0]]:[])].flatMap(m=>[440*2**((m-69)/12),880*2**((m-69)/12)]);
    A.ok(v.scheduled.every((x,j)=>Math.abs(x[1]-pitches[j])<.0002));
    const color=x=>Math.abs(x[1]-.022)<.001?0:Math.abs(x[1]-.075)<.001?1:-1;
    A.deepEqual([v.before,v.body,v.suffix].map(color),
     v.id==='early'?[0,1,1]:v.id==='reverse'?[1,1,0]:v.id==='blank'?[0,0,0]:[0,0,1]);
   }
   A.ok(r.variants[5].boundaryEnergy<r.variants[1].boundaryEnergy*.25);
   A.equal(r.variants[1].glide.start,s.firstTail);A.equal(r.variants[3].glide.start,s.early);
  }
  console.log(JSON.stringify({engine,version:browser.version(),serve,rate:48000,rows,errors,voiceVerified:false}));
 }finally{await browser?.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
