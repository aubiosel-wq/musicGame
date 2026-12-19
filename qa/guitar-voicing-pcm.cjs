// Same 48k score in native OfflineAudioContext; synthetic string profiles, not actual guitar measurements.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{createServer}=require('node:http'),
 {readFile}=require('node:fs/promises'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',base=process.env.QA_TREE||resolve(__dirname,'..');
const allowed=['guitar-voicing-workshop-model.js','guitar-voicing-workshop-audio.js'];
(async()=>{
 const s=createServer(async(req,res)=>{
  const n=new URL(req.url,'http://127.0.0.1').pathname.slice(1);
  if(n===''){res.setHeader('Content-Type','text/html');res.end('<meta charset=utf-8>guitar PCM');return;}
  if(!allowed.includes(n)){res.writeHead(404).end();return;}
  try{const b=await readFile(resolve(base,'src',n));res.setHeader('Content-Type','text/javascript');res.end(b);}catch{res.writeHead(404).end();}
 });
 await new Promise(r=>s.listen(0,'127.0.0.1',r));let b;
 try{
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const p=await b.newPage();await p.goto('http://127.0.0.1:'+s.address().port+'/');
  const result=await p.evaluate(async()=>{
   const {emptyDraft,update,grade,auditionPlan}=await import('/guitar-voicing-workshop-model.js');
   const {renderGuitarVoicing}=await import('/guitar-voicing-workshop-audio.js');
   const C=window.OfflineAudioContext||window.webkitOfflineAudioContext,rate=48000,origin=.08;
   const fixtures=[
    {id:'guide',inv:'root',low:[[5,3],[4,2],[3,0]],high:[[6,8],[5,7],[4,5]],midi:[48,52,55]},
    {id:'transfer',inv:'first',low:[[4,5],[3,3],[2,4]],high:[[6,15],[5,13],[4,13]],midi:[55,58,63]},
   ];
   function create({id,inv,low,high}){
    let d=emptyDraft(id);
    for(const [window,cells] of [['low',low],['high',high]])for(const [note,[s,f]] of cells.entries()){
     d=update(id,d,{kind:'string',window,note,value:s});d=update(id,d,{kind:'fret',window,note,value:f});
    }
    return update(id,d,{kind:'inversion',value:inv});
   }
   async function render(plan){
    const audio=new C(1,Math.ceil((origin+plan.durationMs/1000+.08)*rate),rate);
    renderGuitarVoicing(audio,plan,origin);
    return (await audio.startRendering()).getChannelData(0);
   }
   function max(a,from,to){let hi=0;for(let i=Math.floor(from*rate);i<Math.floor(to*rate);i++)hi=Math.max(hi,Math.abs(a[i]));return hi;}
   function amp(a,hz,from=.19,to=.80){
    let re=0,im=0;const K=Math.floor(from*rate),N=Math.floor(to*rate)-K;
    for(let j=0;j<N;j++){const angle=2*Math.PI*hz*(K+j)/rate,y=a[K+j]*(.5-.5*Math.cos(2*Math.PI*j/(N-1)));re+=y*Math.cos(angle);im+=y*Math.sin(angle);}
    return 2*Math.hypot(re,im)/N;
   }
   const f=m=>440*2**((m-69)/12),notes=plan=>plan.events.map(n=>[n.midi,n.atMs,n.durationMs]);
   const output=[];
   for(const x of fixtures){
    const d=create(x),g=grade(x.id,d),plans=['fixed','low','high'].map(mode=>auditionPlan(x.id,mode,d));
    const chord=await Promise.all(plans.map(render));
    const anchors=chord.map(a=>({before:max(a,.005,origin-.002),after:max(a,1.37,1.53),
      fundamental:x.midi.map(m=>[amp(a,f(m)),amp(a,f(m)-14),amp(a,f(m)+14)])}));
    const color=[];
    for(const [i,m] of x.midi.entries()){
     const isolated=await Promise.all(plans.slice(1).map(plan=>render({...plan,events:[plan.events[i]]})));
     color.push(isolated.map(a=>amp(a,2*f(m))/amp(a,f(m))));
    }
    output.push({id:x.id,pass:g.pass,raw:plans.map(notes),anchors,color,positions:plans.slice(1).map(plan=>plan.events.map(n=>[n.string,n.fret]))});
   }
   const x=fixtures[1],bad=create({...x,low:[[3,0],[3,3],[2,4]]});
   const rejected=auditionPlan('transfer','low',bad);
   let throws=false;try{await render(rejected);}catch{throws=true;}
   return {rate,output,collision:{count:rejected.events.length,conflicts:rejected.conflicts,throws}};
  });
  A.equal(result.rate,48000);A.equal(result.output.length,2);
  for(const [j,x] of result.output.entries()){
   A.equal(x.pass,true);
   const wanted=(j===0?[48,52,55]:[55,58,63]).map(m=>[m,0,1250]);
   A.deepEqual(x.raw,[wanted,wanted,wanted]);
   A.notDeepEqual(x.positions[0],x.positions[1]);
   for(const a of x.anchors){
    A.ok(a.before<1e-8&&a.after<1e-8,JSON.stringify(a));
    for(const [signal,low,high] of a.fundamental)A.ok(signal>.005&&signal>6*Math.max(low,high),JSON.stringify(a));
   }
   A.ok(x.color.every(([lo,hi])=>Math.abs(lo-hi)>.012),JSON.stringify(x.color));
  }
  A.deepEqual(result.collision,{count:0,conflicts:[3],throws:true});
  console.log(JSON.stringify({engine,version:b.version(),result}));
 }finally{await b?.close();s.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
