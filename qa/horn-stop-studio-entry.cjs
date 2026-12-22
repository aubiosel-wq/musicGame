'use strict';
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile,realpath}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
(async()=>{
 assert.ok(['chromium','webkit'].includes(engine));
 const base=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
 const server=createServer(async(req,res)=>{
  try{
   if(req.url==='/favicon.ico')return res.writeHead(204).end();
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const file=await realpath(resolve(base,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname)));
   if(!file.startsWith(base+sep))return res.writeHead(404).end();
   const bytes=await readFile(file);res.writeHead(200,{'Content-Type':(mime[extname(file)]||'application/octet-stream')+'; charset=utf-8','Cache-Control':'no-store'});
   res.end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(0,'127.0.0.1',yes));
 let browser;
 try{
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:engine==='chromium'?['--no-sandbox']:[]});
  const p=await browser.newPage({viewport:{width:320,height:740},reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await p.route('**/*',async r=>{
   if(new URL(r.request().url()).origin===origin)return r.continue();
   errors.push('off origin '+r.request().url());await r.abort();
  });
  await p.addInitScript(()=>{
   window.firstRouteStarts=0;
   document.addEventListener('click',e=>{
    if(e.isTrusted&&e.target.closest('a'))sessionStorage.setItem('m394-entry',e.target.closest('a').getAttribute('href'));
   },true);
   const AC=window.AudioContext??window.webkitAudioContext;
   if(AC)window.AudioContext=class extends AC{constructor(...args){super(...args);window.firstRouteStarts++;}};
  });
  const id='horn-stop-studio',names=['stopped horn','圆号闭塞'],results=[];
  async function enter(link){
   await link.waitFor();await link.focus();
   const href=await link.getAttribute('href');
   await p.evaluate(()=>sessionStorage.removeItem('m394-entry'));
   await link.press('Enter');
   await p.waitForURL('**/'+id+'.html');
   const seen=await p.evaluate(()=>sessionStorage.getItem('m394-entry'));
   assert.equal(seen,href,'room link must be activated via a trusted keyboard click');
   assert.match(await p.locator('h1').innerText(),/圆号手塞补偿台/);
   const room=p.locator('#hs-app[data-case="guide"]'); await room.waitFor();
   assert.equal(await room.getAttribute('data-case'),'guide');
   assert.deepEqual(await Promise.all(['hand','finger','prediction'].map(axis=>room.getAttribute('data-'+axis))),['','','']);
   assert.equal(await p.locator('#hs-receipt').getAttribute('data-state'),'idle');
   assert.equal(await p.locator('#hs-audio').getAttribute('data-state'),'idle');
   assert.equal(await p.evaluate(()=>window.firstRouteStarts),0);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
   return {href,verifiedTrusted:seen===href};
  }
  for(const name of names){
   assert.equal((await p.goto(origin+'/learning-atlas.html')).status(),200);
   await p.locator('#atlas-search').fill(name);
   const link=p.locator('#atlas-search-results a[data-open="'+id+'"]');
   await link.waitFor();assert.equal(await link.count(),1);
   results.push({name,...await enter(link)});
  }
  assert.equal((await p.goto(origin+'/trumpet-lip-slur-atelier.html')).status(),200);
  await p.locator('#tmb-open').press('Enter');
  await p.locator('#tmb-root').waitFor();
  assert.equal(await p.evaluate(()=>window.firstRouteStarts),0,'opening the companion panel autoplayed');
  const footer=p.locator('#tmb-root a[href="./horn-stop-studio.html"]');
  const fromCompanion=await enter(footer);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:browser.version(),built:Boolean(process.env.QA_STATIC_DIR),room:id,
   width:320,searches:results,fromCompanion,blankAndQuiet:true,errors}));
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
