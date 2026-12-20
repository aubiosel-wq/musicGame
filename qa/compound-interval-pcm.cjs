/* M349 independent 48 kHz Web Audio witness, Linux Chromium/WPE only. */
const A=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {existsSync}=require('node:fs');
const {resolve,join}=require('node:path');

const RATE=48000, length=38400;
const CASES={
  guide:{lower:[60,'C4'],full:{a:[76,'E5'],b:[76,'F♭5']},fold:{a:[64,'E4'],b:[64,'F♭4']},
    labels:{a:[10,'major',3,'major'],b:[11,'diminished',4,'diminished']}},
  transfer:{lower:[62,'D4'],full:{a:[77,'E♯5'],b:[77,'F5']},fold:{a:[65,'E♯4'],b:[65,'F4']},
    labels:{a:[9,'augmented',2,'augmented'],b:[10,'minor',3,'minor']}},
};
const EVENTS=[[80,330],[400,720]], hz=midi=>440*Math.pow(2,(midi-69)/12);
function sampleAt(i,pitches){
  for(const [j,[at,end]] of EVENTS.entries()){
    const a=at*48,b=end*48,n=i-a;
    if(i>=a&&i<b)return .13*Math.min(1,n/480,(b-1-i)/1152)*Math.sin(2*Math.PI*hz(pitches[j])*n/RATE);
  }
  return 0;
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function open(){
  const engine=process.env.QA_BROWSER??'chromium';
  A.ok(['chromium','webkit'].includes(engine),'set QA_BROWSER to chromium or webkit');
  const cwd=resolve(__dirname,'..');
  const cache=process.env.PLAYWRIGHT_BROWSERS_PATH??resolve(cwd,'../recovered-browsers');
  const known=join(cache,engine==='webkit'?'webkit-2336/pw_run.sh':'chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell');
  if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(cache))process.env.PLAYWRIGHT_BROWSERS_PATH=cache;
  const port=Number(process.env.QA_PORT??(7091+process.pid%500));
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
    for(const route of ['/compound-interval.html','/src/compound-interval-model.js','/src/compound-interval-audio.js'])
      A.equal((await fetch(origin+route,{method:'HEAD'})).status,200,route+' missing from production entry point');
    browser=await require('playwright')[engine].launch({headless:true,
      executablePath:process.env.BROWSER_EXECUTABLE||(existsSync(known)?known:undefined),
      ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
    return {browser,engine,origin,close};
  }catch(e){await close();throw e;}
}

module.exports={open,CASES,RATE,length,sampleAt};
if(require.main===module)(async()=>{
  const run=await open();
  try{
    const page=await run.browser.newPage();
    await page.goto(run.origin+'/assets/overtone.svg');
    const result=await page.evaluate(async({spec,rate,clipLength,windows})=>{
      const {getStudy,auditionPlan}=await import('/src/compound-interval-model.js');
      const {renderCompoundIntervalSamples,scheduleCompoundIntervalSamples}=await import('/src/compound-interval-audio.js');
      const Off=window.OfflineAudioContext??window.webkitOfflineAudioContext;
      const ok=(v,msg)=>{if(!v)throw Error(msg);};
      const eq=(a,b,msg)=>ok(JSON.stringify(a)===JSON.stringify(b),msg+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
      const hz=n=>440*2**((n-69)/12);
      const origin=3600,tail=4080;
      const max=(x,lo=0,hi=x.length)=>{
        let v=0;for(let i=lo;i<hi;i++)v=Math.max(v,Math.abs(x[i]));return v;
      };
      const delta=(x,y,lo=0,hi=x.length)=>{
        eq(x.length,y.length,'sample count');
        let v=0;for(let i=lo;i<hi;i++)v=Math.max(v,Math.abs(x[i]-y[i]));return v;
      };
      function synth(pitches){
        const signal=new Float64Array(clipLength);
        for(const [j,[a,b]] of windows.entries())for(let i=a*48;i<b*48;i++){
          const n=i-a*48;
          // Independent two-note score oracle, not app plan or browser MIDI.
          signal[i]=.13*Math.min(1,n/480,(b*48-i-1)/1152)*Math.sin(2*Math.PI*hz(pitches[j])*n/rate);
        }
        return signal;
      }
      ok(Off,'OfflineAudioContext unavailable');
      const results=[],equivalence={};
      let total=0;
      for(const [id,s] of Object.entries(spec)){
        const study=getStudy(id),samples={};
        eq([study.low.midi,study.low.name],s.lower,id+' lower notation');
        for(const mode of ['full','fold'])for(const pair of ['a','b']){
          const tag=id+'/'+mode+'/'+pair,upper=s[mode][pair];
          const written=study.pairs.find(row=>row.id===pair)[mode==='full'?'upper':'foldedUpper'];
          eq([written.midi,written.name],upper,tag+' spelling and pitch');
          const plan=auditionPlan(id,pair,mode);
          ok(plan,tag+' missing plan');
          eq([plan.caseId,plan.pair,plan.view,plan.sampleRate,plan.durationMs,plan.durationSamples],
            [id,pair,mode,rate,800,clipLength],tag+' identity/rate');
          eq(plan.events.length,2,tag+' note count');
          const pitches=[s.lower[0],upper[0]];
          for(const [j,e] of plan.events.entries()){
            const [a,b]=windows[j];
            eq([e.id,e.role,e.midi,e.atMs,e.endMs,e.startSample,e.endSample,e.attackMs,e.releaseMs,e.gain,e.wave],
              [j?'upper':'lower','note',pitches[j],a,b,a*48,b*48,10,24,.13,'sine'],tag+' precise event '+j);
            ok(Math.abs(e.hz-hz(pitches[j]))<1e-10,tag+' note tuning');
          }
          const direct=renderCompoundIntervalSamples(plan);
          ok(direct instanceof Float32Array&&direct.length===clipLength,tag+' generator float samples');
          const off=new Off(1,origin+clipLength+tail,rate);
          const handle=scheduleCompoundIntervalSamples(off,plan,{origin:origin/rate,destination:off.destination});
          ok(handle&&handle.origin===origin/rate&&handle.durationSamples===clipLength,tag+' cannot schedule native graph');
          const rendered=(await off.startRendering()).getChannelData(0),actual=rendered.slice(origin,origin+clipLength);
          const waveError=delta(actual,synth(pitches)),graphError=delta(actual,direct);
          ok(waveError<2e-5&&graphError<2e-6,tag+' native sample error '+[waveError,graphError]);
          ok(max(rendered,0,origin+3840)<1e-8&&max(actual,15840,19200)<1e-8&&max(rendered,origin+34560)<1e-8,
            tag+' lost lead/mid/rest/tail silence');
          ok(max(actual,4320,14688)>.12&&max(actual,19680,33408)>.12,tag+' missing sustained notes');
          samples[mode+pair]=actual;
          results.push({id,mode,pair,spelling:upper[1],pitches,clipSamples:actual.length,waveError,graphError});
          total+=actual.length;
        }
        const e={fullDelta:delta(samples.fulla,samples.fullb),foldDelta:delta(samples.folda,samples.foldb),
          lowerDelta:delta(samples.fulla,samples.folda,0,19200),upperDelta:delta(samples.fulla,samples.folda,19200),
          semitones:s.full.a[0]-s.lower[0],foldedSemitones:s.fold.a[0]-s.lower[0]};
        ok(e.fullDelta===0&&e.foldDelta===0,id+' enharmonic written choice altered emitted samples');
        ok(e.lowerDelta===0&&e.upperDelta>.09,id+' fold must change upper sound only');
        eq(e.semitones-e.foldedSemitones,12,id+' actual octave change');
        equivalence[id]=e;
      }
      return {sampleRate:rate,clipSamplesCompared:total,maxWaveError:Math.max(...results.map(r=>r.waveError)),
        results,equivalence,scope:'authored clips and native engine samples, not live device or music-learning outcomes'};
    },{spec:CASES,rate:RATE,clipLength:length,windows:EVENTS});
    console.log(JSON.stringify({engine:run.engine,browserVersion:run.browser.version(),...result},null,2));
  }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
