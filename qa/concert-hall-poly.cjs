// Optional Chromium timing fixture; see smoke-field-studies.cjs for dependencies.
const { chromium } = require('playwright');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const assert=require('node:assert/strict');
(async()=>{
const root=require('node:path').resolve(__dirname,'..');
const port=Number(process.env.QA_PORT||4208);
const origin='http://127.0.0.1:'+port;
const model = await import(root+'/src/concert-hall-poly.js');
const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
let browser;
try{
await once(server.stdout,'data');
browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true});
const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
const cpu=Number(process.env.HALL_CPU_THROTTLE||1);
if(cpu>1) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate',{rate:cpu});
await p.addInitScript(()=>{
  const start=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(time=0){
    window.hallCtx=this.context;
    (window.hallStarts ||= []).push({time,hz:this.frequency.value});
    return start.call(this,time);
  };
});
await p.goto(origin+'/');
await p.getByRole('button',{name:'Open navigation'}).tap();
await p.locator('#sidebar a[href="./concert-hall.html"]').click();
assert.equal(new URL(p.url()).pathname,'/concert-hall.html');
await p.locator('#hall-listen').waitFor();
assert.ok(await p.locator('[data-mode=poly-transfer]').isDisabled());
assert.ok(await p.locator('[data-mode=transfer]').isDisabled());
await p.locator('#hall-listen').click();
await p.waitForFunction(()=>window.hallStarts?.length===60);
await p.locator('[data-mode=poly-guided]').click();
assert.equal(await p.locator('#hall-poly-focus').isVisible(),true);
await p.locator('#hall-poly-focus').selectOption('a');
await p.locator('#hall-poly-start').click();
assert.equal(await p.locator('[data-pad=b]').isDisabled(),true);
assert.equal(await p.locator('[data-pad=both]').isDisabled(),true);
await p.locator('#hall-poly-start').click();
await p.locator('#hall-poly-focus').selectOption('both');
const timings=[];
for(const {mode,attempt,late} of [
 {mode:'poly-guided',attempt:0,late:false},
 {mode:'poly-transfer',attempt:0,late:false},
 {mode:'poly-transfer',attempt:1,late:true},
]){
 await p.locator('[data-mode='+mode+']').click();
 await p.evaluate(()=>{
  window.hallStarts=[];
  const ctx=window.hallCtx;
  // Only scoring uses a virtual output clock. Audition above uses the real
  // AudioContext, and production audio scheduling/DOM listeners remain intact.
  // Freeze before starting so even delayed Playwright transport cannot eat a beat.
  const clock={seconds:ctx.currentTime,performanceMs:null};
  Object.defineProperties(ctx,{
   currentTime:{configurable:true,get:()=>clock.seconds},
   getOutputTimestamp:{configurable:true,value:()=>({
    contextTime:clock.seconds,performanceTime:clock.performanceMs??performance.now(),
   })},
  });
  window.hallScoreClock=clock;
 });
 const plan=model.polyPlan(mode,attempt);
 await p.locator('#hall-poly-start').click();
 await p.waitForFunction(()=>window.hallStarts?.length>20);
 const potentialLeak=await p.evaluate(({step})=>{
  const starts=window.hallStarts,t0=Math.min(...starts.map(({time})=>time));
  return starts.filter(({time,hz})=>time>=t0+12*step-1e-6&&hz!==320).length;
 },{step:plan.step});
 if(mode==='poly-transfer') assert.equal(potentialLeak,0);
 else assert.ok(potentialLeak>0);
 const trace=await p.evaluate(({targets,mode,duration,tolerance,late})=>{
  const clock=window.hallScoreClock, t0=Math.min(...window.hallStarts.map(({time})=>time));
  const code={a:'KeyF',b:'KeyJ',both:'Space'};
  const node=(voice)=>document.querySelector('[data-pad='+voice+']');
  const batched=new Map();
  for(const [voice,times] of Object.entries(targets)) for(const time of times)
   batched.set(time,batched.has(time)?'both':voice);
  const result=[];
  let probed=false;
  for(const [time,voice] of [...batched.entries()].sort((a,b)=>a[0]-b[0])){
   const pointer=mode==='poly-transfer';
   const event=pointer
    ? new PointerEvent('pointerdown',{pointerType:'touch',isPrimary:false,button:0,bubbles:true})
    : new KeyboardEvent('keydown',{code:code[voice],bubbles:true,cancelable:true});
   // Probe one isolated B. A 172 ms receive delay must not corrupt a
   // timestamp that represents an on-time strike. A truly late strike must miss.
   const probe=pointer&&voice==='b'&&!probed;
   if(probe)probed=true;
   const backlog=probe&&!late?172:0;
   const offset=probe&&late?tolerance+.030:0;
   const stamp=event.timeStamp;
   if(backlog)Object.defineProperty(event,'timeStamp',{value:stamp-backlog});
   clock.seconds=t0+time+offset+backlog/1000;
   clock.performanceMs=stamp;
   (pointer?node(voice):node('a')).dispatchEvent(event);
   result.push({voice,ms:Math.round(offset*1000),backlog});
  }
  clock.seconds=t0+duration+.004;
  clock.performanceMs=null;
  return result;
 },{targets:plan.targets,mode,duration:plan.duration,tolerance:plan.tolerance,late});
 await p.locator('#hall-feedback').waitFor({state:'visible',timeout:12000});
 await p.evaluate(()=>{
  delete window.hallCtx.currentTime;
  delete window.hallCtx.getOutputTimestamp;
  delete window.hallScoreClock;
 });
 const result=await p.locator('#hall-summary').textContent();
 assert.match(result,/A 命中 6\/6，多击 0 次，平均误差 0 毫秒/);
 assert.match(result,late?/B 命中 3\/4，多击 1 次，平均误差 0 毫秒/:/B 命中 4\/4，多击 0 次，平均误差 0 毫秒/);
 assert.match(result,/合拍 2\/2/);
 assert.match(await p.locator('#hall-results-title').textContent(),late?/继续练习/:/已通过/);
 assert.equal(trace.filter(({backlog})=>backlog>0).length,mode==='poly-transfer'&&!late?1:0);
 assert.equal(trace.filter(({ms})=>ms>0).length,late?1:0);
 timings.push({mode,attempt,trace,result});
}
assert.ok(await p.locator('[data-mode=poly-transfer]').isEnabled());
assert.ok(await p.locator('[data-mode=transfer]').isDisabled());
await p.locator('[data-mode=guided]').click();
assert.equal(await p.locator('#hall-start').isVisible(),true);
await p.setViewportSize({width:320,height:720});
await p.locator('[data-mode=poly-guided]').click();
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=1));
assert.deepEqual(errors,[]);
console.log(JSON.stringify({timings,mobileNoOverflow:true,scoredTransferAudioNeutral:true,originalAuditionAndConducting:true,errors}));
}finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
