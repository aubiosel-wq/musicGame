import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile, mkdir, mkdtemp, rm, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { join, resolve, extname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const base=fileURLToPath(new URL('.',import.meta.url));
const source=process.argv[2], pin=process.argv[3];
const bin='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
assert.ok(source&&/^[a-f0-9]{7,40}$/i.test(pin??''),'usage: node academy-mac-cdp.mjs /path/to/confirmed-pinned/source <commit-id>');
const pinned=await realpath(source), tempParent=await realpath('/private/tmp');
assert.ok(base.startsWith(tempParent+'/'),'fixture must live in private temporary storage');
const root=await mkdtemp(join(base,'run-'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.wav':'audio/wav','.woff2':'font/woff2'};
const allowed=key=>/^[\w-]+\.html$/.test(key)||key==='styles.css'||/^(src|assets)\/[\w-]+\.(js|css|svg|png|jpg|webp|wav|woff2)$/.test(key);
async function readAssets(){
  const names=[];
  for(const sub of ['', 'src', 'assets']){
    for(const x of await readdir(join(pinned,sub),{withFileTypes:true})){
      const key=sub?sub+'/'+x.name:x.name;
      if(x.isFile()&&allowed(key))names.push(key);
    }
  }
  const maps=new Map();
  for(const key of names.sort())maps.set('/'+key,await readFile(join(pinned,key)));
  for(const necessary of ['/index.html','/learning-atlas.html','/src/field-studies.js'])
    assert.ok(maps.has(necessary),'not a complete Academy snapshot: '+necessary);
  return maps;
}
const manifestOf=maps=>[...maps].map(([key,data])=>[key,data.length,sha(data)]);
const published=await readAssets(), manifest=manifestOf(published);
assert.deepEqual(manifestOf(await readAssets()),manifest,'checkout changed during capture; Chrome not launched');
const snapshotHash=sha(JSON.stringify(manifest)), assetsCount=published.size;
await writeFile(join(root,'snapshot.json'),JSON.stringify({operatorConfirmedCommit:pin,snapshotHash,manifest},null,2));
const requests=[];
const http=createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1'), key=url.pathname==='/'?'/index.html':url.pathname;
  const entity=published.get(key), code=req.method==='GET'&&entity?200:404;
  requests.push({path:url.pathname,code,bytes:entity?.length??0});
  res.writeHead(code,code===200?{'content-type':mime[extname(key)],'content-length':entity.length,'cache-control':'no-store'}:{});
  res.end(code===200?entity:undefined);
});
http.listen(0,'127.0.0.1');
await once(http,'listening');
const origin='http://127.0.0.1:'+http.address().port, browserProfile=join(root,'unsigned-profile');
await mkdir(browserProfile,{mode:0o700});
let chrome;
let sequence=0, pending='', stderr='', closed=false;
const active=new Map(), subscribers=new Set();
function send(method,params={},sessionId){
  if(closed)return Promise.reject(new Error('Chrome control pipe closed '+stderr.slice(-2500)));
  const id=++sequence;
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{active.delete(id);reject(new Error('CDP timed out: '+method+' '+stderr.slice(-2500)))},10000);
    active.set(id,{resolve,reject,timeout,method});
    chrome.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');
  });
}
function processFrame(message){
  const pending=active.get(message.id);
  if(pending){
    clearTimeout(pending.timeout);active.delete(message.id);
    if(message.error)pending.reject(new Error(pending.method+': '+JSON.stringify(message.error)));
    else pending.resolve(message.result);
  }else for(const cb of subscribers)cb(message);
}
async function connect(){
  chrome=spawn(bin,[
    '--headless=new','--remote-debugging-pipe','--user-data-dir='+browserProfile,
    '--no-first-run','--no-default-browser-check','--disable-sync','--disable-extensions',
    '--disable-default-apps','--disable-background-networking','--disable-component-update',
    '--metrics-recording-only','--password-store=basic','--use-mock-keychain',
    '--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1;localhost',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
    'about:blank',
  ],{stdio:['ignore','ignore','pipe','pipe','pipe']});
  chrome.stderr.setEncoding('utf8');chrome.stderr.on('data',s=>{stderr=(stderr+s).slice(-10000)});
  chrome.stdio[3].on('error',e=>{stderr+=' '+e.message});
  chrome.stdio[4].setEncoding('utf8');
  chrome.stdio[4].on('data',s=>{
    pending+=s;let end;
    while((end=pending.indexOf('\0'))>=0){processFrame(JSON.parse(pending.slice(0,end)));pending=pending.slice(end+1);}
  });
  const onClose=e=>{closed=true;for(const x of active.values()){clearTimeout(x.timeout);x.reject(e instanceof Error?e:new Error('Chrome exited '+e+' '+stderr.slice(-2500)))}active.clear()};
  chrome.once('exit',onClose);chrome.once('error',onClose);
  await send('Browser.setDownloadBehavior',{behavior:'deny'});
  return send('Browser.getVersion');
}
async function viewport(w,h){
  const {browserContextId}=await send('Target.createBrowserContext');
  const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const call=(m,p)=>send(m,p,sessionId);
  const jsErrors=[], failed=[], externallyBlocked=[];
  const onMessage=m=>{
    if(m.sessionId!==sessionId)return;
    const {params:p,method}=m;
    if(method==='Runtime.exceptionThrown')jsErrors.push(p.exceptionDetails.exception?.description??p.exceptionDetails.text);
    if(method==='Network.responseReceived'&&p.response.url.startsWith(origin+'/')&&p.response.status>=400)failed.push([p.response.url,p.response.status]);
    if(method==='Fetch.requestPaused'){
      const internal=p.request.url.startsWith(origin+'/');
      if(!internal)externallyBlocked.push(new URL(p.request.url).origin);
      void call(internal?'Fetch.continueRequest':'Fetch.failRequest',{requestId:p.requestId,...(!internal?{errorReason:'BlockedByClient'}:{})}).catch(()=>{});
    }
  };
  subscribers.add(onMessage);
  for(const m of ['Page.enable','Runtime.enable','Network.enable'])await call(m);
  await call('Fetch.enable',{patterns:[{urlPattern:'http*',requestStage:'Request'}]});
  await call('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:2,mobile:true,screenWidth:w,screenHeight:h});
  await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  async function run(expression){
    const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:false});
    if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
    return r.result.value;
  }
  const poll=async(x,reason)=>{
    const expires=Date.now()+8000;let last;
    while(Date.now()<expires){try{last=await run(x);if(last)return last;}catch(e){last=e.message;}await sleep(50);}
    throw Error(reason+' / last: '+JSON.stringify(last)+' / '+stderr.slice(-400));
  };
  const frames=()=>run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
  const screenshot=async name=>writeFile(join(root,name+'-'+w+'x'+h+'.png'),Buffer.from((await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
  const goto=async(file,check)=>{
    const result=await call('Page.navigate',{url:origin+file});
    assert.ok(!result.errorText,result.errorText);
    await poll(check,'page not ready '+file);
    await frames();
  };
  const layout=()=>run('({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,doc:document.documentElement.scrollWidth,screen:[screen.width,screen.height],touch:navigator.maxTouchPoints,reduce:matchMedia("(prefers-reduced-motion: reduce)").matches})');
  const measure=selector=>run(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const q=e.getBoundingClientRect();const hit=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return {x:q.x,y:q.y,w:q.width,h:q.height,hit:e.contains(hit),name:e.getAttribute("aria-label")||e.textContent.trim(),href:e.getAttribute("href")};})()`);
  async function taps(x,y){
    assert.ok(x>=0&&x<w&&y>=0&&y<h,'touch outside viewport: '+[x,y,w,h]);
    await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:0}]});
    await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  async function tap(selector,{scroll=true}={}){
    const str=JSON.stringify(selector);
    await poll('!!document.querySelector('+str+')','no '+selector);
    if(scroll)await run('document.querySelector('+str+').scrollIntoView({block:"center",behavior:"instant"})');
    await frames();const where=await measure(selector);
    assert.ok(where.hit&&where.w>0&&where.h>0,'unclickable '+selector+': '+JSON.stringify(where));
    await taps(where.x+where.w/2,where.y+where.h/2);
    return where;
  }
  async function key(selector,key,code,keyCode){
    await run('document.querySelector('+JSON.stringify(selector)+').focus()');
    await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code,windowsVirtualKeyCode:keyCode});
    await call('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:keyCode});
  }
  const timings=()=>run(`(()=>{const n=performance.getEntriesByType("navigation")[0];return n?{responseEnd:+n.responseEnd.toFixed(2),domContentLoaded:+n.domContentLoadedEventEnd.toFixed(2),loadEvent:+n.loadEventEnd.toFixed(2),resources:performance.getEntriesByType("resource").length}:null})()`);
  const dims=async()=>{const l=await layout();assert.equal(l.width,w);assert.equal(l.height,h);assert.equal(l.dpr,2);assert.equal(l.touch,1);assert.ok(l.reduce);assert.ok(l.doc<=w+1,JSON.stringify(l));return l;};
  try{
    await goto('/','location.pathname==="/"&&!!document.querySelector(".campaign-hero .campaign-start")');
    const landing={layout:await dims(),hero:await measure('.campaign-hero h1'),start:await measure('.campaign-start'),navigation:await timings()};
    assert.ok(landing.hero.w>0&&landing.hero.h>0,'title not laid out');
    assert.ok(landing.start.w>0&&landing.start.h>=44&&landing.start.href,'missing or undersized primary action');
    landing.startInInitialViewport=landing.start.hit&&landing.start.y>=0&&landing.start.y+landing.start.h<=h;
    await screenshot('academy');
    await tap('button[aria-label="Open navigation"]',{scroll:false});
    await poll('document.querySelector("button[aria-controls=sidebar]")?.getAttribute("aria-expanded")==="true"||!document.querySelector("#sidebar")?.inert','mobile drawer did not open');
    const atlasLink='#sidebar a[href$="learning-atlas.html"]';
    await tap(atlasLink);
    await poll('location.pathname==="/learning-atlas.html"&&document.querySelector("#atlas-jump")?.options.length>0','Atlas link did not navigate');
    await frames();
    const atlas={layout:await dims(),navigation:await timings(),atlasCount:await run('document.querySelector("#atlas-jump").options.length')};
    assert.equal(atlas.atlasCount,await run(`import('/src/field-studies.js').then(x=>import('/src/learning-atlas-model.js').then(m=>m.atlasRooms(x.FIELD_STUDIES).length))`));
    assert.ok(atlas.atlasCount>=50);
    await screenshot('atlas-arrival');
    const canvas='.atlas-canvas';
    await run('document.querySelector(".atlas-canvas").scrollIntoView({behavior:"instant",block:"center"})');
    await frames();
    const point=await run(`(async()=>{
      const [f,m,s]=await Promise.all([import('/src/field-studies.js'),import('/src/learning-atlas-model.js'),import('/src/learning-atlas-scene.js')]);
      const el=document.querySelector('.atlas-canvas'),b=el.getBoundingClientRect(),id=document.querySelector('#atlas-jump').value;
      const rooms=m.atlasRooms(f.FIELD_STUDIES),spreads=m.makeAtlasDistricts(rooms).flatMap(x=>x.pages),spread=spreads.find(row=>row.some(r=>r.id===id));
      const target=s.atlasPortalTargets(Math.round(b.width),Math.round(b.height),spread).find(t=>t.id!==id);
      const x=b.left+target.x*b.width/Math.round(b.width),y=b.top+target.y*b.height/Math.round(b.height);
      el.addEventListener('click',e=>window.__m109ActualClick={trusted:e.isTrusted,pointer:e.pointerType,x:e.clientX,y:e.clientY},{once:true});
      return {id:target.id,x,y,w:target.width*b.width/Math.round(b.width),h:target.height*b.height/Math.round(b.height),hit:document.elementFromPoint(x,y)===el,bounds:[b.width,b.height],backing:[el.width,el.height]};
    })()`);
    assert.ok(point.hit&&point.w>=43.9&&point.h>=43.9,JSON.stringify(point));
    const pixels=async()=>sha(await run('document.querySelector(".atlas-canvas").toDataURL()'));
    const before=await pixels();await taps(point.x,point.y);
    await poll('document.querySelector("#atlas-jump").value==='+JSON.stringify(point.id),'trusted projected Atlas tap failed');
    await frames();
    const after=await pixels();assert.notEqual(after,before);
    const event=await run('window.__m109ActualClick');assert.equal(event.trusted,true);assert.equal(event.pointer,'touch');
    atlas.tap={...point,event,before,after};
    assert.match(await run('document.querySelector("#atlas-status").textContent'),/未记录为打开/);
    await screenshot('atlas-selected');
    await key('#atlas-next','ArrowRight','ArrowRight',39);
    const keyboard=await poll('(()=>{const next=document.querySelector("#atlas-jump").value;return next!=='+JSON.stringify(point.id)+'?next:"";})()','keyboard did not move to next room');
    atlas.keyboardRoom=keyboard;
    const path=await run('new URL(document.querySelector("#atlas-enter").href).pathname');
    assert.match(path,/^\/[\w-]+\.html$/);await tap('#atlas-enter');
    await poll('location.pathname==='+JSON.stringify(path)+'&&!!document.querySelector("main h1, main [role=heading]")','enter did not open selected room');
    assert.ok(await run('Boolean(document.querySelector("main h1, main [role=heading]").textContent.trim())'));
    atlas.opened=path;
    await goto('/learning-atlas.html','location.pathname==="/learning-atlas.html"&&document.querySelector("#atlas-resume")?.hidden===false');
    assert.equal(await run('new URL(document.querySelector("#atlas-resume").href).pathname'),path);
    atlas.resumed=path;
    let showcase={available:published.has('/showcase-journey.html')};
    if(showcase.available){
      await goto('/showcase-journey.html','location.pathname==="/showcase-journey.html"&&!!document.querySelector("main h1")');
      await poll('document.querySelector("#sj-progress")?.textContent.includes("0 / 3")','fresh showcase state did not render');
      showcase={...showcase,layout:await dims(),title:await run('document.querySelector("main h1").textContent.trim()'),progress:await run('document.querySelector("#sj-progress").textContent.trim()')};
      assert.ok(showcase.title);
      await screenshot('showcase');
      const start=await measure('#sj-start');
      assert.ok(start&&start.w>0&&start.h>=44,'missing or undersized showcase start target');
      showcase.start={...start,fold:start.y>=0&&start.y+start.h<=h};
      await tap('#sj-start',{scroll:!showcase.start.fold||!start.hit});
      await poll('document.querySelector("#sj-start").hidden&&!document.querySelector("#sj-enter").hidden','showcase Start did not expose entry');
      assert.equal(await run('document.activeElement.id'),'sj-enter');
      assert.match(await run('document.querySelector("#sj-progress").textContent'),/0 \/ 3/);
      const enter=await measure('#sj-enter');assert.match(enter.href,/contour-relay\.html/);
      showcase.enter={...enter,fold:enter.y>=0&&enter.y+enter.h<=h};
      await screenshot('showcase-started');
      await tap('#sj-enter',{scroll:!showcase.enter.fold||!enter.hit});
      await poll('location.pathname==="/contour-relay.html"&&!!document.querySelector("main h1")','showcase entry did not open contour');
      showcase.enteredContour=true;
      showcase.contour=await run('location.pathname+location.search');
    }
    assert.deepEqual(jsErrors,[]);assert.deepEqual(failed,[]);assert.deepEqual(externallyBlocked,[]);
    return {w,h,landing,atlas,showcase,errors:jsErrors,externalAttempts:externallyBlocked};
  }finally{
    subscribers.delete(onMessage);
    await send('Target.disposeBrowserContext',{browserContextId}).catch(()=>{});
  }
}
try{
  const chromeInfo=await connect();
  const rows=[];
  for(const [w,h] of [[390,650],[320,568]])rows.push(await viewport(w,h));
  const result={operatorConfirmedCommit:pin,snapshotHash,assetsCount,chrome:chromeInfo,host:{platform:process.platform,arch:process.arch,node:process.version},method:'actual installed headless Chrome, real CDP touch/keyboard, simulated viewport, local frozen assets; not a physical phone or human latency measurement',rows,requests};
  await writeFile(join(root,'results.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify({root,pin,snapshotHash,chrome:chromeInfo.product,rows:rows.map(x=>({w:x.w,h:x.h,rooms:x.atlas.atlasCount,tap:x.atlas.tap.id,opened:x.atlas.opened,showcase:x.showcase}))},null,2));
} catch(error){
  await writeFile(join(root,'error.txt'),String(error.stack||error)+'\n'+stderr);
  console.error(root+' '+error.stack);process.exitCode=1;
} finally{
  if(chrome&&!closed){
    void send('Browser.close').catch(()=>{});
    await Promise.race([once(chrome,'exit').catch(()=>{}),sleep(2500)]);
    if(chrome.exitCode===null&&!chrome.killed){
      chrome.kill('SIGTERM');
      await Promise.race([once(chrome,'exit').catch(()=>{}),sleep(1500)]);
    }
  }
  http.closeAllConnections();http.close();
  await rm(browserProfile,{recursive:true,force:true});
}
