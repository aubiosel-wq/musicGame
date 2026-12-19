// Local, nonpersistent release instrumentation. See docs/device-quality-protocol.md.
const { createHash } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { lstat, readdir, readFile, writeFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { resolve, extname } = require('node:path');
const { arch, platform, release } = require('node:os');

const coreCases = [
  { id: 'atlas', path: '/learning-atlas.html', button: '#atlas-next', input: 'Enter on native button', action: 'next portal' },
  { id: 'restoration', path: '/restoration-bench.html', button: '#rb-run', action: 'process default settings, wait for after waveform' },
  { id: 'tempo', path: '/tempo-trajectory.html', button: '#tempo-start', action: 'start accompaniment, wait for entry button to arm' },
];
const EARLY_FIELD = { id:'early-field', path:'/early-field.html', button:'[data-play=mix]', link:'.ef-top a',
  game:'/src/early-field-game.js', kind:'buffer', frameWindowMs:22000 };
const TEMPO_LIFECYCLE = { path:coreCases[2].path, button:coreCases[2].button, link:'.tempo-bar a', game:'/src/tempo-trajectory-game.js', kind:'oscillator' };
const recentCases = [
  { id: 'root-bass', path: '/root-bass-transcription.html', prefix: 'rbt', prepare: '#rbt-pitch',
    receipt: '#rbt-rows [data-slot="0"][data-bass]', action: 'commit the first draft bass pin; observe its draft row' },
  { id: 'fugue', path: '/fugue-answer-atelier.html', prefix: 'faa', prepare: '#faa-pitch',
    receipt: '#faa-rows [data-lane="answer"][data-slot="0"][data-midi]', action: 'commit the first draft answer note; observe its draft row' },
  { id: 'cadence', path: '/cadence-workshop.html', prefix: 'cad', prepare: '#cad-tick',
    receipt: '#cad-score [data-marker="promised"]', action: 'commit the first draft expected-arrival marker; observe its score marker' },
].map((item) => ({ ...item, button: '#' + item.prefix + '-commit', input: 'Enter on native Commit' }));
const byId = new Map([...coreCases,...recentCases].map((item) => [item.id,item]));
const publicFlatPath = /^(?:[a-z][a-z0-9-]*\.html|styles\.css|src\/[a-z0-9-]+\.(?:js|css)|assets\/[a-z0-9-]+\.(?:svg|png|jpg|webp|woff2|wav))$/i;
const fullObjectId = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.wav': 'audio/wav' };
const FRAME_WINDOW = 650, P95_MIN = 20, LIFE_CHANNEL = 'overtone-quality-lifecycle-v1';
const REPORT_PEER = '/__overtone-quality-receiver';

function args(argv) {
  const values = { engine: 'chromium', mode: 'software-probe', dist: resolve(__dirname, '..', 'dist'),
    viewport: '390x844', dpr: '1', samples: '3', headed: false, raw: false, earlyField: false, reducedMotion: 'no-preference' };
  const switches = { engine: 'engine', mode: 'mode', dist: 'dist', viewport: 'viewport', dpr: 'dpr',
    samples: 'samples', output: 'output', executable: 'executable', 'reduced-motion': 'reducedMotion',
    rooms: 'rooms', 'source-commit': 'sourceCommit', 'source-tree': 'sourceTree' };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--')) throw Error('Unexpected argument');
    if (['headed', 'raw'].includes(key)) values[key] = true;
    else if (key === 'early-field') values.earlyField = true;
    else if (Object.hasOwn(switches, key) && argv[i + 1] && !argv[i + 1].startsWith('--')) values[switches[key]] = argv[++i];
    else throw Error('Invalid capture option');
  }
  const match = /^(\d{3,4})x(\d{3,4})$/.exec(values.viewport);
  values.viewport = match && { width: +match[1], height: +match[2] };
  values.dpr = Number(values.dpr);
  values.samples = Number(values.samples);
  if (!['chromium', 'webkit'].includes(values.engine) || !['software-probe', 'operator-declared-physical'].includes(values.mode)
      || !['reduce', 'no-preference'].includes(values.reducedMotion)
      || !values.viewport || Object.values(values.viewport).some((n) => n < 240 || n > 3000)
      || !Number.isFinite(values.dpr) || values.dpr < 1 || values.dpr > 4
      || !Number.isInteger(values.samples) || values.samples < 1 || values.samples > 30
      || values.mode === 'operator-declared-physical' && !values.headed) throw Error('Capture settings out of range; physical declaration requires --headed');
  const selected = values.rooms === 'modern' ? recentCases.map(({ id }) => id) :
    values.rooms == null ? coreCases.map(({ id }) => id) : values.rooms.split(',');
  if (!selected.length || new Set(selected).size !== selected.length || selected.some((id) => !byId.has(id)))
    throw Error('Invalid room selection');
  if ([values.sourceCommit,values.sourceTree].some((pin) => pin !== undefined && !fullObjectId.test(pin)))
    throw Error('Use a full lowercase Git object ID');
  return { ...values, selected: selected.map((id) => byId.get(id)) };
}

async function manifest(root, config) {
  const files = new Map();
  const candidates = [];
  for (const area of ['', 'src/', 'assets/']) {
    const dir = resolve(root, area);
    if (!(await lstat(dir)).isDirectory()) throw Error('Release root must contain real public directories');
    for (const file of await readdir(dir, { withFileTypes: true })) {
      if (!file.isFile()) continue; // No directory recursion or symlinks into a private workspace.
      const path = area + file.name;
      if (publicFlatPath.test(path)) candidates.push(path);
    }
  }
  const digest = createHash('sha256');
  let bytes = 0;
  for (const path of candidates.sort()) {
    const data = await readFile(resolve(root, path));
    const sha256 = createHash('sha256').update(data).digest('hex');
    digest.update(path + '\0' + data.length + '\0' + sha256 + '\n');
    bytes += data.length;
    files.set('/' + path, { data, type: MIME[extname(path).toLowerCase()] });
  }
  for (const path of ['/index.html', ...config.selected.map((item) => item.path), ...(config.earlyField?[EARLY_FIELD.path]:[])])
    if (!files.has(path)) throw Error('Selected release routes missing; run npm run build first');
  return { files, identity: { sha256: digest.digest('hex'), fileCount: files.size, bytes } };
}

// Pin only local Git objects; verify captured public bytes against them, not an
// operator label nor the fixture's source file. No Git fetch or worktree writes.
async function pinSource(config, files) {
  if (!config.sourceCommit && !config.sourceTree) return null;
  const cwd=resolve(__dirname,'..'), env={...Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_'))),GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1'};
  const git=async(...argv)=>(await promisify(execFile)('git',argv,{cwd,env,timeout:12000,maxBuffer:2*1024*1024})).stdout;
  const commit=config.sourceCommit??null, expected=config.sourceTree??null;
  if (commit && (await git('rev-parse','--verify',commit+'^{commit}')).trim()!==commit)
    throw Error('Source commit did not resolve exactly');
  const tree=(await git('rev-parse','--verify',(commit??expected)+'^{tree}')).trim();
  if (!fullObjectId.test(tree) || expected && tree!==expected)
    throw Error('Source tree did not resolve exactly');
  const objectFormat=tree.length===40?'sha1':'sha256', tracked=new Map();
  for (const prefix of ['', 'src/', 'assets/']) {
    const entries=await git('ls-tree','-z',prefix?tree+':'+prefix.slice(0,-1):tree);
    for (const line of entries.split('\0').filter(Boolean)) {
      const entry=/^([0-7]{6}) blob ([0-9a-f]+)\t([^/]+)$/.exec(line);
      if (!entry) continue;
      const [,mode,id,name]=entry, path=prefix+name;
      if (!publicFlatPath.test(path)) continue;
      if (!['100644','100755'].includes(mode) || id.length!==tree.length) throw Error('Not a regular tracked public file');
      tracked.set('/'+path,id);
    }
  }
  if (tracked.size!==files.size) throw Error('Pinned source file set differs from captured artifact');
  for (const [path,{data}] of files) {
    const blob=createHash(objectFormat).update('blob '+data.length+'\0').update(data).digest('hex');
    if (tracked.get(path)!==blob) throw Error('Pinned source bytes differ from captured artifact');
  }
  return { status:'verified',commit,tree,objectFormat,artifactScope:'allowlisted-public-flat-files',publicFilesCompared:files.size };
}

async function serve(files) {
  const observations = [];
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (request.method === 'GET' && url.pathname === REPORT_PEER && !url.search) {
      return response.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' })
        .end('<!doctype html><html lang="en"><meta charset="utf-8"><title>Local lifecycle receiver</title></html>');
    }
    const item = files.get(url.pathname === '/' ? '/index.html' : url.pathname);
    if (request.method !== 'GET' || url.search || !item) {
      observations.push({ path: item ? url.pathname : null, status: request.method === 'GET' ? 404 : 405, bytes: null });
      return response.writeHead(request.method === 'GET' ? 404 : 405).end();
    }
    observations.push({ path: url.pathname, status: 200, bytes: item.data.length });
    response.writeHead(200, { 'Content-Type': item.type, 'Content-Length': item.data.length, 'Cache-Control': 'no-store' }).end(item.data);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { origin: 'http://127.0.0.1:' + server.address().port, observations, server };
}

function resources(observed) {
  return {
    requests: observed.length,
    distinctPaths: new Set(observed.map(({ path }) => path).filter(Boolean)).size,
    successfulResponses: observed.filter(({ status }) => status === 200).length,
    unsuccessfulResponses: observed.filter(({ status }) => status !== 200).length,
    responseBodyBytes: observed.reduce((sum, item) => sum + (item.bytes ?? 0), 0),
  };
}
const round = (n) => Number.isFinite(n) ? +n.toFixed(2) : null;
function stats(values, withRaw = false) {
  const finite = values.filter(Number.isFinite), sorted = [...finite].sort((a, b) => a - b);
  const percentile = (p) => round(sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)]);
  return { count: sorted.length, p50Ms: percentile(.5), p95Ms: sorted.length >= P95_MIN ? percentile(.95) : null,
    p95MinimumCount: P95_MIN, reason: !sorted.length ? 'no-samples' : sorted.length < P95_MIN ? 'p95-below-minimum' : null,
    ...(withRaw ? { rawMs: finite.map(round) } : {}) };
}

// Only DOM state/relative clocks. Do not inspect storage, field values, grade attributes, media or credentials.
function attachProbe({ id, button, windowMs, prefix, prepare, receipt }) {
  const get = (selector) => document.querySelector(selector);
  const renderer = () => {
    if (prefix) {
      const fallback=get('#'+prefix+'-fallback'), canvas=get('#'+prefix+'-canvas');
      if (fallback && !fallback.hidden && fallback.getClientRects().length) return 'native';
      // A room below the fold intentionally defers its first Canvas paint.
      // Report the selected DOM surface; do not infer ready pixels from it.
      return canvas && !canvas.hidden && canvas.getClientRects().length ? 'canvas' : null;
    }
    if (id==='early-field') return get('#ef-canvas')?.hidden ? 'native' : get('#ef-canvas')?.dataset.depth ?? null;
    return get('canvas')?.dataset.renderer ?? get('canvas')?.dataset.atlasRenderer ?? null;
  };
  const meaningful = () => {
    if (prefix) return Boolean(get('#'+prefix+'-brief')?.textContent?.trim() && get('#'+prefix+'-score svg') && renderer());
    if (id === 'atlas') return Boolean(renderer() && get('#atlas-room')?.textContent);
    if (id === 'early-field') return Boolean(renderer()&&get('#ef-paths tr')&&get('#ef-room')?.textContent);
    if (id === 'restoration') return Boolean(renderer() && get('#rb-wave .rb-before'));
    return Boolean(renderer() && get('#tempo-scenario')?.textContent);
  };
  const usable = () => {
    const control = get(button);
    if (!control || control.disabled) return false;
    if (prefix) return Boolean(!get(prepare)?.disabled && get(prepare+' option:nth-child(2):not(:disabled)'));
    return id === 'atlas' ? Boolean(get('#atlas-enter')?.dataset.open) : true;
  };
  const entry = { meaningfulMs: null, interactiveMs: null };
  const ready = () => {
    if (meaningful()) {
      if (entry.meaningfulMs === null) entry.meaningfulMs = performance.now();
      if (entry.interactiveMs === null && usable()) entry.interactiveMs = performance.now();
    }
    if (entry.interactiveMs !== null) entryObserver.disconnect();
  };
  const options = { subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['disabled', 'data-open', 'aria-disabled', 'data-renderer', 'data-atlas-renderer', 'data-depth', 'hidden', 'class', 'data-bass', 'data-midi', 'data-marker'] };
  const entryObserver = new MutationObserver(ready);
  entryObserver.observe(document, options);
  document.addEventListener('DOMContentLoaded', ready, { once: true });
  ready();

  let turn = null;
  window.__qualityProbe = {
    entry() {
      const nav = performance.getEntriesByType('navigation')[0];
      return { ...entry, renderer: renderer(),
        domContentLoadedMs: nav?.domContentLoadedEventEnd || null,
        browserFirstContentfulPaintMs: performance.getEntriesByName('first-contentful-paint', 'paint')[0]?.startTime ?? null };
    },
    arm() {
      if (receipt && get(receipt)) return false; // Timing may not use an already existing draft witness.
      const originalPortal = id === 'atlas' ? get('#atlas-enter')?.dataset.open : null;
      const changed = () => {
        if (receipt) return Boolean(get(receipt));
        if (id === 'atlas') return Boolean(get('#atlas-enter')?.dataset.open && get('#atlas-enter').dataset.open !== originalPortal);
        if (id === 'restoration') return Boolean(get('#rb-wave .rb-after'));
        return get('#tempo-entrance')?.getAttribute('aria-disabled') === 'false';
      };
      turn = { started: false, done: false, complete: false, readyMs: null, clickToCaptureMs: null, trustedEventToReadyMs: null, frameWindowObservedMs: null, gaps: [] };
      document.addEventListener('click', function start(event) {
        if (!event.isTrusted || !event.target?.closest?.(button)) return;
        document.removeEventListener('click', start, true);
        const startAt = performance.now();
        turn.started = true;
        const stamp = event.timeStamp;
        const comparableStamp = Number.isFinite(stamp) && stamp > 0 && startAt - stamp >= -.5 && startAt - stamp < 1000;
        if (comparableStamp) turn.clickToCaptureMs = Math.max(0, startAt - stamp);
        const watch = () => {
          if (turn.complete || !changed()) return;
          turn.complete = true;
          turn.readyMs = performance.now() - startAt;
          if (comparableStamp) turn.trustedEventToReadyMs = turn.readyMs + turn.clickToCaptureMs;
          obs.disconnect();
        };
        const obs = new MutationObserver(watch);
        obs.observe(document, options);
        queueMicrotask(watch);
        let prior = null, frame;
        const tick = (at) => {
          if (at > startAt + windowMs) return;
          if (at >= startAt) {
            if (prior !== null) turn.gaps.push(at - prior);
            prior = at;
          }
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        setTimeout(() => {
          cancelAnimationFrame(frame);
          turn.frameWindowObservedMs = performance.now() - startAt;
          turn.done = true;
        }, windowMs);
        setTimeout(() => obs.disconnect(), 6500);
      }, true);
      return true;
    },
    turn: () => turn,
  };
}

// A separate repeat deliberately does not contaminate the timing samples with audio/rAF call instrumentation.
function attachLifecycle({ path, channel, kind, game }) {
  if (location.pathname !== path) return;
  let starts = 0;
  const pending = new Map(), rafs = new Set();
  const prototype = kind==='buffer'?AudioBufferSourceNode.prototype:OscillatorNode.prototype;
  const start = prototype.start, stop = prototype.stop;
  prototype.start = function (...args) {
    const value = start.apply(this, args);
    pending.set(this, Infinity); starts++;
    this.addEventListener('ended', () => pending.delete(this), { once: true });
    return value;
  };
  prototype.stop = function (...args) {
    const value = stop.apply(this, args);
    if (pending.has(this)) pending.set(this, args[0] || this.context.currentTime);
    return value;
  };
  const schedule = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => {
    if (!new Error().stack?.includes(game)) return schedule(callback);
    const token = schedule((at) => { rafs.delete(token); callback(at); });
    rafs.add(token); return token;
  };
  window.cancelAnimationFrame = (token) => { rafs.delete(token); cancel(token); };
  const sample = () => ({
    starts, rafPending: rafs.size,
    audioScheduled: [...pending].filter(([node, end]) => end > node.context.currentTime + .01).length,
    idleAria: kind==='buffer' ? !document.querySelector('[data-play][aria-pressed=true]') : document.querySelector('#tempo-entrance')?.getAttribute('aria-disabled') === 'true',
  });
  window.__qualityLife = {
    sample,
    watch() {
      const peer = new BroadcastChannel(channel);
      let closed = false;
      document.addEventListener('visibilitychange', (event) => {
        if (!closed && event.isTrusted && document.hidden) peer.postMessage({ type: 'hidden', ...sample() });
      });
      window.addEventListener('pagehide', (event) => {
        if (event.isTrusted) peer.postMessage({ type: 'pagehide', persisted: event.persisted, ...sample() });
        closed = true;
        peer.close();
      }, { once: true });
    },
  };
}

async function open(browser, host, config, progress) {
  const context = await browser.newContext({
    viewport: config.viewport, deviceScaleFactor: config.dpr, reducedMotion: config.reducedMotion,
    serviceWorkers: 'block', permissions: [],
  });
  await context.route('**/*', (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === host.origin && req.method() === 'GET') return route.continue();
    progress.blockedRequests++;
    return route.abort();
  });
  await context.routeWebSocket?.('**/*', (socket) => {
    progress.blockedRequests++;
    socket.close({ code: 1008, reason: 'Local capture does not use WebSockets' });
  });
  await context.addInitScript(() => {
    const blocked = () => new DOMException('Capture fixture does not use media inputs', 'NotAllowedError');
    if (navigator.mediaDevices?.getUserMedia) navigator.mediaDevices.getUserMedia = async () => { throw blocked(); };
    for (const key of ['getUserMedia', 'webkitGetUserMedia', 'mozGetUserMedia']) {
      if (typeof navigator[key] === 'function') navigator[key] = (_, __, fail) => fail?.(blocked());
    }
  });
  const page = await context.newPage();
  page.on('pageerror', () => { progress.pageErrors++; });
  return { context, page };
}
const counters = () => ({ blockedRequests: 0, pageErrors: 0 });
const blankEntry = () => ({ meaningfulMs: null, interactiveMs: null, domContentLoadedMs: null, browserFirstContentfulPaintMs: null, renderer: null });

async function measure(browser, host, config, item, trial) {
  const seen = counters(), { context, page } = await open(browser, host, config, seen);
  const from = host.observations.length;
  let last=from, turnFrom=from, failure=null, entry=blankEntry(), turn=null;
  try {
    const { id,button,prefix,prepare,receipt }=item;
    await page.addInitScript(attachProbe,{ id,button,prefix,prepare,receipt,windowMs:FRAME_WINDOW });
    try { await page.goto(host.origin + item.path, { waitUntil: 'domcontentloaded', timeout: 10000 }); }
    catch { failure = 'entry-navigation-failed'; }
    if (!failure) {
      try { await page.waitForFunction(() => __qualityProbe.entry().interactiveMs !== null, null, { polling: 25, timeout: 9000 }); }
      catch { failure = 'entry-milestone-not-observed'; }
    }
    try { entry = await page.evaluate(() => window.__qualityProbe?.entry()) ?? entry; }
    catch { /* no functional document */ }
    last = host.observations.length;
    if (!failure && item.prepare) {
      // Browser-driven initial selection on a fresh fixture draft; not timed and
      // not read back into our report. Only the trusted Commit starts timing.
      try { await page.locator(item.prepare).selectOption({ index:1 },{ timeout:6000 }); }
      catch { failure='fixture-selection-unavailable'; }
    }
    turnFrom=host.observations.length;
    if (!failure) {
      try {
        if (!await page.evaluate(() => __qualityProbe.arm())) failure='draft-receipt-preexisted';
      } catch { failure = 'turn-instrumentation-unavailable'; }
      if (!failure) {
        try {
          const control = page.locator(item.button);
          if (item.input) await control.press('Enter', { timeout: 6000 });
          else await control.click({ timeout: 6000 });
        } catch { failure = 'input-action-not-dispatched'; }
      }
      if (!failure) {
        try {
          await page.waitForFunction(() => {
            const state = __qualityProbe.turn(); return state?.done && state.complete;
          }, null, { polling: 25, timeout: 7000 });
        } catch { failure = 'turn-milestone-not-observed'; }
      }
      try { turn = await page.evaluate(() => __qualityProbe.turn()); } catch { /* missing */ }
      if (failure === 'turn-milestone-not-observed' && !turn?.started) failure = 'trusted-click-not-observed';
    }
    if (!failure && (seen.pageErrors || seen.blockedRequests || host.observations.slice(from).some(({ status }) => status !== 200)))
      failure = 'page-or-network-error';
    if (!failure && !turn?.started) failure = 'trusted-click-not-observed';
    return {
      trial, status: failure ? 'failed' : 'ok', failure,
      entry: { ...entry, meaningfulMs: round(entry.meaningfulMs), interactiveMs: round(entry.interactiveMs),
        domContentLoadedMs: round(entry.domContentLoadedMs), browserFirstContentfulPaintMs: round(entry.browserFirstContentfulPaintMs),
        paintMissingReason: entry.browserFirstContentfulPaintMs === null ? 'unsupported-or-not-observed-at-sample' : null,
        resources: resources(host.observations.slice(from, last)) },
      turn: {
        trustedInputObserved: Boolean(turn?.started), dispatchToReadyMs: round(turn?.readyMs),
        trustedEventToReadyMs: round(turn?.trustedEventToReadyMs), clickToCaptureMs: round(turn?.clickToCaptureMs),
        eventClockMissingReason: turn?.clickToCaptureMs == null ? 'compatible-trusted-event-timestamp-not-observed' : null,
        requestedFrameWindowMs: FRAME_WINDOW, observedWindowMs: round(turn?.frameWindowObservedMs),
        frameGaps: turn?.started ? stats(turn.gaps, config.raw) : null,
        missingReason: !turn?.started ? failure ?? 'not-observed' : !turn?.done ? 'frame-window-incomplete' : null,
        receiptMissingReason: turn?.complete ? null : failure ?? 'turn-milestone-not-observed',
        resources: turn?.started ? resources(host.observations.slice(turnFrom)) : null,
      }, ...seen,
    };
  } finally { await context.close(); }
}

async function sustainedEarlyField(browser,host,config,trial){
  const seen=counters(), {context,page}=await open(browser,host,config,seen), item=EARLY_FIELD;
  const out={trial,status:'failed',failure:null,entry:null,actions:[],frames:null,input:null,playbackObserved:0,physicalAudibility:null};
  const from=host.observations.length;
  let phase='entry';
  try{
    await page.addInitScript(attachProbe,{id:item.id,button:item.button,windowMs:FRAME_WINDOW});
    await page.goto(host.origin+item.path,{waitUntil:'domcontentloaded',timeout:10000});
    await page.waitForFunction(()=>__qualityProbe.entry().interactiveMs!==null,null,{timeout:8000});
    out.entry=await page.evaluate(()=>__qualityProbe.entry());
    const room=page.locator('#ef-canvas');
    out.input=out.entry.renderer==='native'?'native controls':'projected room pointer and native audio buttons';
    const ending=await page.evaluate(({ms})=>{
      const start=performance.now(),gaps=[];let prev=null,token=0;
      window.__earlyFrames=null;
      function tick(t){if(prev!==null)gaps.push([t-start,t-prev]);prev=t;token=requestAnimationFrame(tick);}
      token=requestAnimationFrame(tick);
      setTimeout(()=>{cancelAnimationFrame(token);window.__earlyFrames={elapsed:performance.now()-start,gaps};},ms);
      return start+ms;
    },{ms:item.frameWindowMs});
    phase='repeated-controls';
    for(const [index,k] of [[0,1],[1,2],[2,0],[3,1]]){
      // Pace actual repeat actions through the window, not just an idle tail.
      await page.waitForFunction(t=>performance.now()>=t,ending-item.frameWindowMs+index*5000,{timeout:7000});
      const startMs=await page.evaluate(t=>performance.now()-t,ending-item.frameWindowMs);
      const seat=page.locator('#ef-seats [data-seat="'+k+'"]'), wall=page.locator('#ef-wall-controls [data-wall=far]');
      const originalWall=await wall.inputValue();
      if(out.entry.renderer==='native'){
        await seat.press('Enter');await wall.focus();
        await wall.press(originalWall==='felt'?'ArrowUp':'ArrowDown');
      }else{
        await room.scrollIntoViewIfNeeded();
        const points=await page.evaluate(async({seat})=>{
          const [{LABS},{fieldLayout}]=await Promise.all([import('/src/early-field-model.js'),import('/src/early-field-scene.js')]);
          const b=document.querySelector('#ef-canvas').getBoundingClientRect(),g=fieldLayout(Math.round(b.width),Math.round(b.height),LABS.guide);
          const w=g.wallPads.find(x=>x.id==='far'),l=g.seatPads.find(x=>x.id===seat);
          return {seat:{x:l.p[0],y:l.p[1]},wall:{x:w.x+w.w/2,y:w.y+23}};
        },{seat:k});
        await room.click({position:points.seat});await room.click({position:points.wall});
      }
      if(await seat.getAttribute('aria-pressed')!=='true'||await wall.inputValue()===originalWall)throw Error('did not change both controls');
      out.actions.push({seatChanged:true,wallChanged:true,startMs,atMs:await page.evaluate(t=>performance.now()-t,ending-item.frameWindowMs)});
      const button=page.locator(index%2?'[data-play=wet]':item.button);
      await button.click();
      await page.waitForFunction(()=>Boolean(document.querySelector('[data-play][aria-pressed=true]')),null,{timeout:3000});
      out.playbackObserved++;
    }
    phase='frame-window';
    await page.waitForFunction(()=>window.__earlyFrames!==null,null,{timeout:item.frameWindowMs+2000});
    const frame=await page.evaluate(()=>window.__earlyFrames);
    const gaps=frame.gaps.map(([,gap])=>gap);
    out.frames={requestedWindowMs:item.frameWindowMs,observedWindowMs:round(frame.elapsed),gaps:stats(gaps,config.raw),largestGapMs:gaps.length?round(Math.max(...gaps)):null};
    for(const a of out.actions){
      const local=frame.gaps.filter(([at])=>at>=a.startMs&&at<=a.atMs+350).map(([,gap])=>gap);
      a.frameGaps={...stats(local,config.raw),largestGapMs:local.length?round(Math.max(...local)):null};
      a.startMs=round(a.startMs);a.atMs=round(a.atMs);
    }
    if(seen.pageErrors||seen.blockedRequests||host.observations.slice(from).some(x=>x.status!==200))out.failure='page-or-network-error';
    else if(out.actions.some(x=>x.atMs>out.frames.observedWindowMs))out.failure='input-outside-window';
    else out.status='ok';
  }catch{out.failure=phase+'-failed';}
  finally{await context.close();}
  return {...out,...seen};
}

async function lifecycle(browser, host, config, item=TEMPO_LIFECYCLE) {
  const seen = counters(), { context, page } = await open(browser, host, config, seen);
  const {path,button,link,kind,game}=item,url = host.origin + path;
  let peer, messages = [];
  const result = { status: 'failed', reason: null, beforeNavigation: null, pagehide: null, hidden: null,
    back: null, sameDocumentOnBack: null, manualRestart: null };
  let stage = 'entry', backDocument;
  const arm = async () => {
    await page.locator(button).click({ timeout: 5000 });
    await page.waitForFunction(() => __qualityLife.sample().audioScheduled > 0, null, { polling: 25, timeout: 6000 });
    return page.evaluate(() => __qualityLife.sample());
  };
  try {
    peer = await context.newPage();
    await peer.goto(host.origin + REPORT_PEER, { waitUntil: 'domcontentloaded', timeout: 6000 });
    await peer.evaluate((channel) => {
      window.qualityEvents = [];
      window.qualityReceiver = new BroadcastChannel(channel);
      window.qualityReceiver.onmessage = ({ data: event }) => {
        if (!event || !['hidden', 'pagehide'].includes(event.type)
          || !['starts', 'audioScheduled', 'rafPending'].every((k) => Number.isSafeInteger(event[k]) && event[k] >= 0)) return;
        qualityEvents.push({ type: event.type, starts: event.starts, audioScheduled: event.audioScheduled, rafPending: event.rafPending,
          idleAria: event.idleAria === true, ...(event.type === 'pagehide' ? { persisted: event.persisted === true } : {}) });
      };
    }, LIFE_CHANNEL);
    await page.bringToFront();
    await page.addInitScript(attachLifecycle, { path, channel: LIFE_CHANNEL, kind, game });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
    stage = 'start'; result.beforeNavigation = await arm();
    await page.evaluate(() => __qualityLife.watch());
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    stage = 'navigation';
    await Promise.all([
      page.waitForURL(host.origin + '/', { timeout: 8000 }),
      page.locator(link).click({ timeout: 6000 }),
    ]);
    stage = 'back';
    await Promise.all([page.waitForURL(url, { timeout: 8000 }), page.evaluate(() => history.back())]);
    await page.waitForFunction((selector) => !!window.__qualityLife && Boolean(document.querySelector(selector)?.textContent),
      kind==='buffer'?'#ef-room':'#tempo-scenario',
      { polling: 25, timeout: 7000 });
    if(kind==='buffer'){
      // A cold Back may queue initial room paint after the DOM becomes ready.
      // Capture it separately; an idle transport must be silent even while that
      // one frame settles, and any persistent room frame loop still fails.
      result.initialBackSample=await page.evaluate(()=>__qualityLife.sample());
      if(result.initialBackSample.audioScheduled!==0||!result.initialBackSample.idleAria)throw Error('back auto-started an audition');
      await page.bringToFront();
      try{
        await page.waitForFunction(()=>__qualityLife.sample().rafPending===0,null,{polling:25,timeout:1800});
        result.backPaint={settled:true,reason:null};
      }catch{
        result.backPaint={settled:false,reason:'room-paint-not-observed-as-settled'};
      }
    }
    backDocument = await page.evaluate(() => ({ timeOrigin: performance.timeOrigin, sample: __qualityLife.sample() }));
    result.back = backDocument.sample;
    result.sameDocumentOnBack = backDocument.timeOrigin === timeOrigin;
    stage = 'manual-restart'; result.manualRestart = await arm();
  } catch { result.reason = stage + '-failed'; }
  finally {
    try { if (peer) messages = await peer.evaluate(() => window.qualityEvents ?? []); } catch { /* receiver unavailable */ }
    result.pagehide = messages.find((event) => event.type === 'pagehide') ?? null;
    result.hidden = messages.find((event) => event.type === 'hidden') ?? null;
    result.hiddenMissingReason = result.hidden ? null : 'trusted-hidden-event-not-observed';
    if (!result.reason) {
      const quiet = (item) => item && item.audioScheduled === 0 && item.rafPending === 0 && item.idleAria;
      if (!result.pagehide) result.reason = 'trusted-pagehide-not-observed';
      else if (!quiet(result.pagehide) || (kind==='buffer'
        ? !result.back||result.back.audioScheduled!==0||!result.back.idleAria
        : !quiet(result.back)) || result.hidden && !quiet(result.hidden)) result.reason = 'activity-remained-after-leaving';
      else if (seen.pageErrors || seen.blockedRequests) result.reason = 'page-or-network-error';
      else result.status = 'ok';
    }
    await context.close();
  }
  return { ...result, ...seen };
}

(async () => {
  const config = args(process.argv.slice(2));
  const build = await manifest(config.dist,config);
  const source = await pinSource(config,build.files);
  const fixtureSha256 = createHash('sha256').update(await readFile(__filename)).digest('hex');
  const host = await serve(build.files);
  const report = {
    captureSchema: 1, fixtureSha256, mode: config.mode, physicalDeviceIndependentlyVerified: false, automatedTrustedActions: true,
    browser: { engine: config.engine, version: null, headed: config.headed },
    runner: { os: platform(), kernelRelease: release(), arch: arch() },
    environment: { origin: 'ephemeral-loopback', artifactPublicFlatPathsOnly: true, ephemeralContextPerTrial: true,
      browserHttpCacheDisabled: true, serviceWorkersBlocked: true, networkAllowed: 'fixture-origin-GET-only', reducedMotion: config.reducedMotion },
    viewport: { ...config.viewport, deviceScaleFactor: config.dpr }, release: build.identity, source,
    config: { requestedTrialsPerRoom: config.samples, frameWindowMs: FRAME_WINDOW, p95MinimumCount: P95_MIN, rooms: config.selected.map(({id})=>id) },
    rooms: [], lifecycle: null, lifecycleSkippedReason: config.selected.some(({id})=>id==='tempo')?null:'tempo-route-not-selected',
    earlyField: null, failure: null,
  };
  let browser;
  try {
    try {
      const playwright = require('playwright');
      browser = await playwright[config.engine].launch({
        headless: !config.headed, executablePath: config.executable,
        ...(config.engine === 'chromium' ? { args: ['--disable-dev-shm-usage'], ignoreDefaultArgs: ['--disable-back-forward-cache'] } : {}),
      });
    } catch { report.failure = 'browser-unavailable'; }
    if (browser) {
      report.browser.version = browser.version();
      for (const item of config.selected) {
        const trials = [];
        for (let trial = 1; trial <= config.samples; trial++) {
          try { trials.push(await measure(browser, host, config, item, trial)); }
          catch { trials.push({ trial, status: 'failed', failure: 'browser-context-unavailable', entry: null, turn: null }); }
        }
        const ok = trials.filter(({ status }) => status === 'ok');
        report.rooms.push({ id:item.id, path: item.path, action: item.action, input: item.input ?? 'pointer click', successfulTrials: ok.length, missingOrFailedTrials: trials.length - ok.length,
          interactiveReady: stats(ok.map((trial) => trial.entry.interactiveMs), config.raw),
          dispatchToReady: stats(ok.map((trial) => trial.turn.dispatchToReadyMs), config.raw), trials });
      }
      if (!report.lifecycleSkippedReason) {
        try { report.lifecycle = await lifecycle(browser, host, config); }
        catch { report.lifecycle = { status: 'failed', reason: 'browser-context-unavailable' }; }
      }
      if(config.earlyField){
        try{
          const repeated=[];
          for(let i=1;i<=config.samples;i++)repeated.push(await sustainedEarlyField(browser,host,config,i));
          report.earlyField={trials:repeated,lifecycle:await lifecycle(browser,host,config,EARLY_FIELD)};
        }catch{report.earlyField={failure:'browser-context-unavailable'};}
      }
    }
  } finally {
    await browser?.close();
    host.server.close();
  }
  const json = JSON.stringify(report, null, 2) + '\n';
  if (config.output) await writeFile(config.output, json, { encoding: 'utf8', flag: 'wx' });
  else process.stdout.write(json);
  if (report.failure || report.rooms.some(({ missingOrFailedTrials }) => missingOrFailedTrials) || (!report.lifecycleSkippedReason && report.lifecycle?.status !== 'ok') || config.earlyField&&(report.earlyField?.lifecycle?.status!=='ok'||report.earlyField?.trials?.some(x=>x.status!=='ok'))) process.exitCode = 1;
})().catch(() => {
  // Do not print raw exception strings: they can contain workspace or browser paths.
  process.stderr.write('Capture could not start. Check arguments, dist build, browser installation and output location.\n');
  process.exitCode = 1;
});
