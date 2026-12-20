/* M344: literal sample oracle independent of the production music model. */
const A=require('node:assert/strict');
const {open}=require('./m344-hemiola-runner.cjs');

(async()=>{
 const run=await open({pcm:true});
 try{
  const page=await run.browser.newPage();
  // A known static, same-origin file avoids loading other lesson scripts.
  await page.goto(run.origin+'/assets/overtone.svg');
  const q=await page.evaluate(async()=>{
   const model=await import('/src/hemiola-bridge-model.js');
   const audio=await import('/src/hemiola-bridge-audio.js');
   const rate=48000,framesMs=48,lead=2880,tail=3840,planMs=2080,n=planMs*framesMs;
   const C=window.OfflineAudioContext??window.webkitOfflineAudioContext;
   const demand=(ok,m)=>{if(!ok)throw Error(m);};
   const equal=(a,b,m)=>demand(JSON.stringify(a)===JSON.stringify(b),m+' observed '+JSON.stringify(a)+' expected '+JSON.stringify(b));
   demand(typeof C==='function','native OfflineAudioContext unavailable');
   const spec={
    guide:{first:1,tick:250,body:155,midi:[62,65,64,67,65,64,62,60],a:[1,3,5],b:[1,4,6],good:'a',shifted:'b'},
    transfer:{first:-1,tick:200,body:125,midi:[64,65,67,69,66,74,71,69,67,66],a:[1,2,5],b:[1,3,5],good:'b',shifted:'a'}
   };
   const maximum=(xs,l=0,r=xs.length)=>{
    let max=0;for(let i=l;i<r;i++)max=Math.max(max,Math.abs(xs[i]));return max;
   };
   const unwrapped=(beat)=>beat>0?[1+Math.floor((beat-1)/3),1+((beat-1)%3)]:[0,beat+3];
   function edit(id,marks){
    let draft=model.emptyDraft(id);
    for(const mark of marks)draft=model.update(id,draft,{type:'toggleMark',value:mark});
    return draft;
   }
   let witness=0,numberOfSamples=0,unaffectedPairedSpans=0;
   const records=[],paired={};
   for(const [id,k] of Object.entries(spec)){
    const enumerated=[
      ['score',[1,4],undefined],['a',k.a,undefined],['b',k.b,undefined],
      ['draft-correct',[1,3,5],edit(id,[1,3,5])],['draft-shifted',k[k.shifted],edit(id,k[k.shifted])],
      ['draft-empty',[],model.emptyDraft(id)]
    ];
    for(const [label,marks,draft] of enumerated){
     const name=id+'/'+label,source=label.startsWith('draft')?'draft':label;
     const events=k.midi.map((pitch,j)=>{
      const beat=k.first+j,atMs=80+j*k.tick,endMs=atMs+k.body,[bar,barBeat]=unwrapped(beat);
      const accent=beat===7||marks.includes(beat);
      return {id:'tone-'+beat,role:beat<1?'pickup':beat>6?'return':'study',beat,bar,barBeat,pitch,accent,atMs,endMs,
       startSample:atMs*framesMs,endSample:endMs*framesMs,hz:440*Math.pow(2,(pitch-69)/12),
       gain:accent?.18:.07,attackMs:7,releaseMs:24,wave:'sine'};
     });
     const plan=draft?model.auditionPlan(id,source,draft):model.auditionPlan(id,source);
     demand(plan,name+' did not construct a plan');
     equal([plan.caseId,plan.source,plan.tickMs,plan.sampleRate,plan.durationMs,plan.durationSamples],[id,source,k.tick,rate,planMs,n],name+' metadata');
     equal(plan.events.length,events.length,name+' event count');
     for(let ei=0;ei<events.length;ei++){
      const expected=events[ei];
      for(const key of Object.keys(expected)){
       const got=plan.events[ei][key],want=expected[key];
       demand(key==='hz'?Math.abs(got-want)<1e-10:got===want,name+' event '+ei+' '+key+' observed '+got+' expected '+want);
      }
     }
     const independent=new Float64Array(n);
     const attack=336,release=1152;
     for(const e of events){
      const length=e.endSample-e.startSample;
      for(let t=0;t<length;t++){
       const level=Math.min(1,t/attack,(length-1-t)/release);
       independent[e.startSample+t]=e.gain*level*Math.sin((2*Math.PI/rate)*e.hz*t);
      }
     }
     const direct=audio.renderHemiolaBridgeSamples(plan);
     demand(direct instanceof Float32Array&&direct.length===n,name+' invalid production PCM size/type');
     const context=new C(1,lead+n+tail,rate);
     const handle=audio.scheduleHemiolaBridgeSamples(context,plan,{origin:lead/rate,destination:context.destination});
     demand(handle&&handle.origin===lead/rate&&handle.durationSamples===n,name+' wrong scheduled origin or duration');
     const native=(await context.startRendering()).getChannelData(0);
     const before=maximum(native,0,lead),after=maximum(native,lead+n,native.length);
     demand(before<=1e-7&&after<=1e-7,name+' leaked signal outside plan');
     let maxDirect=0,maxNative=0;
     for(let i=0;i<n;i++){
      const d=Math.abs(direct[i]-independent[i]),r=Math.abs(native[lead+i]-independent[i]);
      demand(Number.isFinite(d)&&Number.isFinite(r),name+' non-finite sample '+i);
      maxDirect=Math.max(maxDirect,d);maxNative=Math.max(maxNative,r);
     }
     demand(maxDirect<2e-8&&maxNative<2e-5,name+' raw PCM disagreed with authored sine clock: '+maxDirect+' / '+maxNative);
     const intervalPeaks=[];
     for(const e of events){
      const inBody=maximum(native,lead+e.startSample+12*48,lead+e.endSample-35*48);
      const beforeOnset=maximum(native,lead+e.startSample-10*48,lead+e.startSample);
      demand(inBody>=e.gain*.995&&inBody<=e.gain*1.005&&beforeOnset<1e-7,name+' wrong attack or gain at source beat '+e.beat);
      intervalPeaks.push([e.beat,e.atMs,inBody]);witness++;
     }
     const following=events.filter(e=>e.beat>=7);
     equal(following.map(e=>[e.beat,e.role,e.bar,e.barBeat,e.accent]),[[7,'return',3,1,true],[8,'return',3,2,false]],name+' following downbeat proof');
     demand(following[0].atMs-following[1].atMs===-k.tick,name+' return beat and distractor must not share onset');
     paired[id]??={};paired[id][label]={raw:native.slice(lead,lead+n),events};
     records.push({name,events:events.length,maxDirect,maxNative,before,after,intervalPeaks});
     numberOfSamples+=n;
    }
   }
   // Independently compare untouched score timing/notes and normalized waveforms
   // between versions. Any relabeling of the count-only foil cannot satisfy this.
   for(const [id,k] of Object.entries(spec)){
    const cur=paired[id],a=cur.score,b=cur[k.good],f=cur[k.shifted];
    const signatures=version=>version.events.map(({beat,pitch,atMs,endMs})=>[beat,pitch,atMs,endMs]);
    equal(signatures(a),signatures(b),id+' same pitches and timing in true regrouping');
    equal(signatures(b),signatures(f),id+' same pitches and timing in same-count foil');
    const actualMarks=version=>version.events.filter(e=>e.role==='study'&&e.accent).map(e=>e.beat);
    equal(actualMarks(b),[1,3,5],id+' correct cross-bar start locations');
    equal(actualMarks(f),k[k.shifted],id+' position-not-count foil');
    demand(actualMarks(f).length===actualMarks(b).length,id+' foil differs in count');
    for(let j=0;j<a.events.length;j++){
     const e=a.events[j],eB=b.events[j],eF=f.events[j];
     for(let i=e.startSample;i<e.endSample;i++){
      demand(Math.abs(a.raw[i]/e.gain-b.raw[i]/eB.gain)<4e-7&&Math.abs(a.raw[i]/e.gain-f.raw[i]/eF.gain)<4e-7,id+' waveform changed beyond accent gain');
     }
     if(e.gain===eB.gain&&e.gain===eF.gain){
      for(let i=e.startSample;i<e.endSample;i++)demand(a.raw[i]===b.raw[i]&&a.raw[i]===f.raw[i],id+' unchanged note samples are not identical');
      unaffectedPairedSpans++;
     }
    }
    for(const [draft,ref] of [['draft-correct',b],['draft-shifted',f]]){
     for(let i=0;i<n;i++)demand(cur[draft].raw[i]===ref.raw[i],id+' edited '+draft+' does not synthesize exactly its preview');
    }
   }
   return {sampleRate:rate,plans:records.length,numberOfSamples,witness,unaffectedPairedSpans,records,userAgent:navigator.userAgent};
  });
  A.equal(q.plans,12);A.equal(q.numberOfSamples,1198080);A.equal(q.witness,108);
  console.log(JSON.stringify({engine:run.engine,version:run.browser.version(),...q},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
