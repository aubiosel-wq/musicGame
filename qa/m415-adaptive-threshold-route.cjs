'use strict';

// Native browser evidence for the optional *silent* risk-route preview.
// Scoring and route states below are independent of the production model.
const A = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const engines = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
A.ok(['chromium', 'webkit'].includes(engine), 'Set QA_BROWSER=chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const root = path.resolve(__dirname, '..');
const room = '/adaptive-score.html';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2'
};
const guides = {
  guide: {
    risk: [30,48,51,49,53,48,60,55,52,47,40,52,65,54,46,33],
    singleAt: 50, pair: [40,60], wrongPair: [50,60], moved: [6,10,12,15],
    points: [8,11], sameRisk: 52, probeStates: ['tense','calm'],
    boundary: [6,10]
  },
  transfer: {
    risk: [24,57,61,62,59,72,66,63,62,53,30,61,63,74,67,47,24],
    singleAt: 60, pair: [30,70], wrongPair: [45,60], moved: [5,10,13,16],
    points: [3,8], sameRisk: 62, probeStates: ['calm','tense'],
    boundary: [5,10]
  }
};
const statesFromChanges = (length, changes) => {
  let tense = false;
  return Array.from({ length }, (_, index) => {
    if (changes.includes(index)) tense = !tense;
    return tense ? 'tense' : 'calm';
  });
};

async function serve() {
  const dir = await realpath(process.env.QA_STATIC_DIR || root);
  const server = createServer(async (req, res) => {
    try {
      if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') return res.writeHead(204).end();
      const file = await realpath(path.resolve(dir, '.' + urlPath));
      if (!file.startsWith(dir + path.sep)) return res.writeHead(404).end();
      const bytes = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
        'Content-Length': bytes.length, 'Cache-Control': 'no-store' }).end(req.method === 'HEAD' ? undefined : bytes);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  });
  await new Promise((yes,no) => server.once('error', no).listen(port, '127.0.0.1', yes));
  return { server, dir, origin: 'http://127.0.0.1:' + server.address().port };
}

function instrument(noCanvas) {
  const q = window.__athQA = { touch: [], enter: [], audio: [], play: [], writes: [], history: [] };
  if (noCanvas) HTMLCanvasElement.prototype.getContext = () => null;
  const id = event => event.target?.closest('[id]')?.id ?? null;
  document.addEventListener('touchstart', event => {
    if (event.isTrusted) q.touch.push(id(event));
  }, { capture: true, passive: true });
  document.addEventListener('keydown', event => {
    if (event.isTrusted && event.key === 'Enter') q.enter.push(id(event));
  }, true);
  document.addEventListener('play', event => q.play.push(id(event)), true);
  for (const key of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']) {
    const Ctor = window[key];
    if (typeof Ctor === 'function') window[key] = new Proxy(Ctor, {
      construct(target, args, newTarget) {
        q.audio.push(key);
        return Reflect.construct(target, args, newTarget);
      }
    });
  }
  for (const name of ['setItem','removeItem','clear']) {
    const f = Storage.prototype[name];
    Storage.prototype[name] = function (...args) { q.writes.push(name); return f.apply(this,args); };
  }
  for (const name of ['replaceState','pushState']) {
    const f = History.prototype[name];
    History.prototype[name] = function (...args) { q.history.push(name); return f.apply(this,args); };
  }
}

async function fresh(browser, origin, noCanvas, obs) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 },
    reducedMotion: 'reduce', hasTouch: !noCanvas,
    forcedColors: noCanvas ? 'active' : 'none', serviceWorkers: 'block'
  });
  try {
    const p = await context.newPage();
    p.setDefaultTimeout(7200);
    p.on('pageerror', e => obs.errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') obs.errors.push(m.text()); });
    p.on('response', r => { if (r.status() >= 400) obs.http.push([r.status(),r.url()]); });
    await p.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      const same = url.origin === origin, method = ['GET','HEAD'].includes(req.method());
      if (!same) obs.external.push([req.method(),req.url()]);
      if (!method) obs.methods.push([req.method(),req.url()]);
      if (req.resourceType() === 'media' || /\.(wav|flac|ogg|mp3|mp4|webm)$/i.test(url.pathname)) obs.media.push(req.url());
      return same && method ? route.continue() : route.abort();
    });
    await p.addInitScript(instrument, noCanvas);
    A.equal((await p.goto(origin + room))?.status(), 200);
    await p.locator('#as-zones button').first().waitFor();
    return { context, p };
  } catch (error) { await context.close(); throw error; }
}

const annex = p => p.locator('#m415');
const ath = (p, key) => p.locator('#ath-' + key);
const stepButton = (p, index) => ath(p,'steps').locator('[data-ath-step="' + index + '"]');
const summary = p => annex(p).locator(':scope > summary');
const activate = (control, input) => input === 'touch' ? control.tap() : control.press('Enter');
const pressedCase = id => id === 'guide' ? 'transfer' : 'guide';

async function originalSnapshot(p) {
  return p.evaluate(() => {
    const el = id => document.getElementById(id);
    return {
      fields: ['as-clock','as-zones','as-sounding','as-status','as-log'].map(id => el(id).textContent.trim()),
      modes: [el('as-mode').value, el('as-fade').value, el('as-mute').checked],
      policy: Array.from(el('as-matrix').querySelectorAll('input,select'), x => [x.value, x.checked ?? null]),
      asTabs: Array.from(document.querySelectorAll('.as-sessions [data-case]'),
        x => [x.dataset.case, x.disabled, x.getAttribute('aria-pressed')]),
      turn: [el('as-start').disabled, el('as-submit').disabled, el('as-feedback').hidden],
      url: location.pathname + location.search + location.hash
    };
  });
}

async function effectsAbsent(p) {
  const q = await p.evaluate(() => ({
    audio: __athQA.audio, play: __athQA.play, writes: __athQA.writes, history: __athQA.history,
    stores: [localStorage.length, sessionStorage.length]
  }));
  A.deepEqual(q, { audio:[],play:[],writes:[],history:[],stores:[0,0] });
}
async function fits(p) {
  const screens = await p.evaluate(() => [innerWidth,innerHeight,document.documentElement.scrollWidth]);
  A.deepEqual(screens, [320,568,320], 'narrow mobile must not overflow');
  const boxes = await annex(p).locator('summary,button,select').evaluateAll(nodes =>
    nodes.filter(e => e.getClientRects().length).map(e => {
      const r = e.getBoundingClientRect(); return [e.id || e.dataset.athStep || e.textContent.trim(), r.width, r.height, r.left, r.right];
    }));
  A.ok(boxes.length >= 20, 'control inventory incomplete');
  for (const box of boxes) A.ok(box[1] >= 43.99 && box[2] >= 43.99 && box[3] >= -.01 && box[4] <= 320.01,
    'touch target is undersized or clipped: ' + JSON.stringify(box));
  return Math.min(...boxes.map(([,w,h]) => Math.min(w,h)));
}
async function trueTab(p, from, to) {
  await from.focus();
  for (let n=1;n<=20;n++) {
    await p.keyboard.press('Tab');
    if (await to.evaluate(e => document.activeElement === e)) {
      const focus = await to.evaluate(e => [getComputedStyle(e).outlineStyle,parseFloat(getComputedStyle(e).outlineWidth)]);
      A.ok(focus[0] !== 'none' && focus[1] >= 2, 'keyboard focus needs visible ink: ' + focus);
      return n;
    }
  }
  A.fail('no forward Tab path into the annex');
}

async function readCurrent(p, risk, singleAt, index, band=null) {
  const d = await ath(p,'current').evaluate(e => ({ ...e.dataset }));
  A.equal(Number(d.step),index,'active step');
  A.equal(Number(d.risk),risk[index],'authored risk');
  A.equal(d.single,risk[index] >= singleAt ? 'tense' : 'calm','single-threshold state');
  if (band === null) A.equal(d.band,undefined,'two-gate state leaked before a valid comparison');
  else A.equal(d.band,band,'two-gate reading at frame ' + index);
  A.equal(await stepButton(p,index).getAttribute('aria-pressed'),'true');
}
async function draft(p, [low,high], [first,second]) {
  const d = await ath(p,'draft').evaluate(e => ({ ...e.dataset }));
  A.deepEqual([d.exitLow,d.enterHigh,d.first,d.second],[low,high,first,second].map(String),'checked draft summary');
}
async function noReceipt(p) {
  A.ok(await ath(p,'feedback').isHidden(),'feedback leaked before explicit compare');
  A.equal(await ath(p,'feedback').getAttribute('data-passed'),null);
  A.ok(await ath(p,'result-trace').isHidden(),'result trace leaked before explicit compare');
  A.equal(await ath(p,'current').getAttribute('data-band'),null);
}
async function cold(p) {
  await draft(p,['',''],['','']);
  A.ok(await ath(p,'check').isDisabled());
  await noReceipt(p);
}
async function setPair(p, [low,high]) {
  await ath(p,'exit').selectOption(String(low));
  await ath(p,'enter').selectOption(String(high));
}
async function setPredictions(p, [first,second]) {
  await ath(p,'predict-a').selectOption(first);
  await ath(p,'predict-b').selectOption(second);
}
async function result(p, input, checks, valid) {
  A.ok(await ath(p,'check').isEnabled());
  await activate(ath(p,'check'),input);
  const f = ath(p,'feedback');
  await f.waitFor();
  A.equal(await f.getAttribute('data-passed'),String(checks.every(Boolean)));
  for (const [i,name] of ['thresholds','first','second'].entries())
    A.equal(await f.locator('[data-axis="' + name + '"]').getAttribute('data-pass'),String(checks[i]),name);
  A.equal(await ath(p,'result-trace').isVisible(),valid);
  if (!valid) A.equal(await ath(p,'current').getAttribute('data-band'),null);
}
async function wholeTrace(p, g, expected) {
  const e = ath(p,'result-trace').locator('[data-ath-result-step]');
  const actual = await e.evaluateAll(nodes => nodes.map(el =>
    [Number(el.dataset.athResultStep), el.dataset.single, el.dataset.band]));
  A.deepEqual(actual,g.risk.map((r,i) => [i,r >= g.singleAt ? 'tense' : 'calm',expected[i]]));
  const transitions = actual.flatMap(([, ,s],i) => i > 0 && s !== actual[i-1][2] ? [i] : []);
  return transitions;
}
async function setCase(p, id, input) {
  await activate(ath(p,'case-' + id),input);
  A.equal(await ath(p,'case-' + id).getAttribute('aria-pressed'),'true');
  A.equal(await ath(p,'case-' + pressedCase(id)).getAttribute('aria-pressed'),'false');
}

async function bitmap(canvas) {
  return canvas.evaluate(e => {
    const c = e.getContext('2d');
    if (!c || !e.width || !e.height) return null;
    const data = c.getImageData(0,0,e.width,e.height).data;
    let sig = 2166136261;
    for (let i=0;i<data.length;i+=67) sig = Math.imul(sig ^ data[i], 16777619);
    return sig >>> 0;
  });
}
async function go(p, id, index, input) {
  if (input === 'keyboard') return activate(stepButton(p,index),input);
  const canvas = ath(p,'canvas');
  await canvas.scrollIntoViewIfNeeded();
  const { x,y,w,h } = await canvas.evaluate(async (e,{index, n}) => {
    const { projectThresholdRoute } = await import('/src/adaptive-threshold-route-game.js');
    const box = e.getBoundingClientRect();
    const { marks } = projectThresholdRoute(box.width,box.height,n);
    const m = marks.find(x => x.step === index);
    if (!m) throw Error('Canvas hit pad for step ' + index + ' is missing');
    return { x:m.x,y:m.y,w:m.width,h:m.height };
  },{ index,n:guides[id].risk.length });
  A.ok(w >= 43.99 && h >= 43.99,'projected Canvas touch pad is under 44 CSS pixels');
  A.ok(Number.isFinite(x) && Number.isFinite(y),'nonfinite hit pad');
  await canvas.tap({ position:{x,y} });
}

async function evidenceForCase(p,id,input) {
  const g = guides[id];
  const valid = statesFromChanges(g.risk.length,g.moved);
  const [enter,exit] = g.boundary;
  const [first,second] = g.points;
  A.equal(g.risk[first],g.sameRisk); A.equal(g.risk[second],g.sameRisk);
  await setCase(p,id,input);
  await cold(p);
  await readCurrent(p,g.risk,g.singleAt,0);
  const canvas = ath(p,'canvas');
  const before = input === 'touch' ? await bitmap(canvas) : null;
  if (input === 'touch') A.ok(Number.isInteger(before), 'Canvas must produce its own bitmap');
  await go(p,id,first,input);
  await readCurrent(p,g.risk,g.singleAt,first);
  if (input === 'touch') A.notEqual(await bitmap(canvas),before,'spatial step failed to redraw Canvas');
  await go(p,id,second,input);
  await readCurrent(p,g.risk,g.singleAt,second);
  await noReceipt(p);

  // Enter and exit are not interchangeable. A valid, wrong pair exposes its
  // differing control trace only after check and must not credit correct guesses.
  await setPair(p,g.wrongPair);
  A.ok(await ath(p,'check').isDisabled(),'a threshold pair without both predictions is not complete');
  await setPredictions(p,g.probeStates);
  await draft(p,g.wrongPair,g.probeStates);
  await noReceipt(p);
  await result(p,input,[false,true,true],true);
  const wrongTransitions = id === 'guide' ? [6,9,12,14] : [2,10,11,16];
  A.deepEqual(await wholeTrace(p,g,statesFromChanges(g.risk.length,wrongTransitions)),wrongTransitions);
  if (id === 'guide') A.equal(wrongTransitions.length,g.moved.length,'shifted-order foil should not change transition count');

  // An equal threshold pair is neither a retained-state band nor a preview.
  if (id === 'guide') {
    await setPair(p,[60,60]); await noReceipt(p);
    await result(p,input,[false,true,true],false);
  }
  // Swapping the approaches at one shared risk is a separate wrong answer,
  // although its numeric threshold policy is correct.
  await setPair(p,g.pair);
  await setPredictions(p,g.probeStates.toReversed());
  await noReceipt(p);
  await result(p,input,[true,false,false],true);
  await setPredictions(p,g.probeStates);
  await noReceipt(p);
  await result(p,input,[true,true,true],true);
  A.deepEqual(await wholeTrace(p,g,valid),g.moved);

  // Read the relevant boundary observations from the live UI, not just its
  // receipt: equality enters at 60 in Guide, and equality exits at 40/30.
  for (const index of [enter-1,enter,exit-1,exit,first,second]) {
    await go(p,id,index,input);
    await readCurrent(p,g.risk,g.singleAt,index,valid[index]);
  }
  A.equal(g.risk[exit],g.pair[0]);
  if (id === 'guide') A.equal(g.risk[enter],g.pair[1]);
  A.deepEqual(g.points.map(i => valid[i]),g.probeStates);
  A.equal(await ath(p,'feedback').getAttribute('data-passed'),'true','inspection must not edit the checked policy');
  return {
    risk:g.sameRisk, phases: g.probeStates, pair:g.pair,
    controls:g.moved, wrongControls:wrongTransitions,
    inclusiveBoundaries: id === 'guide' ? ['enter','exit'] : ['exit']
  };
}

async function exercise(browser,origin,obs,input) {
  const noCanvas = input === 'keyboard';
  const { p,context } = await fresh(browser,origin,noCanvas,obs);
  try {
    await summary(p).waitFor();
    A.equal(await annex(p).getAttribute('open'),null,'new workshop should not replace the default scoring task');
    A.ok(await ath(p,'check').isHidden());
    const oldRoom = await originalSnapshot(p);
    await effectsAbsent(p);
    await activate(summary(p),input);
    await ath(p,'case-guide').waitFor();
    await p.locator('#ath-canvas[data-renderer="' + (noCanvas ? 'native' : 'canvas') + '"]').waitFor({state:'attached'});
    A.equal(await ath(p,'canvas').isVisible(),!noCanvas);
    A.equal(await ath(p,'fallback').isVisible(),noCanvas);
    const focusTraversal = noCanvas ? await trueTab(p,summary(p),ath(p,'case-guide')) : 0;
    const targetFloor = await fits(p);
    const guide = await evidenceForCase(p,'guide',input);
    const transfer = await evidenceForCase(p,'transfer',input);

    // Training and transfer own independent drafts, receipts, and script state.
    await setCase(p,'guide',input);
    await draft(p,guides.guide.pair,guides.guide.probeStates);
    A.equal(await ath(p,'feedback').getAttribute('data-passed'),'true');
    await readCurrent(p,guides.guide.risk,guides.guide.singleAt,11,'calm');
    await setCase(p,'transfer',input);
    await draft(p,guides.transfer.pair,guides.transfer.probeStates);
    A.equal(await ath(p,'feedback').getAttribute('data-passed'),'true');
    await readCurrent(p,guides.transfer.risk,guides.transfer.singleAt,8,'tense');
    await activate(ath(p,'reset'),input);
    await cold(p);
    await readCurrent(p,guides.transfer.risk,guides.transfer.singleAt,0);
    await setCase(p,'guide',input);
    A.equal(await ath(p,'feedback').getAttribute('data-passed'),'true');
    await draft(p,guides.guide.pair,guides.guide.probeStates);
    A.deepEqual(await originalSnapshot(p),oldRoom);
    await fits(p);
    await effectsAbsent(p);

    const proof = await p.evaluate(() => ({ touches:__athQA.touch, enter:__athQA.enter }));
    const canvasTouches = proof.touches.filter(x => x === 'ath-canvas').length;
    const nativeEnter = proof.enter.filter(x => x?.startsWith('ath-') || x === 'm415').length;
    if (noCanvas) {
      A.equal(canvasTouches,0);
      A.ok(nativeEnter >= 25,'keyboard should generate independent trusted native actions, not click simulation');
    } else {
      A.ok(canvasTouches >= 16,'needs actual trusted Canvas touch actions');
    }

    A.equal((await p.reload())?.status(),200);
    await summary(p).waitFor();
    A.equal(await annex(p).getAttribute('open'),null);
    await activate(summary(p),input);
    await ath(p,'case-guide').waitFor();
    await cold(p);
    await readCurrent(p,guides.guide.risk,guides.guide.singleAt,0);
    await setCase(p,'transfer',input);
    await cold(p);
    await effectsAbsent(p);
    A.deepEqual(await originalSnapshot(p),oldRoom);
    return { input, renderer: noCanvas ? 'native-fallback' : 'canvas',
      minimumHitArea: targetFloor, guide, transfer, focusTraversal, canvasTouches,nativeEnter,
      fieldSelection: 'native HTML controls (fixture selects dropdown values)',
      exactInclusiveEntry:true, exactInclusiveExit:true, nearMissRejected:true, equalPairRejected:true,
      approachOrderRejected:true,coldReload:true,oldWorkshopUnchanged:true,audioContexts:0,storageWrites:0 };
  } finally { await context.close(); }
}
(async () => {
  let local,browser;
  try {
    local = await serve();
    browser = await engines[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: engine === 'chromium' ? ['--disable-dev-shm-usage'] : []
    });
    const observed = { errors:[],media:[],external:[],methods:[],http:[] };
    const touch = await exercise(browser,local.origin,observed,'touch');
    const keyboard = await exercise(browser,local.origin,observed,'keyboard');
    A.deepEqual(observed,{errors:[],media:[],external:[],methods:[],http:[]});
    console.log(JSON.stringify({
      engine,version:browser.version(),serve:local.dir === root ? 'source' : 'static',
      viewport:[320,568], touch,keyboard,observed,
      authoredControlOnly:true, soundEngineChanged:false, physicalDeviceOrLearningVerified:false
    }));
  } finally {
    await browser?.close();
    if (local?.server.listening) await new Promise((yes,no) => local.server.close(error => error ? no(error) : yes()));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
