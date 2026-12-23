'use strict';
// M439: sourced pedagogical distinctions implemented in original simulated cases,
// tested with actual Canvas touch and keyboard-only native fallback.
const A = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const Type = { chromium, webkit }[engine];
A.ok(Type, 'Set QA_BROWSER=chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const repository = path.resolve(__dirname, '..');
const room = '/classroom-evidence-lab.html';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json'
};
async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || process.env.QA_APP_ROOT || repository);
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/favicon.ico') return res.writeHead(204).end();
      if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
      const target = await realpath(path.resolve(root, '.' + pathname));
      if (!target.startsWith(root + path.sep)) return res.writeHead(404).end();
      const bytes = await readFile(target);
      res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream',
        'Content-Length': bytes.length, 'Cache-Control': 'no-store' }).end(req.method === 'HEAD' ? undefined : bytes);
    } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
  });
  await new Promise((yes, no) => server.once('error', no).listen(port, '127.0.0.1', yes));
  return { server, root, origin: 'http://127.0.0.1:' + server.address().port };
}
function probe(noCanvas) {
  const mark = window.m439qa = {touch:[], press:[], selectChanges:[], play:[], audio:[], storage:[], history:[], db:[], beacon:[]};
  if (noCanvas) {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(...a) {
      return this.id.startsWith('cda-') ? null : original.apply(this,a);
    };
  }
  const nameOf = e => e.target.closest('[id]')?.id || '';
  document.addEventListener('touchstart',e => {
    if (e.isTrusted) mark.touch.push(nameOf(e));
  },{capture:true,passive:true});
  document.addEventListener('keydown',e => {
    if (e.isTrusted) mark.press.push([nameOf(e), e.key]);
  },true);
  document.addEventListener('change',e=>{
    const id=nameOf(e);
    if (e.isTrusted && id.startsWith('cda-')) mark.selectChanges.push([id,e.target.value]);
  },true);
  document.addEventListener('play',e => mark.play.push(nameOf(e)),true);
  for (const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext','Audio']) {
    const C = window[name];
    if (typeof C === 'function') window[name] = new Proxy(C, {construct(target,args,newTarget) {
      mark.audio.push(name);
      return Reflect.construct(target,args,newTarget);
    }});
  }
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function(...args) { mark.play.push('call'); return play.apply(this,args); };
  for (const name of ['getItem','setItem','removeItem','clear']) {
    const method = Storage.prototype[name];
    Storage.prototype[name] = function(...args) { mark.storage.push(name); return method.apply(this,args); };
  }
  for (const name of ['pushState','replaceState']) {
    const method = History.prototype[name];
    History.prototype[name] = function(...args) { mark.history.push(name); return method.apply(this,args); };
  }
  for (const name of ['open','deleteDatabase']) {
    const method = IDBFactory.prototype[name];
    IDBFactory.prototype[name] = function(...args) { mark.db.push(name); return method.apply(this,args); };
  }
  const sendBeacon = Navigator.prototype.sendBeacon;
  if (sendBeacon) Navigator.prototype.sendBeacon = function(...args) {
    mark.beacon.push(String(args[0])); return sendBeacon.apply(this,args);
  };
}
const roles = ['immediate','retention','transfer','claim'];
const bays = roles.slice(0,3);
const choiceIds = ['now-new','later-new','later-transfer','later-cued','later-repeat','now-cued','later-unlinked','later-moved-target'];
// Authored-fixture oracle, never read production answer keys or grading code.
// Timing is fictional: adjacent independent, later same-target fresh and
// unprompted, and later changed application are distinct evidence classes.
const wanted = {immediate:'now-new',retention:'later-new',transfer:'later-transfer',claim:'bounded'};
const displayOrder = {
  guide:['now-cued','later-moved-target','later-new','later-repeat','now-new','later-unlinked','later-transfer','later-cued'],
  transfer:['later-transfer','later-unlinked','later-repeat','now-new','later-moved-target','later-cued','later-new','now-cued']
};
const q = (p,id) => p.locator('#cda-'+id);
const summary = p => q(p,'annex').locator(':scope > summary');
const active = p => p.evaluate(() => document.activeElement?.id);
const fire = (loc,mode) => mode === 'touch' ? loc.tap() : loc.press('Enter');

async function original(p) {
  return p.evaluate(() => Object.fromEntries(
    ['#cel-arrival','#cel-draft','#cel-result','#cel-audio-status','#cel-status','#cel-station',
      '#cpf-annex','#cpf-case','#cpf-station','#cpf-draft','#cpf-result'].map(k => {
      const el=document.querySelector(k);
      return [k, el ? [el.textContent,el.value,el.disabled,el.hidden,el.open,{...el.dataset}] : null];
    })));
}
async function sideEffects(p) {
  const actual = await p.evaluate(() => {
    const {play,audio,storage,history,db,beacon} = window.m439qa;
    return {play,audio,storage,history,db,beacon,entries:[localStorage.length,sessionStorage.length],
      cookie:document.cookie,hash:location.hash};
  });
  A.deepEqual(actual,{play:[],audio:[],storage:[],history:[],db:[],beacon:[],entries:[0,0],cookie:'',hash:''});
}
async function events(p) {
  return p.evaluate(() => ({canvasTaps:m439qa.touch.filter(id=>id==='cda-canvas').length,
    enters:m439qa.press.filter(([id,key])=>id.startsWith('cda-')&&key==='Enter').length,
    tabs:m439qa.press.filter(([,key])=>key==='Tab').length,
    arrows:m439qa.press.filter(([id,key])=>id.startsWith('cda-')&&/^Arrow(?:Up|Down)$/.test(key)).length,
    trustedSelectIds:[...new Set(m439qa.selectChanges.map(([id])=>id))].sort()}));
}
async function openPage(browser,origin,obs,mode) {
  const context = await browser.newContext({viewport:{width:320,height:568},hasTouch:mode==='touch',
    forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce',serviceWorkers:'block'});
  const own={requests:[]};
  try {
    const p = await context.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror',e=>obs.errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error'||/ResizeObserver loop/i.test(m.text()))obs.errors.push(m.text());});
    p.on('response',r=>{if(r.status()>=400)obs.http.push([r.status(),r.url()]);});
    await context.route('**/*',r=>{
      const req=r.request(), target=new URL(req.url());
      own.requests.push(target.pathname);
      if (req.resourceType()==='media'||/\.(?:flac|wav|mp3|ogg|m4a|mp4|webm|opus)$/i.test(target.pathname)) obs.media.push(target.pathname);
      if (target.origin!==origin) obs.external.push([req.method(),req.url()]);
      if (!['GET','HEAD'].includes(req.method())) obs.methods.push([req.method(),req.url()]);
      return target.origin===origin&&['GET','HEAD'].includes(req.method()) ? r.continue() : r.abort();
    });
    await p.addInitScript(probe,mode==='noCanvas');
    A.equal((await p.goto(origin+room))?.status(),200);
    await p.waitForFunction(()=>document.querySelector('#cel-station')?.options.length>0);
    return {p,context,own};
  } catch (e) { await context.close(); throw e; }
}
async function geometry(p) {
  return q(p,'canvas').evaluate(async el=>{
    const {delayAuditGeometry}=await import('/src/classroom-delay-audit-view.js');
    const {width,height}=el.getBoundingClientRect();
    const ticketIds=[...document.querySelector('#cda-ticket').options].map(o=>o.value).filter(Boolean);
    const arrival = document.querySelector('#cda-annex').dataset.arrival;
    const g=delayAuditGeometry(width,height,arrival,ticketIds);
    return {bays:g.bays,tickets:g.tickets,width,height};
  });
}
async function checkGeometry(p) {
  const {bays:b,tickets:t,width,height}=await geometry(p);
  A.deepEqual(b.map(x=>x.id).sort(),[...bays].sort());
  A.deepEqual(t.map(x=>x.id).sort(),[...choiceIds].sort());
  const all=[...b,...t];
  const overlap=(a,b)=>a.left < b.left+b.width && b.left < a.left+a.width &&
    a.top < b.top+b.height && b.top < a.top+a.height;
  for (const hit of all) {
    A.ok(hit.width>=43.99&&hit.height>=43.99,'projected target below 44px '+JSON.stringify(hit));
    A.ok(hit.left>=-0.01&&hit.top>=-0.01&&hit.left+hit.width<=width+.01&&hit.top+hit.height<=height+.01,
      'projected target outside Canvas '+JSON.stringify({hit,width,height}));
    A.ok(hit.x>=hit.left&&hit.x<=hit.left+hit.width&&hit.y>=hit.top&&hit.y<=hit.top+hit.height,
      'projected center is not inside target '+JSON.stringify(hit));
    A.ok(all.every(other=>other===hit||!overlap(hit,other)),'projected targets overlap '+hit.id);
  }
  return Math.min(...all.flatMap(x=>[x.width,x.height]));
}
async function viewport(p,width,fallback) {
  await p.setViewportSize({width,height:568});
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  A.deepEqual(await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[width,width],'room overflow at '+width);
  const controls=await q(p,'annex').evaluate(el=>[...el.querySelectorAll('summary,select,button')].filter(e=>e.getClientRects().length)
    .map(e=>{const r=e.getBoundingClientRect();return [e.id||e.tagName,r.width,r.height];}));
  A.ok(controls.length>=8,'annex lacks native equivalent controls');
  for(const item of controls) A.ok(item[1]>=43.99&&item[2]>=43.99,'small native target at '+width+': '+item);
  return {width,nativeMinimum:Math.min(...controls.flatMap(a=>a.slice(1))),
    canvasMinimum:fallback?null:await checkGeometry(p)};
}
async function raster(p) {
  return q(p,'canvas').evaluate(el=>{
    const d=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
    let hash=2166136261, opaque=0;
    for(let i=0;i<d.length;i++) {
      hash=Math.imul(hash^d[i],16777619);
      if(i%4===3&&d[i]===255) opaque++;
    }
    return {hash:hash>>>0,opaque:opaque/(el.width*el.height)};
  });
}
async function tapTarget(p,group,id,wasSelected) {
  const c=q(p,'canvas');
  await c.scrollIntoViewIfNeeded();
  const target=(await geometry(p))[group].find(t=>t.id===id);
  A.ok(target,'missing projected '+group+'/'+id);
  const before=await raster(p), trace=await events(p);
  A.ok(before.opaque>.4,'Canvas lacks separately witnessed raster');
  await c.tap({position:{x:target.x,y:target.y}});
  A.equal((await events(p)).canvasTaps,trace.canvasTaps+1,'not an actual trusted Canvas tap');
  if (!wasSelected) {
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
    A.notEqual((await raster(p)).hash,before.hash,'preselect did not visibly repaint '+group+'/'+id);
  }
}
async function pick(p,id,value,mode) {
  const loc=q(p,id);
  if(mode==='touch') await loc.selectOption(value);
  else {
    const {current,next}=await loc.evaluate((e,want)=>({current:e.selectedIndex,next:[...e.options].findIndex(o=>o.value===want)}),value);
    A.ok(current>=0&&next>=0,'missing keyboard choice '+id+'/'+value);
    if(current!==next) {
      const pos=await p.evaluate(()=>m439qa.selectChanges.length);
      await loc.focus();
      for(let i=0;i<Math.abs(next-current);i++) await p.keyboard.press(next>current?'ArrowDown':'ArrowUp');
      A.deepEqual(await p.evaluate(i=>m439qa.selectChanges.slice(i).at(-1),pos),['cda-'+id,value],
        'select must report a trusted keyboard event');
    }
  }
  A.equal(await loc.inputValue(),value);
}
const arrival = p => q(p,'annex').getAttribute('data-arrival');
const result = p => q(p,'result').getAttribute('data-outcome');
const state = p => q(p,'draft').evaluate((el,bays)=>Object.fromEntries([...bays.map(k=>[k,
  el.querySelector('[data-bay="'+k+'"]')?.dataset.ticket||null]),['claim',el.dataset.claim||null]]),bays);
const empty = Object.fromEntries(roles.map(k=>[k,null]));
async function blank(p) {
  A.deepEqual(await state(p),empty,'expected blank draft');
  A.equal(await result(p),null);
  A.ok(await q(p,'result').isHidden());
}
async function go(p,bay,mode) {
  const old=await state(p), oldArrival=await arrival(p), oldResult=await result(p);
  if(mode==='touch') await tapTarget(p,'bays',bay,(await q(p,'bay').inputValue())===bay);
  else await pick(p,'bay',bay,mode);
  A.equal(await q(p,'bay').inputValue(),bay);
  A.equal(await arrival(p),oldArrival,'spatial preselect navigated implicitly');
  A.deepEqual(await state(p),old,'spatial preselect wrote implicitly');
  A.equal(await result(p),oldResult,'spatial preselect changed grade');
  if(await q(p,'go').isEnabled()) {
    await fire(q(p,'go'),mode);
    A.equal(await active(p),'cda-arrival','arrival lacks keyboard focus');
  }
  A.equal(await arrival(p),bay);
  A.deepEqual(await state(p),old,'travel changed draft');
  A.equal(await result(p),oldResult,'travel changed grade');
}
async function write(p,bay,value,mode) {
  const old=await state(p), oldResult=await result(p);
  A.equal(await arrival(p),bay);
  if(mode==='touch') await tapTarget(p,'tickets',value,(await q(p,'ticket').inputValue())===value);
  else await pick(p,'ticket',value,mode);
  A.equal(await q(p,'ticket').inputValue(),value);
  A.equal(await arrival(p),bay,'selecting a ticket navigated implicitly');
  A.deepEqual(await state(p),old,'selecting a ticket may not mount evidence');
  A.equal(await result(p),oldResult);
  const before = mode==='touch' && old[bay]===null ? await raster(p) : null;
  await fire(q(p,'place'),mode);
  if(before) {
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
    A.notEqual((await raster(p)).hash,before.hash,'mount did not draw the received evidence in the room');
  }
  A.deepEqual(await state(p),{...old,[bay]:value},'independent explicit mount must change only one bay');
  if (old[bay]!==value) A.equal(await result(p),null,'mounted edit did not clear stale receipt');
}
async function grade(p,wrong,mode) {
  await fire(q(p,'check'),mode);
  A.equal(await result(p),wrong?'revise':'pass');
  await q(p,'result').waitFor({state:'visible'});
  const rows=await q(p,'result').locator('[data-bay][data-ok]').evaluateAll(nodes=>nodes.map(e=>
    [e.dataset.bay,e.dataset.ok,e.textContent.trim()]));
  A.deepEqual(rows.map(r=>r[0]).sort(),[...roles].sort(),'each rubric essential must be evaluated separately');
  for(const [bay,passed,text] of rows) {
    A.equal(passed,String(bay!==wrong),'wrong score for '+bay);
    A.match(text,/\p{Script=Han}/u,'result lacks readable local feedback');
  }
}
async function partial(p,mode) {
  if(await q(p,'check').isEnabled()) {
    await fire(q(p,'check'),mode);
    A.equal(await result(p),'incomplete');
    A.equal(await q(p,'result').locator('[data-ok]').count(),0,'incomplete draft disclosed case answers');
  }
}
async function runCase(p,id,mode,expanded) {
  A.equal(await q(p,'case').inputValue(),id);
  const labels=await q(p,'options').locator('[data-ticket]').evaluateAll(items=>items.map(item=>[item.dataset.ticket,item.textContent.trim()]));
  A.deepEqual(labels.map(x=>x[0]),displayOrder[id], 'labels rotate between cases rather than teach slot positions');
  for(const [,text] of labels) A.match(text,/\p{Script=Han}{2}/u,'native records must carry readable evidence');
  const field = Object.fromEntries(await q(p,'options').locator('[data-ticket]').evaluateAll(items=>items.map(item=>[
    item.dataset.ticket,[...item.querySelectorAll('dd')].map(dd=>dd.textContent)
  ])));
  for(const [tid,parts] of Object.entries(field)) {
    A.equal(parts.length,4,'evidence ledger lacks independent time/task/cue/record fields '+tid);
    A.match(parts[0],tid.startsWith('now-')?/本课结束当堂/:id==='guide'?/七天后/:/十四天后/);
  }
  A.match(field['now-new'][1],/未见/);
  A.match(field['later-new'][1],/未见/);
  A.match(field['later-transfer'][1],/合奏接入|排练交接/);
  A.match(field['later-cued'][2],/作答前.*(?:亮起|标签)/);
  A.match(field['later-repeat'][1],/课堂.*(?:带做|分析)/);
  A.match(field['later-unlinked'][3],/匿名.*(?:无法|不能)对回/);
  if(id==='transfer') {
    A.match(field['now-new'][3],/第二条错/,'keep the independent, imperfect immediate result');
    A.match(field['later-new'][1],/D→G.*D→Em/);
    A.match(field['later-transfer'][1],/F→B♭.*F→Gm/,'transfer uses fresh chords as well as a new task format');
  }
  const before=await state(p);
  A.deepEqual(before,empty);
  await partial(p,mode);
  for(const bay of bays) {
    await go(p,bay,mode);
    await write(p,bay,wanted[bay],mode);
    await partial(p,mode);
  }
  await pick(p,'claim',wanted.claim,mode);
  A.deepEqual(await state(p),wanted);
  await grade(p,null,mode);
  // Every false plan changes exactly one independent criterion. Exercise
  // cue-dependent vs temporally matched, literal repetition vs fresh, context
  // change vs target change and unseen longer delay without a linked baseline.
  const foils=expanded ? {
    immediate:['now-cued','later-new'],
    retention:['now-new','later-cued','later-repeat','later-unlinked','later-transfer','later-moved-target'],
    transfer:['later-new','later-moved-target'],
    claim:['growth','universal']
  } : {retention:['later-cued','later-repeat','later-transfer'],transfer:['later-moved-target'],claim:['growth']};
  const checks=[];
  for (const bay of Object.keys(foils)) {
    if(bay!=='claim') await go(p,bay,mode);
    for(const foil of foils[bay]) {
      if(bay==='claim') await pick(p,'claim',foil,mode);
      else await write(p,bay,foil,mode);
      A.deepEqual(await state(p),{...wanted,[bay]:foil});
      await grade(p,bay,mode);
      checks.push([bay,foil]);
    }
    if(bay==='claim') await pick(p,'claim',wanted.claim,mode);
    else await write(p,bay,wanted[bay],mode);
  }
  await grade(p,null,mode);
  return {exclusiveFoils:checks,records:labels};
}
async function tabReach(p,id) {
  await summary(p).focus();
  for(let n=0;n<15;n++) {
    if(await active(p)==='cda-'+id) {
      const ring=await q(p,id).evaluate(e=>{const s=getComputedStyle(e);return [e.matches(':focus-visible'),s.outlineStyle,parseFloat(s.outlineWidth)];});
      A.ok(ring[0]&&ring[1]!=='none'&&ring[2]>=2,'missing visible keyboard focus '+JSON.stringify(ring));
      return;
    }
    await p.keyboard.press('Tab');
  }
  A.fail('real Tab navigation could not reach '+id);
}
async function openAnnex(p,mode,fallback) {
  A.equal(await q(p,'annex').count(),1,'no M439 optional annex on the served tree');
  A.equal(await q(p,'annex').getAttribute('open'),null,'annex is optional on entry');
  A.equal(await q(p,'host').locator('select,button,canvas').count(),0,'dormant annex was mounted silently');
  await fire(summary(p),mode);
  await q(p,'case').waitFor({state:'visible'});
  if(fallback) {
    await q(p,'fallback').waitFor({state:'visible'});
    A.ok(await q(p,'canvas').isHidden(),'unavailable Canvas still occupies the view');
  } else {
    await p.waitForFunction(()=>document.querySelector('#cda-canvas')?.dataset.renderer==='perspective');
    A.ok(await q(p,'fallback').isHidden());
  }
  await blank(p);
}
async function one(browser,origin,obs,mode) {
  const {p,context,own}=await openPage(browser,origin,obs,mode);
  const fallback=mode!=='touch';
  try {
    const initial=await original(p);
    const assets=()=>[...new Set(own.requests.filter(s=>s.startsWith('/src/classroom-delay-audit')))].sort();
    A.deepEqual(assets(),[],'annex resources fetched implicitly');
    await sideEffects(p);
    const initialRequests=own.requests.length;
    await openAnnex(p,mode,fallback);
    if(mode==='forced') A.ok(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches));
    const screens=[];
    for(const width of [264,1366,320]) screens.push(await viewport(p,width,fallback));
    if(fallback) await tabReach(p,'bay');
    else {
      const box=await geometry(p);
      const corners=[[5,5],[box.width-5,5]];
      const old=await state(p), dock=await arrival(p), choice=await q(p,'ticket').inputValue(), trace=await events(p);
      for(const [x,y] of corners) {
        A.ok([...box.bays,...box.tickets].every(r=>!(x>=r.left&&x<r.left+r.width&&y>=r.top&&y<r.top+r.height)));
        await q(p,'canvas').tap({position:{x,y}});
      }
      A.equal((await events(p)).canvasTaps,trace.canvasTaps+2);
      A.equal(await arrival(p),dock);
      A.equal(await q(p,'ticket').inputValue(),choice);
      A.deepEqual(await state(p),old,'exact out-of-target taps wrote a ticket');
    }
    const guide=await runCase(p,'guide',mode,true);
    await pick(p,'case','transfer',mode);
    await blank(p);
    const transfer=await runCase(p,'transfer',mode,true);
    A.notDeepEqual(transfer.records,guide.records,'transfer silently reused immediate case ledger');
    await fire(q(p,'reset'),mode);
    await blank(p);
    await pick(p,'case','guide',mode);
    A.deepEqual(await state(p),wanted,'isolated transfer reset erased the separate guide draft');
    A.equal(await result(p),null,'returning to a case reused a stale receipt');
    await fire(summary(p),mode);
    A.equal(await q(p,'annex').getAttribute('open'),null);
    if(fallback) A.equal(await summary(p).evaluate(e=>e===document.activeElement),true,'close loses keyboard focus');
    await fire(summary(p),mode);
    await q(p,'case').waitFor({state:'visible'});
    A.deepEqual(await state(p),wanted,'closing the optional annex erased case draft');
    await pick(p,'case','transfer',mode);
    await blank(p);
    await sideEffects(p);
    A.deepEqual(await original(p),initial,'optional annex changed an old classroom or prompt-fade task');
    const observed=await events(p);
    if (!fallback) A.ok(observed.canvasTaps>=26,'missing actual spatial interactions');
    else {
      A.ok(observed.tabs>=1&&observed.arrows>=18&&observed.enters>=15&&observed.canvasTaps===0,'native fallback not exercised');
      A.deepEqual(observed.trustedSelectIds,['cda-bay','cda-case','cda-claim','cda-ticket']);
    }
    const fetched=assets();
    const expectedAssets=['/src/classroom-delay-audit-game.js','/src/classroom-delay-audit-view.js',
      '/src/classroom-delay-audit.css','/src/classroom-delay-audit.js'].sort();
    A.deepEqual(fetched,expectedAssets,'lazy assets not independently witnessed');
    A.deepEqual(own.requests.slice(initialRequests).sort(),expectedAssets,'unexpected request beyond four opt-in resources');
    // Fresh reload confirms no fake passage of real wall-clock time and
    // no durable case, draft or pass receipt.
    A.equal((await p.reload())?.status(),200);
    await openAnnex(p,mode,fallback);
    A.equal(await q(p,'case').inputValue(),'guide');
    await pick(p,'case','transfer',mode);
    await blank(p);
    await sideEffects(p);
    return {mode,screens,observed,fetched,guide:{exclusiveFoils:guide.exclusiveFoils},transfer:{exclusiveFoils:transfer.exclusiveFoils},
      coldReload:true,legacyStateUnchanged:true};
  } finally { await context.close(); }
}

(async()=>{
  let browser,local;
  try {
    local=await host();
    browser=await Type.launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
      args:engine==='chromium'?['--disable-dev-shm-usage']:[]});
    const obs={errors:[],http:[],external:[],media:[],methods:[]};
    const variants=[];
    for(const mode of ['touch','noCanvas','forced']) variants.push(await one(browser,local.origin,obs,mode));
    A.deepEqual(obs,{errors:[],http:[],external:[],media:[],methods:[]});
    console.log(JSON.stringify({engine,version:browser.version(),serve:process.env.QA_STATIC_DIR?'static':'source',
      variants,observed:obs,storageAccess:0,mediaAttempts:0,realElapsedTimeOrLearningOutcomeVerified:false}));
  } finally {
    await browser?.close();
    if(local?.server.listening) await new Promise((yes,no)=>local.server.close(e=>e?no(e):yes()));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
