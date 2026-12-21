'use strict';
// Exact independently authored notes, envelope and path comparisons in actual
// browser OfflineAudioContext. No performance, room acoustics, or device claims.
const assert=require('node:assert/strict');
const {readFile,realpath}=require('node:fs/promises');
const {resolve}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const built=Boolean(process.env.QA_STATIC_DIR);
const origin='http://six-four-fork-oracle.test';
const paths=['/src/six-four-fork-model.js','/src/six-four-fork-audio.js'];
const fixtures=[
  {id:'guide',slotMs:480,degree:[41,43,45],scores:{
    a:[[41,57,65,72],[43,55,64,72],[43,55,62,71],[48,55,64,72]],
    b:[[41,57,65,72],[43,55,64,72],[45,53,65,72],[45,53,65,72]],
  }},
  {id:'transfer',slotMs:560,degree:[48,46,44],scores:{
    a:[[48,56,68,75],[46,58,67,75],[44,60,68,75],[44,60,68,75]],
    b:[[48,56,68,75],[46,58,67,75],[46,58,65,74],[51,58,67,75]],
  }},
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
      if(request.method()!=='GET'||url.origin!==origin||url.search||!['/',...paths].includes(url.pathname)){
        errors.push(request.method()+' '+url.href);return route.abort();
      }
      if(url.pathname==='/')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Six-four sound witness</title>'});
      return route.fulfill({status:200,contentType:'text/javascript',body:await readFile(resolve(root,'.'+url.pathname))});
    });
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    assert.equal((await page.goto(origin)).status(),200);
    const results=await page.evaluate(async({paths,fixtures})=>{
      const [model,audio]=await Promise.all(paths.map(p=>import(p)));
      const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
      const rate=48000,framesPerMs=48,tailSilence=32*framesPerMs,before=509,after=1729;
      const need=(ok,message)=>{if(!ok)throw new Error(message);};
      const equal=(a,b,label)=>need(JSON.stringify(a)===JSON.stringify(b),
        label+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
      need(typeof Offline==='function','missing native OfflineAudioContext');
      const voiceAmplitude=[.115,.085,.073,.080],partials=[.80,.17,.03];
      const results=[];
      for(const f of fixtures){
        const frames=f.slotMs*framesPerMs,sustain=frames-tailSilence;
        const sourceCase=model.SIX_FOUR_CASES.find(c=>c.id===f.id);
        equal(sourceCase.slotMs,f.slotMs,f.id+' tempo grid');
        equal(sourceCase.routes.map(r=>[r.id,r.chords]),Object.entries(f.scores),f.id+' notes and voice roles');
        // The designated passing route actually crosses three consecutive
        // scale steps; the cadential route holds scale degree 5 instead.
        const cad=f.id==='guide'?f.scores.a:f.scores.b;
        const pass=f.id==='guide'?f.scores.b:f.scores.a;
        equal(pass.slice(0,3).map(chord=>chord[0]),f.degree,f.id+' passing scale degrees 4/5/6 or reverse');
        need(cad[1][0]===cad[2][0]&&cad[1][2]-cad[2][2]===2&&cad[1][3]-cad[2][3]===1,
          f.id+' retained V bass and 6-5 4-3 upper descent');
        const heard={};
        let samples=0,guardSamples=0,exactInternalSilence=0,maxError=0,rendered=0,differingContextSamples=0;
        for(const [scope,chords] of [['center',[f.scores.a[1]]],...Object.entries(f.scores)]){
          const label=f.id+'/'+scope;
          const plan=model.sixFourPlan(f.id,scope);
          const want=chords.flatMap((chord,slot)=>chord.map((midi,voice)=>[slot*f.slotMs,f.slotMs-32,midi,voice]));
          equal(plan.durationMs,chords.length*f.slotMs,label+' plan length');
          equal(plan.events.map(e=>[e.atMs,e.lengthMs,e.midi,e.voice]),want,label+' all note events');
          const reference=new Float64Array(frames*chords.length),silence=new Uint8Array(reference.length);
          // Independently sum the specified partials, per slot and per sample.
          const angularPerMidi=midi=>Math.PI*880/rate*Math.pow(2,(midi-69)/12);
          for(let slot=0;slot<chords.length;slot++){
            const steps=chords[slot].map(angularPerMidi);
            for(let i=0;i<frames;i++){
              const index=slot*frames+i;
              if(i===0||i>=sustain-1){silence[index]=1;continue;}
              const envelope=i<192?i/192:i>sustain-1-576?(sustain-1-i)/576:1;
              reference[index]=envelope*steps.map((w,voice)=>
                voiceAmplitude[voice]*partials.map((a,k)=>a*Math.sin((k+1)*w*i)).reduce((a,b)=>a+b,0)
              ).reduce((a,b)=>a+b,0);
            }
            need(reference[slot*frames+1]!==0,label+' first active sample');
          }
          const analytic=audio.renderSixFourPCM(plan);
          need(analytic instanceof Float32Array&&analytic.length===reference.length,label+' analytic mono length');
          for(const gain of [1,.375]){
            const ctx=new Offline(1,before+reference.length+after,rate);
            const monitor=ctx.createGain();monitor.connect(ctx.destination);
            const playback=audio.playSixFour(ctx,plan,gain===1?{when:before/rate}:{when:before/rate,gain,destination:monitor});
            const input=playback?.source?.buffer;
            need(typeof playback.stop==='function'&&input,label+' must use a real owned AudioBuffer source');
            equal([input.numberOfChannels,input.sampleRate,input.length],[1,rate,reference.length],label+' native buffer shape');
            const actual=(await ctx.startRendering()).getChannelData(0),native=input.getChannelData(0);
            need(actual.length===before+reference.length+after,label+' rendered shape');
            need(actual.subarray(0,before).every(x=>x===0)&&actual.subarray(before+reference.length).every(x=>x===0),
              label+' outer zero guards');
            const body=actual.subarray(before,before+reference.length);
            for(let i=0;i<reference.length;i++){
              const delta=Math.max(Math.abs(analytic[i]-reference[i]),Math.abs(native[i]-reference[i]),
                Math.abs(body[i]-gain*reference[i]));
              need(Number.isFinite(delta)&&delta<8e-8,label+' sample '+i+' variance '+delta);
              if(silence[i]){
                need(analytic[i]===0&&native[i]===0&&body[i]===0,label+' inner zero guard '+i);
                exactInternalSilence++;
              }
              maxError=Math.max(maxError,delta);
            }
            if(gain===1)heard[scope]=body;
            samples+=body.length;guardSamples+=before+after;rendered++;
          }
        }
        for(let i=0;i<2*frames;i++)need(heard.a[i]===heard.b[i],f.id+' prefix diverged before continuation '+i);
        for(let i=0;i<frames;i++)need(heard.a[frames+i]===heard.center[i]&&heard.b[frames+i]===heard.center[i],
          f.id+' isolated identical center mismatch '+i);
        for(let i=2*frames;i<4*frames;i++)if(Math.abs(heard.a[i]-heard.b[i])>.01)differingContextSamples++;
        need(differingContextSamples>frames/4,f.id+' context sound did not materially differ');
        results.push({case:f.id,plans:3,nativeRenders:rendered,bodySamples:samples,exactGuardSamples:guardSamples,
          exactInternalSilence,maxError,identicalPrefixSamples:2*frames,identicalCenterSamples:frames,differingContextSamples});
      }
      return results;
    },{paths,fixtures});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built,sampleRate:48000,results}));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
