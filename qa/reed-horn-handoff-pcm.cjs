'use strict';
// Production scheduler + native 48 kHz render; no microphone or real horn.
const A=require('node:assert/strict'),pw=require('playwright'),path=require('node:path');
const {createServer}=require('node:http'),{readFile,realpath}=require('node:fs/promises');
const engine=process.env.QA_BROWSER||'chromium';
const serve=process.env.QA_STATIC_DIR?'static':'source';
const root=path.resolve(process.env.QA_STATIC_DIR||path.resolve(__dirname,'..'));
const files=new Set(['/src/reed-horn-handoff-model.js','/src/reed-horn-handoff-audio.js']);
// Locked scores and foils independently specified for this acceptance oracle.
const cases=[
 {id:'guide',correct:'g5',enharmonic:'f-double-sharp5',untransposed:'c5',midi:72,beforeMidi:69,end:120000,gap:[48000,96000]},
 {id:'transfer',correct:'c-sharp5',enharmonic:'d-flat5',untransposed:'f-sharp4',midi:66,beforeMidi:64,end:105600,gap:[38400,76800]},
];
(async()=>{
 const dir=await realpath(root);let browser;
 const server=createServer(async(req,res)=>{
  try{
   if(req.method!=='GET')return res.writeHead(405).end();
   if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Reed handoff PCM</title>');
   if(!files.has(req.url))return res.writeHead(404).end();
   const file=path.resolve(dir,'.'+req.url);A.equal(await realpath(file),file);
   const b=await readFile(file);res.writeHead(200,{'Content-Type':'text/javascript'}).end(b);
  }catch{res.writeHead(404).end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(0,'127.0.0.1',yes));
 try{
  A.ok(['chromium','webkit'].includes(engine));
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  A.equal((await page.goto('http://127.0.0.1:'+server.address().port)).status(),200);
  const result=await page.evaluate(async specs=>{
   const {REED_HORN_CASES,reedHornAudioPlan}=await import('/src/reed-horn-handoff-model.js');
   const {scheduleReedHornAudio}=await import('/src/reed-horn-handoff-audio.js');
   const C=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext,rate=48000,offset=3840,tail=1920;
   const hz=m=>440*2**((m-69)/12);
   function peak(a,start,end){
    let p=0;for(let i=start;i<end;i++)p=Math.max(p,Math.abs(a[i]));return p;
   }
   function diff(a,b,from=0,to=a.length){
    let p=0;for(let i=from;i<to;i++)p=Math.max(p,Math.abs(a[i]-b[i]));return p;
   }
   function lock(a,f,n){
    let s=0,c=0,w=0;
    for(let i=n;i<n+7200;i++){
     const win=.5-.5*Math.cos(2*Math.PI*(i-n)/7199),phase=2*Math.PI*f*i/rate;
     s+=a[i]*Math.sin(phase)*win;c+=a[i]*Math.cos(phase)*win;w+=win;
    }
    return 2*Math.hypot(s,c)/w;
   }
   const result=[];
   for(const x of specs){
    const c=REED_HORN_CASES[x.id], [gapStart,entry]=x.gap;
    const pairings=[['reference',x.correct,'start'],['draft',x.correct,'start'],['draft',x.enharmonic,'start'],
     ['draft',x.untransposed,'start'],['draft',x.correct,'early'],['draft',x.correct,'late'],['draft',null,'start']];
    const audio=[],variants=[];
    for(const [kind,note,slot] of pairings){
     const plan=reedHornAudioPlan(c,{note,slot},kind);
     const ctx=new C(1,offset+plan.frames+tail,rate);
     const scheduled=scheduleReedHornAudio(ctx,ctx.destination,plan,offset/rate);
     const first=offset+entry,raw=await ctx.startRendering(),a=raw.getChannelData(0);audio.push(a);
     const audible=a.findIndex((v,i)=>i>=first&&Math.abs(v)>1e-5);
     variants.push({kind,note,slot,notes:plan.notes.map(y=>[y.midi,y.start,y.end]),
      oscillators:scheduled.sources.length,rate:raw.sampleRate,samples:a.length,
      before:lock(a,hz(x.beforeMidi),offset+5800),between:peak(a,offset+gapStart,first),after:peak(a,offset+x.end,a.length),
      right:lock(a,hz(x.midi),first+1000),wrong:lock(a,hz(x.midi-7),first+1000),
      firstAudible:audible<0?null:audible-first});
    }
    const [ref,right,enharmonic,wrong,early,late]=audio;
    result.push({caseId:x.id,expectedHz:hz(x.midi),variants,correctDifference:diff(ref,right),
     samePitchDifference:diff(right,enharmonic),earlyDifference:diff(right,early),lateDifference:diff(right,late),
     untransposedDifference:diff(right,wrong,offset+entry),unchangedBeforeEntry:diff(right,wrong,0,offset+entry)});
   }
   return result;
  },cases);
  A.deepEqual(errors,[]);A.equal(result.length,2);
  for(const [i,x] of result.entries()){
   const c=cases[i];
   A.equal(x.caseId,c.id);
   A.ok([x.correctDifference,x.samePitchDifference,x.earlyDifference,x.lateDifference,x.unchangedBeforeEntry].every(z=>z<1e-7),JSON.stringify(x));
   A.ok(x.untransposedDifference>.1);
   for(const [index,v] of x.variants.entries()){
    A.equal(v.rate,48000);A.equal(v.notes[0][0],c.beforeMidi);A.equal(v.notes[0][2],c.gap[0]);A.ok(v.before>.1);
    if(index===6){
     A.equal(v.oscillators,1);A.equal(v.notes.length,1);A.equal(v.firstAudible,null);
     A.ok(v.between<1e-7&&v.after<1e-7&&v.right<1e-7&&v.wrong<1e-7,JSON.stringify(v));
     continue;
    }
    A.equal(v.oscillators,2);A.equal(v.notes.length,2);A.equal(v.notes[1][1],c.gap[1]);A.equal(v.notes[1][2],c.end);A.equal(v.notes[1][0],c.midi-(index===3?7:0));
    A.ok(v.between<1e-7&&v.after<1e-7,JSON.stringify(v));
    A.ok(v.firstAudible>=0&&v.firstAudible<20,JSON.stringify(v));
    A.ok(index===3?v.wrong>.1&&v.right<.002:v.right>.1&&v.wrong<.002,JSON.stringify(v));
   }
  }
  console.log(JSON.stringify({engine,version:browser.version(),serve,rate:48000,performedInstrumentVerified:false,result,errors}));
 }finally{
  await browser?.close();await new Promise(ok=>server.close(ok));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
