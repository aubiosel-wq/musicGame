'use strict';
// Minimal loopback host and engine witness shared by the two migrated rooms.
const A=require('node:assert/strict'),{ createServer }=require('node:http'),{createHash}=require('node:crypto');
const {readFile,realpath,stat}=require('node:fs/promises'),{once}=require('node:events');
const {extname,join,resolve,sep}=require('node:path'),engines=require('playwright');
const ROOT=resolve(__dirname,'..'), digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
 '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};

async function openRoom(file,{legacyStatic=false}={}){
 A.ok(['orchestra-stage.html','mix-control-room.html'].includes(file),'Unknown legacy room');
 const engine=process.env.QA_BROWSER||'chromium';
 A.ok(['chromium','webkit'].includes(engine),'QA_BROWSER must be chromium or webkit');
 const raw=process.env.QA_PORT||'0';
 A.match(raw,/^\d{1,5}$/,'Invalid QA_PORT');const port=Number(raw);
 A.ok(port<=65535,'Invalid QA_PORT');
 const staticDir=process.env.QA_STATIC_DIR||(legacyStatic?join(ROOT,'dist'):null);
 const root=await realpath(staticDir||ROOT), roomSha256=digest(await readFile(join(root,file)));
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const urlPath=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(urlPath==='/favicon.ico')return res.writeHead(204).end();
   const name=urlPath==='/'?'index.html':urlPath.slice(1),type=MIME[extname(name)];
   if(!type||(!['index.html','styles.css',file].includes(name)&&!/^(src|assets)\/[\w-]+\.[a-z0-9]+$/.test(name)))
    return res.writeHead(404).end();
   const absolute=await realpath(resolve(root,name));
   if(!absolute.startsWith(root+sep)||!(await stat(absolute)).isFile())return res.writeHead(404).end();
   const bytes=await readFile(absolute);
   res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-store'});
   res.end(req.method==='HEAD'?undefined:bytes);
  }catch{
   if(!res.headersSent)res.writeHead(404);res.end();
  }
 });
 server.listen(port,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port,url=origin+'/'+file, errors=[];
 let browser;
 const close=async()=>{
  try{await browser?.close();}
  finally{await new Promise((ok,no)=>server.close(error=>error?no(error):ok()));}
 };
 try{
  browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']}: {})});
  A.equal(browser.browserType().name(),engine,'Wrong Playwright browser type');
  const watch=async page=>{
   page.on('pageerror',e=>errors.push(e.message));
   page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
   await page.route('**/*',r=>{
    if(new URL(r.request().url()).origin===origin)return r.continue();
    errors.push('Unexpected off-origin request');return r.abort();
   });
  };
  const prove=async(page,response)=>{
   A.equal(response?.url(),url,'Wrong room route');A.equal(response.status(),200,'Room not loaded');
   A.equal(digest(await response.body()),roomSha256,'Served room bytes mismatch');
   const nativeUserAgent=await page.evaluate(()=>navigator.userAgent);
   const chrome=/\b(?:Headless)?Chrome\//.test(nativeUserAgent);
   A.ok(engine==='chromium'?chrome:!chrome&&/\bVersion\/[\d.]+.*\bSafari\//.test(nativeUserAgent),
    'Native user agent differs from requested engine');
   return {engine,browserType:browser.browserType().name(),version:browser.version(),package:staticDir?'static':'source',
    roomSha256,nativeUserAgent};
  };
  return {browser,origin,url,errors,watch,prove,close,static:!!staticDir};
 }catch(error){await close();throw error;}
}
module.exports={openRoom};
