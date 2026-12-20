/* M341 native browser PCM check, with literal independently computed authored grid. */
const A=require('node:assert/strict');
const {open}=require('./m341-gong-cycle-runner.cjs');
(async()=>{
 const run=await open({pcm:true});
 try{
  const page=await run.browser.newPage();
  await page.goto(run.url+'/');
  const report=await page.evaluate(async ({filter})=>{
   const model=await import('/src/javanese-gong-cycle-model.js');
   const a=await import('/src/javanese-gong-cycle-audio.js');
   const AC=window.OfflineAudioContext??window.webkitOfflineAudioContext;
   const R=48000,lead=4800;
   if(!AC)throw Error('Native OfflineAudioContext unavailable');
   const need=(x,m)=>{if(!x)throw Error(m);};
   const peak=(x,l,r)=>{let n=0;for(let j=l;j<r;j++)n=Math.max(n,Math.abs(x[j]));return n;};
   const exact=(x,y,m)=>need(JSON.stringify(x)===JSON.stringify(y),m+': '+JSON.stringify(x)+' expected '+JSON.stringify(y));
   const lock={
    guide:{beats:16,tick:200,good:'a',interior:8,common:[4,12],fullDuration:3400,returnDuration:3920,pause:[1280,2000,6,8]},
    transfer:{beats:32,tick:150,good:'b',interior:24,common:[8,16],fullDuration:5000,returnDuration:5450,pause:[3080,3980,20,24]}
   };
   const voices={pulse:[392,.028,44,5,16],marker:[660,.1,116,7,34],gong:[147,.12,148,12,62]};
   let done=0,samples=0,validation;
   const errors=[],records=[],paired=new Map();
   for(const [id,k] of Object.entries(lock)){
    for(const version of ['a','b'])for(const scope of ['full','return']){
     const name=[id,version,scope].join('/');
     if(filter&&!name.includes(filter))continue;
     const carried=scope==='return',D=carried?k.returnDuration:k.fullDuration,N=D*48;
     const [holdFrom,holdUntil,lastHeard,resume]=k.pause;
     const trueVersion=version===k.good,closeBeat=trueVersion?k.beats:k.interior;
     const markers=[...k.common,trueVersion?k.interior:k.beats];
     const when=b=>carried&&b>=resume?holdUntil+(b-resume)*k.tick:80+(b-1)*k.tick;
     const e=[];
     for(let beat=1;beat<=k.beats;beat++){
      if(carried&&beat>lastHeard&&beat<resume)continue;
      const at=when(beat);
      for(const type of ['pulse',...(closeBeat===beat?['gong']:markers.includes(beat)?['marker']:[])]){
       const [hz,gain,length,attack,release]=voices[type];
       e.push({id:type+'-'+beat,role:type,beat,atMs:at,endMs:at+length,startSample:at*48,endSample:(at+length)*48,hz,gain,attackMs:attack,releaseMs:release,wave:'sine'});
      }
     }
     const p=model.auditionPlan(id,version,scope);
     validation??=p;
     need(p?.caseId===id&&p.version===version&&p.scope===scope&&p.beats===k.beats&&p.tickMs===k.tick&&p.durationMs===D&&p.durationSamples===N,name+' plan metadata');
     if(carried){
      const q=p.pause;
      exact(q&&[q.startMs,q.endMs,q.lastHeardBeat,q.resumeBeat],k.pause,name+' pause bounds/source-beat mapping');
     }else need(p.pause===null,name+' full plan has non-null pause');
     for(let j=0;j<e.length;j++)exact(Object.values(Object.fromEntries(Object.keys(e[j]).map(x=>[x,p.events?.[j]?.[x]]))),Object.values(e[j]),name+' event #'+j);
     need(p.events.length===e.length,name+' unexpected trailing output event');
     const ref=new Float64Array(N);
     for(const v of e){
      const dur=v.endSample-v.startSample;
      for(let j=0;j<dur;j++)ref[v.startSample+j]+=v.gain*Math.min(j/(v.attackMs*48),(dur-1-j)/(v.releaseMs*48),1)*Math.sin(2*Math.PI*v.hz*j/R);
     }
     const produced=a.renderJavaneseGongCycleSamples(p);
     need(produced instanceof Float32Array&&produced.length===N,name+' invalid direct PCM');
     const context=new AC(1,N+2*lead,R);
     const handle=a.scheduleJavaneseGongCycleSamples(context,p,{origin:lead/R,destination:context.destination});
     need(handle?.durationSamples===N&&handle.origin===lead/R,name+' wrong sample clock scheduling');
     const actual=(await context.startRendering()).getChannelData(0);
     let m=0,r=0,at=0,first=null,last=null;
     for(let j=0;j<N;j++){
      const math=Math.abs(produced[j]-ref[j]),native=Math.abs(actual[j+lead]-ref[j]);
      need(Number.isFinite(math)&&Number.isFinite(native),name+' non-finite sample '+j);
      m=Math.max(m,math);
      if(native>r){r=native;at=j;}
      if(native>2e-5){first??=j;last=j;}
     }
     const pre=peak(actual,0,lead),tail=peak(actual,lead+N,actual.length);
     if(!(r<=2e-5&&m<=3e-8&&pre<=1e-7&&tail<=1e-7))errors.push(name+' absolute aligned native/mathematical PCM failed');
     const gap=carried?peak(actual,lead+holdFrom*48,lead+holdUntil*48):null;
     if(carried&&!(gap<=1e-7))errors.push(name+' sounded during the withheld interval');
     if(carried&&!(peak(actual,lead+holdUntil*48,lead+(holdUntil+40)*48)>.02))
      errors.push(name+' did not resume on the actual keep/source beat');
     const next=when(k.beats)+k.tick,projected=peak(actual,lead+next*48,lead+N);
     if(!(projected<=1e-7))errors.push(name+' projected next downbeat sounded or last event was displaced');
     // Matched narrow windows avoid the 44 ms subpulse; compare actual structural role
     // at the terminal and subdivision against independent 147/660 Hz witnesses.
     function measured(beat,hz){
      let energy=0,dot=0;
      const at=lead+when(beat)*48;
      for(let q=48*48;q<78*48;q++){
       const x=Math.sin(2*Math.PI*hz*q/R);energy+=x*x;dot+=x*actual[at+q];
      }
      return Math.abs(dot/energy);
     }
     const witness=[];
     for(const beat of [k.common[0],k.interior,k.beats]){
      const structure=beat===closeBeat?'gong':'marker';
      const gong=measured(beat,147),marker=measured(beat,660);
      witness.push({beat,structure,gong,marker});
      if(structure==='gong'?!(gong>.115&&marker<.015):!(marker>.095&&gong<.015))
       errors.push(name+' native sample window does not support '+structure+' on source beat '+beat);
     }
     const match={events:e.length,marker:e.filter(x=>x.role==='marker').length,gong:e.filter(x=>x.role==='gong').length,duration:D};
     const key=id+'/'+scope;
     if(paired.has(key))exact(match,paired.get(key),name+' foil must match event counts/duration');else paired.set(key,match);
     records.push({name,m,r,at,first,last,pre,tail,gap,projected,next,witness,...match});
     done++;samples+=N;
    }
   }
   need(done>0,'No plan matched the filter');
   if(validation){
    const q={...validation,events:[{...validation.events[0],startSample:validation.events[0].startSample+1},...validation.events.slice(1)]};
    if(a.renderJavaneseGongCycleSamples(q)!==null||a.scheduleJavaneseGongCycleSamples(new AC(1,4800,R),q,{origin:0})!==null)
     errors.push('Inconsistent sample coordinates accepted');
   }
   return {filter,done,samples,R,primingSamples:lead,records,errors,userAgent:navigator.userAgent};
  },{filter:process.env.QA_MATCH??''});
  console.log(JSON.stringify({engine:run.engine,version:run.browser.version(),...report},null,2));
  if(!report.filter){A.equal(report.done,8);A.equal(report.samples,1705920);}
  A.deepEqual(report.errors,[]);
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
