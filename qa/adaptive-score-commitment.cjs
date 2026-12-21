/* M353: the bar already submitted to Web Audio and the latest unscheduled request
 * are different. Native destination-adjacent PCM, not a physical output measurement. */
'use strict';
const A=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {existsSync}=require('node:fs');
const {join,resolve}=require('node:path');

const rate=48000, hz=midi=>440*2**((midi-69)/12);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const stress=5000;
const worklet=`
class OvtAdaptiveWitness extends AudioWorkletProcessor {
  constructor(){super();this.samples=new Float32Array(1024);this.size=0;this.frame=0;}
  flush(){
    if(!this.size)return;
    const pcm=this.samples.subarray(0,this.size);
    this.port.postMessage({frame:this.frame,pcm},[pcm.buffer]);
    this.size=0;this.samples=new Float32Array(1024);
  }
  process(inputs){
    const input=inputs[0]?.[0];if(!input?.length)return true;
    // Never throw away successfully rendered samples to realign packet lengths.
    // Exact native gaps still remain gaps and fail the witness below, if sampled.
    if(this.size&&currentFrame!==this.frame+this.size)this.flush();
    for(let offset=0;offset<input.length;){
      if(!this.size)this.frame=currentFrame+offset;
      const count=Math.min(input.length-offset,this.samples.length-this.size);
      this.samples.set(input.subarray(offset,offset+count),this.size);
      this.size+=count;offset+=count;
      if(this.size===this.samples.length)this.flush();
    }
    return true;
  }
}
registerProcessor('ovt-adaptive-witness',OvtAdaptiveWitness);`;

async function open() {
 const engine=process.env.QA_BROWSER??'chromium';
 A.ok(['chromium','webkit'].includes(engine),'QA_BROWSER must be chromium or webkit');
 const root=resolve(__dirname,'..');
 const cache=process.env.PLAYWRIGHT_BROWSERS_PATH??resolve(root,'../recovered-browsers');
 const known=join(cache,engine==='webkit'?'webkit-2336/pw_run.sh':'chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell');
 if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(cache))process.env.PLAYWRIGHT_BROWSERS_PATH=cache;
 const port=Number(process.env.QA_PORT??(7241+process.pid%113));
 A.ok(Number.isInteger(port)&&port>=1025&&port<=65535,'invalid fixture port');
 const origin='http://127.0.0.1:'+port, declaredPort=':'+port;
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
 let stdout='',stderr='',browser;
 server.stdout.on('data',b=>stdout+=b);server.stderr.on('data',b=>stderr+=b);
 const close=async()=>{try{await browser?.close();}finally{server.kill();}};
 try {
  for(let i=0;i<125&&!stdout.includes(declaredPort);i++){
   A.equal(server.exitCode,null,'QA server exited: '+stderr);await sleep(40);
  }
  A.ok(stdout.includes(declaredPort),'QA server did not announce own port: '+stderr);
  for(const path of ['/adaptive-score.html','/src/adaptive-score-audio.js','/src/adaptive-score-model.js']){
   A.equal((await fetch(origin+path,{method:'HEAD'})).status,200,path);
  }
  browser=await require('playwright')[engine].launch({headless:true,
   executablePath:process.env.BROWSER_EXECUTABLE||(existsSync(known)?known:undefined),
   ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  return {browser,origin,engine,close};
 }catch(e){await close();throw e;}
}

async function fixturePage(run,noCanvas=false){
 const page=await run.browser.newPage({viewport:{width:320,height:860},reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({rate,noCanvas,worklet})=>{
  const Native=window.AudioContext||window.webkitAudioContext, connects=AudioNode.prototype.connect;
  const oscStart=OscillatorNode.prototype.start;
  const qa=window.m353Witness={frames:[],downbeats:[],error:null,tap:null,sink:null,ctx:null};
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  const With48000=class extends Native {
   constructor(options){super({...options,sampleRate:rate});qa.ctx=this;}
  };
  if(window.AudioContext)window.AudioContext=With48000;
  else window.webkitAudioContext=With48000;
  OscillatorNode.prototype.start=function(at){
   const r=oscStart.call(this,at);
   if(this.context===qa.ctx&&this.type==='sine'&&Math.abs(this.frequency.value-82.406889)<.015)qa.downbeats.push(at);
   return r;
  };
  AudioNode.prototype.connect=function(destination,...rest){
   const result=connects.call(this,destination,...rest);
   if(this.context===qa.ctx&&destination===qa.ctx.destination&&!qa.tap){
    // The original output path just connected normally. The extra worklet branch
    // receives the same pre-device mono samples but emits no audio of its own.
    const node=this,ctx=qa.ctx;
    const url=URL.createObjectURL(new Blob([worklet],{type:'application/javascript'}));
    qa.tap=ctx.audioWorklet.addModule(url).then(()=>{
     const sink=new AudioWorkletNode(ctx,'ovt-adaptive-witness',{channelCount:1,channelCountMode:'explicit',outputChannelCount:[1]});
     sink.port.onmessage=({data})=>{if(qa.frames.length<1024)qa.frames.push(data);};
     connects.call(node,sink);
     // A zero signal keeps the tap clocked after production master disconnects.
     const zero=ctx.createConstantSource();zero.offset.value=0;
     connects.call(zero,sink);zero.start();
     connects.call(sink,destination);qa.sink=sink;
    }).catch(e=>{qa.error=String(e);}).finally(()=>URL.revokeObjectURL(url));
   }else if(this.context===qa.ctx&&destination===qa.ctx.destination&&qa.tap){
    if(qa.sink)connects.call(this,qa.sink);
    else qa.error='journey was restarted before the audio witness armed';
   }
   return result;
  };
 },{rate,noCanvas,worklet});
 await page.goto(run.origin+'/adaptive-score.html');
 await page.locator('[data-case=dispatch]').waitFor({timeout:stress});
 return {page,errors};
}
async function press(page,selector){
 const button=page.locator(selector);
 await button.focus();await page.keyboard.press('Enter');
}
const zone=(page,id)=>press(page,'button[data-zone='+id+']');
async function status(page,id,{zone,bar}){
 await page.waitForFunction(({id,zone,bar})=>{
  const n=document.getElementById(id);
  return Boolean(n&&n.dataset.zone===zone&&(bar===undefined||Number(n.dataset.bar)===bar));
 },{id,zone,bar},{timeout:stress});
}
async function none(page,id){
 const n=page.locator('#'+id);
 A.equal(await n.count(),1,id+' missing');
 A.ok(!(await n.getAttribute('data-zone')),id+' not cleared');
}
async function noOverflow(page){
 A.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,'320px width overflow');
 A.ok(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),'reduced-motion flag');
 for(const id of ['outlook','bridge','shelter']){
  const box=await page.locator('button[data-zone='+id+']').boundingBox();
  A.ok(box&&box.width>=44&&box.height>=44,id+' target smaller than 44 CSS px: '+JSON.stringify(box));
 }
}
async function setup(page,id){
 await press(page,'[data-case=dispatch]');
 await press(page,'[data-dispatch-case='+id+']');
 const policy=page.locator('#as-policy');
 if(await policy.isVisible()&&await policy.isEnabled()){
  const calm=page.locator('[data-section=calm]'),tension=page.locator('[data-section=tension]');
  if(await calm.isEnabled()){
   await calm.selectOption('A');await tension.selectOption('B');
   await page.locator('[data-state=calm][data-layer=pulse]').check();
   await page.locator('[data-state=tension][data-layer=pulse]').check();
   await page.locator('[data-state=calm][data-layer=bass]').check();
   await page.locator('[data-state=tension][data-layer=bass]').check();
   await page.locator('[data-state=calm][data-layer=bells]').check();
   await page.locator('[data-state=tension][data-layer=edge]').check();
   await page.locator('#as-fade').selectOption('.5');
  }
 }
 await noOverflow(page);
 A.equal(await page.locator('#as-dispatch-submit').isDisabled(),true,'submission before native playback');
 // First use the unchanged UI to start and stop the session once. This really
 // unlocks audio, installs the capture branch and verifies it had time to emit
 // before the scored journey's first bar. No pause, clock or timeline injection.
 await press(page,'#as-start');
 await page.waitForFunction(()=>Boolean(m353Witness.error||(m353Witness.sink&&m353Witness.frames.length>=4)),null,{timeout:stress});
 A.equal(await page.evaluate(()=>m353Witness.error),null,'could not arm native PCM tap');
 await press(page,'#as-start');
 await stopSilence(page,id==='cancel'?100:96);
 A.equal(await page.locator('#as-dispatch-submit').isDisabled(),true,'unplayed warm-up must not count');
 await page.evaluate(()=>{m353Witness.frames=[];m353Witness.downbeats=[];});
 await press(page,'#as-start');
}
async function through(page,tempo,bar,end){
 await page.waitForFunction(({rate,tempo,bar,end})=>{
  const q=window.m353Witness,t=q.downbeats[0],tail=q.frames.at(-1);
  return Boolean(q.error||(Number.isFinite(t)&&tail&&tail.frame+tail.pcm.length>=(t+4*60/tempo*bar+end)*rate));
 },{rate,tempo,bar,end},{timeout:stress+Math.ceil((bar*4*60/tempo+end)*1000)});
 A.equal(await page.evaluate(()=>window.m353Witness.error),null,'native PCM tap error');
}
async function collect(page,tempo,bar,lo,hi){
 return page.evaluate(({tempo,bar,lo,hi,rate})=>{
  const q=window.m353Witness;
  if(q.error)throw Error(q.error);
  if(q.ctx?.sampleRate!==rate)throw Error('audio rate '+q.ctx?.sampleRate);
  const start=Math.round((q.downbeats[0]+4*60/tempo*bar+lo)*rate);
  const end=Math.round((q.downbeats[0]+4*60/tempo*bar+hi)*rate);
  const pcm=new Float32Array(end-start),known=new Set();
  for(const b of q.frames){
   const left=Math.max(start,b.frame),right=Math.min(end,b.frame+b.pcm.length);
   if(left>=right)continue;
   pcm.set(b.pcm.subarray(left-b.frame,right-b.frame),left-start);
   for(let frame=left;frame<right;frame++)known.add(frame);
  }
  if(known.size!==pcm.length){
   const gaps=[];let missing=null;
   for(let frame=start;frame<end;frame++){
    if(!known.has(frame)){if(missing===null)missing=frame;}
    else if(missing!==null){gaps.push([missing,frame]);missing=null;}
   }
   if(missing!==null)gaps.push([missing,end]);
   throw Error(`incomplete PCM at bar ${bar}: ${known.size}/${pcm.length}, missing frames ${JSON.stringify(gaps)}`);
  }
  return {start,samples:Array.from(pcm)};
 },{tempo,bar,lo,hi,rate});
}
function amp(samples,f){
 let s=0,c=0,w=0;
 for(let i=0;i<samples.length;i++){
  const win=.5-.5*Math.cos(2*Math.PI*i/(samples.length-1)),phase=2*Math.PI*f*i/rate;
  s+=win*samples[i]*Math.sin(phase);c+=win*samples[i]*Math.cos(phase);w+=win;
 }
 return 2*Math.hypot(s,c)/w;
}
async function pcmWitness(page,tempo,bar,expectedMidi){
 // After the half-beat fade, before the second common pulse. Bounded bins
 // distinguish the three requested first-bass roots, not arbitrary pitches.
 const beat=60/tempo;
 const {samples}=await collect(page,tempo,bar,beat*.66,beat*.99);
 const amplitudes=Object.fromEntries([34,38,41].map(midi=>[midi,amp(samples,hz(midi))]));
 const wanted=amplitudes[expectedMidi],reject=Math.max(...Object.entries(amplitudes).filter(([m])=>Number(m)!==expectedMidi).map(([,a])=>a));
 A.ok(wanted>.016&&reject<.007&&wanted>reject*3,'native bar '+bar+' MIDI '+expectedMidi+' bins '+JSON.stringify(amplitudes));
 return {bar,midi:expectedMidi,samples:samples.length,wanted,rejected:reject};
}
async function stopSilence(page,tempo){
 const t=await page.evaluate(()=>({now:m353Witness.ctx.currentTime,anchor:m353Witness.downbeats[0]}));
 const position=t.now-t.anchor;
 await through(page,tempo,0,position+.40);
 const {samples}=await collect(page,tempo,0,position+.25,position+.38);
 const peak=Math.max(...samples.map(Math.abs));
 A.ok(peak<1e-7,'stop left audible PCM after bounded tail: '+peak);
 return {samples:samples.length,peak};
}
async function finishPassed(page){
 await press(page,'#as-dispatch-submit');
 await page.locator('#as-result').waitFor({state:'visible',timeout:stress});
 A.match(await page.locator('#as-result').textContent(),/通过/,'expected new advanced result');
 A.equal(await page.evaluate(()=>document.activeElement?.id),'as-result','result focus');
}
async function runCancel(run){
 const {page,errors}=await fixturePage(run,true);
 try{
  await setup(page,'cancel');
  await page.locator('.as-fallback').waitFor({timeout:stress});
  await status(page,'as-live-contract',{zone:'outlook',bar:0});
  await zone(page,'bridge');
  await status(page,'as-intent',{zone:'bridge',bar:1});
  await none(page,'as-committed');
  await zone(page,'outlook');
  await none(page,'as-intent');
  await none(page,'as-committed');
  await status(page,'as-live-contract',{zone:'outlook',bar:1});
  await through(page,100,1,1.02);
  const pcm=[await pcmWitness(page,100,0,38),await pcmWitness(page,100,1,41)];
  await finishPassed(page);
  const silence=await stopSilence(page,100);
  A.deepEqual(errors,[]);
  return {keyboardNoCanvas:true,actualCancelledTarget:1,roomRemained:'outlook',pcm,silence};
 }finally{await page.close();}
}
async function runLock(run){
 const {page,errors}=await fixturePage(run);
 try{
  await setup(page,'lock');
  await page.locator('canvas[data-adaptive-renderer=perspective]').waitFor({timeout:stress});
  await status(page,'as-live-contract',{zone:'bridge',bar:0});
  await zone(page,'outlook');
  await status(page,'as-intent',{zone:'outlook',bar:1});
  await page.locator('button[data-zone=shelter]').click();
  await status(page,'as-intent',{zone:'shelter',bar:1});
  await status(page,'as-committed',{zone:'shelter',bar:1});
  await status(page,'as-live-contract',{zone:'bridge',bar:0});
  await zone(page,'bridge');
  // Both rows must coexist before the sound catches up with the superseding request.
  await status(page,'as-intent',{zone:'bridge',bar:2});
  await status(page,'as-committed',{zone:'shelter',bar:1});
  await status(page,'as-live-contract',{zone:'shelter',bar:1});
  await status(page,'as-live-contract',{zone:'bridge',bar:2});
  await through(page,96,2,1.04);
  const pcm=[await pcmWitness(page,96,0,34),await pcmWitness(page,96,1,38),await pcmWitness(page,96,2,34)];
  const clock=await page.evaluate(()=>m353Witness.downbeats.slice(0,3));
  A.equal(clock.length,3);
  for(let i=1;i<3;i++)A.ok(Math.abs(clock[i]-clock[i-1]-2.5)<1e-6,'shared scheduled pulse moved');
  await finishPassed(page);
  const silence=await stopSilence(page,96);
  A.deepEqual(errors,[]);
  return {canvasRendered:true,mixedKeyboardPointer:true,uncommittedReplacement:true,committedBarPreserved:true,laterRequestBar:2,clock,pcm,silence};
 }finally{await page.close();}
}
async function runEarlyStop(run){
 const {page,errors}=await fixturePage(run,true);
 try{
  await setup(page,'lock');
  await status(page,'as-live-contract',{zone:'bridge',bar:0});
  await zone(page,'outlook');
  await status(page,'as-intent',{zone:'outlook',bar:1});
  await zone(page,'shelter');
  await status(page,'as-committed',{zone:'shelter',bar:1});
  await press(page,'#as-start');
  A.match(await page.locator('#as-clock').textContent(),/停止/);
  if(await page.locator('#as-dispatch-submit').isEnabled()){
   await press(page,'#as-dispatch-submit');
   A.doesNotMatch(await page.locator('#as-result').textContent(),/^通过/,'did not actually reach committed bar');
  }
  await through(page,96,1,.4);
  const {samples}=await collect(page,96,1,.22,.38);
  const peak=Math.max(...samples.map(Math.abs));
  A.ok(peak<1e-7,'committed future audio not stopped: '+peak);
  A.deepEqual(errors,[]);
  return {stoppedBeforeCommittedBar:true,noPass:true,silentCommittedWindowSamples:samples.length,peak};
 }finally{await page.close();}
}
(async()=>{
 const run=await open();
 try{
  const cancel=await runCancel(run),lock=await runLock(run),earlyStop=await runEarlyStop(run);
  console.log(JSON.stringify({engine:run.engine,browserVersion:run.browser.version(),sampleRate:rate,width:320,reducedMotion:true,
   cancel,lock,earlyStop,scope:'native pre-device PCM and tested browser gameplay only'},null,2));
 }finally{await run.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
