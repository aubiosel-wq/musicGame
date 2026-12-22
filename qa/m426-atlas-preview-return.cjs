'use strict';

// Trusted keyboard: search -> preview -> room's main CTA -> real Back.
// Explicit room return and reload are deliberately not browser Back.
const A=require('node:assert/strict'),path=require('node:path');
const {readFile,realpath,stat}=require('node:fs/promises');
const {createServer}=require('node:http'),pw=require('playwright');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const root=path.resolve(process.env.QA_STATIC_DIR||path.resolve(__dirname,'..'));
const atlas='/learning-atlas.html', query='节奏', height=568, key='overtoneAtlasSearchReturn';
const input='#atlas-search',more='#atlas-search-more',cta='#atlas-enter';
const roomPreview=room=>'#atlas-search-results button[data-search-preview][data-preview="'+room+'"]';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
 '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp',
 '.png':'image/png','.woff2':'font/woff2','.jpg':'image/jpeg','.json':'application/json'};

async function serve(){
 const dir=await realpath(root);
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const u=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(u==='/favicon.ico')return res.writeHead(204).end();
   const file=await realpath(path.resolve(dir,u==='/'?'./index.html':'.'+u));
   if(!file.startsWith(dir+path.sep)||!(await stat(file)).isFile())return res.writeHead(404).end();
   const bytes=await readFile(file);
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':bytes.length})
    .end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(0,'127.0.0.1',yes));
 return {server,dir,origin:'http://127.0.0.1:'+server.address().port};
}
function install(){
 HTMLCanvasElement.prototype.getContext=()=>null;
 const q=window.__m426QA={id:crypto.randomUUID(),keys:[],inputs:[],clicks:[],shows:[]};
 const label=e=>[e?.id||null,e?.dataset?.preview||null,e?.dataset?.open||null];
 document.addEventListener('keydown',e=>q.keys.push([e.key,e.isTrusted,label(e.target)]),true);
 document.addEventListener('input',e=>q.inputs.push([e.isTrusted,label(e.target)]),true);
 document.addEventListener('click',e=>{
  const target=e.target.closest('button,a');
  const row=[e.isTrusted,label(target),e.detail,[e.ctrlKey,e.metaKey,e.altKey,e.shiftKey]];
  q.clicks.push(row);
  if(target?.id==='atlas-enter'||target?.classList.contains('room-atlas-return'))
   console.log('__m426_activation__ '+JSON.stringify(row));
 },true);
 window.addEventListener('pageshow',e=>q.shows.push({trusted:e.isTrusted,persisted:e.persisted}));
}
const active=(p,s)=>p.evaluate(s=>document.activeElement.matches(s),s);
async function tabTo(p,selector,{reverse=false,limit=70}={}){
 for(let i=0;i<=limit;i++){
  if(await active(p,selector))return i;
  if(i<limit)await p.keyboard.press(reverse?'Shift+Tab':'Tab');
 }
 throw Error('native '+(reverse?'Shift+Tab':'Tab')+' did not reach '+selector+'; active: '+
  (await p.evaluate(()=>document.activeElement.outerHTML)).slice(0,200));
}
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const goURL=(p,path)=>p.waitForURL(u=>u.pathname===path);
const visits=room=>({last:room,visits:[room],bookmarks:[],rehearsals:[]});
async function snap(p){
 return p.evaluate(()=>{
  const $=s=>document.querySelector(s),a=document.activeElement,css=getComputedStyle(a),r=a.getBoundingClientRect();
  const mid=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  const enter=$('#atlas-enter'),returnState=history.state;
  return {path:location.pathname,hash:location.hash,searchParams:location.search,query:$('#atlas-search')?.value,
   rows:[...document.querySelectorAll('#atlas-search-results a[data-open]')].map(e=>e.dataset.open),
   moreHidden:$('#atlas-search-more')?.hidden,help:$('#atlas-search-help')?.textContent,
   renderer:$('.atlas-canvas')?.dataset.atlasRenderer,selected:$('#atlas-jump')?.value,
   enter:enter&&{room:enter.dataset.open,href:enter.getAttribute('href')},
   focus:{id:a.id,tag:a.tagName,open:a.dataset.open||null,keyboard:a.matches(':focus-visible'),
    outline:css.outlineStyle,width:parseFloat(css.outlineWidth)||0,offset:parseFloat(css.outlineOffset)||0,
    rect:[r.x,r.y,r.width,r.height],hit:!!mid&&(a===mid||a.contains(mid))},
   history:history.length,returnState,scrollY,doc:__m426QA.id,shows:__m426QA.shows,
   nav:performance.getEntriesByType('navigation')[0]?.type,
   visits:JSON.parse(localStorage.getItem('overtone-atlas-v1')||'null'),
   leaks:[localStorage,sessionStorage].some(s=>Object.values(s).some(v=>v.includes('节奏')))};
 });
}
async function viewport(p,w){
 const found=await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollLeft]);
 A.deepEqual(found,[w,height,w,0],'Atlas no horizontal overflow');
 return found;
}
function focusRing(f,width){
 const [x,y,w,h]=f.rect,gutter=Math.max(5,f.width+Math.max(0,f.offset));
 A.ok(f.id==='atlas-enter'&&f.tag==='A'&&f.keyboard&&f.outline!=='none'&&f.width>=2&&f.hit&&
  w>=44&&h>=44&&x>=gutter&&y>=gutter&&x+w<=width-gutter&&y+h<=height-gutter,
  'native visible CTA focus ring with full gutter and center hit: '+JSON.stringify(f));
}
async function fresh(browser,origin,width){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 await ctx.addInitScript(install);
 const p=await ctx.newPage();p.setDefaultTimeout(6500);
 const errors=[],requests=[],documents=[],activations=[];
 p.on('console',entry=>{
  const line=entry.text(),prefix='__m426_activation__ ';
  if(line.startsWith(prefix))activations.push(JSON.parse(line.slice(prefix.length)));
 });
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 p.on('request',r=>{
  const u=new URL(r.url());
  if(u.origin!==origin||!['GET','HEAD'].includes(r.method()))requests.push([r.method(),r.url()]);
  if(r.isNavigationRequest()&&r.resourceType()==='document')documents.push(u.pathname+u.search+u.hash);
 });
 return {ctx,p,errors,requests,documents,activations};
}
async function preview(p,origin,{width,room,expanded},seed){
 A.equal((await p.goto(origin+atlas)).status(),200);
 await p.locator('.atlas-fallback').waitFor();
 await viewport(p,width);
 const initial=await snap(p);
 A.equal(initial.renderer,'unavailable');A.equal(initial.query,'');A.equal(initial.visits,null);
 if(seed)await p.evaluate(seed=>history.replaceState(seed,''),seed);
 await tabTo(p,input);
 await p.keyboard.insertText(query);
 await p.locator('#atlas-search-results a[data-open]').first().waitFor();
 const collapsed=await snap(p);A.equal(collapsed.rows.length,6);
 if(expanded){
  A.equal(collapsed.rows.includes(room),false,'expanded case comes from beyond first page');
  await tabTo(p,more);await p.keyboard.press('Enter');
  await p.locator(roomPreview(room)).waitFor();
 }
 await tabTo(p,roomPreview(room));
 await p.keyboard.press('Enter');
 A.ok(await active(p,'#atlas-room'),'search preview focuses its room heading');
 await tabTo(p,cta);
 const before=await snap(p);
 A.equal(before.query,query);A.equal(before.selected,room);
 A.deepEqual(before.enter,{room,href:'/'+room+'.html'});
 A.equal(before.leaks,false);A.equal(before.visits,null,'no visit from preview');
 A.equal(before.history,initial.history,'no additional history slot from preview or expansion');
 A.equal(before.rows.length,expanded?12:6);A.ok(before.rows.includes(room));
 const keyboard=await p.evaluate(()=>__m426QA);
 A.deepEqual(keyboard.inputs,[[true,['atlas-search',null,null]]]);
 A.ok(keyboard.keys.length>=12&&keyboard.keys.every(e=>e[1]));
 A.deepEqual(keyboard.clicks.at(-1),[true,[null,room,null],0,[false,false,false,false]]);
 await viewport(p,width);
 return {before,keys:keyboard.keys.length};
}
async function enter(p,room){
 A.ok(await active(p,cta),'native Enter targets the focused main CTA');
 await Promise.all([goURL(p,'/'+room+'.html'),p.keyboard.press('Enter')]);
 await p.locator('main:visible').waitFor();
 return await snap(p);
}
async function searchBack(p){
 const response=await p.goBack({waitUntil:'load'});
 A.ok(!response||response.ok(),'native browser Back response');
 await goURL(p,atlas);await p.locator('.atlas-fallback').waitFor();await frame(p);
 return await snap(p);
}
async function traversal(browser,origin,scenario){
 const {width,room,expanded,unrelated,clean}=scenario;
 const {ctx,p,errors,requests,documents,activations}=await fresh(browser,origin,width);
 // External state of this history entry is not the test's source of truth for search.
 const seed={fixtureRouting:{owner:'unchanged',zero:0}};
 try{
  const {before,keys}=await preview(p,origin,scenario,seed);
  if(unrelated){
   // The district control selects the *same* room. Comparing id, hash and
   // visible search text cannot distinguish this from search-derived intent.
   const button='button[data-district="pulse"]';
   await tabTo(p,button,{reverse:true});
   await p.keyboard.press('Enter');
   A.equal((await snap(p)).selected,room,'same-room non-search selection');
   await tabTo(p,cta);
   const now=await snap(p);
   A.deepEqual([now.hash,now.query,now.rows,now.enter],[before.hash,before.query,before.rows,before.enter]);
  }
  const entered=await enter(p,room);
  A.deepEqual(activations,[[true,['atlas-enter',null,room],0,[false,false,false,false]]]);
  A.equal(entered.path,'/'+room+'.html');A.equal(entered.hash,'');A.equal(entered.searchParams,'');
  A.equal(entered.history,before.history+1);A.deepEqual(entered.visits,visits(room));
  const after=await searchBack(p);
  const dimensions=await viewport(p,width);
  const row={scenario:unrelated?'unrelated-same-room':'search-preview',width,room,expanded,keys,documents:documents.slice(),
   before:{hash:before.hash,query:before.query,rows:before.rows,focus:before.focus},
   after:{hash:after.hash,query:after.query,rows:after.rows,focus:after.focus,nav:after.nav,
    cold:after.doc!==before.doc,shows:after.shows,state:after.returnState,leaks:after.leaks,visits:after.visits,viewport:dimensions}};
  console.log(JSON.stringify({diagnostic:row}));
  A.equal(after.doc!==before.doc,true,'cold Back created a fresh Atlas document');
  A.equal(after.nav,'back_forward');
  A.deepEqual(after.shows,[{trusted:true,persisted:false}],'native pageshow without BFCache');
  A.equal(after.history,entered.history,'Back retained forward entry');
  A.equal(after.hash,before.hash);A.equal(after.searchParams,before.searchParams);
  A.equal(after.selected,before.selected);A.deepEqual(after.enter,before.enter);
  A.deepEqual(after.returnState?.fixtureRouting,seed.fixtureRouting,'unrelated history payload preserved');
  A.equal(after.leaks,false);A.deepEqual(after.visits,entered.visits,'no extra progress on Back');
  if(unrelated){
   A.equal(after.query,'','ambient search must not claim the non-search CTA');
   A.deepEqual(after.rows,[]);A.notEqual(after.focus.id,'atlas-enter');
   A.equal(Object.hasOwn(after.returnState??{},key),false);
  }else{
   A.equal(after.query,query,'Back lost the preview origin query');
   A.deepEqual(after.rows,before.rows,'Back must restore exact visible result order and limit');
   A.equal(after.moreHidden,before.moreHidden);A.equal(after.help,before.help);
   A.equal(after.focus.open,room);focusRing(after.focus,width);
   if(clean==='room'){
    // Re-enter via restored CTA then use the actual room's explicit Atlas link.
    await enter(p,room);await p.locator('.room-atlas-return').waitFor();
    await tabTo(p,'.room-atlas-return',{limit:20});
    await Promise.all([goURL(p,atlas),p.keyboard.press('Enter')]);await p.locator('.atlas-fallback').waitFor();await frame(p);
    const fresh=await snap(p);A.equal(fresh.hash,'#'+room);A.equal(fresh.query,'');
    A.deepEqual(fresh.rows,[]);A.notEqual(fresh.focus.id,'atlas-enter');
    A.deepEqual(fresh.visits,entered.visits);
   }else{
    A.equal((await p.reload({waitUntil:'load'})).status(),200);await p.locator('.atlas-fallback').waitFor();await frame(p);
    const reload=await snap(p);
    A.equal(reload.nav,'reload');A.equal(reload.query,'');A.deepEqual(reload.rows,[]);
    A.notEqual(reload.focus.id,'atlas-enter');A.equal(Object.hasOwn(reload.returnState??{},key),false);
    A.deepEqual(reload.returnState?.fixtureRouting,seed.fixtureRouting);A.deepEqual(reload.visits,entered.visits);
   }
  }
  A.deepEqual(errors,[]);A.deepEqual(requests,[]);
  const activationsRequired=clean==='room'?3:1;
  A.equal(activations.length,activationsRequired);
  A.ok(activations.every(e=>e[0]&&e[2]===0&&e[3].every(v=>!v)),'trusted plain keyboard link activations');
  return {width,room,expanded,nativeLinkActivations:activationsRequired,unrelated:!!unrelated,restored:after.rows.length,focus:after.focus.id||after.focus.tag,
   hit:after.focus.hit,outline:after.focus.width,viewport:dimensions,historyPreserved:true,noDurableQuery:true,
   coldBack:true,clean:clean??null,documents};
 }finally{await ctx.close();}
}
async function modified(browser,origin){
 const width=320,room='concert-hall';
 const {ctx,p,errors,requests,documents,activations}=await fresh(browser,origin,width);
 try{
  const {before}=await preview(p,origin,{width,room,expanded:false});
  const [newTab]=await Promise.all([ctx.waitForEvent('page',{timeout:6500}),
   p.locator(cta).click({modifiers:['Control']})]);
  await goURL(newTab,'/'+room+'.html');
  await newTab.locator('main:visible').waitFor();
  const after=await snap(p);
  A.equal(after.doc,before.doc);
  A.deepEqual(documents,[atlas],'modifier opened another tab, not this history entry');
  A.equal(after.history,before.history);A.equal(after.hash,before.hash);
  A.equal(after.query,before.query);A.deepEqual(after.rows,before.rows);
  A.deepEqual(after.returnState,before.returnState);
  A.equal(Object.hasOwn(after.returnState??{},key),false,'modified launch does not write a Back memo');
  A.equal(await p.locator('.atlas-departure').getAttribute('data-state'),null);
  A.deepEqual(activations,[[true,['atlas-enter',null,room],1,[true,false,false,false]]]);
  A.deepEqual(after.visits,visits(room),'existing visit behavior is unchanged for a new-tab launch');
  A.deepEqual(errors,[]);A.deepEqual(requests,[]);
  await newTab.close();
  return {nativeModifiedClick:true,newTab:true,noSameTabNavigation:true,noBackMemo:true,existingVisit:true};
 }finally{await ctx.close();}
}
(async()=>{
 A.ok(['chromium','webkit'].includes(engine));
 const {server,dir,origin}=await serve();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const rows=[],failures=[];
  for(const s of [{width:320,room:'concert-hall',expanded:false,clean:'room'},
   {width:264,room:'tempo-trajectory',expanded:true,clean:'reload'},
   {width:320,room:'concert-hall',expanded:false,unrelated:true}]){
   try{rows.push(await traversal(browser,origin,s));}
   catch(e){failures.push({scenario:s,error:e.message});}
  }
  let modifier=null;
  try{modifier=await modified(browser,origin);}
  catch(e){failures.push({scenario:'Control+click main CTA',error:e.message});}
  console.log(JSON.stringify({engine,version:browser.version(),tree:dir,rows,modifier,failures}));
  A.deepEqual(failures,[],'M426 browser routes');
 }finally{
  await browser?.close();
  await new Promise((yes,no)=>server.close(e=>e?no(e):yes()));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
