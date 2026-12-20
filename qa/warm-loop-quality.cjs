'use strict';
// Opt-in paired software benchmark. No user data, prod instrumentation, clock mocks or release writes.
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {lstat,readFile,realpath,writeFile}=require('node:fs/promises');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {dirname,extname,resolve}=require('node:path');
const {routes,Failure,installProbe,envelope,renderStage,renderControl}=require('./warm-loop-page.cjs');
const {MIN_PAIRS,COVERAGE,MIN_GAPS,pairedEnvelope,frameDiagnostic,frameDecision}=require('./warm-loop-metrics.cjs');
const ROOT=resolve(__dirname,'..');
const allow=Object.freeze({
 hall:Object.freeze([
  'concert-hall.html','styles.css','assets/overtone.svg','assets/rhythm-wave.jpg',
  'src/concert-hall.css','src/academy-room-finish.css','src/timing-calibration.css','src/timing-calibration.js','src/timing-calibration-model.js',
  ...['game','model','scene','poly','audition-mix','recovery','conduct-recovery'].map(x=>'src/concert-hall-'+x+'.js'),
 ]),
 phase:Object.freeze([
  'phase-walk-studio.html','src/phase-walk-studio.css',
  ...['game','model','audio','scene'].map(x=>'src/phase-walk-studio-'+x+'.js'),
 ]),
});
const controlUrl='/__warm_loop/control.html';
const controlFiles=new Map([
 [controlUrl,Buffer.from('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Local warm-render control</title><link rel="stylesheet" href="/__warm_loop/style.css"><script src="/__warm_loop/control.js" defer></script><button id="control-button" type="button">Start control</button><canvas id="control-canvas"></canvas></html>')],
 ['/__warm_loop/style.css',Buffer.from('body{margin:0;background:#2d2c38;color:#f8eedf;font-family:system-ui}#control-button{min-height:44px;}#control-canvas{display:block;width:280px;height:260px}')],
 ['/__warm_loop/control.js',Buffer.from(
 'const c=document.querySelector("#control-canvas"),x=c.getContext("2d"),bg=document.createElement("canvas"),y=bg.getContext("2d"),b=document.querySelector("#control-button");let active=false,id=0;function resize(){const r=c.getBoundingClientRect();const d=devicePixelRatio||1;c.width=bg.width=Number(c.dataset.fixturePixelWidth)||Math.round(r.width*d);c.height=bg.height=Number(c.dataset.fixturePixelHeight)||Math.round(r.height*d);y.fillStyle="#273741";y.fillRect(0,0,bg.width,bg.height);if(!active)paint(0);}function paint(t){x.drawImage(bg,0,0);if(active){x.fillStyle="#dfc887";x.fillRect(c.width*(.13+.71*(t%1637)/1637),c.height*.46,11,36);id=requestAnimationFrame(paint);}}'
 +'b.addEventListener("click",e=>{if(!e.isTrusted)return;active=!active;if(active)id=requestAnimationFrame(paint);else{cancelAnimationFrame(id);paint(0);}});window.addEventListener("resize",resize);resize();')],
]);
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg'};
const sha=(x)=>createHash('sha256').update(x).digest('hex');

function parse(argv){
 const o={room:'hall',track:'envelope',input:'keyboard',engine:'chromium',samples:24,startIndex:1,windowMs:1600,
  viewport:{width:320,height:568},dpr:1,motion:'no-preference',fallback:false,
  base:{repo:ROOT},candidate:{repo:ROOT}};
 const baseKeys={room:'room',track:'track',input:'input',engine:'engine',samples:'samples','start-index':'startIndex','window-ms':'windowMs',viewport:'viewport',
  dpr:'dpr',motion:'motion',output:'output',executable:'executable'};
 const seen=new Set();
 for(let i=0;i<argv.length;i++){
  const opt=argv[i];if(seen.has(opt))throw Error('duplicate warm-loop option');seen.add(opt);
  if(opt==='--fallback'){o.fallback=true;continue;}
  const selection=/^--(base|candidate)-(repo|dist|commit|tree)$/.exec(opt);
  const common=Object.hasOwn(baseKeys,opt.slice(2))&&opt.startsWith('--')?baseKeys[opt.slice(2)]:null;
  if((!selection&&!common)||!argv[i+1]||argv[i+1].startsWith('--'))throw Error('unknown or incomplete warm-loop option');
  const val=argv[++i];
  if(selection)o[selection[1]][selection[2]]=val;
  else o[common]=val;
 }
 if(!Object.hasOwn(routes,o.room)||!['envelope','render'].includes(o.track)||!['keyboard','touch'].includes(o.input)||
   !['chromium','webkit'].includes(o.engine)||!['no-preference','reduce'].includes(o.motion)||o.track==='render'&&(o.fallback||o.motion==='reduce'))
  throw Error('invalid warm-loop mode');
 if(typeof o.viewport==='string'){
  const m=/^(\d{3,4})x(\d{3,4})$/.exec(o.viewport);if(!m)throw Error('invalid warm viewport');
  o.viewport={width:Number(m[1]),height:Number(m[2])};
 }
 if(o.viewport.width<320||o.viewport.width>1920||o.viewport.height<480||o.viewport.height>1200)throw Error('invalid warm viewport');
 for(const [key,min,max,integer] of [['dpr',1,2,false],['samples',1,30,true],['startIndex',1,60,true],['windowMs',650,2500,true]]){
  o[key]=Number(o[key]);if(!Number.isFinite(o[key])||o[key]<min||o[key]>max||integer&&!Number.isInteger(o[key]))throw Error('invalid warm numeric option');
 }
 if(o.startIndex+o.samples-1>60)throw Error('pair indices must be in 1–60');
 for(const side of [o.base,o.candidate]){
  if(!side.dist||!side.tree&&!side.commit)throw Error('pair sides require an isolated dist and an exact Git tree/commit');
  side.repo=resolve(side.repo);side.dist=resolve(side.dist);
 }
 for(const key of ['output','executable'])if(o[key])o[key]=resolve(o[key]);
 return o;
}

function fingerprint(files){
 const h=createHash('sha256');let bytes=0;
 for(const [path,buf] of [...files].sort(([x],[y])=>x.localeCompare(y,'en'))){
  bytes+=buf.length;h.update(path+'\0'+buf.length+'\0'+sha(buf)+'\n');
 }
 return {sha256:h.digest('hex'),files:files.size,bytes};
}
async function release(side,room){
 const git=(...parts)=>execFileSync('git',['-C',side.repo,...parts],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
 const type=git('rev-parse','--show-object-format'),n=type==='sha1'?40:type==='sha256'?64:0; if(!n)throw Error('unsupported Git object format');
 for(const [category,id] of [['tree',side.tree],['commit',side.commit]]) {
  if(id&&(!(new RegExp('^[0-9a-f]{'+n+'}$')).test(id)||git('cat-file','-t',id)!==category))throw Error('expected exact Git '+category+' object');
 }
 const treeForCommit=side.commit?git('rev-parse',side.commit+'^{tree}'):null;
 if(treeForCommit&&side.tree&&treeForCommit!==side.tree)throw Error('commit and tree disagree');
 const tree=side.tree||treeForCommit,files=new Map();
 for(const dir of room==='hall'?['.','src','assets']:['.','src'])if(!(await lstat(resolve(side.dist,dir))).isDirectory())throw Error('nonreal public build folder');
 for(const name of allow[room]){
  const entry=/^(100644|100755) blob ([0-9a-f]+)\t([^\n]+)$/.exec(git('ls-tree',tree,'--',name));
  if(!entry||entry[2].length!==n||entry[3]!==name)throw Error('missing signed public blob: '+name);
  const full=resolve(side.dist,name),stat=await lstat(full);
  if(!stat.isFile()||stat.size>12*1024*1024)throw Error('bad public artifact member: '+name);
  const bytes=await readFile(full);
  if(createHash(type).update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==entry[2])throw Error('artifact mismatch: '+name);
  files.set('/'+name,bytes);
 }
 return {files,source:{commit:side.commit??null,tree,algorithm:type,scope:room+'-allowlisted-public-build'},artifact:fingerprint(files)};
}

async function host(files){
 const permitted=new Map([...files,...controlFiles]);
 const server=createServer((req,res)=>{
  if(req.method!=='GET'||!req.url||req.url.includes('?')){res.writeHead(404).end();return;}
  if(req.url==='/favicon.ico'){res.writeHead(204).end();return;}
  const content=permitted.get(req.url);
  if(!content){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':MIME[extname(req.url)],'Cache-Control':'no-store','Permissions-Policy':'camera=(), microphone=(), geolocation=()',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'",
   'X-Content-Type-Options':'nosniff'}).end(content);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 return {server,permitted,origin:'http://127.0.0.1:'+server.address().port};
}
const close=(net)=>new Promise((resolveClose)=>{net.server.close(resolveClose);net.server.closeAllConnections?.();});
const sumShort=(numbers)=>Object.fromEntries(Object.entries(numbers).map(([k,v])=>[k,Number.isFinite(v)?Number(v.toFixed(3)):null]));
const counts=()=>({blockedRequests:0,networkErrors:0,pageErrors:0});

async function pageFor(browser,origin,o,canvas,control,acc,allowedFiles){
 const ctx=await browser.newContext({
  viewport:o.viewport,deviceScaleFactor:o.dpr,reducedMotion:o.motion,hasTouch:o.input==='touch',
  forcedColors:o.fallback?'active':'none',permissions:[],serviceWorkers:'block',
 });
 try{
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()==='GET'&&u.origin===origin&&!u.search&&(allowedFiles.has(u.pathname)||u.pathname==='/favicon.ico'))return r.continue();
   acc.blockedRequests++;return r.abort();
  });
  await ctx.routeWebSocket?.('**/*',ws=>{acc.blockedRequests++;ws.close({code:1008,reason:'local benchmark blocks sockets'});});
  await ctx.addInitScript(installProbe,{canvas,track:o.track,forceNoCanvas:o.fallback&&!control});
  const p=await ctx.newPage();p.on('pageerror',()=>acc.pageErrors++);p.on('response',x=>{if(x.status()>=400)acc.networkErrors++;});
  const reply=await p.goto(origin+(control?controlUrl:routes[o.room].path),{waitUntil:'domcontentloaded',timeout:12000});
  if(reply?.status()!==200)throw new Failure('navigation-not-200');
  await p.bringToFront();return {ctx,p};
 }catch(error){await ctx.close();throw error;}
}

async function oneTrial(browser,net,o){
 const r={status:'failed',reason:null,metrics:null,focus:null,counts:counts()};
 let context=null,control=null;
 try{
  const primary=await pageFor(browser,net.origin,o,routes[o.room].canvas,false,r.counts,net.permitted);
  context=primary.ctx;
  if(o.track==='envelope'){
   const result=await envelope(primary.p,o);
   r.metrics=sumShort(result.metrics);r.focus=result.focus;r.completedWarmTurns=result.completedWarmTurns;r.abortedWarmTurns=result.abortedWarmTurns??0;
   if(o.room==='hall'){r.bothTrustedPadStrikesAccepted=result.bothTrustedPadStrikesAccepted===true;r.naturalResultSameDomDelivery=result.naturalResultSameDomDelivery===true;}
  }else{
   const sample=await renderStage(primary.p,o);
   r.frames={stage:frameDiagnostic(sample),control:null,decision:null};
   await context.close();context=null;
   if(sample.geometry?.visible){
    const paired=await pageFor(browser,net.origin,o,'#control-canvas',true,r.counts,net.permitted);
    control=paired.ctx;
    const report=await renderControl(paired.p,o.input,o.windowMs,sample.geometry);
    if(report){
     if (['cssWidth','cssHeight','pixelWidth','pixelHeight'].some((key)=>report.geometry?.[key]!==sample.geometry[key]))
      report.issue??='control-geometry-not-matched';
     r.frames.control=frameDiagnostic(report);
    }
   }
   r.frames.decision=frameDecision(r.frames.stage,r.frames.control);
  }
  if(Object.values(r.counts).some(Boolean))throw new Failure('unexpected-network-or-page-error');
  r.status='ok';return r;
 }catch(err){r.reason=err instanceof Failure?err.reason:'runner-unavailable-or-timeout';return r;}
 finally{await context?.close();await control?.close();}
}

function assemble(pairs,o){
 if(o.track==='envelope')return pairedEnvelope(pairs,o.room==='hall'
  ?['startMs','resultMs','recoveryMs']:['commitMs','startMs','resultMs','stopMs']);
 const both=pairs.filter((row)=>['base','candidate'].every(x=>row[x].status==='ok'&&row[x].frames?.decision?.comparable));
 return {expectedPairs:pairs.length,measuredPairs:both.length,missingPairs:pairs.length-both.length,minimumContextPairs:MIN_PAIRS,
  status:both.length>=MIN_PAIRS?'descriptive-paired':'insufficient-pairs',
  noPooledRawFrames:true,changeLatencyMs:null,
  frameBudgetFailuresCandidate:both.filter((r)=>!r.candidate.frames.decision.budgetPass).length};
}

async function main(argv){
 if(argv[0]==='--combine')return combineFiles(argv.slice(1));
 const o=parse(argv);
 if(o.output){
  const output=resolve(await realpath(dirname(o.output)),o.output.split('/').at(-1));
  for(const side of [o.base,o.candidate]){
   const dist=await realpath(side.dist);if(output===dist||output.startsWith(dist+'/'))throw Error('output must be outside served builds');
  }
 }
 // Refuse both candidate and baseline source mismatch before browser or listening server.
 const base=await release(o.base,o.room),candidate=await release(o.candidate,o.room),nets={};let browser;
 try{
  for(const [id,entry] of Object.entries({base,candidate}))nets[id]=await host(entry.files);
  const engine=require('playwright')[o.engine];
  browser=await engine.launch({headless:true,executablePath:o.executable,
   ...(o.engine==='chromium'?{args:['--disable-dev-shm-usage']}:{}),
  });
  const pairs=[];
  for(let i=0;i<o.samples;i++){
   const absolute=o.startIndex+i,order=absolute%2?['base','candidate']:['candidate','base'],pair={pair:absolute,order};
   for(const name of order)pair[name]=await oneTrial(browser,nets[name],o);
   pairs.push(pair);
  }
  const summary=assemble(pairs,o),report={schema:1,method:'loopback-warm-software',physicalDeviceVerified:false,hardwareLatencyMeasured:false,
   learnerDataCaptured:false,audibleHardwareMeasured:false,pcmCaptured:false,
   config:{room:o.room,track:o.track,mode:o.fallback?'forced-colors-no-canvas':'standard',input:o.input,viewport:o.viewport,
    dpr:o.dpr,samples:o.samples,startIndex:o.startIndex,motion:o.motion,windowMs:o.windowMs},
   engine:{name:o.engine,version:browser.version(),platform:process.platform,arch:process.arch},
   roles:{base:{source:base.source,artifact:base.artifact},candidate:{source:candidate.source,artifact:candidate.artifact}},
   comparisonMode:base.source.tree===candidate.source.tree&&base.artifact.sha256===candidate.artifact.sha256?'A/A-same-exact-build':'paired-distinct-builds',
   auxiliaryControl:fingerprint(controlFiles),
   fixtureSha256:sha(Buffer.concat(await Promise.all([__filename, ...['warm-loop-page.cjs','warm-loop-metrics.cjs','concert-hall-quality-window.cjs'].map((f)=>resolve(__dirname,f))].map((f)=>readFile(f))))),
   frameCoverage:{minimumPositiveGaps:MIN_GAPS,minimumCoverage:COVERAGE,stageDrawWitness:'one target context draw marker per synchronous task plus discrete backing change; not presentation'},
   audioMeasure:'only software application start/state; no Web Audio wrappers or clock substitution',pairs,summary};
  const body=JSON.stringify(report,null,2)+'\n';
  if(o.output)await writeFile(o.output,body,{flag:'wx',mode:0o600});else process.stdout.write(body);
  if(pairs.some((p)=>p.base.status==='failed'||p.candidate.status==='failed'))process.exitCode=1;
 }finally{try{await browser?.close();}finally{for(const value of Object.values(nets))await close(value);}}
}

function mergeReports(reports){
 if(!Array.isArray(reports)||reports.length<1||reports.length>60)throw Error('invalid report parts');
 const first=reports[0],keys=['method','fixtureSha256','engine','roles','comparisonMode','auxiliaryControl','frameCoverage','audioMeasure'];
 function readConfig(record){
  const {samples,startIndex,...config}=record.config??{};
  if(record.schema!==1||record.method!=='loopback-warm-software'||!Number.isInteger(samples)||!Number.isInteger(startIndex)||
     !Array.isArray(record.pairs)||record.pairs.length!==samples||!Object.hasOwn(routes,config.room)||
     !['envelope','render'].includes(config.track))throw Error('invalid warm report part schema');
  if(record.physicalDeviceVerified!==false||record.hardwareLatencyMeasured!==false||
     record.learnerDataCaptured!==false||record.pcmCaptured!==false)throw Error('unexpected evidence scope');
  const ids=record.pairs.map(p=>p.pair).toSorted((a,b)=>a-b);
  if(ids.some((id,i)=>id!==startIndex+i||id<1||id>60))throw Error('report does not cover its exact declared range');
  for(const {pair,order,base,candidate} of record.pairs){
   const expected=pair%2?['base','candidate']:['candidate','base'];
   if(!Array.isArray(order)||order.length!==2||order.some((x,i)=>x!==expected[i])||
      ![base,candidate].every((row)=>row&&['ok','failed'].includes(row.status)))throw Error('invalid pair arm order or status');
  }
  return config;
 }
 const expectedConfig=readConfig(first),pairs=[];
 for(const record of reports){
  const config=readConfig(record);
  if(JSON.stringify(config)!==JSON.stringify(expectedConfig)||
     keys.some((key)=>JSON.stringify(record[key])!==JSON.stringify(first[key])))throw Error('provenance or run conditions disagree');
  pairs.push(...record.pairs);
 }
 if(pairs.length>60||new Set(pairs.map(p=>p.pair)).size!==pairs.length)throw Error('overlapping pair indices or unsupported count');
 pairs.sort((a,b)=>a.pair-b.pair);
 const ids=pairs.map(p=>p.pair),startIndex=ids[0];
 return {...first,config:{...expectedConfig,samples:pairs.length,startIndex},partCount:reports.length,pairIndices:ids,
  completeDeclaredPairRange:ids.every((id,i)=>id===startIndex+i),
  pairs,summary:assemble(pairs,expectedConfig)};
}

async function combineFiles(argv){
 const sources=[];let out;
 for(let i=0;i<argv.length;i++){
  if(argv[i]==='--output'){
   if(out||!argv[i+1]||argv[i+1].startsWith('--'))throw Error('use one output for combined parts');
   out=resolve(argv[++i]);
  }else if(argv[i].startsWith('--'))throw Error('unknown combine option');
  else sources.push(resolve(argv[i]));
 }
 if(!sources.length||sources.length>60||new Set(sources).size!==sources.length)throw Error('supply distinct local report parts');
 const records=[];
 for(const file of sources){
  const stat=await lstat(file);if(!stat.isFile()||stat.size>5*1024*1024)throw Error('not a bounded regular report');
  records.push(JSON.parse(await readFile(file,'utf8')));
 }
 const result=mergeReports(records),body=JSON.stringify(result,null,2)+'\n';
 if(out)await writeFile(out,body,{flag:'wx',mode:0o600});else process.stdout.write(body);
 if(result.pairs.some((p)=>p.base.status==='failed'||p.candidate.status==='failed'))process.exitCode=1;
}

module.exports={parse,release,allow,assemble,mergeReports};
if(require.main===module)main(process.argv.slice(2)).catch((e)=>{process.stderr.write(e.message+'\n');process.exitCode=1;});
