// Browser-only QA dependency: Playwright (or playwright-core + BROWSER_EXECUTABLE).
// Optional: QA_SOURCE_ROOT=<isolated repo/dist>, QA_TECHNICAL_ONLY=1, QA_CAPTURE_DIR=<private output>.
// The ephemeral loopback server reads only the six room sources; external requests are blocked.
const assert=require('node:assert/strict');
const {readFile,mkdir,writeFile}=require('node:fs/promises');
const {createServer}=require('node:http');
const {once}=require('node:events'),{createHash}=require('node:crypto');
const {join,resolve}=require('node:path');
let pw; try{pw=require('playwright');}catch{pw=require('playwright-core');}
const path='/choir-tuning-loft.html', root=resolve(process.env.QA_SOURCE_ROOT||resolve(__dirname,'..'));
const captures=process.env.QA_CAPTURE_DIR&&resolve(process.env.QA_CAPTURE_DIR);
const technicalOnly=process.env.QA_TECHNICAL_ONLY==='1';
const files=new Set([path,...['-game.js','-scene.js','-audio.js','-model.js','.css'].map(s=>'/src/choir-tuning-loft'+s)]);
const server=createServer(async(req,res)=>{
 if(!files.has(req.url))return void res.writeHead(req.url==='/assets/overtone.svg'?204:404).end();
 const type=req.url.endsWith('.html')?'text/html':req.url.endsWith('.css')?'text/css':'text/javascript';
 try{res.writeHead(200,{'content-type':`${type}; charset=utf-8`});res.end(await readFile(join(root,req.url)));}
 catch(e){if(!res.headersSent)res.writeHead(500);res.end();}
});
const $=(p,id)=>p.locator('#ct-'+id);
const N=f=>f!==0&&Math.abs(f)<1e-5?+f.toPrecision(4):+f.toFixed(6),expected=(m,c)=>440*Math.exp((m-69+c/100)*Math.log(2)/12);
const near=(a,b,t,msg)=>assert.ok(Math.abs(a-b)<t,`${msg||'expected approximate'}: ${a} vs ${b} ±${t}`);
const perRound={guide:{m:67,other:62,drift:-24,fixed:1,current:0,partial:1,correct:24},transfer:{m:63,other:70,drift:27,fixed:0,current:1,partial:2,correct:-27}};
async function prepare(page,origin){
 const errs=[];page.on('pageerror',e=>errs.push(String(e)));
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto(origin+path);await $(page,'target').locator('option').nth(3).waitFor({state:'attached'});return errs;
}
const drawFrame=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
async function shot(p,name){if(captures){await mkdir(captures,{recursive:true});await p.screenshot({path:join(captures,name+'.png'),fullPage:true});}}
async function snapshot(page){
 const snap=await page.evaluate(()=>({image:document.querySelector('canvas').toDataURL(),info:document.querySelector('#ct-info').textContent,
 score:document.querySelector('#ct-score').textContent,result:document.querySelector('#ct-result').textContent,
 proof:document.querySelector('#ct-proof').textContent,hover:document.querySelector('#ct-target').title}));
 snap.image=createHash('sha256').update(snap.image).digest('hex');return snap;
}
async function draft(p,voice,cents,reason='gap'){
 await $(p,'target').selectOption(String(voice));await $(p,'cents').fill(String(cents));
 await p.locator(`[name=reason][value=${reason}]`).check();
}
async function grade(p,pass){
 await $(p,'grade').click();assert.equal(await $(p,'result').getAttribute('data-pass'),String(pass));
}
async function currentNodes(p){return p.evaluate(()=>window.audit.at(-1)?.a??[]);}
async function auditListeningUI(browser,origin){
 const ctx=await browser.newContext({viewport:{width:320,height:720},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const p=await ctx.newPage();
 await p.addInitScript(()=>{
  const A=window.AudioContext, start=OscillatorNode.prototype.start, map=new WeakMap();window.audit=[];
  window.AudioContext=class extends A{constructor(...a){super(...a);map.set(this,[]);}};
  OscillatorNode.prototype.start=function(t){
   const a=map.get(this.context);if(a){if(window.audit.at(-1)?.t!==t)window.audit.push({t,a:[]});window.audit.at(-1).a.push(this.frequency.value);}
   return start.apply(this,arguments);
  };
 });
 const errs=await prepare(p,origin);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await $(p,'transfer').isDisabled(),true);
 assert.equal(await $(p,'measure').locator('tr').count(),0);
 await $(p,'canvas').scrollIntoViewIfNeeded();
 const pt=await p.evaluate(async()=>{const s=await import('/src/choir-tuning-loft-scene.js'),m=await import('/src/choir-tuning-loft-model.js');
  const r=document.querySelector('canvas').getBoundingClientRect(),a=s.hotspots(r.width,r.height,m.ROUNDS.guide).find(x=>x.kind==='seat'&&x.i===2).point;
  return{x:r.x+a[0],y:r.y+a[1]};});
 await p.touchscreen.tap(pt.x,pt.y);
 assert.equal(await $(p,'seats').locator('button').nth(2).getAttribute('aria-pressed'),'true');
 await $(p,'before').tap();await p.waitForFunction(()=>window.audit.length===1);assert.equal((await currentNodes(p)).length,6);
 await drawFrame(p);const a=await snapshot(p);await p.waitForTimeout(317);const b=await snapshot(p);assert.deepEqual(a,b);
 assert.equal(a.result,'');assert.equal(a.proof,'');
 await p.keyboard.press('Escape');assert.equal(await $(p,'stop').isDisabled(),true);
 // A true quiet but wrong-reference audition is not a legal repair.
 await draft(p,1,-24);await $(p,'after').tap();await p.waitForFunction(()=>window.audit.length===2);const w=await currentNodes(p);near(w[0],w[3],1e-6,'wrong guide moves the fixed voice and silences target beat');
 await p.keyboard.press('Escape');await grade(p,false);
 await $(p,'voices').locator('button').nth(1).tap();await draft(p,0,0,'withdraw');
 await $(p,'before').tap();await p.waitForFunction(()=>window.audit.length===3);assert.equal((await currentNodes(p)).length,3);
 await p.keyboard.press('Escape');await grade(p,false);
 await draft(p,0,24,'withdraw');await grade(p,false);
 await $(p,'voices').locator('button').nth(1).tap();
 await draft(p,0,21);await grade(p,false);
 for(const d of [22,24,26]){await draft(p,0,d);await grade(p,true);}
 await $(p,'transfer').tap();assert.equal(await $(p,'proof').textContent(),'');assert.equal(await $(p,'result').textContent(),'');
 const three=await $(p,'voices').locator('[aria-pressed=true]').count();assert.equal(three,3);
 await $(p,'seats').locator('button').nth(0).tap();
 await $(p,'before').tap();await p.waitForFunction(()=>window.audit.length===4);const all=await currentNodes(p);assert.equal(all.length,9);
 await p.keyboard.press('Escape');await $(p,'voices').locator('button').nth(2).tap();
 await drawFrame(p);const baseline=await snapshot(p);await draft(p,1,-27);await drawFrame(p);const authored=await snapshot(p);assert.deepEqual(baseline,authored);
 await $(p,'before').tap();await p.waitForFunction(()=>window.audit.length===5);await drawFrame(p);
 const originalPlaying=await snapshot(p);await p.keyboard.press('Escape');
 await $(p,'after').tap();await p.waitForFunction(()=>window.audit.length===6);const clean=await currentNodes(p);
 await drawFrame(p);assert.deepEqual(originalPlaying,await snapshot(p));
 near(clean[0],expected(63,0),.00002);near(clean[3],expected(51,0),.00002);near(clean[0],clean[4],1e-6);
 await p.keyboard.press('Escape');await grade(p,true);assert.equal(await $(p,'result').getAttribute('data-mode'),'draft');
 assert.match(await $(p,'proof').textContent(),/4\.89 Hz.*0\.00 Hz/);
 assert.equal(await $(p,'measure').locator('tr').count(),0);
 await shot(p,'loft-listening-transfer');
 await draft(p,1,-30);await grade(p,false);
 await draft(p,0,27);await $(p,'after').tap();await p.waitForFunction(()=>window.audit.length===7);const wronglyQuiet=await currentNodes(p);
 near(wronglyQuiet[0],wronglyQuiet[4],1e-6);await p.keyboard.press('Escape');await grade(p,false);
 for(const d of [-29,-25]){await draft(p,1,d);await grade(p,true);}
 assert.deepEqual(errs,[]);await ctx.close();
 return {guide:{original:true,snapshotInvariant:true,quietWrongRejected:true},transfer:{pairCorrectedNodes:clean,initialVoiceCount:three,allInitialNodes:all.length,quietWrongRejected:true,pregradeDraftInvisible:true,identicalPlayingCanvas:true},width:320};
}
async function auditAcoustics(p){
 // Spawn real Web Audio offline, using the production controller and each production plan.
 const metrics=await p.evaluate(async({perRound})=>{
  const {ROUNDS,plan,study}=await import('/src/choir-tuning-loft-model.js');
  const {loftAudio}=await import('/src/choir-tuning-loft-audio.js');
  const checks={};const out={};const sr=48000;
  const oscStart=OscillatorNode.prototype.start;
  const ideal=(m,c=0)=>440*Math.exp((m-69+c/100)*Math.log(2)/12);
  const mono=b=>{const l=b.getChannelData(0),r=b.getChannelData(1);return Float32Array.from(l,(s,i)=>(s+r[i])*.5);};
  const rms=(wave)=>Math.sqrt(wave.reduce((a,b)=>a+b*b,0)/wave.length);
  async function render(r,draft,seat,voices,adjusted){
   const offline=new OfflineAudioContext(2,sr*4,sr),hz=[];let panning=[];
   const api={state:'running',currentTime:0,destination:offline.destination,
    createGain:()=>offline.createGain(),createOscillator:()=>{const t=offline.createOscillator();t.start=(...a)=>{hz.push(t.frequency.value);return oscStart.apply(t,a);};return t;},
    createStereoPanner:()=>{const q=offline.createStereoPanner();panning.push(q.pan);return q;}};
   const playback=loftAudio(()=>api),model=plan(r,{seat,voices},draft,adjusted);
   if(!await playback.play(model))throw Error('Offline graph rejected');
   const sample=await offline.startRendering();playback.stop();
   return {hz,pan:panning.map(p=>p.value),model,wave:mono(sample),left:rms(sample.getChannelData(0)),right:rms(sample.getChannelData(1))};
  }
  function power(w,hz){
   let a=0,b=0,n=0,s=0;const lo=Math.floor(sr*.32),hi=Math.ceil(sr*3.15);
   for(let i=lo;i<hi;i+=8){const win=.5-.5*Math.cos(2*Math.PI*(i-lo)/(hi-lo)),v=w[i]*win,t=hz*2*Math.PI*i/sr;
    a+=v*Math.cos(t);b+=v*Math.sin(t);n+=win;s++;}
   return 2*Math.hypot(a,b)/n;
  }
  function peak(w,lo,hi){
   let best={f:0,a:0};for(let f=lo;f<=hi;f+=.025){const a=power(w,f);if(a>best.a)best={f,a};}return best;
  }
  function envelope(w,carrier){
   // Independent centered 100 ms Hann quadrature demodulator. Squared narrow-band envelope estimates beat rate, not a subaudio spectral line.
   const N=Math.floor(sr*.12/8),half=Math.floor(N/2);const omega=carrier*2*Math.PI/sr;
   const win=Float64Array.from({length:N},(_,j)=>.5-.5*Math.cos(2*Math.PI*j/(N-1)));const sum=win.reduce((a,b)=>a+b,0);
   return Array.from({length:273},(_,k)=>{
    const at=Math.round((.36+k*.01)*sr);let a=0,b=0;
    for(let j=0;j<N;j++){const i=at+(j-half)*8,x=w[i]*win[j],t=omega*i;a+=x*Math.cos(t);b+=x*Math.sin(t);}
    return (a*a+b*b)*4/(sum*sum);
   });
  }
  function fitSlowBeat(w,one,two){
  const env=envelope(w,(one+two)/2);let best={f:0,contrast:0,error:Infinity};
  for(let f=.3;f<=.82;f+=.001){
   const basis=env.map((_,i)=>[1,Math.cos(2*Math.PI*f*i*.01),Math.sin(2*Math.PI*f*i*.01)]);
   const a=Array.from({length:3},(_,i)=>Array.from({length:4},(_,j)=>basis.reduce((s,row,k)=>s+row[i]*(j===3?env[k]:row[j]),0)));
   for(let i=0;i<3;i++){
    const scale=a[i][i];for(let k=i;k<4;k++)a[i][k]/=scale;
    for(let j=0;j<3;j++)if(j!==i){const scale=a[j][i];for(let k=i;k<4;k++)a[j][k]-=scale*a[i][k];}
   }
   const x=a.map(row=>row[3]);const error=basis.reduce((s,row,k)=>s+(env[k]-row.reduce((v,c,i)=>v+c*x[i],0))**2,0)/env.length;
   if(error<best.error)best={f,contrast:Math.hypot(x[1],x[2])/x[0],error};
  }
  return best;
 }
 function envelopePeaks(w,one,two,band){
   const env=envelope(w,(one+two)/2),avg=env.reduce((a,b)=>a+b,0)/env.length;
   let best={f:0,contrast:0};
   for(let f=band[0];f<=band[1];f+=.005){
    let a=0,b=0,den=0;for(let i=0;i<env.length;i++){const win=.5-.5*Math.cos(2*Math.PI*i/(env.length-1)),v=(env[i]-avg)*win,t=2*Math.PI*f*i*.01;a+=v*Math.cos(t);b+=v*Math.sin(t);den+=win;}
    const contrast=2*Math.hypot(a,b)/den/avg;if(contrast>best.contrast)best={f,contrast};
   }return best;
  }
  for(const [name,v] of Object.entries(perRound)){
   const r=ROUNDS[name];const fixed=ideal(v.m),deviant=ideal(v.m,v.drift),delta=deviant-fixed;
   const repairs=[],falsePass=[];
   for(let i=0;i<3;i++)for(let j=-40;j<=40;j++)if(study(r,{voice:i,cents:j}).pass){if(i===v.current)repairs.push(j);else falsePass.push([i,j]);}
   checks[name]={repairs,falsePass,invalid:[null,{voice:v.current,cents:v.correct+.1},{voice:v.current,cents:'0'},{voice:3,cents:v.correct},{voice:v.current,cents:41}].map(d=>study(r,d).pass),
    signed:study(r,{voice:v.current,cents:v.correct}).before,wrongGap:study(r,{voice:v.fixed,cents:v.drift}).after,
    partials:[study(r,{voice:v.current,cents:v.correct}).partial,study(r,{voice:v.current,cents:v.correct}).referencePartial]};
   const first=await render(r,null,1,[0,1],false), moved=await render(r,null,name==='guide'?2:0,[0,1],false);
   const repaired=await render(r,{voice:v.current,cents:v.correct},name==='guide'?2:0,[0,1],true);
   const wrong=await render(r,{voice:v.fixed,cents:v.drift},1,[0,1],true);
   const solo=await render(r,null,1,[v.current],false);
   const absentTrackEdit=await render(r,{voice:v.fixed,cents:v.drift},1,[v.current],true);
   const soloDelta=solo.wave.reduce((state,s,i)=>{
    const delta=Math.abs(s-absentTrackEdit.wave[i]);state.max=Math.max(state.max,delta);state.energy+=delta*delta;return state;
   },{max:0,energy:0});
   const soloAbsentTrack={samePlan:JSON.stringify(solo.model)===JSON.stringify(absentTrackEdit.model),
    sameOscillators:JSON.stringify(solo.hz)===JSON.stringify(absentTrackEdit.hz),max:soloDelta.max,
    rms:Math.sqrt(soloDelta.energy/solo.wave.length)};
   const edgePlans=[-2,2].map(c=>plan(r,{seat:1,voices:[0,1]},{voice:v.current,cents:v.correct+c},true));
   const edgeHz=edgePlans.map(q=>({fixed:q.events[v.fixed].f,comparison:q.events[v.current].partials[v.partial-1].f}));
   const fixedPeak=peak(first.wave,fixed-.38,fixed+.38),driftPeak=peak(first.wave,deviant-.38,deviant+.38);
   const correctedFixed=peak(repaired.wave,fixed-.38,fixed+.38);
   const low=v.partial===2?peak(repaired.wave,fixed/2-.38,fixed/2+.38):null;
   let distractor=null;
   if(v.partial===2){
    const play=await render(r,{voice:v.current,cents:v.correct},1,[0,1,2],true),far=1.5*fixed,bed=ideal(v.other);
    // The two peaks are only ~0.53 Hz apart over 2.7 seconds. Their schedules are exact; same-cycle envelope bins have small window bias.
    const env=fitSlowBeat(play.wave,far,bed);
    distractor={thirdHarmonic:far,extraFundamental:bed,expected:far-bed,observed:env,osc:play.hz};
   }
   out[name]={fixed,delta,deviant,first:first.hz,moved:moved.hz,repaired:repaired.hz,wrong:wrong.hz,fixedPeak,driftPeak,correctedFixed,low,
    am:envelopePeaks(first.wave,fixed,deviant,[3.5,6.2]),amMoved:envelopePeaks(moved.wave,fixed,deviant,[3.5,6.2]),
    edgeHz,soloAbsentTrack,atDifference:power(first.wave,Math.abs(delta)),correctedAM:envelopePeaks(repaired.wave,fixed,fixed,[3.5,6.2]),
    soloAM:envelopePeaks(solo.wave,deviant,deviant,[3.5,6.2]),spatial:{from:[first.pan,first.left,first.right],to:[moved.pan,moved.left,moved.right]},distractor};
  }
  return {checks,out};
 },{perRound});
 for(const [name,v] of Object.entries(perRound)){
  const g=metrics.checks[name],m=metrics.out[name];assert.deepEqual(g.repairs,[-2,-1,0,1,2].map(d=>v.correct+d));assert.deepEqual(g.falsePass,[]);assert.ok(g.invalid.every(ok=>!ok));
  near(g.signed,m.delta,1e-10);near(g.wrongGap,0,1e-10);
  assert.deepEqual(g.partials,[v.partial,1]);assert.ok(m.soloAbsentTrack.samePlan&&m.soloAbsentTrack.sameOscillators);assert.ok(m.soloAbsentTrack.max<.000001,JSON.stringify(m.soloAbsentTrack));
  assert.equal(m.first[v.fixed*3],m.repaired[v.fixed*3]);
  m.edgeHz.forEach(({fixed,comparison},i)=>{near(fixed,m.fixed,1e-10);near(comparison,expected(v.m,i?2:-2),1e-10);});
  assert.deepEqual(m.first,m.moved);assert.notDeepEqual(m.spatial.from,m.spatial.to);
  near(m.fixedPeak.f,m.fixed,.045);near(m.driftPeak.f,m.deviant,.045);near(m.correctedFixed.f,m.fixed,.045);
  assert.ok(m.fixedPeak.a>.005&&m.driftPeak.a>.005);
  if(v.partial===2){near(m.low.f,m.fixed/2,.04);assert.ok(m.low.a>.005);near(m.repaired[4],m.repaired[3]*2,1e-6);assert.ok(m.distractor.observed.contrast>.3);near(m.distractor.observed.f,m.distractor.expected,.012);}
  near(m.am.f,Math.abs(m.delta),.04);near(m.amMoved.f,Math.abs(m.delta),.04);assert.ok(m.am.contrast>.45&&m.amMoved.contrast>.45);
  assert.ok(m.atDifference<m.fixedPeak.a*.0001,`${name} has no material linear spectral tone at beat frequency`);
  assert.ok(m.correctedAM.contrast<.005&&m.soloAM.contrast<.005);
 }
 return metrics;
}
async function auditNumericUI(browser,origin){
 const n=await (await browser.newContext({viewport:{width:320,height:700},reducedMotion:'reduce'})).newPage();
 await n.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
 const defects=await prepare(n,origin);assert.ok(await $(n,'fallback').isVisible());assert.equal(await $(n,'canvas').isVisible(),false);
 await $(n,'seats').locator('button').nth(0).press('Space');assert.equal(await $(n,'seats').locator('button').nth(0).getAttribute('aria-pressed'),'true');
 assert.ok(await $(n,'seats').locator('button').nth(0).evaluate(e=>getComputedStyle(e).outlineWidth==='3px'));
 await $(n,'before').press('Enter');
 await n.waitForFunction(()=>document.querySelector('#ct-status').textContent.length>0&&!document.querySelector('#ct-stop').matches(':enabled'));
 await $(n,'muted').press('Space');await $(n,'before').press('Enter');assert.equal(await $(n,'stop').isDisabled(),true);
 const submitFromModelReadings=async(expectedVoice,expectedCents)=>{
  const box=$(n,'numeric'),summary=box.locator('summary'),rows=$(n,'measure').locator('tr');
  assert.equal(await rows.count(),0);assert.equal(await box.evaluate(e=>e.open),false);
  await summary.press('Enter');await rows.nth(2).waitFor({state:'visible'});
  const readings=await rows.evaluateAll(entries=>entries.map(e=>Array.from(e.querySelectorAll('td'),c=>Number(c.textContent))));
  const detuned=readings.flatMap(([nominal,observed],i)=>{
   const c=Math.round(1200*Math.log2(nominal/observed));return c?[{i,c}]:[];
  });
  assert.deepEqual(detuned,[{i:expectedVoice,c:expectedCents}]);
  await summary.press('Enter');await rows.first().waitFor({state:'detached'});
  await draft(n,detuned[0].i,detuned[0].c);await $(n,'grade').press('Space');
  assert.equal(await $(n,'result').getAttribute('data-pass'),'true');
  assert.equal(await $(n,'result').getAttribute('data-mode'),'numeric');
  return readings;
 };
 const guide=await submitFromModelReadings(0,24);
 await $(n,'transfer').press('Enter');assert.equal(await $(n,'proof').textContent(),'');
 const transfer=await submitFromModelReadings(1,-27);
 await shot(n,'loft-numeric-transfer');assert.deepEqual(defects,[]);await n.context().close();
 return {noCanvas:true,noAudio:true,keyboard:true,rowsOnlyOnOptIn:true,numericReceiptAfterClosing:true,guide,transfer};
}
(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening');const origin=`http://127.0.0.1:${server.address().port}`;
 let browser;
 try{
  browser=await pw.chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const acousticPage=await browser.newPage();const errors=await prepare(acousticPage,origin);
  const metrics=await auditAcoustics(acousticPage);assert.deepEqual(errors,[]);await acousticPage.context().close();
  const ui=technicalOnly?{}:{trustedMobile:await auditListeningUI(browser,origin),native:await auditNumericUI(browser,origin)};
  const report=JSON.stringify({...ui,...metrics},(k,v)=>typeof v==='number'?N(v):v,2)+'\n';
  if(captures){await mkdir(captures,{recursive:true});await writeFile(join(captures,'loft-independent-audio.json'),report);}
  process.stdout.write(report);
 }finally{await browser?.close();if(server.listening)await new Promise(done=>server.close(done));}
})().catch(e=>{console.error(e);process.exitCode=1;});
