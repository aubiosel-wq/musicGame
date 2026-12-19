'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7051);
const origin='http://127.0.0.1:'+port;
const cases=[
 {id:'guide',chosen:[[5,3,43],[10,4,48]],start:1440,end:4320,good:36,demo:38,shadow:40,
  editable:[[2340,2880,43],[3240,3960,48]],earlyDemo:[[360,720,55],[900,1080,57]],lateWindow:[2940,3020],shortWindow:[3500,3800]},
 {id:'transfer',chosen:[[4,2,45],[8,3,43]],start:1350,end:4050,good:30,demo:32,shadow:34,
  editable:[[2250,2700,45],[3150,3825,43]],earlyDemo:[[225,675,53],[900,1125,55]],lateWindow:[2780,2870],shortWindow:[3450,3700]},
];
(async()=>{
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<130;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;
   if(i===129)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const p=await b.newPage(),errors=[],external=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort();});
  await p.goto(origin+'/pop-band-rehearsal.html');
  const result=await p.evaluate(async cases=>{
   const m=await import('/src/pop-band-rehearsal-model.js'),audio=await import('/src/pop-band-rehearsal-audio.js');
   const sr=48000,lead=115,at=ms=>Math.round((ms+lead)*48);
   async function render(plan){
    const c=new OfflineAudioContext(2,Math.ceil((plan.durationMs+200)*48),sr);
    const native=window.AudioContext,ledger=[];
    window.AudioContext=class {
     state='running';currentTime=0;destination=c.destination;
     addEventListener(){}
     createGain(){return c.createGain();}
     createStereoPanner(){return c.createStereoPanner();}
     createOscillator(){
      const o=c.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o);let item;
      o.start=t=>{item={at:Math.round(t*sr),hz:o.frequency.value,shape:o.type};ledger.push(item);start(t);};
      o.stop=t=>{if(item)item.end=Math.round(t*sr);stop(t);};return o;
     }
    };
    try{if(!await audio.createBandLessonTransport().start(plan))throw Error('native offline schedule missing');}
    finally{window.AudioContext=native;}
    const buf=await c.startRendering();
    return {ledger,left:buf.getChannelData(0),right:buf.getChannelData(1),rate:buf.sampleRate};
   }
   function energy(range,fn){
    const start=at(range[0]),end=at(range[1]);let square=0,peak=0;
    for(let i=start;i<end;i++){
     const [v,w]=fn(i);square+=v*v+w*w;peak=Math.max(peak,Math.abs(v),Math.abs(w));
    }
    return {start,end,peak,rms:Math.sqrt(square/(2*(end-start)))};
   }
   function make(id,rows,mode){
    let d=m.emptyDraft(id);
    rows.forEach(([onset,duration,pitch],i)=>{
     for(const [type,value] of Object.entries({onset,duration,pitch}))d=m.update(id,d,{type,index:i,value});
    });
    return m.update(id,d,{type:'mode',value:mode});
   }
   const out=[];
   for(const c of cases){
    const late=c.chosen.map(x=>x.slice()),short=c.chosen.map(x=>x.slice());
    late[0][1]++;short[1][1]=1;
    const drafts=[
     make(c.id,c.chosen,'count-in'),make(c.id,c.chosen,'demo'),make(c.id,c.chosen,'shadow'),
     make(c.id,late,'count-in'),make(c.id,short,'count-in'),
    ];
    const plans=drafts.map(d=>m.auditionPlan(c.id,d,'mix')), shadowOnly={...plans[2],events:plans[2].events.filter(x=>x.role==='teacher-shadow')};
    const [count,demo,shadow,lateRender,shortRender,coach]=await Promise.all([...plans,shadowOnly].map(render));
    const early=energy([0,c.start],i=>[demo.left[i]-count.left[i],demo.right[i]-count.right[i]]);
    const demoBody=energy([c.start,c.end],i=>[demo.left[i]-count.left[i],demo.right[i]-count.right[i]]);
    const coachBody=energy([c.start,c.end],i=>[shadow.left[i]-count.left[i],shadow.right[i]-count.right[i]]);
    const coachSplit=energy([c.start,c.end],i=>[shadow.left[i]-count.left[i]-coach.left[i],shadow.right[i]-count.right[i]-coach.right[i]]);
    const shadowBefore=energy([0,c.start],i=>[shadow.left[i]-count.left[i],shadow.right[i]-count.right[i]]);
    const lateGap=energy(c.lateWindow,i=>[lateRender.left[i]-count.left[i],lateRender.right[i]-count.right[i]]);
    const shortGap=energy(c.shortWindow,i=>[count.left[i]-shortRender.left[i],count.right[i]-shortRender.right[i]]);
    const timeline=plans[0].events.map(e=>[e.id,e.role,e.atMs,e.endMs,e.midi,e.voice]);
    const demoEvents=plans[1].events.filter(e=>e.role==='teacher-demo').map(e=>[e.atMs,e.endMs,e.midi]);
    const slots=timeline.filter(e=>e[0]==='pickup'||e[0]==='response').map(e=>e.slice(2,5));
    out.push({id:c.id,early,demoBody,coachBody,coachSplit,shadowBefore,lateGap,shortGap,
     origin:plans[0].learnerStartMs,end:plans[0].durationMs,timeline,slots,demoEvents,
     counts:[count.ledger.length,demo.ledger.length,shadow.ledger.length,coach.ledger.length],
     ledger:count.ledger,sampleRate:count.rate,grades:drafts.map(d=>m.grade(c.id,d))});
   }
   return out;
  },cases);
  for(const [i,res] of result.entries()){
   const c=cases[i];A.equal(res.sampleRate,48000);A.deepEqual([res.origin,res.end],[c.start,c.end]);
   A.deepEqual(res.counts,[c.good,c.demo,c.shadow,4]);A.deepEqual(res.slots,c.editable);A.deepEqual(res.demoEvents,c.earlyDemo);
   A.ok(res.early.peak>.01,'separate actual teacher demonstration before target');
   A.ok(res.demoBody.peak<1e-7,'earlier demo must leave actual target mix unchanged');
   A.ok(res.shadowBefore.peak<1e-7,'synchronized teacher should not sound before the learner');
   A.ok(res.coachBody.peak>.01,'real coach audio missing from the evidence window');
   A.ok(res.coachSplit.rms/res.coachBody.rms<.002,JSON.stringify({i,split:res.coachSplit,body:res.coachBody}));
   A.ok(res.lateGap.peak>.01&&res.shortGap.peak>.01,JSON.stringify({i,late:res.lateGap,short:res.shortGap}));
   A.deepEqual(res.grades.map(s=>s.passed),[true,true,false,false,false]);
   A.ok(res.grades[2].setup&&res.grades[2].window&&res.grades[2].release&&res.grades[2].pitch&&!res.grades[2].independent);
   for(const [j,e] of res.timeline.entries()){
    const n=res.ledger[j];
    A.equal(n.at,Math.round((e[2]+115)*48));A.equal(n.end,Math.round((e[3]+115)*48));
    A.ok(Math.abs(n.hz-440*2**((e[4]-69)/12))<1e-3);
   }
  }
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  console.log(JSON.stringify({engine,version:b.version(),result,actualOfflineNativePcm:true,physicalVerified:false}));
 }finally{await b?.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
