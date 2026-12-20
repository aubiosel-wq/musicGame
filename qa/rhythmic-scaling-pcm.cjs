/* M347 timing/reference and emitted 48 kHz PCM, Linux Chromium / WPE (not device audio). */
const A=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {existsSync}=require('node:fs');
const {resolve,join}=require('node:path');
const source={
 guide:{meter:'4/4',stepMs:220,notes:[60,null,64,67,62],base:[2,1,1,2,2],scaled:[4,2,2,4,4],foil:[4,1,3,4,4],tempoStep:440},
 transfer:{meter:'3/4',stepMs:185,notes:[62,69,null,65,64],base:[2,4,2,2,2],scaled:[1,2,1,1,1],foil:[1,1,2,1,1],tempoStep:92.5}
};
const rate=48000;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function open(){
 const engine=process.env.QA_BROWSER??'chromium';
 A.ok(['chromium','webkit'].includes(engine),'use Chromium or WebKit');
 const cwd=resolve(__dirname,'..');
 const cache=process.env.PLAYWRIGHT_BROWSERS_PATH??resolve(cwd,'../recovered-browsers');
 const known=join(cache,engine==='webkit'?'webkit-2336/pw_run.sh':'chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell');
 if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(cache))process.env.PLAYWRIGHT_BROWSERS_PATH=cache;
 const port=Number(process.env.QA_PORT??(7001+process.pid%550));
 A.ok(Number.isInteger(port)&&port>=1025&&port<=65535,'invalid fixture port');
 const origin='http://127.0.0.1:'+port;
 let stdout='', serverError='',browser;
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',b=>{stdout+=b;});server.stderr.on('data',b=>{serverError+=b;});
 const close=async()=>{try{await browser?.close();}finally{server.kill();}};
 try{
  for(let i=0;i<100&&!stdout.includes(origin);i++){
   A.equal(server.exitCode,null,'production server exited '+serverError);
   await sleep(40);
  }
  A.ok(stdout.includes(origin),'production server not ready '+serverError);
  for(const route of ['/rhythmic-scaling.html','/src/rhythmic-scaling-model.js','/src/rhythmic-scaling-audio.js']){
   A.equal((await fetch(origin+route,{method:'HEAD'})).status,200,route+' missing from the production entry point');
  }
  browser=await require('playwright')[engine].launch({headless:true,
   executablePath:process.env.BROWSER_EXECUTABLE||(existsSync(known)?known:undefined),
   ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
  return {browser,engine,origin,close};
 }catch(error){await close();throw error;}
}
module.exports={source,rate,open};
if(require.main===module)(async()=>{
 const run=await open();
 try{
  const p=await run.browser.newPage();
  await p.goto(run.origin+'/assets/overtone.svg');
  const result=await p.evaluate(async({spec,rate})=>{
   const {getStudy,emptyDraft,update,grade,auditionPlan}=await import('/src/rhythmic-scaling-model.js');
   const {renderRhythmicScalingSamples,scheduleRhythmicScalingSamples}=await import('/src/rhythmic-scaling-audio.js');
   const Off=window.OfflineAudioContext??window.webkitOfflineAudioContext;
   const ok=(v,msg)=>{if(!v)throw Error(msg);};
   const eq=(x,y,msg)=>ok(JSON.stringify(x)===JSON.stringify(y),msg+': '+JSON.stringify(x)+' != '+JSON.stringify(y));
   const sum=a=>a.reduce((x,y)=>x+y,0);
   const lead=100,tail=100,spm=rate/1000,headPad=rate*.073,trailingPad=rate*.091;
   const peak=(x,l=0,r=x.length)=>{let v=0;for(let i=l;i<r;i++)v=Math.max(v,Math.abs(x[i]));return v;};
   const error=(a,b)=>{ok(a.length===b.length,'PCM length disagrees');let v=0;for(let i=0;i<a.length;i++)v=Math.max(v,Math.abs(a[i]-b[i]));return v;};
   const delta=(a,b)=>{ok(a.length===b.length,'PCM length disagrees');return Float32Array.from(a,(x,i)=>x-b[i]);};
   const signature=events=>events.map(e=>[e.pitch,e.atMs,e.endMs,e.startSample,e.endSample]);
   const loopSignature=events=>events.map(e=>[e.atMs,e.startSample]);
   function oracle(s,steps,clock){
    let elapsed=lead;
    return steps.map((step,i)=>{
     const atMs=elapsed;
     elapsed+=step*clock;
     return [s.notes[i],atMs,elapsed,atMs*spm,elapsed*spm];
    });
   }
   // This oracle is built from the literal five-segment scores and documented
   // digital envelope, not the renderer's event list or a captured recording.
   function independentlySynthesize(n,melody,ticks,meter){
    const x=new Float64Array(n);
    function add(at,end,hz,gain,attackMs,releaseMs){
     const attack=attackMs*spm,release=releaseMs*spm;
     for(let s=at;s<end;s++){
      const i=s-at;
      x[s]+=gain*Math.min(1,i/attack,(end-1-s)/release)*Math.sin(2*Math.PI*hz*i/rate);
     }
    }
    for(const [pitch,,,at,end] of melody)if(pitch!==null)add(at,end,440*Math.pow(2,(pitch-69)/12),.12,8,28);
    ticks.forEach(([,at],i)=>{
     const downbeat=i%(meter==='4/4'?4:3)===0;
     add(at,at+18*spm,downbeat?1560:1080,downbeat?.075:.047,1,14);
    });
    return x;
   }
   const rows=[],controls=[];
   let totalSamples=0;
   for(const [id,s] of Object.entries(spec)){
    const study=getStudy(id);eq(study.meter,s.meter,id+' independent meter');
    eq(study.stepMs,s.stepMs,id+' independent cell length');
    const correctBasis='scale-each-on-fixed-grid';
    function draft(steps,basis=correctBasis){
     let d=emptyDraft(id);
     for(let i=0;i<steps.length;i++)d=update(id,d,{type:'steps',index:i,value:steps[i]});
     return basis?update(id,d,{type:'basis',value:basis}):d;
    }
    const correct=draft(s.scaled),foil=draft(s.foil);
    const all={
     reference:[s.base,s.stepMs,null],
     draft:[s.scaled,s.stepMs,correct],
     foil:[s.foil,s.stepMs,foil],
     'tempo-only':[s.base,s.tempoStep,correct],
    };
    eq(grade(id,correct).passed,true,id+' independently derived full answer');
    eq(grade(id,foil).passed,false,id+' duration moved across note/rest at same total');
    eq(sum(s.scaled),sum(s.foil),id+' total duration of foil');
    const actual={};
    for(const [label,[steps,clock,current]] of Object.entries(all)){
     const tag=id+'/'+label;
     const plan=auditionPlan(id,label==='foil'?'draft':label,current);
     ok(plan,tag+' missing plan');
     const oracleRows=oracle(s,steps,clock),nominal=lead+sum(steps)*clock;
     eq(plan.sampleRate,rate,tag+' rate');
     eq(plan.durationSamples,(nominal+tail)*spm,tag+' total samples');
     const notes=plan.events.filter(e=>e.role==='note');
     const clicks=plan.events.filter(e=>e.role==='click');
     eq(signature(notes),oracleRows.filter(row=>row[0]!==null),tag+' authored pitch/start/end/sample schedule');
     eq(plan.spans.map(x=>[x.pitch,x.atMs,x.endMs]),oracleRows.map(x=>x.slice(0,3)),tag+' authored span/rest schedule');
     const clicksOracle=[];
     for(let j=lead;j<nominal;j+=clock*2)clicksOracle.push([j,j*spm]);
     eq(loopSignature(clicks),clicksOracle,tag+' metronome onset/sample schedule');
     for(let i=0;i<clicks.length;i++){
      const c=clicks[i],accent=i%(s.meter==='4/4'?4:3)===0;
      eq([c.pitch,c.endMs-c.atMs,c.hz,c.gain,c.attackMs,c.releaseMs,c.wave],
         [null,18,accent?1560:1080,accent?.075:.047,1,14,'sine'],tag+' exact click event '+i);
     }
     for(const e of notes){
      ok(Math.abs(e.hz-440*Math.pow(2,(e.pitch-69)/12))<1e-10,tag+' note tuning');
      eq([e.gain,e.attackMs,e.releaseMs,e.wave],[.12,8,28,'sine'],tag+' note timbre and envelope parameters');
     }
     for(const e of plan.events){
      ok(Number.isFinite(e.gain)&&e.gain>0&&e.gain<1,tag+' invalid level');
      ok(Number.isSafeInteger(e.startSample)&&Number.isSafeInteger(e.endSample)&&e.endSample<=plan.durationSamples,tag+' no exact sample boundary');
     }
     const direct=renderRhythmicScalingSamples(plan);
     ok(direct instanceof Float32Array&&direct.length===plan.durationSamples,tag+' raw renderer length/type');
     const off=new Off(1,headPad+direct.length+trailingPad,rate);
     const handle=scheduleRhythmicScalingSamples(off,plan,{origin:headPad/rate,destination:off.destination});
     ok(handle&&handle.origin===headPad/rate&&handle.durationSamples===direct.length,tag+' live graph rejected plan');
     const pcm=(await off.startRendering()).getChannelData(0);
     const sampled=pcm.slice(headPad,headPad+direct.length),nativeError=error(sampled,direct);
     const expected=independentlySynthesize(direct.length,oracleRows,clicksOracle,s.meter);
     const waveError=error(sampled,expected);
     ok(Number.isFinite(waveError)&&waveError<.00002,tag+' native output differs from independent timeline+envelope oracle '+waveError);
     ok([nativeError,peak(pcm,0,headPad),peak(pcm,headPad+direct.length)].every(x=>Number.isFinite(x)&&x<.00002),tag+' native graph differs from raw '+nativeError);
     ok(peak(sampled,0,lead*spm)<1e-7&&peak(sampled,nominal*spm)<1e-7,tag+' did not honor authored lead/tail silence');
     for(const [pitch,, ,at,end] of oracleRows){
      // Ignore isolated metronome attack tails; each span here has at least
      // 185ms, irrespective of the source rate on the tempo-only control.
      const l=Math.ceil(at+.45*(end-at)),r=Math.floor(at+.8*(end-at));
      // Mix may contain a later click. Sample only requested windows outside
      // click buffers, rather than equating rests with mixed-track silence.
      let n=0,max=0;
      for(let i=l;i<r;i++)if(clicks.every(e=>i<e.startSample||i>=e.endSample)){
       n++;max=Math.max(max,Math.abs(sampled[i]));
      }
      ok(n>600,tag+' insufficient independent clean PCM samples for span');
      ok(pitch===null?max<1e-7:max>.025,tag+' unexpected note presence/absence in rest/sustain: '+max);
     }
     actual[label]={notes,clicks,sampled};
     totalSamples+=sampled.length;
     rows.push({id,label,samples:sampled.length,notes:notes.length,clicks:clicks.map(e=>e.atMs),nativeError,waveError});
    }
    eq(signature(actual.draft.notes),signature(actual['tempo-only'].notes),id+' tempo foil must sound the same note boundaries');
    const audible=delta(actual.draft.sampled,actual['tempo-only'].sampled);
    ok(peak(audible)>.02,id+' fixed clock and global tempo are audibly identical');
    const clickUnion=[...actual.draft.clicks,...actual['tempo-only'].clicks];
    for(let i=0;i<audible.length;i++){
     if(clickUnion.every(e=>i<e.startSample||i>=e.endSample))
      ok(Math.abs(audible[i])<2e-6,id+' comparison changes note audio outside click windows at '+i);
    }
    ok(error(actual.draft.sampled,actual.foil.sampled)>.025,id+' same-total wrong draft has identical digital sound');
    if(id==='transfer'){
     const from=655*spm,to=673*spm;
     ok(peak(actual.draft.sampled,from,to)<1e-7&&peak(actual['tempo-only'].sampled,from,to)>.03,
       'transfer identical melody rest must expose a moved metronome click');
    }
    controls.push({id,fixed:loopSignature(actual.draft.clicks),tempoOnly:loopSignature(actual['tempo-only'].clicks),controlDifference:peak(audible)});
   }
   return {sampleRate:rate,totalSamples,rows,controls};
  },{spec:source,rate});
  A.equal(result.rows.length,8);
  A.equal(result.totalSamples,934560);
  A.equal(result.controls.length,2);
  console.log(JSON.stringify({engine:run.engine,browserVersion:run.browser.version(),...result},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
