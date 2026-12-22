'use strict';
// Independent frozen score tables and sample oracle for the authored
// four-voice examples, not an inference about all minor-key phrases.
const assert=require('node:assert/strict');
const {readFile,realpath}=require('node:fs/promises');
const {resolve}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',built=Boolean(process.env.QA_STATIC_DIR);
const origin='http://phrygian-half-oracle.test';
const paths=['/src/phrygian-half-model.js','/src/phrygian-half-audio.js'];
const files=[...paths,'/src/six-four-fork-audio.js'];
const cases=[
  {id:'guide',slotMs:480,stop:'a',inside:'b',foil:'c',key:'A minor',
   i:[45,52,57,60],iv6:[41,50,57,62],v:[40,52,56,59],bvi:[41,48,53,57],
   classes:[['a','phrygian'],['b','continuous'],['c','ordinary']]},
  {id:'transfer',slotMs:560,stop:'b',inside:'c',foil:'a',key:'E minor',
   i:[52,59,64,67],iv6:[48,57,64,69],v:[47,59,63,66],bvi:[48,55,60,64],
   classes:[['a','ordinary'],['b','phrygian'],['c','continuous']]},
];

(async()=>{
  assert.ok(['chromium','webkit'].includes(engine));
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  try{
    const context=await browser.newContext({serviceWorkers:'block'}),errors=[];
    await context.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(request.method()!=='GET'||url.origin!==origin||url.search||!['/',...files].includes(url.pathname)){
        errors.push(request.method()+' '+url.href);return route.abort();
      }
      if(url.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Phrygian phrase witness</title>'});
      return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(resolve(root,'.'+url.pathname))});
    });
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    assert.equal((await page.goto(origin)).status(),200);
    const results=await page.evaluate(async({paths,cases})=>{
      const [model,audio]=await Promise.all(paths.map(p=>import(p)));
      const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const rate=48000,fpms=48,lead=719,trail=1597,taper=24*fpms;
      const amplitudes=[.115,.085,.073,.080];
      const need=(ok,message)=>{if(!ok)throw Error(message);};
      const eq=(a,b,label)=>need(JSON.stringify(a)===JSON.stringify(b),label+' '+JSON.stringify(a)+' != '+JSON.stringify(b));
      need(typeof Offline==='function','expected real OfflineAudioContext');
      const results=[];
      for(const f of cases){
        const slot=f.slotMs*fpms,frames=slot*4,sustain=slot-taper;
        const energy=(samples,a,b)=>{let n=0;for(let i=a;i<b;i++)n+=samples[i]**2;return n;};
        const changes=(a,b,from,to,threshold=0)=>{let n=0;for(let i=from;i<to;i++)if(Math.abs(a[i]-b[i])>threshold)n++;return n;};
        const expected={
          [f.stop]:[f.i,f.iv6,f.v,null],
          [f.inside]:[f.i,f.iv6,f.v,f.i],
          [f.foil]:[f.i,f.bvi,f.v,null],
        };
        const lesson=model.PHRYGIAN_CASES.find(c=>c.id===f.id);
        eq(lesson.slotMs,f.slotMs,f.id+' beat grid');
        for(const r of lesson.routes){
          eq(r.chords,expected[r.id],f.id+'/'+r.id+' frozen chords');
          eq(r.phraseEndAfterSlot,r.id===f.inside?3:2,f.id+'/'+r.id+' authored phrase bracket');
        }
        const correct=Object.fromEntries(f.classes.map(([route,kind])=>[route,{
          bass:'semitone',chord:kind==='ordinary'?'bvi':'iv6',boundary:kind==='continuous'?'continues':'end'}]));
        const grade=model.evaluatePhrygian(f.id,correct);
        eq(grade.rows.map(r=>[r.id,r.classification]),f.classes,f.id+' per-route labels');
        need(grade.passed,f.id+' correct model report should succeed');
        let nativeRenders=0,bodySamples=0,guardSamples=0,silentScoreSamples=0,maxOracleDiff=0;
        const heard={};
        for(const [route,chords] of Object.entries(expected)){
          heard[route]={};
          for(const lane of ['mix','bass']){
            const label=f.id+'/'+route+'/'+lane,plan=model.phrygianPlan(f.id,route,{lane});
            const events=chords.flatMap((chord,beat)=>chord?chord.flatMap((midi,voice)=>
              lane==='bass'&&voice!==0?[]:[[beat*f.slotMs,f.slotMs-24,midi,voice]]):[]);
            eq(plan.durationMs,4*f.slotMs,label+' duration');
            eq(plan.events.map(e=>[e.atMs,e.lengthMs,e.midi,e.voice]),events,label+' actual boundaries and MIDI');
            const reference=new Float64Array(frames),silent=new Uint8Array(frames);
            for(let beat=0;beat<4;beat++){
              const chord=chords[beat],voices=lane==='bass'?1:4,at=beat*slot;
              if(!chord){silent.fill(1,at,at+slot);continue;}
              const perSample=chord.map(midi=>440*2**((midi-69)/12)*2*Math.PI/rate);
              for(let i=0;i<slot;i++){
                if(i===0||i>=sustain-1){silent[at+i]=1;continue;}
                const envelope=Math.min(1,i/192,(sustain-i-1)/576);
                for(let voice=0;voice<voices;voice++){
                  const phase=perSample[voice]*i;
                  const shape=.8*Math.sin(phase)+.17*Math.sin(phase*2)+.03*Math.sin(phase*3);
                  reference[at+i]+=envelope*amplitudes[voice]*shape;
                }
              }
            }
            const analytic=audio.renderPhrygianPCM(plan);
            need(analytic instanceof Float32Array&&analytic.length===frames,label+' analytic PCM length');
            for(const gain of [1,.375]){
              const ctx=new Offline(1,lead+frames+trail,rate),monitor=ctx.createGain();
              monitor.connect(ctx.destination);
              const playback=audio.playPhrygian(ctx,plan,{when:lead/rate,destination:monitor,...gain===1?{}:{gain}});
              const input=playback?.source?.buffer;
              need(input&&typeof playback.stop==='function',label+' owned native source absent');
              eq([input.numberOfChannels,input.sampleRate,input.length],[1,rate,frames],label+' native source geometry');
              const output=(await ctx.startRendering()).getChannelData(0);
              need(output.length===lead+frames+trail&&output.subarray(0,lead).every(x=>x===0)&&
                output.subarray(lead+frames).every(x=>x===0),label+' outer guard leak');
              const rendered=output.subarray(lead,lead+frames),native=input.getChannelData(0);
              for(let i=0;i<frames;i++){
                const delta=Math.max(Math.abs(analytic[i]-reference[i]),Math.abs(rendered[i]-gain*reference[i]),
                  gain===1?Math.abs(native[i]-reference[i]):0);
                need(Number.isFinite(delta)&&delta<8e-8,label+' incorrect PCM sample '+i+' delta '+delta);
                if(silent[i]){
                  need(analytic[i]===0&&native[i]===0&&rendered[i]===0,label+' score guard sounded '+i);
                  silentScoreSamples++;
                }
                maxOracleDiff=Math.max(maxOracleDiff,delta);
              }
              if(gain===1)heard[route][lane]=rendered;
              nativeRenders++;bodySamples+=frames;guardSamples+=lead+trail;
            }
          }
        }
        const stop=heard[f.stop],inside=heard[f.inside],foil=heard[f.foil];
        for(const lane of ['mix','bass']){
          eq(changes(stop[lane],inside[lane],0,3*slot),0,f.id+'/'+lane+' identical opening through V release');
          need(stop[lane].subarray(3*slot).every(x=>x===0)&&foil[lane].subarray(3*slot).every(x=>x===0),
            f.id+'/'+lane+' authored rest absent');
          need(energy(inside[lane],3*slot,4*slot)>.4,f.id+'/'+lane+' continuing tonic silent');
        }
        eq(changes(stop.bass,foil.bass,0,frames),0,f.id+' foil changed an actually identical bass');
        eq(changes(stop.mix,foil.mix,0,slot),0,f.id+' foil prepends unrelated audio');
        eq(changes(stop.mix,foil.mix,2*slot,frames),0,f.id+' foil changed the shared dominant/rest');
        const differingVoicingSamples=changes(stop.mix,foil.mix,slot,2*slot,.01);
        need(differingVoicingSamples>slot/4,f.id+' penultimate changed upper parts are not audible');
        results.push({case:f.id,plans:6,nativeRenders,bodySamples,guardSamples,silentScoreSamples,maxOracleDiff,
          identicalStopContinuePrefixPerLane:3*slot,identicalStopFoilBass:frames,differingVoicingSamples});
      }
      return results;
    },{paths,cases});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built,sampleRate:48000,results}));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
