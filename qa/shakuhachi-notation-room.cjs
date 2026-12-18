// Chromium acceptance. QA_STATIC=1 before integrated entry.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
(async()=>{
 const root=resolve(__dirname,'..'),M=await import(root+'/src/shakuhachi-notation-room-model.js'),S=await import(root+'/src/shakuhachi-notation-room-scene.js');
 const port=Number(process.env.QA_PORT||4373),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
 const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready);
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:390,height:915},hasTouch:true,reducedMotion:'reduce'}),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>{
   const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop,ramp=AudioParam.prototype.linearRampToValueAtTime;
   OscillatorNode.prototype.start=function(t=0){this.e={t,f:this.frequency.value,type:this.type};(window.srEvents||=[]).push(this.e);return start.call(this,t);};
   OscillatorNode.prototype.stop=function(t=0){if(this.e&&this.e.end==null)this.e.end=t;return stop.call(this,t);};
   AudioParam.prototype.linearRampToValueAtTime=function(v,t){if(v===.047)(window.srNotches||=[]).push(t);return ramp.call(this,v,t);};
  });
  await p.goto(origin+'/');
  if(direct)await p.goto(origin+'/shakuhachi-notation-room.html');
  else{await p.getByRole('button',{name:'Open navigation'}).tap();await p.locator('a[href="./shakuhachi-notation-room.html"]').click();await p.waitForURL(origin+'/shakuhachi-notation-room.html');}
  const q=id=>p.locator('#sr-'+id),slot=i=>p.locator('[data-slot="'+i+'"]');
  async function hit(point){
   const canvas=q('canvas');await canvas.scrollIntoViewIfNeeded();const r=await canvas.boundingBox(),[x,y]=S.project(r.width,r.height,point);
   await p.touchscreen.tap(r.x+x,r.y+y);
  }
  async function verifyAudio(n,mode,draft){
   const c=M.CASES[n],want=M.score(c,draft,mode==='sheet'?'sheet':'draft').events;
   await p.evaluate(()=>{window.srEvents=[];window.srNotches=[];});
   await q(mode).tap();
   await p.waitForFunction(n=>window.srEvents.length===n&&window.srEvents.every(e=>e.end>0),want.length);
   const got=await p.evaluate(()=>({events:window.srEvents,notches:window.srNotches})),t=got.events[0].t-want[0].start;
   for(const [i,n] of want.entries()){
    const e=got.events[i];assert.ok(Math.abs(e.t-t-n.start)<1e-6);assert.ok(Math.abs(e.end-t-n.end)<1e-6);
    assert.ok(Math.abs(e.f-n.hz)<.003);assert.equal(e.type,n.type);
   }
   const cuts=want.flatMap(e=>e.cuts);
   assert.equal(got.notches.length,cuts.length);cuts.forEach((x,i)=>assert.ok(Math.abs(x+t-got.notches[i])<1e-6));
   await q('stop').tap();
  }
  const set=async (i,w,{extra=false,cut=w.cut}={})=>{
   await slot(i).tap();
   if(w.kind==='rest'){await q('rest').tap();return;}
   await q('closed').tap();
   for(const [j,v] of M.holes(w.mask).entries())if(v)await q('hole-'+(j+1)).tap();
   if(extra)await q('hole-1').tap();
   if(cut)await q('cut').tap();
  };
  const guide=M.answer(M.CASES[0]);
  await hit(S.cardPoint(1));assert.equal(await slot(1).getAttribute('aria-pressed'),'true');
  await hit(S.holePoint(4));assert.equal(await q('hole-5').getAttribute('aria-pressed'),'true');
  await hit(S.holePoint(4));await hit(S.holePoint(0));assert.equal(await q('hole-1').getAttribute('aria-pressed'),'true');
  for(const [i,w] of guide.entries())if(i!==1)await set(i,w,{cut:false,extra:i===6});
  await q('check').tap();assert.match(await q('proof').textContent(),/孔位不符/);assert.ok(await q('transfer').isDisabled());
  await hit(S.cardPoint(6));await hit(S.holePoint(0));
  await hit(S.cardPoint(3));await hit(S.cutPoint);assert.equal(await q('cut').getAttribute('aria-pressed'),'true');
  await q('check').tap();assert.match(await q('result').textContent(),/均通过/);
  await verifyAudio(0,'play',guide);await verifyAudio(0,'sheet');
  await q('transfer').tap();assert.match(await q('title').textContent(),/雪后石阶/);
  assert.ok(await q('sheet').isDisabled());assert.ok(await q('chart').isHidden());
  await slot(0).focus();await p.keyboard.press('ArrowLeft');assert.equal(await slot(4).getAttribute('aria-pressed'),'true');
  const transfer=M.answer(M.CASES[1]);
  for(const [i,w] of transfer.entries())await set(i,w,{cut:i===4});
  await q('check').tap();assert.match(await q('proof').textContent(),/而不是在休止之后/);
  assert.ok(await q('next').isHidden());
  await verifyAudio(1,'play',transfer.map((x,i)=>({...x,cut:i===4})));
  await set(4,transfer[4]);await set(5,transfer[5]);await q('check').tap();assert.match(await q('result').textContent(),/均通过/);
  await verifyAudio(1,'play',transfer);
  await q('next').tap();assert.match(await q('title').textContent(),/雨帘转角/);assert.ok(await q('sheet').isDisabled());
  for(const [i,w] of M.answer(M.CASES[2]).entries())await set(i,w);
  await q('check').tap();assert.match(await q('result').textContent(),/均通过/);
  assert.deepEqual(errors,[]);
  const fb=await browser.newPage({viewport:{width:320,height:820},hasTouch:true,reducedMotion:'reduce'});
  await fb.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;localStorage.setItem('overtone-academy-v1','{"muted":true}');});
  await fb.goto(origin+'/shakuhachi-notation-room.html');assert.ok(await fb.locator('#sr-fallback').isVisible());
  assert.equal(await fb.evaluate(()=>document.documentElement.scrollWidth),320);
  await fb.locator('#sr-hole-1').focus();await fb.keyboard.press('Enter');assert.match(await fb.locator('#sr-state').textContent(),/F4/);
  await fb.locator('#sr-play').tap();assert.match(await fb.locator('#sr-audio').textContent(),/已静音/);
  console.log('M73 QA passed: projected score cells/tube holes/cut, independent changed notation, wrong cumulative opening and post-rest cut, actual pitch duration and amplitude-notch schedules, native keyboard, 320px canvas fallback.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
