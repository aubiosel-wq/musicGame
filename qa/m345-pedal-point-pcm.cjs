/* Independent authored-schedule/DSP oracle through both raw and scheduled native PCM. */
const A=require('node:assert/strict');
const {open}=require('./m345-pedal-point-runner.cjs');

(async()=>{
 const run=await open({pcm:true});
 try{
  const page=await run.browser.newPage();
  await page.goto(run.origin+'/assets/overtone.svg');
  const q=await page.evaluate(async()=>{
   const model=await import('/src/bass-pedal-point-model.js');
   const audio=await import('/src/bass-pedal-point-audio.js');
   const rate=48000,spm=48,pre=2880,post=3840;
   const C=window.OfflineAudioContext??window.webkitOfflineAudioContext;
   const source={
    guide:{midi:48,span:560,good:'a',foil:'b',upper:[[60,64,67],[59,62,65,67],[60,65,69]]},
    transfer:{midi:40,span:460,good:'b',foil:'a',upper:[[64,68,71],[63,66,69,71],[61,64,68]]}
   };
   const demand=(ok,msg)=>{if(!ok)throw Error(msg);};
   const eq=(got,want,msg)=>demand(JSON.stringify(got)===JSON.stringify(want),msg+' observed '+JSON.stringify(got)+' expected '+JSON.stringify(want));
   const peak=(xs,first=0,last=xs.length)=>{let m=0;for(let i=first;i<last;i++)m=Math.max(m,Math.abs(xs[i]));return m;};
   const peakDelta=(a,b,l=0,r=a.length)=>{let m=0;for(let i=l;i<r;i++)m=Math.max(m,Math.abs(a[i]-b[i]));return m;};
   demand(typeof C==='function','native OfflineAudioContext unavailable');
   function event(id,role,span,pitch,atMs,endMs){
    const bass=role==='pedal';
    return {id,role,span,pitch,atMs,endMs,startSample:atMs*spm,endSample:endMs*spm,
     hz:440*Math.pow(2,(pitch-69)/12),gain:bass?.16:.045,attackMs:bass?14:8,releaseMs:bass?34:32,wave:'sine'};
   }
   function tracks(spec,take){
    const upper=spec.upper.flatMap((notes,i)=>notes.map(m=>event('upper-'+i+'-'+m,'upper',i,m,80+i*spec.span,80+(i+1)*spec.span)));
    const pedals=take==='upper'?[]:take===spec.good?[event('pedal-sustain','pedal',null,spec.midi,80,80+3*spec.span)]:
      [0,1,2].map(i=>event('pedal-'+i,'pedal',i,spec.midi,80+i*spec.span,80+(i+1)*spec.span));
    return [...upper,...pedals].sort((a,b)=>a.atMs-b.atMs||a.pitch-b.pitch);
   }
   function oracle(n,events){
    const out=new Float64Array(n);
    for(const e of events){
     const length=e.endSample-e.startSample,attack=e.attackMs*spm,release=e.releaseMs*spm;
     for(let i=0;i<length;i++){
      const level=Math.min(1,i/attack,(length-1-i)/release);
      out[e.startSample+i]+=e.gain*level*Math.sin((2*Math.PI/rate)*e.hz*i);
     }
    }
    return out;
   }
   const records=[], boundaryWitnesses=[];
   let samples=0,isolationSamples=0;
   for(const [id,s] of Object.entries(source)){
    const ms=180+3*s.span,n=ms*spm,by={};
    const harmonicMembership=s.upper.map(chord=>chord.some(p=>p%12===s.midi%12));
    eq(harmonicMembership,[true,false,true],id+' literal pitch class membership');
    for(const take of ['upper','a','b']){
     const tag=id+'/'+take, expected=tracks(s,take), plan=model.auditionPlan(id,take);
     demand(plan,tag+' plan unavailable');
     eq([plan.caseId,plan.source,plan.spanMs,plan.sampleRate,plan.durationMs,plan.durationSamples],[id,take,s.span,rate,ms,n],tag+' plan metadata');
     eq(plan.events.length,expected.length,tag+' event count');
     for(let i=0;i<expected.length;i++)for(const [k,want] of Object.entries(expected[i])){
      const got=plan.events[i][k];
      demand(k==='hz'?Number.isFinite(got)&&Math.abs(got-want)<1e-10:got===want,tag+' event '+i+' '+k+' '+got+' != '+want);
     }
     const ref=oracle(n,expected);
     const direct=audio.renderBassPedalPointSamples(plan);
     demand(direct instanceof Float32Array&&direct.length===n,tag+' raw PCM mismatch');
     const off=new C(1,pre+n+post,rate);
     const handle=audio.scheduleBassPedalPointSamples(off,plan,{origin:pre/rate,destination:off.destination});
     demand(handle&&handle.origin===pre/rate&&handle.durationSamples===n,tag+' native schedule mismatch');
     const all=(await off.startRendering()).getChannelData(0);
     const raw=all.slice(pre,pre+n);
     const lead=peak(all,0,pre),tail=peak(all,pre+n),maxDirect=peakDelta(direct,ref),maxNative=peakDelta(raw,ref);
     demand([lead,tail,maxDirect,maxNative].every(Number.isFinite)&&lead<1e-7&&tail<1e-7&&maxDirect<1e-7&&maxNative<2e-5,
       tag+' PCM differs from independent envelope/phase: '+[lead,tail,maxDirect,maxNative].join('/'));
     const pedal=oracle(n,expected.filter(e=>e.role==='pedal'));
     by[take]={raw,pedal};samples+=n;
     records.push({id,take,events:expected.length,samples:n,maxNative,maxDirect,lead,tail});
    }
    const upper=by.upper.raw;
    for(const take of ['a','b']){
     const entry=by[take], isolated=new Float64Array(n);
     for(let i=0;i<n;i++)isolated[i]=entry.raw[i]-entry.pedal[i];
     demand(peakDelta(upper,isolated)<4e-7,id+' identical upper harmony after removing independent pedal '+take);
     isolationSamples+=n;
    }
    const isolatedGood=new Float64Array(n),isolatedFoil=new Float64Array(n);
    for(let i=0;i<n;i++){isolatedGood[i]=by[s.good].raw[i]-upper[i];isolatedFoil[i]=by[s.foil].raw[i]-upper[i];}
    for(const index of [1,2]){
     const onset=(80+index*s.span)*spm,l=onset-3*spm,r=onset+3*spm;
     const phases={cutAt:80+index*s.span,
      goodPre:peak(isolatedGood,l,onset),goodPost:peak(isolatedGood,onset,r),
      foilPre:peak(isolatedFoil,l,onset),foilPost:peak(isolatedFoil,onset,r),
      foilFirst:Math.abs(isolatedFoil[onset]),
      difference:peakDelta(by[s.good].raw,by[s.foil].raw,l,r)};
     demand(phases.goodPre>.105&&phases.goodPost>.105&&phases.foilPre<.018&&phases.foilPost<.04&&phases.foilFirst<1e-7&&phases.difference>.092,
      id+' did not distinguish continuous bass from same-pitch release/attack at '+phases.cutAt+': '+JSON.stringify(phases));
     boundaryWitnesses.push({id,...phases});
    }
   }
   return {sampleRate:rate,samples,isolationSamples,records,boundaryWitnesses,userAgent:navigator.userAgent};
  });
  A.equal(q.records.length,6);A.equal(q.samples,492480);A.equal(q.isolationSamples,328320);A.equal(q.boundaryWitnesses.length,4);
  console.log(JSON.stringify({engine:run.engine,version:run.browser.version(),...q},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
