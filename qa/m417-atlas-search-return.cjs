'use strict';

// Actual same-tab navigation, not synthetic focus/activation or a timed music test.
const A=require('node:assert/strict'), path=require('node:path');
const {readFile,realpath,stat}=require('node:fs/promises');
const {createServer}=require('node:http');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium', port=Number(process.env.QA_PORT||0);
const root=path.resolve(__dirname,'..');
const atlas='/learning-atlas.html', input='#atlas-search', more='#atlas-search-more';
const rowLink=(id)=>'#atlas-search-results a[data-open="'+id+'"]';
const query='节奏';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
 '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp',
 '.png':'image/png','.woff2':'font/woff2','.jpg':'image/jpeg','.json':'application/json'};

async function serve(){
 const dir=await realpath(process.env.QA_STATIC_DIR||root);
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const url=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(url==='/favicon.ico')return res.writeHead(204).end();
   const f=await realpath(path.resolve(dir,url==='/'?'index.html':'.'+url));
   if(!f.startsWith(dir+path.sep)||!(await stat(f)).isFile())return res.writeHead(404).end();
   const bytes=await readFile(f);
   res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream',
    'Content-Length':bytes.length}).end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
 return {dir,server,origin:'http://127.0.0.1:'+server.address().port};
}

function install(){
 const q=window.__m417QA={id:crypto.randomUUID(),keys:[],inputs:[],clicks:[],shows:[]};
 HTMLCanvasElement.prototype.getContext=()=>null;
 const describe=e=>[e?.id||null,e?.getAttribute?.('data-open')||null,e?.getAttribute?.('href')||null];
 document.addEventListener('keydown',e=>q.keys.push([e.key,e.isTrusted,describe(e.target)]),true);
 document.addEventListener('input',e=>q.inputs.push([e.isTrusted,describe(e.target)]),true);
 document.addEventListener('click',e=>q.clicks.push([e.isTrusted,describe(e.target.closest('button,a'))]),true);
 window.addEventListener('pageshow',e=>q.shows.push(e.persisted));
}
const active=(p,s)=>p.evaluate(x=>document.activeElement.matches(x),s);
async function tabTo(p,selector,limit=30){
 if(await active(p,selector))return 0;
 for(let i=1;i<=limit;i++){
  await p.keyboard.press('Tab');
  if(await active(p,selector))return i;
 }
 throw Error('native Tab did not reach '+selector+'; last '+await p.evaluate(()=>document.activeElement.outerHTML).then(x=>x.slice(0,230)));
}
async function snapshot(p){
 return p.evaluate(()=>{
  const $=s=>document.querySelector(s), a=document.activeElement;
  const r=a.getBoundingClientRect(), s=getComputedStyle(a), at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  return {path:location.pathname,hash:location.hash,query:$('#atlas-search')?.value,
   searchParams:location.search,rows:[...document.querySelectorAll('#atlas-search-results a[data-open]')].map(x=>x.dataset.open),
   selected:$('#atlas-jump')?.value,moreHidden:$('#atlas-search-more')?.hidden,
   focus:{id:a.id,tag:a.tagName,open:a.dataset.open||null,inResults:!!a.closest('#atlas-search-results'),
    keyboard:a.matches(':focus-visible'),outline:s.outlineStyle,outlineWidth:parseFloat(s.outlineWidth),
    target:[r.x,r.y,r.width,r.height],hit:!!at&&(a===at||a.contains(at))},
   viewport:[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollLeft],
   history:history.length,type:performance.getEntriesByType('navigation')[0]?.type,id:__m417QA.id,shows:__m417QA.shows,
   visits:JSON.parse(localStorage.getItem('overtone-atlas-v1')||'null'),
   searchFallback:$('.atlas-canvas')?.dataset.atlasRenderer};
 });
}
function narrow(x){A.deepEqual(x.viewport,[320,568,320,0],x.path+' narrow viewport');}
function ring(x,gutter=0){
 const [px,py,w,h]=x.focus.target;
 A.ok(x.focus.keyboard&&x.focus.outline!=='none'&&x.focus.outlineWidth>=2&&x.focus.hit&&w>=44&&h>=44&&
   px>=gutter&&py>=gutter&&px+w<=320-gutter&&py+h<=568-gutter,'visible hit-tested keyboard focus, gutter '+gutter+'px: '+JSON.stringify(x.focus));
}

async function fresh(browser,origin){
 const ctx=await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce',serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(7000);
 const errors=[],requests=[],documents=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 p.on('request',r=>{const u=new URL(r.url());if(u.origin!==origin||!['GET','HEAD'].includes(r.method()))requests.push([r.method(),r.url()]);
  if(r.isNavigationRequest()&&r.resourceType()==='document')documents.push(u.pathname+u.search+u.hash);});
 await p.addInitScript(install);
 return {ctx,p,errors,requests,documents};
}

async function traverse(browser,origin,{room,expanded,startAtAcademy,verifyCleanReturn}){
 const {ctx,p,errors,requests,documents}=await fresh(browser,origin);
 try{
  const press=k=>p.keyboard.press(k);
  const waitPath=x=>p.waitForURL(u=>u.pathname===x);
  A.equal((await p.goto(origin+(startAtAcademy?'/':atlas))).status(),200);
  let academy=null;
  if(startAtAcademy){
   await p.locator('.campaign-hero').waitFor();narrow(await snapshot(p));
   A.equal(await tabTo(p,'[data-action="nav-toggle"]',4),2,'skip link then main menu');
   await press('Enter');
   A.ok(await active(p,'#sidebar .drawer-close'));
   await tabTo(p,'#sidebar [data-action="nav-jump-studies"]',9);
   await press('Enter');
   const atlasAnchor='#field-study-nav [data-study-id="learning-atlas"]';
   A.ok(await active(p,atlasAnchor));ring(await snapshot(p));
   academy=await p.evaluate(()=>__m417QA.clicks.slice());
   A.equal(academy.at(-1)[0],true);
   await Promise.all([waitPath(atlas),press('Enter')]);
  }
  await p.locator('.atlas-fallback').waitFor();
  const initial=await snapshot(p);narrow(initial);
  A.equal(initial.searchFallback,'unavailable');
  A.equal(initial.visits,null);
  A.equal(initial.query,'');
  const searchTabs=await tabTo(p,input);
  await p.keyboard.insertText(query);
  await p.locator('#atlas-search-results a').first().waitFor();
  const collapsed=await snapshot(p);
  A.equal(collapsed.rows.length,6);
  if(expanded){
   A.ok(!collapsed.rows.includes(room),'expanded test must use a result outside the first six');
   await tabTo(p,more);await press('Enter');
   await p.locator(rowLink(room)).waitFor();
  }else A.ok(collapsed.rows.indexOf(room)>0,'test must not use first result');
  const resultTabs=await tabTo(p,rowLink(room));
  const before=await snapshot(p);narrow(before);ring(before);
  A.equal(before.query,query);A.equal(before.focus.open,room);A.equal(before.visits,null);
  if(expanded)A.equal(before.rows.length,12);
  const keys=await p.evaluate(()=>__m417QA);
  A.deepEqual(keys.inputs,[[true,['atlas-search',null,null]]]);
  A.ok(keys.keys.length>=searchTabs+resultTabs&&keys.keys.every(k=>k[1]),'native keys only');
  await Promise.all([waitPath('/'+room+'.html'),press('Enter')]);
  await p.locator('main:visible').waitFor();
  const entered=await snapshot(p);narrow(entered);
  A.notEqual(entered.id,before.id);
  A.equal(entered.searchParams,'');A.equal(entered.hash,'');
  A.equal(entered.history,before.history+1);
  A.deepEqual(entered.visits,{visits:[room],last:room,bookmarks:[],rehearsals:[]});

  const backResponse=await p.goBack({waitUntil:'load'});
  A.ok(!backResponse||backResponse.ok(),'browser Back document response');
  await waitPath(atlas);
  await p.locator('.atlas-fallback').waitFor();
  // The showing document can receive native scroll restoration before its first paint.
  // Allow that paint, then require the entire outline, not just the clickable box.
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const after=await snapshot(p);narrow(after);
  console.log(JSON.stringify({case:room,expanded,academy:!!academy,searchTabs,resultTabs,before,after}));
  A.equal(after.history,before.history+1,'Back keeps forward entry without adding another');
  A.equal(after.searchParams,before.searchParams);
  A.equal(after.hash,before.hash);
  A.equal(after.query,query,'browser Back discarded search text');
  A.deepEqual(after.rows,before.rows,'browser Back must restore the exact visible ordered results');
  A.equal(after.moreHidden,before.moreHidden,'browser Back changed expanded-result control availability');
  A.equal(after.selected,before.selected,'browser Back changed the selected Atlas preview');
  A.equal(after.focus.inResults,true,'browser Back lost focus on the activating result link');
  A.equal(after.focus.open,room,'browser Back focused the wrong result');
  ring(after,6);
  A.deepEqual(after.visits,entered.visits,'Back must not create any extra visit or rehearsal');
  A.ok(!await p.evaluate(text=>[localStorage,sessionStorage].some(s=>Object.values(s).some(v=>v.includes(text))),query),
   'search phrase must not be saved into browser site storage');

  if(verifyCleanReturn){
   // Re-enter from the exact recovered focus with an unqualified native key.
   await Promise.all([waitPath('/'+room+'.html'),press('Enter')]);
   await p.locator('.room-atlas-return').waitFor();
   await tabTo(p,'.room-atlas-return',12);
   await Promise.all([waitPath(atlas),press('Enter')]);
   await p.locator('.atlas-fallback').waitFor();
   const freshReturn=await snapshot(p);narrow(freshReturn);
   A.equal(freshReturn.hash,'#'+room);
   A.equal(freshReturn.query,'','plain room return must not import an unrelated Atlas search');
   A.equal(freshReturn.focus.inResults,false);
   A.deepEqual(freshReturn.visits,entered.visits);
  }else{
   A.equal((await p.reload({waitUntil:'load'})).status(),200);
   await p.locator('.atlas-fallback').waitFor();
   const reloaded=await snapshot(p);narrow(reloaded);
   A.equal(reloaded.type,'reload');
   A.equal(reloaded.query,'','reload must not restore a Back-only search');
   A.equal(reloaded.focus.inResults,false);
   A.deepEqual(reloaded.rows,[]);
   A.deepEqual(reloaded.visits,entered.visits,'reload must not change visits');
  }
  A.deepEqual(errors,[]);A.deepEqual(requests,[]);
  return {room,expanded,restored:after.rows.length,loads:documents,differentBackDocument:before.id!==after.id,
   backNavigation:after.type,backFromBFCache:after.shows.includes(true),historyRestored:true,focusRestored:true,cleanReturn:verifyCleanReturn,cleanReload:!verifyCleanReturn};
 }finally{await ctx.close();}
}

(async()=>{
 A.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
 const {dir,server,origin}=await serve();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const rows=[];
  rows.push(await traverse(browser,origin,{room:'concert-hall',expanded:false,startAtAcademy:true,verifyCleanReturn:true}));
  rows.push(await traverse(browser,origin,{room:'tempo-trajectory',expanded:true,startAtAcademy:false,verifyCleanReturn:false}));
  console.log(JSON.stringify({engine,version:browser.version(),tree:dir,rows}));
 }finally{await browser?.close();await new Promise((yes,no)=>server.close(e=>e?no(e):yes()));}
})().catch(e=>{console.error(e);process.exitCode=1;});
