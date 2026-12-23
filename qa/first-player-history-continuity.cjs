'use strict';
// Start from a fresh browser profile, seed exactly one Atlas bookmark through
// UI, and leave a native Hall rehearsal mid-flight using browser Back. A
// passing receipt describes the observed history mechanism, not BFCache
// support in contexts that performed a fresh navigation.
const {strict:A}=require('node:assert'),{spawn}=require('node:child_process');
const {createServer}=require('node:http'),{readFile,realpath}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path'),net=require('node:net');
const {chromium,webkit}=require('playwright');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..'));
const engine=process.env.QA_BROWSER||'chromium';
const staticDir=process.env.QA_STATIC_DIR;
const prefix='FIRST_PLAYER_HISTORY_WITNESS_V1 ';
const free=()=>new Promise((ok,no)=>{const p=net.createServer();p.once('error',no);p.listen(0,'127.0.0.1',()=>{
 const port=p.address().port;p.close(error=>error?no(error):ok(port));
});});
async function serveStatic(directory,port){
 const dir=await realpath(directory),origin='http://127.0.0.1:'+port;
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.json':'application/json'};
 const p=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const path=decodeURIComponent(new URL(req.url,origin).pathname);
   if(path==='/favicon.ico')return res.writeHead(204).end();
   const file=await realpath(resolve(dir,path==='/'?'index.html':'.'+path));
   if(!file.startsWith(dir+sep))return res.writeHead(404).end();
   const bytes=await readFile(file);
   res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Content-Length':bytes.length,
    'Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((ok,no)=>p.once('error',no).listen(port,'127.0.0.1',ok));
 return ()=>new Promise((ok,no)=>p.close(error=>error?no(error):ok()));
}
const frames=p=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
function observe({prefix,origin}){
 if(location.origin!==origin)return;
 const report=(kind,data)=>console.debug(prefix+JSON.stringify({kind,doc:performance.timeOrigin,path:location.pathname,...data}));
 const q=window.__m447Return={created:0,starts:[],stops:[],ctx:null,shows:[]};
 addEventListener('pageshow',e=>{
  const row={trusted:e.isTrusted,persisted:e.persisted,type:performance.getEntriesByType('navigation')[0]?.type};
  q.shows.push(row);report('show',row);
 });
 const take=e=>report('hide',{trusted:e.isTrusted,persisted:e.persisted,starts:q.starts.length,stops:q.stops.length});
 // Report after application visibilitychange/pagehide teardown, even when the browser caches the old document.
 document.addEventListener('DOMContentLoaded',()=>addEventListener('pagehide',take));
 const ac=window.AudioContext??window.webkitAudioContext;
 if(ac)window.AudioContext=class extends ac{
  constructor(...args){super(...args);q.created++;report('context',{id:q.created});}
 };
 const P=OscillatorNode.prototype, start=P.start, stop=P.stop;
 P.start=function(when=0,...extra){
  const result=start.call(this,when,...extra);q.ctx=this.context;q.starts.push(when);return result;
 };
 P.stop=function(when,...extra){
  const result=stop.call(this,when,...extra);q.stops.push({when:when??null,current:this.context.currentTime});
  return result;
 };
 for(const m of ['setItem','removeItem','clear']){
  const native=Storage.prototype[m];Storage.prototype[m]=function(...args){
   report('storage',{m,key:args[0]??null,scope:this===localStorage?'local':'session'});
   return native.apply(this,args);
  };
 }
 addEventListener('click',e=>{
  if(e.target?.closest?.('#atlas-bookmark,.atlas-bar > a,#campaign-rehearsal-ticket,#hall-prepare-poly,#hall-poly-start'))
    report('click',{id:e.target.closest('a,button').id||'atlas-home',trusted:e.isTrusted,input:e.detail===0?'keyboard':'point'});
 },true);
}
const snap=p=>p.evaluate(()=>{
 const store=x=>Object.keys(x).sort().map(k=>[k,x.getItem(k)]);
 const q=window.__m447Return;
 return {doc:performance.timeOrigin,shows:q.shows, local:store(localStorage),session:store(sessionStorage),
  count:[q.created,q.starts.length,q.stops.length],viewport:[innerWidth,document.documentElement.scrollWidth],
  phase:document.querySelector('#hall-phase')?.textContent??null,focus:document.activeElement?.id??null,
  status:document.querySelector('#hall-status')?.textContent??null};
});
async function waitNativeShow(p,kind,prior){
 const x=await snap(p);
 const isHistory=x.shows.at(-1)?.persisted===true||x.shows.at(-1)?.type==='back_forward';
 A.ok(isHistory&&x.shows.at(-1).trusted,kind+' lacks actual browser back/forward page receipt '+JSON.stringify(x.shows));
 A.equal(x.shows.at(-1).persisted,x.doc===prior);
 return x;
}
const dims=loc=>loc.evaluate(e=>{const b=e.getBoundingClientRect();const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return [b.x,b.y,b.width,b.height,e.contains(hit),innerWidth,innerHeight];});
async function run(){
 A.ok(['chromium','webkit'].includes(engine));
 const requested=Number(process.env.QA_PORT||0);
 A.ok(Number.isInteger(requested)&&requested>=0&&requested<=65535,'invalid first-player history port');
 const port=requested||await free(),origin='http://127.0.0.1:'+port;
 let browser,proc,closeStatic,banner='',serverError;
 try{
  if(staticDir)closeStatic=await serveStatic(staticDir,port);
  else{
   proc=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','ignore']});
   proc.stdout.on('data',buf=>{banner=(banner+buf.toString()).slice(-1024);});
   proc.on('error',e=>{serverError=e;});
   for(let i=0;!banner.split('\n').includes('Overtone is ready at '+origin);i++){
    if(serverError)throw serverError;
    A.ok(i<100&&proc.exitCode===null&&proc.signalCode===null,'first-player history source server did not announce its port');
    await new Promise(r=>setTimeout(r,50));
   }
  }
  A.ok(await fetch(origin+'/').then(r=>r.ok),'first-player history server not ready');
  browser=await ({chromium,webkit})[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE,...(engine==='chromium'?{args:['--no-sandbox']}:{} )});
  const ctx=await browser.newContext({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.addInitScript(observe,{prefix,origin});
  const p=await ctx.newPage(),ev=[],errors=[],off=[];
  p.setDefaultTimeout(5500);
  p.on('console',m=>{const s=m.text();if(s.startsWith(prefix))ev.push(JSON.parse(s.slice(prefix.length)));else if(m.type()==='error')errors.push(s);});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
  p.on('request',r=>{if(new URL(r.url()).origin!==origin||r.method()!=='GET')off.push(r.url());});
  await p.goto(origin+'/learning-atlas.html#concert-hall');
  const bookmark=p.locator('#atlas-bookmark');
  A.equal(await bookmark.getAttribute('aria-pressed'),'false');
  await bookmark.press('Enter');
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('overtone-atlas-v1'))?.bookmarks?.includes('concert-hall'));
  const atlas=await snap(p);
  A.equal(await bookmark.getAttribute('aria-pressed'),'true');
  await Promise.all([p.waitForURL(origin+'/'),p.locator('.atlas-bar > a').press('Enter')]);
  const ticket=p.locator('#campaign-rehearsal-ticket');
  await ticket.waitFor({state:'visible'});await frames(p);
  const base=await snap(p);A.deepEqual(base.local,atlas.local);
  const [x,y,w,h,hit,wv,hv]=await dims(ticket);
  A.ok(hit&&w>=44&&h>=44&&x>=0&&y>=0&&x+w<=wv&&y+h<=hv);
  const storageSignature=({m,key,scope})=>[m,key,scope];
  A.deepEqual(ev.filter(e=>e.kind==='storage').map(storageSignature),[['setItem','overtone-atlas-v1','local']],
    'Only the deliberate bookmark may write a record');
  const writesBefore=ev.length;
  const scoreBefore=await p.locator('.campaign-chapters .earned').count();
  await Promise.all([p.waitForURL(origin+'/concert-hall.html'),p.touchscreen.tap(x+w/2,y+h/2)]);
  const prepare=p.locator('#hall-prepare-poly'),start=p.locator('#hall-poly-start');
  await prepare.waitFor({state:'visible'});
  const hall=await snap(p);
  A.deepEqual(hall.count,[0,0,0]);
  A.deepEqual(hall.local,base.local);
  await prepare.press('Enter');
  A.equal(await start.textContent(),'开始演奏'); A.deepEqual((await snap(p)).count,[0,0,0]);
  await start.press('Enter');
  await p.waitForFunction(()=>__m447Return.starts.length>=64&&__m447Return.ctx?.state==='running'&&
    __m447Return.ctx.currentTime>__m447Return.starts[0]+.08,null,{timeout:7500});
  const active=await snap(p);
  A.deepEqual(active.count,[1,64,64],JSON.stringify(active.count));
  A.equal(await p.locator('#hall-feedback').isHidden(),true);
  A.equal(await p.locator('#hall-poly-continue').isHidden(),true);
  await p.goBack();await p.waitForURL(origin+'/');await ticket.waitFor();await frames(p);
  const back=await waitNativeShow(p,'academy-back',base.doc);
  A.deepEqual(back.count,[0,0,0]);
  A.deepEqual(back.local,base.local);A.deepEqual(back.session,base.session);
  A.equal(await p.locator('.campaign-chapters .earned').count(),scoreBefore);
  await p.goForward();await p.waitForURL(origin+'/concert-hall.html');await prepare.waitFor({state:'visible'});await frames(p);
  const forward=await waitNativeShow(p,'hall-forward',hall.doc);
  A.deepEqual(forward.local,base.local);A.deepEqual(forward.session,base.session);
  if(forward.doc!==hall.doc)A.deepEqual(forward.count,[0,0,0]);
  else {
   A.deepEqual(forward.count.slice(0,2),active.count.slice(0,2));
   A.ok(forward.count[2]>=active.count[2]+active.count[1],
    'A restored live graph did not record explicit cancellation of each scheduled voice');
  }
  A.equal(forward.phase,'待命');
  A.equal(await p.locator('[data-pad=a]').isDisabled(),true);
  A.equal(await p.locator('[data-mode=poly-transfer]').isDisabled(),true);
  A.equal(await p.locator('#hall-feedback').isHidden(),true);
  A.equal(await p.locator('#hall-poly-continue').isHidden(),true);
  A.deepEqual(forward.viewport,[320,320]);A.deepEqual(back.viewport,[320,320]);
  await new Promise(r=>setTimeout(r,280));const settled=await snap(p);A.deepEqual(settled.count,forward.count);
  A.deepEqual(ev.slice(writesBefore).filter(r=>r.kind==='storage'),[]);
  A.deepEqual(ev.filter(e=>e.kind==='storage').map(storageSignature),[['setItem','overtone-atlas-v1','local']]);
  A.equal(ev.filter(r=>r.kind==='context').length,1);
  A.ok(ev.some(r=>r.kind==='click'&&r.id==='campaign-rehearsal-ticket'&&r.trusted&&r.input==='point'));
  for(const id of ['hall-prepare-poly','hall-poly-start'])A.ok(ev.some(r=>r.kind==='click'&&r.id===id&&r.trusted&&r.input==='keyboard'));
  A.deepEqual(errors,[]);A.deepEqual(off,[]);
  const proof={suite:'first-player-history-continuity',engine,version:browser.version(),package:staticDir?'static':'source',
   viewport:[320,568],bookmarkSeededByRealUI:true,explicitBookmarkWrites:1,startsBeforeNavigation:active.count[1],
   academyBack:back.shows.at(-1),hallForward:forward.shows.at(-1),sourceCountsOnForward:forward.count,
   verifiedNoResurrection:true,campaignEarnedBeforeAfter:scoreBefore,storageWritesAfterBookmark:0,
   consoleAndCrossOriginProblems:0,historicalTotals:false,actualDevicesOrPlayer:false,historyEvents:ev};
  console.log(JSON.stringify(proof));
 }finally{try{await browser?.close();}finally{if(closeStatic)await closeStatic();else proc?.kill();}}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
