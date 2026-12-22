const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..'));
const staticDir=process.env.QA_STATIC_DIR||((process.env.CW_STATIC)?root:null);
const engine=process.env.QA_ENGINE||process.env.QA_BROWSER||'chromium';
assert.ok(['chromium','webkit'].includes(engine),'unsupported browser');
const port=Number(process.env.QA_PORT||4795),url='http://127.0.0.1:'+port+'/curation-walk.html';
const q=(p,x)=>p.locator('#cw-'+x);
const node=(p,id)=>p.locator('button[data-node="'+id+'"]');
const choose=(p,id)=>p.locator('#cw-support [value="'+id+'"]');
const add=async(p,...ids)=>{for(const id of ids)await node(p,id).press('Enter');};
const check=async(p,yes)=>{await q(p,'check').press('Enter');assert.equal(await q(p,'report').getAttribute('data-accepted'),String(yes));};
const wait=async(p,want)=>{await p.waitForFunction(w=>document.querySelector('#cw-traveler').dataset.outcome===w,want);};
(async()=>{
 const server=staticDir
  ?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1','--directory',resolve(staticDir)],{cwd:root})
  :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let b;
 try{
  const started=await Promise.race([once(server.stdout,'data').then(()=>true),once(server,'exit').then(()=>false)]);
  assert.ok(started,'fixture loopback server exited before readiness');
  b=await ({chromium,webkit})[engine].launch({
   executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})
  });
  const p=await b.newPage({viewport:{width:320,height:820},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  assert.equal((await p.goto(url)).status(),200);const cv=q(p,'map');assert.equal(await cv.getAttribute('data-renderer'),'curation-perspective');
  let points=await p.evaluate(async()=>{
   const {mapGeometry}=await import('/src/curation-walk-scene.js'),c=document.querySelector('canvas');
   return mapGeometry(c.clientWidth,c.clientHeight);
  });
  for(const id of ['lift','rest','stage'])await cv.tap({position:points[id]});
  assert.match(await q(p,'path').innerText(),/入口 → 升降平台 → 安静缓冲区 → 共赏席/);
  await choose(p,'dual').check();
  const before=await cv.screenshot();
  await p.evaluate(()=>{
   const t=document.querySelector('#cw-traveler');window.visits=[];
   new MutationObserver(()=>{const id=t.dataset.node;if(id&&visits.at(-1)!==id)visits.push(id);}).observe(t,{attributes:true});
  });
  await q(p,'walk').tap();await wait(p,'arrived');
  const after=await cv.screenshot();assert.notDeepEqual(after,before);
  assert.deepEqual(await p.evaluate(()=>visits),['lift','rest','stage']);
  assert.match(await q(p,'traveler').innerText(),/5 分钟/);
  await q(p,'backup').press('Enter');await add(p,'lift','rest','stage');await check(p,false);
  await q(p,'walk').press('Enter');await wait(p,'held');
  assert.match(await q(p,'traveler').innerText(),/关闭路段/);
  for(let i=0;i<3;i++)await q(p,'undo').press('Enter');
  await add(p,'ramp','arcade','stage');await check(p,false);
  assert.match(await q(p,'report').innerText(),/未隔离扩声/);
  await q(p,'mitigate').check();await check(p,true);
  await q(p,'walk').tap();await wait(p,'arrived');assert.match(await q(p,'traveler').innerText(),/6 分钟/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const other=await b.newPage({viewport:{width:320,height:810},reducedMotion:'reduce'});
  other.on('pageerror',e=>errors.push(e.message));
  await other.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  assert.equal((await other.goto(url)).status(),200);await q(other,'map').waitFor({state:'hidden'});
  await q(other,'evening').press('Enter');await add(other,'ramp','arcade','stage');
  await q(other,'backup').press('Enter');await add(other,'lift','rest','stage');
  await choose(other,'stream').check();await check(other,false);
  assert.match(await q(other,'report').innerText(),/缺少已确认.*超出预算/);
  await choose(other,'stream').uncheck();await choose(other,'paper').check();await check(other,true);
  await q(other,'walk').press('Enter');await wait(other,'arrived');assert.match(await q(other,'traveler').innerText(),/5 分钟/);
  await q(other,'walk').press('Enter');await q(other,'stop').press('Enter');
  assert.equal(await q(other,'traveler').getAttribute('data-outcome'),null);
  assert.equal(await other.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:b.version(),serve:staticDir?"static":"source",caseCount:2,actualProjectedTouch:true,observedStops:['lift','rest','stage'],closedAndNoiseBlocked:true,resourceBudgetNegative:true,resolvedWithIndependentFallback:true,nativeKeyboard:true,errors:errors.length}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
