'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49294),base='http://127.0.0.1:'+port;
const cases={
 guide:{tick:170,duration:1520,practice:840,diagnostic:[[0,2,60],[3,4,64],[4,6,62],[7,8,65]],
  observed:[[0,1,60],[1,2,60],[3,4,64],[4,5,62],[5,6,62],[7,8,65]],
  exercises:{attack:[[0,2,69],[2,3,69],[3,4,69]],carry:[[0,3,67],[3,4,72]]},
  windows:[[235,245],[915,925]],flat:[60,125,185]},
 transfer:{tick:210,duration:1840,practice:1000,diagnostic:[[0,2,55],[3,5,59],[6,8,57]],
  observed:[[0,3,55],[3,6,59],[6,8,57]],exercises:{release:[[0,1,60],[2,4,62]],carry:[[0,3,67],[3,4,72]]},
  windows:[[55,560,660],[59,1190,1290]]},
};
const F=ms=>4800+48*ms,hz=m=>440*2**((m-69)/12);
const near=(x,y,eps,label)=>a.ok(Math.abs(x-y)<=eps,JSON.stringify({x,y,eps,label}));
(async()=>{
 const staticDir=process.env.QA_STATIC_DIR;
 const server=staticDir
  ?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',resolve(staticDir)],{cwd,stdio:'ignore'})
  :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});
 let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=145)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  const p=await b.newPage();
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  a.equal((await p.goto(base+'/classroom-evidence-lab.html')).status(),200);
  a.equal(await p.locator('#cel-play-fresh').count(),0);
  const data=await p.evaluate(async cases=>{
   const {auditionPlan}=await import('/src/classroom-evidence-lab-model.js');
   const {scheduleClassroomEvidence}=await import('/src/classroom-evidence-lab-audio.js');
   const A=window.OfflineAudioContext||window.webkitOfflineAudioContext,rate=48000,origin=.1;
   const F=t=>4800+48*t,T=t=>Math.round(t*rate),hz=m=>440*2**((m-69)/12);
   async function render(plan){
    if(!plan)throw Error('expected authored study sound');
    const c=new A(1,F(plan.durationMs+100),rate),notes=[];
    const make=c.createOscillator.bind(c);
    c.createOscillator=()=>{
     const n=make(),on=n.start.bind(n),off=n.stop.bind(n),o={};notes.push(o);
     n.start=t=>{o.start=T(t);o.hz=n.frequency.value;o.wave=n.type;return on(t);};
     n.stop=t=>{o.stop=T(t);return off(t);};return n;
    };
    const job=scheduleClassroomEvidence(c,plan,{start:origin});if(!job)throw Error('scheduler did not accept plan');
    const rendered=await c.startRendering(),samples=rendered.getChannelData(0);let max=0,leak=0;
    for(let i=0;i<samples.length;i++){
     const x=Math.abs(samples[i]);max=Math.max(max,x);
     if(notes.every(e=>i<e.start-2||i>=e.stop+2))leak=Math.max(leak,x);
    }
    return {samples,trace:{notes,rate:rendered.sampleRate,max,leak,start:job.start,end:job.end}};
   }
   function sample(x,f,from,to){
    const left=F(from),right=F(to),w=f===null?0:2*Math.PI*f/rate;
    let cc=0,ss=0,cs=0,cy=0,sy=0,rms=0,max=0;
    for(let i=left;i<right;i++){
     const y=x[i],c=Math.cos(w*(i-left)),s=Math.sin(w*(i-left));
     rms+=y*y;max=Math.max(max,Math.abs(y));
     if(f!==null){cc+=c*c;ss+=s*s;cs+=c*s;cy+=c*y;sy+=s*y;}
    }
    const d=cc*ss-cs*cs,amp=d>0?Math.hypot((cy*ss-sy*cs)/d,(sy*cc-cy*cs)/d):null;
    return {rms:Math.sqrt(rms/(right-left)),max,amp};
   }
   const out={};
   for(const [id,s] of Object.entries(cases)){
    const freshContext=new A(1,F(30),rate);
    if(scheduleClassroomEvidence(freshContext,auditionPlan(id,'fresh'),{start:origin})!==null)
     throw Error('Fresh worked answer gained a production audio route');
    const d=await render(auditionPlan(id,'diagnostic')),o=await render(auditionPlan(id,'observed'));
    const exercises={};
    for(const key of Object.keys(s.exercises))exercises[key]=(await render(auditionPlan(id,'exercise',key))).trace;
    const windows=s.windows.map(w=>{
     const [f,u,v]=id==='guide'?[null,...w]:[hz(w[0]),...w.slice(1)];
     return [sample(d.samples,f,u,v),sample(o.samples,f,u,v)];
    });
    const flat=s.flat?[d.samples,o.samples].map(x=>sample(x,hz(s.flat[0]),...s.flat.slice(1))):null;
    out[id]={diagnostic:d.trace,observed:o.trace,exercises,windows,flat};
   }
   return out;
  },cases);
  for(const [id,s] of Object.entries(cases)){
   const r=data[id];
   for(const [tag,notes] of Object.entries({diagnostic:s.diagnostic,observed:s.observed,...s.exercises})){
    const t=r[tag]??r.exercises[tag],ex=Object.hasOwn(s.exercises,tag);
    a.equal(t.rate,48000);a.equal(t.notes.length,notes.length);near(t.start,.1,1e-9,'origin');
    near(t.end,.1+(ex?s.practice:s.duration)/1000,1e-9,id+tag+' end');
    a.ok(t.max<=.101&&t.leak<1e-7);
    for(const [i,[st,en,midi]] of notes.entries()){
     const n=t.notes[i];a.deepEqual([n.start,n.stop,n.wave],[F(80+st*s.tick),F(80+en*s.tick),'sine']);
     near(n.hz,hz(midi),4e-5,tag+' MIDI initialization '+i);
    }
   }
   for(const [d,o] of r.windows){
    if(id==='guide')a.ok(d.rms>.060&&o.rms<d.rms*.65,JSON.stringify({d,o}));
    else {a.ok(d.max<1e-7,JSON.stringify(d));near(o.amp,.10,.001,'held beyond intended release');}
   }
   if(r.flat)r.flat.forEach(x=>near(x.amp,.1,.001,'same pitch and gain when both are sustaining'));
  }
  console.log(JSON.stringify({engine,version:b.version(),serve:staticDir?"static":"source",nativeSampleRate:48000,guideSamePitchExtraAttacks:true,
   heldSpecificReleaseDeficits:true,studyOnlyAudio:true,freshWorkedAnswerNotPlayerAudio:true,noRealLearnerAssessment:true,physical:false,data}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});