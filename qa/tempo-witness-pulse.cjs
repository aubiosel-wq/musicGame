// Compare actual rendered PCM against independent tempo-unit arithmetic. Later recording uses a separate fixture.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6483),root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port;
(async()=>{
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let b;
 try{
  A.ok(await Promise.race([once(s.stdout,'data').then(([x])=>String(x).includes(origin)),once(s,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  const p=await b.newPage();await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await p.goto(origin+'/tempo-witness-archive.html');
  const result=await p.evaluate(async()=>{
   const m=await import('/src/tempo-witness-archive-model.js'),{renderTempoWitnessPulse:render}=await import('/src/tempo-witness-archive-audio.js');
   const sampleRate=48000,origin=.091,ix=ms=>Math.round((origin+ms/1000)*sampleRate),ok=(k,s)=>{if(!k)throw Error(s);};
   const cases=[['guide',[['g-book',66,'dotted-half'],['g-caecilia',96,'dotted-half']]],['transfer',[['t-letter',84,'dotted-quarter'],['t-noorduin',84,'dotted-half']]]];
   function signal(x,a,b){let total=0;for(let j=ix(a);j<ix(b);j++)total+=x[j]**2;return Math.sqrt(total/(ix(b)-ix(a)));}
   async function pcm(plan,voice){
    const ctx=new OfflineAudioContext(1,ix(3150),sampleRate);
    render(ctx,{...plan,events:plan.events.filter(e=>e.voice===voice)},origin);
    const rendered=await ctx.startRendering();
    ok(rendered.sampleRate===sampleRate,'actual native 48 kHz PCM');return rendered.getChannelData(0);
   }
   const across={};
   for(const [study,choices] of cases){
    let d=m.emptyDraft(study);
    for(const [i,[source,bpm,unit]]of choices.entries())for(const [kind,value]of Object.entries({source,bpm,unit}))
     d=m.update(study,d,{kind,slot:i?'b':'a',value});
    const plans=['a','b'].map(slot=>m.auditionPlan(study,d,slot)),result=[];
    for(const [i,p]of plans.entries()){
     const [,bpm,unit]=choices[i],div=unit==='dotted-quarter'?3:6,tick=60000/(bpm*div);
     ok(p?.kind==='synthetic'&&Math.abs(p.durationMs-(12*tick+100))<.004,'canonical source duration');
     const [beats,phrase]=await Promise.all([pcm(p,'pulse'),pcm(p,'phrase')]);
     const audible=[],silent=[];
     for(let n=0;n<12;n+=3){
      const w=n*tick,e=signal(beats,w+3,w+23);
      if(n%div===0){ok(e>.005,'missing actual unit downbeat');audible.push([w,e]);}
      else{ok(e===0,'invented accent where the selected unit has no pulse');silent.push(w);}
     }
     // Verify the synthetic phrase really uses the written clock, not just shifted pulse marks.
     const moment=p.events.find(e=>e.voice==='phrase'&&e.atMs>tick*2);
     ok(moment&&signal(phrase,moment.atMs+4,moment.atMs+13)>.005,'actual nonclick phrase energy');
     result.push({unit,bpm,eighthMs:tick,ms:p.durationMs,audible,silent,notes:p.events.filter(e=>e.voice==='phrase').length});
    }
    const score=p=>p.events.filter(e=>e.voice==='phrase').map(e=>e.midi);
    ok(JSON.stringify(score(plans[0]))===JSON.stringify(score(plans[1])),'fixed original rhythm sample pitch identity');
    across[study]=result;
   }
   return across;
  });
  console.log(JSON.stringify({engine,version:b.version(),result,realPerformanceTempoInferred:false}));
 }finally{if(b)await b.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
