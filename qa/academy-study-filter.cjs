'use strict';
// Linux browser keyboard/touch evidence; not a mobile OS, screen reader or human trial.
// QA_STUDY_FILTER_BASELINE=1 extracts the immutable M370 parent, not the current worktree.
// Synthetic composition delivery checks the application's handling only, not a real OS IME.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createServer } = require('node:http');
const { createReadStream } = require('node:fs');
const { mkdtemp, realpath, rm, stat } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { extname, resolve, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const root = resolve(__dirname, '..');
const pinned = '9326d50672ab847c9065199069864dba856bee86';
const pinnedTree = 'c2848d0c1a533e8aaf5c892d630711f52f6ab66a';
const compare = process.env.QA_STUDY_FILTER_BASELINE === '1';
const built = !!process.env.QA_STATIC_DIR;
const opener = '[data-action="nav-toggle"]';
const close = '#sidebar .drawer-close';
const jump = '#sidebar button[data-action="nav-jump-studies"]';
const search = '#academy-study-filter';
const query = '#academy-study-filter-query';
const clear = '#academy-study-filter-clear';
const message = '#academy-study-filter-status';
const allLinks = '#field-study-nav a[href]';
const roomId = 'metric-pivot-deck';
const target = allLinks + '[href="./' + roomId + '.html"]';
const destination = roomId + '.html';
const chineseRoom = './crossfade-power-deck.html';
const uncommon = 'zzzz-no-room-7837';
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico':'image/x-icon',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

async function getRoot() {
  assert.ok(!(compare && built), 'baseline and static artifact selection are mutually exclusive');
  if (!compare) return { dir: await realpath(built ? process.env.QA_STATIC_DIR : root) };
  const tree = spawnSync('git', ['rev-parse', pinned + '^{tree}'], { cwd: root, encoding: 'utf8' });
  assert.equal(tree.status, 0, tree.stderr);
  assert.equal(tree.stdout.trim(), pinnedTree, 'immutable baseline tree');
  const tmp = await mkdtemp(resolve(tmpdir(), 'academy-study-filter-m370-'));
  try {
    const archive = spawnSync('git', ['archive', pinned], { cwd: root, maxBuffer: 72 * 1024 * 1024 });
    assert.equal(archive.status, 0, String(archive.stderr));
    const unpack = spawnSync('tar', ['-xf', '-', '-C', tmp], { input: archive.stdout });
    assert.equal(unpack.status, 0, String(unpack.stderr));
    return { dir: await realpath(tmp), temp: tmp };
  } catch (error) { await rm(tmp, { recursive: true, force: true }); throw error; }
}

async function localServer(dir) {
  const server = createServer(async (req, res) => {
    try {
      if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = await realpath(resolve(dir, path === '/' ? 'index.html' : '.' + path));
      if (!file.startsWith(dir + sep)) return res.writeHead(404).end();
      const s = await stat(file);
      if (!s.isFile()) return res.writeHead(404).end();
      res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream',
        'content-length': s.size, 'cache-control': 'no-store' });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).on('error', error => res.destroy(error)).pipe(res);
    } catch { res.writeHead(404).end(); }
  });
  const port = Number(process.env.QA_PORT || 0);
  assert.ok(Number.isInteger(port) && port >= 0 && port <= 65535);
  await new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', ok));
  return { addr: 'http://127.0.0.1:' + server.address().port + '/',
    stop: () => new Promise((ok, no) => server.close(e => e ? no(e) : ok())) };
}
function observe() {
  const p = window.studyFilterQA = { documentId:crypto.randomUUID(), keys: [], input: [], touch: [], sounds: 0, starts: 0, storage: 0, hash: 0 };
  for (const name of ['AudioContext','webkitAudioContext']) {
    const Base = window[name];
    if (Base) window[name] = class extends Base {
      constructor(...args) { super(...args); p.sounds++; }
    };
  }
  for (const name of ['AudioScheduledSourceNode','AudioBufferSourceNode','OscillatorNode','ConstantSourceNode']) {
    const proto = window[name]?.prototype;
    if (!proto || !Object.hasOwn(proto, 'start')) continue;
    const f = proto.start;
    proto.start = function(...args) { p.starts++; return f.apply(this, args); };
  }
  for (const name of ['setItem','removeItem','clear']) {
    const f = Storage.prototype[name];
    Storage.prototype[name] = function(...args) { p.storage++; return f.apply(this, args); };
  }
  addEventListener('hashchange', () => { p.hash++; });
  addEventListener('keydown', e => p.keys.push([e.key,e.isTrusted,e.target.id,e.target.getAttribute('href'),e.repeat]), true);
  addEventListener('input', e => p.input.push([e.isTrusted,e.target.id,e.isComposing]), true);
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') p.touch.push([e.isTrusted,e.target.closest('button,a,input')?.id ?? null,e.target.closest('a')?.getAttribute('href') ?? null]);
  }, true);
}
async function start(browser, addr, width, touch = false) {
  const context = await browser.newContext({ viewport: { width, height: 568 },
    hasTouch: touch, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const wrong = [], navigation = [];
    const documentRequests=[];
    page.on('pageerror', error => wrong.push('page: ' + error.message));
    page.on('response', e => { if (e.status() >= 400) wrong.push(e.status() + ' ' + e.url()); });
    page.on('framenavigated', e => { if (e === page.mainFrame()) navigation.push(e.url()); });
    page.on('request', request => {
      if (request.isNavigationRequest() && request.resourceType()==='document' &&
          request.frame()===page.mainFrame()) documentRequests.push(request.url());
    });
    await context.route('**/*', route => {
      const req = route.request();
      if (req.url().startsWith(addr) && ['GET','HEAD'].includes(req.method())) return route.continue();
      wrong.push('outside/non-read: ' + req.method() + ' ' + req.url()); return route.abort();
    });
    await page.addInitScript(observe);
    assert.equal((await page.goto(addr)).status(), 200);
    await page.locator(target).waitFor({ state: 'attached' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, 'page overflows viewport');
    const documents={requestUrls:documentRequests,initial:await documentEvidence(page)};
    return { context, page, wrong, navigation, documents };
  } catch (error) { await context.close(); throw error; }
}
async function documentEvidence(page) {
  return page.evaluate(() => ({
    id:window.studyFilterQA.documentId, href:location.href, length:history.length,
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

const locator = (page, selector) => page.locator(selector);
const hit = (page, selection) => page.evaluate(s => document.activeElement?.matches(s), selection);
const here = (page, selection) => page.waitForFunction(s => document.activeElement?.matches(s), selection);
const hrefs = (page, visible = false) => locator(page, allLinks).evaluateAll((items, visibleOnly) =>
  items.filter(n => !visibleOnly || (n.getClientRects().length && !n.closest('[hidden]'))).map(n => n.getAttribute('href')), visible);
function expectTrustedTabKeys(keys, count, when) {
  const tabs = keys.filter(k => k[0] === 'Tab');
  assert.equal(tabs.length,count,when);
  assert.ok(tabs.every(t => t[1]), 'non-native traversal ' + when);
}
async function drawer(page, open) {
  const actual = await page.evaluate(([opener]) => ({
    expanded: document.querySelector(opener).getAttribute('aria-expanded'),
    modal: document.querySelector('#sidebar').getAttribute('aria-modal'),
    disabled: document.querySelector('#sidebar').inert,
    behind: document.querySelector('#main-view').inert,
  }), [opener]);
  assert.deepEqual(actual, { expanded:String(open), modal:open?'true':null, disabled:!open, behind:open });
}
async function openByKeyboard(page) {
  await page.keyboard.press('Tab'); await here(page, '.skip-link');
  await page.keyboard.press('Tab'); await here(page, opener);
  await page.keyboard.press('Enter'); await drawer(page, true); await here(page, close);
}
async function tabsTo(page, selector, max) {
  for (let count = 1; count <= max; count++) {
    await page.keyboard.press('Tab');
    if (await hit(page,selector)) return count;
    assert.ok(await hit(page,'#sidebar *'), 'Tab left sidebar before ' + selector + ' at ' + count);
  }
  throw Error('Tab ceiling reached before ' + selector);
}
async function visibleFocus(page, selector, minHeight = 28) {
  const until = Date.now() + 900;
  let x;
  do {
    x = await page.evaluate(sel => {
      const n = document.activeElement, b = n?.getBoundingClientRect(), style = n && getComputedStyle(n);
      const clip = n?.closest('.navigation')?.getBoundingClientRect();
      const at = b && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return { active: !!n?.matches(sel), selector: n?.id || n?.getAttribute('href') || n?.tagName,
        keyboard: n?.matches(':focus-visible'), outline: style?.outlineStyle, owl: parseFloat(style?.outlineWidth),
        rect: b && [b.x,b.y,b.width,b.height],
        visible: !!(at && n.contains(at)) && (!clip || (b.top>=clip.top-1 && b.bottom<=clip.bottom+1)),
      };
    }, selector);
    if (!x.active || x.visible) break;
    await new Promise(ok => setTimeout(ok, 22));
  } while (Date.now() < until);
  assert.ok(x.active && x.visible && x.keyboard && x.outline !== 'none' && x.owl >= 2 && x.rect[2] >= 44 && x.rect[3] >= minHeight,
    selector + ' does not have visible native focus/outline/target ' + JSON.stringify(x));
}
async function baseline(browser, addr, order, width) {
  const {page,context,wrong,navigation} = await start(browser,addr,width);
  try {
    assert.equal(await locator(page,query).count(),0);
    await openByKeyboard(page);
    assert.deepEqual(await hrefs(page),order);
    const key0 = await page.evaluate(() => studyFilterQA.keys.length);
    const direct = await tabsTo(page,target,order.length+20);
    expectTrustedTabKeys(await page.evaluate(o => studyFilterQA.keys.slice(o),key0),direct,'baseline direct');
    assert.equal(page.url(),addr);
    await page.keyboard.press('Escape'); await drawer(page,false); await here(page,opener);
    await page.keyboard.press('Enter'); await drawer(page,true); await here(page,close);
    const key1 = await page.evaluate(() => studyFilterQA.keys.length);
    const leap = await tabsTo(page,jump,8);
    await page.keyboard.press('Enter'); await here(page,allLinks + '[href="' + order[0] + '"]');
    const afterLeap = await tabsTo(page,target,order.length);
    const leapKeys = await page.evaluate(o => studyFilterQA.keys.slice(o),key1);
    expectTrustedTabKeys(leapKeys,leap+afterLeap,'baseline existing jump');
    assert.equal(leapKeys.filter(k => k[0] === 'Enter' && k[1]).length,1);
    assert.deepEqual(navigation,[addr]); assert.deepEqual(wrong,[]);
    return { width, from:'focused Close', direct:{tabs:direct}, existingJump:{tabs:leap+afterLeap,enter:1}, roomAnchor:destination,
      typedCharacters:0, noNavigationWhileLocating:true };
  } finally { await context.close(); }
}
async function getSnapshot(page) {
  return page.evaluate(() => ({
    urls: history.length, stored: studyFilterQA.storage,
    started: studyFilterQA.starts, contexts: studyFilterQA.sounds, hash: studyFilterQA.hash,
    originState: Object.fromEntries(Object.keys(localStorage).sort().map(k => [k,localStorage.getItem(k)])),
  }));
}
async function fill(page, value) {
  await locator(page,query).fill(value);
  await page.waitForFunction(v => document.querySelector('#academy-study-filter-query')?.value === v,value);
}
async function confirmVisible(page, expected) {
  await page.waitForFunction(([selector, items]) => JSON.stringify([...document.querySelectorAll(selector)]
    .filter(n => n.getClientRects().length && !n.closest('[hidden]')).map(n => n.getAttribute('href'))) === JSON.stringify(items),
  [allLinks,expected]);
}
async function keyboard(browser,addr,order,width) {
  const {page,context,wrong,navigation,documents} = await start(browser,addr,width);
  const mobile = width < 700;
  const goal = './' + destination;
  try {
    if (mobile) await openByKeyboard(page);
    assert.deepEqual(await hrefs(page),order);
    assert.deepEqual(await hrefs(page,true),order);
    assert.equal(await locator(page,search).count(),1);
    const inspection = await page.evaluate(([selector,roomGroups]) => {
      const input = document.querySelector(selector), form = input?.closest('#academy-study-filter');
      const group = document.querySelector(roomGroups), labs = [...document.querySelectorAll('#sidebar h2')].find(n=>n.textContent==='LEARNING LABS');
      return { native:input.type, labelled:!!(input.getAttribute('aria-label') || input.labels?.length),
        before:!!(form.compareDocumentPosition(group)&Node.DOCUMENT_POSITION_FOLLOWING),
        followsLabs:!!(labs.compareDocumentPosition(form)&Node.DOCUMENT_POSITION_FOLLOWING) };
    },[query,'#field-study-nav']);
    assert.deepEqual(inspection,{native:'search',labelled:true,before:true,followsLabs:true});
    const initials = await getSnapshot(page);
    const key0 = await page.evaluate(() => studyFilterQA.keys.length);
    const preInput = mobile ? await tabsTo(page,query,25) : 0;
    if (!mobile) await locator(page,query).focus(); // desktop targeted focus, no Tab-count claim
    if (mobile) await visibleFocus(page,query,44);
    expectTrustedTabKeys(await page.evaluate(o => studyFilterQA.keys.slice(o),key0),preInput,'candidate research keyboard route');

    const nativeQuery = 'metric-pivot-deck';
    await page.keyboard.type(nativeQuery);
    assert.equal(await locator(page,query).inputValue(),nativeQuery);
    await confirmVisible(page,[goal]);
    assert.deepEqual(await hrefs(page),order,'search must retain and not duplicate native links');
    assert.equal(await locator(page,target).getAttribute('data-study-id'),roomId);
    assert.match((await locator(page,message).textContent()).trim(),/^1 of [0-9]+ field studies$/,'single result status disagrees with visible routes');
    assert.equal(await locator(page,message).getAttribute('role'),'status');
    assert.deepEqual(await getSnapshot(page),initials);
    assert.equal(page.url(),addr,'typing or autocomplete opened a room');
    const key1 = await page.evaluate(() => studyFilterQA.keys.length);
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await here(page,query);
    assert.deepEqual(navigation,[addr],'held/repeated Enter must not activate');
    await page.keyboard.up('Enter');
    await visibleFocus(page,target);
    const heldKeys = await page.evaluate(o => studyFilterQA.keys.slice(o).map(e=>[e[0],e[1],e[4]]),key1);
    assert.deepEqual(heldKeys.map(k=>k.slice(0,2)),[['Enter',true],['Enter',true]]);
    assert.equal(heldKeys[0][2],false);
    assert.deepEqual(navigation,[addr],'first native Enter key cycle selected but did not activate');
    if (mobile) await drawer(page,true);
    await page.keyboard.press('Tab');
    assert.ok(await hit(page,'#sidebar *'));
    assert.ok(await page.evaluate(s => !document.activeElement.matches(s) || !document.activeElement.closest('[hidden]'),allLinks),
      'a hidden catalogue link remained a native Tab stop');
    await page.keyboard.press('Shift+Tab'); await here(page,target);
    assert.deepEqual(await getSnapshot(page),initials);

    // Result focus doesn't erase the query; Escape still obeys the existing drawer contract.
    if (mobile) {
      await page.keyboard.press('Escape'); await drawer(page,false); await here(page,opener);
      await page.keyboard.press('Enter'); await drawer(page,true); await here(page,close);
      assert.equal(await locator(page,query).inputValue(),nativeQuery);
      await confirmVisible(page,[goal]);
    }
    await fill(page,uncommon);
    await confirmVisible(page,[]);
    assert.ok((await locator(page,message).textContent()).trim(),'no-match announcement empty');
    await page.keyboard.press('Enter'); await here(page,query);
    await locator(page,jump).press('Enter'); await here(page,query);
    assert.deepEqual(navigation,[addr]);
    assert.equal(await locator(page,clear).isVisible(),true);
    assert.ok((await locator(page,clear).boundingBox()).height>=44,'clear touch target too short');
    await locator(page,clear).press('Enter'); await here(page,query);
    assert.equal(await locator(page,query).inputValue(),'');
    await confirmVisible(page,order);

    await fill(page,'ＨＡＲＰ');
    const harp = order.filter(href => /^\.\/harp-(?:pedal-banks|string-sweep)\.html$/.test(href));
    assert.equal(harp.length,2);
    await confirmVisible(page,harp);
    assert.deepEqual(await hrefs(page),order,'a multiple match changed manifest ordering');
    await fill(page,'节拍调制');
    await confirmVisible(page,[goal]);
    await fill(page,'交叉淡化');
    await confirmVisible(page,[chineseRoom]);
    // The application handler is driven with synthetic composition events so this
    // assertion is expressly not evidence about OS candidate-window behavior.
    await locator(page,query).evaluate(n => {
      n.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:''}));
      n.value='节拍换轨桥';
      n.dispatchEvent(new InputEvent('input',{bubbles:true,data:'节拍换轨桥',inputType:'insertCompositionText',isComposing:true}));
      n.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,isComposing:true}));
      n.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true,isComposing:true}));
    });
    await confirmVisible(page,[chineseRoom]);
    if(mobile) await drawer(page,true);
    await here(page,query);
    await locator(page,query).evaluate(n => {
      n.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'节拍换轨桥'}));
      n.dispatchEvent(new KeyboardEvent('keyup',{key:'Enter',bubbles:true,cancelable:true}));
    });
    await confirmVisible(page,[goal]); await here(page,query);
    assert.deepEqual(await getSnapshot(page),initials);
    const storageActivity = await page.evaluate(() => ({ trustedInput:studyFilterQA.input.filter(e=>e[0] && e[1]==='academy-study-filter-query').length,
      focus:document.activeElement.id }));
    assert.ok(storageActivity.trustedInput>=nativeQuery.length,JSON.stringify(storageActivity));
    await page.keyboard.press('Enter'); await visibleFocus(page,target);
    assert.deepEqual(await getSnapshot(page),initials);
    await enterNativeRoom(page,navigation,documents,addr,addr+destination,()=>page.keyboard.press('Enter'));
    assert.equal(new URL(page.url()).pathname,'/'+destination);
    assert.deepEqual(wrong,[]);
    assert.equal(context.pages().length,1);
    return { width, from:mobile?'focused Close':'targeted desktop focus', locatorSteps:{tabs:preInput,typedCharacters:nativeQuery.length,enter:1},
      activation:{enter:1,room:destination}, linksRestored:order.length, trustedInputEvents:storageActivity.trustedInput,
      noMatchStaysInInput:true, legacyJumpWithNoResultFocusesQuery:true, heldRepeatFlag:heldKeys[1][2], composition:'synthetic handler check', focusedResultsRemainedSilent:true };
  } finally { await context.close(); }
}
async function mobileTouch(browser,addr,order) {
  const {page,context,wrong,navigation,documents} = await start(browser,addr,390,true);
  try {
    await locator(page,opener).tap(); await drawer(page,true);
    await locator(page,query).tap(); await here(page,query);
    await fill(page,'交叉淡化');
    await confirmVisible(page,[chineseRoom]);
    await locator(page,clear).tap(); await here(page,query);
    await confirmVisible(page,order);
    await fill(page,'节拍换轨桥');
    await confirmVisible(page,['./'+destination]);
    assert.deepEqual(navigation,[addr]);
    const tap = await page.evaluate(() => studyFilterQA.touch);
    assert.ok(tap.some(([trusted,id]) => trusted && id==='academy-study-filter-query'),'missing real touch on search field');
    assert.ok(tap.some(([trusted,id]) => trusted && id==='academy-study-filter-clear'),'missing real touch on clear');
    await enterNativeRoom(page,navigation,documents,addr,addr+destination,()=>locator(page,target).tap());
    assert.deepEqual(wrong,[]);
    return { width:390,touch:true,entered:destination,clearedBeforeEntry:true };
  } finally { await context.close(); }
}
(async () => {
  assert.ok(['chromium','webkit'].includes(engine));
  const checkout = await getRoot();
  let server, browser;
  try {
    const manifest = (await import(pathToFileURL(resolve(checkout.dir,'src/field-studies.js')).href)).FIELD_STUDIES;
    const order = manifest.map(r => './' + r.file);
    assert.ok(order.includes('./'+destination));
    assert.equal(order.length,new Set(order).size);
    server = await localServer(checkout.dir);
    browser = await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
    const results = [], widths = compare ? [320,390] : [320,390,1366];
    for (const width of widths)
      results.push(await (compare ? baseline : keyboard)(browser,server.addr,order,width));
    if (!compare) results.push(await mobileTouch(browser,server.addr,order));
    console.log(JSON.stringify({engine,version:browser.version(),built,baseline:compare?pinned:null,catalogue:order.length,results}));
  } finally {
    try { await browser?.close(); } finally {
      try { await server?.stop(); } finally {
        if (checkout.temp) await rm(checkout.temp,{recursive:true,force:true});
      }
    }
  }
})().catch(e => { console.error(e); process.exitCode=1; });
