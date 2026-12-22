'use strict';

// Native QA for the optional M410 pitch rail. The authored evidence, answers,
// and claim IDs below are an independent oracle, not imported from its model.
const A = require('node:assert/strict');
const { createServer } = require('node:http');
const { realpath, readFile } = require('node:fs/promises');
const { chromium, webkit } = require('playwright');
const path = require('node:path');

const engine = process.env.QA_BROWSER || 'chromium';
const Browser = {chromium, webkit}[engine];
const port = Number(process.env.QA_PORT || 0);
const checkout = path.resolve(__dirname,'..');
A.ok(Browser && Number.isInteger(port) && port >= 0 && port <= 65535);
const pagePath = '/kangen-winds.html';
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2'};
const sourceURLs = [
  'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/kangen/on2.html',
  'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/sakuhin/kangen/s1.html',
];
const cases = {
  guide:{source:[62,64,67,69,67,62], target:[67,70,72,74,72,67],
    shift:5, exception:2, claim:'usual-not-universal',foil:'uniform-within-family'},
  transfer:{source:[71,74,76,74,72,71], target:[64,67,69,66,65,64],
    shift:-7, exception:4, claim:'origin-order-unresolved',foil:'hyojo-led-sequence'},
  control:{source:[65,68,70,69,67,65], target:[68,71,73,72,70,68],
    shift:3, exception:0, claim:'uniform-toy-not-general',foil:'infer-mode-family'},
};

async function serve() {
  const root=await realpath(process.env.QA_STATIC_DIR || checkout);
  const server=createServer(async(req,res)=>{
    try {
      if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
      const url=decodeURIComponent(new URL(req.url,'http://loopback').pathname);
      if (url==='/favicon.ico') return res.writeHead(204).end();
      const file=await realpath(path.resolve(root,'.'+url));
      if (!file.startsWith(root+path.sep)) return res.writeHead(404).end();
      const data=await readFile(file);
      res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream',
        'Content-Length':data.length,'Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
  return {root,origin:'http://127.0.0.1:'+server.address().port,
    close:()=>new Promise((ok,no)=>server.close(err=>err?no(err):ok()))};
}
function installProbe(noCanvas) {
  const trace=globalThis.__m410QA={keys:[],taps:[],writes:[],audio:[],route:[]};
  const name=n=>n?.id||n?.dataset?.wtCase||n?.dataset?.wtNote||n?.tagName;
  addEventListener('keydown',e=>{if(e.isTrusted)trace.keys.push([e.key,name(e.target)]);},true);
  addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch')trace.taps.push(name(e.target));},true);
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  for(const method of ['setItem','removeItem','clear']){
    const original=Storage.prototype[method];
    Storage.prototype[method]=function(...args){trace.writes.push([method,args[0]]);return original.apply(this,args);};
  }
  for(const method of ['pushState','replaceState']){
    const original=History.prototype[method];
    History.prototype[method]=function(...args){trace.route.push(method);return original.apply(this,args);};
  }
  addEventListener('hashchange',()=>trace.route.push('hashchange'));
  for(const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
    const Real=globalThis[name];
    if(typeof Real==='function')globalThis[name]=new Proxy(Real,{construct(C,args){trace.audio.push(name);return Reflect.construct(C,args);}});
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){trace.audio.push('media.play');return play.apply(this,args);};
}

const activate=(p,loc,key='Enter')=>loc.press(key);
async function nativeSelect(p,loc,value) {
  A.ok(await loc.isVisible()&&await loc.isEnabled(),'Select missing/inoperative: '+value);
  const [start,end]=await loc.evaluate((el,v)=>[el.selectedIndex,[...el.options].findIndex(x=>x.value===v)],String(value));
  A.ok(end>=0,'Missing option: '+value);
  await loc.focus();
  for(let i=0;i<Math.abs(start-end);i++)await p.keyboard.press(start<end?'ArrowDown':'ArrowUp');
  if(await loc.inputValue()!==String(value))await p.keyboard.press('Enter');
  A.equal(await loc.inputValue(),String(value));
}
async function firstAnnexTab(p,summary) {
  A.ok(await summary.isVisible(),'Optional annex inaccessible in closed state');
  for(let i=0;i<=64;i++){
    const found=await summary.evaluate(el=>document.activeElement===el);
    if(found)return i;
    if(i<64)await p.keyboard.press('Tab');
  }
  throw Error('No forward native keyboard route to annex summary');
}
function displacement(c) {
  const moves=c.source.map((n,i)=>c.target[i]-n);
  const signs=notes=>notes.slice(1).map((n,i)=>Math.sign(n-notes[i]));
  A.deepEqual(signs(c.source),signs(c.target),'Same-contour foil changed contour');
  const d=moves.filter(x=>x!==c.shift);
  A.equal(d.length,c.exception===0?0:1);
  A.equal(moves.findIndex(x=>x!==c.shift)+1,c.exception);
  A.equal(moves.at(0),c.shift);
  A.equal(moves.at(-1),c.shift);
  return moves;
}

async function openPage(browser,origin,noCanvas) {
  const context=await browser.newContext({viewport:{width:320,height:760},hasTouch:!noCanvas,
    forcedColors:noCanvas?'active':'none',reducedMotion:'reduce',serviceWorkers:'block'});
  const p=await context.newPage(),problems=[],requests=[],documents=[];
  try {
    p.setDefaultTimeout(5500);
    p.on('pageerror',e=>problems.push(e.message));
    p.on('console',e=>{if(e.type()==='error')problems.push(e.text());});
    p.on('response',r=>{if(r.status()>=400)problems.push([r.status(),r.url()]);});
    p.on('request',r=>{
      requests.push(r.url());
      if(r.isNavigationRequest())documents.push(r.url());
      const u=new URL(r.url());
      if(u.origin!==origin||!['GET','HEAD'].includes(r.method())||r.resourceType()==='media'||
        /\.(wav|mp3|m4a|ogg|flac|mp4|webm)(?:$|\?)/i.test(r.url()))
        problems.push([r.method(),r.resourceType(),r.url()]);
    });
    await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    await p.addInitScript(installProbe,noCanvas);
    A.equal((await p.goto(origin+pagePath))?.status(),200);
    await p.locator('#kw-entry option').nth(2).waitFor({state:'attached'});
    A.ok(await p.locator('#kw-stage').isVisible()&&await p.locator('#kw-reference').isVisible());
    A.ok(await p.locator('#kw-transfer').isDisabled(),'Original transfer gate was changed');
    A.equal(await p.locator('#kw-entry').inputValue(),'','Original chart started prefilled');
    A.deepEqual(await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[320,320]);
    return {p,context,problems,requests,documents};
  } catch(e){await context.close();throw e;}
}

const panel = p=>p.locator('#kw-watashimono');
const summary = p=>panel(p).locator(':scope > summary');
const id = (p,name)=>p.locator('#kw-wt-'+name);
const mark = (p,n)=>id(p,'mark-'+(n||'none'));
const fields=['shift','exception','claim'];
const caseNames=Object.keys(cases);

async function noVerdict(p) {
  const status=id(p,'result');
  A.equal(await status.getAttribute('data-passed'),null,'Verdict exists before deliberate Check or after changing draft');
  A.equal(await p.locator('#kw-wt-feedback [data-passed]').count(),0,'Feedback classifies choices before Check');
}
const draft = async p=>({
  shift:await id(p,'shift').inputValue(),
  claim:await id(p,'claim').inputValue(),
  marks:await panel(p).locator('button[id^="kw-wt-mark-"][aria-pressed="true"]').evaluateAll(els=>els.map(x=>x.id)),
});
async function blank(p){
  A.deepEqual(await draft(p),{shift:'',claim:'',marks:[]});
  await noVerdict(p);
}
async function readings(p,c) {
  const rows=panel(p).locator('#kw-wt-readings tbody tr[data-number]');
  A.equal(await rows.count(),6);
  const ledger=await rows.evaluateAll(nodes=>nodes.map(n=>[Number(n.dataset.number),n.innerText.trim().match(/-?\d+/g)?.map(Number)]));
  A.deepEqual(ledger,c.source.map((m,i)=>[i+1,[i+1,m,c.target[i]]]));
  return ledger;
}
async function sources(p){
  const found=await panel(p).locator('a[href^="https://"]').evaluateAll(els=>els.map(e=>({
    href:e.href,target:e.target,rel:e.rel,
  })));
  A.deepEqual(found.map(x=>x.href).sort(),[...sourceURLs].sort(),'Archival material should be link-only and cover both JAC references');
  for(const x of found)if(x.target==='_blank')A.ok(x.rel.split(/\s+/).includes('noopener'));
  A.equal(await panel(p).locator('audio,iframe,video').count(),0,'An outside work was embedded or an audio exercise was implied');
}
async function layout(p) {
  const v=await p.evaluate(()=>{
    const data=[...document.querySelectorAll('#kw-watashimono summary,#kw-watashimono button,#kw-watashimono select')]
      .filter(n=>n.getClientRects().length)
      .map(n=>{const r=n.getBoundingClientRect();return [n.id||n.tagName,r.width,r.height,r.left,r.right];});
    return {data,viewport:innerWidth,document:document.documentElement.scrollWidth};
  });
  A.equal(v.viewport,320);
  A.equal(v.document,320,'Practice spills over 320 CSS px viewport');
  A.ok(v.data.length>=14,'Native equivalent controls are not all available');
  for(const [name,w,h,l,r] of v.data)
    A.ok(w>=43.999&&h>=43.999&&l>=-1&&r<=321,'Unusable or clipped native target '+JSON.stringify([name,w,h,l,r]));
  return Math.min(...v.data.map(x=>Math.min(...x.slice(1,3))));
}
async function sceneShape(p) {
  const canvas=id(p,'canvas');
  await canvas.scrollIntoViewIfNeeded();
  return canvas.evaluate(async c=>{
    const r=c.getBoundingClientRect();
    const mod=await import('/src/kangen-watashimono-scene.js');
    const draft=mod.projectWatashimono(r.width,r.height);
    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const palette=new Set();
    for(let i=0;i<data.length;i+=4*83) palette.add(data.slice(i,i+4).join(','));
    return {width:r.width,height:r.height,colors:palette.size,marks:draft.marks};
  });
}
async function verifyGeometry(p) {
  const scene=await sceneShape(p);
  A.deepEqual(scene.marks.map(x=>x.number).sort((a,b)=>a-b),[1,2,3,4,5,6]);
  A.ok(scene.colors>=12,'Drawing does not exhibit layered colors: '+scene.colors);
  const bounds=scene.marks.map(m=>{
    A.ok(Math.min(m.width,m.height)>=43.999,'Projected hit is below 44 CSS px');
    const a=[m.x-m.width/2,m.y-m.height/2,m.x+m.width/2,m.y+m.height/2];
    A.ok(a[0]>=-0.1&&a[1]>=-0.1&&a[2]<=scene.width+0.1&&a[3]<=scene.height+0.1,'Hit box outside Canvas');
    return a;
  });
  for(const [i,a] of bounds.entries())for(const b of bounds.slice(i+1))
    A.ok(Math.min(a[2],b[2])<=Math.max(a[0],b[0])||Math.min(a[3],b[3])<=Math.max(a[1],b[1]),'Projected hits overlap');
  return {colors:scene.colors,min:Math.min(...scene.marks.map(m=>Math.min(m.width,m.height)))};
}
async function chooseMarker(p,n,spatial) {
  if(spatial&&n>0){
    const c=id(p,'canvas');
    const hit=(await sceneShape(p)).marks.find(x=>x.number===n);
    await c.tap({position:{x:hit.x,y:hit.y}});
  }else{
    await activate(p,mark(p,n));
  }
  A.deepEqual((await draft(p)).marks,[await mark(p,n).getAttribute('id')]);
  const marked=await p.locator('#kw-wt-readings tbody tr[data-marked=true]').evaluateAll(nodes=>nodes.map(x=>Number(x.dataset.number)));
  A.deepEqual(marked,n?[n]:[],'Visible MIDI ledger did not reflect the user mark');
  const read=await id(p,'evidence').innerText();
  A.ok(read.trim().length>0,'Marker does not give a readable witness');
  if(n)A.match(read,new RegExp('(?:^|\\D)'+n+'(?:\\D|$)'));
  return read.trim();
}
async function grade(p,flags) {
  await activate(p,id(p,'check'));
  const observed=await p.locator('#kw-wt-feedback [data-check]').evaluateAll(nodes=>Object.fromEntries(
    nodes.map(n=>[n.dataset.check,n.dataset.passed])));
  const expected=Object.fromEntries(fields.map((f,i)=>[f,String(flags[i])]));
  A.deepEqual(observed,expected,'Grade axes were merged or scored incorrectly');
  const pass=flags.every(Boolean);
  A.equal(await id(p,'result').getAttribute('data-passed'),String(pass),'Overall result differs from the component grades');
  return observed;
}
async function tryCase(p,key,spatial){
  const c=cases[key];
  const shifts=displacement(c);
  const b=id(p,'case-'+key);
  if((await b.getAttribute('aria-pressed'))!=='true')await activate(p,b);
  for(const other of caseNames)A.equal(await id(p,'case-'+other).getAttribute('aria-pressed'),String(other===key));
  await blank(p);
  const ledger=await readings(p,c);
  A.equal(await id(p,'claim').locator('option[value="'+c.foil+'"]').count(),1,'Missing category-specific historical overclaim');
  const cex=c.exception===0?2:(c.exception===2?4:2);
  const wrongShift=c.shift===-7?7:-c.shift;
  const observed=[];
  await nativeSelect(p,id(p,'shift'),wrongShift);
  const tag=await chooseMarker(p,c.exception,spatial);
  await nativeSelect(p,id(p,'claim'),c.claim);
  await noVerdict(p);
  observed.push(await grade(p,[false,true,true]));
  await nativeSelect(p,id(p,'shift'),c.shift);
  await noVerdict(p);
  await chooseMarker(p,cex,spatial);
  await noVerdict(p);
  observed.push(await grade(p,[true,false,true]));
  const sameTag=await chooseMarker(p,c.exception,spatial);
  A.equal(sameTag,tag,'Same authored note marker has changed its visible evidence');
  await nativeSelect(p,id(p,'claim'),c.foil);
  await noVerdict(p);
  observed.push(await grade(p,[true,true,false]));
  await nativeSelect(p,id(p,'claim'),c.claim);
  await noVerdict(p);
  observed.push(await grade(p,[true,true,true]));
  return {key,ledger,shifts,tag,observed};
}
async function route(browser,origin,noCanvas) {
  const {p,context,problems,requests,documents}=await openPage(browser,origin,noCanvas);
  try {
    A.equal(await panel(p).evaluate(n=>n.open),false,'Annex displaced the default Kangen route');
    A.ok(await id(p,'shift').isHidden(),'Closed annex is exposed to player');
    const url=p.url();
    // Give the old room a visible non-default station and verify the annex neither
    // resets it nor bypasses the original transfer/audio prerequisites.
    await activate(p,p.locator('#kw-station-c'));
    A.equal(await p.locator('#kw-station-c').getAttribute('aria-pressed'),'true');
    const tabs=await firstAnnexTab(p,summary(p));
    const requestStart=requests.length;
    await p.keyboard.press('Enter');
    A.equal(await panel(p).evaluate(n=>n.open),true);
    A.equal(await summary(p).evaluate(n=>document.activeElement===n),true);
    await sources(p);
    const minTarget=await layout(p);
    const geometry=noCanvas?null:await verifyGeometry(p);
    if(noCanvas){
      A.ok(await id(p,'canvas').isHidden(),'Unavailable/forced canvas is still interactive');
      A.ok(await id(p,'fallback').isVisible(),'No fallback offered');
    }else{
      A.ok(await id(p,'canvas').isVisible());
      A.ok(await id(p,'fallback').isHidden());
    }
    for(let n=1;n<=6;n++)await chooseMarker(p,n,!noCanvas);
    if(!noCanvas){
      const prior=await draft(p), canvas=id(p,'canvas');
      const rect=await canvas.boundingBox();
      await canvas.tap({position:{x:rect.width/2,y:15}});
      A.deepEqual(await draft(p),prior,'A tap outside any marker changed the draft');
    }
    await activate(p,id(p,'reset'));
    await blank(p);
    const cases=[];
    for(const key of caseNames)cases.push(await tryCase(p,key,!noCanvas));
    await activate(p,id(p,'reset'));
    await blank(p);
    A.equal(await id(p,'case-control').getAttribute('aria-pressed'),'true','Clear drafts unexpectedly switches cases');
    await activate(p,summary(p));
    A.equal(await panel(p).evaluate(n=>n.open),false,'Native close failed');
    A.equal(await p.locator('#kw-station-c').getAttribute('aria-pressed'),'true','Annex reset old room position');
    A.equal(await p.locator('#kw-entry').inputValue(),'');
    A.ok(await p.locator('#kw-transfer').isDisabled(),'Annex wrote old Kangen progression');
    A.equal(p.url(),url);
    A.deepEqual(documents,[url]);
    A.deepEqual(requests.slice(requestStart),[],'Annex interaction fetched resources');
    A.deepEqual(problems,[]);
    const trace=await p.evaluate(()=>__m410QA);
    A.deepEqual(trace.audio,[],'Silent pitch exercise attempted audio');
    A.deepEqual(trace.writes,[],'Optional diagnostic wrote persistent progress');
    A.deepEqual(trace.route,[],'Opening/marking changed address/history');
    const touches=trace.taps.filter(x=>x==='kw-wt-canvas').length;
    A.equal(touches,noCanvas?0:14);
    const checks=trace.keys.filter(x=>x[0]==='Enter'&&x[1]==='kw-wt-check').length;
    A.equal(checks,12);
    return {tabs,touches,checks,minTarget,geometry,cases};
  } finally { await context.close(); }
}
(async()=>{
  const host=await serve();let browser;
  try {
    browser=await Browser.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const spatial=await route(browser,host.origin,false);
    const fallback=await route(browser,host.origin,true);
    A.deepEqual(spatial.cases,fallback.cases,'Native/noCanvas and spatial routes gave different evidence or scores');
    console.log(JSON.stringify({engine,version:browser.version(),serve:host.root===checkout?'source':'static',
      cases:caseNames,spatial,fallback,noEffects:true}));
  } finally {await browser?.close();await host.close();}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
