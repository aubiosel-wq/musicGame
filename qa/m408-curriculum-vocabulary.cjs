'use strict';

// Cross-surface curriculum discovery on the real UI, not either matcher or
// a recreated DOM. Inputs are trusted Linux browser edits, not a physical IME.
const A = require('node:assert/strict');
const { createServer } = require('node:http');
const { createReadStream } = require('node:fs');
const { realpath, stat } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const Type = { chromium, webkit }[engine];
A.ok(Type, 'Set QA_BROWSER to chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const repo = resolve(__dirname, '..');
const atlas = '/learning-atlas.html';
const masking = '/masking-control.html';
const anticipation = '/functional-keyboard.html';
const mime = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png',
  '.webp':'image/webp','.jpg':'image/jpeg',
};
const tracePrefix = '__m408qa__';
const academySearch = '#academy-study-filter-query';
const academyDistrict = '#academy-study-filter-district';
const academyResults = '#field-study-nav a[data-study-id]';
const atlasSearch = '#atlas-search';
const atlasPreviews = '#atlas-search-results [data-search-preview]';
const roomCases = [
  ['masking-control','sound',['信号检测','信号检测论','信號偵測理論','signal detection','signal detection theory',
    'signal detection criterion','同时掩蔽','simultaneous masking','ＳＩＧＮＡＬ　ＤＥＴＥＣＴＩＯＮ']],
  ['functional-keyboard','score',['预现音','先现音','anticipation']],
  ['rhythmic-scaling','score',['时值扩张','时值缩减','节奏增值','节奏减值','節奏增值','節奏減值','rhythmic augmentation','rhythmic diminution']],
];
const negative = ['detection','detection theory','signal detection score','anticipation score',
  'augmentation','diminution','signal augmentation'];
// Exact M407 normal-phrase snapshots. Academy preserves roster order; Atlas
// has its own ranking. This fixture does not generate expectations with the
// model being tested, and distinct nonempty orders guard both behaviors.
const ordinary = [
  ['采样',['stem-null-studio','loudness-delivery-booth','intersample-peak-lab','sightsinging-phrase-studio','sample-fold'],
    ['sample-fold','stem-null-studio','loudness-delivery-booth','intersample-peak-lab','sightsinging-phrase-studio']],
  ['等音',['spelling-studio','harp-pedal-banks','harp-string-sweep','enharmonic-pivot'],
    ['enharmonic-pivot','spelling-studio','harp-pedal-banks','harp-string-sweep']],
  ['masking',['masking-control'],['masking-control']],
  ['渐快',['tempo-trajectory'],['tempo-trajectory']],
];

async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || repo);
  const server = createServer(async (req,res) => {
    try {
      if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
      const url = decodeURIComponent(new URL(req.url, 'http://loopback').pathname);
      if (url === '/favicon.ico') return res.writeHead(204).end();
      const file = await realpath(resolve(root,url === '/' ? 'index.html' : '.'+url));
      if (!file.startsWith(root+sep)) return res.writeHead(404).end();
      const data = await stat(file);
      if (!data.isFile()) return res.writeHead(404).end();
      res.writeHead(200, {'Content-Type':mime[extname(file)] || 'application/octet-stream',
        'Content-Length':data.size, 'Cache-Control':'no-store'});
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).on('error',e=>res.destroy(e)).pipe(res);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
  return {root,server,origin:'http://127.0.0.1:'+server.address().port};
}
const focus = (p,s) => p.waitForFunction(s=>document.activeElement?.matches(s),s);
const pathAndHash = p => { const u=new URL(p.url()); return u.pathname+u.search+u.hash; };
const readScope = p => p.evaluate(()=>({hash:location.hash,href:location.href,state:history.state,length:history.length,
  storage:[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)]))}));
const keysOf = (rows,key,target) => rows.filter(x=>x.kind==='key'&&x.key===key&&(!target||x.target===target));
const visible = (p,selector,id) => p.locator(selector).evaluateAll((nodes,id)=>nodes
  .filter(n=>!n.hidden&&!n.closest('[hidden]')&&n.getClientRects().length).map(n=>n.dataset[id]),id);
const nativeLinks = p => p.locator(academyResults).evaluateAll(nodes=>nodes.map(n=>[n.dataset.studyId,n.getAttribute('href')]));
const roomLink = id => academyResults+'[data-study-id="'+id+'"]';
const preview = id => atlasPreviews+'[data-preview="'+id+'"]';
const annex = id => '#atlas-attached-list a[data-atlas-attachment="'+id+'"]';

async function fit(p,label) {
  A.deepEqual(await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[320,320],label+' viewport overflows');
}
async function tabsTo(p,selector,max) {
  A.ok(await p.locator(selector).isVisible(),'Tab target is hidden: '+selector);
  for(let i=0;i<=max;i++){
    if(await p.evaluate(s=>document.activeElement?.matches(s),selector))return i;
    if(i<max)await p.keyboard.press('Tab');
  }
  throw Error('Tab did not reach '+selector+'; active='+await p.evaluate(()=>document.activeElement?.outerHTML.slice(0,240)));
}
async function put(p,trace,selector,value) {
  const before = trace.length;
  await p.locator(selector).focus();
  if (await p.locator(selector).inputValue()) {
    await p.keyboard.press('Control+a');
    await p.keyboard.press('Backspace');
  }
  if (value) await p.keyboard.insertText(value);
  A.equal(await p.locator(selector).inputValue(),value);
  if(value) A.ok(trace.slice(before).some(e=>e.kind==='input'&&e.target===selector.slice(1)&&e.value===value),
    'No trusted browser input for '+value+' in '+selector);
}
async function chooseDistrict(p,trace,value) {
  const sel=p.locator(academyDistrict);
  if(await sel.inputValue()===value)return false;
  const order=await sel.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value));
  const count=order.indexOf(value)-order.indexOf(await sel.inputValue());
  A.ok(order.includes(value)&&count!==0);
  const before=trace.length;
  await sel.focus();
  const arrow=count>0?'ArrowDown':'ArrowUp';
  for(let i=0;i<Math.abs(count);i++)await p.keyboard.press(arrow);
  if(await sel.inputValue()!==value)await p.keyboard.press('Enter');
  A.equal(await sel.inputValue(),value);
  A.ok(trace.slice(before).some(e=>e.kind==='change'&&e.target===academyDistrict.slice(1)&&e.value===value),
    'Expected native value change for '+value);
  return true;
}
function instrument(prefix) {
  const trace=(kind,extra={})=>console.debug(prefix+JSON.stringify({kind,path:location.pathname, ...extra}));
  const target=n=>n?.dataset?.atlasAttachment||n?.dataset?.studyId||n?.dataset?.preview||n?.id||n?.getAttribute?.('data-action')||n?.localName;
  addEventListener('keydown',e=>{if(e.isTrusted&&['Tab','Enter'].includes(e.key))trace('key',{target:target(e.target),key:e.key,shift:e.shiftKey});},true);
  for(const type of ['input','change'])addEventListener(type,e=>{
    if(e.isTrusted&&e.target?.matches?.('#academy-study-filter-query,#academy-study-filter-district,#atlas-search'))
      trace(type,{target:e.target.id,value:e.target.value});
  },true);
  HTMLCanvasElement.prototype.getContext=()=>null;
  for(const method of ['setItem','removeItem','clear']){
    const real=Storage.prototype[method];
    Storage.prototype[method]=function(...args){trace('storage',{method,key:args[0]??null});return real.apply(this,args);};
  }
  for(const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
    const Base=globalThis[name];
    if(typeof Base==='function')globalThis[name]=new Proxy(Base,{construct(C,args){trace('audio',{name});return Reflect.construct(C,args);}});
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){trace('audio',{name:'media.play'});return play.apply(this,args);};
  const media=navigator.mediaDevices;
  if(media&&typeof media.getUserMedia==='function'){
    const real=media.getUserMedia.bind(media);
    media.getUserMedia=(...args)=>{trace('microphone');return real(...args);};
  }
}
async function prepare(browser,origin) {
  const context=await browser.newContext({viewport:{width:320,height:720},reducedMotion:'reduce',
    forcedColors:'active',serviceWorkers:'block'});
  try {
    const p=await context.newPage();
    p.setDefaultTimeout(8000);
    const trace=[],documents=[],problems={errors:[],console:[],http:[],media:[],external:[]};
    p.on('pageerror',e=>problems.errors.push(e.message));
    p.on('console',msg=>{
      const line=msg.text();
      if(line.startsWith(tracePrefix))trace.push(JSON.parse(line.slice(tracePrefix.length)));
      else if(msg.type()==='error')problems.console.push(line);
    });
    p.on('request',r=>{
      const u=new URL(r.url());
      if(r.isNavigationRequest()&&u.origin===origin)documents.push(u.pathname+u.search);
      if(r.resourceType()==='media'||/\.(?:wav|mp3|mp4|flac|ogg|aac|m4a|webm)$/i.test(u.pathname))problems.media.push(r.url());
      if(u.origin!==origin||!['GET','HEAD'].includes(r.method()))problems.external.push([r.method(),r.url()]);
    });
    p.on('response',r=>{if(r.status()>=400)problems.http.push([r.status(),r.url()]);});
    await context.route('**/*',route=>{
      const r=route.request();return new URL(r.url()).origin===origin&&['GET','HEAD'].includes(r.method())?route.continue():route.abort();
    });
    await p.addInitScript(instrument,tracePrefix);
    return {context,p,trace,documents,problems};
  } catch(e){await context.close();throw e;}
}
async function academy(p,origin,trace,documents) {
  A.equal((await p.goto(origin+'/')).status(),200);
  await p.locator(academySearch).waitFor({state:'attached'});
  await p.keyboard.press('Tab'); await focus(p,'.skip-link');
  const opener='[data-action="nav-toggle"]';
  await p.keyboard.press('Tab'); await focus(p,opener);
  await p.keyboard.press('Enter'); await focus(p,'#sidebar .drawer-close');
  A.equal(await p.locator(opener).getAttribute('aria-expanded'),'true');
  // The real reverse route wraps from close to Shortcuts; the entire
  // native room list is ordered between Shortcuts and the search in reverse.
  // Don't traverse hundreds of controls just to infer a false shorter route.
  const beforeWrap=trace.length;
  await p.keyboard.press('Shift+Tab'); await focus(p,'#sidebar [data-action="open-help"]');
  A.ok(trace.slice(beforeWrap).some(e=>e.kind==='key'&&e.key==='Tab'&&e.shift&&e.target==='nav-hide'),
    'Missing trusted reverse Tab at the drawer close');
  await p.keyboard.press('Tab'); await focus(p,'#sidebar .drawer-close');
  const searchTabs=await tabsTo(p,academySearch,30); A.ok(searchTabs>0);
  const fullOrder=await nativeLinks(p);
  A.ok(fullOrder.length>=210,'Academy native roster did not load');
  A.equal(new Set(fullOrder.map(x=>x[0])).size,fullOrder.length);
  A.ok(await p.evaluate(([query,links])=>{
    const input=document.querySelector(query),help=document.querySelector('#sidebar [data-action="open-help"]');
    const searchBefore=n=>Boolean(input.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING);
    const beforeHelp=n=>Boolean(n.compareDocumentPosition(help)&Node.DOCUMENT_POSITION_FOLLOWING);
    return [...document.querySelectorAll(links)].every(n=>n.getClientRects().length&&searchBefore(n)&&beforeHelp(n));
  },[academySearch,academyResults]),'Search/room list/shortcut controls no longer have the asserted relative order');
  A.ok(fullOrder.length>searchTabs,'Reverse traversal unexpectedly shorter than forward path');
  A.deepEqual((await visible(p,academyResults,'studyId')),fullOrder.map(([id])=>id));
  const start=await readScope(p);
  const firstDoc=documents.slice();
  const assertResult=async (ids,label)=>{
    A.deepEqual(await visible(p,academyResults,'studyId'),ids,label);
    A.equal((await p.locator('#academy-study-filter-status').innerText()).trim(),
      ids.length?ids.length+' of '+fullOrder.length+' field studies':'No field studies found.');
    A.deepEqual(await nativeLinks(p),fullOrder,label+' reordered the backing directory');
    A.deepEqual(await readScope(p),start,label+' unexpectedly changed state');
    A.deepEqual(documents,firstDoc,label+' requested an unexpected document');
  };
  for(const [value,expected] of ordinary){await put(p,trace,academySearch,value);await assertResult(expected,value);}
  let intersections=0;
  for(const [id,district,queries] of roomCases){
    await chooseDistrict(p,trace,'all');
    for(const phrase of queries){
      await put(p,trace,academySearch,phrase);await assertResult([id],'Academy '+phrase);
    }
    await chooseDistrict(p,trace,district); await assertResult([id],id+' matching district');
    await chooseDistrict(p,trace,district==='score'?'sound':'score'); await assertResult([],id+' opposite district');
    intersections+=2;
  }
  await chooseDistrict(p,trace,'all');
  for(const query of negative){await put(p,trace,academySearch,query);await assertResult([],'Academy alias fragment '+query);}
  await put(p,trace,academySearch,'信号检测论');
  await p.keyboard.press('Enter');
  await focus(p,roomLink('masking-control'));
  await assertResult(['masking-control'],'Enter focuses a native result without opening it');
  A.equal(await p.locator(roomLink('masking-control')).getAttribute('href'),'./masking-control.html');
  await fit(p,'Academy');
  return {searchTabs,reverseWrap:'open-help',reverseDirectoryLinkFloor:fullOrder.length,
    intersections,roomCount:fullOrder.length,stateUnchanged:true,explicitFocusOnly:true};
}
async function atlasFlow(p,origin,trace,documents) {
  A.equal((await p.goto(origin+atlas+'#concert-hall')).status(),200);
  await p.locator('.atlas-canvas[data-atlas-renderer="unavailable"] + .atlas-fallback').waitFor();
  const start=await readScope(p);
  const firstDoc=documents.slice();
  const assertResult=async (ids,label)=>{
    A.deepEqual(await visible(p,atlasPreviews,'preview'),ids,label);
    A.deepEqual(await readScope(p),start,label+' unexpectedly changed state');
    A.deepEqual(documents,firstDoc,label+' requested an unexpected document');
  };
  for(const [value,,expected] of ordinary){await put(p,trace,atlasSearch,value);await assertResult(expected,value);}
  for(const [id,,queries] of roomCases)
    for(const phrase of queries){await put(p,trace,atlasSearch,phrase);await assertResult([id],'Atlas '+phrase);}
  for(const query of negative){await put(p,trace,atlasSearch,query);await assertResult([],'Atlas alias fragment '+query);}
  for(const [title,id] of [['信号判决台','masking-control'],['预现音琴桥','functional-keyboard']]){
    await put(p,trace,atlasSearch,title); await assertResult([id],'Atlas annex title '+title);
  }
  const openFromTerm=async (phrase,id,launch,destination,direct)=>{
    const query=await p.locator(atlasSearch).inputValue();
    if(query!==phrase)await put(p,trace,atlasSearch,phrase);
    A.deepEqual(await visible(p,atlasPreviews,'preview'),[id]);
    A.ok(await tabsTo(p,preview(id),10)>0);
    await p.keyboard.press('Enter');
    await focus(p,'#atlas-room');
    A.equal(pathAndHash(p),atlas+'#'+id);
    A.equal(await p.locator('#atlas-record').innerText(),'未从图谱打开 · 未自记排练');
    A.deepEqual((await readScope(p)).storage,start.storage);
    const link=p.locator(annex(launch));
    A.equal(await link.getAttribute('href'),destination);
    A.equal(await link.getAttribute('data-open'),null);
    A.equal(await link.getAttribute('data-atlas-open-direct'),direct?'true':null);
    const bounds=await link.boundingBox();
    A.ok(bounds&&Math.min(bounds.width,bounds.height)>=44,'Annex link is smaller than 44 CSS px');
    A.ok(await tabsTo(p,annex(launch),25)>0);
    await p.keyboard.press('Enter');
    await p.waitForURL(origin+destination);
    await fit(p,'Annex destination');
    A.deepEqual((await readScope(p)).storage,start.storage);
  };
  await openFromTerm('信号检测论','masking-control','signal-decision',masking+'#signal-decision',true);
  await focus(p,'#sd-title');
  A.equal(await p.locator('#signal-decision').evaluate(n=>n.open),true);
  await p.locator('#sd-fallback').waitFor();
  A.ok(await p.locator('#sd-check').isDisabled());
  A.ok(await p.locator('#sd-result').isHidden());
  A.ok(await tabsTo(p,'#sd-atlas-return',10)>0);
  await p.keyboard.press('Enter');
  await p.waitForURL(origin+atlas+'#masking-control');
  await focus(p,'#atlas-room');

  await openFromTerm('anticipation','functional-keyboard','fka-open',anticipation+'#fka-open',false);
  A.equal(await p.locator(':target').getAttribute('id'),'fka-open');
  A.equal(await p.locator('#fka-open').getAttribute('aria-expanded'),'false');
  A.ok(await p.locator('#fka-exercise').isHidden(),'Launcher-only destination opened without explicit action');
  await tabsTo(p,'#fka-open',12);
  await p.keyboard.press('Enter');
  await focus(p,'#fka-title');
  A.ok(await p.locator('#fka-exercise').isVisible());
  await p.locator('#fka-fallback').waitFor();
  await tabsTo(p,'#fka-close',10);
  await p.keyboard.press('Enter');
  await focus(p,'#fka-open');
  A.ok(await p.locator('#fka-exercise').isHidden());
  A.deepEqual((await readScope(p)).storage,start.storage);
  await fit(p,'Functional keyboard fallback');
  return {noCanvas:true,annexTitlesPreserved:2,explicitPracticeRoute:true,legacyLauncherOnly:true,
    noImplicitGrade:true,storageUnchanged:true};
}
async function main(){
  const {root,server,origin}=await host();
  let browser,context;
  try {
    browser=await Type.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const x=await prepare(browser,origin);
    ({context}=x);
    const {p,trace,documents,problems}=x;
    const directory=await academy(p,origin,trace,documents);
    // Focus/acoustic/storage evidence spans both apps in the same context;
    // no replaceState wrappers or app model imports.
    const learningAtlas=await atlasFlow(p,origin,trace,documents);
    for(const target of ['academy-study-filter-query','masking-control','signal-decision','sd-atlas-return','functional-keyboard','fka-open','fka-close'])
      A.ok(keysOf(trace,'Enter',target).length>0,'Missing trusted Enter at '+target);
    A.deepEqual(trace.filter(e=>['audio','microphone','storage'].includes(e.kind)),[]);
    A.deepEqual(problems,{errors:[],console:[],http:[],media:[],external:[]});
    A.deepEqual(documents,['/',atlas,masking,atlas+'?return-practice=signal-decision',anticipation]);
    console.log(JSON.stringify({engine,version:browser.version(),viewport:320,serve:root===repo?'source':'static',
      exactQueriesPerSurface:roomCases.reduce((n,[,,q])=>n+q.length,0),ordinaryControlsPerSurface:ordinary.length,
      negativeControlsPerSurface:negative.length,positiveRoomIds:roomCases.map(([id])=>id),directory,learningAtlas,
      observed:problems,storageWrites:0,audioContextsOrPlays:0,
      trustedInput:trace.filter(e=>e.kind==='input').length,trustedDistrictChanges:trace.filter(e=>e.kind==='change').length,
      trustedEnter:keysOf(trace,'Enter').length,nativeTabs:keysOf(trace,'Tab').length,
      scope:'Linux 320px keyboard/search/fallback evidence, not hardware, native IME, screen reader or learner testing'}));
  } finally {
    await context?.close(); await browser?.close();
    if(server.listening)await new Promise((ok,no)=>server.close(e=>e?no(e):ok()));
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
