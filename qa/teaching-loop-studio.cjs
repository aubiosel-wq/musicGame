'use strict';
const assert=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),path=require('node:path'),net=require('node:net');
const root=path.resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const port=()=>new Promise((ok,no)=>{const s=net.createServer();s.once('error',no);s.listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>ok(port));});});
(async()=>{
 const local=process.env.QA_PORT||await port(),origin='http://127.0.0.1:'+local;
 const server=spawn(process.execPath,['server.mjs','--port',String(local)],{cwd:root,stdio:'ignore'});
 let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('server not ready');await sleep(45);}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const errors=[],outside=[];
  async function page(mode){
   const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
   await p.route('**/*',r=>{const req=r.request();if(new URL(req.url()).origin===origin&&req.method()==='GET')return r.continue();outside.push(req.url());return r.abort();});
   p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(mode=>{
    const q=window.fixture={starts:[],contexts:0};
    if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
    const Base=window.AudioContext||window.webkitAudioContext;
    window.AudioContext=class extends Base{constructor(...args){super(...args);q.contexts++;}};
    const original=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(t=0){q.starts.push({time:t,hz:this.frequency.value,wave:this.type});return original.call(this,t);};
   },mode);
   await p.goto(origin+'/teaching-loop-studio.html');await p.locator('#clp-start option:nth-child(2)').waitFor({state:'attached'});
   return p;
  }
  function controls(p){
   const el=k=>p.locator('#clp-'+k);
   async function set(k,v){await el(k).selectOption(String(v));}
   async function click(k){await el(k).press('Enter');}
   async function cut(lo,hi){await set('start',lo);await set('end',hi);await click('write-loop');}
   async function route(st,tr,enabled=true){await set('station',st);await set('track',tr);await click(enabled?'connect':'disconnect');}
   async function seam(a){await set('seam',a);await click('write-seam');}
   async function awaitRound(st){await p.waitForFunction(x=>document.querySelector('#clp-playhead').textContent.includes(x+' · 完成两轮'),st,{timeout:12500});}
   return {el,cut,route,seam,awaitRound,set,click};
  }
  const p=await page('draw'),h=controls(p),el=h.el;
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  assert.equal(await el('score').isHidden(),true);assert.equal(await el('check').isDisabled(),true);
  assert.equal(await el('play-teacher').isDisabled(),true);
  const box=await el('canvas').boundingBox();
  const geom=await p.evaluate(async({w,h})=>{
   const g=await import('/src/teaching-loop-studio-scene.js'),m=await import('/src/teaching-loop-studio-model.js');
   return g.projectTeachingLoopStudio(w,h,m.getStudy('guide')).targets;
  },{w:box.width,h:box.height});
  const learner=geom.find(x=>x.value==='learner');
  await el('canvas').scrollIntoViewIfNeeded();const a=await el('canvas').boundingBox();
  await p.touchscreen.tap(a.x+learner.x,a.y+learner.y);
  assert.equal(await el('station').inputValue(),'learner');assert.match(await el('packet').textContent(),/练习桌：未接/);
  await el('canvas').press('ArrowUp');assert.equal(await el('track').inputValue(),'score');
  assert.match(await el('packet').textContent(),/练习桌：未接/);
  await el('canvas').press('Enter');assert.ok(await el('station').evaluate(e=>document.activeElement===e));
  await h.cut(2,18);await h.seam('both');
  for(const t of ['pulse','backing','answer','score'])await h.route('teacher',t);
  for(const t of ['pulse','backing','score'])await h.route('learner',t);
  await el('visual-only').check();await h.click('play-teacher');
  assert.match(await el('proof').textContent(),/讲台.*中间接缝 2 枚/);
  assert.equal(await el('score').locator('li').count(),5);
  await h.set('station','learner');
  assert.match(await el('proof').textContent(),/讲台/);
  await h.awaitRound('讲台');assert.equal(await el('check').isDisabled(),true);
  await h.click('play-learner');assert.equal(await el('score').locator('li').count(),5);
  await h.awaitRound('练习桌');assert.equal(await el('check').isDisabled(),false);
  await h.click('check');
  assert.match(await el('result').textContent(),/待修订：接缝/);assert.match(await el('result').textContent(),/待修订：练习桌不接入参考谱/);
  assert.match(await el('result').textContent(),/不声称实际听过/);
  assert.deepEqual(await p.evaluate(()=>[fixture.contexts,fixture.starts.length]),[0,0]);
  await h.route('learner','score',false);assert.equal(await el('result').isHidden(),true);assert.equal(await el('score').isHidden(),true);
  assert.equal(await el('check').isDisabled(),true);
  await p.locator('[data-study=transfer]').press('Enter');
  await el('visual-only').uncheck();await h.cut(2,14);await h.seam('next');
  for(const t of ['pulse','backing','answer','score'])await h.route('teacher',t);
  for(const t of ['pulse','backing'])await h.route('learner',t);
  await h.click('play-teacher');await p.waitForFunction(()=>fixture.starts.length>0);
  assert.match(await el('proof').textContent(),/中间接缝 1 枚/);
  const teacher=await p.evaluate(()=>fixture.starts.length);
  await h.awaitRound('讲台');await h.click('play-learner');await h.awaitRound('练习桌');await h.click('check');
  assert.match(await el('result').textContent(),/两路素材都符合/);
  assert.equal(await el('score').isHidden(),true);
  const data=await p.evaluate(k=>({contexts:fixture.contexts,a:fixture.starts.slice(0,k),b:fixture.starts.slice(k)}),teacher);
  assert.equal(data.contexts,1);assert.equal(data.a.filter(n=>n.wave==='triangle').length,10);assert.ok(data.b.length>4);assert.equal(data.b.some(n=>n.wave==='triangle'),false);
  for(const mode of ['native','forced']){
   const f=await page(mode),g=controls(f);
   assert.equal(await g.el('canvas').isHidden(),true);assert.equal(await g.el('fallback').isVisible(),true);assert.equal(await g.el('stage-keys').isHidden(),true);
   assert.ok(await f.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   await g.cut(2,18);await g.route('learner','score');await g.click('play-learner');
   assert.match(await g.el('status').textContent(),/未启动音频/);assert.ok(await g.el('score').isHidden());
   assert.deepEqual(await f.evaluate(()=>[fixture.contexts,fixture.starts.length]),[0,0]);
   assert.equal(await g.el('check').isDisabled(),true);
   await f.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:browser.version(),teacherSources:data.a.length,learnerSources:data.b.length,
   wrongDoubleSeamAndPaper:true,actualRoutingCorrected:true,liveScoreIsolation:true,projectedTouch:true,nativeAndForcedFallback:true,teacherOrDeviceVerified:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
