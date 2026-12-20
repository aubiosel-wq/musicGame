/* M340 locked literal organ routing oracle; true vs heard-equivalent false registration. */
const assert=require('node:assert/strict');
const {launchAndServe}=require('./organ-stop-coupler-runner.cjs');
(async()=>{
 const run=await launchAndServe();
 try{
  await run.page.goto(run.url+'/');
  // This callback runs in an actual browser. All expected audio ledgers below are independent.
  const report=await run.page.evaluate(async ({filter})=>{
   const m=await import('/src/organ-stop-coupler-model.js');
   const a=await import('/src/organ-stop-coupler-audio.js');
   const C=window.OfflineAudioContext??window.webkitOfflineAudioContext,R=48000,delay=4800;
   if(!C)throw Error('Browser lacks native OfflineAudioContext');
   const require=(condition,msg)=>{if(!condition)throw Error(msg);};
   const peak=(a,first,last)=>{let x=0;for(let i=first;i<last;i++)x=Math.max(x,Math.abs(a[i]));return x;};
   const trials={
    guide:{duration:2080,probe:'s4',witness:72,link:'sg',falseStop:'g4',loStop:'g8',root:'great',other:'swell',
     rows:[['k1',60,72,80,720],['k2',62,74,1040,1680]], sentinel:['k3',77,560,1200]},
    held:{duration:2440,probe:'g8',witness:48,link:'gp',falseStop:'p8',loStop:'p16',root:'pedal',other:'great',
     rows:[['k1',36,48,80,840],['k2',31,43,1220,1980]], sentinel:['k3',64,650,1410]}
   };
   const er=[],checked=[],boundary={},sums={contexts:0,samples:0};
   const remembered=new Map();let validity;
   for(const [id,t] of Object.entries(trials)){
    require(!!m.getStudy(id),'Unknown M340 case '+id);
    for(const variant of ['routed','local-foil']){
     const good=variant==='routed';
     // Only model ingress here, never derive oracle events from model/audition output.
     let draft=m.emptyDraft(id);
     for(const stop of [t.loStop,t.probe,...(good?[]:[t.falseStop])])
      draft=m.update(id,draft,{type:'stop',id:stop,value:true});
     if(good)draft=m.update(id,draft,{type:'coupler',id:t.link,value:true});
     draft=m.update(id,draft,{type:'probe',value:t.probe});
     for(const [scope,hasSentinel,hasHigh] of [['mix',true,true],['target',false,true],['isolated',false,!good]]){
      const label=[id,variant,scope].join('/');
      if(filter&&!label.includes(filter))continue;
      const N=t.duration*48,e=[];
      for(const [key,low,high,start,end] of t.rows){
       e.push({key,stop:t.loStop,division:t.root,midi:low,start,end});
       if(hasHigh)e.push({key,stop:good?t.probe:t.falseStop,division:good?t.other:t.root,midi:high,start,end});
      }
      if(hasSentinel){const [key,midi,start,end]=t.sentinel;e.push({key,stop:t.probe,division:t.other,midi,start,end});}
      const p=m.auditionPlan(id,draft,scope);
      require(p?.durationMs===t.duration&&p.events?.length===e.length,label+' mismatched duration or ledger length');
      validity??=p;
      const direct=a.renderOrganCouplerSamples(p),native=new C(1,N+2*delay,R);
      require(direct instanceof Float32Array&&direct.length===N,label+' direct output missing or wrongly sized');
      const wave=new Float64Array(N);
      const sort=xs=>[...xs].sort((x,y)=>x.start-y.start||x.midi-y.midi);
      const ex=sort(e);
      const got=sort(p.events.map(x=>({...x,start:x.atMs??x.startMs,end:x.endMs,stop:x.stopId??x.stop})));
      for(let j=0;j<ex.length;j++){
       const expected=ex[j],actual=got[j],{midi,start,end}=expected,hz=440*2**((midi-69)/12),S=start*48,E=end*48;
       require(actual.midi===midi&&actual.start===start&&actual.end===end&&actual.stop===expected.stop&&actual.division===expected.division&&actual.keys?.length===1&&actual.keys[0]===expected.key,
        label+' unexpected event: '+JSON.stringify({expected,actual}));
       if('startSample' in actual)require(actual.startSample===S&&actual.endSample===E,label+' event sample time mismatch');
       require(actual.gain===.08&&actual.attackMs===20&&actual.releaseMs===30&&actual.wave==='sine'&&Math.abs(actual.hz-hz)<1e-9,label+' event envelope or frequency mismatch');
       for(let i=S;i<E;i++)wave[i]+=.08*Math.min((i-S)/960,(E-1-i)/1440,1)*Math.sin(2*Math.PI*hz*(i-S)/R);
      }
      const h=a.scheduleOrganCouplerSamples(native,p,{origin:delay/R,destination:native.destination});
      require(h?.origin===delay/R&&h.durationSamples===N,label+' not scheduled at required integer native offset');
      const pcm=(await native.startRendering()).getChannelData(0);
      const pre=peak(pcm,0,delay),post=peak(pcm,delay+N,pcm.length);
      let math=0,r=0,at=0,first=null,last=null;
      for(let j=0;j<N;j++){
       const d=Math.abs(pcm[delay+j]-wave[j]),dm=Math.abs(direct[j]-wave[j]);
       require(Number.isFinite(d)&&Number.isFinite(dm),label+' non-finite sample '+j);
       if(d>r){r=d;at=j;}
       if(d>2e-5){first??=j;last=j;}
       if(dm>math)math=dm;
      }
      const record={label,r,math,pre,post,at};
      sums.contexts++;sums.samples+=N;
      if(!(r<=2e-5&&math<=3e-8&&pre<=1e-7&&post<=1e-7)){
       Object.assign(record,{first,last,expected:wave[at],actual:pcm[at+delay]});er.push(label+' native or independent-wave gate');
      }
      if(!filter){
       const different=label.replace('/local-foil/','/routed/');
       if(good)remembered.set(different,{pcm,direct});
       else{
        const control=remembered.get(different);let delta=0,peakInside=0,peakOutside=0,mathDelta=0;
        const wins=t.rows.map(([,l,u,s,e])=>[s*48,e*48]);
        for(let j=0;j<N;j++){
         const v=Math.abs(pcm[j+delay]-control.pcm[j+delay]);delta=Math.max(delta,v);
         mathDelta=Math.max(mathDelta,Math.abs(direct[j]-control.direct[j]));
         if(wins.some(([s,e])=>s<=j&&j<e))peakInside=Math.max(peakInside,v);else peakOutside=Math.max(peakOutside,v);
        }
        boundary[label]={delta,peakInside,peakOutside,mathDelta};
        if(scope==='isolated'?!(peakInside>.075&&peakOutside<1e-7):(delta>2e-5||mathDelta!==0))
         er.push(label+' heard-equivalence / isolated distinction violated');
       }
      }
      checked.push(record);
     }
    }
   }
   require(sums.contexts>0,'No matching plans');
   // Separate event-level anti-foils: no transitive chain and no doubled physical pipe.
   const key=(id,division,midi,start,end)=>({id,division,midi,start,end});
   const eventRows=xs=>xs.events.map(e=>[e.stopId,e.keys,e.midi,e.atMs,e.endMs]);
   const exact=(actual,expected,msg)=>require(JSON.stringify(actual)===JSON.stringify(expected),msg+': '+JSON.stringify(actual));
   const set=(id,stops,links)=>{
    let d=m.emptyDraft(id);
    for(const x of stops)d=m.update(id,d,{type:'stop',id:x,value:true});
    for(const x of links)d=m.update(id,d,{type:'coupler',id:x,value:true});
    return d;
   };
   const gd=set('guide',['s4'],['sg']);
   exact(eventRows(m.routeKeys('guide',gd,[key('s','swell',60,0,3),key('g','great',60,2,5)])),
     [['s4',['g','s'],72,80,880]],'strictly overlapping keys reattack or double one physical pipe');
   exact(eventRows(m.routeKeys('guide',gd,[key('s','swell',60,0,2),key('g','great',60,2,5)])),
     [['s4',['s'],72,80,400],['s4',['g'],72,400,880]],'adjacent key events incorrectly merged');
   const hh=set('held',['s4'],['sg','gp']);
   exact(eventRows(m.auditionPlan('held',hh,'target')),[],'coupler path improperly cascades through two divisions');
   const directLink=m.update('held',hh,{type:'coupler',id:'sp',value:true});
   exact(eventRows(m.auditionPlan('held',directLink,'target')),[['s4',['k1'],60,80,840],['s4',['k2'],55,1220,1980]],
    'explicit one-hop Swell-to-Pedal does not preserve stop-relative pitch');
   const reversed={...validity,events:[{...validity.events[0],endMs:validity.events[0].atMs},...validity.events.slice(1)]};
   const overrun={...validity,events:[{...validity.events[0],endMs:validity.durationMs+1},...validity.events.slice(1)]};
   for(const bad of [reversed,overrun])
    if(a.renderOrganCouplerSamples(bad)!==null||a.scheduleOrganCouplerSamples(new C(1,delay,R),bad,{origin:0})!==null)
     er.push('Malformed zero-length or overrun event accepted');

   return {filter,counts:sums,records:checked,boundary,errors:er};
  },{filter:process.env.QA_MATCH??''});
  console.log(JSON.stringify({browser:run.engine,version:run.browser.version(),...report},null,2));
  if(!report.filter){assert.equal(report.counts.contexts,12);assert.equal(report.counts.samples,1301760);}
  assert.deepEqual(report.errors,[]);
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
