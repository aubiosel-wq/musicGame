/* M348 independent 48 kHz Web Audio witness, Linux Chromium/WPE only. */
const A = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {existsSync} = require('node:fs');
const {resolve,join} = require('node:path');

const RATE=48000, CASES={
  guide:{low:67,high:79,freq:391.99543598174927,notes:['G4','G5'],correct:'a',near:'b'},
  transfer:{low:69,high:81,freq:440,notes:['A4','A5'],correct:'b',near:'a'},
};
const CLIPS={
  reference:{partials:[[1,.110],[2,.032]]},
  foil:{partials:[[1,.052],[2,.125]]},
  target:{partials:[[2,.125],[4,.032]]},
};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function open(){
  const engine=process.env.QA_BROWSER??'chromium';
  A.ok(['chromium','webkit'].includes(engine),'set QA_BROWSER to chromium or webkit');
  const cwd=resolve(__dirname,'..');
  const cache=process.env.PLAYWRIGHT_BROWSERS_PATH??resolve(cwd,'../recovered-browsers');
  const known=join(cache,engine==='webkit'?'webkit-2336/pw_run.sh':'chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell');
  if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(cache))process.env.PLAYWRIGHT_BROWSERS_PATH=cache;
  const port=Number(process.env.QA_PORT??(7051+process.pid%500));
  A.ok(Number.isInteger(port)&&port>=1025&&port<=65535,'invalid fixture port');
  const origin='http://127.0.0.1:'+port;
  let stdout='',stderr='',browser;
  const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:['ignore','pipe','pipe']});
  server.stdout.on('data',b=>stdout+=b);
  server.stderr.on('data',b=>stderr+=b);
  const close=async()=>{try{await browser?.close();}finally{server.kill();}};
  try {
    for(let i=0;i<100&&!stdout.includes(origin);i++){
      A.equal(server.exitCode,null,'production server exited '+stderr); await sleep(40);
    }
    A.ok(stdout.includes(origin),'production server not ready '+stderr);
    for(const route of ['/flute-octave.html','/src/flute-octave-model.js','/src/flute-octave-audio.js']){
      A.equal((await fetch(origin+route,{method:'HEAD'})).status,200,route+' missing from production entry point');
    }
    browser=await require('playwright')[engine].launch({headless:true,
      executablePath:process.env.BROWSER_EXECUTABLE||(existsSync(known)?known:undefined),
      ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
    return {browser,engine,origin,close};
  } catch(e){await close();throw e;}
}

module.exports={open,CASES,CLIPS,RATE};
if(require.main===module)(async()=>{
  const run=await open();
  try{
    const page=await run.browser.newPage();
    await page.goto(run.origin+'/assets/overtone.svg');
    const result=await page.evaluate(async({spec,clips,rate})=>{
      const {getStudy,auditionPlan}=await import('/src/flute-octave-model.js');
      const {renderFluteOctaveSamples,scheduleFluteOctaveSamples}=await import('/src/flute-octave-audio.js');
      const Off=window.OfflineAudioContext??window.webkitOfflineAudioContext;
      const ok=(v,msg)=>{if(!v)throw Error(msg);};
      const eq=(a,b,msg)=>ok(JSON.stringify(a)===JSON.stringify(b),msg+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
      const at=3840,end=38400,length=43200,attack=576,release=1824,origin=3504,tail=4368;
      const max=(x,lo=0,hi=x.length)=>{
        let v=0; for(let i=lo;i<hi;i++)v=Math.max(v,Math.abs(x[i])); return v;
      };
      const error=(x,y)=>{
        eq(x.length,y.length,'sample count'); let v=0;
        for(let i=0;i<x.length;i++)v=Math.max(v,Math.abs(x[i]-y[i])); return v;
      };
      // Fit sin and cos at all three possible frequencies simultaneously. Unlike
      // a single DFT bin, this separates noninteger bins over the chosen window.
      function fit(x,f){
        const order=[1,2,4], n=2*order.length;
        const a=Array.from({length:n},()=>new Float64Array(n+1));
        for(let i=at+4800;i<end-4800;i++){
          const ang=(i-at)/rate*2*Math.PI*f;
          const basis=order.flatMap(k=>[Math.sin(k*ang),Math.cos(k*ang)]);
          for(let j=0;j<n;j++){
            for(let k=0;k<n;k++)a[j][k]+=basis[j]*basis[k];
            a[j][n]+=basis[j]*x[i];
          }
        }
        for(let i=0;i<n;i++){
          let pivot=i;
          for(let j=i+1;j<n;j++)if(Math.abs(a[j][i])>Math.abs(a[pivot][i]))pivot=j;
          [a[i],a[pivot]]=[a[pivot],a[i]];
          const divisor=a[i][i]; ok(Math.abs(divisor)>1,'singular partial oracle');
          for(let k=i;k<=n;k++)a[i][k]/=divisor;
          for(let j=0;j<n;j++)if(j!==i){
            const m=a[j][i];for(let k=i;k<=n;k++)a[j][k]-=m*a[i][k];
          }
        }
        return order.map((m,i)=>[m,Math.hypot(a[2*i][n],a[2*i+1][n])]);
      }
      function synth(f,partials){
        const oracle=new Float64Array(length);
        for(let i=at;i<end;i++){
          const n=i-at, t=n/rate;
          const env=Math.min(1,n/attack,(end-i-1)/release);
          oracle[i]=partials.reduce((sample,[k,gain])=>sample+gain*env*Math.sin(2*Math.PI*f*k*t),0);
        }
        return oracle;
      }
      ok(Off,'OfflineAudioContext unavailable');
      let total=0;
      const results=[];
      for(const [id,s] of Object.entries(spec)){
        const study=getStudy(id);
        eq([study.low.midi,study.high.midi],[s.low,s.high],id+' score pitches');
        eq([study.low.name,study.high.name],s.notes,id+' displayed names');
        ok(Math.abs(study.low.hz-s.freq)<1e-10&&Math.abs(study.high.hz-2*s.freq)<1e-10,id+' octave tuning');
        const measured={};
        for(const [label,{partials}] of Object.entries(clips)){
          const selected=label==='reference'?'reference':label==='target'?s.correct:s.near;
          const tag=id+'/'+label,plan=auditionPlan(id,selected);
          ok(plan,tag+' missing plan');
          eq([plan.caseId,plan.source,plan.sampleRate,plan.durationMs,plan.durationSamples],[id,selected,rate,900,length],tag+' clock and clip');
          eq(plan.events.length,2,tag+' partial count');
          for(let i=0;i<2;i++){
            const e=plan.events[i],[k,gain]=partials[i];
            ok(Math.abs(e.hz-k*s.freq)<1e-10,tag+' stable frequency of partial '+k);
            eq([e.role,e.multiple,e.atMs,e.endMs,e.startSample,e.endSample,e.attackMs,e.releaseMs,e.gain,e.wave],
              ['partial',k,80,800,at,end,12,38,gain,'sine'],tag+' exact partial '+k);
          }
          const direct=renderFluteOctaveSamples(plan);
          ok(direct instanceof Float32Array&&direct.length===length,tag+' raw generator rate/length');
          const off=new Off(1,origin+length+tail,rate);
          const handle=scheduleFluteOctaveSamples(off,plan,{origin:origin/rate,destination:off.destination});
          ok(handle&&handle.origin===origin/rate&&handle.durationSamples===length,tag+' native graph rejected plan');
          const rendered=(await off.startRendering()).getChannelData(0);
          const actual=rendered.slice(origin,origin+length),oracle=synth(s.freq,partials);
          const waveError=error(actual,oracle), graphError=error(actual,direct);
          ok(Number.isFinite(waveError)&&waveError<2e-5,tag+' native samples deviate from independent envelope '+waveError);
          ok(Number.isFinite(graphError)&&graphError<2e-6,tag+' direct/native graph sample deviation '+graphError);
          ok(max(rendered,0,origin+at)<1e-7&&max(rendered,origin+end)<1e-7,tag+' exact onset/release silence (and lead/tail) not preserved');
          ok(max(actual,at+attack,end-release)>.05,tag+' missing sustained content');
          const observed=Object.fromEntries(fit(actual,s.freq)),expected=Object.fromEntries(partials);
          for(const k of [1,2,4])
            ok(Math.abs(observed[k]-(expected[k]??0))<2e-6,tag+' unexpected native partial '+k+': '+observed[k]);
          measured[label]=observed;
          results.push({id,label,selected,clipSamples:actual.length,nativeSamples:rendered.length,waveError,graphError,observed});
          total+=actual.length;
        }
        ok(Math.abs(measured.foil[2]-measured.target[2])<2e-6,id+' closely matched upper-component contrast changed');
        ok(measured.foil[2]>2*measured.foil[1]&&measured.foil[1]>.05,id+' foil no longer has old base under a louder upper component');
        ok(measured.target[1]<2e-6&&measured.target[2]>.12&&measured.target[4]>.03,id+' true modeled octave has unexpected partial structure');
      }
      return {rate,clipSamplesCompared:total,maxWaveError:Math.max(...results.map(r=>r.waveError)),results,
        scope:'ideal synthesis and native engine output; not physical flute, ear, or device evidence'};
    },{spec:CASES,clips:CLIPS,rate:RATE});
    console.log(JSON.stringify({engine:run.engine,browserVersion:run.browser.version(),...result},null,2));
  }finally{await run.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
