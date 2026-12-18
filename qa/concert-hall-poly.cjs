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
await p.addInitScript(()=>{
  const start=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(time=0){
    window.hallCtx=this.context;
    (window.hallStarts ||= []).push({time,hz:this.frequency.value});
    return start.call(this,time);
  };
});
await p.goto(origin+'/');
const entryLink=p.locator('a[href="./concert-hall.html"], a[href="/concert-hall.html"], a[href="concert-hall.html"]').first();
if (await entryLink.count() && await entryLink.isVisible()) await entryLink.click();
else await p.goto(origin+'/concert-hall.html');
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
for(const mode of ['poly-guided','poly-transfer']){
 await p.locator('[data-mode='+mode+']').click();
 await p.evaluate(()=>window.hallStarts=[]);
 const plan=model.polyPlan(mode);
 await p.locator('#hall-poly-start').click();
 await p.waitForFunction(()=>window.hallStarts?.length>20);
 const potentialLeak=await p.evaluate(({step})=>{
  const starts=window.hallStarts,t0=Math.min(...starts.map(({time})=>time));
  return starts.filter(({time,hz})=>time>=t0+12*step-1e-6&&hz!==320).length;
 },{step:plan.step});
 if(mode==='poly-transfer') assert.equal(potentialLeak,0);
 else assert.ok(potentialLeak>0);
 const trace=await p.evaluate(async({targets,mode,startTime})=>{
  const c=window.hallCtx, t0=Math.min(...window.hallStarts.map(({time})=>time));
  const code={a:'KeyF',b:'KeyJ',both:'Space'};
  const focus=document.querySelector('[data-pad=a]');
  const batched=new Map();
  for (const [voice,times] of Object.entries(targets)) for (const time of times) {
   const hit=batched.get(time);
   batched.set(time,hit?'both':voice);
  }
  const result=[];
  for(const [time,voice] of [...batched.entries()].sort((a,b)=>a[0]-b[0])){
    const target=t0+time;
    while(true){
      const ts=c.getOutputTimestamp(), now=performance.now();
      const x=ts.contextTime>0&&ts.performanceTime>0?ts.contextTime+(now-ts.performanceTime)/1000:c.currentTime;
      const ahead=target-x;
      if(ahead<=0){result.push({voice,ms:Math.round(-ahead*1000)});break;}
      await new Promise(r=>setTimeout(r,Math.max(1,Math.min(30,ahead*850))));
    }
    if(mode==='poly-transfer'){
      const pad=document.querySelector('[data-pad='+voice+']');
      pad.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',isPrimary:false,button:0,bubbles:true}));
    }else{
      focus.dispatchEvent(new KeyboardEvent('keydown',{code:code[voice],bubbles:true,cancelable:true}));
    }
  }
  return result;
 },{targets:plan.targets,mode,startTime:plan.start});
 await p.locator('#hall-feedback').waitFor({state:'visible',timeout:12000});
 const result=await p.locator('#hall-summary').textContent();
 assert.match(result,/A 命中 6\/6/);
 assert.match(result,/B 命中 4\/4/);
 assert.match(result,/合拍 2\/2/);
 assert.match(await p.locator('#hall-results-title').textContent(),/已通过/);
 timings.push({mode,trace,result});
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
