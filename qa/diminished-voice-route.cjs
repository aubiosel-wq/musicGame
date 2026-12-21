'use strict';

// Real trusted controls + browser AudioContext. Numeric witnesses are
// deliberately independent of the authored answer key in the app modules.
const A = require('node:assert/strict');
const { realpath, readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { once } = require('node:events');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const type = {chromium, webkit}[engine];
A.ok(type, 'QA_BROWSER must be chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535);
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml' };
const voices = ['low','lower','upper','high'];
const routes = {
  guide: { common:['52','55','67','72'], applied:['52','55','67','71'], center:1.2 },
  transfer: { common:['57','60','72','77'], applied:['57','60','72','76'], center:.96 }
};
async function host() {
  const tree = await realpath(process.env.QA_STATIC_DIR || path.join(__dirname, '..'));
  const server = createServer(async (req, res) => {
    if (req.method !== 'GET') return res.writeHead(405).end();
    try {
      const requested = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (requested === '/favicon.ico') return res.writeHead(204).end();
      const file = await realpath(path.resolve(tree, '.' + requested));
      if (!file.startsWith(tree + path.sep)) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type':types[path.extname(file)] || 'application/octet-stream',
        'Cache-Control':'no-store' }).end(await readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return { server, origin:'http://127.0.0.1:' + server.address().port };
}
async function room(browser, origin, {noCanvas = false, observations}) {
  const context = await browser.newContext({viewport:{width:320,height:735},hasTouch:!noCanvas,
    reducedMotion:'reduce',serviceWorkers:'block'});
  const p = await context.newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror', e => observations.errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400) observations.http.push(r.url()); });
  p.on('request', r => { if (!r.url().startsWith(origin + '/')) observations.external.push(r.url()); });
  await context.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
  await p.addInitScript(disable => {
    if (disable) HTMLCanvasElement.prototype.getContext = () => null;
    const probe = window.__dvrQA = {touches:[],keys:[],starts:[],stops:[],ends:[],clock:() => 0};
    const closest = e => e.target?.closest('[id]')?.id;
    document.addEventListener('pointerdown', e => {
      if (e.isTrusted && e.pointerType === 'touch') probe.touches.push(closest(e));
    }, true);
    document.addEventListener('keydown', e => {
      if (e.isTrusted) probe.keys.push([e.key, closest(e)]);
    }, true);
    const proto = window.AudioBufferSourceNode?.prototype;
    if (!proto) return;
    const start = proto.start, stop = proto.stop, ids = new WeakMap();
    let next = 0;
    proto.start = function(...args) {
      const id = ++next;
      ids.set(this,id);
      probe.clock = () => this.context.currentTime;
      this.addEventListener('ended', () => probe.ends.push({id,time:this.context.currentTime}), {once:true});
      const result = start.apply(this,args);
      probe.starts.push({id,clock:this.context.currentTime,when:args[0] ?? 0,
        offset:args[1] ?? 0,duration:args[2] ?? this.buffer?.duration ?? 0,sampleRate:this.buffer?.sampleRate ?? 0});
      return result;
    };
    proto.stop = function(...args) {
      const result = stop.apply(this,args);
      probe.stops.push({id:ids.get(this) ?? null,time:this.context.currentTime});
      return result;
    };
  }, noCanvas);
  A.equal((await p.goto(origin + '/diminished-voice-route.html'))?.status(), 200);
  return {p,context};
}
const q = (p,id) => p.locator('#dvr-' + id);
const enter = (p,id) => q(p,id).press('Enter');
const attr = (p,id,name) => q(p,id).getAttribute(name);
const pitches = p => q(p,'rows').locator('li[data-voice]').evaluateAll(nodes => nodes.map(n=>[n.dataset.voice,n.dataset.pitch ?? '']));
const expected = data => voices.map((v,i)=>[v,data[i]]);
const empty = expected(['','','','']);
const grade = p => attr(p,'result','data-state');
const joined = p => attr(p,'main','data-continuity');
const audioState = p => attr(p,'audio','data-state');
async function layout(p) {
  const [view,doc] = await p.evaluate(() => [innerWidth,document.documentElement.scrollWidth]);
  A.equal(view, 320);
  A.ok(doc <= view + 1, '320px layout overflowed horizontally');
}
async function check(p,state) {
  await enter(p,'check');
  A.equal(await grade(p),state,await q(p,'result').textContent());
}
async function tapVoice(p,voice) {
  const canvas = q(p,'canvas'), button = q(p,'voice-'+voice);
  await canvas.scrollIntoViewIfNeeded();
  const rect = await canvas.boundingBox();
  const [x,y] = await button.evaluate(n=>[Number(n.dataset.x),Number(n.dataset.y)]);
  A.ok(rect?.width >= 220 && rect.height >= 200, JSON.stringify(rect));
  A.ok([x,y].every(t=>Number.isFinite(t) && t > .01 && t < .99), JSON.stringify([x,y]));
  const before = await pitches(p), beforeResult = await grade(p), beforeJoin = await joined(p);
  const count = await p.evaluate(()=>__dvrQA.touches.filter(x=>x==='dvr-canvas').length);
  await canvas.tap({position:{x:rect.width*x,y:rect.height*y}});
  A.equal(await p.evaluate(()=>__dvrQA.touches.filter(x=>x==='dvr-canvas').length),count+1);
  A.equal(await attr(p,'main','data-voice'),voice,'canvas tap must preselect the matching voice');
  A.equal(await attr(p,'voice-'+voice,'aria-pressed'),'true');
  A.deepEqual(await pitches(p),before,'touch preselection must not write a pitch');
  A.equal(await joined(p),beforeJoin,'touch preselection must not join the high voice');
  A.equal(await grade(p),beforeResult,'touch preselection must not grade');
}
async function writePitch(p,voice,value,touch=false) {
  if (touch) await tapVoice(p,voice);
  else await enter(p,'voice-'+voice);
  A.equal(await attr(p,'main','data-voice'),voice);
  const before = await pitches(p);
  await q(p,'destination').selectOption(value);
  A.deepEqual(await pitches(p),before,'selecting a destination must not write it');
  await enter(p,'assign');
  A.equal((await pitches(p)).find(row=>row[0]===voice)?.[1],value);
}
async function writeRoute(p,data,touch=false) {
  for (const [index,voice] of [...voices.entries()].reverse()) await writePitch(p,voice,data[index],touch);
  A.deepEqual(await pitches(p),expected(data));
}
async function writeJoin(p,value) {
  const before = await joined(p), original = await pitches(p);
  await q(p,'join').selectOption(value);
  A.equal(await joined(p),before,'selecting join must not write it');
  await enter(p,'join-assign');
  A.equal(await joined(p),value);
  A.deepEqual(await pitches(p),original,'continuity must be independent of pitch assignments');
}
async function switchTo(p,target) {
  await enter(p,target);
  const kind = target==='guide'||target==='transfer'?'case':'context';
  A.equal(await attr(p,'main','data-'+kind),target);
}
async function waitAudio(p,state,timeout=16000) {
  await p.waitForFunction(state => document.getElementById('dvr-audio')?.dataset.state===state,state,{timeout});
}
async function liveTransport(p,centerSeconds) {
  const before = await p.evaluate(()=>__dvrQA.starts.length);
  const priorGrade = await grade(p), priorPitches = await pitches(p), priorJoin = await joined(p);
  await enter(p,'draft');
  await waitAudio(p,'playing');
  await p.waitForFunction(n=>__dvrQA.starts.length>n,before);
  const started = await p.evaluate(()=>__dvrQA.starts.at(-1));
  A.ok(started.sampleRate > 0 && started.duration > centerSeconds + .5,JSON.stringify(started));
  await p.waitForFunction(t=>__dvrQA.clock()>=t+.035,Math.max(started.clock,started.when));
  await enter(p,'stop');
  await waitAudio(p,'stopped');
  await p.waitForFunction(id=>__dvrQA.stops.some(x=>x.id===id),started.id);
  A.equal(await p.evaluate(()=>document.activeElement?.id),'dvr-draft','explicit stop must restore source button focus');
  const stopped = await p.evaluate(id=>__dvrQA.stops.find(x=>x.id===id),started.id);
  await p.waitForFunction(t=>__dvrQA.clock()>=t+.12,stopped.time);
  A.equal(await audioState(p),'stopped','canceling a native source must not mark the preview complete');
  A.equal(await grade(p),priorGrade,'audition cancellation is not evidence for grading');

  await enter(p,'reference');
  await p.waitForFunction(n=>__dvrQA.starts.length>n+1,before);
  await waitAudio(p,'complete');
  const observed = await p.evaluate(()=>{
    const latest = __dvrQA.starts.at(-1);
    return {latest,end:__dvrQA.ends.find(x=>x.id===latest.id),explicitStop:__dvrQA.stops.some(x=>x.id===latest.id)};
  });
  A.ok(observed.end && !observed.explicitStop,JSON.stringify(observed));
  A.ok(Math.abs(observed.latest.duration-centerSeconds)<.04,'neutral reference must not include destination accompaniment');
  A.ok(observed.end.time+.05>=Math.max(observed.latest.when,observed.latest.clock)+observed.latest.duration,
    'natural completion before authored sound end: '+JSON.stringify(observed));
  A.equal(await grade(p),priorGrade);
  A.deepEqual(await pitches(p),priorPitches);
  A.equal(await joined(p),priorJoin);
  return {nativeDraftStopped:true,nativeReferenceCompleted:true,centerSeconds:observed.latest.duration,untouchedByPlayback:true};
}
async function canvasRoute(browser,origin,observations) {
  const {p,context} = await room(browser,origin,{observations});
  try {
    await q(p,'canvas').waitFor({state:'visible'});
    await q(p,'voice-low').waitFor({state:'visible'});
    await layout(p);
    A.ok(await q(p,'fallback').isHidden());
    A.equal(await attr(p,'main','data-case'),'guide');
    await switchTo(p,'common');
    A.deepEqual(await pitches(p),empty);
    await check(p,'incomplete');
    await writeRoute(p,routes.guide.common,true);
    await check(p,'incomplete');
    await writeJoin(p,'attack');
    await check(p,'revise'); // same pitch twice is not a held common tone
    const transport = await liveTransport(p,routes.guide.center);
    await writeJoin(p,'hold');
    await check(p,'pass');
    await switchTo(p,'applied');
    A.deepEqual(await pitches(p),empty,'the other harmonic context gets its own draft');
    await check(p,'incomplete');
    await writeRoute(p,routes.guide.common);
    await writeJoin(p,'attack');
    await check(p,'revise'); // center remains the same, but using the common-tone destination is wrong
    await writePitch(p,'high',routes.guide.applied[3],true);
    await check(p,'pass');
    await writeJoin(p,'hold');
    await check(p,'revise');
    A.ok(await q(p,'draft').isDisabled(),'cannot play a hold across two different MIDI pitches');
    A.match(await q(p,'draft-reason').innerText(),/最高实音已改变/);
    await writeJoin(p,'attack');
    await check(p,'pass');
    await switchTo(p,'common');
    A.deepEqual(await pitches(p),expected(routes.guide.common));
    A.equal(await joined(p),'hold');
    await check(p,'pass');
    const trustedTaps = await p.evaluate(()=>__dvrQA.touches.filter(x=>x==='dvr-canvas').length);
    A.equal(trustedTaps,5);
    await layout(p);
    return {trustedTaps,sameMidiReattackRejected:true,wrongDestinationRejected:true,cannotHoldChangedPitch:true,contextDraftIsolation:true,
      ...transport};
  } finally { await context.close(); }
}
async function nativeRoute(browser,origin,observations) {
  const {p,context} = await room(browser,origin,{noCanvas:true,observations});
  try {
    await q(p,'fallback').waitFor({state:'visible'});
    A.ok(await q(p,'canvas').isHidden());
    await layout(p);
    await q(p,'guide').focus();
    await p.keyboard.press('Tab');
    A.equal(await p.evaluate(()=>document.activeElement?.id),'dvr-transfer');
    await p.keyboard.press('Enter');
    A.equal(await attr(p,'main','data-case'),'transfer');
    await switchTo(p,'applied');
    A.deepEqual(await pitches(p),empty);
    await check(p,'incomplete');
    await writeRoute(p,routes.transfer.applied);
    await writeJoin(p,'attack');
    await check(p,'pass');

    await switchTo(p,'common');
    A.deepEqual(await pitches(p),empty);
    await writeRoute(p,routes.transfer.common);
    await writeJoin(p,'attack');
    await check(p,'revise');
    await writeJoin(p,'hold');
    await check(p,'pass');

    await switchTo(p,'guide'); await switchTo(p,'common');
    A.deepEqual(await pitches(p),empty,'transfer work never awards guide');
    await switchTo(p,'transfer'); await switchTo(p,'applied');
    A.deepEqual(await pitches(p),expected(routes.transfer.applied));
    A.equal(await joined(p),'attack');
    await check(p,'pass');
    const keys = await p.evaluate(()=>__dvrQA.keys.filter(x=>x[0]==='Enter').map(x=>x[1]));
    for (const id of ['dvr-transfer','dvr-applied','dvr-assign','dvr-join-assign','dvr-check','dvr-voice-high'])
      A.ok(keys.includes(id),'missing trusted keyboard control: '+id);
    A.equal(await p.evaluate(()=>__dvrQA.starts.length),0,'navigation, case switches and writing never auto-play');
    return {noCanvas:true,trustedKeyboard:true,transferAndCaseIsolation:true,twoContexts:true,explicitJoins:true};
  } finally { await context.close(); }
}
(async()=>{
  const {server,origin} = await host();
  let browser;
  const observations = {errors:[],http:[],external:[]};
  try {
    browser = await type.launch({executablePath:process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const touch = await canvasRoute(browser,origin,observations);
    const keyboard = await nativeRoute(browser,origin,observations);
    A.deepEqual(observations,{errors:[],http:[],external:[]});
    console.log(JSON.stringify({engine,version:browser.version(),viewport:320,
      source:process.env.QA_STATIC_DIR?'build':'source',touch,keyboard,observations}));
  } finally {
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
