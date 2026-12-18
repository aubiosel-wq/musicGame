// Chromium acceptance. QA_STATIC=1 before registration.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
(async()=>{
 const root=resolve(__dirname,'..'),M=await import(root+'/src/sync-conform-lab-model.js'),R=await import(root+'/src/sync-conform-lab-scene.js');
 const port=Number(process.env.QA_PORT||4389),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
 const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:390,height:920},hasTouch:true,reducedMotion:'reduce'}),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>{
   const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
   OscillatorNode.prototype.start=function(t=0){this.audit={t,hz:this.frequency.value,type:this.type};(window.scAudits||=[]).push(this.audit);return start.call(this,t);};
   OscillatorNode.prototype.stop=function(t=0){if(this.audit&&this.audit.end==null)this.audit.end=t;return stop.call(this,t);};
  });
  await p.goto(origin+'/');
  if(direct)await p.goto(origin+'/sync-conform-lab.html');
  else{await p.getByRole('button',{name:'Open navigation'}).tap();await p.locator('a[href="./sync-conform-lab.html"]').click();await p.waitForURL('**/sync-conform-lab.html');}
  const q=id=>p.locator('#sc-'+id),canvas=q('canvas'),m=i=>q('pair-'+i);
  const solution=i=>M.LABELS.map(x=>M.CASES[i].peaks.find(p=>p.truth===x).id);
  async function hit(point){
   await canvas.scrollIntoViewIfNeeded();const b=await canvas.boundingBox(),[x,y]=R.project(b.width,b.height,point);
   await p.touchscreen.tap(b.x+x,b.y+y);
  }
  async function play(btn,expected){
   await p.evaluate(()=>window.scAudits=[]);await btn.tap();
   await p.waitForFunction(n=>window.scAudits.length===n&&window.scAudits.every(e=>e.end>0),expected.events.length);
   const a=await p.evaluate(()=>window.scAudits),start=a[0].t-expected.events[0].at;
   for(const [i,n] of expected.events.entries()){
    const e=a[i];assert.ok(Math.abs(e.t-start-n.at)<1e-6);assert.ok(Math.abs(e.end-e.t-n.dur)<1e-6);
    assert.ok(Math.abs(e.hz-n.hz)<.004);assert.equal(e.type,n.type);
   }
   await q('stop').tap();return a;
  }
  assert.ok(await q('apply').isDisabled());
  const c=M.CASES[0],draft={pairs:solution(0),mode:'slide'};
  await play(q('raw'),M.planAudio(c,draft,'raw'));
  for(const i of [0,3]){
   await hit(R.eventPoint(0,c.picture[i].at));assert.match(await q('active').textContent(),new RegExp('当前 '+M.LABELS[i]));
   const id=draft.pairs[i],peak=c.peaks.find(n=>n.id===id);
   await hit(R.eventPoint(1,peak.at));assert.equal(await m(i).inputValue(),id);
  }
  const first=draft.pairs[0];
  await play(p.locator('[data-peek="'+first+'"]'),M.soundPeek(c,first));
  await m(1).selectOption(draft.pairs[0]);await m(2).selectOption(draft.pairs[2]);
  await q('mode').selectOption('slide');await q('check').tap();assert.match(await q('proof').textContent(),/不能重复/);
  assert.ok(await q('transfer').isDisabled());await m(1).selectOption(draft.pairs[1]);
  await play(q('apply'),M.planAudio(c,draft,'candidate'));
  await q('check').tap();assert.match(await q('result').textContent(),/通过.*只平移/);
  await q('transfer').tap();assert.match(await q('title').textContent(),/河岸.*24 fps/);assert.ok(await q('apply').isDisabled());
  const v=M.CASES[1],x={pairs:solution(1),mode:'slide'};
  for(const [i,id] of x.pairs.entries())await m(i).selectOption(id);
  await q('mode').selectOption('slide');await q('check').tap();assert.match(await q('result').textContent(),/不能交付/);assert.ok(await q('next').isHidden());
  assert.match(await q('proof').textContent(),/目前草稿残差/);assert.doesNotMatch(await q('proof').textContent(),/首尾拟合后的残差/);
  const phase=await canvas.evaluate(e=>e.toDataURL());await play(q('apply'),M.planAudio(v,x,'candidate'));
  assert.equal(await canvas.evaluate(e=>e.toDataURL()),phase);
  await q('mode').selectOption('stretch');x.mode='stretch';await play(q('apply'),M.planAudio(v,x,'candidate'));
  await q('check').tap();assert.match(await q('result').textContent(),/通过.*统一倍率/);
  const b=p.locator('[data-picture="0"]');await b.focus();await p.keyboard.press('ArrowRight');
  assert.match(await q('active').textContent(),/当前 B/);
  await play(q('window'),M.planAudio(v,x,'candidate',1));
  await q('next').tap();
  const z=M.CASES[2],y={pairs:solution(2),mode:'stretch'};
  for(const [i,id] of y.pairs.entries())await m(i).selectOption(id);
  await q('mode').selectOption('stretch');await q('check').tap();assert.match(await q('result').textContent(),/不能交付/);
  await play(q('apply'),M.planAudio(z,y,'candidate'));
  await q('mode').selectOption('hold');y.mode='hold';await q('check').tap();
  assert.match(await q('result').textContent(),/通过.*暂缓/);assert.match(await q('proof').textContent(),/不等于已经查明/);
  assert.deepEqual(errors,[]);
  const fb=await browser.newPage({viewport:{width:320,height:820},hasTouch:true,reducedMotion:'reduce'});
  await fb.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;localStorage.setItem('overtone-academy-v1','{"muted":true}');});
  await fb.goto(origin+'/sync-conform-lab.html');assert.ok(await fb.locator('#sc-fallback').isVisible());
  assert.equal(await fb.evaluate(()=>document.documentElement.scrollWidth),320);
  await fb.locator('[data-picture="0"]').focus();await fb.keyboard.press('ArrowRight');
  assert.match(await fb.locator('#sc-active').textContent(),/当前 B/);
  await fb.locator('#sc-pair-0').selectOption(first);assert.equal(await fb.locator('#sc-pair-0').inputValue(),first);
  await fb.locator('#sc-raw').tap();assert.match(await fb.locator('#sc-audio').textContent(),/已静音/);
  console.log('Sync conform QA passed: actual projected slate and peak pairing, guide offset then real drift and held-out no-fit, exact raw/conformed oscillators and timings, reduced-motion/keyboard/320px no Canvas.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
