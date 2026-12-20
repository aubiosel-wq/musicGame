// Native M330 cold-start focus proof: hold the real page module, never use a screenshot or sleep.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),path=require('node:path');
const {spawn}=require('node:child_process'),{once,EventEmitter}=require('node:events');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5755),origin='http://127.0.0.1:'+port;
const tree=process.env.QA_TREE||path.resolve(__dirname,'..');
const mode=process.env.QA_PIA_STARTUP||'candidate',prior=mode==='historical';
A.ok(['candidate','historical'].includes(mode));
const q=p=>k=>p.locator('#pia-'+k);
const canvasKey='pia-canvas',active=p=>p.evaluate(()=>{
 const n=document.activeElement;return n?.id||(n?.dataset.piaView?'view:'+n.dataset.piaView:(n?.classList.contains('pia-skip')?'skip':n?.tagName));
});
async function draft(p){
 return p.evaluate(()=>{
  const q=k=>document.getElementById('pia-'+k);
  return {read:q('draft').getAttribute('data-read-count'),links:q('draft').getAttribute('data-link-count'),
   result:q('result').getAttribute('data-pass'),arrive:q('arrival').textContent,evidence:q('evidence').textContent,
   record:q('record').value,station:q('station').value,inks:q('draft').textContent,hidden:q('result').hidden};
 });
}
async function scene(p){
 return p.evaluate(()=>{
  const q=k=>document.getElementById('pia-'+k),s=q('stage-title').closest('figure');
  const cameras=[...document.querySelectorAll('button[data-pia-view]')].map(b=>b.disabled);
  const vis=k=>{const n=q(k);return n?getComputedStyle(n).display!=='none'&&n.getClientRects().length>0:null;};
  return {ready:s.getAttribute('data-ready'),renderer:s.getAttribute('data-renderer'),busy:q('visual-status')?.getAttribute('aria-busy')??null,
   canvas:vis('canvas'),canvasHidden:q('canvas').hidden,keys:vis('stage-keys'),fallback:vis('fallback'),loading:vis('loading'),
   width:document.documentElement.scrollWidth,cameras,excludesWayfinding:!q('stage-title').closest('[aria-busy="true"]')&&!q('stage-return').closest('[aria-busy="true"]'),
   reserved:(q('visual-status')?.getBoundingClientRect().height??0)>=340,attempts:window.__piaStartup.twoD};
 });
}
async function fragment(p,id,target){
 await q(p)(id).focus();await p.keyboard.press('Enter');
 await p.waitForFunction(target=>location.hash==='#pia-'+target&&document.activeElement.id==='pia-'+target,target);
}
async function tabsAfterStage(p){
 const found=[];
 for(let n=0;n<6;n++){await p.keyboard.press('Tab');found.push(await active(p));}
 return found;
}
async function proof(p){
 const r=q(p),before=await draft(p);
 A.deepEqual([before.read,before.links,before.result,before.record,before.station,before.hidden],['0','0',null,'','',true]);
 A.ok(await r('sources-panel').isVisible());A.ok(await r('trace-panel').isHidden());A.ok(await r('judgment-panel').isHidden());
 await r('record').selectOption('a');
 A.equal((await draft(p)).read,'0');A.equal(await r('evidence').locator('strong').count(),0);
 await r('read').press('Enter');
 A.equal((await draft(p)).read,'1');A.equal((await draft(p)).links,'0');A.equal(await r('evidence').locator('strong').count(),1);
 for(const id of ['b','edition','digest','opposed','gap']){await r('record').selectOption(id);await r('read').press('Enter');}
 const go=async to=>{
  await r('station').selectOption(to);await r('go').press('Enter');
  A.ok(await r(to+'-panel').isVisible());A.equal(await active(p),'pia-arrival');
 };
 await go('trace');
 for(const [record,source] of [['a','firsthand'],['b','firsthand'],['opposed','firsthand'],['edition','a'],['digest','edition'],['gap','unresolved']]){
  await r('record').selectOption(record);await r('link').selectOption(source);await r('write-link').press('Enter');
 }
 A.deepEqual([(await draft(p)).read,(await draft(p)).links],['6','6']);
 await go('sources');await go('judgment');
 const post=async (role,record)=>{await r('record').selectOption(record);await r('cluster').selectOption(role);await r('post').press('Enter');};
 for(const [role,record] of [['supportA','a'],['supportB','digest'],['objection','opposed'],['gap','gap']])await post(role,record);
 await r('ruling').selectOption('supported-but-disputed');await r('write-ruling').press('Enter');
 await r('check').press('Enter');A.equal((await draft(p)).result,'false');
 A.equal(await r('result').locator('[data-criterion=supports]').getAttribute('data-ok'),'false');
 await post('supportA','b');await r('check').press('Enter');A.equal((await draft(p)).result,'true');
 A.equal(await r('result').locator('[data-ok=true]').count(),5);
 const authored=await draft(p);
 await fragment(p,'stage-entry','stage-title');await fragment(p,'stage-return','stage-entry');
 A.deepEqual(await draft(p),authored,'same-document wayfinding leaves actual written and graded state');
}
async function exercise(browser,deny){
 const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce'});
 const errors=[],outside=[],ev=new EventEmitter(),url=origin+'/provenance-independence-archive.html';
 let release,closing=false,gateCount=0;
 const hold=new Promise(r=>{release=r;});
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?
  r.continue():(outside.push(r.request().url()),r.abort()));
 await p.route(u=>u.href===origin+'/src/provenance-independence-archive-game.js',async r=>{
  gateCount++;ev.emit('module-request',r.request().method());await hold;
  try{await r.continue();}catch(e){if(!closing)errors.push(String(e));}
 });
 await p.addInitScript(deny=>{
  const out=window.__piaStartup={twoD:0,counters:[0,0,0],keys:[]};
  const getContext=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(k,...args){
   if(this.id==='pia-canvas'&&k==='2d'){out.twoD++;if(deny)return null;}
   return getContext.call(this,k,...args);
  };
  for(const k of ['AudioContext','webkitAudioContext'])if(window[k])window[k]=class extends window[k]{constructor(...a){super(...a);out.counters[0]++;}};
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...a){out.counters[1]++;return play.apply(this,a);};
  for(const k of ['setItem','removeItem','clear']){
   const f=Storage.prototype[k];Storage.prototype[k]=function(...a){out.counters[2]++;return f.apply(this,a);};
  }
  addEventListener('keydown',e=>{if(e.isTrusted&&['Tab','Enter'].includes(e.key))out.keys.push([e.key,e.target.id]);},true);
 },deny);
 try{
  const r=q(p),hit=once(ev,'module-request',{signal:AbortSignal.timeout(12000)});
  const [response,[method]]=await Promise.all([p.goto(url,{waitUntil:'commit'}),hit]);
  A.equal(response.status(),200);A.equal(method,'GET');A.equal(gateCount,1);
  await p.waitForFunction(()=>document.querySelector('.pia-foot')&&
   getComputedStyle(document.body).getPropertyValue('--pia-ink').trim()==='#f3eee4');
  const initial=await r('stage-entry').boundingBox();
  A.ok(initial&&initial.y>=0&&initial.y+initial.height<=568,'stage link in original 320×568 viewport: '+JSON.stringify(initial));
  const pending=await scene(p),clean=await draft(p);
  A.deepEqual([pending.width,pending.attempts,pending.fallback,clean.read,clean.links,clean.result,clean.evidence],[320,0,false,null,null,null,'']);
  A.equal(pending.canvas,prior,JSON.stringify(pending));
  A.equal(pending.canvasHidden,!prior);A.deepEqual(pending.cameras,[!prior,!prior]);
  A.equal(pending.excludesWayfinding,true);
  A.deepEqual([pending.ready,pending.renderer,pending.busy,pending.keys,pending.loading],prior?[null,null,null,true,null]:[null,'pending','true',false,true]);
  await fragment(p,'stage-entry','stage-title');
  const heldTabs=await tabsAfterStage(p);
  A.equal(heldTabs.includes(canvasKey),prior,JSON.stringify(heldTabs));
  A.deepEqual(await draft(p),clean);
  A.deepEqual(await scene(p),pending);
  const keys=await p.evaluate(()=>window.__piaStartup.keys);
  A.ok(keys.some(([key,id])=>key==='Enter'&&id==='pia-stage-entry'));
  A.ok(keys.some(([key,id])=>key==='Tab'&&id==='pia-stage-title'));
  release();
  await r('draft').locator('li').first().waitFor({state:'attached'});
  if(!prior){await p.locator('#pia-stage-shell[data-ready="true"]').waitFor({state:'attached'});await p.locator('#pia-visual-status[aria-busy="false"]').waitFor({state:'attached'});}
  const settled=await scene(p);
  A.equal(settled.attempts>0,true);A.deepEqual(settled.cameras,[false,false]);A.equal(settled.canvas,!deny);A.equal(settled.fallback,deny);A.equal(settled.keys,!deny);
  A.equal(settled.renderer,prior?null:deny?'native':'canvas');A.equal(settled.loading,prior?null:false);
  await fragment(p,'stage-entry','stage-title');
  const readyTabs=await tabsAfterStage(p);
  A.equal(readyTabs.includes(canvasKey),!deny,JSON.stringify(readyTabs));
  A.equal(await r('record').locator('option').count(),7);
  await proof(p);
  A.deepEqual(await p.evaluate(()=>window.__piaStartup.counters),[0,0,0]);
  A.deepEqual(outside,[]);A.deepEqual(errors,[]);
  return {deny,pending,heldTabs,settled,readyTabs,readWriteAndGrade:true,muted:true};
 }finally{closing=true;release();await p.unrouteAll({behavior:'wait'});await p.close();}
}
(async()=>{
 const child=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(([code])=>{throw Error('Server stopped '+code);})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const results=[await exercise(b,false),await exercise(b,true)];
  console.log(JSON.stringify({engine,version:b.version(),mode,results}));
 }finally{await b?.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
