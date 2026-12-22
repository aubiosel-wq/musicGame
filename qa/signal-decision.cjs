'use strict';

// M406: native input and independent oracle for the authored threshold-policy
// exercise. This fixture never imports the room model or supplies fake outcomes.
const A = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const Type = { chromium, webkit }[engine];
A.ok(Type, 'Set QA_BROWSER to chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const repository = path.resolve(__dirname, '..');
const parentRoom = '/masking-control.html';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2',
};

// H / M / F / CR, independently calculated from the authored counts.
const cases = {
  guide: {
    present: [4,4,12], absent: [12,4,4], missCost: 2, falseAlarmCost: 1,
    winner: 2, scores: [[20,0,20,0],[16,4,8,12],[12,8,4,16],[0,20,0,20]], costs: [20,16,20,40],
  },
  transfer: {
    present: [2,5,13], absent: [13,5,2], missCost: 1, falseAlarmCost: 3,
    winner: 3, scores: [[20,0,20,0],[18,2,7,13],[13,7,2,18],[0,20,0,20]], costs: [60,23,13,20],
  },
};
const hash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0,16);
async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || repository);
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/favicon.ico') return res.writeHead(204).end();
      if (req.method !== 'GET') return res.writeHead(405).end();
      const target = await realpath(path.resolve(root, '.' + pathname));
      if (!target.startsWith(root + path.sep)) return res.writeHead(404).end();
      res.writeHead(200, {'Content-Type': mime[path.extname(target)] || 'application/octet-stream',
        'Cache-Control': 'no-store'}).end(await readFile(target));
    } catch { res.writeHead(404).end(); }
  });
  const listening = once(server, 'listening');
  server.listen(port, '127.0.0.1');
  await listening;
  return { server, root, origin: 'http://127.0.0.1:' + server.address().port };
}
const id = (p, selector) => p.locator('#sd-' + selector);
const open = p => p.locator('#sd-toggle');
const panel = p => p.locator('#signal-decision');

async function fresh(browser, origin, observations, noCanvas) {
  const context = await browser.newContext({viewport: {width: 320, height: 780},
    reducedMotion: 'reduce', forcedColors: noCanvas ? 'active' : 'none',
    hasTouch: !noCanvas, serviceWorkers: 'block'});
  try {
    const p = await context.newPage();
    p.setDefaultTimeout(7500);
    p.on('pageerror', e => observations.errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') observations.console.push(m.text()); });
    p.on('request', req => {
      const u = new URL(req.url());
      if (u.origin !== origin || req.method() !== 'GET') observations.external.push([req.method(),req.url()]);
      if (/\.(flac|wav|mp3|ogg|mp4|webm|m4a|aac)$/i.test(u.pathname) || req.resourceType() === 'media')
        observations.media.push(req.url());
    });
    p.on('response', res => { if (res.status() >= 400) observations.http.push([res.status(), res.url()]); });
    await context.route('**/*', r => {
      const req = r.request();
      return new URL(req.url()).origin === origin && req.method() === 'GET' ? r.continue() : r.abort();
    });
    await p.addInitScript(disable => {
      const probe = globalThis.__sdQA = {keys: [], touches: [], starts: 0, audio: 0, writes: 0, microphone: 0};
      const target = e => e.target?.id || e.target?.name || e.target?.dataset?.sdThreshold || e.target?.dataset?.sdCase || null;
      addEventListener('keydown', e => { if (e.isTrusted) probe.keys.push([e.key,target(e)]); }, true);
      addEventListener('pointerdown', e => {
        if (e.isTrusted && e.pointerType === 'touch') probe.touches.push(target(e));
      }, true);
      if (disable) HTMLCanvasElement.prototype.getContext = () => null;
      for (const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']) {
        const real = globalThis[name];
        if (typeof real !== 'function') continue;
        globalThis[name] = new Proxy(real, {construct (C,args) { probe.audio++; return Reflect.construct(C,args); }});
      }
      const media = globalThis.HTMLMediaElement;
      if (media) {
        const play = media.prototype.play;
        media.prototype.play = function (...args) { probe.starts++; return play.apply(this,args); };
      }
      for (const name of ['setItem','removeItem','clear']) {
        const real = Storage.prototype[name];
        Storage.prototype[name] = function (...args) { probe.writes++; return real.apply(this,args); };
      }
      const d = navigator.mediaDevices;
      if (d && typeof d.getUserMedia === 'function') {
        const real = d.getUserMedia.bind(d);
        d.getUserMedia = (...args) => { probe.microphone++; return real(...args); };
      }
    }, noCanvas);
    A.equal((await p.goto(origin + parentRoom))?.status(), 200);
    await p.waitForFunction(() => document.querySelector('#mc-stage')?.dataset.ready === 'true');
    A.ok(await p.locator('#mc-stage').isVisible(), 'M405 no longer the default');
    A.ok(await open(p).isVisible(), 'M406 optional entry not discoverable');
    return { p, context };
  } catch (e) { await context.close(); throw e; }
}

async function chooseSelect(p, el, value) {
  A.ok(await el.isVisible() && await el.isEnabled(), `Select not available: ${value}`);
  await el.focus();
  const indexes = await el.evaluate((node, value) =>
    [node.selectedIndex, [...node.options].findIndex(option => option.value === value)], String(value));
  A.ok(indexes[1] >= 0, `Native select does not offer ${value}`);
  for (let i = 0; i < Math.abs(indexes[0] - indexes[1]); i++)
    await p.keyboard.press(indexes[0] < indexes[1] ? 'ArrowDown' : 'ArrowUp');
  if (await el.inputValue() !== String(value)) await p.keyboard.press('Enter');
  A.equal(await el.inputValue(), String(value));
}
const key = async el => { await el.focus(); await el.press('Enter'); };

const rail = p => id(p,'rail');
const threshold = (p,t) => p.locator('[data-sd-threshold="' + t + '"]');
const caseControl = (p,c) => p.locator('[data-sd-case="' + c + '"]');
const fields = ['policy','cost','claim'];
const outcomes = ['hit','miss','falseAlarm','correctRejection'];

async function noGrade(p) {
  const el = id(p,'result');
  A.ok(!(await el.isVisible()), 'A verdict was exposed before deliberate Check');
  A.equal(await el.getAttribute('data-passed'), null, 'Stale or premature success flag');
}
async function blank(p) {
  for (const field of fields) A.equal(await id(p,field).inputValue(),'',field + ' was prefilled');
  A.equal(await p.locator('#sd-comparison tbody tr[data-threshold]').count(),0,'Comparison initialized with an unseen or stale receipt');
  for (const t of [1,2,3,4]) A.equal(await threshold(p,t).getAttribute('aria-pressed'),'false','Threshold preselected');
  A.ok(await id(p,'check').isDisabled(),'Check unlocked before both middle comparisons');
  await noGrade(p);
}
async function visibleLedger(p) {
  const details = p.locator('#sd-ledger-details');
  if (!(await details.evaluate(el => el.open))) await key(details.locator('summary'));
  A.ok(await p.locator('#sd-ledger').isVisible(),'Fixed ledger is not reachable by keyboard');
}
async function ledger(p,c,t) {
  const rows = await p.locator('#sd-ledger tr[data-ticket-id]').evaluateAll(nodes => nodes.map(({dataset:d}) =>
    ({id:d.ticketId,level:Number(d.level),present:d.present,yes:d.yes,outcome:d.outcome})));
  A.equal(rows.length,40,'The full fixed ledger must contain 40 tickets');
  A.equal(new Set(rows.map(row=>row.id)).size,40,'Duplicate ledger identity');
  const seen = {present:[0,0,0],absent:[0,0,0],counts:[0,0,0,0]};
  const base=[];
  for (const row of rows) {
    A.match(row.id,new RegExp('^'+(c==='guide'?'G':'T')+'(?:0[1-9]|[1-3][0-9]|40)$'));
    A.ok([1,2,3].includes(row.level));
    A.ok(['true','false'].includes(row.present));
    const present = row.present === 'true';
    seen[present ? 'present' : 'absent'][row.level-1]++;
    base.push([row.id,row.level,present]);
    if (t === null) {
      A.equal(row.yes,'',row.id+' assigned a report before any threshold');
      A.equal(row.outcome,'',row.id+' given a tray before any threshold');
    } else {
      const yes = row.level >= t;
      const i = present ? Number(!yes) : 2 + Number(!yes);
      seen.counts[i]++;
      A.equal(row.yes,String(yes),row.id+' inclusive boundary or independently overridden by identity');
      A.equal(row.outcome,outcomes[i],row.id+' classified into incorrect tray');
    }
  }
  const expected = cases[c];
  A.deepEqual(seen.present,expected.present);
  A.deepEqual(seen.absent,expected.absent);
  if (t !== null) A.deepEqual(seen.counts,expected.scores[t-1]);
  return base; // Full order, identity, and authored value/truth, not a sum/hash comparison.
}
async function comparison(p,c,t) {
  const expected = cases[c], values = expected.scores[t-1];
  const row = p.locator('#sd-comparison tbody tr[data-threshold="' + t + '"]');
  A.equal(await row.count(),1,'Expected exactly one comparison row for threshold '+t);
  const get = async field => {
    const cell = row.locator('[data-column="'+field+'"]');
    A.ok(await cell.isVisible(),'Comparison is not readable: '+field);
    const value = (await cell.innerText()).trim();
    A.match(value,/^\d+(?:\s*\/\s*40)?$/, 'Comparison not an integer/count: '+field+'='+value);
    return Number(value.split('/')[0].trim());
  };
  for (const [i,what] of outcomes.entries()) {
    A.equal(await get(what),values[i],c+' threshold '+t+' '+what);
    const tray = p.locator('[data-sd-outcome="'+what+'"] output');
    A.ok(await tray.isVisible(),'Outcome tray hidden: '+what);
    A.equal(Number((await tray.innerText()).trim()),values[i],c+' live tray '+what);
  }
  const correct = await get('correct');
  A.equal(correct,values[0]+values[3]);
  A.equal(await row.locator('[data-column=cost]').count(),0,'The task leaked total loss into observation');
  const cost = values[1]*expected.missCost+values[2]*expected.falseAlarmCost;
  A.equal(cost,expected.costs[t-1]);
  return {correct,cost};
}
async function fit(p, noCanvas) {
  const sizes = await p.evaluate(() => ({
    viewport: innerWidth,
    page: document.documentElement.scrollWidth,
    controls: [...document.querySelectorAll('#signal-decision summary,#signal-decision button,#signal-decision input,#signal-decision select')]
      .filter(el=>el.getClientRects().length)
      .map(el=>{const r=el.getBoundingClientRect();return [el.id||el.dataset.sdThreshold||el.dataset.sdCase||el.tagName,r.width,r.height];})
  }));
  A.equal(sizes.viewport,320);
  A.equal(sizes.page,320,'Wide document in '+(noCanvas ? 'keyboard' : 'touch')+' decision case');
  A.ok(sizes.controls.length>=12);
  for (const [name,w,h] of sizes.controls) A.ok(Math.min(w,h)>=44,name+' target under 44 CSS px: '+w+' x '+h);
  return Math.min(...sizes.controls.flatMap(row=>row.slice(1)));
}
async function chooseThreshold(p,t,spatial) {
  const button = threshold(p,t);
  if (spatial) {
    const c = id(p,'canvas');
    await c.scrollIntoViewIfNeeded();
    const b=await c.boundingBox();
    A.ok(b&&b.width>=176&&b.height>=140,'Room spatial rail is not sized for native taps');
    const colors = await c.evaluate(canvas => {
      const px = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      const colors=new Set();
      for(let i=0;i<px.length;i+=4*149) colors.add(px.slice(i,i+4).join(','));
      return colors.size;
    });
    A.ok(colors>=12,'No layered spatial paint');
    await c.tap({position:{x:b.width*(2*t-1)/8,y:b.height*.20}});
  } else {
    await key(button);
  }
  await p.waitForFunction(t=>Number(document.querySelector('#sd-rail')?.dataset.threshold)===t,t);
  A.equal(await button.getAttribute('aria-pressed'),'true','Spatial/native threshold state not reflected in native control');
  for (const other of [1,2,3,4].filter(v=>v!==t))
    A.equal(await threshold(p,other).getAttribute('aria-pressed'),'false','Two thresholds selected at once');
  if (spatial) await p.waitForFunction(t=>Number(document.activeElement?.dataset.sdThreshold)===t,t,{timeout:2000});
}
async function configure(p,t,cost,claim) {
  await chooseSelect(p,id(p,'policy'),t);
  const field=id(p,'cost');
  await field.focus();
  await field.press('Control+a');
  await field.press('Backspace');
  await p.keyboard.type(String(cost));
  A.equal(await field.inputValue(),String(cost));
  await chooseSelect(p,id(p,'claim'),claim);
  await noGrade(p);
}
async function grade(p,axes) {
  const check=id(p,'check');
  A.ok(await check.isEnabled(),'Grader did not unlock after both comparisons plus complete draft');
  await key(check);
  const result=id(p,'result');
  A.ok(await result.isVisible());
  A.equal(await result.getAttribute('data-passed'),String(axes.every(Boolean)));
  const values=await result.locator('[data-sd-axis]').evaluateAll(nodes=>Object.fromEntries(nodes.map(el=>
    [el.dataset.sdAxis,el.dataset.passed])));
  A.deepEqual(values,Object.fromEntries(['policy','cost','claim'].map((s,i)=>[s,String(axes[i])])), 'Independent axes not preserved');
}

async function runCase(p,c,spatial) {
  await p.waitForFunction(c=>document.querySelector('#sd-rail')?.dataset.case===c,c);
  A.equal(await rail(p).getAttribute('data-renderer'),spatial?'canvas':'fallback');
  A.equal(await id(p,'canvas').isVisible(),spatial);
  A.equal(await id(p,'fallback').isVisible(),!spatial);
  A.equal((await id(p,'miss-cost').innerText()).trim(),String(cases[c].missCost));
  A.equal((await id(p,'false-alarm-cost').innerText()).trim(),String(cases[c].falseAlarmCost));
  await blank(p);
  const minControlPx=await fit(p,!spatial);
  await visibleLedger(p);
  const frozen=await ledger(p,c,null);
  const order=spatial?[1,4,2,3]:[4,1,3,2];
  const byThreshold={};
  for (const [i,t] of order.entries()) {
    await chooseThreshold(p,t,spatial);
    A.deepEqual(await ledger(p,c,t),frozen,'Standing order, level or truth changed at threshold '+t);
    byThreshold[t]=await comparison(p,c,t);
    A.equal(await p.locator('#sd-comparison tbody tr[data-threshold]').count(),i+1,'An unvisited comparison was filled');
    A.ok(await id(p,'check').isDisabled(),'Grader unlocked without the complete draft');
    if (i<3)
      for (const field of fields) A.ok(await id(p,field).isDisabled(),'Two middles are required to open '+field);
    await noGrade(p);
  }
  A.equal(byThreshold[2].correct,byThreshold[3].correct,'Expected equal-accuracy foil');
  A.notEqual(byThreshold[2].cost,byThreshold[3].cost,'Equal accuracy incorrectly implies equal penalty');
  const {winner,costs}=cases[c], alternate=winner===2?3:2, cost=costs[winner-1];
  const inaccurate=costs[alternate-1];
  // All alternatives intentionally use the correct numerical cost for their
  // own threshold; only the policy axis should fail.
  for (const t of [1,4,alternate]) {
    await configure(p,t,costs[t-1],'criterion');
    await grade(p,[false,true,true]);
  }
  await configure(p,winner,inaccurate,'criterion');
  await grade(p,[true,false,true]);
  for (const claim of ['accuracy','sensitivity']) {
    await configure(p,winner,cost,claim);
    await grade(p,[true,true,false]);
  }
  await configure(p,winner,cost,'criterion');
  await grade(p,[true,true,true]);
  A.equal(await rail(p).getAttribute('data-threshold'),String(order.at(-1)), 'Submitting a policy mutated the inspection threshold');
  A.deepEqual(await ledger(p,c,order.at(-1)),frozen,'Submitting the draft mutated the authored evidence');
  return {id:c,minControlPx,evidence: hash(frozen),rows:frozen.length,ticketChecks:40*4,
    chosen:winner,compared:order.map(t=>[t,byThreshold[t]]),allAndNoneRejected:true,
    alternateMiddleRejected:true,arithmeticCheckedSeparately:true,accuracyAndSensitivityClaimsRejected:true};
}
async function flow(browser,origin,obs,spatial) {
  const {p,context}=await fresh(browser,origin,obs,!spatial);
  try {
    A.ok(!await panel(p).evaluate(el=>el.open),'Optional mode opens on M405 default load');
    A.ok(!await rail(p).isVisible(),'Hidden mode visually competes with M405');
    if (spatial) await open(p).tap();
    else await key(open(p)); // Browser-owned <details>, not programmatic open.
    await p.waitForFunction(()=>document.querySelector('#signal-decision')?.open===true);
    await rail(p).waitFor({state:'visible'});
    A.ok(await p.locator('#mc-stage').isVisible(),'Opening optional mode hid the original room');
    A.equal(await p.locator('#mc-stage').getAttribute('data-case'),'guide');
    if (!spatial) {
      const before=caseControl(p,'guide');
      await before.focus();
      await p.keyboard.press('Tab');
      A.ok(await caseControl(p,'transfer').evaluate(el=>el===document.activeElement),'No genuine case Tab path');
      await p.keyboard.press('Enter');
    }
    const completion=await runCase(p,spatial?'guide':'transfer',spatial);
    let sameCaseGuideWitness=null;
    if (spatial) {
      await caseControl(p,'transfer').tap();
      A.equal(await caseControl(p,'transfer').getAttribute('aria-pressed'),'true');
      await blank(p);
      A.notEqual(hash(await ledger(p,'transfer',null)),completion.evidence,'Transfer reuses guide ledger');
      await caseControl(p,'guide').tap();
      A.equal(await caseControl(p,'guide').getAttribute('aria-pressed'),'true');
      await blank(p);
      A.equal(hash(await ledger(p,'guide',null)),completion.evidence,'The guide evidence changed when switching back');
    } else {
      await key(id(p,'reset'));
      A.equal(await id(p,'reset').evaluate(el=>el===document.activeElement),true,'Reset stole native keyboard focus');
      await blank(p);
      A.equal(hash(await ledger(p,'transfer',null)),completion.evidence,'Reset re-drew transfer evidence');
      await key(caseControl(p,'guide'));
      await blank(p);
      const standing=await ledger(p,'guide',null);
      await chooseThreshold(p,2,false);
      A.deepEqual(await ledger(p,'guide',2),standing);
      const stats=await comparison(p,'guide',2);
      sameCaseGuideWitness={evidence:hash(standing),threshold:2,...stats};
    }
    if (spatial) await open(p).tap(); else await key(open(p));
    A.ok(!await panel(p).evaluate(el=>el.open),'Could not close the optional details');
    A.equal(await p.locator('#mc-stage').getAttribute('data-case'),'guide');
    const probe=await p.evaluate(()=>__sdQA);
    const trustedCanvasTaps=probe.touches.filter(x=>x==='sd-canvas').length;
    const trustedEnters=probe.keys.filter(([k])=>k==='Enter').map(([,id])=>id);
    A.equal(trustedCanvasTaps,spatial?4:0);
    if (!spatial) {
      A.ok(probe.keys.some(([k,id])=>k==='Tab'&&id==='guide'),'No trusted Tab observed between cases');
      for (const target of ['sd-toggle','transfer','1','2','3','4','sd-check','sd-reset'])
        A.ok(trustedEnters.includes(target),'No trusted Enter on '+target);
    }
    A.equal(probe.writes,0);
    A.equal(probe.audio,0);
    A.equal(probe.starts,0);
    A.equal(probe.microphone,0);
    return {...completion,renderer:spatial?'canvas':'fallback',trustedCanvasTaps,trustedEnter:trustedEnters.length,
      audioContexts:probe.audio,localWrites:probe.writes,caseResetClean:true,optionalClosed:true,sameCaseGuideWitness};
  } finally { await context.close(); }
}
(async () => {
  let local,browser;
  try {
    local=await host();
    browser=await Type.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      args:engine==='chromium'?['--disable-dev-shm-usage']:[]});
    const obs={errors:[],console:[],http:[],media:[],external:[]};
    const touch=await flow(browser,local.origin,obs,true);
    const keyboard=await flow(browser,local.origin,obs,false);
    A.deepEqual(obs,{errors:[],console:[],http:[],media:[],external:[]});
    A.deepEqual(keyboard.sameCaseGuideWitness,{evidence:touch.evidence,threshold:2,
      ...touch.compared.find(([t])=>t===2)[1]},'Native and spatial routes diverge on the same ledger and threshold');
    console.log(JSON.stringify({engine,version:browser.version(),viewport:320,
      serve:local.root===repository?'source':'static',touch,keyboard,
      fixedTicketChecks:touch.ticketChecks+keyboard.ticketChecks+40,nativeSpatialSameCase:true,observed:obs,
      scope:'two authored decision exercises, no hardware, hearing, or human evidence'}));
  } finally {
    await browser?.close();
    if (local?.server.listening) await new Promise((r,j)=>local.server.close(e=>e?j(e):r()));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
