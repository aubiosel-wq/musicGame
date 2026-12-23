'use strict';
// M455: independent query/route vectors, real browser input and native Back.
// Local synthetic cases only: no IME/device/DAW or learning-outcome claim.
const A=require('node:assert/strict'),pw=require('playwright');
const {createServer}=require('node:http'),{realpath,readFile}=require('node:fs/promises'),path=require('node:path');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const root=path.resolve(process.env.QA_STATIC_DIR||path.resolve(__dirname,'..'));
const port=Number(process.env.QA_PORT||0),h=650;
A.ok(['chromium','webkit'].includes(engine));
A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
const roomId='s06-production-handoff', title='原创制作三站', option='MIDI 与采样双时钟台';
const room='/'+roomId+'.html', atlas='/learning-atlas.html', school='/index.html#campaign', dest=room+'#odh-open';
const schoolQuery='#academy-study-filter-query',search='#atlas-search';
const atlasResult='#atlas-search-results a[data-open]',schoolResult='#field-study-nav a[data-study-id]:not([hidden])';
const schoolHref=schoolResult+'[data-study-id="'+roomId+'"]';
const preview='#atlas-search-results button[data-search-preview][data-preview="'+roomId+'"]';
const locator='#atlas-attached-list a[data-atlas-attachment="odh-open"]',summary='#odh-open > summary';
const steps=['加录交班台','推子前后派送台','同原点分轨交班台'];
const branch='#hf-production-dual-clock', gate='#odh-dual-clock-open', panel='#odh-dual-clock-panel';
const exact=[option,'MIDI与采样双时钟台','双时钟交班台','MIDI 與採樣雙時鐘台',
 'midi audio dual clock','midi sample dual clock','dual clock handoff','  ＭＩＤＩ　ＡＵＤＩＯ－ＤＵＡＬ　ＣＬＯＣＫ  '];
const controls=[
 ['production',[roomId],null],
 ['交班',['archive-revision-dispatch',roomId],null],
 ['MIDI',['interpretation-studio','keyboard-voicelab'],null],
 ['phrase overlap',['cadence-workshop'],'乐句共享接点台'],
 ...['PPQ','audio','双时钟','midi audio','dual clock','midi sample dual clock extra','双时钟交班台 讨论'].map(q=>[q,[],null]),
];
const overdub=['overdub-handoff-audio.js','overdub-handoff-game.js','overdub-handoff-model.js','overdub-handoff-view.js','overdub-handoff.css'].sort();
const dual=['dual-clock-model.js','dual-clock-view.css','dual-clock-view.js'].sort();
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const active=(p,s)=>p.evaluate(s=>!!document.activeElement?.matches(s),s);
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const goto=(p,s)=>p.waitForURL(u=>u.pathname+u.search+u.hash===s);
const probePrefix='__m455__';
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
 const q=window.__m455={id:crypto.randomUUID(),shows:[],inputs:[]};
 const trace=(kind,record)=>console.debug(prefix+JSON.stringify({kind,...record}));
 const identify=n=>n?.dataset?.atlasAttachment||n?.dataset?.preview||n?.dataset?.studyId||n?.dataset?.action||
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
  reducedMotion:'reduce',forcedColors:touch?'none':'active',serviceWorkers:'block',acceptDownloads:false});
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
 A.deepEqual(await p.evaluate(()=>__m455.inputs.at(-1)),[s.slice(1),v,true]);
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
 id:__m455.id,show:__m455.shows.at(-1),history:history.length,state:history.state,
 href:location.pathname+location.search+location.hash,focus:document.activeElement?.dataset?.atlasAttachment||document.activeElement?.dataset?.studyId||
  document.activeElement?.id||document.activeElement?.tagName,
 records:[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])),
 layout:[innerWidth,document.documentElement.scrollWidth,document.documentElement.scrollLeft],
}));
function zero(f){A.deepEqual(f.errors,[]);A.deepEqual(f.media,[]);A.deepEqual(f.downloads,[]);
 A.deepEqual(f.trace.filter(x=>!['click','touchstart'].includes(x.kind)),[]);}
function layout(s,w){A.deepEqual(s.layout,[w,w,0]);A.deepEqual(s.records,[[],[]]);}
const lazy=(f,mark=0)=>[...new Set(f.requests.slice(mark).map(p=>p.split('/').at(-1))
 .filter(n=>/^(?:overdub-handoff|send-patch|mix-exchange|dual-clock)/.test(n)))].sort();
async function witness(p,which,expected,caption){
 const isAtlas=which==='atlas';
 const shapes=await p.locator(isAtlas?atlasResult:schoolResult).evaluateAll((a,t)=>a.filter(n=>n.getClientRects().length).map(n=>{
  const label=t?n.closest('li').querySelector('[data-atlas-elective]:not([hidden])'):n.querySelector('[data-study-elective]:not([hidden])');
  return {id:n.dataset.open||n.dataset.studyId,path:new URL(n.href).pathname,text:label?.getClientRects().length?label.textContent.trim():null,
   described:t&&label?.id?n.closest('li').querySelector('button[data-search-preview]').getAttribute('aria-describedby')===label.id:null};
 }),isAtlas);
 A.deepEqual(shapes.map(s=>[s.id,s.path]),expected.map(id=>[id,'/'+id+'.html']));
 if(caption)A.equal(shapes.length,1);
 for(const s of shapes){
  if(caption){
   A.equal(s.text,'室内选练：'+caption+(isAtlas?' · 预览场景可定位入口。':''),JSON.stringify(s));
   if(isAtlas)A.equal(s.described,true);
  }else A.equal(s.text,null,'ordinary query acquired an elective caption');
 }
 if(!expected.length)A.match(await p.locator(isAtlas?'#atlas-search-help':'#academy-study-filter-status').textContent(),isAtlas?/没有匹配/:/No field studies found/);
}
async function inventory(p,which){
 const q=which==='atlas'?search:schoolQuery;
 // All of these edits target the *same* Academy row. A hidden cached caption
 // or stale aria-describedby must not survive the old/new/broad sequence.
 const old='aligned stem delivery';
 await type(p,q,old);await witness(p,which,[roomId],title);
 await type(p,q,option);await witness(p,which,[roomId],option);
 await type(p,q,old);await witness(p,which,[roomId],title);
 await type(p,q,'production');await witness(p,which,[roomId],null);
 for(const term of exact){await type(p,q,term);await witness(p,which,[roomId],option);}
 for(const [term,ids,caption] of controls){await type(p,q,term);await witness(p,which,ids,caption);}
 return {exact:exact.length,ordinary:controls.length,captionTransitions:4};
}
async function route(f,mark,{closed=true}={}){
 const p=f.p;
 await p.waitForFunction(()=>document.querySelector('#hf-B')?.options.length>1);await frames(p);
 A.equal(await p.locator('h1').textContent(),'锁画交班台');
 A.equal(await p.locator('#hf-production-title').textContent(),title);
 const v=await p.locator(branch).evaluate(e=>{
  const steps=document.querySelector('#hf-production-steps');
  const loc=document.querySelector('#hf-production-locator'),skip=document.querySelector('.hf-skip');
  const bounds=e.getBoundingClientRect(),button=loc.getBoundingClientRect();
  return {
   tag:e.tagName,label:e.getAttribute('aria-labelledby'),heading:e.querySelector('#hf-production-dual-clock-title')?.textContent,
   text:e.textContent,listed:steps.contains(e),wrapped:steps.parentElement.contains(e),
   interactive:e.querySelectorAll('a,button,input,select,textarea,[tabindex],[role=button]').length,
   rows:[...steps.querySelectorAll(':scope > li')].map(n=>[n.dataset.productionStep,n.querySelector('h3')?.textContent,n.querySelectorAll('a,button').length]),
   box:[bounds.x,bounds.right,bounds.width,bounds.height],
   locator:[loc.getAttribute('href'),button.width,button.height],
   skipHidden:!skip||document.activeElement===skip||skip.getBoundingClientRect().bottom<=.5,
   forced:matchMedia('(forced-colors: active)').matches,
  };
 });
 A.deepEqual([v.tag,v.label,v.heading,v.listed,v.wrapped,v.interactive],
  ['ASIDE','hf-production-dual-clock-title',option,false,true,0]);
 A.deepEqual(v.rows,steps.map((s,i)=>[String(i+1),s,0]));
 A.match(v.text,/选练|可选|支线/);A.match(v.text,/交班/);
 A.doesNotMatch(v.text,/第 ?4 ?站|第四站|必须先完成分轨|[+]960|−720|500,000|600,000/);
 A.ok(v.box[0]>=-.5&&v.box[1]<=f.width+.5&&v.box[2]>0&&v.box[3]>0,JSON.stringify(v.box));
 A.equal(v.locator[0],'#odh-open');A.ok(v.locator[1]>=43.99&&v.locator[2]>=43.99,JSON.stringify(v.locator));
 A.equal(v.forced,f.mode==='keyboard');A.equal(v.skipHidden,true);
 if(closed){
  A.equal(await p.locator('#odh-open').evaluate(e=>e.open),false,'locating cannot open the workshop');
  A.equal(await p.locator('#odh-host').evaluate(e=>e.childElementCount),0);
  A.equal(await p.locator(gate+','+panel+',#odh-send-patch-open,#sdp-mix-exchange-open,#mxe-download').count(),0);
  A.deepEqual(lazy(f,mark),[],'finding a route loaded gated workshop modules');
 }
 const s=await snapshot(p);layout(s,f.width);
 return {s,rows:v.rows.map(x=>x[1]),branch:[v.heading,v.box[2],v.box[3]],locator:v.locator.slice(1),forced:v.forced};
}
async function firstDoor(f,mark){
 const p=f.p;
 await activate(f,summary,'odh-summary');
 await p.locator('#odh-case').waitFor();
 A.equal(await p.locator('#odh-open').evaluate(e=>e.open),true);
 for(const s of [gate,panel,'#odh-send-patch-open'])A.equal(await p.locator(s).isHidden(),true);
 A.equal(await p.locator('#sdp-mix-exchange-open,#mxe-download').count(),0);
 if(f.mode==='keyboard')A.ok(await p.locator('#odh-fallback').isVisible(),'noCanvas event reading unavailable');
 A.deepEqual(lazy(f,mark),overdub,'opening M441 must not open either continuation');
 layout(await snapshot(p),f.width);
}
async function pick(p,id,value){
 const n=p.locator('#odh-'+id),wanted=String(value);
 const [from,to]=await n.evaluate((e,v)=>[e.selectedIndex,[...e.options].findIndex(o=>o.value===v)],wanted);
 A.ok(from>=0&&to>=0,'missing authored select value '+id+' '+wanted);
 for(let i=0;i<Math.abs(from-to);i++)await n.press(to>from?'ArrowDown':'ArrowUp');
 A.equal(await n.inputValue(),wanted);
}
async function press(f,s){
 const n=f.p.locator(s),mark=f.trace.length;
 A.ok(await n.isVisible(),'cannot operate a hidden control: '+s);
 if(f.mode==='touch'){
  const box=await n.boundingBox();A.ok(box&&box.width>=43.99&&box.height>=43.99,'undersized target '+s+' '+JSON.stringify(box));
  await n.tap();
 }else await n.press('Enter');
 await frames(f.p);
 const seen=f.trace.slice(mark);
 A.ok(seen.some(e=>e.kind==='click'&&e.trusted&&(f.mode==='touch'||e.key)),s+' missing native click '+JSON.stringify(seen));
 if(f.mode==='touch')A.ok(seen.some(e=>e.kind==='touchstart'&&e.trusted),s+' missing touch');
}
async function examine(f,revision){
 const p=f.p;
 await pick(p,'version',revision);await pick(p,'offset',960);await pick(p,'bundle','both');await pick(p,'rights','handoff');
 if(await p.locator('#odh-read-a').isHidden())await press(f,'#odh-mode-silent');
 for(const s of ['#odh-read-a','#odh-read-b'])await press(f,s);
}
async function siblingRoute(f,mark){
 const p=f.p;
 await firstDoor(f,mark);
 await examine(f,'r1');await press(f,'#odh-check');
 A.equal(await p.locator('#odh-result').getAttribute('data-outcome'),'revise');
 A.equal(await p.locator('#odh-receipt').inputValue(),'');
 A.ok(await p.locator(gate).isHidden());
 A.deepEqual(lazy(f,mark),overdub);

 await examine(f,'r2');
 await p.locator('#odh-check').evaluate(e=>e.click());await frames(p);
 A.ok(await p.locator(gate).isHidden(),'synthetic check issued a real lease');
 A.deepEqual(lazy(f,mark),overdub);
 await press(f,'#odh-check');
 A.equal(await p.locator('#odh-result').getAttribute('data-outcome'),'pass');
 const receipt=await p.locator('#odh-receipt').inputValue(), data=JSON.parse(receipt);
 A.deepEqual([data.caseId,data.method],['guide','event-reading']);
 A.ok(await p.locator(gate).isEnabled()&&await p.locator(gate).isVisible());
 A.ok(await p.locator('#odh-send-patch-open').isEnabled()&&await p.locator('#odh-send-patch-open').isVisible());
 A.deepEqual(lazy(f,mark),overdub,'a valid receipt must not launch a continuation automatically');

 await p.locator(gate).evaluate(e=>e.click());await frames(p);
 A.ok(await p.locator(panel).isHidden(),'synthetic open entered the room');
 A.deepEqual(lazy(f,mark),overdub);
 await press(f,gate);
 await p.locator(panel+' .odc-station').first().waitFor({state:'visible'});
 A.equal(await p.locator(panel).getAttribute('data-odc-case'),'guide');
 A.ok(await p.locator(panel+' .odc-receipt').isHidden(),'locating the branch awarded a result');
 A.deepEqual(lazy(f,mark),[...overdub,...dual].sort());
 A.equal(await p.locator('#odh-receipt').inputValue(),receipt);

 await press(f,'#odh-send-patch-open');
 await p.locator('#sdp-route-pre').waitFor({state:'visible'});
 A.ok(await p.locator(panel).isHidden(),'parallel branch not closed on choosing the three-station route');
 await press(f,gate);
 await p.locator(panel+' .odc-station').first().waitFor({state:'visible'});
 A.equal(await p.locator('#sdp-route-pre').count(),0,'three-station continuation survived sibling switch');
 A.equal(await p.locator('#odh-receipt').inputValue(),receipt);
 await press(f,panel+' .odc-close');
 A.ok(await p.locator(panel).isHidden());
 A.ok(await active(p,gate),'closing the branch did not restore its in-room focus');
 await pick(p,'version','r1');await pick(p,'version','r2');
 A.ok(await p.locator(gate).isHidden(),'revising and restoring prior input resurrected its prior lease');
 A.equal(await p.locator('#sdp-mix-exchange-open,#mxe-download').count(),0);
 layout(await snapshot(p),f.width);
 return {syntheticCheckRejected:true,syntheticOpenRejected:true,originalReceiptPreserved:true,
  siblingsExclusive:true,editedLeaseRevoked:true,closedFocus:true,assets:lazy(f,mark)};
}
function backMode(before,back){
 A.ok(back.show?.trusted,'missing real pageshow after Back');
 if(back.show.persisted){A.equal(back.id,before.id);return 'bfcache';}
 A.equal(back.show.type,'back_forward');A.notEqual(back.id,before.id);
 return 'cold';
}
async function ring(f,s){
 await f.p.waitForFunction(sel=>document.activeElement?.matches(sel),s);
 const box=await f.p.locator(s).evaluate(n=>{
  const b=n.getBoundingClientRect(),style=getComputedStyle(n);
  return {size:[b.width,b.height],inside:n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),
   focusVisible:n.matches(':focus-visible'),outline:style.outlineStyle==='none'?0:parseFloat(style.outlineWidth)};
 });
 A.ok(box.inside&&box.size[0]>=43.99&&box.size[1]>=43.99,JSON.stringify(box));
 if(f.mode==='keyboard')A.ok(box.focusVisible&&box.outline>=2,JSON.stringify(box));
 return box;
}
async function academy(b,origin,opts){
 const f=await fresh(b,origin,opts),{p,ctx}=f;
 try{
  A.equal((await p.goto(origin+school)).status(),200);await frames(p);
  await activate(f,'[data-action="nav-toggle"]','nav-toggle');
  await focusInput(f,schoolQuery);const inv=await inventory(p,'school');
  const term=f.mode==='keyboard'?option:'midi sample dual clock',districts='#academy-study-filter-district';
  await type(p,schoolQuery,term);
  await p.locator(districts).selectOption('field');await witness(p,'school',[roomId],option);
  await p.locator(districts).selectOption('culture');await witness(p,'school',[],null);
  await p.locator(districts).selectOption('field');await witness(p,'school',[roomId],option);
  if(f.mode==='keyboard'){
   if(!await active(p,schoolQuery))await tab(p,schoolQuery,{reverse:true});
   await p.keyboard.press('Enter');await ring(f,schoolHref);
  }
  const before=await snapshot(p),mark=f.requests.length;
  await activate(f,schoolHref,roomId,room);
  const arrival=await route(f,mark);A.equal(arrival.s.history,before.history+1);
  await activate(f,'#hf-production-jump','hf-production-jump',room+'#hf-production-route');
  await route(f,mark);
  await activate(f,'#hf-production-locator','hf-production-locator',dest);
  await ring(f,summary);await route(f,mark);
  // Return through the two same-document hashes, then the original Academy row.
  for(const url of [room+'#hf-production-route',room,school]){
   await p.goBack({waitUntil:'load'});await goto(p,url);
  }
  const returnRing=await ring(f,schoolHref);
  A.equal(await p.locator(schoolQuery).inputValue(),term);
  A.equal(await p.locator(districts).inputValue(),'field');await witness(p,'school',[roomId],option);
  const back=await snapshot(p);layout(back,f.width);zero(f);
  return {mode:f.mode,width:f.width,...inv,term,closed:true,sameDoorHash:true,focus:back.focus,
   history:backMode(before,back),show:back.show,returnRing,branch:arrival.branch,documents:f.docs};
 }finally{await ctx.close();}
}
async function campus(b,origin,opts){
 const f=await fresh(b,origin,opts),{p,ctx}=f;
 try{
  A.equal((await p.goto(origin+atlas)).status(),200);
  await p.locator('#atlas-room').waitFor();
  if(f.mode==='keyboard')await p.locator('.atlas-fallback').waitFor();
  A.equal(await p.locator('#atlas-count').textContent(),'216 个已登记场景');
  await focusInput(f,search);const inv=await inventory(p,'atlas');
  const term=f.mode==='keyboard'?'双时钟交班台':'ＭＩＤＩ　ＡＵＤＩＯ　ＤＵＡＬ　ＣＬＯＣＫ';
  await type(p,search,term);await witness(p,'atlas',[roomId],option);
  await activate(f,preview,roomId);
  const a=p.locator(locator);await a.waitFor();
  A.equal(await p.locator('#atlas-jump').inputValue(),roomId);
  A.equal(await p.locator('#atlas-attached-list a[data-atlas-attachment]').count(),1);
  A.equal(await a.getAttribute('href'),dest);
  A.equal(await a.getAttribute('data-open'),null);A.equal(await a.getAttribute('data-atlas-open-direct'),null);
  A.equal(await a.locator('..').locator('h4').textContent(),title);
  A.match(await a.locator('..').locator('p').textContent(),/双时钟/);
  const before=await snapshot(p),mark=f.requests.length;
  await activate(f,locator,'odh-open',dest);
  const arrival=await route(f,mark);await ring(f,summary);
  A.ok(await p.locator('#odh-open').evaluate(n=>n.matches(':target')));
  A.equal(arrival.s.history,before.history+1);
  const lesson=await siblingRoute(f,mark);
  await p.goBack({waitUntil:'load'});await goto(p,atlas+'#'+roomId);
  const returnRing=await ring(f,locator);
  const back=await snapshot(p);layout(back,f.width);
  A.equal(back.history,arrival.s.history);A.equal(await p.locator(search).inputValue(),term);
  A.equal(await p.locator('#atlas-jump').inputValue(),roomId);
  A.equal(await p.locator('#atlas-count').textContent(),'216 个已登记场景');
  A.deepEqual([back.state?.overtoneAtlasSearchReturn?.focus,back.state?.overtoneAtlasSearchReturn?.launcher,back.state?.overtoneAtlasSearchReturn?.query],
   ['practice-link','odh-open',term]);
  await witness(p,'atlas',[roomId],option);zero(f);
  return {mode:f.mode,width:f.width,...inv,term,closed:true,focus:back.focus,history:backMode(before,back),show:back.show,
   returnRing,branch:arrival.branch,documents:f.docs,lesson};
 }finally{await ctx.close();}
}
async function boundaries(b,origin,opts){
 const f=await fresh(b,origin,opts),{p,ctx}=f;
 try{
  const hashes=['#odh-dual-clock-open','#odh-dual-clock-panel','#hf-production-dual-clock'];
  for(const [i,h] of hashes.entries()){
   const mark=f.requests.length;
   A.equal((await p.goto(origin+room+'?return-practice=odh-open&probe='+i+h)).status(),200);
   await route(f,mark);
  }
  zero(f);return {mode:f.mode,width:f.width,crafted:hashes.length,opened:0};
 }finally{await ctx.close();}
}
(async()=>{
 const {srv,origin}=await serve();let b;
 try{
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const out={engine,version:b.version(),serve:process.env.QA_STATIC_DIR?'static':'source',academy:[],atlas:[],boundaries:[],
   audioStarts:0,storageWrites:0,downloads:0,physicalDeviceVerified:false,academicAcceptance:false};
  for(const opts of [{width:264,mode:'keyboard'},{width:320,mode:'touch'}]){
   for(const [k,job] of [['academy',academy],['atlas',campus],['boundaries',boundaries]]){
    try{out[k].push(await job(b,origin,opts));}
    catch(e){e.message=k+'/'+opts.mode+': '+e.message;throw e;}
   }
  }
  console.log(JSON.stringify(out));
 }finally{try{await b?.close();}finally{await new Promise(r=>srv.close(r));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
