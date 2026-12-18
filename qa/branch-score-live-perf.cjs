'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const port=Number(process.env.QA_PORT||4929),origin='http://127.0.0.1:'+port;
const root=resolve(process.env.QA_STATIC_DIR||resolve(__dirname,'../dist'));
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let browser;
 try{
  let ready=false;
  for(let i=0;i<50;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Build first, or set QA_STATIC_DIR to the exact production snapshot.');
  browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}));
  const p=await browser.newPage({viewport:{width:320,height:560},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/');
  await p.getByRole('button',{name:'Open navigation'}).tap();
  await p.locator('a[href="./branch-score-studio.html"]').tap();
  await p.waitForURL(origin+'/branch-score-studio.html');
  await p.locator('#bs-scene[data-renderer=perspective]').waitFor();
  for(const [k,v] of Object.entries({watch:'beat',alarm:'beat',release:'bar',priority:'safety',repeat:'once',cue:'reed'}))
    await p.locator('#bs-'+k).selectOption(v);
  await p.evaluate(()=>{
    const log=document.querySelector('#bs-log'),clock=document.querySelector('#bs-clock'),status=document.querySelector('#bs-run'),grade=document.querySelector('#bs-grade');
    window.livePerf={logUpdates:0,allocatedRows:0,removedRows:0,peakRetained:0,focus:null,clockUpdates:0,statusAnnouncements:0,gradeAnnouncements:0};
    new MutationObserver(records=>{
     livePerf.logUpdates++;
     for(const r of records) {
      livePerf.allocatedRows+=Array.from(r.addedNodes).filter(n=>n.nodeName==='LI').length;
      livePerf.removedRows+=Array.from(r.removedNodes).filter(n=>n.nodeName==='LI').length;
     }
     livePerf.peakRetained=Math.max(livePerf.peakRetained,log.children.length);
    }).observe(log,{childList:true});
    new MutationObserver(()=>livePerf.clockUpdates++).observe(clock,{childList:true,characterData:true,subtree:true});
    new MutationObserver(()=>livePerf.statusAnnouncements++).observe(status,{childList:true,characterData:true,subtree:true});
    new MutationObserver(()=>livePerf.gradeAnnouncements++).observe(grade,{childList:true,characterData:true,subtree:true});
  });
  const button=p.locator('[data-walk=b]');
  await button.focus();await p.keyboard.press('Enter');
  await p.waitForFunction(()=>document.querySelector('#bs-run').dataset.state==='playing');
  const perf=await p.evaluate(()=>new Promise(resolve=>{
    const start=performance.now(),times=[],before={...livePerf};
    let id=requestAnimationFrame(function frame(t){times.push(t);id=requestAnimationFrame(frame);});
    setTimeout(()=>{
     cancelAnimationFrame(id);
     const delta=times.slice(1).map((x,i)=>x-times[i]).sort((a,b)=>a-b);
     const q=p=>delta.length>=20?delta[Math.ceil(delta.length*p)-1]:null;
     resolve({durationMs:Math.round(performance.now()-start),count:times.length,p50:q(.5),p95:q(.95),
      focus:document.activeElement.dataset.walk||null,retainedRows:document.querySelector('#bs-log').children.length,
      logUpdates:livePerf.logUpdates-before.logUpdates,allocatedRows:livePerf.allocatedRows-before.allocatedRows,
      removedRows:livePerf.removedRows-before.removedRows,clockUpdates:livePerf.clockUpdates-before.clockUpdates,
      liveStatusMutations:livePerf.statusAnnouncements-before.statusAnnouncements,liveGradeMutations:livePerf.gradeAnnouncements-before.gradeAnnouncements,
      clockAria:document.querySelector('#bs-clock').getAttribute('aria-live')});
    },2450);
  }));
  assert.equal(perf.focus,'b');
  assert.equal(perf.clockAria,'off');
  assert.ok(perf.retainedRows<=8);assert.equal(perf.liveGradeMutations,0);assert.equal(perf.liveStatusMutations,0);
  if(!process.env.QA_BASELINE){
   assert.ok(perf.clockUpdates<=12,'readable clock should not mutate on every transport tick');
   assert.ok(perf.logUpdates<=18,'unchanged event journal should not be rebuilt');
  }
  await p.waitForFunction(()=>document.querySelector('#bs-run').dataset.state==='complete',null,{timeout:12000});
  const read=p.locator('[data-inspected=b]');await read.focus();await p.keyboard.press('Enter');
  assert.equal(await read.evaluate(n=>document.activeElement===n),true);
  const log=await p.locator('#bs-log').textContent();
  assert.match(log,/刻 6 · 未进入警戒，无解除声/);
  assert.match(log,/刻 51 · 新遭遇使旧解除失效/);
  assert.match(log,/刻 100 · 越出路线终点/);
  assert.ok(await p.locator('#bs-log li').count()>8);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:browser.version(),flavor:process.env.QA_BASELINE?'record-only baseline':'coalesced HUD',viewport:[320,560],perf,fullEventReviewRows:await p.locator('#bs-log li').count(),focusReviewPreserved:true,errors}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
