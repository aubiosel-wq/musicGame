'use strict';
// Real offline waveform evidence for the retained source; no hardware claim.
const A=require('node:assert/strict'), path=require('node:path');
const {readFile}=require('node:fs/promises');
const {createServer}=require('node:http');
const pw=require('playwright');
const root=path.resolve(process.env.QA_STATIC_DIR||path.join(__dirname,'..'));
const engine=process.env.QA_BROWSER||'chromium';
const names=['common-tone-bridge-game.js','common-tone-bridge-model.js'];
const inputs=[
 {id:'guide',voicings:['g-middle-a','g-end-hold'],midi:55,step:480},
 {id:'transfer',voicings:['t-middle-a','t-end-a'],midi:56,step:620},
];
(async()=>{
 A.ok(['webkit','chromium'].includes(engine));
 const files=new Map(await Promise.all(names.map(async n=>['/src/'+n,await readFile(path.join(root,'src',n))])));
 const errors=[];
 const s=createServer((req,res)=>{
  if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end('<!doctype html><title>Continuous source PCM</title>');
  if(req.url==='/favicon.ico')return res.writeHead(204).end();
  if(!files.has(req.url))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':'text/javascript;charset=utf-8'}).end(files.get(req.url));
 });
 let b;
 try{
  await new Promise((yes,no)=>s.once('error',no).listen(0,'127.0.0.1',yes));
  const origin='http://127.0.0.1:'+s.address().port;
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const p=await b.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  p.on('request',r=>{if(new URL(r.url()).origin!==origin)errors.push('external request');});
  await p.goto(origin);
  const rows=await p.evaluate(async cases=>{
   const {planCommonToneDraft}=await import('/src/common-tone-bridge-model.js');
   const {scheduleBridgeAudio}=await import('/src/common-tone-bridge-game.js');
   const rate=48000,pad=1920,out=[];
   const stats=(s,a,b)=>{
    let squares=0,peak=0;
    for(let i=a;i<b;i++){squares+=s[i]*s[i];peak=Math.max(peak,Math.abs(s[i]));}
    return {rms:Math.sqrt(squares/(b-a)),peak};
   };
   for(const c of cases){
    const duration=c.step*3, sampleCount=duration*48+pad*2, boundary=pad+c.step*48;
    const render=async mode=>{
     const plan=planCommonToneDraft(c.id,{voicings:c.voicings,modes:[mode,'tie']});
     const events=plan.events.filter(x=>x.midi===c.midi);
     const ctx=new OfflineAudioContext(1,sampleCount,rate);
     scheduleBridgeAudio(ctx,{...plan,events},{when:pad/rate});
     const pcm=(await ctx.startRendering()).getChannelData(0);
     return {spans:events.map(x=>[x.startMs,x.endMs]),before:stats(pcm,boundary-240,boundary),
      after:stats(pcm,boundary,boundary+240),second:stats(pcm,boundary+c.step*48,boundary+c.step*48+240),
      silence:[stats(pcm,0,pad-16).peak,stats(pcm,sampleCount-pad+16,sampleCount).peak]};
    };
    out.push({id:c.id,midi:c.midi,duration,sampleCount,tie:await render('tie'),reattack:await render('reattack')});
   }
   return out;
  },inputs);
  for(const [i,r] of rows.entries()){
   const step=inputs[i].step;
   A.deepEqual(r.tie.spans,[[0,r.duration]]);
   A.deepEqual(r.reattack.spans,[[0,step],[step,r.duration]]);
   for(const mode of [r.tie,r.reattack])A.deepEqual(mode.silence,[0,0]);
   A.ok(r.tie.before.rms>.038&&r.tie.after.rms>.038&&r.tie.second.rms>.038,'held source weak at one of two joins');
   A.ok(r.reattack.before.rms<r.tie.before.rms*.38&&r.reattack.after.rms<r.tie.after.rms*.38,
    'split source has no resolved amplitude valley at the authored boundary');
   A.ok(r.reattack.second.rms>.038,'second, still tied seam should stay audible');
  }
  A.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:b.version(),serve:process.env.QA_STATIC_DIR?'static':'source',offlineRate:48000,
   isolatedRetainedMidi:true,physicalVerified:false,rows,errors}));
 }finally{await b?.close();if(s.listening)await new Promise(resolve=>s.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
