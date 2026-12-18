// Chromium acceptance. QA_STATIC=1 before hallway registration.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
(async()=>{
 const root=resolve(__dirname,'..');
 const M=await import(root+'/src/contrast-workshop-model.js');
 const R=await import(root+'/src/contrast-workshop-scene.js');
 const port=Number(process.env.QA_PORT||4366),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
 const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready);
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:390,height:930},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>{
   const start=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(t=0){
    (window.cwStarts||=[]).push({t,hz:this.frequency.value,type:this.type});
    return start.call(this,t);
   };
  });
  await p.goto(origin+'/');
  if(direct)await p.goto(origin+'/contrast-workshop.html');
  else{await p.getByRole('button',{name:'Open navigation'}).tap();await p.locator('a[href="./contrast-workshop.html"]').click();await p.waitForURL(origin+'/contrast-workshop.html');}
  const q=id=>p.locator('#cw-'+id),canvas=q('canvas'),cell=i=>q('cell-'+i);
  await canvas.waitFor();
  async function touch(i,n,expected=String(n)){
   await canvas.scrollIntoViewIfNeeded();const r=await canvas.boundingBox(),[x,y]=R.project(r.width,r.height,R.cellPoint(i,n));
   await p.touchscreen.tap(r.x+x,r.y+y);assert.equal(await cell(i).inputValue(),expected);
  }
  const fill=async a=>{for(const [i,n] of a.entries())await cell(i).selectOption(n===null?'':String(n));};
  async function audio(btn,index,draft,kind){
   await p.evaluate(()=>window.cwStarts=[]);await q(btn).tap();
   const c=M.CASES[index],v=M.VOICES[c.voice],s=M.score(c,draft,kind);
   await p.waitForFunction(n=>window.cwStarts.length===n,s.notes.length*2);
   const got=await p.evaluate(()=>window.cwStarts),t0=got[0].t-s.notes[0].at;
   for(const [i,n] of s.notes.entries()){
    for(const [k,factor,type] of [[0,1,v.type],[1,v.overtone,'sine']]){
     const a=got[2*i+k];assert.ok(Math.abs(a.t-t0-n.at)<1e-6);assert.ok(Math.abs(a.hz-n.hz*factor)<.003);assert.equal(a.type,type);
    }
   }
   await q('stop').tap();return got;
  }
  assert.ok(await q('transfer').isDisabled());
  const base=await canvas.evaluate(c=>c.toDataURL());
  await audio('a',0,M.blank(),'sample');assert.equal(await canvas.evaluate(c=>c.toDataURL()),base);
  await fill(M.CASES[0].a.map(n=>n===null?null:7-n));await q('check').tap();
  assert.match(await q('proof').textContent(),/待改：节奏位置：0 格不同/);
  assert.match(await q('proof').textContent(),/达标：开头走向/);
  await q('clear').tap();
  await touch(0,5);await touch(1,3);await touch(1,3,'');await touch(1,3);await touch(3,2);await touch(5,1);
  await cell(6).focus();await p.keyboard.press('ArrowDown');assert.equal(await cell(6).inputValue(),'0');
  const draft=[5,3,null,2,null,1,0,null];await audio('b',0,draft,'edit');
  const played=await audio('full',0,draft,'full');
  const source=M.CASES[0].a.filter(x=>x!==null).length*2;
  for(let i=0;i<source;i++){
   const last=played[played.length-source+i];
   assert.equal(played[i].hz,last.hz);
   assert.equal(played[i].type,last.type);
   assert.ok(Math.abs(last.t-played[i].t-8*M.beatSeconds(M.CASES[0]))<1e-6);
  }
  await q('check').tap();assert.match(await q('result').textContent(),/通过三项/);
  await q('transfer').tap();assert.match(await q('case').textContent(),/D 大调.*116 BPM/);
  assert.ok(await q('b').isDisabled());assert.equal(await cell(0).inputValue(),'');
  const fresh=await canvas.evaluate(c=>c.toDataURL());assert.notEqual(fresh,base);
  const b=[1,null,3,null,4,2,0,null];await fill(b);
  await audio('full',1,b,'full');await q('check').tap();assert.match(await q('result').textContent(),/通过三项/);
  await q('next').tap();assert.match(await q('case').textContent(),/F 大调.*78 BPM/);
  if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
  assert.deepEqual(errors,[]);
  const noCanvas=await browser.newPage({viewport:{width:320,height:820},hasTouch:true,reducedMotion:'reduce'});
  await noCanvas.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;localStorage.setItem('overtone-academy-v1','{"muted":true}');});
  await noCanvas.goto(origin+'/contrast-workshop.html');assert.ok(await noCanvas.locator('#cw-fallback').isVisible());
  assert.equal(await noCanvas.evaluate(()=>document.documentElement.scrollWidth),320);
  await noCanvas.locator('#cw-cell-0').selectOption('2');assert.match(await noCanvas.locator('#cw-edit-status').textContent(),/1 个起音/);
  await noCanvas.locator('#cw-full').tap();assert.match(await noCanvas.locator('#cw-audio').textContent(),/已静音/);
  console.log('M66 QA passed: 3D touchscreen author/toggle, native keyboard select, actual A/B/ABA schedules, unchanged A return, wrong rhythm, new theme/key/tempo/voice, reduced motion and 320px no-Canvas/mute.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
