'use strict';
// Measure actual synthesized vowel-color transitions without grading human voice or real recording.
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6533),root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port;
(async()=>{
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let b;
 try{
  A.ok(await Promise.race([once(s.stdout,'data').then(([x])=>String(x).includes(origin)),once(s,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  const p=await b.newPage();await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():r.abort());await p.goto(origin+'/aria-prosody-studio.html');
  const result=await p.evaluate(async()=>{
   const m=await import('/src/aria-prosody-studio-model.js'),{renderAriaProsodyStudio:render}=await import('/src/aria-prosody-studio-audio.js');
   const rate=48000,z=.067,ix=ms=>Math.round((z+ms/1000)*rate),ok=(k,s)=>{if(!k)throw Error(s);},f0=440*2**((67-69)/12);
   const cases=[
    ['guide','cre','n5','n7','mi','al',60,3450,3600,.17/.83,.51/.80],
    ['transfer','can','x1','x2','ta','o',100,210,525,.51/.80,.27/.87]
   ];
   async function pcm(plan,pick){
    const ctx=new OfflineAudioContext(1,ix(plan.durationMs+100),rate);
    render(ctx,{...plan,events:plan.events.filter(pick)},z);const r=await ctx.startRendering();
    ok(r.sampleRate===rate,'native software rate');return r.getChannelData(0);
   }
   function coef(x,f,from,to){
    let y=0,j=0,a=ix(from),n=ix(to)-a,ws=0;
    for(let i=0;i<n;i++){const w=.5-.5*Math.cos(2*Math.PI*i/(n-1)),d=2*Math.PI*f*i/rate;y+=x[a+i]*w*Math.sin(d);j+=x[a+i]*w*Math.cos(d);ws+=w;}
    return 2*Math.hypot(y,j)/ws;
   }
   function rms(x,from,to){let e=0;for(let i=ix(from);i<ix(to);i++)e+=x[i]**2;return Math.sqrt(e/(ix(to)-ix(from)));}
   function diff(a,b){let max=0;for(let i=0;i<a.length;i++)max=Math.max(max,Math.abs(a[i]-b[i]));return max;}
   const out={};
   for(const [id,word,stress,join,v1,v2,split,start,next,early,late]of cases){
    const set=(d,kind,value)=>m.update(id,d,{kind,value});
    let d=m.emptyDraft(id);
    for(const [kind,value]of Object.entries({'stress-syllable':word,'stress-note':stress,'join-note':join,first:v1,second:v2,mode:'continuous',split}))d=set(d,kind,value);
    const plan=p=>m.auditionPlan(id,p,'draft'),correct=plan(d),rerun=plan(set(d,'mode','reattack')),quietStress=plan(set(d,'stress-note',null)),wrong=plan(set(set(d,'first',v2),'second',v1));
    const piano=e=>e.voice==='piano',joinNote=e=>e.noteId===join,accented=e=>e.noteId===stress;
    const [a,b,rev,pianoA,pianoB,fixed,accentPlain,accentStrong]=await Promise.all([
     [correct,joinNote],[rerun,joinNote],[wrong,joinNote],[correct,piano],[rerun,piano],[m.auditionPlan(id,d,'fixed'),piano],[quietStress,accented],[correct,accented]
    ].map(([p,f])=>pcm(p,f)));
    const t=start+split,ratio=(x,a,b)=>coef(x,f0*3,a,b)/coef(x,f0,a,b);
    const ratios=[ratio(a,start+15,t-5),ratio(a,t+15,next-19)],reverse=[ratio(rev,start+15,t-5),ratio(rev,t+15,next-19)];
    ok(Math.abs(ratios[0]-early)<.032&&Math.abs(ratios[1]-late)<.032,'true spectral vowel-color transition');
    ok(Math.abs(reverse[0]-late)<.032&&Math.abs(reverse[1]-early)<.032,'wrong vowel order sounds different but preserves clock');
    const continuousAtJunction=rms(a,t-2,t+2),retriggerAtJunction=rms(b,t-2,t+2);
    ok(continuousAtJunction>retriggerAtJunction*1.8,'same switch moment with an extra attack creates actual envelope drop');
    const e=correct.events.find(accented),gainRatio=rms(accentStrong,e.atMs+40,e.atMs+120)/rms(accentPlain,e.atMs+40,e.atMs+120);
    ok(Math.abs(gainRatio-1.5)<.001,'actual target gain, not arbitrary token');
    const pianoDiff=Math.max(diff(pianoA,pianoB),diff(pianoA,fixed));
    ok(pianoDiff<=1e-7,'fixed original timing/pitch of teaching piano');
    ok(rms(a,next+3,next+28)===0&&rms(b,next+3,next+28)===0,'held note ends at unchanged next beat');
    out[id]={rate,ratios,reverse,continuousAtJunction,retriggerAtJunction,gainRatio,pianoDiff,pitch:f0,nextMs:next};
   }
   return out;
  });
  console.log(JSON.stringify({engine,version:b.version(),result,referenceAudioUsedAsProof:false,voiceValidated:false}));
 }finally{if(b)await b.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
