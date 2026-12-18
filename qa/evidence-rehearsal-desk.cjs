// Chromium acceptance; QA_STATIC=1 before menu registration.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
(async()=>{
 const root=resolve(__dirname,'..'),M=await import(root+'/src/evidence-rehearsal-desk-model.js'),R=await import(root+'/src/evidence-rehearsal-desk-scene.js');
 const port=Number(process.env.QA_PORT||4377),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
 const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready);
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:390,height:915},hasTouch:true,reducedMotion:'reduce'}),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>{
   const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
   OscillatorNode.prototype.start=function(t=0){this.p={t,f:this.frequency.value,s:this.type};(window.erEvents||=[]).push(this.p);return start.call(this,t);};
   OscillatorNode.prototype.stop=function(t=0){if(this.p&&this.p.end==null)this.p.end=t;return stop.call(this,t);};
  });
  await p.goto(origin+'/');
  if(direct)await p.goto(origin+'/evidence-rehearsal-desk.html');
  else{await p.getByRole('button',{name:'Open navigation'}).tap();await p.locator('a[href="./evidence-rehearsal-desk.html"]').click();await p.waitForURL(origin+'/evidence-rehearsal-desk.html');}
  const q=id=>p.locator('#er-'+id),canvas=q('canvas'),mark=i=>p.locator('[data-mark="'+i+'"]');
  async function hit(point){
   await canvas.scrollIntoViewIfNeeded();const a=await canvas.boundingBox(),[x,y]=R.project(a.width,a.height,point);
   await p.touchscreen.tap(a.x+x,a.y+y);
  }
  async function listen(btn,k,i,plan){
   await p.evaluate(()=>window.erEvents=[]);await q(btn).tap();
   const c=M.CASES[i],target=M.audio(c,k,plan?M.run(c,plan):null,plan).events;
   await p.waitForFunction(n=>window.erEvents.length===n&&window.erEvents.every(e=>e.end>0),target.length);
   const got=await p.evaluate(()=>window.erEvents),t=got[0].t-target[0].time;
   for(const [j,v] of target.entries()){
    assert.ok(Math.abs(got[j].t-t-v.time)<1e-6);
    assert.ok(Math.abs(got[j].end-t-v.time-v.length)<1e-6);
    assert.ok(Math.abs(got[j].f-v.hz)<.003);assert.equal(got[j].s,v.type);
   }
   await q('stop').tap();
  }
  await listen('play-score','score',0);await listen('play-base','baseline',0);
  await hit(R.markPoint(2));assert.equal(await mark(2).getAttribute('aria-pressed'),'true');
  await hit(R.optionPoint('format'));assert.equal(await q('format').inputValue(),'colors');
  await hit(R.optionPoint('format'));assert.equal(await q('format').inputValue(),'rows');
  assert.match(await q('format-preview').textContent(),/原|谱面/);
  await q('focus').selectOption('broad0');
  await q('probe').selectOption('shadow');await q('run').tap();
  assert.match(await q('proof').textContent(),/同步示范/);assert.ok(await q('transfer').isDisabled());
  await listen('play-retry','retry',0,{marker:1,focus:'broad0',format:'rows',probe:'shadow'});
  await q('focus').selectOption('release0');await q('probe').selectOption('count');await q('run').tap();
  assert.match(await q('head').textContent(),/证据链成立/);
  await listen('play-retry','retry',0,{marker:1,focus:'release0',format:'rows',probe:'count'});
  await q('transfer').tap();assert.match(await q('title').textContent(),/槐雨/);
  assert.equal(await mark(2).getAttribute('aria-pressed'),'false');assert.ok(await q('play-retry').isDisabled());
  await mark(2).focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter');
  assert.equal(await mark(3).getAttribute('aria-pressed'),'true');
  await q('focus').selectOption('release0');await q('format').selectOption('beats');await q('probe').selectOption('solo');await q('run').tap();
  assert.match(await q('proof').textContent(),/没有针对/);assert.ok(await q('next').isHidden());
  await q('focus').selectOption('onset1');await q('run').tap();
  assert.match(await q('head').textContent(),/证据链成立/);assert.match(await q('proof').textContent(),/0.5 拍起音偏差/);
  await q('next').tap();assert.match(await q('title').textContent(),/松笺/);
  await hit(R.markPoint(4));await q('focus').selectOption('tie1');await q('format').selectOption('rows');await q('probe').selectOption('solo');await q('run').tap();
  assert.match(await q('head').textContent(),/证据链成立/);assert.match(await q('proof').textContent(),/1 次额外起音/);
  await listen('play-retry','retry',2,{marker:2,focus:'tie1',format:'rows',probe:'solo'});
  assert.deepEqual(errors,[]);
  const fb=await browser.newPage({viewport:{width:320,height:820},hasTouch:true,reducedMotion:'reduce'});
  await fb.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;localStorage.setItem('overtone-academy-v1','{"muted":true}');});
  await fb.goto(origin+'/evidence-rehearsal-desk.html');assert.ok(await fb.locator('#er-fallback').isVisible());
  assert.equal(await fb.evaluate(()=>document.documentElement.scrollWidth),320);
  await fb.locator('[data-mark="2"]').focus();await fb.keyboard.press('Enter');
  assert.equal(await fb.locator('[data-mark="2"]').getAttribute('aria-pressed'),'true');
  await fb.locator('#er-play-base').tap();assert.match(await fb.locator('#er-audio').textContent(),/已静音/);
  console.log('M77 QA passed: projected evidence/choice slots, exact browser note durations/starts, end-only count-in versus same-time model, fresh failures and retries, keyboard and 320px no Canvas.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
