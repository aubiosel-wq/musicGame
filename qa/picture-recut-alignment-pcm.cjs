/* Independent M339 integer-frame, Float64-oracle and native offline-output gate. */
const assert=require('node:assert/strict');
const {launchAndServe}=require('./picture-recut-alignment-runner.cjs');

(async()=>{
 const run=await launchAndServe();
 try{
  await run.page.goto(run.url+'/');
  const report=await run.page.evaluate(async ({filter,diagnose,guideId,transferId})=>{
   const m=await import('/src/picture-recut-alignment-model.js');
   const a=await import('/src/picture-recut-alignment-audio.js');
   const C=window.OfflineAudioContext??window.webkitOfflineAudioContext,S=48000,lead=4800;
   if(!C)throw Error('No native OfflineAudioContext');
   // M339 curriculum fixture literals: intentionally do not derive any expectations from production code.
   const fixture={
    guide:{id:guideId,fps:24,label:'guide',oldN:120,newN:132,hitIds:['a','b','c'],pitches:[72,76,79],bedMidi:45,seam:60,
     original:{hits:[24,62,106],bed:[36,84]},true:{hits:[24,74,118],bed:[36,96]},
     foil:{hits:[36,74,118],bed:[36,96]},split:{hits:[24,74,118],bed:[36,96]}},
    transfer:{id:transferId,fps:30,label:'transfer',oldN:132,newN:120,hitIds:['a','b','c','d'],pitches:[69,72,76,81],bedMidi:48,seam:48,
     original:{hits:[24,54,70,102],bed:[36,80]},true:{hits:[24,'drop',58,90],bed:[36,68]},
     foil:{hits:[24,48,58,90],bed:[36,68]},split:{hits:[24,'drop',58,90],bed:[36,68]}}
   };
   const check=(x,msg)=>{if(!x)throw Error(msg);};
   const peak=(data,from,to)=>{let p=0;for(let j=from;j<to;j++)p=Math.max(p,Math.abs(data[j]));return p;};
   const checks=[],errors=[],seams={},counts={contexts:0,samples:0};
   let validationPlan;
   for(const f of Object.values(fixture)){
    const L=S/f.fps;
    check(!!m.getStudy(f.id),'Unknown '+f.label+' study key '+f.id);
    for(const variant of ['original','true','foil','split']){
     const v=f[variant],original=variant==='original',split=variant==='split';
     const cut=original?'original':'revised',endFrames=original?f.oldN:f.newN,N=endFrames*L;
     let draft=m.emptyDraft(f.id);
     if(!original){
      for(let j=0;j<f.hitIds.length;j++)draft=m.update(f.id,draft,{type:'cue',cue:f.hitIds[j],value:v.hits[j]});
      for(const [type,value] of [['bedStart',v.bed[0]],['bedEnd',v.bed[1]],['bedJoin',split?'restart':'continuous']])
       draft=m.update(f.id,draft,{type,value});
      const grades=m.grade(f.id,draft);
      check(grades?.passed===(variant==='true'),f.label+'/'+variant+' grade disagrees with locked true-versus-foil fixture');
     }
     for(const scope of ['mix','cues','bed']){
      const key=[f.label,variant,scope].join('/');
      if(filter&&!key.includes(filter))continue;
      const led=[];
      if(scope!=='bed')for(let j=0;j<v.hits.length;j++){
       const start=v.hits[j];
       if(typeof start==='number')led.push({voice:'hit',id:f.hitIds[j],midi:f.pitches[j],start,end:start+3,gain:.12,attack:8,release:28});
      }
      if(scope!=='cues'){
       const bounds=split?[v.bed[0],f.seam,v.bed[1]]:v.bed;
       for(let k=0;k<bounds.length-1;k++){
        led.push({voice:'bed',midi:f.bedMidi,start:bounds[k],end:bounds[k+1],gain:.06,attack:32,release:45});
       }
      }
      const plan=m.auditionPlan(f.id,draft,cut,scope);
      validationPlan??=plan;
      check(plan?.caseId===f.id&&plan.cut===cut&&plan.scope===scope&&plan.fps===f.fps&&plan.totalFrames===endFrames&&
       plan.samplesPerFrame===L&&plan.durationSamples===N&&Math.abs(plan.durationMs-N*1000/S)<1e-9,key+' plan metadata');
      check(plan.events.length===led.length,key+' ledger count');
      const sorted=(arr,frame)=>[...arr].sort((x,y)=>frame(x)-frame(y)||x.voice.localeCompare(y.voice));
      const ex=sorted(led,e=>e.start),got=sorted(plan.events,e=>e.startFrame),p=new Float64Array(N);
      for(let i=0;i<ex.length;i++){
       const v=ex[i],e=got[i],start=v.start*L,end=v.end*L,hz=440*2**((v.midi-69)/12),atk=v.attack*S/1000,rel=v.release*S/1000;
       check(e.voice===v.voice&&e.midi===v.midi&&e.wave==='sine'&&e.startFrame===v.start&&e.endFrame===v.end&&e.startSample===start&&e.endSample===end&&
        Math.abs(e.startMs-start*1000/S)<1e-9&&Math.abs(e.endMs-end*1000/S)<1e-9&&Math.abs(e.hz-hz)<1e-9&&e.gain===v.gain&&e.attackMs===v.attack&&e.releaseMs===v.release&&
        (e.voice!=='hit'||e.id===v.id),key+' ledger event '+JSON.stringify({expected:v,actual:e}));
       for(let j=start;j<end;j++){
        const i=j-start, env=Math.min(i/atk,(end-1-j)/rel,1);
        p[j]+= Math.sin(2*Math.PI*hz*i/S)*env*v.gain;
       }
      }
      const direct=a.renderPictureRecutSamples(plan);
      check(direct instanceof Float32Array&&direct.length===N,key+' direct Float32 shape');
      const native=new C(1,N+2*lead,S);
      const h=a.schedulePictureRecutSamples(native,plan,{origin:lead/S,destination:native.destination});
      check(h?.origin===lead/S&&h.durationSamples===N,key+' schedule result');
      const z=(await native.startRendering()).getChannelData(0);
      let r=0,e=0,at=0,first=null,last=null;
      for(let j=0;j<N;j++){
       const diff=Math.abs(z[j+lead]-p[j]),d=Math.abs(direct[j]-p[j]);
       if(!Number.isFinite(diff)||!Number.isFinite(d))throw Error(key+' nonfinite sample at '+j);
       if(diff>r){r=diff;at=j;}
       if(diff>2e-5){first??=j;last=j;}
       if(d>e)e=d;
      }
      const pre=peak(z,0,lead),post=peak(z,lead+N,z.length);
      counts.contexts++; counts.samples+=N;
      const record={key,r,e,at,pre,post};checks.push(record);
      if(r>2e-5||e>3e-8||pre>1e-7||post>1e-7){
       record.first=first;record.last=last;record.expectedAt=p[at];record.actualAt=z[lead+at];record.sourcePeak=peak(p,0,N);
       if(diagnose){
        // Compare only after a failure. Do not align/repair data accepted by the gate.
        const estimate=positions=>{
         let best={lag:null,rmse:Infinity};
         for(let lag=-256;lag<=256;lag++){
          let rss=0,n=0;
          for(const j of positions){
           if(j+lag<0||j+lag>=N)continue;
           const d=z[lead+j]-p[j+lag];rss+=d*d;n++;
          }
          const rmse=Math.sqrt(rss/n);if(rmse<best.rmse)best={lag,rmse};
         }
         return best;
        };
        record.globalDiagnostic=estimate(Array.from({length:Math.ceil(N/16)},(_,i)=>i*16));
        record.localDiagnostic=[];
        for(let t=Math.max(0,at-1024);t<Math.min(N,at+1024);t+=256)
         record.localDiagnostic.push({start:t,...estimate(Array.from({length:Math.min(256,N-t)},(_,i)=>t+i))});
       }
       errors.push(key+' exact native Float32 / unaligned independent-oracle / preroll and tail gate failed');
      }
      if(scope==='bed'&&(variant==='true'||variant==='split')){
       const at=lead+f.seam*L,p1=peak(z,at-720,at-240),p2=peak(z,at+96,at+480);
       seams[key]=[p1,p2];
       if(split ? !(p1<.023&&p2<.023) : !(p1>.037&&p2>.037))errors.push(key+' seam continuity not demonstrated: '+p1+'/'+p2);
      }
      if(scope==='cues'&&f.label==='transfer'&&(variant==='true'||variant==='foil')){
       const at=lead+f.seam*L,q=peak(z,at+400,at+L);
       seams[key]=[q];
       if(variant==='true' ? !(q<1e-7) : !(q>.112))errors.push(key+' dropped/clamped cue window: '+q);
      }
      if(scope==='cues'&&f.label==='guide'&&(variant==='original'||variant==='true'||variant==='foil')){
       const at=lead+24*L,q=peak(z,at+400,at+L);
       seams[key]=[q];
       if(variant==='foil' ? !(q<1e-7) : !(q>.112))errors.push(key+' retained/over-shifted first cue window: '+q);
      }
     }
    }
   }
   check(counts.contexts>0,'No matching native PCM plans');
   const badFrame={...validationPlan,events:[{...validationPlan.events[0],startSample:validationPlan.events[0].startSample+1},...validationPlan.events.slice(1)]};
   const badDuration={...validationPlan,durationSamples:validationPlan.durationSamples+1};
   for(const [label,bad] of [['startSample',badFrame],['durationSamples',badDuration]]){
    if(a.renderPictureRecutSamples(bad)!==null||a.schedulePictureRecutSamples(new C(1,lead,S),bad,{origin:0})!==null)
     errors.push('Off-grid or inconsistent '+label+' accepted');
   }
   return {nativeRate:S,userAgent:navigator.userAgent,filter:filter||null,counts,checks,seams,errors};
  },{filter:process.env.QA_MATCH??'',diagnose:process.env.QA_DIAGNOSE==='1',
     guideId:process.env.QA_GUIDE_ID??'guide',transferId:process.env.QA_TRANSFER_ID??'transfer'});
  console.log(JSON.stringify({browser:run.engine,version:run.browser.version(),...report},null,2));
  if(!report.filter){
   assert.equal(report.counts.contexts,24,'scope coverage');
   assert.equal(report.counts.samples,5457600,'native output sample coverage');
  }
  assert.deepEqual(report.errors,[]);
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
