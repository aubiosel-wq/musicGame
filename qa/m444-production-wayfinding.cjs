'use strict';
// Independent vectors and real browser input/focus/Back. Software only: no physical IME/device claim.
const A=require('node:assert/strict'),pw=require('playwright');
const {createServer}=require('node:http'),{realpath,readFile}=require('node:fs/promises'),path=require('node:path');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const root=path.resolve(process.env.QA_STATIC_DIR||process.env.QA_M444_ROOT||path.resolve(__dirname,'..'));
const port=Number(process.env.QA_PORT||0),h=650;
A.ok(['chromium','webkit'].includes(engine));
A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
const roomId='s06-production-handoff', title='原创制作三站';
const room='/'+roomId+'.html', atlas='/learning-atlas.html', school='/index.html#campaign', dest=room+'#odh-open';
const schoolQuery='#academy-study-filter-query',search='#atlas-search';
const atlasResult='#atlas-search-results a[data-open]',schoolResult='#field-study-nav a[data-study-id]:not([hidden])';
const schoolHref=schoolResult+'[data-study-id="'+roomId+'"]';
const preview='#atlas-search-results button[data-search-preview][data-preview="'+roomId+'"]';
const locator='#atlas-attached-list a[data-atlas-attachment="odh-open"]',summary='#odh-open > summary';
const steps=['加录交班台','推子前后派送台','同原点分轨交班台'];
const terms=[title,steps[0],steps[1],'同原点分轨交班',steps[2],'overdub handoff','pre-fader send',
 'post-fader send','pre/post-fader send','aligned stem delivery','ＡＬＩＧＮＥＤ　ＳＴＥＭ　ＤＥＬＩＶＥＲＹ'];
const controls=[
 ['锁画交班台',[roomId],null],
 ['production',[roomId],null],
 ['交班',['archive-revision-dispatch',roomId],null],
 ['混音',['mix-control-room'],null],
 ['stem',['stem-null-studio'],null],
 ['phrase overlap',['cadence-workshop'],'乐句共享接点台'],
 ['cor anglais',['reed-clef-rehearsal'],'双簧换管桥'],
 ...['加录交班台 讨论','推子前后派送台 讨论','同原点分轨交班 讨论','pre fader send extra','aligned stem','overdub handoff extra','stem delivery'].map(q=>[q,[],null]),
];
const expectedAssets=['overdub-handoff-audio.js','overdub-handoff-game.js','overdub-handoff-model.js','overdub-handoff-view.js','overdub-handoff.css'].sort();
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const active=(p,s)=>p.evaluate(s=>!!document.activeElement?.matches(s),s);
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const goto=(p,s)=>p.waitForURL(u=>u.pathname+u.search+u.hash===s);
const probePrefix='__m444__';
async function serve(){
 const dir=await realpath(root);
 const srv=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(name==='/favicon.ico')return res.writeHead(204).end();
   const f=await realpath(path.resolve(dir,'.'+(name==='/'?'/index.html':name)));
   if(!f.startsWith(dir+path.sep))return res.writeHead(404).end();
   const bytes=await readFile(f);
   res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Content-Length':bytes.length,
    'Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>srv.once('error',no).listen(port,'127.0.0.1',yes));
 return {srv,origin:'http://127.0.0.1:'+srv.address().port};
}
function instrument({prefix,noCanvas}){
 const q=window.__m444={id:crypto.randomUUID(),shows:[],inputs:[]};
 const trace=(kind,record)=>console.debug(prefix+JSON.stringify({kind,...record}));
 const identify=n=>n?.dataset?.atlasAttachment||n?.dataset?.preview||n?.dataset?.studyId||
  (n?.matches?.('#odh-open > summary')?'odh-summary':n?.id||n?.localName)||null;
 if(noCanvas)HTMLCanvasElement.prototype.getContext=function(){return null;};
 addEventListener('pageshow',e=>q.shows.push({trusted:e.isTrusted,persisted:e.persisted,type:performance.getEntriesByType('navigation')[0]?.type}));
 addEventListener('input',e=>{
  if(e.target.matches?.('#atlas-search,#academy-study-filter-query'))q.inputs.push([e.target.id,e.target.value,e.isTrusted]);
 },true);
 for(const kind of ['click','touchstart'])addEventListener(kind,e=>{
  const n=e.target.closest?.('a,button,summary');
  if(n)trace(kind,{target:identify(n),trusted:e.isTrusted,key:e.detail===0,path:location.pathname});
 },true);
 for(const m of ['setItem','removeItem','clear']){
  const method=Storage.prototype[m];
  Storage.prototype[m]=function(...args){trace('write',{store:this===localStorage?'local':'session',op:m,key:args[0]??null});return method.apply(this,args);};
 }
 for(const n of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
  const C=globalThis[n];
  if(typeof C==='function')globalThis[n]=new Proxy(C,{construct(t,args){trace('audio',{name:n});return Reflect.construct(t,args);}});
 }
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...args){trace('audio',{name:'HTMLMediaElement.play'});return play.apply(this,args);};
 const create=URL.createObjectURL;
 URL.createObjectURL=function(...args){trace('blob',{});return create.apply(this,args);};
 if(navigator.mediaDevices?.getUserMedia){
  const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia=(...args)=>{trace('audio',{name:'getUserMedia'});return g(...args);};
 }
}
async function fresh(b,origin,{width,mode}){
 const touch=mode==='touch',ctx=await b.newContext({viewport:{width,height:h},hasTouch:touch,
  reducedMotion:'reduce',forcedColors:touch?'none':'active',serviceWorkers:'block',acceptDownloads:true});
 const p=await ctx.newPage(),trace=[],errors=[],requests=[],media=[],downloads=[],docs=[];
 p.setDefaultTimeout(7000);
 await ctx.addInitScript(instrument,{prefix:probePrefix,noCanvas:!touch});
 p.on('console',m=>{const s=m.text();if(s.startsWith(probePrefix))trace.push(JSON.parse(s.slice(probePrefix.length)));
  else if(m.type()==='error'||/ResizeObserver loop/i.test(s))errors.push(s);});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 p.on('download',item=>downloads.push(item.suggestedFilename()));
 p.on('request',r=>{
  const u=new URL(r.url());requests.push(u.pathname);
  if(r.isNavigationRequest()&&r.resourceType()==='document')docs.push(u.pathname+u.search+u.hash);
  if(r.resourceType()==='media'||/\.(?:wav|mp3|flac|ogg|m4a|mp4|opus|aac|zip)$/i.test(u.pathname))media.push(u.pathname);
 });
 await p.route('**/*',r=>{
  const req=r.request();
  if(new URL(req.url()).origin===origin&&['GET','HEAD'].includes(req.method()))return r.continue();
  errors.push(req.method()+' '+req.url());return r.abort();
 });
 return {ctx,p,trace,errors,requests,media,downloads,docs,width,mode};
}
async function tab(p,s,{reverse=false,limit=75}={}){
 A.ok(await p.locator(s).isVisible(),'Cannot reach invisible target '+s);
 for(let i=0;i<=limit;i++){
  if(await active(p,s))return;
  if(i<limit)await p.keyboard.press(reverse?'Shift+Tab':'Tab');
 }
 throw Error('Tab did not reach '+s+' from '+await p.evaluate(()=>document.activeElement.outerHTML.slice(0,120)));
}
async function focusInput(f,s){
 if(f.mode==='touch')await f.p.locator(s).tap();else await tab(f.p,s);
 A.ok(await active(f.p,s),'search field not focused');
}
async function type(p,s,v){
 A.ok(await active(p,s),'type requires focus for '+s);
 await p.keyboard.press('Control+a');await p.keyboard.press('Backspace');await p.keyboard.insertText(v);
 A.equal(await p.locator(s).inputValue(),v);
 A.deepEqual(await p.evaluate(()=>__m444.inputs.at(-1)),[s.slice(1),v,true]);
}
async function activate(f,s,target,waitFor=null){
 const base=f.trace.length;
 if(f.mode==='keyboard')await tab(f.p,s);
 const action=()=>f.mode==='touch'?f.p.locator(s).tap():f.p.keyboard.press('Enter');
 if(waitFor)await Promise.all([goto(f.p,waitFor),action()]);else await action();
 await frames(f.p);
 const seen=f.trace.slice(base);
 A.ok(seen.some(e=>e.kind==='click'&&e.target===target&&e.trusted&&(f.mode==='touch'||e.key)),
  'Missing trusted '+f.mode+' activation: '+target+' '+JSON.stringify(seen));
 if(f.mode==='touch')A.ok(seen.some(e=>e.kind==='touchstart'&&e.target===target&&e.trusted),'Missing trusted touch '+target);
}
const snapshot=p=>p.evaluate(()=>({
 id:__m444.id,show:__m444.shows.at(-1),history:history.length,state:history.state,
 href:location.pathname+location.search+location.hash,focus:document.activeElement?.dataset?.atlasAttachment||document.activeElement?.dataset?.studyId||
  document.activeElement?.id||document.activeElement?.tagName,
 records:[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])),
 layout:[innerWidth,document.documentElement.scrollWidth,document.documentElement.scrollLeft],
}));
function zero(f){A.deepEqual(f.errors,[]);A.deepEqual(f.media,[]);A.deepEqual(f.downloads,[]);
 A.deepEqual(f.trace.filter(x=>!['click','touchstart'].includes(x.kind)),[]);}
function layout(s,w){A.deepEqual(s.layout,[w,w,0]);A.deepEqual(s.records,[[],[]]);}
const lazy=(f,mark=0)=>[...new Set(f.requests.slice(mark).map(p=>p.split('/').at(-1))
 .filter(n=>/^(?:overdub-handoff|send-patch|mix-exchange)/.test(n)))].sort();
async function witness(p,which,expected,caption){
 const isAtlas=which==='atlas';
 const shapes=await p.locator(isAtlas?atlasResult:schoolResult).evaluateAll((a,t)=>a.filter(n=>n.getClientRects().length).map(n=>{
  const label=t?n.closest('li').querySelector('[data-atlas-elective]:not([hidden])'):n.querySelector('[data-study-elective]:not([hidden])');
  return {id:n.dataset.open||n.dataset.studyId,path:new URL(n.href).pathname,text:label?.getClientRects().length?label.textContent.trim():null,
   described:t&&label?.id?n.closest('li').querySelector('button[data-search-preview]').getAttribute('aria-describedby')===label.id:null};
 }),isAtlas);
 A.deepEqual(shapes.map(s=>[s.id,s.path]),expected.map(id=>[id,'/'+id+'.html']));
 for(const s of shapes){
  if(caption){
   A.ok(s.text?.includes(caption),JSON.stringify({caption,s}));
   if(isAtlas)A.equal(s.described,true);
  }else A.equal(s.text,null,'ordinary query acquired an elective caption');
 }
 if(!expected.length)A.match(await p.locator(isAtlas?'#atlas-search-help':'#academy-study-filter-status').textContent(),isAtlas?/没有匹配/:/No field studies found/);
}
async function inventory(p,which){
 const q=which==='atlas'?search:schoolQuery;
 for(const s of terms){await type(p,q,s);await witness(p,which,[roomId],title);}
 for(const [s,ids,caption] of controls){await type(p,q,s);await witness(p,which,ids,caption);}
 await type(p,q,'制作');
 const full=['festival-workshop','spotting-room','screen-motif-atelier','early-field','sync-conform-lab',
  'picture-conducting-stage','rehearsal-equity','stem-null-studio',roomId,'branch-score-studio',
  'loudness-delivery-booth','intersample-peak-lab'];
 await witness(p,which,which==='atlas'?full.slice(0,6):full,null);
 return {exact:terms.length,ordinary:controls.length+1};
}
async function locked(p){
 return p.evaluate(()=>{
  const n=s=>document.querySelector(s);
  return {title:n('h1').textContent,reel:n('#hf-reel').textContent,rev:n('#hf-revision').textContent,
   frame:n('#hf-frame').value,desk:n('#hf-desks button[aria-pressed=true]')?.dataset.desk,
   b:n('#hf-B').value,c:n('#hf-C').value,proof:n('#hf-proof').hidden,packet:n('#hf-packet-box').hidden,
   issue:n('#hf-issue').disabled,result:n('#hf-result').textContent};
 });
}
async function closed(f,mark){
 const p=f.p;await p.waitForFunction(()=>document.querySelector('#hf-B')?.options.length>1);await frames(p);
 A.equal(await p.locator('h1').textContent(),'锁画交班台');
 A.equal(await p.locator('#hf-production-title').textContent(),title);
 A.equal(await p.locator('#hf-production-route').getAttribute('aria-labelledby'),'hf-production-title');
 const rows=await p.locator('#hf-production-steps > li').evaluateAll(a=>a.map(n=>[n.dataset.productionStep,n.querySelector('h3')?.textContent,n.querySelectorAll('a,button').length]));
 A.deepEqual(rows,steps.map((s,i)=>[String(i+1),s,0]));
 const text=await p.locator('#hf-production-steps').textContent();
 A.match(text,/派送/);A.match(text,/交班/);A.match(text,/核对|通过/);A.doesNotMatch(text,/\+960|−720|0\.125|0\.25|7200|归一化|第 0 帧/);
 A.equal(await p.locator('#hf-production-locator').getAttribute('href'),'#odh-open');
 A.equal(await p.locator('#odh-open').evaluate(el=>el.open),false,'discovery may not open the first workshop');
 A.equal(await p.locator('#odh-host').evaluate(el=>el.childElementCount),0);
 A.equal(await p.locator('#odh-send-patch-open,#sdp-mix-exchange-open,#mxe-download').count(),0);
 A.deepEqual(lazy(f,mark),[]);
 const s=await snapshot(p);layout(s,f.width);
 return {s,locked:await locked(p),steps:rows.map(x=>x[1])};
}
async function ring(f,selector){
 const v=await f.p.locator(selector).evaluate(n=>{
  const style=getComputedStyle(n),b=n.getBoundingClientRect();
  return {focused:n===document.activeElement,native:n.matches(':focus-visible'),
   outline:style.outlineStyle==='none'?0:parseFloat(style.outlineWidth),offset:parseFloat(style.outlineOffset)||0,
   visible:n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),box:[b.x,b.y,b.width,b.height]};
 });
 A.ok(v.focused&&v.visible&&v.box[2]>=44&&v.box[3]>=44,JSON.stringify(v));
 if(f.mode==='keyboard')A.ok(v.native&&v.outline>=2,JSON.stringify(v));
 return v;
}
async function firstDoor(f,mark,before){
 const p=f.p;
 await activate(f,summary,'odh-summary');
 await p.locator('#odh-case').waitFor();
 A.equal(await p.locator('#odh-open').evaluate(el=>el.open),true);
 A.equal(await p.locator('#odh-send-patch-open').isHidden(),true);
 A.equal(await p.locator('#sdp-mix-exchange-open,#mxe-download').count(),0);
 if(f.mode==='keyboard')A.ok(await p.locator('#odh-fallback').isVisible());
 A.deepEqual(lazy(f,mark),expectedAssets);
 A.deepEqual(await locked(p),before);
 layout(await snapshot(p),f.width);
 return lazy(f,mark);
}
async function academy(b,origin,opts){
 const f=await fresh(b,origin,opts),{p,ctx}=f;
 try{
  A.equal((await p.goto(origin+school)).status(),200);await frames(p);
  const toggle='[data-action="nav-toggle"]';
  const control=p.locator(toggle);
  if(f.mode==='keyboard'){await tab(p,toggle);await p.keyboard.press('Enter');}else await control.tap();
  await focusInput(f,schoolQuery);
  const inv=await inventory(p,'school');
  const term=f.mode==='keyboard'?'同原点分轨交班台':'pre/post-fader send';
  const districts='#academy-study-filter-district';
  await type(p,schoolQuery,term);
  await p.locator(districts).selectOption('field');await witness(p,'school',[roomId],title);
  await p.locator(districts).selectOption('culture');await witness(p,'school',[],null);
  await p.locator(districts).selectOption('field');await witness(p,'school',[roomId],title);
  if(f.mode==='keyboard'){
   if(!await active(p,schoolQuery))await tab(p,schoolQuery,{reverse:true});
   await p.keyboard.press('Enter');await p.waitForFunction(s=>document.activeElement.matches(s),schoolHref);
   await frames(p);await ring(f,schoolHref);
  }
  const before=await snapshot(p),mark=f.requests.length;
  await activate(f,schoolHref,roomId,room);
  const arrival=await closed(f,mark);A.equal(arrival.s.history,before.history+1);
  A.ok(await p.locator('#hf-production-jump').isVisible());
  await p.goBack({waitUntil:'load'});await goto(p,school);
  await p.waitForFunction(s=>document.activeElement.matches(s),schoolHref);await frames(p);
  A.equal(await p.locator(schoolQuery).inputValue(),term);
  A.equal(await p.locator(districts).inputValue(),'field');await witness(p,'school',[roomId],title);
  const back=await snapshot(p);A.equal(back.history,arrival.s.history);layout(back,f.width);zero(f);
  return {mode:f.mode,width:f.width,...inv,districts:3,term,focus:back.focus,show:back.show,closed:true,steps:arrival.steps,documents:f.docs};
 }finally{await ctx.close();}
}
async function campus(b,origin,opts){
 const f=await fresh(b,origin,opts),{p,ctx}=f;
 try{
  A.equal((await p.goto(origin+atlas)).status(),200);
  await p.locator('#atlas-room').waitFor();
  if(f.mode==='keyboard')await p.locator('.atlas-fallback').waitFor();
  await focusInput(f,search);
  const inv=await inventory(p,'atlas');
  const term=f.mode==='keyboard'?'推子前后派送台':'aligned stem delivery';
  await type(p,search,term);
  await activate(f,preview,roomId);
  A.equal(await p.locator('#atlas-jump').inputValue(),roomId);
  A.equal(await p.locator('#atlas-map-name').textContent(),'新工作室');
  const a=p.locator(locator);await a.waitFor();
  A.equal(await p.locator('#atlas-attached-list a[data-atlas-attachment]').count(),1);
  A.equal(await a.getAttribute('href'),dest);
  A.equal(await a.getAttribute('data-open'),null);
  A.equal(await a.getAttribute('data-atlas-open-direct'),null);
  A.equal(await a.locator('..').locator('h4').textContent(),title);
  const before=await snapshot(p),mark=f.requests.length;
  await activate(f,locator,'odh-open',dest);
  const arrival=await closed(f,mark);
  await p.waitForFunction(()=>document.activeElement.id==='hf-production-door');
  A.ok(await p.locator('#odh-open').evaluate(n=>n.querySelector('summary')===document.activeElement),'location should focus the existing closed summary');
  A.equal(await p.locator('#odh-open').evaluate(e=>e.matches(':target')),true);
  A.equal(arrival.s.history,before.history+1);
  const assets=await firstDoor(f,mark,arrival.locked);
  await p.goBack({waitUntil:'load'});await goto(p,atlas+'#'+roomId);
  await p.waitForFunction(()=>document.activeElement?.dataset?.atlasAttachment==='odh-open');await frames(p);
  const back=await snapshot(p);layout(back,f.width);
  A.equal(back.history,arrival.s.history);A.equal(await p.locator(search).inputValue(),term);
  A.equal(await p.locator('#atlas-jump').inputValue(),roomId);
  A.deepEqual(back.show,{trusted:true,persisted:false,type:'back_forward'},'exact search and locator focus must survive a cold native Back');
  A.notEqual(back.id,before.id);
  A.equal(back.state?.overtoneAtlasSearchReturn?.focus,'practice-link');
  A.equal(back.state?.overtoneAtlasSearchReturn?.launcher,'odh-open');
  A.equal(back.state?.overtoneAtlasSearchReturn?.query,term);
  await witness(p,'atlas',[roomId],title);
  const returnRing=await ring(f,locator);zero(f);
  return {mode:f.mode,width:f.width,...inv,term,focus:back.focus,show:back.show,receiptVersion:back.state.overtoneAtlasSearchReturn.version,
   returnRing,closed:true,assets,steps:arrival.steps,documents:f.docs};
 }finally{await ctx.close();}
}
async function boundaries(b,origin,opts){
 const f=await fresh(b,origin,opts),{p,ctx}=f;
 try{
  const hashes=['#odh-send-patch-open','#sdp-mix-exchange-open','#mxe-download'];
  for(const [i,h] of hashes.entries()){
   const mark=f.requests.length;A.equal((await p.goto(origin+room+'?return-practice=odh-open&probe='+i+h)).status(),200);
   await closed(f,mark);
  }
  const mark=f.requests.length;A.equal((await p.goto(origin+room)).status(),200);
  const first=await closed(f,mark);
  await activate(f,'#hf-production-jump','hf-production-jump',room+'#hf-production-route');
  A.equal(await p.locator('#hf-production-route').evaluate(n=>n.matches(':target')&&n===document.activeElement),true);
  await closed(f,mark);
  await activate(f,'#hf-production-locator','hf-production-locator',dest);
  await p.waitForFunction(()=>document.activeElement.id==='hf-production-door');
  A.equal(await p.locator('#odh-open').evaluate(n=>n.matches(':target')&&n.querySelector('summary')===document.activeElement),true);
  await closed(f,mark);
  const assets=await firstDoor(f,mark,first.locked);
  await p.evaluate(()=>{location.hash='odh-send-patch-open';});await goto(p,room+'#odh-send-patch-open');await frames(p);
  A.ok(await p.locator('#odh-send-patch-open').isHidden());A.deepEqual(lazy(f,mark),assets);zero(f);
  return {mode:f.mode,width:f.width,crafted:hashes.length+1,staticLocators:2,assets,unlockedLater:0};
 }finally{await ctx.close();}
}
(async()=>{
 const {srv,origin}=await serve();let b;
 try{
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const out={engine,version:b.version(),serve:process.env.QA_STATIC_DIR?'static':'source',academy:[],atlas:[],boundaries:[],physicalDeviceVerified:false};
  for(const opts of [{width:264,mode:'keyboard'},{width:320,mode:'touch'}]){
   for(const [k,job] of [['academy',academy],['atlas',campus],['boundaries',boundaries]]){
    try{out[k].push(await job(b,origin,opts));}
    catch(e){e.message=k+'/'+opts.mode+': '+e.message;throw e;}
   }
  }
  console.log(JSON.stringify(out));
 }finally{try{await b?.close();}finally{await new Promise(r=>srv.close(r));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
