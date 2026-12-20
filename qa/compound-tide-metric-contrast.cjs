'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44989),origin='http://127.0.0.1:'+port;
const two=[0,3,6,9],three=[0,2,4,6,8,10],shiftTwo=[1,4,7,10],shiftThree=[1,3,5,7,9,11];
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});const results=[];
  for(const [mode,sequence] of [['draw',0],['forced',1],['native',1]]){
   const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
   const errors=[],off=[];p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{const req=r.request();if(new URL(req.url()).origin===origin&&req.method()==='GET')return r.continue();off.push(req.url());return r.abort();});
   await p.addInitScript(({mode,sequence})=>{
    Math.random=()=>sequence?.9:.1;
    if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
    const q=window.ctbNative={contexts:0,events:[],stops:[],owners:new Set()};
    const Base=window.AudioContext??window.webkitAudioContext;
    if(Base)window.AudioContext=class extends Base{constructor(...args){super(...args);q.contexts++;}};
    const launch=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
    OscillatorNode.prototype.start=function(t,...args){q.owners.add(this.context);q.events.push([t,this.frequency.value,this.type]);return launch.call(this,t,...args);};
    OscillatorNode.prototype.stop=function(t,...args){if(Number.isFinite(t))q.stops.push(t);return Number.isFinite(t)?stop.call(this,t,...args):stop.call(this,...args);};
   },{mode,sequence});
   await p.goto(origin+'/compound-tide.html');
   const x=id=>p.locator('#ctb-'+id), original=p.locator('#ct-blind-open'),click=id=>x(id).press('Enter');
   const take=id=>p.locator(`[data-ctb-take="${id}"]`).press('Enter');
   const get=()=>p.evaluate(()=>[ctbNative.contexts,ctbNative.events.length,ctbNative.stops.length,ctbNative.owners.size]);
   const cells=p.locator('[data-ctb-cell]');
   const mark=async indices=>{for(const i of indices)await cells.nth(i).press('Enter');};
   const blind=async flush=>{
    a.ok(await x('feedback').isHidden());a.equal(await x('feedback').textContent(),'');
    a.doesNotMatch(await x('root').innerText(),/(?:[236]\/8|3\/4|2\s*\+\s*2|3\s*\+\s*3|BPM)/);
    if(flush)a.ok(await x('compare').isDisabled());
   };
   a.equal(await x('root').isHidden(),true);a.equal(await p.locator('#ct-transfer').isDisabled(),true);
   await original.press('Enter');await x('controls').waitFor();a.ok(await x('controls').evaluate(n=>n===document.activeElement));
   a.equal(await p.locator('.ct-skip').getAttribute('href'),'#ctb-controls');a.ok(await p.locator('#ct-base').isHidden());
   a.ok(await p.locator('#ct-original-tag').isHidden());a.equal(await x('canvas').isVisible(),mode==='draw');
   a.equal(await x('fallback').isVisible(),mode!=='draw');a.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),mode==='forced');
   a.equal(await cells.count(),12);
   const bounds=await cells.evaluateAll(ns=>ns.map(n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height];}));
   a.ok(bounds.every(b=>b[2]>=44&&b[3]>=44));for(let i=0;i<6;i++)a.equal(bounds[i][1],bounds[0][1]);
   for(let i=6;i<12;i++)a.equal(bounds[i][1],bounds[6][1]);
   a.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   if(mode==='native')await click('new');
   if(mode==='draw'){
    const canvas=x('canvas');await canvas.scrollIntoViewIfNeeded();const r=await canvas.boundingBox();
    const target=await p.evaluate(async({width,height})=>{
     const m=await import('/src/compound-tide-metric-contrast-scene.js');
     return m.projectTideMetricContrast(width,height).targets.find(t=>t.value===6);
    },r);
    a.ok(target.w>=44&&target.h>=44);await p.touchscreen.tap(r.x+target.x,r.y+target.y);
    a.equal(await cells.nth(6).getAttribute('aria-pressed'),'true');await click('clear');
    a.deepEqual(await get(),[0,0,0,0]);
    await click('play');await p.waitForFunction(()=>!document.querySelector('#ctb-stop').disabled&&ctbNative.events.length===20);
    await click('stop');a.ok(await x('commit').isDisabled());
    await x('quiet').check();await click('play');a.ok(await x('commit').isDisabled());a.deepEqual(await get(),[1,20,20,1]);await x('quiet').uncheck();
   }
   const prepare=await get();
   const heard=()=>p.waitForFunction(()=>document.querySelector('#ctb-status').textContent.includes('已完整播放'),null,{timeout:8500});
   const visualSignature=mode==='draw'?async()=>x('canvas').evaluate(n=>n.toDataURL()):async()=>null;
   await x('play').focus();const before=await visualSignature();
   await click('play');await heard();
   a.equal(await visualSignature(),before,'heard grouping must not change unrevealed scene pixels');
   await blind(true);a.ok(await x('commit').isEnabled());
   await mark(mode==='draw'?shiftTwo:three);await click('commit');
   await blind(true);
   await take('b');
   await x('play').focus();const beforeB=await visualSignature();
   await click('play');await heard();
   a.equal(await visualSignature(),beforeB);
   await mark(mode==='draw'?shiftThree:two);await click('commit');
   await blind(false);a.ok(await x('compare').isEnabled());await click('compare');
   const tail=await get();a.equal(tail[1]-prepare[1],40);a.equal(tail[2]-prepare[2],40);a.equal(tail[3],1);
   const mix=await p.evaluate(first=>{
    const q=ctbNative;
    return [first,first+20].map(k=>{
     const es=q.events.slice(k,k+20),t=es[0][0];
     return es.filter(n=>n[1]!==180).map(n=>[Math.round((n[0]-t)*48000),n[1],n[2]]);
    });
   },prepare[1]);
   a.deepEqual(mix[0],mix[1]);a.equal(mix[0].length,8);
   a.match(await x('feedback').textContent(),new RegExp(sequence?'片段 A：3/4':'片段 A：6/8'));
   if(mode==='draw'){
    a.match(await x('feedback').textContent(),/数量吻合，位置不同/);
    await click('clear');await mark(three);await click('commit');a.ok(await x('feedback').isHidden());
    await take('a');await click('clear');await mark(two);await click('commit');await click('compare');
   }
   a.match(await x('feedback').textContent(),/两种听法都标对了/);
   await click('back');
   a.ok(await original.evaluate(n=>n===document.activeElement));
   a.equal(await p.locator('.ct-skip').getAttribute('href'),'#ct-transport');
   a.equal(await p.locator('#ct-transfer').isDisabled(),true);
   a.deepEqual(errors,[]);a.deepEqual(off,[]);results.push({mode,sequence,held:mode==='native',sameUpper:true});await p.close();
  }
  console.log(JSON.stringify({engine,version:browser.version(),results,staticBlindBeforeCompare:true,wrongPositionsWithRightCountRejected:true,oldRouteIntact:true,physical:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
