'use strict';
const A=require('node:assert/strict'),H=require('node:http'),P=require('node:path'),F=require('node:fs'),C=require('node:crypto'),PW=require('playwright');
const src=P.resolve(process.env.PCM_SOURCE_ROOT||P.join(__dirname,'../src'));
const eng=process.env.QA_BROWSER||'chromium', cases=require('./rote-to-note-classroom-expected.json');
const files=['rote-to-note-classroom-model.js','rote-to-note-classroom-audio.js'];
const raw=Object.fromEntries(files.map(f=>['/'+f,F.readFileSync(P.join(src,f))]));
const sha=b=>C.createHash('sha256').update(b).digest('hex');
const server=H.createServer((q,r)=>{
 if(q.url==='/'){r.writeHead(200,{'Content-Type':'text/html'});r.end('<!doctype html><title>Rote to Note / waveform verifier</title>');}
 else if(Object.hasOwn(raw,q.url)){r.writeHead(200,{'Content-Type':'text/javascript'});r.end(raw[q.url]);}
 else{r.writeHead(404);r.end();}
});
(async()=>{
 let b;
 try{
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
  b=await PW[eng].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...eng==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage(),origin='http://127.0.0.1:'+server.address().port,external=[],errors=[];
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():(external.push(r.request().url()),r.abort()));
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin);
  const result=await p.evaluate(async X=>{
   const M=await import('/rote-to-note-classroom-model.js'),{createRoteToNoteTransport}=await import('/rote-to-note-classroom-audio.js');
   const rate=48000,from=t=>Math.round((t+100)*48),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const must=(b,m)=>{if(!b)throw Error(m);};
   const norm=(p,spans)=>spans.map(([a,b])=>{
    let q=0,n=0;for(let i=from(a);i<from(b);i++){q+=p[i]**2;n++;}
    return Math.sqrt(q/n);
   });
   const spectral=(p,start,stop,freq)=>{
    const a=from(start),n=from(stop)-a;
    let re=0,im=0,sum=0;
    for(let i=0;i<n;i++){
     const w=.5-.5*Math.cos(i*2*Math.PI/(n-1)),snd=w*p[a+i],v=2*Math.PI*freq*i/rate;
     re+=snd*Math.cos(v);im+=snd*Math.sin(v);sum+=w;
    }
    return Math.hypot(re,im)*2/sum;
   };
   const events=(...rows)=>rows.flat().map(([a,b,m])=>[a,b,m]);
   function draft(id,tiles,group){
    let d=M.update(id,M.emptyDraft(id),{type:'pulse',value:group});
    for(const [at,ticks,kind,midi] of tiles){
     const a={type:'tile',at,ticks,kind};if(kind==='attack')a.midi=midi;
     d=M.update(id,d,a);must(d,id+' seeded known playthrough');
    }
    return d;
   }
   async function audio(plan,signed,{invalid=false}={}){
    const real=new OfflineAudioContext(1,from(plan.durationMs+80),rate),before=Object.getOwnPropertyDescriptor(window,'AudioContext'),native=[];
    let made=0;
    Object.defineProperty(window,'AudioContext',{configurable:true,value:class {
     constructor(){made++;}
     state='running';currentTime=0;sampleRate=real.sampleRate;destination=real.destination;addEventListener(){}
     createGain(){return real.createGain();}
     createOscillator(){
      const o=real.createOscillator(),on=o.start.bind(o),off=o.stop.bind(o);let w;
      o.start=t=>{w={on:t*1000-100,f:o.frequency.value,osc:o.type};native.push(w);return on(t);};
      o.stop=t=>{w.off=t*1000-100;return off(t);};
      return o;
     }
    }});
    let run;
    try{run=await createRoteToNoteTransport().start(plan);}
    finally{if(before)Object.defineProperty(window,'AudioContext',before);else delete window.AudioContext;}
    if(invalid){must(run===null&&made===0&&native.length===0,'malformed plan scheduled audio');return null;}
    must(made===1&&run?.elapsedMs()===-100&&native.length===signed.length,'native context clock and source count');
    for(const [i,n] of native.entries()){
     const [on,off,pitch]=signed[i];
     must(Math.abs(n.on-on)<1e-7&&Math.abs(n.off-off)<1e-7&&Math.abs(n.f-X.pitchHz[String(pitch)])<.0001&&n.osc===(pitch>=79?'sine':'triangle'),
      'native scheduler differs from signed independent cell '+i+' '+JSON.stringify({n,on,off,pitch}));
    }
    const wave=await real.startRendering();must(wave.sampleRate===rate&&wave.numberOfChannels===1,'native 48 kHz mono rendered');
    const pcm=wave.getChannelData(0);
    must(norm(pcm,[[-95,-1],[plan.durationMs+1,plan.durationMs+65]]).every(c=>c===0),'sample leakage beyond bounded schedule');
    return pcm;
   }
   const same=(p,q)=>p.length===q.length&&p.every((x,i)=>x===q[i]);
   const out={};
   for(const id of ['guide','transfer']){
    const x=X[id],p=draft(id,x.acceptedTiles,id==='guide'?2:3),make=(d,s)=>M.auditionPlan(id,d,s),call=make(null,'call'),read=make(p,'readback');
    const source=await audio(call,events(x.count,x.phrase)),written=await audio(read,events(x.count,x.phrase));
    must(same(source,written),'accepted authored readback matches independent source PCM');
    const quiet=norm(source,x.mutedPhraseRestWindows);must(quiet.every(y=>y===0),'authored phrase rests PCM zero');
    const witness=x.phrase.map(([first,last,n])=>spectral(source,first+24,Math.min(last-23,first+180),X.pitchHz[n]));
    must(witness.every(a=>a>.015),'audible source fundamentals');
    const pulse=await audio(make(p,'pulse'),events(x.count,x.pulse));
    const pulseRms=norm(pulse,x.pulse.map(([st,end])=>[st+8,end-8]));
    must(pulseRms.every(a=>a>.009),'actual authored four pulse ticks complete');
    const blank=M.update(id,p,{type:'erase',at:x.acceptedTiles.find(r=>r[2]==='rest')[0]});
    const blankPcm=await audio(make(blank,'readback'),events(x.count,x.phrase));
    must(!M.grade(id,blank).coverage&&same(source,blankPcm),'explicit rest has a non-audio coverage axis');
    const bad={...call,events:[{...call.events[0],hz:440},...call.events.slice(1)]};
    await audio(bad,[],{invalid:true});
    out[id]={sourceOscillators:x.count.length+x.phrase.length,authoredPulseRms:pulseRms,writtenSameAsSource:true,phraseRestRms:quiet,fundamentalStrengths:witness,explicitRestCoverageChangesNotAudio:true};
    if(id==='guide'){
     const longer=x.acceptedTiles.filter(row=>row[0]!==4).map(row=>row[0]===3?[3,3,'attack',67]:row);
     const foil=draft(id,longer,2),alternative=await audio(make(foil,'readback'),events(x.count,x.phrase));
     must(same(source,alternative)&&!M.grade(id,foil).notation,'incorrect notation-only crossing must not fabricate waveform difference');
     out.guide.notationOnlyFoilSameSamples=true;
    }else{
     const merged=draft(id,x.acceptedTiles.map(row=>row[0]===2?[2,1,'carry']:row),3);
     const fake=draft(id,x.acceptedTiles.map(row=>row[0]===3?[3,2,'attack',62]:row),3);
     const m=await audio(make(merged,'readback'),events(x.count,x.mergedPhrase));
     const f=await audio(make(fake,'readback'),events(x.count,x.fakeReattackPhrase));
     const windows=[[1755,1764],[1975,1984]],
       trueRms=norm(source,windows),mergeRms=norm(m,windows),fakeRms=norm(f,windows);
     must(trueRms[0]<mergeRms[0]*.15&&fakeRms[1]<trueRms[1]*.15&&
       mergeRms[0]>.025&&trueRms[1]>.025,'independent RMS reattack-versus-carry proves two real onset transitions');
     const counted=M.update(id,p,{type:'pulse',value:2});
     const wrong=await audio(make(counted,'pulse'),events(x.count,x.wrongTwoSubdivisionPulse));
     must(norm(wrong,[[1768,1796]])[0]>.009&&norm(pulse,[[1768,1796]])[0]===0,'wrong subdivision actually sounds additional pulse');
     out.transfer.samePitchAttackCarryRms={correct:trueRms,merge:mergeRms,extra:fakeRms};
     out.transfer.realClockWindows={reattackAtMs:1760,carryAtMs:1980,inputSpecificPulseAtMs:1760};
    }
   }
   return {rate,channels:1,originOffsetMs:100,verifiedMalformationBeforeContext:true,teacherOrHardwareCertified:false,out};
  },cases);
  A.deepEqual(external,[]);A.deepEqual(errors,[]);
  console.log(JSON.stringify({engine:eng,version:b.version(),files:Object.fromEntries(files.map(x=>[x,sha(raw['/'+x])])),...result}));
 } finally{await b?.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
