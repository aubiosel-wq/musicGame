const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {setTimeout:sleep}=require('node:timers/promises');
const pw=require('playwright'), engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
const port=+(process.env.QA_PORT||5198), base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#rk-'+id);
const correct={
 guide:{tick:400,intervals:[
  ['h',0,2],['k',4,10],[';',12,14],['h',14,16],
  ['a',0,2],['f',2,4],['f',4,6],['d',8,10],['f',10,12],['a',14,16],
 ]},
 transfer:{tick:300,intervals:[
  ['f',0,2],['s',4,8],['d',10,12],['f',12,14],['d',14,16],['f',16,18],
  [';',0,2],['k',2,4],['k',4,6],['l',6,8],['j',8,10],['h',12,14],[';',16,18],
 ]},
};
async function init(page,denyCanvas=false){
 if(denyCanvas)await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const errs=[],out=[];
 page.on('pageerror',e=>errs.push(e.message));
 await page.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();out.push(r.request().url());return r.abort();});
 assert.equal((await page.goto(base+'/release-keys.html')).status(),200);
 await page.locator('#rk-upper-keys button').first().waitFor();
 return ()=>{assert.deepEqual(errs,[]);assert.deepEqual(out,[]);};
}
async function perform(page,c,variant,wanted){
 const q=$(page), v=correct[c], seq=v.intervals.map(x=>x.slice());
 if(variant==='broken-tie'){
  const i=seq.findIndex(x=>x[0]==='k'&&x[1]===4&&x[2]===10);assert.ok(i>=0);
  seq.splice(i,1,['k',4,8],['k',8,10]);
 }
 if(!(await q('muted').isChecked()))await q('muted').check();
 // The full-score cases use a deterministic test clock but WebKit/Chromium still
 // perform their actual trusted keyboard dispatch. The audible smoke below uses real time.
 await q('start').press('Enter');
 await page.clock.runFor(190+4*v.tick);
 let elapsed=0;
 const events=seq.flatMap(([key,a,b])=>[
  {key,time:a*v.tick+26,down:true},
  {key,time:b*v.tick-28,down:false},
 ]).sort((a,b)=>a.time-b.time||Number(a.down)-Number(b.down));
 for(const e of events){
  const delay=e.time-elapsed;
  if(delay>0)await page.clock.runFor(delay);
  elapsed=e.time;
  await page.keyboard[e.down?'down':'up'](e.key);
 }
 await page.clock.runFor(600);
 assert.equal(await q('result').getAttribute('data-state'),wanted,await q('errors').innerText());
 assert.match(await q('result').innerText(),/视觉拍点/);
}
async function keyboard(page){
 const fixed=new Date('2026-01-01T00:00:01Z');
 await page.clock.install({time:new Date(fixed.getTime()-5000)});
 await page.clock.pauseAt(fixed);
 await page.addInitScript(()=>{
  // Read the test clock at actual trusted key dispatch; native timestamp origin
  // varies by automation engine when Playwright freezes performance.now.
  const desc=Object.getOwnPropertyDescriptor(Event.prototype,'timeStamp');
  Object.defineProperty(Event.prototype,'timeStamp',{configurable:true,get(){
   return this instanceof KeyboardEvent?performance.now():desc.get.call(this);
  }});
 });
 const q=$(page),done=await init(page);
 await perform(page,'guide','broken-tie','retry');
 assert.ok(!await q('transfer').isEnabled());
 await perform(page,'guide','natural','pass');
 assert.ok(await q('transfer').isEnabled());
 await q('transfer').press('Enter');
 await perform(page,'transfer','natural','pass');
 done();return {trustedKeysWithControlledTiming:true,simultaneousHands:true,crossBarReattackRejected:true,heldOutOtherHand:true};
}
async function audible(page){
 await page.addInitScript(()=>{
  window.releaseKeysAudioWitness=[];
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return;
  const create=AC.prototype.createOscillator;
  AC.prototype.createOscillator=function(){
   const osc=create.call(this), frequency=osc.frequency, set=frequency.setValueAtTime, ctx=this;
   const event={hz:null,start:null,stop:null};window.releaseKeysAudioWitness.push(event);
   frequency.setValueAtTime=function(value,when){event.hz=value;return set.call(this,value,when);};
   const start=osc.start,stop=osc.stop;
   osc.start=function(t){event.start=t??ctx.currentTime;return start.apply(this,arguments);};
   osc.stop=function(t){event.stop=t??ctx.currentTime;return stop.apply(this,arguments);};
   return osc;
  };
 });
 const q=$(page),done=await init(page);
 assert.equal(await page.evaluate(()=>window.releaseKeysAudioWitness.length),0);
 await q('start').press('Enter');
 await page.waitForFunction(()=>document.getElementById('rk-phase').textContent==='演奏');
 const initial=await page.evaluate(()=>window.releaseKeysAudioWitness);
 assert.equal(initial.length,10);
 assert.ok(initial.every(x=>[652,956,526].includes(x.hz)));
 await page.keyboard.down('a');await page.keyboard.down('h');
 await sleep(320);
 const during=await page.evaluate(()=>window.releaseKeysAudioWitness.slice(10));
 assert.equal(during.length,2);assert.ok(during.every(x=>x.stop===null));
 await page.keyboard.up('h');
 await sleep(100);
 const afterR=await page.evaluate(()=>window.releaseKeysAudioWitness.slice(10));
 assert.equal(afterR[0].stop,null);assert.ok(afterR[1].stop-afterR[1].start>.23);
 await page.keyboard.up('a');
 const afterL=await page.evaluate(()=>window.releaseKeysAudioWitness.slice(10));
 assert.ok(afterL[0].stop-afterL[0].start>afterL[1].stop-afterL[1].start);
 assert.ok(Math.abs(afterL[0].hz-130.8128)<.01&&Math.abs(afterL[1].hz-261.6256)<.01);
 await q('stop').press('Enter');
 assert.equal(await q('result').getAttribute('data-state'),'unscored');
 done();return {neutralBeatNoCoveredAnswer:true,actualTwoHeldOscillators:true,rightReleaseLeavesLeftSounding:true};
}
async function fallback(page){
 const q=$(page),done=await init(page,true);
 await q('fallback').waitFor();assert.ok(await q('canvas').isHidden());
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
 await q('muted').check();await q('key-mode').selectOption('sticky');
 const left=page.locator('[data-key="left-48"]'),right=page.locator('[data-key="right-60"]');
 for(const k of [left,right]){
  assert.ok((await k.boundingBox()).height>=44);await k.press('Enter');assert.equal(await k.getAttribute('aria-pressed'),'true');
 }
 await left.focus();await page.keyboard.down('Enter');
 assert.equal(await left.getAttribute('aria-pressed'),'false');
 await page.keyboard.down('Enter'); // native autorepeat, not a deliberate second activation
 assert.equal(await left.getAttribute('aria-pressed'),'false');
 await page.keyboard.up('Enter');
 assert.equal(await right.getAttribute('aria-pressed'),'true');
 await right.press('Enter');assert.equal(await right.getAttribute('aria-pressed'),'false');
 await left.focus();
 assert.equal(await page.locator('.rk-dock').count(),1);
 assert.ok(await page.evaluate(()=>{
  const set=id=>document.querySelector('#rk-'+id).getBoundingClientRect();
  const dock=document.querySelector('.rk-dock').getBoundingClientRect();
  const view=r=>r.top>=-1&&r.bottom<=innerHeight;
  const active=document.activeElement?.getBoundingClientRect();
  return view(set('beat'))&&view(set('start'))&&view(set('stop'))&&
   active&&view(active)&&active.top>=dock.bottom-1;
 }));
 await q('start').press('Enter'); await q('stop').press('Enter');
 assert.equal(await q('result').getAttribute('data-state'),'unscored');
 done();return {nativeWithNoCanvas:true,realStickyTwoHandEdges:true,singleVisibleDockAtNativeKeys:true,cancellationUnscored:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let browser;
 try{
  let initWatch;
  try{
   await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([code])=>{throw Error('Local fixture server exited: '+code);}),
    new Promise((_,reject)=>{initWatch=setTimeout(()=>reject(Error('Local fixture server did not start')),8000);})]);
  }finally{clearTimeout(initWatch);}
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const p=await browser.newPage({viewport:{width:1200,height:900},reducedMotion:'reduce'});
  const k=await keyboard(p);await p.close();
  const n=await browser.newPage({viewport:{width:320,height:830},hasTouch:true,reducedMotion:'reduce'});
  const f=await fallback(n);await n.close();
  const a=await browser.newPage({viewport:{width:1000,height:850},reducedMotion:'reduce'});
  const sound=await audible(a);await a.close();
  console.log(JSON.stringify({engine,version:browser.version(),k,f,sound}));
 }finally{await browser?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
