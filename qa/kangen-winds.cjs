const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const port=+(process.env.QA_PORT||5125),origin='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
const file='/kangen-winds.html';
const get=p=>id=>p.locator('#kw-'+id);
const text=async p=>(await p.locator('#kw-result').textContent())||'';
async function set(p,guess){
 const $=get(p);
 for(const [id,what] of Object.entries(guess))await $(id).selectOption(String(what));
}
const guide={opening:'A',reed:'C',support:'B',entry:6,breath:11};
const transfer={opening:'B',reed:'A',support:'C',entry:9,breath:13.5};
async function waitText(p,id,part){
 await p.waitForFunction(([id,part])=>document.getElementById('kw-'+id).textContent.includes(part),[id,part],{timeout:16000});
}
function wire(p){
 const errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();external.push(r.request().url());return r.abort();});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(external,[]);};
}
async function smoke(p){
 const $=get(p);assert.equal((await p.goto(origin+file)).status(),200);
 await $('opening').locator('option').nth(3).waitFor({state:'attached'});
 assert.equal(await $('transfer').isDisabled(),true);
 assert.equal(await $('text-evidence').isHidden(),true);
 assert.equal(await $('entry').inputValue(),'');
}
async function check(p,pass,route){
 await get(p)('check').press('Enter');
 const el=get(p)('result');assert.equal(await el.getAttribute('data-pass'),String(pass),await get(p)('errors').innerText());
 assert.equal(await el.getAttribute('data-route'),route);
}
async function live(p){
 const done=wire(p),$=get(p);await smoke(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 await $('canvas').scrollIntoViewIfNeeded();
 const loc=await p.evaluate(async()=>{
  const c=document.querySelector('#kw-canvas'),r=c.getBoundingClientRect(),{projectKangenControls}=await import('/src/kangen-winds-scene.js');
  const g=projectKangenControls(r.width,r.height,{station:'B',ticks:18,selectedTick:null,timelinePage:Number(c.dataset.timelinePage)||0});
  const t=g.ticks.find(x=>Number.isFinite(x.tick));
  return {mx:r.x+t.x,my:r.y+t.y,tick:t.tick,
   targets:[...g.ticks,...g.pageTargets].map(x=>[x.left,x.top,x.right,x.bottom])};
 });
 for(const [i,a] of loc.targets.entries()){
  assert.ok(a[2]-a[0]>=44-1e-7&&a[3]-a[1]>=44-1e-7,JSON.stringify(a));
  assert.ok(loc.targets.slice(i+1).every(b=>Math.min(a[2],b[2])<=Math.max(a[0],b[0])||Math.min(a[3],b[3])<=Math.max(a[1],b[1])));
 }
 await p.touchscreen.tap(loc.mx,loc.my);assert.equal(await $('entry').inputValue(),String(loc.tick));
 assert.equal(await $('breath').inputValue(),'');
 await $('marker-breath').press('Enter');assert.equal(await $('marker-breath').getAttribute('aria-pressed'),'true');
 await $('canvas').scrollIntoViewIfNeeded();
 const second=await p.evaluate(async()=>{
  const c=document.querySelector('#kw-canvas'),r=c.getBoundingClientRect(),{projectKangenControls}=await import('/src/kangen-winds-scene.js');
  const g=projectKangenControls(r.width,r.height,{station:'B',ticks:18,selectedTick:null,marker:'breath',timelinePage:Number(c.dataset.timelinePage)||0});
  const t=g.ticks.find(x=>Number.isFinite(x.tick)&&x.tick!==Number(document.querySelector('#kw-entry').value));
  return {x:r.x+t.x,y:r.y+t.y,tick:t.tick};
 });
 await p.touchscreen.tap(second.x,second.y);assert.equal(await $('breath').inputValue(),String(second.tick));assert.equal(await $('entry').inputValue(),String(loc.tick));
 await $('canvas').press('ArrowLeft');assert.equal(await $('station-a').getAttribute('aria-pressed'),'true');
 await set(p,guide);
 await $('check').press('Enter');assert.match(await text(p),/完整播放/);
 await $('reference').press('Enter');await waitText(p,'audio','正在试听');
 await $('stop').press('Escape');
 await $('check').press('Enter');assert.match(await text(p),/提前停止/);
 await $('reference').press('Enter');await waitText(p,'audio','播放结束');
 await set(p,{entry:4});await check(p,false,'hearing');assert.match(await $('errors').innerText(),/加入位置/);
 await set(p,{entry:6,breath:5});await check(p,false,'hearing');assert.match(await $('errors').innerText(),/局部|停顿|中断/);
 await set(p,{breath:11});await check(p,true,'hearing');
 await $('lens').press('Enter');await waitText(p,'audio','正在试听');
 await $('station-c').press('Enter');await waitText(p,'audio','原时间轴继续');
 assert.equal(await $('entry').inputValue(),'6');
 await $('transfer').press('Enter');assert.equal(await $('stop').isDisabled(),true);
 assert.equal(await $('entry').inputValue(),'');
 assert.equal(await $('text-evidence').isHidden(),true);
 await $('text-mode').press('Enter');assert.equal(await $('transfer').isDisabled(),true);
 assert.equal(await $('reference').isDisabled(),true);assert.equal(await $('lens').isDisabled(),true);assert.equal(await $('solo').isDisabled(),true);
 await $('text-evidence').waitFor({state:'visible'});assert.match(await $('text-evidence').innerText(),/并发音/);
 await set(p,guide);await check(p,true,'text');
 await $('transfer').press('Enter');
 await set(p,{...transfer,opening:'A',reed:'B'});await check(p,false,'text');assert.match(await $('errors').innerText(),/功能/);
 await set(p,transfer);await check(p,true,'text');
 assert.match(await text(p),/文字读证.*第 9 格加入/);
 done();return {realTouchProjectedBothMarks:true,keyboardFocus:true,fullAudioSilenceGated:true,wrongPositionsRejected:true,stationLensContinues:true,separateUnseenText:true};
}
async function fallback(p){
 const done=wire(p),$=get(p);
 await p.addInitScript(()=>{
  HTMLCanvasElement.prototype.getContext=()=>null;
  window.kwAudioAttempts=0;window.AudioContext=function(){++window.kwAudioAttempts;throw new Error('Audio intentionally unavailable');};
 });
 await smoke(p);await $('fallback').waitFor({state:'visible'});assert.equal(await $('canvas').isHidden(),true);
 await $('reference').press('Enter');await waitText(p,'audio','无法启动');
 await $('text-mode').press('Enter');await set(p,guide);await check(p,true,'text');
 assert.equal(await p.evaluate(()=>window.kwAudioAttempts),1);
 assert.ok((await $('check').boundingBox()).height>=44);
 done();return {nativeNoCanvas:true,audioFailureDoesNotEarnHearing:true};
}
(async()=>{
 const cw=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:cw});let b;
 try{
  await once(host.stdout,'data');
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{executablePath:process.env.BROWSER_EXECUTABLE||undefined});
  const jobs=[{w:320,fn:live},{w:1440,fn:fallback}];
  const proof=await Promise.all(jobs.map(async ({w,fn})=>{
   const p=await b.newPage({viewport:{width:w,height:780},hasTouch:w===320,reducedMotion:'reduce'});
   try{return await fn(p);}finally{await p.close();}
  }));
  console.log(JSON.stringify({engine,version:b.version(),proof}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
