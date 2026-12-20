'use strict';
const a=require('node:assert/strict'), pw=require('playwright'), {spawn}=require('node:child_process'), {resolve}=require('node:path');
const root=resolve(__dirname,'..'), engine=process.env.QA_BROWSER||'chromium', port=Number(process.env.QA_PORT||44968), origin='http://127.0.0.1:'+port;
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const errors=[],outbound=[],results=[];
  async function open(mode){
   const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{const q=r.request();if(new URL(q.url()).origin===origin&&q.method()==='GET')return r.continue();outbound.push(q.url());return r.abort();});
   await p.addInitScript(mode=>{
    if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
    const q=window.csrNative={contexts:0,starts:[],stops:[],owners:new Set()};
    const Base=window.AudioContext??window.webkitAudioContext;
    if(Base)window.AudioContext=class extends Base{constructor(...args){super(...args);q.contexts++;}};
    const start=OscillatorNode.prototype.start, stop=OscillatorNode.prototype.stop;
    OscillatorNode.prototype.start=function(t,...args){q.owners.add(this.context);q.starts.push([t,this.frequency.value,this.type]);return start.call(this,t,...args);};
    OscillatorNode.prototype.stop=function(t,...args){if(Number.isFinite(t))q.stops.push(t);return Number.isFinite(t)?stop.call(this,t,...args):stop.call(this,...args);};
   },mode);
   await p.goto(origin+'/orchestral-part-prep.html');
   const el=id=>p.locator('#csr-'+id);
   a.equal(await el('bench').isHidden(),true);a.deepEqual(await p.evaluate(()=>[csrNative.contexts,csrNative.starts.length]),[0,0]);
   await el('open').press('Enter');await el('bench').waitFor();
   a.ok(await el('transport').evaluate(n=>n===document.activeElement));
   a.ok(await p.locator('#opp-main').isHidden());a.equal(await el('canvas').isVisible(),mode==='draw');
   a.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),mode==='forced');
   a.equal(await el('fallback').isVisible(),mode!=='draw');
   a.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   return [p,el];
  }
  const [p,el]=await open('draw'), click=id=>el(id).press('Enter'), set=(id,value)=>el(id).selectOption(String(value));
  const native=()=>p.evaluate(()=>[csrNative.contexts,csrNative.starts.length,csrNative.stops.length,csrNative.owners.size]);
  await el('canvas').scrollIntoViewIfNeeded();
  const b=await el('canvas').boundingBox();
  const hit=await p.evaluate(async ({width,height})=>{
   const m=await import('/src/clarinet-section-articulation-model.js'),g=await import('/src/clarinet-section-articulation-scene.js');
   return g.projectClarinetSectionArticulation(width,height,m.getStudy('guide')).targets.find(t=>t.value==='flute');
  },b);
  a.ok(hit.w>=44&&hit.h>=44);
  await p.touchscreen.tap(b.x+hit.x,b.y+hit.y);
  a.equal(await el('monitor').inputValue(),'flute');
  a.equal(await el('follow').inputValue(),'');
  a.deepEqual(await native(),[0,0,0,0]);
  await set('monitor','guides');await click('play-ref');
  await p.waitForFunction(()=>document.querySelector('#csr-status').textContent.includes('呈现结束'),null,{timeout:9000});
  a.deepEqual(await native(),[1,20,20,1]);a.ok(await el('check').isDisabled());
  a.match(await el('receipts').textContent(),/参考呈现：两席参考/);
  async function write(bar,anchor,head,gate,shift){
   await p.locator(`[data-csr-bar="${bar}"]`).press('Enter');
   for(const [id,v] of [['follow',anchor],['head-gate',head],['run-gate',gate],['shift',shift]]) await set(id,v);
   a.ok(await el('play-all').isDisabled());
   await click('write');
  }
  await write(0,'principal',2,3,0);await write(1,'principal',6,2,0);
  await click('play-all');a.ok(await el('check').isDisabled());
  await p.waitForFunction(()=>!document.querySelector('#csr-check').disabled,null,{timeout:9000});
  await click('check');a.match(await el('result').textContent(),/1\/2/);
  a.match(await el('result').textContent(),/第 1 小节：参考席 再检查；首音长度 吻合；短音长度 吻合；起拍格 吻合/);
  a.deepEqual(await native(),[1,50,50,1]);
  await p.locator('[data-csr-bar="0"]').press('Enter');await set('follow','flute');await click('write');
  a.ok(await el('check').isDisabled());a.ok(await el('result').isHidden());
  a.match(await el('receipts').textContent(),/参考呈现：两席参考/);
  await click('play-all');await p.waitForFunction(()=>!document.querySelector('#csr-check').disabled,null,{timeout:9000});
  await click('check');a.match(await el('result').textContent(),/2\/2/);
  a.deepEqual(await native(),[1,80,80,1]);
  const signed=await p.evaluate(()=>{
   const q=csrNative;
   return [20,50].map(i=>{
    const entries=q.starts.slice(i,i+30), stops=q.stops.slice(i,i+30), t=entries[0][0];
    return entries.map(([x,hz,wave],k)=>[Math.round((x-t)*48e3),Math.round((stops[k]-t)*48e3),hz,wave]);
   });
  });
  a.deepEqual(signed[0],signed[1],'choosing a different author reference must not silently edit sound');
  await p.locator('[data-csr-study="transfer"]').press('Enter');a.ok(await el('check').isDisabled());
  a.match(await el('receipts').textContent(),/参考呈现：尚无/);
  await click('back');a.ok(await el('bench').isHidden());a.ok(await el('open').evaluate(n=>n===document.activeElement));
  a.equal(new URL(p.url()).pathname,'/orchestral-part-prep.html');await p.close();
  for(const mode of ['forced','native']){
   const [f,r]=await open(mode);
   await r('quiet').check();await r('play-ref').press('Enter');
   await f.waitForFunction(()=>document.querySelector('#csr-status').textContent.includes('静默时间轴已结束'),null,{timeout:9000});
   a.deepEqual(await f.evaluate(()=>[csrNative.contexts,csrNative.starts.length]),[0,0]);a.ok(await r('check').isDisabled());
   a.match(await r('receipts').textContent(),/参考呈现：尚无/);
   results.push(mode);await f.close();
  }
  a.deepEqual(errors,[]);a.deepEqual(outbound,[]);
  console.log(JSON.stringify({engine,version:browser.version(),viewport:[320,568],projectedMonitorNoWritesOrPlayback:true,actualSignedSameAudioDifferentReference:true,returnToPartPreparation:true,results,physical:false}));
 }finally{await browser?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
