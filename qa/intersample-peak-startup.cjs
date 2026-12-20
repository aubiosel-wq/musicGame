// Native startup triage for the silent intersample peak lab, with a deterministic module gate.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),path=require('node:path');
const {spawn}=require('node:child_process'),{once,EventEmitter}=require('node:events');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5687);
const origin='http://127.0.0.1:'+port,tree=process.env.QA_TREE||path.resolve(__dirname,'..');
const mode=process.env.QA_IPL_STARTUP||'candidate';
A.ok(['candidate','historical'].includes(mode),'QA_IPL_STARTUP must be candidate or historical');
const prior=mode==='historical';
const q=p=>name=>p.locator('#ipl-'+name);
async function shape(p){
 return p.evaluate(()=>{
  const q=k=>document.getElementById('ipl-'+k), stage=q('stage');
  const visible=k=>{const n=q(k);return n?getComputedStyle(n).display!=='none'&&n.getClientRects().length>0:null;};
  return {ready:stage.getAttribute('data-ready'),renderer:stage.getAttribute('data-renderer'),busy:stage.getAttribute('aria-busy'),
   js2d:window.__iplStartup,canvasHidden:q('canvas').hidden,canvasVisible:visible('canvas'),
   fallbackVisible:visible('fallback'),loadingVisible:visible('loading'),keysVisible:visible('stage-keys'),
   forced:matchMedia('(forced-colors: active)').matches,width:document.documentElement.scrollWidth,
   optionB:!!document.querySelector('#ipl-take option[value="b"]'),
   raw:q('source-meter').getAttribute('data-sample-peak'),estimate:q('source-meter').getAttribute('data-true-peak'),
   draftEstimate:q('draft-meter').getAttribute('data-true-peak'),quarters:q('reconstruction').children.length,
   drafted:q('rows').querySelectorAll('[data-witness],[data-gain],[data-verdict]').length,
   graded:q('result').getAttribute('data-pass'),pressed:q('overlay').getAttribute('aria-pressed')};
 });
}
async function exercise(browser,{deny=false,forced=false}={}){
 const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
 const url=origin+'/intersample-peak-lab.html',moduleUrl=origin+'/src/intersample-peak-lab-game.js';
 const errors=[],outside=[],gate=new EventEmitter();
 let release,seen=0,closing=false;
 const hold=new Promise(r=>{release=r;});
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'
  ?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.route(u=>u.href===moduleUrl,async r=>{
  seen++;gate.emit('seen',r.request().method());await hold;
  try{await r.continue();}catch(e){if(!closing)errors.push(String(e));}
 });
 await p.addInitScript(deny=>{
  window.__iplStartup=0;
  const getContext=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...rest){
   if(this.id==='ipl-canvas'&&kind==='2d'){window.__iplStartup++;if(deny)return null;}
   return getContext.call(this,kind,...rest);
  };
 },deny);
 try{
  const r=q(p), started=once(gate,'seen',{signal:AbortSignal.timeout(12000)});
  const [response,[method]]=await Promise.all([p.goto(url,{waitUntil:'commit'}),started]);
  A.equal(response.status(),200);A.equal(method,'GET');
  // Module request is still withheld; CSS and parser, not DOMContentLoaded, establish the styled pending view.
  await p.waitForFunction(()=>document.querySelector('#ipl-take option[value="b"]')&&
   document.getElementById('ipl-result')&&
   getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()==='#122033');
  const pending=await shape(p);
  A.equal(seen,1);A.equal(pending.js2d,0);A.equal(pending.optionB,true);A.equal(pending.forced,forced);
  A.equal(pending.width,320);A.equal(pending.raw,null);A.equal(pending.estimate,null);A.equal(pending.draftEstimate,null);
  A.deepEqual([pending.quarters,pending.drafted,pending.graded,pending.pressed],[0,0,null,'false']);
  A.deepEqual([pending.renderer,pending.busy,pending.ready],[prior?null:'pending',prior?null:'true',null]);
  A.equal(pending.canvasVisible,prior&&!forced,JSON.stringify(pending));
  A.equal(pending.canvasHidden,!prior,JSON.stringify(pending));
  A.equal(pending.loadingVisible,prior?null:true);
  A.equal(pending.fallbackVisible,false);
  A.equal(pending.keysVisible,prior);
  await r('canvas').evaluate(n=>n.focus({preventScroll:true}));
  A.equal(await p.evaluate(()=>document.activeElement.id==='ipl-canvas'),prior&&!forced);
  release();
  const selector=prior?'#ipl-source-meter[data-sample-peak]':'#ipl-stage[data-ready="true"][aria-busy="false"]';
  await p.locator(selector).waitFor({state:'attached'});
  const ready=await shape(p), fallback=deny||forced;
  A.equal(ready.forced,forced);
  if(!forced)A.equal(ready.js2d>0,true);
  A.equal(ready.canvasHidden,fallback);A.equal(ready.canvasVisible,!fallback);A.equal(ready.fallbackVisible,fallback);
  A.equal(ready.loadingVisible,prior?null:false);A.equal(ready.keysVisible,prior||!fallback);
  A.equal(ready.renderer,prior?null:fallback?'native':'canvas');
  A.equal(ready.width,320);A.ok(ready.raw!==null&&Number.isFinite(+ready.raw));
  A.deepEqual([ready.estimate,ready.draftEstimate,ready.quarters,ready.drafted,ready.graded,ready.pressed],[null,null,0,0,null,'false']);
  A.ok(await r('samples').locator('[data-frame]').count()>0);
  await r('overlay').press('Enter');
  A.equal(await r('reconstruction').locator('[data-quarter]').count(),49);
  A.ok(await r('source-meter').getAttribute('data-true-peak')!==null);
  A.equal(await r('rows').locator('[data-witness],[data-gain],[data-verdict]').count(),0);
  A.equal(await r('result').getAttribute('data-pass'),null);
  if(!prior&&engine==='chromium'&&!deny&&!forced){
   await r('value').selectOption('none');
   await r('commit').press('Enter');
   const written=r('rows').locator('[data-take=a]');
   A.equal(await written.getAttribute('data-witness'),'none');
   await r('canvas').evaluate(n=>n.focus({preventScroll:true}));
   A.equal(await p.evaluate(()=>document.activeElement.id),'ipl-canvas');
   const transition=async(forcedColors,renderer)=>{
    await p.emulateMedia({forcedColors});
    await p.locator('#ipl-stage[data-ready="true"][data-renderer='+renderer+']').waitFor({state:'attached'});
   };
   await transition('active','native');A.equal(await p.evaluate(()=>document.activeElement.id),'ipl-controls');
   A.equal(await r('fallback').isVisible(),true);A.equal(await r('canvas').isHidden(),true);
   await transition('none','canvas');await r('overlay').focus();
   await transition('active','native');A.equal(await p.evaluate(()=>document.activeElement.id),'ipl-overlay');
   await transition('none','canvas');
   A.equal(await written.getAttribute('data-witness'),'none');
   A.equal(await r('overlay').getAttribute('aria-pressed'),'true');
   A.equal(await r('reconstruction').locator('[data-quarter]').count(),49);
  }
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  return {deny,forced,pending,ready,explicitOverlay:true};
 }finally{
  closing=true;release();await p.unrouteAll({behavior:'wait'});await p.close();
 }
}
(async()=>{
 const child=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});
 let browser;
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(([code])=>{throw Error('Server stopped '+code);})]);
  browser=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const results=[await exercise(browser),await exercise(browser,{deny:true})];
  if(engine==='chromium')results.push(await exercise(browser,{forced:true}));
  console.log(JSON.stringify({engine,version:browser.version(),mode,heldExactModule:true,results}));
 }finally{await browser?.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
