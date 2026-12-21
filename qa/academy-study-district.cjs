'use strict';
// Linux browser input/geometry only, not a mobile OS, physical hardware, a
// screen reader or an OS IME. The independent oracle is the existing Atlas.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { createReadStream } = require('node:fs');
const { realpath, stat } = require('node:fs/promises');
const { extname, isAbsolute, resolve, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const root = resolve(__dirname, '..');
const built = Boolean(process.env.QA_STATIC_DIR);
const select = '#academy-study-filter-district';
const query = '#academy-study-filter-query';
const clear = '#academy-study-filter-clear';
const status = '#academy-study-filter-status';
const form = '#academy-study-filter';
const nav = '#field-study-nav';
const links = nav + ' a[data-study-id]';
const toggle = '[data-action="nav-toggle"]';
const close = '#sidebar .drawer-close';
const jump = '[data-action="nav-jump-studies"]';
const categories = ['all', 'pulse', 'score', 'sound', 'stage', 'culture', 'field'];
const goal = './metric-pivot-deck.html';
const atlasHref = './learning-atlas.html';
const crossfade = './crossfade-power-deck.html';
const A = href => links + '[href="' + href + '"]';
const mime = { '.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
  '.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png',
  '.webp':'image/webp','.jpg':'image/jpeg','.ico':'image/x-icon' };

async function makeOracle(dir) {
  const {FIELD_STUDIES} = await import(pathToFileURL(resolve(dir,'src/field-studies.js')).href);
  const {atlasRooms,makeAtlasDistricts} = await import(pathToFileURL(resolve(dir,'src/learning-atlas-model.js')).href);
  const canonical = atlasRooms(FIELD_STUDIES);
  const areas = new Map(makeAtlasDistricts(canonical).map(x => [x.id,x.pages.flat().map(room => room.id)]));
  const order = FIELD_STUDIES.map(x => './' + x.file);
  const catalog = new Map(FIELD_STUDIES.map(x => [x.id, './' + x.file]));
  assert.ok(order.length >= 202 && new Set(order).size === order.length);
  assert.ok(areas.get('score').includes('metric-pivot-deck'));
  assert.ok(areas.get('sound').includes('crossfade-power-deck'));
  assert.ok(areas.get('pulse').includes('concert-hall'));
  const legacy = canonical.filter(x => !categories.includes(x.area)).map(x => x.id);
  assert.ok(legacy.length >= 2 && legacy.every(id => areas.get('field').includes(id)));
  assert.equal([...areas.values()].flat().length, order.length - 1);
  const ordered = new Map([['all',order]]);
  for (const id of categories.slice(1)) {
    const selected = new Set(areas.get(id).map(room => catalog.get(room)));
    assert.ok(selected.size > 0 && !selected.has(atlasHref));
    ordered.set(id, order.filter(href => selected.has(href)));
  }
  return {order,ordered,legacy};
}

async function startServer(dir) {
  const server = createServer(async (req,res) => {
    try {
      if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
      const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const file = await realpath(resolve(dir,path === '/' ? 'index.html' : '.' + path));
      if (!file.startsWith(dir + sep)) return res.writeHead(404).end();
      const info = await stat(file);
      if (!info.isFile()) return res.writeHead(404).end();
      res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream',
        'content-length':info.size,'cache-control':'no-store'});
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).on('error',e => res.destroy(e)).pipe(res);
    } catch { res.writeHead(404).end(); }
  });
  const port = Number(process.env.QA_PORT || 0);
  assert.ok(Number.isInteger(port) && port>=0 && port<=65535);
  await new Promise((ok,no) => server.once('error',no).listen(port,'127.0.0.1',ok));
  return {addr:'http://127.0.0.1:' + server.address().port + '/',
    stop:() => new Promise((ok,no) => server.close(e => e?no(e):ok()))};
}

function observe() {
  const p = window.districtQA = { documentId:crypto.randomUUID(),keys:[],touch:[],changes:[],writes:0,idbWrites:0,audio:0,starts:0,hash:0};
  for (const n of ['AudioContext','webkitAudioContext']) {
    const original = window[n];
    if (original) window[n] = class extends original { constructor(...args) { super(...args); p.audio++; } };
  }
  for (const type of ['AudioScheduledSourceNode','AudioBufferSourceNode','OscillatorNode','ConstantSourceNode']) {
    const proto = window[type]?.prototype;
    if (proto && Object.hasOwn(proto,'start')) {
      const original = proto.start;
      proto.start = function(...args) { p.starts++; return original.apply(this,args); };
    }
  }
  for (const n of ['setItem','removeItem','clear']) {
    const original = Storage.prototype[n];
    Storage.prototype[n] = function(...args) {p.writes++; return original.apply(this,args);};
  }
  for (const n of ['add','put','delete','clear']) {
    const original = window.IDBObjectStore?.prototype[n];
    if (original) IDBObjectStore.prototype[n] = function(...args) {
      p.idbWrites++; return original.apply(this,args);
    };
  }
  addEventListener('hashchange',() => {p.hash++;});
  addEventListener('keydown',e => p.keys.push([e.key,e.isTrusted,e.target.id,e.repeat]),true);
  addEventListener('pointerdown',e => {
    if (e.pointerType==='touch') p.touch.push([e.isTrusted,e.target.closest('a,input,button,select')?.id??'',
      e.target.closest('a')?.getAttribute('href')??'']);
  },true);
  for (const type of ['input','change']) addEventListener(type,e => {
    if (e.target.matches('#academy-study-filter-district')) p.changes.push([type,e.isTrusted,e.target.value]);
  },true);
}

async function state(page) {
  return page.evaluate(() => {
    const values = source => Object.fromEntries(Object.keys(source).sort().map(k => [k,source.getItem(k)]));
    const s = window.districtQA;
    return {history:history.length,path:location.href,hash:s.hash,audio:s.audio,starts:s.starts,
      storage:s.writes,idb:s.idbWrites,local:values(localStorage),session:values(sessionStorage),
      main:document.querySelector('#main-view')?.dataset.lab,
      dialog:document.querySelector('dialog')?.open};
  });
}
async function start(browser,addr,width,{touch=false,forced='none',height=568}={}) {
  const context = await browser.newContext({viewport:{width,height},hasTouch:touch,
    reducedMotion:'reduce',forcedColors:forced,serviceWorkers:'block'});
  const navigation=[],wrong=[];
  const documentRequests=[];
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    page.on('pageerror',e => wrong.push('page: ' + e.message));
    page.on('response',r => {if(r.status()>=400) wrong.push(r.status()+' '+r.url());});
    page.on('framenavigated',f => {if(f===page.mainFrame()) navigation.push(f.url());});
    page.on('request', request => {
      if (request.isNavigationRequest() && request.resourceType()==='document' &&
          request.frame()===page.mainFrame()) documentRequests.push(request.url());
    });
    await context.route('**/*',route => {
      const r=route.request();
      if(r.url().startsWith(addr)&&['GET','HEAD'].includes(r.method())) return route.continue();
      wrong.push('outside or mutation: '+r.method()+' '+r.url());
      return route.abort();
    });
    await page.addInitScript(observe);
    assert.equal((await page.goto(addr)).status(),200);
    await page.locator(select).waitFor({state:'attached'});
    await page.locator('#main-view [data-action], #main-view a').first().waitFor({state:'attached'});
    const media = await page.evaluate(() => ({
      forced:matchMedia('(forced-colors: active)').matches,
      reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
      overflow:document.documentElement.scrollWidth > innerWidth,
    }));
    assert.equal(media.reduced,true);
    assert.equal(media.overflow,false);
    const documents={requestUrls:documentRequests,initial:await documentEvidence(page)};
    return {context,page,wrong,navigation,media,documents};
  } catch (e) {await context.close(); throw e;}
}
async function documentEvidence(page) {
  return page.evaluate(() => ({
    id:window.districtQA.documentId, href:location.href, length:history.length,
    type:performance.getEntriesByType('navigation')[0]?.type,
  }));
}
async function enterNativeRoom(page,navigation,documents,addr,dst,activate) {
  assert.deepEqual(navigation,[addr],'route changed before activating the native link');
  assert.deepEqual(documents.requestUrls,[addr],'unexpected document request during filtering');
  assert.deepEqual(await documentEvidence(page),documents.initial,'origin document or history changed during filtering');
  await Promise.all([page.waitForURL(dst),activate()]);
  await page.waitForLoadState('load');
  await page.locator('main:visible').waitFor();
  const after=await documentEvidence(page);
  assert.notEqual(after.id,documents.initial.id,'room did not load a different document');
  assert.equal(after.href,dst);
  assert.equal(after.type,'navigate','room did not load through a native navigation');
  assert.equal(after.length,documents.initial.length+1,'native room entry must add exactly one history entry');
  assert.deepEqual(documents.requestUrls,[addr,dst],'unexpected or missing document request');
  // replaceState can report exactly one extra same-URL frame event
  // immediately before departure. No extra document load or history entry is allowed.
  const expected=navigation.length===3?[addr,addr,dst]:[addr,dst];
  assert.deepEqual(navigation,expected,'unexpected frame navigation sequence');
}

const hasFocus = (page,s) => page.evaluate(x => document.activeElement?.matches(x),s);
const focusIs = (page,s) => page.waitForFunction(x=>document.activeElement?.matches(x),s);
const allHrefs = page => page.locator(links).evaluateAll(xs=>xs.map(n=>n.getAttribute('href')));
async function visible(page,expected) {
  await page.waitForFunction(([s,list])=>JSON.stringify([...document.querySelectorAll(s)]
    .filter(x=>x.getClientRects().length && !x.closest('[hidden]')).map(x=>x.getAttribute('href')))===JSON.stringify(list),
  [links,expected]);
  assert.equal(await page.locator(status).getAttribute('role'),'status');
  const message=(await page.locator(status).textContent()).trim();
  if(expected.length) assert.match(message,new RegExp('^'+expected.length+' of [0-9]+ field studies$'));
  else assert.equal(message,'No field studies found.');
}
async function target(page,s,{focused=false}={}) {
  const onScreen = x => x && x.width>=44 && x.height>=44 && x.isInClip && x.hit;
  let details;
  const until = Date.now()+1000;
  do {
    details = await page.locator(s).evaluate(n => {
      const r=n.getBoundingClientRect(),clip=n.closest('.navigation').getBoundingClientRect();
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      const css=getComputedStyle(n);
      return {width:r.width,height:r.height,hit:n.contains(hit),isInClip:r.top>=clip.top-1 && r.bottom<=clip.bottom+1,
        focused:n===document.activeElement,keyboard:n.matches(':focus-visible'),
        outline:css.outlineStyle,outlineWidth:parseFloat(css.outlineWidth),border:parseFloat(css.borderTopWidth)};
    });
    if(onScreen(details)) break;
    await new Promise(ok=>setTimeout(ok,24));
  } while(Date.now()<until);
  assert.ok(onScreen(details),s+' not fully visible and >=44x44 '+JSON.stringify(details));
  assert.ok(details.border>=1,s+' no visible boundary');
  if(focused) assert.ok(details.focused&&details.keyboard&&details.outline!=='none'&&details.outlineWidth>=2,
    s+' no native visible keyboard focus '+JSON.stringify(details));
  return details;
}
async function tabsTo(page,s,limit=23) {
  for (let i=1;i<=limit;i++) {
    await page.keyboard.press('Tab');
    if (await hasFocus(page,s)) return i;
    assert.ok(await hasFocus(page,'#sidebar *'),'focus left modal drawer');
  }
  throw new Error('native Tab path not found '+s);
}
async function openByKeys(page) {
  await page.keyboard.press('Tab'); await focusIs(page,'.skip-link');
  await page.keyboard.press('Tab'); await focusIs(page,toggle);
  await page.keyboard.press('Enter'); await focusIs(page,close);
  assert.equal(await page.locator('#sidebar').getAttribute('aria-modal'),'true');
}
async function choose(page,district) {
  await page.locator(select).selectOption(district);
  assert.equal(await page.locator(select).inputValue(),district);
}
async function keyboardChoice(page) {
  const n=page.locator(select);
  const index=await n.evaluate(x=>x.selectedIndex);
  assert.equal(index,0);
  await page.keyboard.press('ArrowDown');
  if(await n.inputValue()==='all') await page.keyboard.press('Enter');
  // Some select popups commit a highlighted choice on release. The assertion
  // below requires a genuinely trusted native change, regardless of popup behavior.
  await page.waitForFunction(s=>document.querySelector(s)?.value==='pulse',select);
  await focusIs(page,select);
  const changes=await page.evaluate(()=>districtQA.changes);
  assert.ok(changes.some(e=>e[1]&&e[2]==='pulse'),'did not observe trusted native district selection '+JSON.stringify(changes));
  return changes.filter(e=>e[1]).length;
}
async function types(page,text) {
  await page.locator(query).focus();
  await page.keyboard.type(text);
  assert.equal(await page.locator(query).inputValue(),text);
}
async function comp(page,startText) {
  await page.locator(query).evaluate((n,value) => {
    n.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:''}));
    n.value=value;
    n.dispatchEvent(new InputEvent('input',{bubbles:true,data:value,inputType:'insertCompositionText',isComposing:true}));
    n.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,isComposing:true}));
    n.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true,isComposing:true}));
  },startText);
}
async function compEnd(page,text) {
  await page.locator(query).evaluate((n,value) => {
    n.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:value}));
    n.dispatchEvent(new KeyboardEvent('keyup',{key:'Enter',bubbles:true,cancelable:true}));
  },text);
}
async function scenario(browser,addr,oracle,width) {
  const {page,context,wrong,navigation,media,documents}=await start(browser,addr,width);
  const phone=width===320;
  const dir = id => oracle.ordered.get(id);
  try {
    if(phone) await openByKeys(page);
    const sel=page.locator(select);
    assert.equal(await sel.inputValue(),'all');
    assert.deepEqual(await sel.locator('option').evaluateAll(xs=>xs.map(n=>n.value)),categories);
    assert.ok(await sel.evaluate(n=>n instanceof HTMLSelectElement&&n.labels.length>0&&n.labels[0].textContent.trim()));
    assert.deepEqual(await allHrefs(page),oracle.order);
    await visible(page,oracle.order);
    const before=await state(page);
    let tabs=0;
    if(phone) {
      tabs=await tabsTo(page,select);
      const geometry=await target(page,select,{focused:true});
      assert.ok(geometry.width<=320);
    } else await sel.focus();
    const nativeChanges=await keyboardChoice(page);
    await visible(page,dir('pulse'));
    await page.keyboard.press('Tab');
    await focusIs(page,A(dir('pulse')[0]));
    await page.keyboard.press('Shift+Tab');
    await focusIs(page,select);
    assert.deepEqual(await state(page),before);

    for(const id of categories.slice(1)) {
      await choose(page,id);
      await visible(page,dir(id));
      await focusIs(page,select);
      assert.deepEqual(await allHrefs(page),oracle.order,'facet rebuilt/reordered native hrefs');
    }
    await choose(page,'score');
    await types(page,'metric-pivot-deck');
    await visible(page,[goal]);
    await sel.focus();
    await choose(page,'sound');
    await visible(page,[]);
    await focusIs(page,select);
    assert.equal(await page.locator(query).inputValue(),'metric-pivot-deck');
    await page.locator(query).focus();
    await page.keyboard.press('Enter');
    await focusIs(page,query);
    await page.locator(jump).press('Enter');
    await focusIs(page,query);
    assert.deepEqual(navigation,[addr]);
    await page.locator(clear).press('Enter');
    await focusIs(page,query);
    assert.equal(await sel.inputValue(),'sound');
    assert.equal(await page.locator(query).inputValue(),'');
    await visible(page,dir('sound'));

    await page.locator(query).fill('交叉淡化');
    await visible(page,[crossfade]);
    await page.locator(query).focus();
    await comp(page,'节拍换轨桥');
    await visible(page,[crossfade]);
    await focusIs(page,query);
    if(phone) assert.equal(await page.locator('#sidebar').getAttribute('aria-modal'),'true');
    await compEnd(page,'节拍换轨桥');
    await visible(page,[]);
    await focusIs(page,query);
    await choose(page,'all');
    await visible(page,[goal]);
    assert.equal(await page.locator(query).inputValue(),'节拍换轨桥','All erased text instead of relaxing only district');
    await page.locator(query).fill('学院图谱');
    await visible(page,[atlasHref]);
    await choose(page,'field');
    await visible(page,[]);
    await choose(page,'all');
    await visible(page,[atlasHref]);
    await page.locator(query).fill('节拍换轨桥');
    await choose(page,'score');
    await visible(page,[goal]);
    await page.locator(query).focus();
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await focusIs(page,query);
    await page.keyboard.up('Enter');
    await focusIs(page,A(goal));
    await target(page,A(goal),{focused:true});
    assert.deepEqual(await allHrefs(page),oracle.order);
    assert.deepEqual(await state(page),before);
    assert.deepEqual(navigation,[addr]);
    if(phone) await screenshot(page,'320-keyboard-result');
    const dst=new URL(goal,addr).href;
    await enterNativeRoom(page,navigation,documents,addr,dst,()=>page.keyboard.press('Enter'));
    assert.equal(context.pages().length,1);
    assert.deepEqual(wrong,[]);
    return {width,tabs,nativeChanges,entered:goal,media,composition:'synthetic handler only',
      retainedNativeLinks:oracle.order.length,noEffectBeforeExplicitOpen:true};
  } finally { await context.close(); }
}

async function settledFocus(page,s) {
  const samples=await page.locator(s).evaluate(async n=>{
    const samples=[];
    for(let i=0;i<7;i++){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const r=n.getBoundingClientRect(),c=n.closest('.navigation').getBoundingClientRect();
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      samples.push({top:r.top,bottom:r.bottom,clipTop:c.top,clipBottom:c.bottom,
        focused:document.activeElement===n,hit:n.contains(hit)});
    }
    return samples;
  });
  assert.ok(samples.slice(-3).every(x=>x.focused&&x.hit&&x.top>=x.clipTop-1&&x.bottom<=x.clipBottom+1),
    s+' lost full visibility after native focus scroll '+JSON.stringify(samples));
  return samples.length;
}

async function compactKeyboard(browser,addr,oracle) {
  const width=320, height=325;
  const {page,context,wrong,navigation,media}=await start(browser,addr,width,{height});
  try {
    await openByKeys(page);
    const initial=await state(page);
    const tabs=await tabsTo(page,select);
    const settledFrames=await settledFocus(page,select);
    const layout=await target(page,select,{focused:true});
    const nativeChanges=await keyboardChoice(page);
    await visible(page,oracle.ordered.get('pulse'));
    await page.keyboard.press('Tab');
    await focusIs(page,A(oracle.ordered.get('pulse')[0]));
    await target(page,A(oracle.ordered.get('pulse')[0]),{focused:true});
    await page.keyboard.press('Shift+Tab'); await focusIs(page,select);
    await target(page,select,{focused:true});
    await screenshot(page,'320x325-compact-district');
    assert.deepEqual(await state(page),initial);
    assert.deepEqual(navigation,[addr]); assert.deepEqual(wrong,[]);
    return {width,height,tabs,nativeChanges,settledFrames,visibleFocus:true,target:[layout.width,layout.height],media};
  } finally {await context.close();}
}

async function screenshot(page,name){
  const dir=process.env.QA_DISTRICT_CAPTURE_DIR;
  if (!dir) return;
  assert.ok(isAbsolute(dir),'capture directory must be absolute');
  const out=await realpath(dir);
  assert.ok(out!==root&&!out.startsWith(root+sep),'capture directory must be outside checkout');
  await page.screenshot({path:resolve(out,engine+'-'+name+'.png'),animations:'disabled'});
}
async function touchScenario(browser,addr,oracle) {
  const {page,context,wrong,navigation,media,documents}=await start(browser,addr,320,{touch:true,forced:'active'});
  try {
    await page.locator(toggle).tap();
    assert.equal(await page.locator('#sidebar').getAttribute('aria-modal'),'true');
    await page.locator(select).scrollIntoViewIfNeeded();
    const geometry=await target(page,select);
    const initial=await state(page);
    await page.locator(select).tap();
    const t=await page.evaluate(()=>districtQA.touch);
    assert.ok(t.some(([trusted,id])=>trusted&&id==='academy-study-filter-district'),
      'native select hit did not receive trusted touch '+JSON.stringify(t));
    // Native picker chrome itself is platform-dependent. Touch above proves an
    // actual hit; selection in this branch is driven via automation semantics.
    await page.keyboard.press('Escape');
    if(await page.locator('#sidebar').getAttribute('aria-modal')!=='true') await page.locator(toggle).tap();
    await choose(page,'sound');
    await visible(page,oracle.ordered.get('sound'));
    await page.locator(query).tap();
    await page.locator(query).fill('节拍换轨桥');
    await visible(page,[]);
    await screenshot(page,'320-no-match');
    await page.locator(clear).tap();
    await visible(page,oracle.ordered.get('sound'));
    assert.equal(await page.locator(select).inputValue(),'sound');
    await page.locator(query).tap();
    await page.locator(query).fill('交叉淡化');
    await visible(page,[crossfade]);
    await screenshot(page,'320-sound-result');
    const touch=await page.evaluate(()=>districtQA.touch);
    for(const id of ['academy-study-filter-query','academy-study-filter-clear','academy-study-filter-district'])
      assert.ok(touch.some(([trusted,x])=>trusted&&x===id),'missing trusted touch: '+id);
    assert.deepEqual(await state(page),initial);
    assert.deepEqual(navigation,[addr]);
    const dst=new URL(crossfade,addr).href;
    await enterNativeRoom(page,navigation,documents,addr,dst,()=>page.locator(A(crossfade)).tap());
    assert.deepEqual(wrong,[]);
    return {width:320,trustedTouch:true,geometry:[geometry.width,geometry.height],
      media,selectorChoice:'automation after native touch; no mobile OS picker claim',entered:crossfade};
  } finally {await context.close();}
}

(async()=>{
  assert.ok(['chromium','webkit'].includes(engine));
  const dir=await realpath(built?process.env.QA_STATIC_DIR:root);
  const oracle=await makeOracle(dir);
  let served,browser;
  try {
    served=await startServer(dir);
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
    const results=[];
    for(const width of [320,1366]) results.push(await scenario(browser,served.addr,oracle,width));
    results.push(await compactKeyboard(browser,served.addr,oracle));
    results.push(await touchScenario(browser,served.addr,oracle));
    console.log(JSON.stringify({engine,version:browser.version(),built,catalogue:oracle.order.length,
      groups:Object.fromEntries([...oracle.ordered].map(([k,v])=>[k,v.length])),
      legacyAtlasFallbacks:oracle.legacy,results}));
  } finally {
    try {await browser?.close();} finally {await served?.stop();}
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
