// Real 48 kHz offline vibraphone synthesis and separated bass/melody evidence.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{createServer}=require('node:http'),
 {readFile}=require('node:fs/promises'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',base=process.env.QA_TREE||resolve(__dirname,'..');
const allowed=['vibraphone-damping-studio-model.js','vibraphone-damping-studio-audio.js'];
(async()=>{
 const s=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname.replace(/^\/(?:src\/)?/,'');
  if(path===''){res.setHeader('Content-Type','text/html');res.end('<meta charset=utf-8>bar tails');return;}
  if(!allowed.includes(path)){res.writeHead(404).end();return;}
  try{const a=await readFile(resolve(base,'src',path));res.setHeader('Content-Type','text/javascript');res.end(a);}catch{res.writeHead(404).end();}
 });
 await new Promise(r=>s.listen(0,'127.0.0.1',r));let b;
 try{
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const p=await b.newPage();await p.goto('http://127.0.0.1:'+s.address().port+'/');
  const result=await p.evaluate(async()=>{
   const {emptyDraft,update,grade,auditionPlan}=await import('/vibraphone-damping-studio-model.js');
   const {renderVibraphoneDamping}=await import('/vibraphone-damping-studio-audio.js');
   const C=window.OfflineAudioContext||window.webkitOfflineAudioContext,rate=48000,origin=.08;
   const g=[['spot',67,4],['spot',69,6],['pedal',null,8]],t=[['spot',70,3],['spot',72,5],['spot',74,8],['pedal',null,9]];
   function create(id,stops){
    let d=emptyDraft(id);
    for(const [index,[type,bar,tick]] of stops.entries()){
     d=update(id,d,{kind:'type',index,value:type});
     if(bar!==null)d=update(id,d,{kind:'bar',index,value:bar});
     d=update(id,d,{kind:'tick',index,value:tick});
    }
    return d;
   }
   const events=p=>p.events.map(n=>[n.midi,n.atMs,n.durationMs]).sort((a,b)=>(a[1]-b[1])||(a[0]-b[0]));
   async function render(plan,only=null){
    const ctx=new C(1,Math.ceil((origin+plan.durationMs/1000+.1)*rate),rate);
    const ready=only===null?plan:{...plan,events:plan.events.filter(n=>n.midi===only)};
    renderVibraphoneDamping(ctx,ready,origin);return (await ctx.startRendering()).getChannelData(0);
   }
   const max=(a,from,to)=>{let m=0;for(let i=Math.ceil(from*rate);i<Math.floor(to*rate);i++)m=Math.max(m,Math.abs(a[i]));return m;};
   const tone=(a,hz,from,to)=>{
    let c=0,s=0;const K=Math.floor(from*rate),N=Math.floor(to*rate)-K;
    for(let j=0;j<N;j++){const th=2*Math.PI*hz*(j+K)/rate,w=.5-.5*Math.cos(2*Math.PI*j/(N-1));c+=a[j+K]*w*Math.cos(th);s+=a[j+K]*w*Math.sin(th);}
    return 2*Math.hypot(c,s)/N;
   };
   const guide=create('guide',g),transfer=create('transfer',t),early=create('transfer',[['pedal',null,3],...t.slice(1)]),
    individual=create('transfer',[...t.slice(0,3),['spot',55,9],['spot',62,9]]);
   const fixed=auditionPlan('transfer','fixed',early),correct=auditionPlan('transfer','draft',transfer),
    wrong=auditionPlan('transfer','draft',early);
   const [a,b,ca,cb,cm,wm,full]=await Promise.all([
    render(correct,55),render(correct,62),render(wrong,55),render(wrong,62),
    render(correct,72),render(wrong,72),render(correct)]);
   const laterDiff=cm.reduce((max,v,i)=>Math.max(max,Math.abs(v-wm[i])),0);
   let preDampingDiff=0;for(let i=0;i<Math.floor((origin+.61)*rate);i++){
    preDampingDiff=Math.max(preDampingDiff,Math.abs(a[i]-ca[i]),Math.abs(b[i]-cb[i]));
   }
   return {rate,preDampingDiff,fixed:events(fixed),guide:events(auditionPlan('guide','draft',guide)),correct:events(correct),wrong:events(wrong),individual:events(auditionPlan('transfer','draft',individual)),
    flags:[grade('guide',guide).pass,grade('transfer',transfer).pass,grade('transfer',early).pass,grade('transfer',individual).pass],laterDiff,
    pcm:{quietPre:max(full,.003,.076),keptOne:max(a,.72,1.12),keptTwo:max(b,.72,1.12),
     cutOne:max(ca,.713,1.12),cutTwo:max(cb,.713,1.12),newNoteStillRings:max(wm,.723,1.1),
     bassFundamental:tone(a,440*2**((55-69)/12),.73,1.10),afterPedal:max(full,1.98,2.35)}};
  });
  A.equal(result.rate,48000);A.deepEqual(result.flags,[true,true,false,false]);
  A.deepEqual(result.guide,[[60,0,1920],[64,0,1920],[67,480,480],[69,960,480]]);
  const t=[[55,0,1890],[62,0,1890],[70,210,420],[72,630,420],[74,1260,420]];
  A.deepEqual(result.fixed,t);A.deepEqual(result.correct,t);A.deepEqual(result.individual,t);
  A.deepEqual(result.wrong,[[55,0,630],[62,0,630],...t.slice(2)]);
  // Separate native oscillator graphs can differ by a few Float32 ULPs.
  A.ok(result.laterDiff<6e-8,result.laterDiff);
  A.ok(result.preDampingDiff<8e-8,'future damping must not retroactively change timbre/envelope: '+result.preDampingDiff);
  const v=result.pcm;
  for(const k of ['quietPre','cutOne','cutTwo','afterPedal'])A.ok(v[k]<1e-8,JSON.stringify(v));
  for(const k of ['keptOne','keptTwo','newNoteStillRings','bassFundamental'])A.ok(v[k]>.004,JSON.stringify(v));
  console.log(JSON.stringify({engine,version:b.version(),result}));
 }finally{await b?.close();s.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
