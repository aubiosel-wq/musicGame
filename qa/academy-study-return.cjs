'use strict';
// Browser history interoperability, not physical devices, assistive tech or OS IME.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { createReadStream } = require('node:fs');
const { realpath, stat } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const root = resolve(__dirname, '..');
const built = Boolean(process.env.QA_STATIC_DIR);
const query = '#academy-study-filter-query';
const district = '#academy-study-filter-district';
const status = '#academy-study-filter-status';
const links = '#field-study-nav a[data-study-id]';
const toggle = '[data-action="nav-toggle"]';
const drawer = '#sidebar';
const schoolPath = '/index.html#campaign';
const byId = id => links + '[data-study-id="' + id + '"]';
const prefix = 'academy-return-observation:';
const mime = {
  '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.json':'application/json',
  '.svg':'image/svg+xml', '.woff2':'font/woff2', '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg',
};

async function serverAt(dir) {
  const refused = [];
  const server = createServer(async (req,res) => {
    try {
      if (!['GET','HEAD'].includes(req.method)) { refused.push(req.method); return res.writeHead(405).end(); }
      const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const file = await realpath(resolve(dir,'.' + (path === '/' ? '/index.html' : path)));
      if (!file.startsWith(dir + sep)) return res.writeHead(404).end();
      const info = await stat(file);
      if (!info.isFile()) return res.writeHead(404).end();
      res.writeHead(200,{'content-type':mime[extname(file)] || 'application/octet-stream',
        'content-length':info.size,'cache-control':'no-store'});
      if (req.method==='HEAD') return res.end();
      createReadStream(file).on('error',e=>res.destroy(e)).pipe(res);
    } catch { res.writeHead(404).end(); }
  });
  const port=Number(process.env.QA_PORT || 0);
  assert.ok(Number.isInteger(port) && port>=0 && port<=65535);
  await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
  return { base:'http://127.0.0.1:'+server.address().port, refused,
    close:()=>new Promise((ok,no)=>server.close(e=>e?no(e):ok())) };
}

async function atlasOracle(dir, plan) {
  const { FIELD_STUDIES }=await import(pathToFileURL(resolve(dir,'src/field-studies.js')).href);
  const { atlasRooms,searchAtlas }=await import(pathToFileURL(resolve(dir,'src/learning-atlas-model.js')).href);
  const matched=new Set(searchAtlas(atlasRooms(FIELD_STUDIES).filter(room=>room.area===plan.area),plan.term)
    .map(r=>r.id));
  const rooms=FIELD_STUDIES.filter(({id})=>matched.has(id));
  const opened=rooms.find(({id})=>id===plan.room);
  assert.ok(opened,'scenario must open a result from the independent Atlas oracle');
  if (plan.mode==='mouse') assert.notEqual(rooms[0]?.id,plan.room,'desktop must open a non-first match');
  return { ...plan, ids:rooms.map(({id})=>id), file:opened.file };
}

function observe(obsPrefix) {
  const probe=window.studyReturnQA={shows:[],writes:[],hash:0};
  addEventListener('pageshow',e=>{
    const sample={persisted:e.persisted,nav:performance.getEntriesByType('navigation')[0]?.type ?? null};
    probe.shows.push(sample);
    console.log(obsPrefix + JSON.stringify({kind:'pageshow',href:location.href,...sample}));
  });
  addEventListener('hashchange',()=>probe.hash++);
  for (const [prototype,methods] of [[Storage.prototype,['setItem','removeItem','clear']],
    [window.IDBObjectStore?.prototype,['add','put','delete','clear']]]) {
    if (!prototype) continue;
    for (const method of methods) {
      const original=prototype[method];
      prototype[method]=function(...args) {
        const name=this===localStorage?'local':this===sessionStorage?'session':'idb';
        probe.writes.push([name,method]);
        console.log(obsPrefix + JSON.stringify({kind:'write',name,method}));
        return original.apply(this,args);
      };
    }
  }
  for (const event of ['click','auxclick']) addEventListener(event,e=>{
    const a=e.target.closest?.('#field-study-nav a[data-study-id]');
    if (a) console.log(obsPrefix + JSON.stringify({kind:'link',event, trusted:e.isTrusted,
      prevented:e.defaultPrevented,id:a.dataset.studyId,detail:e.detail,
      modified:e.metaKey||e.ctrlKey||e.shiftKey||e.altKey,button:e.button}));
  });
}

async function state(page) {
  return page.evaluate(()=>{
    const map=s=>Object.fromEntries(Object.keys(s).sort().map(key=>[key,s.getItem(key)]));
    const p=window.studyReturnQA;
    return {href:location.href,length:history.length,local:map(localStorage),session:map(sessionStorage),
      hash:p.hash,writes:p.writes,shows:p.shows};
  });
}
function invariant(after,before,{href=before.href,extra=0}={}) {
  assert.equal(after.href,href);
  assert.equal(after.length,before.length+extra,'unexpected history entry growth or removal');
  // The hash on an intentionally different page need not equal the Academy hash.
  assert.equal(after.hash,0,'same-document route changed');
  assert.deepEqual(after.local,before.local,'local save changed');
  assert.deepEqual(after.session,before.session,'session storage changed');
  assert.deepEqual(after.writes,[],'Storage/IndexedDB write was attempted');
}

async function view(page) {
  return page.evaluate(([q,d,s,l,w,t])=>({
    query:document.querySelector(q)?.value,
    district:document.querySelector(d)?.value,
    status:document.querySelector(s)?.textContent,
    ids:[...document.querySelectorAll(l)].filter(n=>!n.hidden).map(n=>n.dataset.studyId),
    focus:document.activeElement?.dataset.studyId??null,
    modal:document.querySelector(w)?.getAttribute('aria-modal'),
    expanded:document.querySelector(t)?.getAttribute('aria-expanded'),
    scroll:[scrollX,scrollY],
  }),[query,district,status,links,drawer,toggle]);
}
async function visibleFocus(page,id) {
  const frames=await page.locator(byId(id)).evaluate(async n=>{
    const result=[];
    for (let i=0;i<7;i++) {
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const r=n.getBoundingClientRect(), c=n.closest('.navigation').getBoundingClientRect();
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      const outlined=getComputedStyle(n);
      result.push({focused:document.activeElement===n,
        visible:n.contains(hit)&&r.top>=Math.max(0,c.top)-1&&r.bottom<=Math.min(innerHeight,c.bottom)+1,
        interactive:[r.width,r.height], focusVisible:n.matches(':focus-visible'),
        outline:parseFloat(outlined.outlineWidth)||0,outlineStyle:outlined.outlineStyle});
    }
    return result;
  });
  assert.ok(frames.slice(-3).every(r=>r.focused && r.visible && r.interactive.every(x=>x>=44)),
    'restored focus clipped, missing, or too small '+JSON.stringify(frames));
  return frames.at(-1);
}
function expectTrusted(events,id,mode,modified=false) {
  assert.ok(events.some(e=>e.kind==='link' && e.id===id && e.trusted && !e.prevented &&
    e.modified===modified && e.button===0 && (mode==='keyboard'?e.detail===0:e.detail>0)),
  'browser did not deliver an unprevented native activation: '+JSON.stringify(events));
}
async function ready(page) {
  await page.locator(query).waitFor({state:'attached'});
  await page.waitForFunction(()=>window.studyReturnQA.shows.length>0);
}
async function openAcademy(page,school,small) {
  assert.equal((await page.goto(school)).status(),200);
  await ready(page);
  if (small) {
    await page.locator(toggle).press('Enter');
    await page.waitForFunction(()=>document.activeElement?.matches('#sidebar .drawer-close'));
  }
  assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
}
async function selectPlan(page,plan) {
  await page.locator(district).selectOption(plan.area);
  await page.locator(query).fill(plan.term);
  const v=await view(page);
  assert.deepEqual(v.ids,plan.ids,'wrong visible results before opening room');
  assert.match(v.status,new RegExp('^'+plan.ids.length+' of [0-9]+ field studies$'));
}
async function restored(page,plan,baseState,oldScroll) {
  try { await page.waitForFunction(s=>document.activeElement?.matches(s),byId(plan.room),{timeout:3000}); }
  catch (e) {
    const {ids,...v}=await view(page);
    throw new Error('browser Back did not restore the originating result: '+JSON.stringify({...v,matches:ids.length}),{cause:e});
  }
  const v=await view(page);
  assert.equal(v.query,plan.term); assert.equal(v.district,plan.area);
  assert.deepEqual(v.ids,plan.ids);
  assert.equal(v.focus,plan.room);
  assert.equal(v.modal,plan.small?'true':null);
  assert.equal(v.expanded,plan.small?'true':'false');
  assert.deepEqual(v.scroll,oldScroll,'directory restoration unexpectedly moved the document');
  const focus=await visibleFocus(page,plan.room);
  if (plan.mode==='keyboard') assert.ok(focus.focusVisible && focus.outline>=2 && focus.outlineStyle!=='none',
    'keyboard user lacks a visible outline '+JSON.stringify(focus));
  const current=await state(page);
  invariant(current,baseState,{extra:1});
  const last=current.shows.at(-1);
  assert.ok(last.persisted || last.nav==='back_forward','no observed traversal lifecycle '+JSON.stringify(last));
  return { focus, lifecycle:last };
}
async function primary(browser,base,plan) {
  const width=plan.small?320:1366, height=plan.small?325:820;
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[],events=[],navigation=[];
  try {
    const page=await context.newPage();
    page.setDefaultTimeout(8500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if (r.status()>=400) errors.push(r.status()+' '+r.url());});
    page.on('framenavigated',f=>{if (f===page.mainFrame()) navigation.push(f.url());});
    page.on('console',m=>{ if (m.text().startsWith(prefix)) events.push(JSON.parse(m.text().slice(prefix.length))); });
    await page.addInitScript(observe,prefix);

    const previous=base+'/assets/third-party-audio.html', school=base+schoolPath, room=base+'/'+plan.file;
    assert.equal((await page.goto(previous)).status(),200);
    await openAcademy(page,school,plan.small);
    const initial=await state(page);
    await selectPlan(page,plan);
    invariant(await state(page),initial);
    const oldScroll=(await view(page)).scroll;
    if (plan.mode==='keyboard') {
      await page.locator(query).press('Enter');
      assert.equal((await view(page)).focus,plan.room);
      await Promise.all([page.waitForURL(room),page.keyboard.press('Enter')]);
    } else {
      // Incomplete preedit is injected only to check handler plumbing, not as
      // a claim about a physical IME; navigation below is still trusted.
      await page.locator(query).evaluate(n=>{
        n.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:''}));
        n.value='not-yet-committed';
        n.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:n.value}));
      });
      assert.notEqual((await view(page)).query,plan.term);
      assert.deepEqual((await view(page)).ids,plan.ids);
      await Promise.all([page.waitForURL(room),page.locator(byId(plan.room)).click()]);
    }
    await page.locator('main h1').waitFor();
    expectTrusted(events,plan.room,plan.mode);
    invariant(await state(page),initial,{href:room,extra:1});
    assert.equal(context.pages().length,1);
    await page.goBack({waitUntil:'load'});
    await page.waitForURL(school); await ready(page);
    const back=await restored(page,plan,initial,oldScroll);
    // Some WPE versions expose replaceState as a same-URL framenavigated.
    // Actual navigation is also checked by independent trusted document
    // pageshow receipts and the exact before/after history lengths.
    const routeChanges=()=>navigation.filter((url,i)=>!i || url!==navigation[i-1]);
    const shown=()=>events.filter(e=>e.kind==='pageshow').map(e=>e.href);
    async function documentSequence(expected) {
      // A browser operation can resolve before Playwright forwards the console
      // observation associated with pageshow, especially on history traversal.
      if (shown().length<expected.length) await page.waitForEvent('console',{
        predicate:()=>shown().length>=expected.length,
      });
      assert.deepEqual(shown(),expected);
    }
    assert.deepEqual(routeChanges(),[previous,school,room,school]);
    await documentSequence([previous,school,room,school]);

    if (plan.small) {
      await page.goForward({waitUntil:'load'});
      await page.waitForURL(room);
      await page.locator('main h1').waitFor();
      invariant(await state(page),initial,{href:room,extra:1});
      await page.goBack({waitUntil:'load'});
      await page.waitForURL(school); await ready(page);
      await restored(page,plan,initial,oldScroll);
      // Reopen the same lesson again from the restored link, verifying that
      // further history use stays native rather than a one-off in-page jump.
      await Promise.all([page.waitForURL(room),page.keyboard.press('Enter')]);
      await page.goBack({waitUntil:'load'});
      await page.waitForURL(school); await ready(page);
      await restored(page,plan,initial,oldScroll);
      await page.goBack({waitUntil:'load'});
      await page.waitForURL(previous);
      assert.deepEqual(routeChanges(),[previous,school,room,school,room,school,room,school,previous]);
      await documentSequence([previous,school,room,school,room,school,room,school,previous]);
    } else {
      await page.reload({waitUntil:'load'});
      await ready(page);
      const fresh=await view(page);
      assert.equal(fresh.query,'','reload restored a stale query');
      assert.equal(fresh.district,'all','reload restored a stale district');
      assert.equal(fresh.focus,null,'reload restored a stale room focus');
      assert.equal(fresh.modal,null,'reload opened the drawer');
      const reloaded=await state(page);
      invariant(reloaded,initial,{extra:1});
      assert.equal(reloaded.shows.at(-1)?.nav,'reload');
      await page.goBack({waitUntil:'load'});
      await page.waitForURL(previous);
      assert.deepEqual(routeChanges(),[previous,school,room,school,previous]);
      await documentSequence([previous,school,room,school,school,previous]);
    }
    assert.deepEqual(events.filter(e=>e.kind==='write'),[]);
    assert.deepEqual(errors,[]);
    return {width,height,route:plan.file,mode:plan.mode,matches:plan.ids.length,restored:back,
      trustedActivations:events.filter(e=>e.kind==='link'&&e.trusted&&!e.prevented).length,
      sameUrlNavigationReports:navigation.length-routeChanges().length,
      negative:plan.small?'real Forward, Back, repeat native entry, earlier document':'synthetic preedit not restored; reload and earlier document'};
  } finally { await context.close(); }
}
async function modified(browser,base,plan) {
  const context=await browser.newContext({viewport:{width:1366,height:820},reducedMotion:'reduce',serviceWorkers:'block'});
  const events=[];
  try {
    const page=await context.newPage();
    page.setDefaultTimeout(8500);
    page.on('console',m=>{ if (m.text().startsWith(prefix)) events.push(JSON.parse(m.text().slice(prefix.length))); });
    await page.addInitScript(observe,prefix);
    const school=base+schoolPath, room=base+'/'+plan.file;
    await openAcademy(page,school,false); await selectPlan(page,plan);
    const before=await state(page), historyState=await page.evaluate(()=>history.state);
    const [popup]=await Promise.all([context.waitForEvent('page'),page.locator(byId(plan.room)).click({modifiers:['Control']})]);
    await popup.waitForURL(room);
    await popup.locator('main h1').waitFor();
    expectTrusted(events,plan.room,'mouse',true);
    assert.deepEqual(await page.evaluate(()=>history.state),historyState,'modified click wrote origin history');
    invariant(await state(page),before);
    assert.equal((await view(page)).query,plan.term);
    await popup.goto(school); await popup.locator(query).waitFor({state:'attached'});
    const fresh=await view(popup);
    assert.equal(fresh.query,''); assert.equal(fresh.district,'all'); assert.equal(fresh.focus,null);
    return {nativeModifiedNewTab:true, freshAcademyNoRestore:true};
  } finally { await context.close(); }
}

(async()=>{
  assert.ok(['chromium','webkit'].includes(engine));
  const dir=await realpath(built?process.env.QA_STATIC_DIR:root);
  const small=await atlasOracle(dir,{small:true,mode:'keyboard',area:'score',term:'节拍换轨桥',room:'metric-pivot-deck'});
  const large=await atlasOracle(dir,{small:false,mode:'mouse',area:'sound',term:'采样',room:'sample-fold'});
  let served,browser;
  try {
    served=await serverAt(dir);
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
    const results=[];
    for (const plan of [small,large]) results.push(await primary(browser,served.base,plan));
    const counterexample=await modified(browser,served.base,large);
    assert.deepEqual(served.refused,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built,results,counterexample}));
  } finally { try { await browser?.close(); } finally { await served?.close(); } }
})().catch(e=>{console.error(e);process.exitCode=1;});
