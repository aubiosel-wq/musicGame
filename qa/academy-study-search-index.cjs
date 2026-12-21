'use strict';
// Deterministic browser operation counts, not milliseconds, FPS, hardware, or learner performance.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createServer } = require('node:http');
const { createReadStream } = require('node:fs');
const { realpath, stat } = require('node:fs/promises');
const { extname, isAbsolute, resolve, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');

const root = resolve(__dirname, '..');
const engine = process.env.QA_BROWSER || 'chromium';
const built = Boolean(process.env.QA_STATIC_DIR);
const port = Number(process.env.QA_PORT || 0);
const baselineRevision = 'af339807c16f99e6d7120ff7344fef213f3ec54c';
const baselineTree = 'ed2158363c52bc2ecd1e79a2e0f2ae88474f07c8';
const query = '#academy-study-filter-query';
const district = '#academy-study-filter-district';
const clear = '#academy-study-filter-clear';
const status = '#academy-study-filter-status';
const toggle = '[data-action="nav-toggle"]';
const links = '#field-study-nav a[data-study-id]';
const types = { '.html':'text/html','.js':'text/javascript','.css':'text/css',
  '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg',
  '.woff2':'font/woff2','.json':'application/json' };

const moduleAt = (dir, file) => import(pathToFileURL(resolve(dir, 'src', file)).href);
function oldText(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu,'')
    .toLowerCase().replace(/♯/g,'#').replace(/♭/g,'b').replace(/[-‐‑–—_/·]+/g,' ')
    .replace(/\s+/g,' ').trim();
}
// Reference: frozen M381 matching semantics, implemented here without either
// production search function. Metadata is shared; the matcher/order oracle is not.
async function makeOracle(dir) {
  const { FIELD_STUDIES } = await moduleAt(dir, 'field-studies.js');
  const { atlasRooms, DISTRICTS } = await moduleAt(dir, 'learning-atlas-model.js');
  const names = new Map(DISTRICTS.map(room => [room.id, room.name]));
  const details = new Map(atlasRooms(FIELD_STUDIES).map(room => [room.id, room]));
  const entries = FIELD_STUDIES.map(({id,file,title}) => {
    const room = details.get(id) || { id, title };
    const effectiveDistrict = id==='learning-atlas' ? null : names.has(room.area) ? room.area : 'field';
    return {id,href:'./'+file,district:effectiveDistrict,
      text:oldText([oldText(room.title),oldText(room.id),room.focus,names.get(room.area),
        room.specialist?.id,room.specialist?.title,room.specialist?.terms,'  '].join(' '))};
  });
  assert.ok(entries.length>=205);
  assert.equal(new Set(entries.map(e=>e.id)).size,entries.length);
  const match = (raw, area) => {
    const phrase = raw.slice(0,120).trim();
    if (phrase && !/[\p{L}\p{N}]/u.test(phrase.normalize('NFKD'))) return [];
    const terms = oldText(phrase).split(' ').filter(Boolean);
    if (phrase && !terms.length) return [];
    return entries.filter(row => (area==='all' || row.district===area)
      && terms.every(term => row.text.includes(term))).map(({id,href})=>[id,href]);
  };
  return {entries,match};
}
async function serve(dir) {
  const server = createServer(async (request,response)=>{
    try {
      if (!['GET','HEAD'].includes(request.method)) return response.writeHead(405).end();
      const path = decodeURIComponent(new URL(request.url,'http://localhost').pathname);
      const file = await realpath(resolve(dir,path==='/'?'index.html':'.'+path));
      if (!file.startsWith(dir+sep)) return response.writeHead(404).end();
      const info = await stat(file);
      if (!info.isFile()) return response.writeHead(404).end();
      response.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream',
        'content-length':info.size,'cache-control':'no-store'});
      if (request.method==='HEAD') return response.end();
      createReadStream(file).on('error',e=>response.destroy(e)).pipe(response);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((accept,reject)=>server.once('error',reject).listen(port,'127.0.0.1',accept));
  return {url:'http://127.0.0.1:'+server.address().port+'/',
    close:()=>new Promise((accept,reject)=>server.close(e=>e?reject(e):accept()))};
}
function instrument() {
  const p=window.studyIndexQA={normalNFKD:0,lower:0,sortRanked:0,events:[],
    documentId:crypto.randomUUID(),hash:0,writes:0,audio:0};
  const normalize=String.prototype.normalize, lower=String.prototype.toLowerCase, sort=Array.prototype.sort;
  String.prototype.normalize=function(...args){ if(args[0]==='NFKD') p.normalNFKD++; return normalize.apply(this,args); };
  String.prototype.toLowerCase=function(...args){p.lower++; return lower.apply(this,args);};
  Array.prototype.sort=function(...args){
    // Other canvas/navigation/automation code may also sort arrays. Count
    // only nontrivial sorts of actual {room, score} ranking records.
    if(this.length>1 && typeof this[0]?.room?.id==='string' &&
      typeof this[0]?.score==='number') p.sortRanked++;
    return sort.apply(this,args);
  };
  for(const method of ['setItem','removeItem','clear']) {
    const original=Storage.prototype[method];
    Storage.prototype[method]=function(...args){p.writes++; return original.apply(this,args);};
  }
  for(const name of ['AudioContext','webkitAudioContext']) {
    const Base=window[name];
    if(Base) window[name]=class extends Base {constructor(...args){super(...args); p.audio++;}};
  }
  addEventListener('hashchange',()=>{p.hash++;});
  for(const name of ['input','change','click','keyup']) addEventListener(name,e=>{
    if (e.target?.matches?.('#academy-study-filter-query,#academy-study-filter-district,#academy-study-filter-clear')) {
      p.events.push({kind:name,target:e.target.id,trusted:e.isTrusted,value:e.target.value,key:e.key??null});
    }
  },true);
}
async function evidence(page) {
  return page.evaluate(()=>{
    const p=window.studyIndexQA;
    return {normalNFKD:p.normalNFKD,lower:p.lower,sortRanked:p.sortRanked,events:p.events.length};
  });
}
async function fixedState(page) {
  return page.evaluate(()=>{
    function contents(s){return Object.fromEntries(Object.keys(s).map(k=>[k,s.getItem(k)]));}
    const p=window.studyIndexQA;
    return {url:location.href,length:history.length,state:history.state,documentId:p.documentId,
      local:contents(localStorage),session:contents(sessionStorage),writes:p.writes,audio:p.audio,hash:p.hash};
  });
}
async function outcome(page, oracle, phrase, area) {
  const expected=oracle.match(phrase,area);
  const view=await page.evaluate(([s,q,d,c,t])=>({
    value:document.querySelector(q).value,area:document.querySelector(d).value,
    found:[...document.querySelectorAll(s)].filter(a=>!a.hidden && !a.closest('[hidden]') && a.getClientRects().length)
      .map(a=>[a.dataset.studyId,a.getAttribute('href')]),
    order:[...document.querySelectorAll(s)].map(a=>[a.dataset.studyId,a.getAttribute('href')]),
    clear:!document.querySelector(c).hidden,status:document.querySelector(t).textContent.trim(),
    alertRole:document.querySelector(t).getAttribute('role'),
    filterActive:document.querySelector('#academy-study-filter').hasAttribute('data-filter-active'),
  }),[links,query,district,clear,status]);
  assert.equal(view.value,phrase);
  assert.equal(view.area,area);
  assert.deepEqual(view.found,expected,'visible results must be an exact, ordered native-link subset');
  assert.deepEqual(view.order,oracle.entries.map(({id,href})=>[id,href]),'native links changed or moved');
  assert.equal(view.clear,Boolean(phrase));
  assert.equal(view.alertRole,'status');
  assert.equal(view.filterActive,Boolean(phrase.trim()) || area!=='all');
  assert.equal(view.status,expected.length?`${expected.length} of ${oracle.entries.length} field studies`:'No field studies found.');
  return expected;
}
async function actualStep(page,oracle,scope,name,phrase,area,action,eventCheck) {
  const before=await evidence(page);
  await action();
  const after=await evidence(page);
  const events=await page.evaluate(i=>window.studyIndexQA.events.slice(i),before.events);
  if(eventCheck) assert.ok(events.some(eventCheck),name+': missing observable input '+JSON.stringify(events));
  const count=Object.fromEntries(['normalNFKD','lower','sortRanked'].map(name=>[name,after[name]-before[name]]));
  const matches=await outcome(page,oracle,phrase,area);
  assert.deepEqual(await fixedState(page),scope,name+': filtering navigated, created audio, or changed storage/state');
  return {name,phrase,area,count,matches};
}
const input = expected => e => e.trusted && e.kind==='input' && e.target===query.slice(1) && e.value===expected;
const select = (value,trusted) => e => e.kind==='change' && e.target===district.slice(1) && e.value===value &&
  (trusted===undefined || e.trusted===trusted);
const activateClear=e=>e.trusted&&e.kind==='click'&&e.target===clear.slice(1);

async function exercise(browser,dir,oracle,{districtFirst=false}={}) {
  const server=await serve(dir);
  let context;
  try {
    context=await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce',serviceWorkers:'block'});
    const problems=[],documents=[];
    await context.route('**/*', route=>{
      const r=route.request();
      if(r.url().startsWith(server.url)&&['GET','HEAD'].includes(r.method())) return route.continue();
      problems.push(r.method()+' '+r.url());
      return route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>problems.push(e.message));
    page.on('response',r=>{if(r.status()>=400) problems.push(r.status()+' '+r.url());});
    page.on('request',r=>{if(r.isNavigationRequest() && r.resourceType()==='document') documents.push(r.url());});
    await page.addInitScript(instrument);
    assert.equal((await page.goto(server.url)).status(),200);
    await page.locator(query).waitFor({state:'attached'});
    const boot=await evidence(page);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement?.className),'skip-link');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement?.matches('[data-action="nav-toggle"]')),true);
    await page.keyboard.press('Enter');
    assert.equal(await page.locator(toggle).getAttribute('aria-expanded'),'true');
    await outcome(page,oracle,'','all');
    const scope=await fixedState(page), rows=[];
    const step=async (...args)=>rows.push(await actualStep(page,oracle,scope,...args));
    const option=value=>()=>page.locator(district).selectOption(value);
    const phrase=value=>()=>page.locator(query).fill(value);
    const q=page.locator(query), n=page.locator(district);
    async function nativeChoice(key,value) {
      await n.focus();
      await page.keyboard.press(key);
      if(await n.inputValue()!==value) await page.keyboard.press('Enter');
      await page.waitForFunction(([s,v])=>document.querySelector(s)?.value===v,[district,value]);
    }
    async function finish() {
      assert.deepEqual(documents,[server.url],'filtering requested another document');
      assert.deepEqual(problems,[]);
      const events=await page.evaluate(()=>window.studyIndexQA.events);
      return {boot,rows,nativeChanges:events.filter(e=>e.trusted && e.kind==='change' && e.target===district.slice(1)).length,
        trustedSearchInputs:events.filter(e=>e.trusted && e.kind==='input' && e.target===query.slice(1)).length};
    }
    await step('blank-district','', 'pulse',()=>nativeChoice('ArrowDown','pulse'),select('pulse',true));
    if(districtFirst) {
      await step('first-pulse','concert-hall','pulse',phrase('concert-hall'),input('concert-hall'));
      assert.deepEqual(rows.at(-1).matches.map(x=>x[0]),['concert-hall']);
      await step('warm-pulse','concert','pulse',phrase('concert'),input('concert'));
      await step('expand-from-pulse','concert','all',()=>nativeChoice('ArrowUp','all'),select('all',true));
      await step('warm-after-expand','hall','all',phrase('hall'),input('hall'));
      assert.ok(rows.at(-1).matches.length>1);
      return await finish();
    }
    await step('blank-all','', 'all',()=>nativeChoice('ArrowUp','all'),select('all',true));
    await step('first-text','采样','all',async()=>{await q.focus(); await page.keyboard.insertText('采样');},input('采样'));
    assert.ok(rows.at(-1).matches.length>=2,'select a broad enough first query');
    await step('warm-fullwidth','ＭＥＴＲＩＣ—ＰＩＶＯＴ','all',phrase('ＭＥＴＲＩＣ—ＰＩＶＯＴ'),input('ＭＥＴＲＩＣ—ＰＩＶＯＴ'));
    assert.deepEqual(rows.at(-1).matches.map(x=>x[0]),['metric-pivot-deck']);
    await step('warm-delete','ＭＥＴＲＩＣ—ＰＩＶＯ','all',async()=>{await q.press('End'); await q.press('Backspace');},
      input('ＭＥＴＲＩＣ—ＰＩＶＯ'));
    await q.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement?.dataset.studyId), 'metric-pivot-deck');
    assert.deepEqual(await fixedState(page),scope);
    await step('warm-broad','room','all',phrase('room'),input('room'));
    assert.ok(rows.at(-1).matches.length>=8,'broad query must test a substantial unsorted list');
    await step('warm-compound','采样 时钟','all',phrase('采样 时钟'),input('采样 时钟'));
    assert.ok(rows.at(-1).matches.some(([id])=>id==='sample-fold'));
    await step('warm-repeat','采样','all',phrase('采样'),input('采样'));
    assert.deepEqual(rows.at(-1).matches,rows.find(row=>row.name==='first-text').matches);
    // This helper selects existing native options with Playwright's synthetic
    // change events; actual native keyboard changes are counted above.
    await step('sound-intersection','采样','sound',option('sound'),select('sound'));
    await step('score-intersection','采样','score',option('score'),select('score'));
    await step('no-match','zzqjx_719不存在','score',phrase('zzqjx_719不存在'),input('zzqjx_719不存在'));
    assert.equal(rows.at(-1).matches.length,0);
    await q.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement?.id),query.slice(1));
    await step('punctuation','—/·','score',phrase('—/·'),input('—/·'));
    assert.equal(rows.at(-1).matches.length,0);
    await step('clear-district','','score',()=>page.locator(clear).press('Enter'),activateClear);
    assert.equal(await page.evaluate(()=>document.activeElement?.id),query.slice(1));
    await step('clear-all','','all',option('all'),select('all'));
    return await finish();
  } finally { try { await context?.close(); } finally { await server.close(); } }
}
function evaluateCandidate(candidate,size) {
  assert.ok(candidate.boot.normalNFKD<Math.ceil(size/2),'startup should not pre-normalize the room corpus');
  assert.ok(candidate.nativeChanges>=2 && candidate.trustedSearchInputs>=8);
  const first=candidate.rows.find(row=>row.name==='first-text');
  assert.ok(first.count.normalNFKD<=3*size+8,'first real query unexpectedly normalized repeated copies of the corpus');
  assert.equal(first.count.sortRanked,0,'first search must not sort ranking records');
  for(const row of candidate.rows.filter(row=>row!==first)) {
    assert.ok(row.count.normalNFKD<=4,row.name+': room text normalized during a warm/empty search '+JSON.stringify(row.count));
    assert.ok(row.count.lower<=5,row.name+': room text lowercased during a warm/empty search '+JSON.stringify(row.count));
    assert.equal(row.count.sortRanked,0,row.name+': unused ranking sort ran during catalog action');
  }
}
function evaluateDistrictFirst(run,oracle) {
  assert.ok(run.nativeChanges>=2 && run.trustedSearchInputs>=3);
  const pulse=oracle.match('','pulse').length, full=oracle.entries.length;
  assert.ok(pulse<full/4);
  const row=name=>run.rows.find(r=>r.name===name);
  assert.ok(row('first-pulse').count.normalNFKD<=3*pulse+4,'first district query normalized records from outside that district');
  assert.ok(row('expand-from-pulse').count.normalNFKD<=3*(full-pulse)+4,'opening all districts re-normalized the earlier district');
  for(const name of ['blank-district','warm-pulse','warm-after-expand'])
    assert.ok(row(name).count.normalNFKD<=4,name+': repeated candidate normalization');
  assert.ok(run.rows.every(r=>r.count.sortRanked===0),'unneeded ranking sort in district-first route');
}
const git = (dir,...args) => execFileSync('git',['-C',dir,...args],{encoding:'utf8'}).trim();
function summarized(run) {
  return {bootNFKD:run.boot.normalNFKD,nativeChanges:run.nativeChanges,trustedSearchInputs:run.trustedSearchInputs,
    rows:run.rows.map(({name,phrase,area,count,matches})=>({name,phrase,area,count,matched:matches.length,first:matches[0]?.[0]??null}))};
}
(async()=>{
  assert.ok(['chromium','webkit'].includes(engine));
  assert.ok(Number.isInteger(port) && port>=0 && port<=65535);
  const dir=await realpath(built?process.env.QA_STATIC_DIR:root);
  const oracle=await makeOracle(dir);
  const browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
    ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  try {
    const candidate=await exercise(browser,dir,oracle);
    evaluateCandidate(candidate,oracle.entries.length);
    const candidateDistrict=await exercise(browser,dir,oracle,{districtFirst:true});
    evaluateDistrictFirst(candidateDistrict,oracle);
    const opt=process.env.QA_SEARCH_BASELINE_DIR;
    let baseline=null;
    if(opt) {
      assert.ok(isAbsolute(opt),'provide an absolute baseline checkout path');
      const checkout=await realpath(opt);
      assert.equal(git(checkout,'rev-parse','HEAD'),baselineRevision);
      assert.equal(git(checkout,'rev-parse','HEAD^{tree}'),baselineTree);
      assert.equal(git(checkout,'status','--porcelain','--untracked-files=all'),'','baseline checkout has changed');
      const oldDir=await realpath(built?resolve(checkout,'dist'):checkout);
      const oldOracle=await makeOracle(oldDir);
      assert.deepEqual(oldOracle.entries.map(({id,href})=>[id,href]),oracle.entries.map(({id,href})=>[id,href]),
        'do not attribute roster changes to indexing');
      const old=await exercise(browser,oldDir,oldOracle);
      const oldDistrict=await exercise(browser,oldDir,oldOracle,{districtFirst:true});
      const ordered=run=>run.rows.map(({name,phrase,area,matches})=>({name,phrase,area,matches}));
      assert.deepEqual(ordered(candidate),ordered(old),'real-browser baseline output differs');
      assert.deepEqual(ordered(candidateDistrict),ordered(oldDistrict),'real-browser district-first baseline output differs');
      const countWarm=run=>run.rows.filter(r=>r.name!=='first-text').reduce((s,r)=>s+r.count.normalNFKD,0);
      assert.ok(countWarm(old)>oracle.entries.length,'pinned baseline did not expose its repeated work');
      assert.ok(countWarm(candidate)*10<countWarm(old),'warm action normalization did not drop by 90%');
      baseline={revision:baselineRevision,tree:baselineTree,exactOrderedParity:true,
        warmNormalNFKD:{before:countWarm(old),after:countWarm(candidate)},...summarized(old),districtFirst:summarized(oldDistrict)};
    }
    console.log(JSON.stringify({engine,version:browser.version(),built,roomLinks:oracle.entries.length,
      measurement:'String.normalize(NFKD), String.toLowerCase and sort of 2+ room-ranking records; snapshots around actual sidebar actions, not timing',
      candidate:summarized(candidate),districtFirst:summarized(candidateDistrict),baseline}));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
