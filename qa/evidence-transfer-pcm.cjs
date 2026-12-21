/* M350 native 48 kHz waveform and independent source-identity witness.
 * Browser-executed Web Audio is not equipment, hearing, or learning evidence.
 */
const A=require('node:assert/strict');
const {existsSync}=require('node:fs');
const {spawn}=require('node:child_process');
const {join,resolve}=require('node:path');
const rate=48_000, hz=midi=>440*2**((midi-69)/12);
const stations=['rhythm','flute','interval'];
const sl=ms=>Math.round(ms*48);
const R={
 guide:{base:[2,1,1,2,2],scale:[4,2,2,4,4],notes:[60,null,64,67,62],cell:220,tempo:440,meter:4},
 transfer:{base:[2,4,2,2,2],scale:[1,2,1,1,1],notes:[62,69,null,65,64],cell:185,tempo:92.5,meter:3},
};
const osc=(at,end,frequency,gain,attack,release)=>[sl(at),sl(end),frequency,gain,sl(attack),sl(release)];
function rhythm(id,tempo){
 const r=R[id],cell=tempo?r.tempo:r.cell,steps=tempo?r.base:r.scale;
 let t=100;
 const notes=[];
 for(const [i,n] of steps.entries()){
  const end=t+n*cell,midi=r.notes[i];
  if(midi!==null)notes.push(osc(t,end,hz(midi),.12,8,28));
  t=end;
 }
 const clicks=[];
 for(let i=0,at=100;at<t;i++,at+=2*cell){
  const accent=i%r.meter===0;
  clicks.push(osc(at,at+18,accent?1560:1080,accent?.075:.047,1,14));
 }
 return {length:sl(t+100),components:[...notes,...clicks],notes,clicks};
}
const fluteGains={bright:[[1,.052],[2,.125]],octave:[[2,.125],[4,.032]]};
function flute(id,octave){
 const base=hz(id==='guide'?67:69);
 return {length:43200,base,components:fluteGains[octave?'octave':'bright'].map(([n,g])=>osc(80,800,n*base,g,12,38))};
}
function interval(id,fold=false){
 const lower=id==='guide'?60:62, upper=(id==='guide'?76:77)-(fold?12:0);
 return {length:38400,spelling:id==='guide'?['C4',fold?'E4':'E5',fold?'F♭4':'F♭5']:
  ['D4',fold?'E♯4':'E♯5',fold?'F4':'F5'],
  components:[osc(80,330,hz(lower),.13,10,24),osc(400,720,hz(upper),.13,10,24)]};
}
const sampleAt=(recipe,i)=>recipe.components.reduce((sum,[at,end,frequency,gain,attack,release])=>{
 const p=i-at;
 return i<at||i>=end?sum:sum+gain*Math.min(1,p/attack,(end-1-i)/release)*Math.sin(2*Math.PI*frequency*p/rate);
},0);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function open(){
 const engine=process.env.QA_BROWSER??'chromium';
 A.ok(['chromium','webkit'].includes(engine),'set QA_BROWSER to chromium or webkit');
 const cwd=resolve(__dirname,'..');
 const cache=process.env.PLAYWRIGHT_BROWSERS_PATH??resolve(cwd,'../recovered-browsers');
 const known=join(cache,engine==='webkit'?'webkit-2336/pw_run.sh':'chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell');
 if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(cache))process.env.PLAYWRIGHT_BROWSERS_PATH=cache;
 const port=Number(process.env.QA_PORT??(7131+process.pid%500));
 A.ok(Number.isInteger(port)&&port>=1025&&port<=65535,'invalid fixture port');
 const origin='http://127.0.0.1:'+port;
 let stdout='',stderr='',browser;
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',b=>stdout+=b);
 server.stderr.on('data',b=>stderr+=b);
 const close=async()=>{try{await browser?.close();}finally{server.kill();}};
 try{
  for(let i=0;i<100&&!stdout.includes(origin);i++){
   A.equal(server.exitCode,null,'production server exited '+stderr); await sleep(40);
  }
  A.ok(stdout.includes(origin),'production server not ready '+stderr);
  for(const route of ['/evidence-transfer.html','/src/evidence-transfer-model.js','/src/evidence-transfer-audio.js','/src/evidence-transfer-scene.js']){
   A.equal((await fetch(origin+route,{method:'HEAD'})).status,200,route+' missing from production entry point');
  }
  browser=await require('playwright')[engine].launch({headless:true,
   executablePath:process.env.BROWSER_EXECUTABLE||(existsSync(known)?known:undefined),
   ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  return {browser,engine,origin,close};
 }catch(e){await close();throw e;}
}
const recipes=Object.fromEntries(['guide','transfer'].map(id=>[id,{
 rhythm:{a:rhythm(id,id==='transfer'),b:rhythm(id,id==='guide')},
 flute:{a:flute(id,id==='guide'),b:flute(id,id==='transfer')},
 interval:{a:interval(id),b:interval(id)},
}]));
const answers={
 guide:{rhythm:['click-grid','a-keeps-beats'],flute:['partial-floor','a-octave'],interval:['written-spelling','same-sound-different-spelling']},
 transfer:{rhythm:['click-grid','b-keeps-beats'],flute:['partial-floor','b-octave'],interval:['written-spelling','same-sound-different-spelling']},
};
module.exports={open,rate,recipes,sampleAt,answers};
if(require.main===module)(async()=>{
 const run=await open();
 try{
  const page=await run.browser.newPage();
  await page.goto(run.origin+'/assets/overtone.svg');
  const result=await page.evaluate(async({recipes,rate,R})=>{
   const {getClip,getWitness}=await import('/src/evidence-transfer-model.js');
   const {renderEvidenceTransferSamples,scheduleEvidenceTransferSamples}=await import('/src/evidence-transfer-audio.js');
   const rhythms=await import('/src/rhythmic-scaling-model.js'),wind=await import('/src/flute-octave-model.js'),intervals=await import('/src/compound-interval-model.js');
   const {renderRhythmicScalingSamples}=await import('/src/rhythmic-scaling-audio.js');
   const {renderFluteOctaveSamples}=await import('/src/flute-octave-audio.js');
   const {renderCompoundIntervalSamples}=await import('/src/compound-interval-audio.js');
   const Off=window.OfflineAudioContext??window.webkitOfflineAudioContext;
   const ok=(yes,msg)=>{if(!yes)throw Error(msg);};
   const eq=(a,b,msg)=>ok(JSON.stringify(a)===JSON.stringify(b),msg+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
   const render={rhythm:renderRhythmicScalingSamples,flute:renderFluteOctaveSamples,interval:renderCompoundIntervalSamples};
   function originals(id){
    let draft=rhythms.emptyDraft(id);
    R[id].scale.forEach((value,index)=>draft=rhythms.update(id,draft,{type:'steps',index,value}));
    draft=rhythms.update(id,draft,{type:'basis',value:'scale-each-on-fixed-grid'});
    const sources=id==='guide'?['draft','tempo-only']:['tempo-only','draft'];
    return {
     rhythm:Object.fromEntries(['a','b'].map((side,i)=>[side,rhythms.auditionPlan(id,sources[i],draft)])),
     flute:Object.fromEntries(['a','b'].map(side=>[side,wind.auditionPlan(id,side)])),
     interval:Object.fromEntries(['a','b'].map(side=>[side,intervals.auditionPlan(id,side,'full')])),
    };
   }
   function independentlyMix(r){
    const signal=new Float64Array(r.length);
    for(const [at,end,f,g,attack,release] of r.components){
     for(let i=at;i<end;i++){
      const j=i-at;
      signal[i]+=g*Math.min(1,j/attack,(end-1-i)/release)*Math.sin(2*Math.PI*f*j/rate);
     }
    }
    return signal;
   }
   function delta(a,b){
    eq(a.length,b.length,'matched sample count');
    let out=0;
    for(let i=0;i<a.length;i++)out=Math.max(out,Math.abs(a[i]-b[i]));
    return out;
   }
   function peak(a,l,r){
    let out=0;
    for(let i=l;i<r;i++)out=Math.max(out,Math.abs(a[i]));
    return out;
   }
   // Jointly fit the three independent sinusoidal bins, no FFT-window
   // leakage counted as old f. Include sine and cosine phase in each bin.
   function fit(signal,base){
    const n=6,M=Array.from({length:n},()=>Array(n+1).fill(0));
    for(let i=9001;i<33001;i+=3){
     const x=[1,2,4].flatMap(h=>{
      const a=2*Math.PI*base*h*(i-3840)/rate;
      return [Math.sin(a),Math.cos(a)];
     });
     for(let row=0;row<n;row++){
      for(let col=0;col<n;col++)M[row][col]+=x[row]*x[col];
      M[row][n]+=x[row]*signal[i];
     }
    }
    for(let k=0;k<n;k++){
     const pivot=M[k][k];ok(Math.abs(pivot)>1,'degenerate fit');
     for(let c=k;c<=n;c++)M[k][c]/=pivot;
     for(let row=0;row<n;row++)if(row!==k){
      const d=M[row][k];
      for(let c=k;c<=n;c++)M[row][c]-=d*M[k][c];
     }
    }
    return [0,2,4].map(j=>Math.hypot(M[j][n],M[j+1][n]));
   }
   ok(typeof Off==='function','OfflineAudioContext missing');
   const rows=[],comparisons={};let count=0;
   for(const [id,byStation] of Object.entries(recipes)){
    const previous=originals(id);
    comparisons[id]={};
    for(const [station,expected] of Object.entries(byStation)){
     const audio={};
     for(const [side,recipe] of Object.entries(expected)){
      const tag=id+'/'+station+'/'+side,clip=getClip(id,station,side);
      ok(clip&&clip.kind===station,tag+' missing or misrouted composite clip');
      const original=previous[station][side];
      eq(clip.plan,original,tag+' production source plan changed');
      const samples=renderEvidenceTransferSamples(clip),legacy=render[station](original);
      ok(samples instanceof Float32Array&&samples.length===recipe.length,tag+' broken composite samples');
      const directDelta=delta(samples,legacy);
      ok(directDelta===0,tag+' direct composite audio altered legacy waveform');
      const lead=3120,tail=4560;
      const off=new Off(1,lead+recipe.length+tail,rate);
      const handle=scheduleEvidenceTransferSamples(off,clip,{origin:lead/rate,destination:off.destination});
      ok(handle&&handle.durationSamples===recipe.length,tag+' composite native schedule failed');
      const entirety=(await off.startRendering()).getChannelData(0);
      audio[side]=entirety.slice(lead,lead+recipe.length);
      const nativeError=delta(audio[side],legacy),waveError=delta(audio[side],independentlyMix(recipe));
      ok(nativeError<2e-6&&waveError<2e-6,tag+' native waveform differs from known samples '+[nativeError,waveError]);
      ok(peak(entirety,0,lead+recipe.components[0][0])<1e-8&&peak(entirety,lead+recipe.length,entirety.length)<1e-8,
        tag+' pre/post clip silence altered');
      count+=recipe.length;
      rows.push({id,station,side,samples:recipe.length,directDelta,nativeError,waveError});
     }
     if(station==='rhythm'){
      eq(expected.a.notes,expected.b.notes,id+' independent melody note schedule not matched');
      const union=[...expected.a.clicks,...expected.b.clicks];
      let nonClick=0,compared=0;
      for(let i=0;i<audio.a.length;i++)if(union.every(([at,end])=>i<at||i>=end)){
       compared++;nonClick=Math.max(nonClick,Math.abs(audio.a[i]-audio.b[i]));
      }
      const waveDelta=delta(audio.a,audio.b);
      ok(nonClick<1e-8&&waveDelta>.02&&compared>audio.a.length*.8,id+' rhythm clip difference is not limited to click windows');
      const witness=getWitness(id,station,'click-grid');
      eq([witness.rows[0].a,witness.rows[0].b],
       Object.values(expected).map(recipe=>(recipe.clicks[1][0]-recipe.clicks[0][0])/48+' ms'),id+' evidence not backed by click samples');
      comparisons[id][station]={waveDelta,nonClick,nonClickSamples:compared,beatPositions:Object.values(expected).map(e=>e.clicks.map(c=>c[0]/48))};
     }else if(station==='flute'){
      const spectra={a:fit(audio.a,expected.a.base),b:fit(audio.b,expected.b.base)};
      const oct=id==='guide'?spectra.a:spectra.b,bright=id==='guide'?spectra.b:spectra.a;
      const near=(a,b)=>Math.abs(a-b)<2e-6;
      ok(near(bright[0],.052)&&near(bright[1],.125)&&near(bright[2],0)&&near(oct[0],0)&&near(oct[1],.125)&&near(oct[2],.032),
       id+' measured spectra do not support lowest-component vs fixed upper level inference');
      comparisons[id][station]=spectra;
     }else{
      const waveDelta=delta(audio.a,audio.b);
      ok(waveDelta===0,id+' enharmonic pair differs in the engine');
      const witness=getWitness(id,station,'written-spelling');
      eq([witness.rows[0].a,witness.rows[1].a,witness.rows[1].b],expected.a.spelling,id+' written proof changed');
      comparisons[id][station]={waveDelta,storedSpelling:expected.a.spelling};
     }
    }
   }
   return {sampleRate:rate,clipSamplesCompared:count,maxWaveError:Math.max(...rows.map(r=>r.waveError)),
    maxLegacyDelta:Math.max(...rows.map(r=>r.directDelta)),rows,comparisons,scope:'software and 48k native browser graph, not device audio or learner outcomes'};
  },{recipes,rate,R});
  console.log(JSON.stringify({engine:run.engine,browserVersion:run.browser.version(),...result},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
