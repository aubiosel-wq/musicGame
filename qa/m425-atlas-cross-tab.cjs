'use strict';

// Same-origin, same-browser tabs; observe trusted storage delivery without
// synthesizing an event or seeding live storage. File input is a test fixture.
const A=require('node:assert/strict'),path=require('node:path');
const {realpath,readFile,stat}=require('node:fs/promises');
const {createServer}=require('node:http'),pw=require('playwright');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const atlas='/learning-atlas.html',key='overtone-atlas-v1',height=568;
const pulse='concert-hall',score='harmony-forge',incomingRoom='score-pavilion';
const root=path.resolve(process.env.QA_STATIC_DIR||path.resolve(__dirname,'..'));
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
 '.js':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml',
 '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};

async function serve(){
 const dir=await realpath(root);
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const url=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(url==='/favicon.ico')return res.writeHead(204).end();
   const file=await realpath(path.resolve(dir,url==='/'?'index.html':'.'+url));
   if(!file.startsWith(dir+path.sep)||!(await stat(file)).isFile())return res.writeHead(404).end();
   const body=await readFile(file);
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream',
    'Content-Length':body.length}).end(req.method==='HEAD'?undefined:body);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(0,'127.0.0.1',yes));
 return {server,origin:'http://127.0.0.1:'+server.address().port};
}

function install(storageKey){
 const trace=window.__m425QA={stores:[],actions:[],inputs:[]};
 const native=HTMLCanvasElement.prototype.getContext;
 HTMLCanvasElement.prototype.getContext=function(...args){
  return this.classList.contains('atlas-canvas')?null:native.apply(this,args);
 };
 window.addEventListener('storage',e=>{
  if(e.storageArea===localStorage&&(e.key===storageKey||e.key===null)){
   trace.stores.push({trusted:e.isTrusted,key:e.key,old:e.oldValue,new:e.newValue,url:new URL(e.url).pathname});
   // Only invoked by the explicit stale-display test. Real cross-tab storage
   // mutation/delivery still occurs; the fixture isolates a not-yet-refreshed UI.
   if(trace.holdUIUpdate)e.stopImmediatePropagation();
  }
 });
 document.addEventListener('click',e=>{
  const target=e.target.closest('a,button,summary');
  if(target)trace.actions.push({id:target.id,open:target.dataset.open||null,trusted:e.isTrusted});
 },true);
 document.addEventListener('input',e=>{
  if(e.target.id==='atlas-search')trace.inputs.push(e.isTrusted);
 },true);
}

const loc=(p,id)=>p.locator('#atlas-'+id);
const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const events=p=>p.evaluate(()=>__m425QA.stores);
const elementPress=async(p,id)=>{
 await p.bringToFront();
 await loc(p,id).focus();
 await p.keyboard.press('Enter');
};
async function observe(p,{oldCount,source}){
 // A listener installed before application startup must see a native event;
 // by the next JS task the application's same dispatch has also completed.
 await p.waitForFunction(count=>__m425QA.stores.length>count,oldCount,{polling:50,timeout:5500});
 const raw=await events(p);
 A.equal(raw.length,oldCount+1,'one event; no mirror write or duplicate record');
 const e=raw[oldCount];
 A.equal(e.trusted,true);
 A.equal(e.key,key);
 A.equal(e.url,source);
 return {old:JSON.parse(e.old),new:JSON.parse(e.new)};
}
const state=(last,visits,bookmarks,rehearsals)=>({last,visits,bookmarks,rehearsals});
async function view(p){
 return p.evaluate(()=>{
  const $=id=>document.getElementById('atlas-'+id);
  return {
   local:{href:location.pathname+location.search+location.hash,history:history.length,entry:history.state,
    selected:$('jump').value,search:$('search').value,more:$('search-more').hidden,
    rows:[...$('search-results').querySelectorAll('a[data-open]')].map(x=>x.dataset.open)},
   record:{bookmarked:$('bookmark').getAttribute('aria-pressed')==='true',
    rehearsed:$('rehearsal').getAttribute('aria-pressed')==='true',
    favorites:[...$('bookmarks').querySelectorAll('a[data-open]')].map(x=>x.dataset.open),
    resume:$('resume').hidden?null:$('resume').dataset.open,display:$('record').textContent},
   focus:document.activeElement?.id,
   canvas:document.querySelector('.atlas-canvas').dataset.atlasRenderer,
   viewport:[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollLeft],
   overflows:[...document.querySelectorAll('body *')].flatMap(el=>{
    const rect=el.getBoundingClientRect();
    if(rect.right<=innerWidth+1||rect.width===0)return [];
    return [{tag:el.localName,id:el.id,cl:el.getAttribute('class')||'',right:rect.right,
     width:rect.width,text:el.textContent.trim().slice(0,65)}];
   }),
  };
 });
}
async function hit(p,id){
 const control=loc(p,id);
 const r=await control.boundingBox();
 A.ok(r&&r.width>0&&r.height>0,id+' remains a visible target: '+JSON.stringify(r));
 await p.bringToFront();
 await control.tap();
}
async function search(p,{expand}){
 const input=loc(p,'search');
 await p.bringToFront();
 await input.tap();
 await p.keyboard.insertText('节奏');
 await loc(p,'search-results').locator('a[data-open]').first().waitFor();
 A.equal(await loc(p,'search-results').locator('a[data-open]').count(),6);
 if(expand){await hit(p,'search-more');A.equal(await loc(p,'search-results').locator('a[data-open]').count(),12);}
 A.deepEqual(await p.evaluate(()=>__m425QA.inputs),[true]);
}
async function fresh(browser,origin){
 const context=await browser.newContext({viewport:{width:320,height},hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(install,key);
 const errors=[],external=[];
 for(const event of ['page'])context.on(event,p=>{
  p.setDefaultTimeout(7500);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 });
 await context.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin||!['GET','HEAD'].includes(req.method())){external.push([req.method(),req.url()]);return route.abort();}
  return route.continue();
 });
 const left=await context.newPage(),right=await context.newPage();
 await left.setViewportSize({width:264,height});
 return {context,left,right,errors,external};
}

async function check(browser,origin){
 const {context,left:Apage,right:Bpage,errors,external}=await fresh(browser,origin);
 const report={mismatches:[],steps:[]};
 const expect=(label,actual,wanted)=>{
  try{A.deepEqual(actual,wanted);}catch{report.mismatches.push({label,actual,wanted});}
 };
 const seen=async(label,p,oldCount,source)=>{
  const receipt=await observe(p,{oldCount,source});report.steps.push({label,receipt});return receipt;
 };
 const trusted=async(p,id)=>{
  const last=await p.evaluate(()=>__m425QA.actions.at(-1));
  A.equal(last?.id,id);A.equal(last?.trusted,true);
 };
 try{
  A.equal((await Apage.goto(origin+atlas+'#'+pulse)).status(),200);
  A.equal((await Bpage.goto(origin+atlas+'#'+score)).status(),200);
  for(const p of [Apage,Bpage])await p.locator('.atlas-fallback').waitFor();
  await search(Apage,{expand:true});
  await search(Bpage,{expand:false});
  const [av,bv]=await Promise.all([view(Apage),view(Bpage)]);
  for(const [v,width] of [[av,264],[bv,320]]){
   A.equal(v.canvas,'unavailable');
   expect(width+'px layout fits after real input and expanded search',v.viewport,[width,height,width,0]);
   if(v.overflows.length)report.steps.push({label:width+'px overflow diagnosis',elements:v.overflows});
  }
  A.equal(av.local.selected,pulse);A.equal(bv.local.selected,score);
  A.deepEqual(await read(Apage),null);A.deepEqual(await read(Bpage),null);

  await hit(Apage,'bookmark');await trusted(Apage,'atlas-bookmark');
  const bookmarked=await seen('left tap bookmark → right native event',Bpage,0,atlas);
  A.deepEqual(bookmarked.new,state(null,[],[pulse],[]));
  const passiveB=await view(Bpage);
  expect('right shows other-tab bookmark without refresh',passiveB.record.favorites,[pulse]);
  expect('right own tab selection/rows/history unchanged',passiveB.local,bv.local);
  expect('right own search focus unchanged',passiveB.focus,bv.focus);
  expect('passive right does not write/echo to left',await events(Apage),[]);
  for(const [tab,label] of [[Apage,'left 264px'],[Bpage,'right 320px']]){
   for(const id of ['bookmark','rehearsal','enter']){
    const box=await loc(tab,id).boundingBox();
    expect(label+' '+id+' is at least a real 44×44 target',!!box&&box.width>=44&&box.height>=44,true);
    report.steps.push({label:label+' effective '+id+' target',width:box?.width,height:box?.height});
   }
  }

  await elementPress(Bpage,'rehearsal');await trusted(Bpage,'atlas-rehearsal');
  const rehearsed=await seen('right keyboard rehearsal → left native event',Apage,0,atlas);
  const combined=state(null,[],[pulse],[score]);
  expect('sequential changes to independent fields both remain stored',rehearsed.new,combined);
  expect('left bookmark remains pressed', (await view(Apage)).record.bookmarked,true);
  expect('right rehearsal selected',(await view(Bpage)).record.rehearsed,true);
  expect('left expanded search remains local to left',(await view(Apage)).local,av.local);

  // Test the same Atlas records through a native document history journey.
  // The entered classroom must become the right document, not a preview jump.
  const beforeVisitEvents=(await events(Apage)).length;
  await Promise.all([Bpage.waitForURL(origin+'/'+score+'.html'),elementPress(Bpage,'enter')]);
  const visited=await seen('right opens real classroom → left native event',Apage,beforeVisitEvents,atlas);
  const entered=state(score,[score],[pulse],[score]);
  expect('ordinary classroom entry preserves both types of annotation',visited.new,entered);
  expect('left resume passively points to entered classroom',(await view(Apage)).record.resume,score);
  await Bpage.goBack({waitUntil:'load'});
  await Bpage.waitForURL(origin+atlas+'#'+score);
  await Bpage.locator('.atlas-fallback').waitFor();
  expect('Back itself adds no visit or annotation',await read(Bpage),visited.new);

  const beforeClearEvents=(await events(Apage)).length;
  await Bpage.bringToFront();await Bpage.locator('.atlas-privacy summary').tap();
  await hit(Bpage,'clear');await trusted(Bpage,'atlas-clear');
  const cleared=await seen('right confirmed Atlas clear → left native event',Apage,beforeClearEvents,atlas);
  A.equal(cleared.new,null);
  const empty=await view(Apage);
  expect('left stale bookmark is cleared immediately',empty.record.bookmarked,false);
  expect('left stale resume is cleared immediately',empty.record.resume,null);
  expect('left selected door, expanded results, and history survive clear',empty.local,av.local);

  const beforeFirstAfterClear=(await events(Bpage)).length;
  await hit(Apage,'rehearsal');await trusted(Apage,'atlas-rehearsal');
  const afterClear=await seen('left opts to rehearse after right clear',Bpage,beforeFirstAfterClear,atlas);
  expect('new note after clear cannot resurrect any removed record',afterClear.new,state(null,[],[],[pulse]));

  // Use the actual save-file picker, preview, and confirm path; no storage stub.
  await Bpage.goto(origin+'/portable-save.html');
  const imported=state(incomingRoom,[incomingRoom],[incomingRoom],[incomingRoom]);
  const file={name:'m425-portable-separate-fresh-records.json',mimeType:'application/json',
   buffer:Buffer.from(JSON.stringify({format:'overtone-portable-save',version:1,academy:null,atlas:imported}))};
  const beforeImportEvents=(await events(Apage)).length;
  await Bpage.locator('#save-file').setInputFiles(file);
  await Bpage.locator('#save-preview').waitFor();
  A.match(await Bpage.locator('#save-incoming').textContent(),/1 间访问、1 项收藏、1 项自记排练/);
  expect('import preview leaves original records untouched',await read(Apage),afterClear.new);
  expect('import preview dispatches no record write',(await events(Apage)).length,beforeImportEvents);
  await Bpage.bringToFront();await Bpage.locator('#save-confirm').tap();await trusted(Bpage,'save-confirm');
  await Bpage.waitForFunction(()=>document.querySelector('#save-status').textContent.includes('已替换本地记录'));
  const replaced=await seen('right confirms portable import → left native event',Apage,beforeImportEvents,'/portable-save.html');
  A.deepEqual(replaced.new,imported);
  const replaceView=await view(Apage);
  expect('left shows imported favorite and resume',replaceView.record.favorites,[incomingRoom]);
  expect('left shows imported resume',replaceView.record.resume,incomingRoom);
  expect('left old rehearsal disappears after import',replaceView.record.rehearsed,false);
  expect('left own search/selection/history survive import',replaceView.local,av.local);

  await elementPress(Apage,'bookmark');await trusted(Apage,'atlas-bookmark');
  const importWrite=await seen('left writes again without overwriting imported records',Bpage,0,atlas);
  expect('local edit preserves imported records and does not revive old ones',importWrite.new,
   state(incomingRoom,[incomingRoom],[pulse,incomingRoom],[incomingRoom]));
  expect('left search query never leaked to persistent/session storage',await Apage.evaluate(()=>
   [localStorage,sessionStorage].some(s=>Object.values(s).some(v=>v.includes('节奏')))),false);
  expect('left no reload during update',(await view(Apage)).local,av.local);
  report.final={left:await view(Apage),store:await read(Apage)};
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  console.log(JSON.stringify({engine,version:browser.version(),tree:root,...report}));
  A.deepEqual(report.mismatches,[],'M425 Atlas views and writes must converge');
 }finally{await context.close();}
}

async function checkStaleIntent(browser,origin){
 const {context,left,right,errors,external}=await fresh(browser,origin);
 try{
  for(const p of [left,right]){
   A.equal((await p.goto(origin+atlas+'#'+score)).status(),200);
   await p.locator('.atlas-fallback').waitFor();
  }
  const result=[];
  for(const [id,field] of [['bookmark','bookmarks'],['rehearsal','rehearsals']]){
   for(const wanted of [true,false]){
    const count=(await events(left)).length;
    await left.evaluate(()=>{__m425QA.holdUIUpdate=true;});
    await elementPress(right,id);
    const receipt=await observe(left,{oldCount:count,source:atlas});
    A.deepEqual(receipt.new[field],wanted?[score]:[]);
    A.equal(await loc(left,id).getAttribute('aria-pressed'),String(!wanted),'stale display is deliberate');
    const rightCount=(await events(right)).length;
    await elementPress(left,id);
    const click=await left.evaluate(()=>__m425QA.actions.at(-1));
    A.deepEqual(click,{id:'atlas-'+id,open:null,trusted:true});
    A.deepEqual(await read(right),receipt.new,'stale tap applies the displayed intent, not inversion of latest durable data');
    A.equal(await loc(left,id).getAttribute('aria-pressed'),String(wanted),'writer reconciles itself even when its current action is a no-op');
    A.equal((await events(right)).length,rightCount,'no-op intent does not broadcast a rewrite');
    result.push({field,wanted,durable:receipt.new[field],trustedClick:true});
   }
  }
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  console.log(JSON.stringify({engine,version:browser.version(),staleDisplay:'isolated app listener; trusted browser writes and delivery',result}));
 }finally{await context.close();}
}

(async()=>{
 A.ok(['chromium','webkit'].includes(engine));
 const {server,origin}=await serve();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  await check(browser,origin);
  await checkStaleIntent(browser,origin);
 }finally{
  await browser?.close();
  await new Promise((yes,no)=>server.close(e=>e?no(e):yes()));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
