'use strict';

// M407: reproduce the Atlas → optional practice → Atlas route through trusted
// inputs and real same-origin anchors. No lesson code or model is imported.
const A = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const { once } = require('node:events');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const Type = { chromium, webkit }[engine];
A.ok(Type, 'Set QA_BROWSER to chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const repository = path.resolve(__dirname, '..');
const atlas = '/learning-atlas.html';
const room = '/masking-control.html';
const roomHash = '#masking-control';
const lessonHash = '#signal-decision';
const returnRoute = atlas + '?return-practice=signal-decision' + roomHash;
const atlasRoom = atlas + roomHash;
const launchRoute = room + lessonHash;
const keys = { search:'#atlas-search', bookmark:'#atlas-bookmark', room:'#atlas-room', jump:'#atlas-jump',
  enter:'#atlas-enter', panel:'#signal-decision', title:'#sd-title', returnLink:'#sd-atlas-return',
  fallback:'#sd-fallback', stage:'#mc-stage', optional:'#sd-toggle' };
const evidencePrefix = '__m407qa__';
const mime = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.woff2':'font/woff2',
};

async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || repository);
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/favicon.ico') return res.writeHead(204).end();
      if (req.method !== 'GET') return res.writeHead(405).end();
      const target = await realpath(path.resolve(root, '.' + pathname));
      if (!target.startsWith(root + path.sep)) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream',
        'Cache-Control': 'no-store' }).end(await readFile(target));
    } catch { res.writeHead(404).end(); }
  });
  const listening = once(server, 'listening');
  server.listen(port, '127.0.0.1');
  await listening;
  return { server, root, origin: 'http://127.0.0.1:' + server.address().port };
}

const q = (page, key) => page.locator(keys[key]);
const getUrl = page => {
  const { pathname, search, hash } = new URL(page.url());
  return pathname + search + hash;
};
const readStorage = page => page.evaluate(() => [localStorage, sessionStorage].map(storage =>
  Object.keys(storage).sort().map(key => [key, storage.getItem(key)])));
const eventsOf = (traces, kind) => traces.filter(event => event.kind === kind);
const area = async (element, key) => {
  const box = await element.boundingBox();
  A.ok(box && Math.min(box.width,box.height) >= 44, key + ' target <44 CSS px: ' + JSON.stringify(box));
  return Math.min(box.width,box.height);
};
const fit = async page => {
  const sizes = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth]);
  A.deepEqual(sizes,[320,320],'Document exceeds 320px width');
};
const untilFocus = async (page, selector) => {
  try {
    await page.waitForFunction(s => document.activeElement?.matches(s) === true, selector);
  } catch (error) {
    const active=await page.evaluate(() => ({
      id:document.activeElement?.id, name:document.activeElement?.localName,
      route:location.pathname+location.search+location.hash, documentFocus:document.hasFocus(),
    })).catch(() => ({}));
    throw Error('Focus did not reach '+selector+': '+JSON.stringify(active),{cause:error});
  }
};
async function headingInView(page, key, name) {
  await untilFocus(page,keys[key]);
  const h = q(page,key);
  A.equal(await h.evaluate(el => el.tagName),'H2');
  A.equal(await h.getAttribute('tabindex'),'-1');
  A.equal((await h.innerText()).trim(),name);
  await page.waitForFunction(s => {
    const el = document.querySelector(s), box = el.getBoundingClientRect();
    return box.top >= -1 && box.bottom <= innerHeight + 1 && box.width > 0 && box.height > 0;
  },keys[key]);
}

async function tabTo(page, element, max=25) {
  A.ok(await element.isVisible(),'Cannot tab to a hidden target');
  for(let n=0;n<=max;n++) {
    if(await element.evaluate(el => el === document.activeElement)) return n;
    if(n<max) await page.keyboard.press('Tab');
  }
  throw Error('Not reachable in tab order: ' + element + '; active=' + await page.evaluate(() => document.activeElement?.outerHTML.slice(0,220)));
}

async function setup(browser, origin) {
  const context = await browser.newContext({viewport:{width:320,height:720}, reducedMotion:'reduce',
    forcedColors:'active', serviceWorkers:'block'});
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    const traces = [], nav = [];
    const observed = { errors:[], console:[], http:[], media:[], external:[] };
    page.on('pageerror', error => observed.errors.push(error.message));
    page.on('console', message => {
      const line = message.text();
      if (line.startsWith(evidencePrefix)) {
        traces.push(JSON.parse(line.slice(evidencePrefix.length)));
      } else if (message.type() === 'error') observed.console.push(line);
    });
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.origin !== origin || request.method() !== 'GET')
        observed.external.push([request.method(),request.url()]);
      if (request.isNavigationRequest() && url.origin === origin) nav.push(url.pathname+url.search);
      if (request.resourceType() === 'media' || /\.(flac|wav|mp3|ogg|mp4|webm|m4a|aac)$/i.test(url.pathname))
        observed.media.push(request.url());
    });
    page.on('response', response => {
      if (response.status() >= 400) observed.http.push([response.status(),response.url()]);
    });
    await context.route('**/*', route => {
      const request = route.request();
      return new URL(request.url()).origin === origin && request.method() === 'GET' ? route.continue() : route.abort();
    });
    await page.addInitScript(prefix => {
      const trace = (kind, args={}) => console.debug(prefix+JSON.stringify({kind,route:location.pathname+location.search+location.hash,...args}));
      const target = el => el?.dataset?.atlasAttachment || el?.dataset?.preview || el?.id || el?.localName || null;
      addEventListener('keydown', e => {
        if (e.isTrusted && (e.key==='Enter'||e.key==='Tab')) trace('key',{key:e.key,target:target(e.target)});
      }, true);
      addEventListener('input', e => {
        if (e.isTrusted && e.target?.id==='atlas-search') trace('searchInput',{query:e.target.value});
      }, true);
      addEventListener('click', e => {
        if (e.isTrusted) trace('click',{target:target(e.target.closest?.('a,button,summary')??e.target)});
      }, true);

      HTMLCanvasElement.prototype.getContext = () => null;
      for (const method of ['setItem','removeItem','clear']) {
        const original = Storage.prototype[method];
        Storage.prototype[method] = function (...args) {
          const result = original.apply(this,args);
          trace('storage',{store:this===localStorage?'local':'session',method,key:args[0]??null});
          return result;
        };
      }
      for(const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']) {
        const ctor = globalThis[name];
        if (typeof ctor === 'function') globalThis[name] = new Proxy(ctor,{
          construct(C,args) { trace('audio',{name}); return Reflect.construct(C,args); }
        });
      }
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...args) { trace('audio',{name:'media.play'});return play.apply(this,args); };
      const media = navigator.mediaDevices;
      if (media && typeof media.getUserMedia === 'function') {
        const original = media.getUserMedia.bind(media);
        media.getUserMedia = (...args) => { trace('microphone'); return original(...args); };
      }
    },evidencePrefix);
    return {context,page,traces,nav,observed};
  } catch(error) { await context.close(); throw error; }
}

async function blankLesson(page, origin, fragment) {
  // These are fresh-landings checks, not same-document hash mutation of a
  // disclosure deliberately left open by the user.
  await page.goto('about:blank');
  A.equal((await page.goto(origin+room+fragment)).status(),200);
  await page.waitForFunction(() => document.querySelector('#mc-stage')?.dataset.ready === 'true');
  A.equal(await q(page,'stage').getAttribute('data-case'),'guide');
  A.ok(await q(page,'stage').isVisible());
  A.ok(await q(page,'optional').isVisible());
  A.equal(await q(page,'panel').evaluate(el => el.open),false);
  A.ok(await q(page,'title').isHidden());
  A.notEqual(await page.evaluate(() => document.activeElement?.id),'sd-title');
  A.equal(getUrl(page),room+fragment);
  await fit(page);
}

async function main() {
  const {server,root,origin} = await host();
  let browser, context;
  try {
    browser = await Type.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const setupResult = await setup(browser,origin);
    ({context} = setupResult);
    const {page,traces,nav,observed} = setupResult;

    A.equal((await page.goto(origin+atlas+'#concert-hall')).status(),200);
    await page.locator('.atlas-canvas[data-atlas-renderer="unavailable"] + .atlas-fallback').waitFor();
    A.equal(await q(page,'jump').inputValue(),'concert-hall');
    const blank = await readStorage(page);
    // Positive control: a genuine bookmark handles storage through the exact
    // app path, not a fabricated seed. Follow the new links with that existing
    // record in place and reject all additional writes/churn, even if data
    // were to be emitted and then restored before comparing snapshots.
    await q(page,'bookmark').focus();
    await page.keyboard.press('Enter');
    A.equal(await q(page,'bookmark').getAttribute('aria-pressed'),'true');
    const seeded = await readStorage(page);
    A.notDeepEqual(seeded,blank);
    A.equal(eventsOf(traces,'storage').length,1,'Bookmark positive control did not emit exactly one write');
    A.equal(eventsOf(traces,'storage')[0].key,'overtone-atlas-v1');
    const writeBoundary = traces.length;

    const search = q(page,'search');
    const exactQuery = '信号判决台';
    await search.focus();
    await page.keyboard.insertText(exactQuery);
    const previews = page.locator('#atlas-search-results [data-search-preview]');
    A.equal(await previews.count(),1,'Exact annex name should resolve to one parent room');
    A.equal(await previews.first().getAttribute('data-preview'),'masking-control');
    const searchTabs = await tabTo(page,previews.first(),9);
    A.ok(searchTabs>0);
    await page.keyboard.press('Enter');
    await headingInView(page,'room','掩蔽控制舱');
    A.equal(getUrl(page),atlasRoom);
    A.equal(await q(page,'enter').getAttribute('href'),room);
    A.equal(await page.locator('#atlas-record').innerText(),'未从图谱打开 · 未自记排练');
    A.deepEqual(await readStorage(page),seeded);
    A.ok(eventsOf(traces,'searchInput').some(e => e.query===exactQuery),'Missing trusted search input');

    const launch = page.locator('#atlas-attached-list [data-atlas-attachment="signal-decision"]');
    A.equal(await launch.getAttribute('href'),launchRoute);
    A.equal(await launch.getAttribute('data-atlas-open-direct'),'true');
    A.equal(await launch.getAttribute('data-open'),null,'Optional link could grant a visit');
    A.equal(await launch.getAttribute('data-preview'),null,'Optional link should be a real navigation');
    A.equal(await launch.getAttribute('aria-label'),'打开选练：信号判决台');
    const minLaunchPx=await area(launch,'Atlas optional link');
    await fit(page);
    const launchTabs = await tabTo(page,launch,20);
    A.ok(launchTabs>0);
    await page.keyboard.press('Enter');
    await page.waitForURL(origin+launchRoute);

    A.equal(await q(page,'panel').evaluate(el => el.open),true);
    await headingInView(page,'title','信号判决台');
    await q(page,'fallback').waitFor({state:'visible'});
    A.equal(await page.locator('#sd-rail').getAttribute('data-renderer'),'fallback');
    A.ok(await page.locator('#sd-canvas').isHidden());
    A.ok(await page.locator('#sd-check').isDisabled());
    A.ok(await page.locator('#sd-result').isHidden());
    A.equal(await q(page,'stage').getAttribute('data-case'),'guide');
    A.deepEqual(await readStorage(page),seeded);
    await fit(page);

    const returnLink = q(page,'returnLink');
    A.equal(await returnLink.getAttribute('href'),returnRoute);
    A.ok(/图谱/.test(await returnLink.innerText()),'Return anchor does not name Atlas');
    const minReturnPx = await area(returnLink,'optional practice return');
    const returnTabs = await tabTo(page,returnLink,25);
    A.ok(returnTabs>0);
    await page.keyboard.press('Enter');
    await page.waitForURL(origin+atlasRoom);
    await headingInView(page,'room','掩蔽控制舱');
    A.equal(getUrl(page),atlasRoom,'Return marker should be cleaned');
    A.ok(nav.includes(atlas+'?return-practice=signal-decision'),'Native return did not load the explicit handoff URL');
    A.equal(await q(page,'jump').inputValue(),'masking-control');
    A.equal(await page.locator('#atlas-record').innerText(),'未从图谱打开 · 未自记排练');
    A.ok(await page.locator('#atlas-bookmarks a[href="/concert-hall.html"]').isVisible(),'Existing bookmark was lost');
    A.deepEqual(await readStorage(page),seeded);

    // Genuine browser history navigation, without guessing how pages were cached.
    await page.goBack();
    await page.waitForURL(origin+launchRoute);
    await page.waitForFunction(() => document.querySelector('#signal-decision')?.open === true);
    A.deepEqual(await readStorage(page),seeded);
    await page.goForward();
    await page.waitForURL(origin+atlasRoom);
    A.equal(await q(page,'jump').inputValue(),'masking-control');
    A.deepEqual(await readStorage(page),seeded);

    for (const fragment of ['', '#signal-decision-unregistered']) {
      await blankLesson(page,origin,fragment);
      A.deepEqual(await readStorage(page),seeded);
    }
    // Consume only the supported marker; unrelated data must survive exactly
    // as a URL parameter and may not cause a second focus transfer.
    const withQuery=atlas+'?source=quiet%2Breview&return-practice=signal-decision'+roomHash;
    const keptQuery=atlas+'?source=quiet%2Breview'+roomHash;
    A.equal((await page.goto(origin+withQuery)).status(),200);
    await page.waitForURL(origin+keptQuery);
    await headingInView(page,'room','掩蔽控制舱');
    A.equal(getUrl(page),keptQuery);
    A.deepEqual(await readStorage(page),seeded);

    // Unknown or duplicate markers and ordinary room fragments must not
    // impersonate the explicit return; a matching marker on the wrong room
    // cannot steal focus, either.
    for (const [target,expected] of [
      [atlasRoom,'masking-control'],
      [atlas+'?return-practice=unregistered'+roomHash,'masking-control'],
      [atlas+'?return-practice=signal-decision&return-practice=signal-decision'+roomHash,'masking-control'],
      [atlas+'?return-practice=signal-decision#concert-hall','concert-hall'],
    ]) {
      await page.goto('about:blank');
      A.equal((await page.goto(origin+target)).status(),200);
      await page.waitForFunction(expected => document.querySelector('#atlas-jump')?.value === expected,expected);
      A.notEqual(await page.evaluate(() => document.activeElement?.id),'atlas-room',
        'Ordinary/invalid Atlas visit unexpectedly took over focus: '+target);
      A.deepEqual(await readStorage(page),seeded);
    }

    const legacyRoom='/foreground-reduction-desk.html';
    const legacyRoute=legacyRoom+'#nvl-open';
    await page.goto(origin+atlas+'#foreground-reduction-desk');
    A.equal(await q(page,'jump').inputValue(),'foreground-reduction-desk');
    const legacy = page.locator('#atlas-attached-list [data-atlas-attachment="nvl-open"]');
    A.equal(await legacy.getAttribute('href'),legacyRoute);
    A.equal(await legacy.getAttribute('data-atlas-open-direct'),null);
    A.equal(await legacy.getAttribute('data-open'),null);
    A.equal(await legacy.getAttribute('aria-label'),'定位到声部层级连线台的入口');
    const minLegacyPx=await area(legacy,'legacy launcher link');
    await q(page,'room').focus();
    const legacyTabs = await tabTo(page,legacy,20);
    A.ok(legacyTabs>0);
    await page.keyboard.press('Enter');
    await page.waitForURL(origin+legacyRoute);
    A.equal(await page.locator(':target').getAttribute('id'),'nvl-open');
    A.equal(await page.locator('#nvl-open').getAttribute('aria-expanded'),'false');
    A.ok(await page.locator('#nvl-root').isHidden(),'Legacy launcher unexpectedly opened its optional content');
    await fit(page);
    A.deepEqual(await readStorage(page),seeded);

    A.deepEqual(eventsOf(traces.slice(writeBoundary),'storage'),[]);
    A.deepEqual(eventsOf(traces,'audio'),[]);
    A.deepEqual(eventsOf(traces,'microphone'),[]);
    const enter=eventsOf(traces,'key').filter(e=>e.key==='Enter').map(e=>e.target);
    const nativeTabs=eventsOf(traces,'key').filter(e=>e.key==='Tab').length;
    for(const name of ['atlas-bookmark','masking-control','signal-decision','sd-atlas-return','nvl-open'])
      A.ok(enter.includes(name),'No trusted Enter on '+name);
    A.equal(nativeTabs,searchTabs+launchTabs+returnTabs+legacyTabs);
    A.deepEqual(observed,{errors:[],console:[],http:[],media:[],external:[]});

    console.log(JSON.stringify({engine,version:browser.version(),viewport:320,serve:root===repository?'source':'static',
      exactQuery,opened:'#sd-title',returned:'#atlas-room',returnMarkerCleaned:true,noCanvas:true,nativeHistory:true,
      optionalNoGrade:true,legacyLauncherOnly:true,storagePositiveControl:true,storageWritesAfterSeed:0,
      audioContextsOrPlays:0,trustedEnter:enter.length,nativeTabs,minLinkPx:Math.min(minLaunchPx,minReturnPx,minLegacyPx),
      routes:{optional:launchRoute,returnRequest:returnRoute,returned:atlasRoom,legacy:legacyRoute},
      closedOnDefaultAndInvalid:[room,room+'#signal-decision-unregistered'],otherQueryPreserved:true,ordinaryAndInvalidReturnUnfocused:4,observed,
      scope:'Linux native keyboard/browser navigation; not assistive technology, hardware, history cache, or learner evidence'}));
  } finally {
    await context?.close(); await browser?.close();
    if(server.listening) await new Promise((res,rej)=>server.close(error=>error?rej(error):res()));
  }
}
main().catch(error=>{ console.error(error);process.exitCode=1; });
