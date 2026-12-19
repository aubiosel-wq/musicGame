'use strict';
// Isolated software probe. No production instrumentation, no learner data or hardware claims.
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const {readFile,lstat,writeFile,realpath}=require('node:fs/promises'),{createServer}=require('node:http'),{once}=require('node:events'),{resolve,extname,dirname}=require('node:path');
const {hallWindow,MIN_GAPS,COVERAGE}=require('./concert-hall-quality-window.cjs');
const ROOT=resolve(__dirname,'..'),HALL='/concert-hall.html',CONTROL='/__hall_probe/control.html';
const PUBLIC=['concert-hall.html','styles.css','assets/overtone.svg','assets/rhythm-wave.jpg',
 'src/concert-hall.css','src/academy-room-finish.css','src/timing-calibration.css','src/timing-calibration.js','src/timing-calibration-model.js',
 ...['game','model','scene','poly','audition-mix','recovery','conduct-recovery'].map(x=>'src/concert-hall-'+x+'.js')];
const sha=x=>createHash('sha256').update(x).digest('hex');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg'};
const controls=new Map([
 [CONTROL,Buffer.from('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Local Hall frame control</title><link rel="stylesheet" href="/__hall_probe/control.css"><script type="module" src="/__hall_probe/control.js"></script><main><h1>Local Canvas control</h1><canvas id="control-canvas" aria-label="Canvas control"></canvas><button id="control-play" type="button">Start control</button></main></html>')],
 ['/__hall_probe/control.css',Buffer.from('body{margin:0;padding:14px;background:#171827;color:#e2d7c6;font-family:system-ui}main{margin:auto;max-width:900px}h1{margin:1em 0;font-size:21px}canvas{display:block;width:100%;height:clamp(165px,48vw,350px)}button{margin-top:12px;min-width:100px;min-height:44px}')],
 ['/__hall_probe/control.js',Buffer.from(
 'const c=document.getElementById("control-canvas"),button=document.getElementById("control-play"),g=c.getContext("2d"),buf=document.createElement("canvas"),bg=buf.getContext("2d");let id=0,active=false;'+
 'function size(){const r=c.getBoundingClientRect(),d=Math.min(1.75,devicePixelRatio||1);c.width=buf.width=Math.round(r.width*d);c.height=buf.height=Math.round(r.height*d);bg.fillStyle="#2d2c3c";bg.fillRect(0,0,c.width,c.height);}'+
 'function paint(t){g.drawImage(buf,0,0);if(active){g.fillStyle="#e5b792";g.fillRect(c.width*(.17+.64*(t%1500)/1500),c.height*.55,4,28);id=requestAnimationFrame(paint);}}'+
 'button.addEventListener("click",e=>{if(!e.isTrusted)return;active=!active;button.dataset.active=String(active);button.textContent=active?"Stop control":"Start control";if(active)id=requestAnimationFrame(paint);else{cancelAnimationFrame(id);paint(0);}});'+
 'size();paint(0);button.dataset.active="false";c.dataset.hallRenderer="local-control";')]
]);
function parse(argv){
 const o={repo:ROOT,dist:resolve(ROOT,'dist'),engine:'chromium',viewport:{width:320,height:568},dpr:1,motion:'no-preference',samples:3,windowMs:1200,scenario:'listen',raw:false};
 const keys={'--repo':'repo','--dist':'dist','--source-commit':'commit','--source-tree':'tree','--engine':'engine','--viewport':'viewport','--dpr':'dpr','--motion':'motion','--samples':'samples','--window-ms':'windowMs','--scenario':'scenario','--executable':'executable','--output':'output'};
 const seen=new Set();
 for(let i=0;i<argv.length;i++){const key=argv[i];if(seen.has(key))throw Error('duplicate option '+key);seen.add(key);
  if(key==='--raw'){o.raw=true;continue;}if(!Object.hasOwn(keys,key)||!argv[i+1]||argv[i+1].startsWith('--'))throw Error('unknown or incomplete option '+key);
  o[keys[key]]=argv[++i];
 }
 if(typeof o.viewport==='string'){const m=/^([0-9]{2,4})x([0-9]{2,4})$/.exec(o.viewport);if(!m)throw Error('use --viewport WIDTHxHEIGHT');o.viewport={width:Number(m[1]),height:Number(m[2])};}
 for(const [key,min,max,int] of [['dpr',1,2,false],['samples',1,30,true],['windowMs',650,1800,true]]){o[key]=Number(o[key]);if(!(o[key]>=min&&o[key]<=max)||int&&!Number.isInteger(o[key]))throw Error('invalid '+key);}
 if(o.viewport.width<320||o.viewport.width>1920||o.viewport.height<480||o.viewport.height>1200||
    !['chromium','webkit'].includes(o.engine)||!['no-preference','reduce'].includes(o.motion)||
    !['listen','guided-cue'].includes(o.scenario)||!o.commit&&!o.tree)throw Error('invalid configuration; a full --source-commit or --source-tree is required');
 for(const key of ['repo','dist','executable','output'])if(o[key])o[key]=resolve(o[key]);
 return o;
}
function fingerprint(files){const h=createHash('sha256');let bytes=0;for(const [p,b] of [...files].sort(([a],[b])=>a<b?-1:a>b?1:0)){bytes+=b.length;h.update(p+'\0'+b.length+'\0'+sha(b)+'\n');}return {sha256:h.digest('hex'),fileCount:files.size,bytes};}
async function release(o){
 const git=(...a)=>execFileSync('git',['-C',o.repo,...a],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
 const algorithm=git('rev-parse','--show-object-format'),n=algorithm==='sha1'?40:algorithm==='sha256'?64:0;
 if(!n)throw Error('unsupported Git object format');
 const oid=new RegExp('^[a-f0-9]{'+n+'}$');
 for(const [type,id] of [['commit',o.commit],['tree',o.tree]])if(id&&(!oid.test(id)||git('cat-file','-t',id)!==type))throw Error('full valid '+type+' object required');
 const fromCommit=o.commit?git('rev-parse',o.commit+'^{tree}'):null;
 if(fromCommit&&o.tree&&fromCommit!==o.tree)throw Error('commit/tree do not match');
 const tree=o.tree||fromCommit,files=new Map();
 for(const d of ['.','src','assets'])if(!(await lstat(resolve(o.dist,d))).isDirectory())throw Error('build folders must be real directories');
 if(o.output){
  const target=resolve(await realpath(dirname(o.output)),o.output.split('/').at(-1)),dist=await realpath(o.dist);
  if(target===dist||target.startsWith(dist+'/'))throw Error('output must be outside the served build');
 }
 for(const p of PUBLIC){
  const entry=/^(100644|100755) blob ([a-f0-9]+)\t(.+)$/.exec(git('ls-tree',tree,'--',p));
  if(!entry||entry[3]!==p)throw Error('missing expected Git blob '+p);
  const path=resolve(o.dist,p),info=await lstat(path);
  if(!info.isFile()||info.size>12*1024*1024)throw Error('not an allowed regular asset '+p);
  const data=await readFile(path),actual=createHash(algorithm).update('blob '+data.length+'\0').update(data).digest('hex');
  if(actual!==entry[2])throw Error('build differs from pinned Git blob '+p);
  files.set('/'+p,data);
 }
 return {files,source:{tree,commit:o.commit??null,objectFormat:algorithm,scope:'allowlisted-hall-public-assets'},artifact:fingerprint(files)};
}
async function serve(files){
 const s=createServer((req,res)=>{
  if(req.method!=='GET'||!req.url||req.url.includes('?')){res.writeHead(404).end();return;}
  if(req.url==='/favicon.ico'){res.writeHead(204).end();return;}
  const data=files.get(req.url)||controls.get(req.url);if(!data){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':MIME[extname(req.url)],'Cache-Control':'no-store','Permissions-Policy':'camera=(), microphone=(), geolocation=()',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'",
   'X-Content-Type-Options':'nosniff'}).end(data);
 });
 s.listen(0,'127.0.0.1');await once(s,'listening');return{s,origin:'http://127.0.0.1:'+s.address().port};
}
function install({arm,scenario}){
 const isHall=arm==='hall',find=()=>document.querySelector(isHall?'.hall-canvas':'#control-canvas');
 const t=()=>performance.now();let bound=null,coldBlit=null,domReady=null,interactive=null,windowState=null,firstInput=null,live=null,inputWatcher;
 const activeNode=()=>document.querySelector(!isHall?'#control-play':scenario==='listen'?'#hall-audition-scope':'#hall-start');
 const active=()=>!isHall||scenario==='listen'?activeNode()?.dataset.active==='true':activeNode()?.textContent==='停止指挥';
 const bootNode=()=>document.querySelector(isHall?'#hall-audition-scope':'#control-play');
 const boot=new MutationObserver(()=>{if(bootNode()?.dataset.active==='false'){interactive=t();boot.disconnect();}});
 boot.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['data-active']});
 document.addEventListener('DOMContentLoaded',()=>{domReady=t();},{once:true});
 const proto=HTMLCanvasElement.prototype,native=proto.getContext;
 proto.getContext=function(kind,...args){
  const ctx=native.call(this,kind,...args);
  if(!bound&&ctx&&kind==='2d'&&(isHall?this.classList.contains('hall-canvas'):this.id==='control-canvas')){
   bound=this;const fn=ctx.drawImage.bind(ctx);
   ctx.drawImage=(...a)=>{
    const result=fn(...a);
    if(coldBlit===null||windowState){const at=t();coldBlit??=at;
     const o=windowState;if(o&&at-o.origin<=o.duration){o.draws++;o.firstDraw??=at-o.origin;o.lastDraw=at-o.origin;}
    }
    return result;
   };
  }
  return ctx;
 };
 document.addEventListener('click',e=>{
  const id=!isHall?'control-play':scenario==='listen'?'hall-listen':'hall-start';
  if(!e.isTrusted||e.detail!==0||e.target?.closest('button')?.id!==id||firstInput!==null||document.hidden)return;
  firstInput=t();
  const n=activeNode();inputWatcher=new MutationObserver(()=>{if(active()){live=t();inputWatcher.disconnect();}});
  if(n)inputWatcher.observe(n,{attributes:true,attributeFilter:['data-active'],childList:true,subtree:true,characterData:true});
 },true);
 const surface=()=>{
  const c=find();if(!c)return {renderer:null,css:null,pixels:null,visible:false};
  const r=c.getBoundingClientRect(),w=Math.max(0,Math.min(innerWidth,r.right)-Math.max(0,r.left)),h=Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.top));
  return {renderer:c.dataset.hallRenderer??null,css:[Math.round(r.width),Math.round(r.height)],pixels:[c.width,c.height],visible:!document.hidden&&w>=88&&h>=70};
 };
 document.addEventListener('visibilitychange',()=>{if(windowState&&document.hidden)windowState.hidden=true;});
 window.__hallQuality={
  report:()=>({domReady,interactive,coldBlit,firstInput,live,active:active(),surface:surface(),
   fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime??null}),
  observe(duration,expected){
   const initial=surface(),origin=t(),o={origin,duration,draws:0,firstDraw:null,lastDraw:null,hidden:!initial.visible};
   windowState=o;
   return new Promise(resolve=>{
    const callbacksMs=[];let raf,done=false;
    function tick(){if(done)return;const ms=t()-origin;callbacksMs.push(ms);if(ms<duration)raf=requestAnimationFrame(tick);}
    raf=requestAnimationFrame(tick);
    function end(){
     const observedMs=t()-origin;if(observedMs<duration){setTimeout(end,Math.ceil(duration-observedMs));return;}
     done=true;cancelAnimationFrame(raf);windowState=null;
     const last=surface(),phase=isHall&&scenario==='guided-cue'&&expected?document.getElementById('hall-phase')?.textContent==='预备小节':true;
     const issue=o.hidden||!last.visible?'visible-stage-not-maintained':
       initial.css?.join()!==last.css?.join()||initial.pixels?.join()!==last.pixels?.join()?'stage-geometry-changed':
         active()!==expected||!phase?'application-phase-changed':null;
     resolve({callbacksMs,observedMs,issue,draws:o.draws,firstDraw:o.firstDraw,lastDraw:o.lastDraw,surface:last});
    }
    setTimeout(end,duration);
   });
  }
 };
}
const finite=n=>Number.isFinite(n)?Number(n.toFixed(3)):null;
async function trial(b,url,files,o,arm,number){
 const hall=arm==='hall',row={arm,trial:number,status:'failed',failure:null,cold:null,idle:null,active:null,stopVerified:false,blockedRequests:0,pageErrors:0};
 let ctx,at='context-unavailable';
 try{
  ctx=await b.newContext({viewport:o.viewport,deviceScaleFactor:o.dpr,reducedMotion:o.motion,permissions:[],serviceWorkers:'block'});
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()==='GET'&&u.origin===url&&!u.search&&(files.has(u.pathname)||controls.has(u.pathname)||u.pathname==='/favicon.ico'))return r.continue();
   row.blockedRequests++;return r.abort();
  });
  await ctx.routeWebSocket?.('**/*',ws=>{row.blockedRequests++;ws.close({code:1008,reason:'no sockets in the Hall probe'});});
  await ctx.addInitScript(install,{arm,scenario:o.scenario});
  const p=await ctx.newPage();p.on('pageerror',()=>row.pageErrors++);
  at='navigation-failed';if((await p.goto(url+(hall?HALL:CONTROL),{waitUntil:'domcontentloaded',timeout:10000}))?.status()!==200)throw Error();
  await p.bringToFront();
  const get=()=>p.evaluate(()=>window.__hallQuality.report());
  at='cold-interactive-witness-missing';
  await p.waitForFunction(()=>{const x=window.__hallQuality.report();return x.interactive!==null&&x.domReady!==null&&x.surface.renderer;},null,{timeout:3000,polling:25});
  let current=await get();
  if(hall&&current.surface.renderer==='unavailable'){row.failure='native-canvas-fallback';row.cold={domReadyMs:finite(current.domReady),interactiveMs:finite(current.interactive),firstBlitMs:null,surface:current.surface};row.status='unsupported';return row;}
  at='cold-backing-blit-missing';
  await p.waitForFunction(()=>window.__hallQuality.report().coldBlit!==null,null,{timeout:3000,polling:25});
  current=await get();row.cold={domReadyMs:finite(current.domReady),interactiveMs:finite(current.interactive),firstBlitMs:finite(current.coldBlit),fcpMs:finite(current.fcp),surface:current.surface};
  const canvas=p.locator(hall?'.hall-canvas':'#control-canvas'),button=p.locator(!hall?'#control-play':o.scenario==='listen'?'#hall-listen':'#hall-start');
  await canvas.scrollIntoViewIfNeeded();
  at='idle-phase-unsuitable';
  async function phase(expected){
   const v=await p.evaluate(({w,expected})=>window.__hallQuality.observe(w,expected),{w:o.windowMs,expected});
   const frames=hallWindow({callbacksMs:v.callbacksMs,durationMs:o.windowMs,observedMs:v.observedMs,issue:v.issue,raw:o.raw});
   return {frames,inWindowBackingBlits:v.draws,firstBackingBlitMs:finite(v.firstDraw),lastBackingBlitMs:finite(v.lastDraw),surface:v.surface,issue:v.issue};
  }
  row.idle=await phase(false);if(row.idle.issue)throw Error();
  at='trusted-activation-not-observed';
  if(hall&&o.scenario==='guided-cue')await p.locator('[data-mode=guided]').press('Enter');
  await button.press('Enter');
  await p.waitForFunction(({hall,scenario})=>{const x=window.__hallQuality.report();return x.firstInput!==null&&x.live!==null&&x.active&&(!hall||scenario==='listen'||document.getElementById('hall-phase')?.textContent==='预备小节');}, {hall,scenario:o.scenario},{timeout:3500,polling:25});
  current=await get();row.activation={trustedKeyboardActivation:true,captureToApplicationActiveMs:finite(current.live-current.firstInput)};
  at='active-stage-not-in-viewport';
  if(!current.surface.visible){await canvas.scrollIntoViewIfNeeded();current=await get();}
  if(!current.surface.visible)throw Error();
  at='active-phase-unsuitable';
  row.active=await phase(true);if(row.active.issue)throw Error();
  at='stop-not-observed';
  await button.press('Enter');
  await p.waitForFunction(()=>!window.__hallQuality.report().active,null,{timeout:2500,polling:25});
  row.stopVerified=true;
  if(row.pageErrors||row.blockedRequests){at='page-error-or-unexpected-network';throw Error();}
  row.status='ok';return row;
 }catch{row.failure=at;return row;}finally{await ctx?.close();}
}
(async()=>{
 const o=parse(process.argv.slice(2)),a=await release(o),net=await serve(a.files);let b;
 try{
  const browser=require('playwright')[o.engine];
  b=await browser.launch({headless:true,executablePath:o.executable,args:o.engine==='chromium'?['--disable-dev-shm-usage']:[]});
  const report={schema:1,method:'headless-loopback-software',physicalDeviceVerified:false,hardwareLatencyMeasured:false,learnerDataCaptured:false,
   config:{viewport:o.viewport,dpr:o.dpr,motion:o.motion,scenario:o.scenario,samples:o.samples,windowMs:o.windowMs,raw:o.raw},
   source:a.source,artifact:a.artifact,control:fingerprint(controls),
   fixtureSha256:sha(Buffer.concat(await Promise.all([readFile(__filename),readFile(resolve(__dirname,'concert-hall-quality-window.cjs'))]))),
   browser:{engine:o.engine,version:b.version(),hostPlatform:process.platform,hostArch:process.arch},
   frameGate:{minimumPositiveGaps:MIN_GAPS,minimumCoverage:COVERAGE},
   measurement:{render:'target-canvas-drawImage-call-return',scheduler:'observer-rAF-invocation',audio:'application-active-only'},
   pairs:[]};
  for(let i=0;i<o.samples;i++){
   const order=i%2?['control','hall']:['hall','control'],rows=[];
   for(const arm of order)rows.push(await trial(b,net.origin,a.files,o,arm,i+1));
   report.pairs.push({trial:i+1,order,rows});
  }
  report.comparability=Object.fromEntries(['idle','active'].map(p=>{
   const n=report.pairs.filter(x=>x.rows.every(r=>r.status==='ok'&&r[p]?.frames.status==='measured'&&(p==='idle'||r[p].inWindowBackingBlits>0))).length;
   return [p,{measuredPairs:n,comparison:n===o.samples?'descriptive-only':'inconclusive',pooledFramePercentile:null}];
  }));
  const json=JSON.stringify(report,null,2)+'\n';
  if(o.output)await writeFile(o.output,json,{flag:'wx',mode:0o600});else process.stdout.write(json);
  if(report.pairs.some(p=>p.rows.some(r=>r.status==='failed')))process.exitCode=1;
 }finally{try{await b?.close();}finally{await new Promise(f=>{net.s.close(f);net.s.closeAllConnections?.();});}}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
