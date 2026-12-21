// M356: real native 3D/UI interaction and 48 kHz output of the production scheduler.
// The authored single-bowl waveform is not instrument or physical-device validation.
'use strict';
const A=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {existsSync}=require('node:fs');
const {join,resolve}=require('node:path');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const RATE=48000, TICK=.125, ATTACK=.25, END=2;
const SPEC={
 guide:{bowl:'29',from:41,to:46,start:4,end:12,wrongStop:45,wrongStart:5},
 transfer:{bowl:'26',from:52,to:47,start:5,end:11,wrongStop:48,wrongStart:4},
};
const FILE='/timpani-change-deck.html', MODEL='/src/timpani-gliss-model.js',
 AUDIO='/src/timpani-gliss-audio.js', SCENE='/src/timpani-gliss-scene.js';
const modes=['gliss','silent','step'];
const hz=m=>440*2**((m-69)/12);
const $=(p,id)=>p.locator('#tgl-'+id);
async function open(){
 const engine=process.env.QA_BROWSER??'chromium';
 A.ok(['chromium','webkit'].includes(engine),'invalid browser engine');
 const root=resolve(__dirname,'..'),cache=process.env.PLAYWRIGHT_BROWSERS_PATH??resolve(root,'../recovered-browsers');
 const launcher=join(cache,engine==='webkit'?'webkit-2336/pw_run.sh':'chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell');
 if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(cache))process.env.PLAYWRIGHT_BROWSERS_PATH=cache;
 const port=Number(process.env.QA_PORT??(7311+process.pid%59));
 A.ok(Number.isInteger(port)&&port>1024&&port<65536,'invalid fixture port');
 const origin='http://127.0.0.1:'+port;
 let stdout='',stderr='',browser,serverError;
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',b=>stdout=(stdout+b).slice(-4096));
 server.stderr.on('data',b=>stderr=(stderr+b).slice(-4096));
 server.on('error',e=>serverError=e);
 const close=async()=>{try{await browser?.close();}finally{if(server.exitCode===null&&server.signalCode===null)server.kill();}};
 try{
  const banner='Overtone is ready at '+origin;
  for(let i=0;i<125&&!stdout.split('\n').includes(banner);i++){
   if(serverError)throw serverError;
   A.equal(server.exitCode,null,'source server exited: '+stderr);await sleep(40);
  }
  A.ok(stdout.split('\n').includes(banner),'own source server never advertised test port: '+stderr);
  for(const path of [FILE,MODEL,AUDIO,SCENE])A.equal((await fetch(origin+path,{method:'HEAD'})).status,200,path);
  browser=await require('playwright')[engine].launch({headless:true,
   executablePath:process.env.BROWSER_EXECUTABLE||(existsSync(launcher)?launcher:undefined),
   ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  return {browser,origin,engine,close};
 }catch(e){await close();throw e;}
}

async function audioProof(page){
 return page.evaluate(async({spec,modes,rate,tick,attack,end,modelPath,audioPath})=>{
  const {GLISS_CASES,glissPlan,gradeGliss}=await import(modelPath);
  const {scheduleTimpaniGliss}=await import(audioPath);
  const Off=window.OfflineAudioContext??window.webkitOfflineAudioContext;
  const ok=(v,msg)=>{if(!v)throw Error(msg);};
  const eq=(a,b,msg)=>ok(JSON.stringify(a)===JSON.stringify(b),msg+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
  const near=(a,b,eps,msg)=>ok(Math.abs(a-b)<=eps,msg+': '+a+' != '+b);
  ok(Off&&typeof scheduleTimpaniGliss==='function','production scheduler/native rendering required');
  const origin=.1,length=Math.round((origin+end+.3)*rate),bin=t=>Math.round((origin+t)*rate);
  const freq=m=>440*2**((m-69)/12);
  let checksumPositions=0, renders=0;
  async function render(plan,label){
   const off=new Off(1,length,rate);
   scheduleTimpaniGliss(off,plan,origin,off.destination);
   const result=await off.startRendering(), signal=result.getChannelData(0);
   ok(result.sampleRate===rate&&signal.length===length&&signal.every(Number.isFinite),label+' real finite PCM 48k');
   checksumPositions+=signal.length;renders++;
   return signal;
  }
  const peak=(s,a,b)=>{let m=0;for(let i=bin(a);i<bin(b);i++)m=Math.max(m,Math.abs(s[i]));return m;};
  const rms=(s,a,b)=>{let square=0;for(let i=bin(a);i<bin(b);i++)square+=s[i]**2;return Math.sqrt(square/(bin(b)-bin(a)));};
  function pitch(s,center,w=.088){
   const a=bin(center-w/2),b=bin(center+w/2), periods=[];
   for(let i=a+1;i<b;i++)if(s[i-1]<=0&&s[i]>0)periods.push((i-1-s[i-1]/(s[i]-s[i-1]))/rate-origin);
   ok(periods.length>=5,'missing stable audible crossings at '+center+'s: '+periods.length);
   return {hz:(periods.length-1)/(periods.at(-1)-periods[0]),mid:(periods[0]+periods.at(-1))*.5};
  }
  function delta(s,t,a,b){
   let m=0;for(let i=bin(a);i<bin(b);i++)m=Math.max(m,Math.abs(s[i]-t[i]));return m;
  }
  const cases={};
  for(const [id,x] of Object.entries(spec)){
   const item=GLISS_CASES[id], a=x.start*tick,b=x.end*tick,middle=(a+b)/2;
   const from=freq(x.from),to=freq(x.to);
   eq(item.drum,x.bowl,id+' same physical bowl');
   eq([item.sourceMidi,item.targetMidi,item.strikeTick,item.startTick,item.endTick,item.totalTicks],
     [x.from,x.to,2,x.start,x.end,16],id+' independently authored pitch/time');
   near(item.tickSeconds,tick,1e-12,id+' tick');
   const target={startTick:x.start,endTick:x.end,stopMidi:x.to}, samples={};
   for(const mode of modes){
    const draft={...target,mode}, plan=glissPlan(id,draft);
    eq(gradeGliss(id,draft).passed,mode==='gliss',id+'/'+mode+' intended action');
    near(plan.duration,end,1e-12,id+'/'+mode+' duration');
    eq([plan.travel.start,plan.travel.end,plan.travel.fromMidi,plan.travel.toMidi],[a,b,x.from,x.to],id+'/'+mode+' same sweep request');
    const spans=plan.voices.map(({at,end,startMidi,accent,tail})=>[at,end,startMidi,accent,tail]);
    eq(spans,mode==='silent'?[[attack,a,x.from,'strike','damp'],[b,end,x.to,'reattack','ring']]:[[attack,end,x.from,'strike','ring']],
      id+'/'+mode+' actual voice lifetimes');
    samples[mode]=await render(plan,id+'/'+mode);
    const signal=samples[mode];
    ok(peak(signal,-origin,attack)<1e-7,id+'/'+mode+' sound before score');
    ok(peak(signal,end+.06,end+.25)<1e-7,id+'/'+mode+' sound after authored end');
    const early=pitch(signal,attack+.082), late=pitch(signal,b+.11);
    near(early.hz,from,.7,id+'/'+mode+' initial sounding pitch');
    near(late.hz,to,.7,id+'/'+mode+' final sounding pitch');
   }
   const {gliss,silent,step}=samples;
   near(delta(gliss,step,0,a-.015),0,1e-6,id+' full shared pre-sweep response');
   // An equal mathematical exponential evaluated over different ramp lengths
   // is not bitwise portable across native AudioParam implementations.
   const preDampResidual=delta(gliss,silent,0,a-.095);
   near(preDampResidual,0,2e-6,id+' silent control changes material before damping');
   const rightAfter=a+.10,leftBefore=b-.10;
   ok(peak(silent,rightAfter,leftBefore)<1e-7,id+' damped control was not silent during move');
   const powers=[];
   for(let i=0;i<7;i++){
    const lo=rightAfter+(leftBefore-rightAfter)*i/7,hi=rightAfter+(leftBefore-rightAfter)*(i+1)/7;
    powers.push(rms(gliss,lo,hi));
   }
   ok(Math.min(...powers)>.003,id+' gliss fails continuity (short dry windows) '+powers);
   const chirp=[.18,.38,.62,.82].map(p=>{
    const measured=pitch(gliss,a+(b-a)*p);
    const expected=from*(to/from)**((measured.mid-a)/(b-a));
    near(measured.hz,expected,.95,id+' continuous exponential sweep at '+p);
    return measured.hz;
   });
   const direction=Math.sign(to-from);
   ok(chirp.slice(1).every((f,i)=>(f-chirp[i])*direction>2),id+' insufficient monotonic internal sweep '+chirp);
   const stepped=[pitch(step,a+(b-a)*.24).hz,pitch(step,a+(b-a)*.76).hz];
   near(stepped[0],from,.7,id+' step pre-jump pitch');
   near(stepped[1],to,.7,id+' step post-jump pitch');
   ok(rms(step,a+(b-a)*.20,b-(b-a)*.20)>.003,id+' step should remain audible but not glide');
   const wrongPitch=await render(glissPlan(id,{...target,mode:'gliss',stopMidi:x.wrongStop}),id+'/wrong-pitch');
   near(pitch(wrongPitch,b+.11).hz,freq(x.wrongStop),.7,id+' output secretly repaired wrong draft endpoint');
   ok(Math.abs(pitch(wrongPitch,b+.11).hz-to)>3,id+' wrong endpoint not distinguishable');
   const wrongStart=await render(glissPlan(id,{...target,mode:'gliss',startTick:x.wrongStart}),id+'/wrong-start');
   const wstart=x.wrongStart*tick, measure=middle;
   const measured=pitch(wrongStart,measure), expected=from*(to/from)**((measured.mid-wstart)/(b-wstart));
   near(measured.hz,expected,.95,id+' edited pedal timing must change heard ramp');
   ok(Math.abs(measured.hz-pitch(gliss,measure).hz)>1,id+' changing draft timing gave same pitch interior');
   cases[id]={startHz:from,endHz:to,chordlessSweepHz:chirp,stepHz:stepped, minSweepRms:Math.min(...powers),preDampResidual,silentMovePeak:peak(silent,rightAfter,leftBefore),
    trulyEditedWrongEndHz:pitch(wrongPitch,b+.11).hz,trulyEditedTimingHz:measured.hz};
  }
  return {sampleRate:rate,positions:checksumPositions,renders,cases};
 },{spec:SPEC,modes,rate:RATE,tick:TICK,attack:ATTACK,end:END,modelPath:MODEL,audioPath:AUDIO});
}

async function uiPage(run,{fallback=false,width=320}={}){
 const page=await run.browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',hasTouch:true});
 const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const url=route.request().url();
  if(url.startsWith(run.origin+'/'))return route.continue();
  external.push(url);return route.abort();
 });
 await page.addInitScript(({fallback})=>{
  if(fallback)HTMLCanvasElement.prototype.getContext=()=>null;
  const rows=window.tglQARows=[];
  const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
  const params=new WeakMap(), sets=AudioParam.prototype.setValueAtTime, ramps=AudioParam.prototype.exponentialRampToValueAtTime;
  const core=window.BaseAudioContext?.prototype??window.AudioContext.prototype, create=core.createOscillator;
  core.createOscillator=function(...args){
   const node=create.apply(this,args);params.set(node.frequency,[]);return node;
  };
  AudioParam.prototype.setValueAtTime=function(value,at){
   const r=sets.call(this,value,at);params.get(this)?.push({kind:'set',hz:value,at});return r;
  };
  AudioParam.prototype.exponentialRampToValueAtTime=function(value,at){
   const r=ramps.call(this,value,at);params.get(this)?.push({kind:'ramp',hz:value,at});return r;
  };
  OscillatorNode.prototype.start=function(at,...args){
   const r=start.call(this,at,...args);
   this.__tglQaRow={wave:this.type,hz:this.frequency.value,frequencyEvents:params.get(this.frequency)??[],at,stop:[],context:this.context};
   rows.push(this.__tglQaRow);return r;
  };
  OscillatorNode.prototype.stop=function(at,...args){
   const r=stop.call(this,at,...args);
   if(this.__tglQaRow)this.__tglQaRow.stop.push(Number.isFinite(at)?at:this.context.currentTime);
   return r;
  };
 },{fallback});
 A.equal((await page.goto(run.origin+FILE)).status(),200);
 await $(page,'open').waitFor({timeout:5000});
 return {page,finish:()=>{A.deepEqual(errors,[]);A.deepEqual(external,[]);}};
}
async function activate(loc,method='key'){
 if(method==='ptr')await loc.click();
 else{await loc.focus();await loc.press('Enter');}
}
const choice=(page,type,value)=>page.locator('button[data-tgl-'+type+'="'+value+'"]');
async function select(p,type,number){await $(p,type).selectOption(String(number));}
async function setDraft(page,x,mode='gliss',method='key'){
 await activate(choice(page,'mode',mode),method);
 await select(page,'start',x.start);await select(page,'end',x.end);await select(page,'pitch',x.to);
}
async function grade(page,pass){
 await activate($(page,'check'));
 A.equal(await $(page,'result').getAttribute('data-pass'),String(pass),await $(page,'checks').innerText());
 const rows=await $(page,'checks').locator('[data-check]').evaluateAll(ns=>Object.fromEntries(ns.map(e=>[e.dataset.check,e.dataset.pass])));
 A.ok(Object.keys(rows).length>=4,'independent score criteria absent');
 return rows;
}
async function probeLive(page,x,mode){
 const count=mode==='silent'?2:1;
 await page.evaluate(()=>{window.tglQARows.length=0;});
 await activate($(page,'play'));
 await page.waitForFunction(n=>window.tglQARows.length>=n,count,{timeout:5000});
 const rows=await page.evaluate(()=>window.tglQARows.map(({wave,hz,frequencyEvents,at,stop,context})=>({wave,hz,frequencyEvents:[...frequencyEvents],at,stop:[...stop],now:context.currentTime})));
 A.equal(rows.length,count,mode+' score/rehearsal oscillator count');
 A.ok(rows.every(r=>r.wave==='sine'),'advanced uses authored sine partial');
 const near=(a,b,eps,msg)=>A.ok(Math.abs(a-b)<=eps,msg+': '+a+' != '+b);
 const expected=mode==='gliss'?[['set',x.from,0],['set',x.from,x.start*TICK-ATTACK],['ramp',x.to,x.end*TICK-ATTACK]]
  :mode==='step'?[['set',x.from,0],['set',x.to,(x.start+x.end)*TICK/2-ATTACK]]:[['set',x.from,0]];
 A.equal(rows[0].frequencyEvents.length,expected.length,mode+' native frequency automation count');
 expected.forEach(([kind,midi,offset],i)=>{
  const event=rows[0].frequencyEvents[i];A.equal(event.kind,kind);
  near(event.hz,hz(midi),.015,mode+' wrong scheduled frequency');
  near(event.at-rows[0].at,offset,1e-7,mode+' wrong scheduled pedal location');
 });
 if(mode==='silent'){
  A.ok(Math.abs(rows[1].at-rows[0].at-(x.end*TICK-ATTACK))<1e-7,'silent retune should start second actual source at end');
  A.ok(Math.abs(rows[0].stop[0]-rows[0].at-(x.start*TICK-ATTACK))<.02,'initial voice must stop at damping boundary');
  A.ok(rows[1].frequencyEvents.length===1&&Math.abs(rows[1].frequencyEvents[0].hz-hz(x.to))<.015,'the second voice sounds destination frequency');
 }
 const final=rows.at(-1);
 const wanted=mode==='silent'?END-x.end*TICK:END-ATTACK;
 A.ok(Math.abs(final.stop[0]-final.at-wanted)<.045,'native scheduled end differs from draft');
 await activate($(page,'stop'));
 const after=await page.evaluate(()=>window.tglQARows.map(r=>r.stop));
 A.ok(after.every((stops,i)=>rows[i].now>=rows[i].stop[0]||(stops.length>=2&&stops.at(-1)<rows[i].stop[0])),'manual stop did not cancel every non-ended advanced source');
 return {voiceCount:count,stopCancelled:true};
}
async function projectedClick(page,canvas,id,arm,table,value){
 const [x,y]=await canvas.evaluate(async (el,{id,arm,table,value,scenePath,modelPath})=>{
  const {projectTimpaniGlissControls}=await import(scenePath),{GLISS_CASES}=await import(modelPath);
  const g=projectTimpaniGlissControls(el.clientWidth,el.clientHeight,GLISS_CASES[id],arm);
  const found=g[table].find(item=>(table==='ticks'?item.tick:item.midi)===value);
  if(!found)throw Error('3D projection lacks '+table+' '+value);
  return [found.x,found.y];
 },{id,arm,table,value,scenePath:SCENE,modelPath:MODEL});
 await canvas.click({position:{x,y}});
}
async function routeGuide(run){
 const {page,finish}=await uiPage(run,{width:320});
 try{
  // Opening advanced must stop an already scheduled legacy reference.
  await activate(page.locator('#tcd-reference'),'ptr');
  await page.waitForFunction(()=>!document.getElementById('tcd-stop').disabled&&window.tglQARows.length>5,null,{timeout:5000});
  const legacyForecast=await page.evaluate(()=>window.tglQARows.map(r=>({until:r.stop[0],future:r.stop[0]>r.context.currentTime+.8})));
  await activate($(page,'open'),'ptr');
  A.equal(await page.locator('#tcd-stop').isDisabled(),true,'opening advanced did not stop legacy');
  const after=await page.evaluate(()=>window.tglQARows.map(r=>r.stop));
  const pending=legacyForecast.flatMap((r,i)=>r.future?[i]:[]);
  A.ok(pending.length>=3&&pending.every(i=>after[i].length>=2&&after[i].at(-1)<legacyForecast[i].until),'opening advanced left legacy pending sources');
  const canvas=page.locator('#tgl-canvas[data-tgl-renderer="perspective"]');
  await canvas.waitFor({timeout:5000});
  await activate(choice(page,'mode','gliss'),'ptr');
  const x=SPEC.guide;
  await activate(choice(page,'arm','start'),'ptr');await projectedClick(page,canvas,'guide','start','ticks',x.start);
  A.equal(await $(page,'start').inputValue(),String(x.start),'3D start did not change actual draft');
  await activate(choice(page,'arm','end'),'ptr');await projectedClick(page,canvas,'guide','end','ticks',x.end);
  A.equal(await $(page,'end').inputValue(),String(x.end),'3D end did not change actual draft');
  await projectedClick(page,canvas,'guide','end','pitches',x.to);
  A.equal(await $(page,'pitch').inputValue(),String(x.to),'3D pedal target did not change actual draft');
  await grade(page,true);
  const live={gliss:await probeLive(page,x,'gliss')};
  for(const mode of ['silent','step']){
   await setDraft(page,x,mode,'ptr');
   const failed=await grade(page,false);
   A.equal(failed.endpoint,'true',mode+' must preserve correct destination evidence');
   A.equal(failed.timing,'true',mode+' must preserve correct pedal window');
   A.equal(failed.continuity,'false',mode+' is not a smooth sounding slide');
   A.equal(failed.strike,String(mode==='step'),mode+' must retain its actual strike count');
   A.equal(failed.damping,String(mode==='step'),mode+' must distinguish damping from stepping');
   live[mode]=await probeLive(page,x,mode);
  }
  await setDraft(page,x);
  await page.evaluate(()=>{window.tglQARows.length=0;});
  await activate($(page,'play'),'ptr');
  await page.waitForFunction(()=>window.tglQARows.length>0,null,{timeout:5000});
  const forecast=await page.evaluate(()=>window.tglQARows[0].stop[0]);
  await activate(page.locator('#tcd-reference'),'ptr');
  await page.waitForFunction(()=>window.tglQARows.length>5,null,{timeout:5000});
  const stopped=await page.evaluate(()=>window.tglQARows[0].stop);
  A.ok(stopped.length>=2&&stopped.at(-1)<forecast,'starting legacy did not stop advanced source');
  await activate(page.locator('#tcd-stop'),'ptr');
  await activate($(page,'close'),'ptr');
  await $(page,'exercise').waitFor({state:'hidden',timeout:5000});
  A.equal(await page.evaluate(()=>document.activeElement?.id),'tgl-open','advanced collapse did not restore focus');
  finish();return {perspectiveEditableTargets:3,modeChecks:live,legacyAndAdvancedMutuallyStop:true,closeFocus:true};
 }finally{await page.close();}
}
async function routeTransfer(run){
 const {page,finish}=await uiPage(run,{fallback:true});
 try{
  await activate($(page,'open'));
  await activate(choice(page,'case','transfer'));
  await page.locator('#tgl-canvas[data-tgl-renderer="unavailable"]').waitFor({state:'attached',timeout:5000});
  A.equal(await $(page,'canvas').isHidden(),true);
  A.equal(await choice(page,'demo','gliss').isVisible(),false,'transfer must not reveal guided controls');
  A.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,'mobile horizontal overflow');
  A.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  const hit=await $(page,'exercise').locator('button,select').evaluateAll(nodes=>Math.min(...nodes.filter(n=>n.getClientRects().length).flatMap(n=>{
   const r=n.getBoundingClientRect();return [r.width,r.height];
  })));
  A.ok(hit>=44&&Number.isFinite(hit),'too small native target '+hit);
  const x=SPEC.transfer;
  await setDraft(page,{...x,start:x.wrongStart});
  const wrongStart=await grade(page,false);
  A.equal(wrongStart.timing,'false');A.equal(wrongStart.endpoint,'true');
  await setDraft(page,{...x,to:x.wrongStop});
  const wrongPitch=await grade(page,false);
  A.equal(wrongPitch.timing,'true');A.equal(wrongPitch.endpoint,'false');
  await setDraft(page,x);
  await grade(page,true);
  const live=await probeLive(page,x,'gliss');
  finish();return {width:320,minTargetPx:hit,keyboardAndNoCanvas:true,independentTimingAndPitchDiagnostics:true,live};
 }finally{await page.close();}
}
(async()=>{
 const run=await open();
 try{
  const visual=await routeGuide(run), accessibility=await routeTransfer(run);
  const audioPage=await run.browser.newPage();
  await audioPage.goto(run.origin+FILE);
  const offline=await audioProof(audioPage);
  await audioPage.close();
  console.log(JSON.stringify({engine:run.engine,version:run.browser.version(),visual,accessibility,offline,
   scope:'real native gameplay and 48 kHz synthetic production PCM; no physical timpani, device acoustics or learning claims'},null,2));
 }finally{await run.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
