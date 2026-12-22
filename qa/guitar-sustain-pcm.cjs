// Real native offline synthesis of planned and physically truncated timelines, 48 kHz.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{createServer}=require('node:http'),
 {readFile}=require('node:fs/promises'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',base=process.env.QA_STATIC_DIR||process.env.QA_TREE||resolve(__dirname,'..');
const allowed=['guitar-sustain-atelier-model.js','guitar-sustain-atelier-audio.js','guitar-voicing-workshop-model.js','guitar-voicing-workshop-audio.js'];
(async()=>{
 const s=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname.replace(/^\/(?:src\/)?/,'');
  if(path===''){res.setHeader('Content-Type','text/html');res.end('<meta charset=utf-8>guitar tails');return;}
  if(!allowed.includes(path)){res.writeHead(404).end();return;}
  try{const a=await readFile(resolve(base,'src',path));res.setHeader('Content-Type','text/javascript');res.end(a);}catch{res.writeHead(404).end();}
 });
 await new Promise(r=>s.listen(0,'127.0.0.1',r));let b;
 try{
  b=await P[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const p=await b.newPage();await p.goto('http://127.0.0.1:'+s.address().port+'/');
  const result=await p.evaluate(async()=>{
   const {emptyDraft,update,grade,auditionPlan}=await import('/guitar-sustain-atelier-model.js');
   const {renderGuitarSustain}=await import('/guitar-sustain-atelier-audio.js');
   const C=window.OfflineAudioContext||window.webkitOfflineAudioContext,rate=48000,origin=.08;
   const g=[[5,3,6],[4,2,4],[4,3,6],[3,0,8]],t=[[5,10,5],[4,8,3],[4,7,5],[3,7,9]];
   function create(id,tab){
    let d=emptyDraft(id);
    for(const [note,[s,f,r]] of tab.entries()){
     d=update(id,d,{kind:'string',note,value:s});d=update(id,d,{kind:'fret',note,value:f});
     d=update(id,d,{kind:'release',note,value:r});
    }
    return d;
   }
   const events=p=>p.events.map(n=>[n.midi,n.atMs,n.durationMs]);
   async function render(plan,only=null){
    const ctx=new C(1,Math.ceil((origin+plan.durationMs/1000+.10)*rate),rate);
    const ready=only===null?plan:{...plan,events:plan.events.filter(n=>n.midi===only)};
    renderGuitarSustain(ctx,ready,origin);return (await ctx.startRendering()).getChannelData(0);
   }
   const max=(a,from,to)=>{let m=0;for(let i=Math.ceil(from*rate);i<Math.floor(to*rate);i++)m=Math.max(m,Math.abs(a[i]));return m;};
   const tone=(a,hz,from,to)=>{
    let c=0,s=0;const K=Math.floor(from*rate),N=Math.floor(to*rate)-K;
    for(let j=0;j<N;j++){const th=2*Math.PI*hz*(j+K)/rate,w=.5-.5*Math.cos(2*Math.PI*j/(N-1));c+=a[j+K]*w*Math.cos(th);s+=a[j+K]*w*Math.sin(th);}
    return 2*Math.hypot(c,s)/N;
   };
   const guide=create('guide',g),transfer=create('transfer',t),
    foil=create('transfer',t.map((e,i)=>i===1?[5,13,3]:e)),late=create('transfer',t.map((e,i)=>i===1?[4,8,4]:e));
   const fixed=auditionPlan('transfer','fixed',foil),correct=auditionPlan('transfer','draft',transfer),
    clipped=auditionPlan('transfer','draft',foil),writtenLate=auditionPlan('transfer','draft',late);
   const [orig,bass,cut,full,before]=await Promise.all([render(fixed,55),render(correct,55),render(clipped,55),
    render(correct),render(auditionPlan('guide','draft',guide))]);
   return {rate,guide:events(auditionPlan('guide','draft',guide)),correct:events(correct),fixed:events(fixed),clipped:events(clipped),writtenLate:events(writtenLate),
    flags:[grade('guide',guide),grade('transfer',transfer),grade('transfer',foil),grade('transfer',late)].map(g=>[g.pass,g.pitchPass,g.intentPass,g.actualPass]),
    pcm:{preGuide:max(before,.002,.076),preTransfer:max(full,.002,.076),
     earlyClipped:max(cut,.1,.25),justBeforeClip:max(cut,.300,.304),nearClipTail:max(cut,14882/rate,15072/rate),afterClip:max(cut,.314,.68),soundHold:max(bass,.314,.68),fixedHold:max(orig,.314,.68),
     heldFundamental:tone(bass,440*2**((55-69)/12),.34,.83),
     afterWrittenRelease:max(bass,1.235,1.38),afterAllRelease:max(full,2.163,2.30)}};
  });
  A.equal(result.rate,48000);
  A.deepEqual(result.guide,[[48,0,1500],[52,500,500],[53,1000,500],[55,1500,500]]);
  const desired=[[55,0,1150],[58,230,460],[57,690,460],[62,1150,920]];
  A.deepEqual(result.correct,desired);A.deepEqual(result.fixed,desired);A.deepEqual(result.writtenLate,desired);
  A.deepEqual(result.clipped,[[55,0,230],...desired.slice(1)]);
  A.deepEqual(result.flags,[[true,true,true,true],[true,true,true,true],[false,true,true,false],[false,true,false,true]]);
  const v=result.pcm;
  for(const k of ['preGuide','preTransfer','nearClipTail','afterClip','afterWrittenRelease','afterAllRelease'])A.ok(v[k]<1e-8,JSON.stringify(v));
  for(const k of ['earlyClipped','justBeforeClip','soundHold','fixedHold','heldFundamental'])A.ok(v[k]>.005,JSON.stringify(v));
  console.log(JSON.stringify({engine,version:b.version(),serve:process.env.QA_STATIC_DIR?'static':'source',result}));
 }finally{await b?.close();s.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
