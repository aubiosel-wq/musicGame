'use strict';

// Real Academy UI navigation on isolated Linux browser contexts. No timing,
// screen-reader, physical touch device, platform IME or learner claim.
const A = require('node:assert/strict');
const { createServer } = require('node:http');
const { createReadStream } = require('node:fs');
const { realpath, stat } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const Type = { chromium, webkit }[engine];
const port = Number(process.env.QA_PORT || 0);
const repo = resolve(__dirname, '..');
A.ok(Type && Number.isInteger(port) && port >= 0 && port <= 65535);
const opener = 'button[data-action="nav-toggle"]';
const close = '#sidebar .drawer-close';
const find = '#sidebar button[data-action="nav-find-studies"]';
const jump = '#sidebar button[data-action="nav-jump-studies"]';
const query = '#academy-study-filter-query';
const district = '#academy-study-filter-district';
const target = '#field-study-nav a[data-study-id="masking-control"]';
const scope = '#sidebar .navigation';
const mime = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg',
};
const BASE = {
  revision:'0708402d8c5d9174adc637feed2311ec25060840',
  tree:'e5980a7bd7e05ab09eb85e8b0f5e8e44f7d7e14d',
  fromCloseToQueryTabs:14, viewport:[320,720],
  scope:'recorded M408 built browser evidence, not inferred elapsed time',
};
async function host(dir, port = 0) {
  const root = await realpath(dir);
  const server = createServer(async (req,res) => {
    try {
      if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
      const url = decodeURIComponent(new URL(req.url,'http://loopback').pathname);
      if (url === '/favicon.ico') return res.writeHead(204).end();
      const file = await realpath(resolve(root,url==='/'?'index.html':'.'+url));
      if (!file.startsWith(root+sep)) return res.writeHead(404).end();
      const data = await stat(file);
      if (!data.isFile()) return res.writeHead(404).end();
      res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream',
        'Content-Length':data.size,'Cache-Control':'no-store'});
      if (req.method==='HEAD') return res.end();
      createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
  return {root, origin:'http://127.0.0.1:'+server.address().port,
    stop:()=>new Promise((ok,no)=>server.close(err=>err?no(err):ok()))};
}
function installProbe() {
  const evidence = window.__m409QA = {keys:[],clicks:[],touches:[],input:[],storage:[],audio:[],history:[]};
  const label = e => {
    const n=e.target?.closest?.('button, input, select, a');
    return n?.dataset?.action || n?.dataset?.studyId || n?.id || n?.getAttribute('href') || null;
  };
  addEventListener('keydown',e=>{ if(e.isTrusted) evidence.keys.push({key:e.key,target:label(e),shift:e.shiftKey}); },true);
  addEventListener('click',e=>{ if(e.isTrusted) evidence.clicks.push({target:label(e),detail:e.detail}); },true);
  addEventListener('pointerdown',e=>{ if(e.isTrusted) evidence.touches.push({target:label(e),kind:e.pointerType}); },true);
  for(const type of ['input','change']) addEventListener(type,e=>{
    if(e.isTrusted&&e.target?.matches?.('#academy-study-filter-query,#academy-study-filter-district'))
      evidence.input.push({type,target:e.target.id,value:e.target.value});
  },true);
  HTMLCanvasElement.prototype.getContext=()=>null;
  for(const name of ['setItem','removeItem','clear']){
    const real=Storage.prototype[name];
    Storage.prototype[name]=function(...args){evidence.storage.push([name,args[0]??null]);return real.apply(this,args);};
  }
  for(const name of ['pushState','replaceState']){
    const real=History.prototype[name];
    History.prototype[name]=function(...args){evidence.history.push(name);return real.apply(this,args);};
  }
  addEventListener('hashchange',()=>evidence.history.push('hashchange'));
  for(const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
    const Base=globalThis[name];
    if(typeof Base==='function')globalThis[name]=new Proxy(Base,{construct(C,args){evidence.audio.push(name);return Reflect.construct(C,args);}});
  }
  const realPlay=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){evidence.audio.push('media.play');return realPlay.apply(this,args);};
}
async function setup(browser,url,width,height,forcedColors,hasTouch=false) {
  const context=await browser.newContext({viewport:{width,height},forcedColors,reducedMotion:'reduce',hasTouch,serviceWorkers:'block'});
  try {
    const p=await context.newPage(), problems=[],documents=[];
    p.setDefaultTimeout(6000);
    p.on('pageerror',e=>problems.push(e.message));
    p.on('console',e=>{if(e.type()==='error')problems.push(e.text());});
    p.on('response',r=>{if(r.status()>=400)problems.push([r.status(),r.url()]);});
    p.on('request',r=>{
      if(r.isNavigationRequest())documents.push(r.url());
      if(new URL(r.url()).origin!==url||!['GET','HEAD'].includes(r.method())||r.resourceType()==='media')
        problems.push([r.method(),r.resourceType(),r.url()]);
    });
    await p.addInitScript(installProbe);
    A.equal((await p.goto(url+'/')).status(),200);
    await p.locator(query).waitFor({state:'attached'});
    A.deepEqual(await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[width,width]);
    A.equal(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
    return {context,p,problems,documents};
  } catch(e){await context.close();throw e;}
}
const active=(p,selector)=>p.evaluate(s=>document.activeElement?.matches(s),selector);
async function tabsTo(p,selector,max) {
  A.ok(await p.locator(selector).isVisible(),selector+' not visible');
  for(let i=0;i<=max;i++){
    if(await active(p,selector))return i;
    if(i<max)await p.keyboard.press('Tab');
  }
  throw Error('No native path to '+selector+' in '+max+' Tabs. Current: '+await p.evaluate(()=>document.activeElement?.outerHTML.slice(0,200)));
}
async function focus(p,selector,{outline=true}={}) {
  const row=await p.waitForFunction(({selector,outline})=>{
    const n=document.activeElement;if(!n?.matches(selector))return false;
    const r=n.getBoundingClientRect(),mid=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    const c=n.closest('.navigation')?.getBoundingClientRect(),s=getComputedStyle(n);
    const onScreen=r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1;
    const inNav=!c||(r.top>=c.top-1&&r.bottom<=c.bottom+1);
    if(!mid||!n.contains(mid)||!onScreen||!inNav)return false;
    if(outline&&!(n.matches(':focus-visible')&&parseFloat(s.outlineWidth)>=2&&s.outlineStyle==='solid'&&
      !['transparent','rgba(0, 0, 0, 0)'].includes(s.outlineColor)))return false;
    return {width:r.width,height:r.height,visible:true,outline:parseFloat(s.outlineWidth)||0};
  },{selector,outline},{timeout:2500}).then(x=>x.jsonValue());
  return row;
}
const drawer=(p,open)=>p.evaluate(()=>{
 const sidebar=document.querySelector('#sidebar'),opener=document.querySelector('[data-action="nav-toggle"]');
 return {expanded:opener?.getAttribute('aria-expanded'),inert:sidebar.inert,modal:sidebar.getAttribute('aria-modal'),
   behind:['.skip-link','#topbar','#academy-save-status','#main-view'].map(s=>document.querySelector(s)?.inert)};
}).then(row=>A.deepEqual(row,{expanded:String(open),inert:!open,modal:open?'true':null,behind:[open,open,open,open]}));
async function openDrawer(p) {
  if(!await active(p,opener)) {
    await p.keyboard.press('Tab'); await focus(p,'.skip-link');
    await p.keyboard.press('Tab'); await focus(p,opener);
  }
  await p.keyboard.press('Enter');
  await drawer(p,true); await focus(p,close);
  A.equal(await p.locator(scope).evaluate(n=>n.scrollTop),0,'Drawer reopen failed to expose the top controls');
}
const snapshot=(p)=>p.evaluate(()=>{
 const select=document.querySelector('#academy-study-filter-district'),input=document.querySelector('#academy-study-filter-query');
 return {url:location.href,historyLength:history.length,historyState:history.state,mainLab:document.querySelector('#main-view').dataset.lab,
   window:[scrollX,scrollY],query:input.value,district:select.value,
   matches:[...document.querySelectorAll('#field-study-nav a[data-study-id]:not([hidden])')].map(n=>n.dataset.studyId),
   twoStores:[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])),
   effectCounters:[__m409QA.storage.length,__m409QA.history.length,__m409QA.audio.length]};
});
const probe=p=>p.evaluate(()=>__m409QA);
async function activate(p,action,expect,keyboard='Enter') {
  A.ok(await active(p,action),'Action control is not focused: '+action);
  const before=await snapshot(p), old=await probe(p);
  await p.keyboard.press(keyboard);
  const geometry=await focus(p,expect);
  A.deepEqual(await snapshot(p),before,'Focus-only activation changed route, filter, storage, sound, or document scroll');
  const actionId=await p.locator(action).getAttribute('data-action');
  const after=await probe(p);
  A.deepEqual(after.keys.slice(old.keys.length),[{key:keyboard==='Space'?' ':keyboard,target:actionId,shift:false}]);
  A.deepEqual(after.clicks.slice(old.clicks.length),[{target:actionId,detail:0}]);
  return geometry;
}
async function switchDistrictToSound(p) {
  A.ok(await active(p,query));
  await p.keyboard.insertText('信号检测论');
  A.equal(await p.locator(query).inputValue(),'信号检测论');
  await p.keyboard.press('Tab'); await focus(p,'#academy-study-filter-clear');
  await p.keyboard.press('Tab'); await focus(p,district);
  const n=await p.locator(district+' option').evaluateAll(nodes=>nodes.map(x=>x.value).indexOf('sound'));
  A.ok(n>0);
  for(let i=0;i<n;i++)await p.keyboard.press('ArrowDown');
  if(await p.locator(district).inputValue()!=='sound')await p.keyboard.press('Enter');
  A.equal(await p.locator(district).inputValue(),'sound');
  A.deepEqual((await snapshot(p)).matches,['masking-control']);
  const witness=await probe(p);
  A.ok(witness.input.some(e=>e.type==='input'&&e.target==='academy-study-filter-query'&&e.value==='信号检测论'));
  A.ok(witness.input.some(e=>e.type==='change'&&e.target==='academy-study-filter-district'&&e.value==='sound'));
}
async function mobile(browser,url,baseline=false) {
  const {context,p,problems,documents}=await setup(browser,url,320,720,'active');
  try {
    await drawer(p,false);
    await openDrawer(p);
    const initial=await snapshot(p);
    if(baseline){
      A.equal(await p.locator(find).count(),0);
      const tabs=await tabsTo(p,query,BASE.fromCloseToQueryTabs);
      A.equal(tabs,BASE.fromCloseToQueryTabs);await focus(p,query);
      A.deepEqual(await snapshot(p),initial);
      A.deepEqual(problems,[]);A.deepEqual(documents,[url+'/']);
      return tabs;
    }
    A.equal(await p.getByRole('button',{name:'Search 3D Field Studies',exact:true}).count(),1);
    A.equal(await p.locator(find).getAttribute('aria-controls'),query.slice(1));
    A.equal(await p.locator(find).getAttribute('type'),'button');
    A.equal(await p.locator(find).getAttribute('href'),null);
    const tabs=await tabsTo(p,find,4);
    A.ok(tabs>=1&&tabs<=4,'Shortcut must be reachable from Close in four real Tabs');
    const dimensions=await focus(p,find);
    A.ok(Math.min(dimensions.width,dimensions.height)>=44, 'Narrow launcher hit target < 44 CSS px');
    await activate(p,find,query);
    A.deepEqual(await snapshot(p),initial);
    A.ok(await p.locator(scope).evaluate(n=>n.scrollTop)>0,'Shortcut did not visibly reveal existing scroll-contained search');

    await switchDistrictToSound(p);
    const selected=await snapshot(p);
    const selectionBefore=await p.locator(query).evaluate(n=>[n.selectionStart,n.selectionEnd]);
    await p.keyboard.press('Escape'); await drawer(p,false); await focus(p,opener);
    await openDrawer(p);
    A.equal(await tabsTo(p,find,4),tabs);
    await activate(p,find,query,'Space');
    A.deepEqual(await snapshot(p),selected);
    A.deepEqual(await p.locator(query).evaluate(n=>[n.selectionStart,n.selectionEnd]),selectionBefore,
      'Shortcut discarded search caret/selection state');
    const beforeNative=await snapshot(p);
    await p.keyboard.press('Enter');await focus(p,target);
    A.equal(await p.locator(target).getAttribute('href'),'./masking-control.html');
    A.deepEqual(await snapshot(p),beforeNative,'First query Enter unexpectedly opened a result');
    await p.keyboard.press('Escape'); await drawer(p,false); await focus(p,opener);

    await openDrawer(p);
    const jumpTabs=await tabsTo(p,jump,8);
    A.ok(jumpTabs>tabs,'Old Jump should remain separately reachable');
    A.equal(await p.getByRole('button',{name:'Jump to 3D Field Studies',exact:true}).count(),1);
    await activate(p,jump,target);
    A.deepEqual(await snapshot(p),selected,'Old Jump cannot lose the prior result');
    await p.keyboard.press('Escape');await drawer(p,false);await focus(p,opener);

    await openDrawer(p);A.equal(await tabsTo(p,find,4),tabs);await activate(p,find,query);
    await p.keyboard.press('Control+a');await p.keyboard.press('Backspace');
    await p.keyboard.insertText('不存在的音乐课-409');
    A.deepEqual((await snapshot(p)).matches,[]);
    A.equal(await p.locator(district).inputValue(),'sound');
    const empty=await snapshot(p);
    await p.keyboard.press('Enter');await focus(p,query);
    A.deepEqual(await snapshot(p),empty,'No-result query Enter should not navigate');
    await p.keyboard.press('Escape');await drawer(p,false);await focus(p,opener);
    await openDrawer(p);A.equal(await tabsTo(p,jump,8),jumpTabs);await activate(p,jump,query);
    A.deepEqual(await snapshot(p),empty,'No-result legacy Jump should focus search only');
    await p.keyboard.press('Escape');await drawer(p,false);await focus(p,opener);

    const result=await probe(p);
    A.ok(result.keys.some(e=>e.key==='Enter'&&e.target==='academy-study-filter-query'));
    A.deepEqual(result.storage,[]); A.deepEqual(result.audio,[]);A.deepEqual(result.history,[]);
    A.deepEqual(problems,[]); A.deepEqual(documents,[url+'/']);
    return {viewport:[320,720],fromCloseTabs:tabs,oldJumpFromCloseTabs:jumpTabs,minimumCssPx:Math.min(dimensions.width,dimensions.height),
      shortcutEvents:result.clicks.filter(e=>e.target==='nav-find-studies'),nativeFilterPreserved:true,queryEnterFocusOnly:true,
      oldJumpWithResults:true,oldJumpEmptyFocus:true,escapeRestored:true,noCanvas:true,
      forcedColors:await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),
      trustedTabs:result.keys.filter(e=>e.key==='Tab').length,historyWrites:0,storageWrites:0,audioContextsOrPlays:0};
  } finally {await context.close();}
}
async function touch(browser,url) {
  const {context,p,problems,documents}=await setup(browser,url,320,720,'none',true);
  try{
    await p.locator(opener).tap();await drawer(p,true);
    const before=await snapshot(p);
    await p.locator(find).tap();await focus(p,query,{outline:false});
    A.deepEqual(await snapshot(p),before);
    const result=await probe(p);
    A.ok(result.touches.some(e=>e.target==='nav-find-studies'&&e.kind==='touch'),'No trusted touch pointer');
    A.ok(result.clicks.some(e=>e.target==='nav-find-studies'&&e.detail>=1),'Touch did not activate the native button');
    A.deepEqual(problems,[]); A.deepEqual(documents,[url+'/']);
    return {viewport:[320,720],trustedPointer:true,focusOnly:true};
  }finally{await context.close();}
}
async function desktop(browser,url) {
  const {context,p,problems,documents}=await setup(browser,url,1366,820,'none');
  try{
    A.equal(await p.locator(opener).isVisible(),false);
    A.equal(await p.locator('#sidebar').evaluate(n=>n.inert),false);
    const tabs=await tabsTo(p,find,6);
    A.ok(tabs>0);
    await focus(p,find);
    const old=await snapshot(p);
    await activate(p,find,query);
    A.deepEqual(await snapshot(p),old);
    const ctrl=await p.locator(find).boundingBox();
    A.ok(ctrl&&Math.min(ctrl.width,ctrl.height)>=44);
    // Scroll the same existing navigation via a real mouse click. There is
    // no modal-focus assumption in the persistent desktop sidebar.
    await p.locator(find).click(); await focus(p,query,{outline:false});
    A.deepEqual(await snapshot(p),old);
    const result=await probe(p);
    A.ok(result.touches.some(e=>e.target==='nav-find-studies'&&e.kind==='mouse'));
    A.ok(result.clicks.some(e=>e.target==='nav-find-studies'&&e.detail>=1));
    A.deepEqual(problems,[]); A.deepEqual(documents,[url+'/']);
    return {viewport:[1366,820],fromPageTabs:tabs,keyboardFocusOnly:true,trustedMouse:true};
  }finally{await context.close();}
}
(async()=>{
  const app=await host(process.env.QA_STATIC_DIR||repo,port);
  let baselineApp,browser;
  try{
    browser=await Type.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
    const narrow=await mobile(browser,app.origin);
    const desk=await desktop(browser,app.origin);
    const pointer=await touch(browser,app.origin);
    const baseline={...BASE,liveOptional:false};
    if(process.env.QA_BASELINE_DIR){
      baselineApp=await host(process.env.QA_BASELINE_DIR);
      baseline.fromCloseToQueryTabs=await mobile(browser,baselineApp.origin,true);
      baseline.liveOptional=true;
    }
    console.log(JSON.stringify({engine,version:browser.version(),serve:app.root===repo?'source':'static',
      baseline,mobile:narrow,desktop:desk,touch:pointer,errors:[],
      scope:'Trusted Linux browser input, not physical hardware, Safari, IME, screen reader, latency, or learner evidence'}));
  }finally{
    await browser?.close();
    await baselineApp?.stop();await app.stop();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
