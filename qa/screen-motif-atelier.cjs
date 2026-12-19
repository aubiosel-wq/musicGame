'use strict';
const A = require('node:assert/strict');
const pw = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');
const root = resolve(__dirname,'..');
const engine = process.env.QA_BROWSER || 'chromium', port = Number(process.env.QA_PORT || 7009);
const origin = 'http://127.0.0.1:' + port;
const exactTriad = (pitch, at) => [Math.round(at*1e6),pitch];
const guide = {
  a: { notes:[55,58,60,57], start:2, instrument:'wood' },
  b: { notes:[66,69,71,68], start:4, instrument:'bow' },
};
const transfer = {
  a: { notes:[55,53,56,52], start:5, instrument:'felt' },
  b: { notes:[69,67,70,66], start:2, instrument:'glass' },
};
const G_NATIVE=[[.36,55],[.72,58],[1.08,60],[1.8,57],[4.34,66],[4.86,69],[5.38,71],[6.42,68]];
const T_NATIVE=[[1.1,55],[1.54,53],[2.42,56],[2.86,52],[4.69,69],[5.00,67],[5.62,70],[5.93,66]];
const HZ=m=>440*2**((m-69)/12);

(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 let browser;
 try {
  for(let i=0;i<130;i++){
   if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;
   if(i===129)throw Error('server not ready');
   await new Promise(r=>setTimeout(r,50));
  }
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const page=await browser.newPage({viewport:{width:390,height:780},hasTouch:true,reducedMotion:'no-preference'});
  const errors=[],external=[];
  async function guard(p,deny=false){
   p.on('pageerror',err=>errors.push(err.message));
   await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort();});
   await p.addInitScript(deny=>{
    const q=window.testAudio={starts:[],stops:[],touch:false};
    if(deny){
     HTMLCanvasElement.prototype.getContext=()=>null;
     window.AudioContext=window.webkitAudioContext=undefined;
     return;
    }
    const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
    const disconnect=AudioNode.prototype.disconnect,connect=AudioNode.prototype.connect;
    q.disconnected=0;q.nativeContext=null;const isMaster=new WeakSet();
    AudioNode.prototype.connect=function(dst,...args){
     const value=connect.call(this,dst,...args);
     if(this instanceof GainNode&&dst===this.context.destination)isMaster.add(this);
     return value;
    };
    AudioNode.prototype.disconnect=function(...args){
     const value=disconnect.apply(this,args);
     if(isMaster.has(this)&&!args.length)q.disconnected++;
     return value;
    };
    OscillatorNode.prototype.start=function(at=0,...args){
     q.nativeContext=this.context;q.starts.push({at,hz:this.frequency.value,shape:this.type,constructor:this.context.constructor.name});
     return start.call(this,at,...args);
    };
    OscillatorNode.prototype.stop=function(...args){q.stops.push(args.length?args[0]:null);return stop.apply(this,args);};
    document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='sma-canvas')q.touch=true;},true);
   },deny);
  }
  await guard(page);
  await page.setViewportSize({width:1440,height:900});
  await page.goto(origin+'/');
  const link=page.locator('#sidebar a[href="./screen-motif-atelier.html"]');
  A.equal(await link.count(),1);
  await link.click();
  A.equal(new URL(page.url()).pathname,'/screen-motif-atelier.html');
  await page.setViewportSize({width:390,height:780});
  const f=(p,k)=>p.locator('#sma-'+k);
  const hot=(p,k)=>f(p,k).press('Enter');
  const isReady=(p,label)=>p.waitForFunction(label=>document.getElementById('sma-mode-note').textContent.includes(label),label);
  await isReady(page,'引导');
  A.equal(await page.evaluate(()=>testAudio.starts.length),0);
  const geometry=await page.evaluate(async()=>{
   const {projectScreenMotifScene}=await import('/src/screen-motif-scene.js');
   const {getStudy}=await import('/src/screen-motif-model.js');
   const c=document.getElementById('sma-canvas'),r=c.getBoundingClientRect();
   return projectScreenMotifScene(Math.round(r.width),Math.round(r.height),getStudy('guide'),{activeShot:'a',activeMarker:'signal'});
  });
  A.ok(geometry&&typeof geometry==='object');
  const target=geometry.targets.find(t=>t.kind==='marker'&&t.place==='world'&&t.value==='handoff');
  A.ok(target&&target.w>=44&&target.h>=44);
  await f(page,'canvas').tap({position:{x:target.x,y:target.y}});
  A.equal(await f(page,'marker').inputValue(),'handoff');
  A.ok(await page.evaluate(()=>testAudio.touch));
  await f(page,'canvas').focus(); await page.keyboard.press('ArrowRight');
  A.equal(await f(page,'shot').inputValue(),'b');
  await page.keyboard.press('ArrowDown');
  A.match(await f(page,'status').textContent(),/档案抽屉|脚步离开/);
  A.match(await f(page,'draft').textContent(),/未设置音色/);
  A.ok(await f(page,'check').isDisabled());

  async function edit(p,shot,field,val){
   if(await f(p,'shot').inputValue()!==shot)await f(p,'shot').selectOption(shot);
   if(await f(p,'field').inputValue()!==field)await f(p,'field').selectOption(field);
   await f(p,'value').selectOption(String(val));
   A.ok(!(await f(p,'commit').isDisabled()), 'cannot commit '+[shot,field,val].join(' '));
   await hot(p,'commit');
  }
  async function write(p,d){
   for(const [shot,o] of Object.entries(d)){
    await edit(p,shot,'start',o.start);
    await edit(p,shot,'instrument',o.instrument);
    for(let i=0;i<o.notes.length;i++)await edit(p,shot,'n'+i,o.notes[i]);
   }
  }
  function assertLedger(raw,expected,first){
   A.equal(raw.length,expected.length);
   for(let i=0;i<expected.length;i++){
    const [at,n]=expected[i];A.deepEqual(exactTriad(n,raw[i].at-first),exactTriad(n,at));
    A.ok(Math.abs(raw[i].hz-HZ(n))<1e-3, JSON.stringify({observed:raw[i],n}));
   }
  }
  const starts=(p)=>p.evaluate(()=>testAudio.starts);
  async function playBoth(p,expected){
   const before=(await starts(p)).length;
   await hot(p,'play-both');
   if(expected){
    await p.waitForFunction(n=>testAudio.starts.length===n,before+expected.length);
    const raw=(await starts(p)).slice(before);
    const origin=raw[0].at-expected[0][0];
    assertLedger(raw,expected,origin);
   }
   await p.waitForFunction(()=>document.getElementById('sma-play-proof').textContent.includes('2/2')&&
    document.getElementById('sma-check').disabled===false,null,{timeout:28000});
  }
  const result=f(page,'result');
  await write(page,{...guide,a:{...guide.a,start:1}});
  A.ok(await f(page,'check').isDisabled());
  await hot(page,'play-fixed');
  await page.waitForFunction(()=>testAudio.starts.length===4);
  await f(page,'stop').press('Enter');
  A.ok(await f(page,'check').isDisabled());
  const old=G_NATIVE.map(([at,n],i)=>[i<4?at-.18:at,n]);
  await playBoth(page,old);
  await hot(page,'check');
  A.equal(await result.getAttribute('data-passed'),'false');
  A.match(await result.textContent(),/雨夜站台 · 最后一音起音与画面动作：需修订/);
  A.match(await result.textContent(),/雨夜站台 · 相邻音程方向和半音数：符合/);
  await edit(page,'a','start',2); A.ok(await f(page,'check').isDisabled()); A.ok(await result.isHidden());
  await playBoth(page,G_NATIVE);
  await hot(page,'check');
  A.equal(await result.getAttribute('data-passed'),'true');
  A.equal(await result.getAttribute('data-modality'),'audio');
  await page.locator('[data-study="transfer"]').press('Enter');await isReady(page,'独立');
  A.ok(await result.isHidden());A.match(await f(page,'draft').textContent(),/未设置音色/);
  A.match(await f(page,'summary').textContent(),/G4 @ 0 · F4 @ 2/);
  A.equal((await starts(page)).length,20);
  await write(page,transfer);
  const oldStarts=(await starts(page)).length;
  await hot(page,'play-both');
  await page.waitForFunction(n=>testAudio.starts.length===n,oldStarts+8);
  await page.waitForFunction(()=>testAudio.nativeContext.currentTime>testAudio.starts.at(-8).at+.05);
  await f(page,'stop').press('Enter');
  A.ok(await f(page,'check').isDisabled());
  A.match(await f(page,'play-proof').textContent(),/0\/2/);
  A.ok((await page.evaluate(()=>testAudio.stops.filter(x=>x===null).length))>=8);
  await playBoth(page,T_NATIVE);await hot(page,'check');
  A.equal(await result.getAttribute('data-passed'),'true');
  A.equal(await result.getAttribute('data-modality'),'audio');

  const q=await browser.newPage({viewport:{width:320,height:650},reducedMotion:'reduce',forcedColors:'active'});
  await guard(q,true);await q.goto(origin+'/screen-motif-atelier.html');await isReady(q,'引导');
  A.ok(await f(q,'fallback').isVisible());A.ok(await f(q,'canvas').isHidden());
  A.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  A.ok(await f(q,'commit').evaluate(e=>e.getBoundingClientRect().height>=44));
  await f(q,'visual-only').check();
  await write(q,guide);
  await hot(q,'play-both');
  await q.waitForFunction(()=>document.getElementById('sma-playhead').textContent.includes('雨夜站台'));
  await q.waitForFunction(()=>document.getElementById('sma-playhead').textContent.includes('档案长廊'),null,{timeout:15000});
  await q.waitForFunction(()=>document.getElementById('sma-check').disabled===false,null,{timeout:20000});
  await hot(q,'check');
  A.equal(await f(q,'result').getAttribute('data-passed'),'true');
  A.equal(await f(q,'result').getAttribute('data-modality'),'visual');
  A.match(await f(q,'result').textContent(),/画面与谱面校验/);
  A.equal(await q.evaluate(()=>testAudio.starts.length),0);
  await f(q,'visual-only').uncheck();await f(q,'visual-only').check();
  await q.evaluate(()=>{
   const nativeFrame=requestAnimationFrame,nativeCancel=cancelAnimationFrame;
   let now=0,id=0,work=new Map();
   const override=Object.getOwnPropertyDescriptor(performance,'now');
   Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
   window.requestAnimationFrame=fn=>{work.set(++id,fn);return id;};
   window.cancelAnimationFrame=i=>work.delete(i);
   window.jumpScreenTime=t=>{now=t;const callbacks=[...work.values()];work.clear();for(const fn of callbacks)fn(t);};
   window.restoreScreenTime=()=>{
    window.requestAnimationFrame=nativeFrame;window.cancelAnimationFrame=nativeCancel;
    if(override)Object.defineProperty(performance,'now',override);else delete performance.now;
   };
  });
  // Trigger the native accessible button once, then inject a known missed-frame schedule.
  await hot(q,'play-both');await q.evaluate(()=>{jumpScreenTime(1801);jumpScreenTime(3301);jumpScreenTime(7981);restoreScreenTime();});
  A.ok(await f(q,'check').isDisabled());A.match(await f(q,'play-proof').textContent(),/0\/2/);
  A.match(await f(q,'status').textContent(),/画面动作未能呈现/);
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  console.log(JSON.stringify({engine,version:browser.version(),originalAuthoredLayouts:true,canvasKeyboard:true,independentAttacks:G_NATIVE,T_NATIVE,
   realGuideEarlyAttackReject:true,fullAandBOnly:true,nativePresentWithoutAudio:true,skippedActionFramesDidNotCount:true,hardwareVerified:false}));
 } finally {
  await browser?.close();
  if(srv.exitCode===null){srv.kill();await once(srv,'exit');}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
