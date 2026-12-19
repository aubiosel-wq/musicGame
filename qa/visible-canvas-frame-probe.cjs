// Opt-in trusted, visible 2D Canvas software probe. No screenshot or hardware claims.
'use strict';
const {createHash}=require('node:crypto');
const {readFile,lstat,writeFile}=require('node:fs/promises');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {resolve,dirname,extname}=require('node:path');
const {summarizeFrameWindow,MIN_GAPS_FOR_P95}=require('./visible-canvas-frame-summary.cjs');

const ROOT=resolve(__dirname,'..');
const ROOM='/cadence-workshop.html',CONTROL='/__frame-control.html';
const PUBLIC=[
 ROOM,'/assets/overtone.svg','/src/cadence-workshop.css','/src/cadence-workshop-game.js',
 '/src/cadence-workshop-model.js','/src/cadence-workshop-scene.js','/src/cadence-workshop-audio.js',
];
const IDS={cadence:'cad-canvas',control:'control-canvas'};
const COVERAGE_FLOOR=.80;
const TYPE={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml'};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const CONTROL_HTML=`<!doctype html><html lang="en"><head><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1"><title>Local Canvas control</title>
 <link rel="icon" href="/assets/overtone.svg" type="image/svg+xml"><link rel="stylesheet" href="/__frame-control.css">
 <script type="module" src="/__frame-control.js"></script></head><body>
 <main><h1>Local Canvas control</h1><canvas id="control-canvas" aria-label="Local Canvas target"></canvas></main></body></html>`;
const CONTROL_CSS=`*{box-sizing:border-box}body{margin:0;padding:8px;background:#152535;color:#fff;font:16px system-ui}
 main{max-width:850px;margin:auto}canvas{display:block;width:100%;height:clamp(492px,calc(100vh - 27px),548px);border:1px solid #82949d;touch-action:manipulation}`;
const CONTROL_JS=`const cv=document.getElementById('control-canvas'),ctx=cv.getContext('2d');
 let selected=false,down=null,target;
 function paint(){
  const w=cv.clientWidth,h=cv.clientHeight,scale=Math.min(2,devicePixelRatio||1),pw=Math.round(w*scale),ph=Math.round(h*scale);
  if(cv.width!==pw)cv.width=pw;if(cv.height!==ph)cv.height=ph;
  target={x:Math.floor(w*.56),y:h-108};
  ctx.setTransform(pw/w,0,0,ph/h,0,0);
  ctx.fillStyle='#2d4b68';ctx.fillRect(0,0,w,h);
  ctx.fillStyle=selected?'#f8d19f':'#49637a';ctx.fillRect(target.x-26,target.y-23,52,46);
 }
 function hit(e){const r=cv.getBoundingClientRect(),x=e.clientX-r.left-cv.clientLeft,y=e.clientY-r.top-cv.clientTop;
  return Math.abs(x-target.x)<=26&&Math.abs(y-target.y)<=23;}
 cv.addEventListener('pointerdown',e=>{down=e.isTrusted&&e.isPrimary&&e.button===0&&hit(e)?e.pointerId:null;});
 cv.addEventListener('pointerup',e=>{if(e.isTrusted&&e.isPrimary&&e.button===0&&down===e.pointerId&&hit(e)){selected=true;paint();}down=null;});
 cv.addEventListener('pointercancel',()=>{down=null;});new ResizeObserver(paint).observe(cv);paint();
 window.__frameControl={target:()=>target,selected:()=>selected};`;
const controlFiles=new Map([[CONTROL,Buffer.from(CONTROL_HTML)],['/__frame-control.css',Buffer.from(CONTROL_CSS)],['/__frame-control.js',Buffer.from(CONTROL_JS)]]);

function parse(argv){
 const keys=new Set(['engine','viewport','samples','window-ms','dpr','dist','executable','output']);
 const cfg={engine:'chromium',viewport:'320x568',samples:'3','window-ms':'650',dpr:'1',dist:resolve(ROOT,'dist')};
 const seen=new Set();
 for(let i=0;i<argv.length;i+=2){
  if(!argv[i].startsWith('--'))throw Error('invalid-options');
  const name=argv[i].slice(2),value=argv[i+1];
  if(!keys.has(name)||seen.has(name)||!value||value.startsWith('--'))throw Error('invalid-options');
  cfg[name]=value;seen.add(name);
 }
 const match=/^(\d{3,4})x(\d{3,4})$/.exec(cfg.viewport);
 const width=+match?.[1],height=+match?.[2],samples=+cfg.samples,windowMs=+cfg['window-ms'],dpr=+cfg.dpr;
 if(!['chromium','webkit'].includes(cfg.engine)||!match||width<280||width>2560||height<425||height>1800||
  !Number.isSafeInteger(samples)||samples<1||samples>20||!Number.isSafeInteger(windowMs)||windowMs<100||windowMs>3000||
  !Number.isFinite(dpr)||dpr<1||dpr>3)throw Error('invalid-options');
 return {...cfg,viewport:{width,height},samples,windowMs,dpr};
}
function identity(files){
 const h=createHash('sha256');let bytes=0;
 for(const path of [...files.keys()].sort()){
  const data=files.get(path);bytes+=data.length;h.update(path+'\0'+data.length+'\0'+sha(data)+'\n');
 }
 return {sha256:h.digest('hex'),fileCount:files.size,bytes};
}
async function snapshot(root){
 const files=new Map();
 if(!(await lstat(root)).isDirectory())throw Error('build-root-invalid');
 for(const area of ['src','assets'])if(!(await lstat(resolve(root,area))).isDirectory())throw Error('build-root-invalid');
 for(const path of PUBLIC){
  const local=resolve(root,path.slice(1)),stat=await lstat(local);
  if(!stat.isFile()||stat.size>5_000_000)throw Error('build-asset-invalid');
  files.set(path,await readFile(local));
 }
 return files;
}
async function serve(product){
 const server=createServer((req,res)=>{
  const p=req.url;
  const data=req.method==='GET'&&(product.get(p)??controlFiles.get(p));
  if(!data)return res.writeHead(404).end();
  return res.writeHead(200,{
   'Content-Type':TYPE[extname(p)],'Content-Length':data.length,'Cache-Control':'no-store',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'",
   'Permissions-Policy':'camera=(), microphone=(), geolocation=()','X-Content-Type-Options':'nosniff',
  }).end(data);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 return {server,origin:'http://127.0.0.1:'+server.address().port};
}

// This function executes before room scripts. Only the named 2D instance is wrapped;
// never intercept an unrelated Canvas, RAF callback, app handler, DOM setter or profile.
function installProbe({canvasId,windowMs}){
 const proto=HTMLCanvasElement.prototype,original=proto.getContext;
 let bound=null,canvas=null,entryFills=0,spec=null,run=null,before=null;
 let actualPoint=null;
 function localColor(){
  const x=Math.max(0,Math.min(canvas.width-1,Math.round(spec.sampleX*canvas.width/canvas.clientWidth)));
  const y=Math.max(0,Math.min(canvas.height-1,Math.round(spec.sampleY*canvas.height/canvas.clientHeight)));
  return bound.getImageData(x,y,1,1).data;
 }
 function hit(e){
  if(!spec||!canvas?.isConnected||document.hidden||canvas.hidden||e.target!==canvas||!e.isTrusted||!e.isPrimary||e.button!==0)return false;
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left-canvas.clientLeft,y=e.clientY-r.top-canvas.clientTop;
  return Math.abs(x-spec.x)<3&&Math.abs(y-spec.y)<3&&document.elementFromPoint(e.clientX,e.clientY)===canvas;
 }
 proto.getContext=function(kind,...args){
  const ctx=original.call(this,kind,...args);
  if(kind==='2d'&&this.id===canvasId&&ctx&&!bound){
   canvas=this;bound=ctx;
   for(const name of ['setTransform','fill','fillRect']){
    const method=ctx[name].bind(ctx);
    Object.defineProperty(ctx,name,{configurable:true,value:(...a)=>{
     const value=method(...a);
     if(name!=='setTransform')entryFills++;
     if(run&&!run.done){
      if(name==='setTransform')run.transformCalls++;
      else {
       const at=performance.now()-run.origin;
       run.fillCalls++;if(at>=0&&at<=windowMs)run.inWindowFillCalls++;
       run.firstFillMs??=at;run.lastFillMs=at;
      }
     }
     return value;
    }});
   }
  }
  return ctx;
 };
 document.addEventListener('pointerdown',e=>{
  actualPoint=!run&&hit(e)?e.pointerId:null;
 },true);
 document.addEventListener('pointerup',e=>{
  if(run||actualPoint!==e.pointerId||!hit(e))return;
  const origin=performance.now();
  run={origin,callbacksMs:[],ticks:[],done:false,fillCalls:0,transformCalls:0,inWindowFillCalls:0,firstFillMs:null,lastFillMs:null,windowObservedMs:null};
  let token,priorFill=0,priorTransform=0;
  function sample(){
   const at=performance.now()-origin;
   run.callbacksMs.push(at);
   run.ticks.push({at,fillCalls:run.fillCalls-priorFill,transformCalls:run.transformCalls-priorTransform});
   priorFill=run.fillCalls;priorTransform=run.transformCalls;
   if(at<=windowMs)token=requestAnimationFrame(sample);
  }
  token=requestAnimationFrame(sample);
  setTimeout(()=>{
   run.windowObservedMs=performance.now()-origin;
   run.done=true;cancelAnimationFrame(token);
  },windowMs);
 },true);
 window.__visibleCanvasProbe={
  entryReady:()=>Boolean(bound&&entryFills>0),
  arm(target){
   if(!bound||!entryFills||run||spec||!target||document.hidden)return false;
   const r=canvas.getBoundingClientRect(),x=r.left+canvas.clientLeft+target.x,y=r.top+canvas.clientTop+target.y;
   if(document.elementFromPoint(x,y)!==canvas)return false;
   spec=target;before=localColor();return Boolean(before[3]);
  },
  done:()=>run?.done===true,
  receipt(){
   if(!run)return null;
   const result={callbacksMs:run.callbacksMs,done:run.done,ticks:run.ticks,fillCalls:run.fillCalls,inWindowFillCalls:run.inWindowFillCalls,transformCalls:run.transformCalls,
    firstFillMs:run.firstFillMs,lastFillMs:run.lastFillMs,windowObservedMs:run.windowObservedMs,
    targetBackingChanged:null};
   if(run.done){const after=localColor();result.targetBackingChanged=before.some((channel,i)=>channel!==after[i]);}
   return result;
  },
 };
}

async function locate(page,room){
 return await page.evaluate(async({canvasId,room})=>{
  const cv=document.getElementById(canvasId),r=cv.getBoundingClientRect();
  let target;
  if(room==='cadence'){
   const [{publicMeta,newDraft},{projectCadenceWorkshop}]=await Promise.all([
    import('/src/cadence-workshop-model.js'),import('/src/cadence-workshop-scene.js')]);
   const view={meta:publicMeta('guide'),draft:newDraft('guide','a'),tool:'promised',selection:{tick:null}};
   const plan=projectCadenceWorkshop(cv.clientWidth,cv.clientHeight,view);
   target=plan.controls.find(c=>c.kind==='tick'&&c.tick===1);
  }else target=window.__frameControl?.target();
  if(!target)return null;
  const x=r.left+cv.clientLeft+target.x,y=r.top+cv.clientTop+target.y;
  return {x,y,local:{x:target.x,y:target.y,sampleX:target.x-12,sampleY:target.y-13},
   hit:!document.hidden&&document.elementFromPoint(x,y)===cv};
 },{canvasId:IDS[room],room});
}
async function yesSelection(page,room){
 return page.evaluate(room=>room==='cadence'?
  document.querySelector('#cad-tick')?.value==='1'&&!document.querySelector('#cad-score [data-marker="promised"]')&&
   document.querySelector('#cad-selection')?.textContent.includes('尚未写入'):
  window.__frameControl?.selected()===true,room);
}
const finite=n=>Number.isFinite(n)?Number(n.toFixed(3)):null;
async function trial(browser,host,cfg,room,num){
 const row={room,trial:num,status:'failed',failure:null,frameStatus:'unobserved',frames:null,drawWitness:null,selectionWitness:null,inputWitness:null,warmup:null,blockedRequests:0,pageErrors:0};
 const allowed=new Set([...PUBLIC,...controlFiles.keys()]);
 let step='context',ctx,page;
 try{
  ctx=await browser.newContext({viewport:cfg.viewport,deviceScaleFactor:cfg.dpr,serviceWorkers:'block',permissions:[],
   reducedMotion:'reduce',storageState:{cookies:[],origins:[]}});
  await ctx.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===host.origin&&req.method()==='GET'&&!url.search&&allowed.has(url.pathname))return route.continue();
   row.blockedRequests++;return route.abort();
  });
  await ctx.routeWebSocket?.('**/*',socket=>{row.blockedRequests++;socket.close({code:1008,reason:'Loopback fixture does not use WebSockets'});});
  await ctx.addInitScript(installProbe,{canvasId:IDS[room],windowMs:cfg.windowMs});
  page=await ctx.newPage();page.on('pageerror',()=>row.pageErrors++);
  step='entry-navigation';
  const response=await page.goto(host.origin+(room==='cadence'?ROOM:CONTROL),{waitUntil:'domcontentloaded',timeout:10000});
  if(response?.status()!==200)throw Error();
  await page.bringToFront();
  step='entry-canvas-draw-not-observed';
  await page.locator('#'+IDS[room]).scrollIntoViewIfNeeded({timeout:7000});
  await page.waitForFunction(()=>window.__visibleCanvasProbe?.entryReady(),null,{polling:25,timeout:7000});
  step='target-not-touchable';
  let point=await locate(page,room);
  if(point&&!point.hit){
   await page.evaluate(y=>scrollBy(0,y-innerHeight*.72),point.y);
   point=await locate(page,room);
  }
  if(!point?.hit)throw Error();
  // Let the normal cursor hover / focus style settle before arming metrics.
  await page.mouse.move(point.x,point.y);
  row.warmup=await page.evaluate(()=>new Promise(done=>{
   let callbacks=0,token,finished=false;
   const finish=outcome=>{
    if(finished)return;finished=true;clearTimeout(timer);cancelAnimationFrame(token);
    done({callbackCount:callbacks,outcome});
   };
   const timer=setTimeout(()=>finish('bounded-timer'),180);
   const sample=()=>{if(++callbacks===2)finish('two-callbacks');else token=requestAnimationFrame(sample);};
   token=requestAnimationFrame(sample);
  }));
  const next=await locate(page,room);
  if(!next?.hit||Math.hypot(next.x-point.x,next.y-point.y)>2||await yesSelection(page,room))throw Error();
  step='probe-arm';
  if(!await page.evaluate(t=>window.__visibleCanvasProbe?.arm(t),next.local))throw Error();
  step='input-dispatch';
  await page.mouse.down();await page.mouse.up();
  // If the device/engine cannot produce this trusted event, don't turn absence
  // into a zero-ms response; preserve an explicit failure with no invented ticks.
  let finished=true;
  try{await page.waitForFunction(()=>window.__visibleCanvasProbe?.done(),null,{polling:25,timeout:cfg.windowMs+2600});}
  catch{finished=false;}
  const r=await page.evaluate(()=>window.__visibleCanvasProbe?.receipt());
  row.inputWitness={trustedPointerupCaptured:Boolean(r),sameCanvasHit:next.hit};
  row.selectionWitness={expectedPreselection:await yesSelection(page,room),draftNotCommitted:room==='cadence'?
   await page.locator('#cad-score [data-marker="promised"]').count()===0:null};
  if(r){
   const summary=summarizeFrameWindow(r.callbacksMs,cfg.windowMs);
   const missing=!finished?'frame-window-incomplete':!summary.inWindowCount?'no-in-window-callbacks':
    summary.p95MissingReason||summary.coverageRatio<COVERAGE_FLOOR&&'coverage-below-reporting-floor'||null;
   row.frameStatus=!summary.inWindowCount?'unobserved':missing?'sparse':'measured';
   row.frames={...summary,windowObservedMs:finite(r.windowObservedMs),p95GapMs:missing?null:summary.p95GapMs,p95MissingReason:missing,
    samples:r.ticks.map(t=>({atMs:finite(t.at),fillCallsSincePreviousCallback:t.fillCalls,transformCallsSincePreviousCallback:t.transformCalls})),
    missingReason:missing};
   row.drawWitness={transformCalls:r.transformCalls,fillCalls:r.fillCalls,inWindowFillCalls:r.inWindowFillCalls,firstFillMs:finite(r.firstFillMs),lastFillMs:finite(r.lastFillMs),
    targetBackingChanged:r.targetBackingChanged,observed:r.inWindowFillCalls>0&&r.targetBackingChanged===true};
  }
  if(!r)row.failure='trusted-pointerup-not-observed';
  else if(!finished)row.failure='frame-window-incomplete';
  else if(!row.selectionWitness.expectedPreselection||row.selectionWitness.draftNotCommitted===false)row.failure='selection-not-observed';
  else if(!row.drawWitness.observed)row.failure='target-canvas-change-not-observed';
  else if(row.blockedRequests||row.pageErrors)row.failure='page-or-network-error';
  else row.status='ok';
 }catch{row.failure=step;}
 finally{await ctx?.close();}
 return row;
}

async function main(argv){
 const cfg=parse(argv),files=await snapshot(cfg.dist);
 const fixtureFiles=new Map([
  ['visible-canvas-frame-probe.cjs',await readFile(__filename)],
  ['visible-canvas-frame-summary.cjs',await readFile(resolve(dirname(__filename),'visible-canvas-frame-summary.cjs'))],
 ]);
 const report={probeSchema:1,mode:'software-probe',physicalDeviceIndependentlyVerified:false,
  browser:{engine:cfg.engine,version:null,headed:false},
  viewport:{...cfg.viewport,deviceScaleFactor:cfg.dpr},
  release:{...identity(files),scope:'allowlisted-loopback-cadence-public-bytes'},
  control:{...identity(controlFiles),scope:'fixture-owned-same-origin-control'},
  fixture:identity(fixtureFiles),fixtureSha256:sha(fixtureFiles.get('visible-canvas-frame-probe.cjs')),
  config:{samplesPerRoom:cfg.samples,windowMs:cfg.windowMs,p95MinimumInWindowGaps:MIN_GAPS_FOR_P95,p95MinimumWindowCoverage:COVERAGE_FLOOR,
   input:'trusted-primary-mouse-pointerup',reducedMotion:'reduce',freshBrowserContextPerTrial:true,
   applicationPaintMeasurement:'first/last fills are any bound 2D fill; backing-change sampled after window, not its timing or compositor'},
  trials:[],cohort:null,failure:null};
 const host=await serve(files);let browser;
 try{
  try {
   const playwright=require('playwright');
   browser=await playwright[cfg.engine].launch({headless:true,executablePath:cfg.executable,
    ...(cfg.engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
   report.browser.version=browser.version();
  }catch{report.failure='browser-unavailable';}
  if(browser)for(let i=1;i<=cfg.samples;i++){
   // Alternate order across independent pairs to avoid an always-second control.
   for(const room of i%2?['cadence','control']:['control','cadence'])report.trials.push(await trial(browser,host,cfg,room,i));
  }
 }finally{await browser?.close();await new Promise(resolve=>host.server.close(resolve));}
 const pairCount=Array.from({length:cfg.samples},(_,i)=>i+1).filter(n=>
  ['cadence','control'].every(room=>report.trials.some(t=>t.trial===n&&t.room===room&&t.status==='ok'&&t.frameStatus==='measured'))).length;
 report.cohort={requestedPairs:cfg.samples,descriptivelyMeasuredPairs:pairCount,
  frameComparison:pairCount===cfg.samples?'descriptive-only':'inconclusive',
  causalOrPhysicalInference:false};
 const json=JSON.stringify(report,null,2)+'\n';
 if(cfg.output)await writeFile(cfg.output,json,{flag:'wx'});else process.stdout.write(json);
 if(report.failure||report.trials.some(t=>t.status!=='ok'))process.exitCode=1;
}
main(process.argv.slice(2)).catch(()=>{
 process.stderr.write('Visible Canvas probe could not start. Check arguments, build and browser installation.\n');process.exitCode=1;
});
