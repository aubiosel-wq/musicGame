// The source uses two fixed scores; only the learner's four chair roles travel.
// Playwright is an external test dependency; no audio or data goes off loopback.
'use strict';
const A=require('node:assert/strict'), P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6141),origin='http://127.0.0.1:'+port;
const tree=process.env.QA_TREE||resolve(__dirname,'..');
const source='/violin-divisi-studio.html',dest='/violin-unison-handoff.html',key='overtone-violin-chair-handoff-v1';
const chairs=['p1','p2','p3','p4'],layout=['high','high','low','low'];
const q=(p,prefix)=>id=>p.locator('#'+prefix+'-'+id);
async function writeSource(p,take,slot,method,assignments){
 const r=q(p,'vdi');
 await r('take').selectOption(take);await r('slot').selectOption(String(slot));
 await r('method').selectOption(method);await r('commit-method').press('Enter');
 for(const [i,value] of assignments.entries()){
  await r('player').selectOption(chairs[i]);await r('assignment').selectOption(value);
  await r('commit-player').press('Enter');
 }
}
async function readySource(p){
 const r=q(p,'vdi');
 for(const slot of [0,1]){
  await writeSource(p,'a',slot,'double',Array(4).fill('both'));
  await writeSource(p,'b',slot,'divisi',slot===0?layout:['low','high','high','low']);
 }
 await r('check').press('Enter');
 A.equal(await r('result').getAttribute('data-pass'),'true');
 A.equal(await r('passage').getAttribute('data-state'),'ready');
}
async function createPage(browser,{deny=false,canvas=true,touch=false}={}){
 const p=await browser.newPage({viewport:{width:touch?390:canvas?1440:320,height:canvas&&!touch?900:560},hasTouch:touch||!canvas,reducedMotion:'reduce',forcedColors:canvas?'none':'active'});
 p.setDefaultTimeout(10000);
 const errors=[],unwanted=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(unwanted.push(r.request().url()),r.abort()));
 await p.addInitScript(({deny,canvas,key})=>{
  if(!canvas)HTMLCanvasElement.prototype.getContext=()=>null;
  if(deny){
   const set=Storage.prototype.setItem,get=Storage.prototype.getItem;
   let pendingRead=false;
   Storage.prototype.setItem=function(k,v){
    if(k===key){
     if(deny===true)throw new DOMException('fixture denies persistence','SecurityError');
     if(deny==='after-write')pendingRead=true;
    }
    return set.call(this,k,v);
   };
   Storage.prototype.getItem=function(k){
    if(k===key&&pendingRead){pendingRead=false;throw new DOMException('fixture denies first readback','SecurityError');}
    return get.call(this,k);
   };
  }
  const tally=window.__violinRoute={contexts:0,osc:[]};
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)return;
  class Probe extends C {
   constructor(...a){super(...a);tally.contexts++;}
   createOscillator(){
    const n=super.createOscillator(),on=n.start.bind(n),off=n.stop.bind(n);
    let row;
    n.start=(t,...a)=>{row={t,cuts:0};tally.osc.push(row);return on(t,...a);};
    n.stop=(t,...a)=>{if(row)row.cuts++;return off(t,...a);};
    return n;
   }
  }
  if(window.AudioContext)window.AudioContext=Probe;
  if(window.webkitAudioContext)window.webkitAudioContext=Probe;
 },{deny,canvas,key});
 return {p,errors,unwanted};
}
async function sourcePanel(p,canvas){
 const r=q(p,'vdi');
 A.equal(await r('passage').getAttribute('data-state'),'ready');
 if(canvas){
  await r('canvas').press('Home');await r('canvas').press('Enter');
 }else await r('passage-preview').press('Enter');
 A.equal(await r('passage').getAttribute('data-state'),'staged');
 A.deepEqual(await r('passage-roles').locator('[data-player]').evaluateAll(items=>items.map(n=>[n.dataset.player,n.dataset.role])),chairs.map((id,i)=>[id,layout[i]]));
 A.equal(await p.evaluate(k=>sessionStorage.getItem(k),key),null,'inspection alone does not write a ticket');
}
async function destination(p){
 const r=q(p,'vuh');
 await r('handoff').waitFor({state:'visible'});
 A.equal(await r('handoff').getAttribute('data-state'),'ready');
 A.deepEqual(await r('handoff-roles').locator('li[data-player]').evaluateAll(items=>items.map(n=>[n.dataset.player,n.dataset.split])),chairs.map((id,i)=>[id,layout[i]]));
 A.equal(await r('handoff-conflict').isVisible(),true,'p2 high remains a meaningful conflict with the next score');
 A.equal(await p.evaluate(k=>sessionStorage.getItem(k),key),null,'valid ticket consumed before the optional import');
 const score=await r('score').innerHTML();
 const roles=t=>r('rows').locator('[data-take="'+t+'"][data-player]').evaluateAll(items=>items.map(n=>[n.dataset.player,n.dataset.split||null,n.dataset.mode||null,n.dataset.tick||null]));
 const blank=chairs.map(id=>[id,null,null,null]);
 A.deepEqual(await roles('a'),blank);A.deepEqual(await roles('b'),blank);
 A.equal(await p.evaluate(()=>window.__violinRoute.contexts),0,'arrival and preview are silent');
 await r('handoff-apply').press('Enter');
 A.equal(await r('handoff').getAttribute('data-state'),'applied');
 A.deepEqual(await roles('a'),chairs.map((id,i)=>[id,layout[i],null,null]));A.deepEqual(await roles('b'),blank);
 A.equal(await r('score').innerHTML(),score,'original written score unchanged');
 A.equal(await r('take').inputValue(),'b','no auto switch to imported draft');
 A.equal(await r('play-proof').getAttribute('data-b-complete'),'false');
 A.equal(await p.evaluate(()=>window.__violinRoute.contexts),0,'applying a seat card is silent');
 await r('check').press('Enter');A.equal(await r('result').getAttribute('data-reason'),'listen');
 await r('play-a').press('Enter');await p.waitForFunction(()=>window.__violinRoute.osc.length>0);
 const starts=await p.evaluate(()=>window.__violinRoute.osc.map(x=>x.t));
 const first=Math.min(...starts);
 A.ok(!starts.some(t=>Math.abs(t-first-8*.26)<.006),'no assignment or onset was invented at the seam');
 await r('stop').press('Enter');
 A.equal(await r('play-proof').getAttribute('data-b-complete'),'false');
 await p.reload();
 await r('guide').waitFor({state:'visible'});
 A.equal(await r('handoff').isVisible(),false,'one-time handoff does not revive on reload');
 A.deepEqual(await roles('a'),blank);A.deepEqual(await roles('b'),blank);
}
async function actualRoute(browser,canvas){
 const {p,errors,unwanted}=await createPage(browser,{canvas});
 const r=q(p,'vdi');
 try{
  await p.goto(origin+source);
  await r('guide').waitFor({state:'visible'});
  A.equal(await r('passage').getAttribute('data-state'),'locked');
  A.equal(await r('passage-send').isVisible(),false);
  await readySource(p);await sourcePanel(p,canvas);
  if(canvas){
   await r('take').selectOption('b');await r('slot').selectOption('0');await r('player').selectOption('p2');
   await r('assignment').selectOption('low');await r('commit-player').press('Enter');
   A.equal(await r('passage').getAttribute('data-state'),'locked','new written assignment invalidates prior Check and preview');
   A.equal(await r('passage-send').isVisible(),false);
   await r('assignment').selectOption('high');await r('commit-player').press('Enter');
   A.equal(await r('passage').getAttribute('data-state'),'locked','even a restored layout needs another explicit Check');
   await r('check').press('Enter');await sourcePanel(p,true);
  }
  await Promise.all([p.waitForURL(x=>x.pathname===dest),r('passage-send').press('Enter')]);
  await destination(p);
  A.deepEqual(errors,[]);A.deepEqual(unwanted,[]);
 }finally{await p.close();}
}
async function touchPortal(browser){
 const {p,errors,unwanted}=await createPage(browser,{touch:true});
 const r=q(p,'vdi'),cv=r('canvas');
 try{
  await p.goto(origin+source);await readySource(p);
  await cv.scrollIntoViewIfNeeded();
  const hit=await cv.evaluate(async c=>{
   const {projectViolinDivisi}=await import('/src/violin-divisi-studio-scene.js');
   const t=projectViolinDivisi(c.clientWidth,c.clientHeight).portal,b=c.getBoundingClientRect();
   return {w:t.w,h:t.h,x:b.left+c.clientLeft+t.x,y:b.top+c.clientTop+t.y,px:t.x};
  });
  A.ok(hit.w>=44&&hit.h>=44&&hit.px>0);
  await p.touchscreen.tap(hit.x,hit.y);
  await p.waitForFunction(()=>document.querySelector('#vdi-passage').dataset.state==='staged');
  A.equal(new URL(p.url()).pathname,source);
  A.equal(await p.evaluate(()=>document.activeElement.id),'vdi-passage-status','focus lands in the door preview, not a stale hit of another control');
  A.equal(await p.evaluate(()=>window.__violinRoute.contexts),0,'door tap cannot fall through to Play');
  A.deepEqual(errors,[]);A.deepEqual(unwanted,[]);
 }finally{await p.close();}
}
async function deniedRoute(browser,deny=true){
 const {p,errors,unwanted}=await createPage(browser,{deny,canvas:false});
 const r=q(p,'vdi'),u=q(p,'vuh');
 try{
  await p.goto(origin+source);await readySource(p);await sourcePanel(p,false);
  await r('passage-send').press('Enter');
  A.equal(new URL(p.url()).pathname,source,'denied storage never changes chapter or loses the plan');
  A.equal(await r('passage').getAttribute('data-state'),'unavailable');
  A.equal(await p.evaluate(k=>sessionStorage.getItem(k),key),null,'partial write reads back failed; do not leak an orphaned ticket');
  await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),'true');
  await Promise.all([p.waitForURL(x=>x.pathname===dest),r('passage-direct').press('Enter')]);
  await u('guide').waitFor({state:'visible'});
  A.equal(await u('handoff').isVisible(),false);
  A.deepEqual(errors,[]);A.deepEqual(unwanted,[]);
 }finally{await p.close();}
}
async function expiredRoute(browser){
 const {p,errors,unwanted}=await createPage(browser,{canvas:false});
 const token='a'.repeat(32),r=q(p,'vuh');
 try{
  await p.goto(origin+source);
  await p.evaluate(({token,key})=>sessionStorage.setItem(key,JSON.stringify({v:1,token,expiresAt:Date.now()-20_000,roles:['high','high','low','low']})),{token,key});
  await p.goto(origin+dest+'#chair-handoff='+token);
  await r('guide').waitFor({state:'visible'});
  A.notEqual(await r('handoff').getAttribute('data-state'),'ready');
  A.equal(await r('handoff-apply').isVisible(),false);
  A.equal(await p.evaluate(()=>window.__violinRoute.contexts),0);
  A.deepEqual(errors,[]);A.deepEqual(unwanted,[]);
 }finally{await p.close();}
}
async function protectAuthoredA(browser){
 const {p,errors,unwanted}=await createPage(browser,{canvas:false});
 const token='b'.repeat(32),r=q(p,'vuh');
 try{
  await p.goto(origin+source);
  await p.evaluate(({token,key})=>sessionStorage.setItem(key,JSON.stringify({v:1,token,expiresAt:Date.now()+60_000,roles:['high','high','low','low']})),{token,key});
  await p.goto(origin+dest+'#chair-handoff='+token);
  await r('handoff').waitFor({state:'visible'});
  A.equal(await r('handoff').getAttribute('data-state'),'ready');
  await r('take').selectOption('a');await r('cue').selectOption('6');await r('commit-cue').press('Enter');
  const apply=r('handoff-apply');
  if(await apply.isVisible()&&await apply.isEnabled())await apply.press('Enter');
  A.notEqual(await r('handoff').getAttribute('data-state'),'applied','A has written prep even though chair roles are empty');
  const active=await r('rows').locator('[data-take=a][data-player]').evaluateAll(items=>items.map(n=>n.dataset.split||null));
  A.deepEqual(active,[null,null,null,null]);
  A.equal(await r('cue').inputValue(),'6','authored cue not overwritten');
  A.equal(await p.evaluate(()=>window.__violinRoute.contexts),0);
  A.deepEqual(errors,[]);A.deepEqual(unwanted,[]);
 }finally{await p.close();}
}
async function preserveActiveB(browser){
 const {p,errors,unwanted}=await createPage(browser);
 const token='c'.repeat(32),r=q(p,'vuh');
 try{
  await p.goto(origin+source);
  await p.evaluate(({token,key})=>sessionStorage.setItem(key,JSON.stringify({v:1,token,expiresAt:Date.now()+60_000,roles:['high','high','low','low']})),{token,key});
  await p.goto(origin+dest+'#chair-handoff='+token);
  await r('handoff').waitFor({state:'visible'});
  for(const [i,id] of chairs.entries()){
   await r('player').selectOption(id);
   await r('split').selectOption(i<2?'low':'high');
   await r('action').selectOption(i===1?'carry':'fresh');
   if(i!==1)await r('tick').selectOption('8');
   await r('commit').press('Enter');
  }
  await r('cue').selectOption('7');await r('commit-cue').press('Enter');
  const b=()=>r('rows').locator('[data-take=b]').evaluateAll(items=>items.map(n=>n.outerHTML));
  const written=await b();
  await r('play-b').press('Enter');
  await p.waitForFunction(()=>window.__violinRoute.osc.length>0);
  const nativeBefore=await p.evaluate(()=>structuredClone(window.__violinRoute.osc));
  await r('handoff-apply').press('Enter');
  A.equal(await r('handoff').getAttribute('data-state'),'applied');
  A.equal(await r('audio').getAttribute('data-active'),'true');
  A.deepEqual(await b(),written,'B rows unchanged in the middle of B playback');
  A.deepEqual(await p.evaluate(()=>window.__violinRoute.osc),nativeBefore,'A import does not cut or start B nodes');
  await p.waitForFunction(()=>document.querySelector('#vuh-play-proof').dataset.bComplete==='true',null,{timeout:10000});
  await r('check').press('Enter');
  A.equal(await r('result').getAttribute('data-pass'),'true','current authored B still earns genuine independent receipt');
  await r('reset').press('Enter');
  A.equal(await r('handoff').isVisible(),false,'Reset removes the completed handoff notice as well as the draft');
  A.deepEqual(errors,[]);A.deepEqual(unwanted,[]);
 }finally{await p.close();}
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:tree,stdio:'ignore',env:{...process.env,PORT:String(port)}});
 let b;
 try{
  for(let i=0;i<130;i++){
   if(await fetch(origin+source).then(r=>r.ok).catch(()=>false))break;
   if(i===129)throw Error('local server failed');
   await new Promise(r=>setTimeout(r,65));
  }
  const opts=engine==='chromium'&&process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined;
  b=await P[engine].launch(opts);
  await actualRoute(b,true);
  await actualRoute(b,false);
  await touchPortal(b);
  await deniedRoute(b);
  await deniedRoute(b,'after-write');
  await expiredRoute(b);
  await protectAuthoredA(b);
  await preserveActiveB(b);
  console.log(JSON.stringify({engine,browser:b.version(),desktopStageKeyboard:true,compactNoCanvas:true,trustedTouchDoorRemainsSilent:true,sourceEditStale:true,cleanDirectPath:true,realAOnlySound:true,noSeamOnsetImported:true,expiredAndDeniedFailClosed:true,transientReadbackReclaimed:true,authoredAProtected:true,keepsActiveBAndReceipt:true,previewAndApplySilent:true,oneTimeReload:true}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
