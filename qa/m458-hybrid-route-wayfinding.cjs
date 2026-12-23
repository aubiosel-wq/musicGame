'use strict';
// M458: frozen search/signpost vectors plus native Back and one complete
// trusted in-memory production route per viewport. M457 separately verifies
// every decoded payload; this fixture makes no physical-device/teaching claim.
const A=require('node:assert/strict'),pw=require('playwright');
const {createServer}=require('node:http'),{realpath,readFile}=require('node:fs/promises'),path=require('node:path');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const root=path.resolve(process.env.QA_STATIC_DIR||path.resolve(__dirname,'..'));
const port=Number(process.env.QA_PORT||0),h=650;
A.ok(['chromium','webkit'].includes(engine));
A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
const roomId='s06-production-handoff', title='原创制作三站', option='MIDI 与采样双时钟台';
const packageTitle='MIDI＋PCM 同源交班包', receiveTitle='同源交班包收件核验';
const room='/'+roomId+'.html', atlas='/learning-atlas.html', school='/index.html#campaign', dest=room+'#odh-open';
const schoolQuery='#academy-study-filter-query',search='#atlas-search';
const atlasResult='#atlas-search-results a[data-open]',schoolResult='#field-study-nav a[data-study-id]:not([hidden])';
const schoolHref=schoolResult+'[data-study-id="'+roomId+'"]';
const preview='#atlas-search-results button[data-search-preview][data-preview="'+roomId+'"]';
const locator='#atlas-attached-list a[data-atlas-attachment="odh-open"]',summary='#odh-open > summary';
const steps=['加录交班台','推子前后派送台','同原点分轨交班台'];
const branch='#hf-production-dual-clock', gate='#odh-dual-clock-open', panel='#odh-dual-clock-panel';
const aliases=[
 [packageTitle,[packageTitle,'MIDI+PCM 同源交班包','MIDI+PCM同源交班包','MIDI 与 PCM 同源交班包',
  '同源 MIDI＋PCM 交班台','midi pcm hybrid delivery','hybrid midi pcm handoff']],
 [receiveTitle,[receiveTitle,'交班包收件核验','hybrid receiving desk','hybrid package receiving']],
 [option,[option,'双时钟交班台','midi audio dual clock']],
 [title,['aligned stem delivery','原创制作三站']],
];
const controls=[
 ['production',[roomId],null],
 ['交班',['archive-revision-dispatch',roomId],null],
 ['MIDI',['interpretation-studio','keyboard-voicelab'],null],
 ['phrase overlap',['cadence-workshop'],'乐句共享接点台'],
 ...['PCM','R2','ZIP','接收','同源','交班包','收件核验','同源交班包收件核验 示例',
  'midi pcm hybrid delivery extras','dual clock','hybrid receiving'].map(q=>[q,[],null]),
];
const overdub=['overdub-handoff-audio.js','overdub-handoff-game.js','overdub-handoff-model.js','overdub-handoff-view.js','overdub-handoff.css'].sort();
const dual=['dual-clock-model.js','dual-clock-view.css','dual-clock-view.js'].sort();
const pack=['hybrid-delivery-model.js','hybrid-delivery-view.css','hybrid-delivery-view.js'].sort();
const recv=['hybrid-receiving-model.js','hybrid-receiving-view.css','hybrid-receiving-view.js'].sort();
const packGate='#odc-hybrid-delivery-open',packPanel='#odc-hybrid-delivery-panel';
const recvGate='#hbd-hybrid-receiving-open',recvPanel='#hbd-hybrid-receiving-panel';
const allPanels=gate+','+panel+','+packGate+','+packPanel+','+recvGate+','+recvPanel;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const active=(p,s)=>p.evaluate(s=>!!document.activeElement?.matches(s),s);
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const goto=(p,s)=>p.waitForURL(u=>u.pathname+u.search+u.hash===s);
const probePrefix='__m458__';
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
 const q=window.__m458={id:crypto.randomUUID(),shows:[],inputs:[]};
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
 const originalFetch=globalThis.fetch;
 globalThis.fetch=function(...args){trace('fetch',{url:String(args[0]?.url??args[0])});return originalFetch.apply(this,args);};
 for(const key of ['Worker','SharedWorker','WebSocket','EventSource','XMLHttpRequest','FileReader']){
  const C=globalThis[key];if(typeof C==='function')globalThis[key]=new Proxy(C,{
   construct(t,args){trace('transport',{name:key});return Reflect.construct(t,args);}
  });
 }
 if(navigator.sendBeacon){
  const send=navigator.sendBeacon;navigator.sendBeacon=function(...args){trace('transport',{name:'sendBeacon'});return send.apply(this,args);};
 }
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
 A.deepEqual(await p.evaluate(()=>__m458.inputs.at(-1)),[s.slice(1),v,true]);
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
 id:__m458.id,show:__m458.shows.at(-1),history:history.length,state:history.state,
 href:location.pathname+location.search+location.hash,focus:document.activeElement?.dataset?.atlasAttachment||document.activeElement?.dataset?.studyId||
  document.activeElement?.id||document.activeElement?.tagName,
 records:[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])),
 layout:[innerWidth,document.documentElement.scrollWidth,document.documentElement.scrollLeft],
}));
function zero(f){A.deepEqual(f.errors,[]);A.deepEqual(f.media,[]);A.deepEqual(f.downloads,[]);
 A.deepEqual(f.trace.filter(x=>!['click','touchstart'].includes(x.kind)),[]);}
function layout(s,w){A.deepEqual(s.layout,[w,w,0]);A.deepEqual(s.records,[[],[]]);}
const lazy=(f,mark=0)=>[...new Set(f.requests.slice(mark).map(p=>p.split('/').at(-1))
 .filter(n=>/^(?:overdub-handoff|send-patch|mix-exchange|dual-clock|hybrid-delivery|hybrid-receiving)/.test(n)))].sort();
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
 // Exercise the same result repeatedly: same room with different label,
 // unrelated caption, ordinary matches, empty results, and back again.
 const transitions=[
  ['aligned stem delivery',title],[option,option],[packageTitle,packageTitle],
  [receiveTitle,receiveTitle],[packageTitle,packageTitle],[receiveTitle,receiveTitle],
  ['production',null],[option,option],['原创制作三站',title],
 ];
 for(const [term,caption] of transitions){await type(p,q,term);await witness(p,which,[roomId],caption);}
 for(const [caption,terms] of aliases){
  for(const term of terms){await type(p,q,term);await witness(p,which,[roomId],caption);}
 }
 for(const [term,ids,caption] of controls){await type(p,q,term);await witness(p,which,ids,caption);}
 return {exact:aliases.reduce((n,[,terms])=>n+terms.length,0),ordinary:controls.length,captionTransitions:transitions.length};
}
async function route(f,mark,{closed=true}={}){
 const p=f.p;
 await p.waitForFunction(()=>document.querySelector('#hf-B')?.options.length>1);await frames(p);
 A.equal(await p.locator('h1').textContent(),'锁画交班台');
 A.equal(await p.locator('#hf-production-title').textContent(),title);
 const v=await p.locator(branch).evaluate(e=>{
  const steps=document.querySelector('#hf-production-steps');
  const loc=document.querySelector('#hf-production-locator'),skip=document.querySelector('.hf-skip');
  const rail=e.querySelector('#hf-hybrid-route'),seq=e.querySelector('#hf-hybrid-sequence');
  const bounds=e.getBoundingClientRect(),button=loc.getBoundingClientRect();
  const bbox=n=>{const b=n.getBoundingClientRect();return [b.x,b.right,b.top,b.bottom,b.width,b.height];};
  return {
   tag:e.tagName,label:e.getAttribute('aria-labelledby'),heading:e.querySelector('#hf-production-dual-clock-title')?.textContent,
   text:e.textContent,listed:steps.contains(e),wrapped:steps.parentElement.contains(e),
   interactive:e.querySelectorAll('a,button,input,select,textarea,[tabindex],[role=button]').length,
   rows:[...steps.querySelectorAll(':scope > li')].map(n=>[n.dataset.productionStep,n.querySelector('h3')?.textContent,n.querySelectorAll('a,button').length]),
   railTag:rail?.tagName,rail:rail&&bbox(rail),seq:seq?.textContent,
   branchRows:[...(rail?.querySelectorAll(':scope > li')??[])].map(n=>[n.dataset.hybridStep,n.querySelector('h4')?.textContent,bbox(n)]),
   publicLinks:[...document.querySelectorAll('a[href*="hybrid-route"],a[href*="hybrid-delivery"],a[href*="hybrid-receiving"]')].map(n=>n.getAttribute('href')),
   box:[bounds.x,bounds.right,bounds.width,bounds.height],
   locator:[loc.getAttribute('href'),button.width,button.height],
   skipHidden:!skip||document.activeElement===skip||skip.getBoundingClientRect().bottom<=.5,
   forced:matchMedia('(forced-colors: active)').matches,
  };
 });
 A.deepEqual([v.tag,v.label,v.heading,v.listed,v.wrapped,v.interactive],
  ['ASIDE','hf-production-dual-clock-title',option,false,true,0]);
 A.deepEqual(v.rows,steps.map((s,i)=>[String(i+1),s,0]));
 A.equal(v.railTag,'OL');A.deepEqual(v.publicLinks,[]);
 A.deepEqual(v.branchRows.map(r=>r.slice(0,2)),[option,packageTitle,receiveTitle].map((s,i)=>[String(i+1),s]));
 A.match(v.seq,/下载/);A.match(v.seq,/不必|不用|无需|不要求|不需要|可选/);
 for(const box of [v.rail,...v.branchRows.map(r=>r[2])]){
  A.ok(box[0]>=-.5&&box[1]<=f.width+.5&&box[4]>0&&box[5]>0,JSON.stringify({width:f.width,box}));
 }
 for(let i=0;i<v.branchRows.length;i++)for(let j=0;j<i;j++){
  const a=v.branchRows[i][2],b=v.branchRows[j][2];
  A.ok(Math.min(a[1],b[1])-Math.max(a[0],b[0])<=.5||Math.min(a[3],b[3])-Math.max(a[2],b[2])<=.5,'overlapping stations');
 }
 A.match(v.text,/选练|可选|支线/);A.match(v.text,/交班/);
 A.doesNotMatch(v.text,/第 ?4 ?站|第四站|必须先完成分轨|[+]960|−720|500,000|600,000/);
 A.ok(v.box[0]>=-.5&&v.box[1]<=f.width+.5&&v.box[2]>0&&v.box[3]>0,JSON.stringify(v.box));
 A.equal(v.locator[0],'#odh-open');A.ok(v.locator[1]>=43.99&&v.locator[2]>=43.99,JSON.stringify(v.locator));
 A.equal(v.forced,f.mode==='keyboard');A.equal(v.skipHidden,true);
 if(closed){
  A.equal(await p.locator('#odh-open').evaluate(e=>e.open),false,'locating cannot open the workshop');
  A.equal(await p.locator('#odh-host').evaluate(e=>e.childElementCount),0);
  A.equal(await p.locator(allPanels+',#odh-send-patch-open,#sdp-mix-exchange-open,#mxe-download').count(),0);
  A.deepEqual(lazy(f,mark),[],'finding a route loaded gated workshop modules');
 }
 const s=await snapshot(p);layout(s,f.width);
 return {s,rows:v.rows.map(x=>x[1]),branch:{heading:v.heading,rows:v.branchRows.map(r=>r[1]),size:v.box.slice(2)},locator:v.locator.slice(1),forced:v.forced};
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
const inputAt=(container,prefix,kind,field)=>container+' .'+prefix+'-'+kind+'[data-'+prefix+'-field="'+field+'"]';
const valueAttr=(prefix,v)=>'[data-'+prefix+'-value="'+v+'"]';
async function write(f,container,prefix,field,v){
 const at=kind=>inputAt(container,prefix,kind,field);
 await press(f,at('station'));
 await press(f,at('option')+valueAttr(prefix,v));
 await press(f,at('write'));
 A.equal(await f.p.locator(at('current')).getAttribute('data-'+prefix+'-value'),v);
}
async function hybridRoute(f,mark){
 const p=f.p;
 await firstDoor(f,mark);
 await examine(f,'r2');
 await p.locator('#odh-check').evaluate(e=>e.click());await frames(p);
 A.ok(await p.locator(gate).isHidden(),'synthetic M441 check issued a lease');
 await press(f,'#odh-check');
 A.equal(await p.locator('#odh-result').getAttribute('data-outcome'),'pass');
 const receipt=await p.locator('#odh-receipt').inputValue(), proof=JSON.parse(receipt);
 A.deepEqual([proof.caseId,proof.method],['guide','event-reading']);
 A.ok(await p.locator('#odh-send-patch-open').isVisible(),'original route missing');
 A.deepEqual(lazy(f,mark),overdub,'M441 pass preloaded continuations');
 await press(f,gate);
 await p.locator(panel+' .odc-station').first().waitFor();
 A.equal(await p.locator('#sdp-route-pre,#sdp-mix-exchange-open,#mxe-download').count(),0,'M442/443 are not prerequisites');
 A.ok(await p.locator(packGate).isHidden());
 A.deepEqual(lazy(f,mark),[...overdub,...dual].sort());
 for(const [field,value] of [['tempo','500000'],['division','480'],['take','preserve']]){
  await write(f,panel,'odc',field,value);
 }
 await press(f,panel+' .odc-check');
 A.equal(await p.locator(panel+' .odc-receipt').getAttribute('data-odc-outcome'),'pass');
 A.ok(await p.locator(packGate).isVisible());A.ok(await p.locator(packPanel).isHidden());
 A.deepEqual(lazy(f,mark),[...overdub,...dual].sort(),'clock pass preloaded delivery');
 await press(f,packGate);
 await p.locator(packPanel+' .hbd-station').first().waitFor();
 A.deepEqual(lazy(f,mark),[...overdub,...dual,...pack].sort());
 A.ok(await p.locator(recvGate).isHidden());
 const grade=packPanel+' .hbd-check',result=packPanel+' .hbd-result',download=packPanel+' .hbd-download';
 const packageField=(field,v)=>write(f,packPanel,'hbd',field,v);
 await packageField('midiEnd','last-note');await packageField('audioOrigin','session-zero');
 await press(f,grade);
 A.equal(await p.locator(result).getAttribute('data-hbd-outcome'),'retry');
 A.ok(await p.locator(recvGate).isHidden()&&await p.locator(recvGate).isDisabled());
 // A genuinely trusted click on a forged public state is not a trusted
 // grade. UI markup never substitutes for the private current lease.
 await p.locator(recvGate).evaluate(e=>{e.hidden=false;e.disabled=false;e.closest('.hbd-result').dataset.hbdOutcome='pass';});
 await press(f,recvGate);
 A.ok(await p.locator(recvPanel).isHidden(),'forged M456 pass mounted receiving');
 await packageField('midiEnd','session-end');
 await p.locator(grade).evaluate(e=>e.click());await frames(p);
 A.ok(await p.locator(recvGate).isHidden(),'synthetic M456 grade authorized receiving');
 await press(f,grade);
 A.equal(await p.locator(result).getAttribute('data-hbd-outcome'),'pass');
 A.ok(await p.locator(download).isVisible()&&await p.locator(download).isEnabled());
 A.ok(await p.locator(recvGate).isVisible()&&await p.locator(recvPanel).isHidden());
 await p.locator(recvGate).evaluate(e=>e.click());await frames(p);
 A.ok(await p.locator(recvPanel).isHidden(),'synthetic receiving opener mounted');
 A.deepEqual(lazy(f,mark),[...overdub,...dual,...pack].sort(),'receiving loaded before its trusted own opener');
 async function open(){
  await press(f,recvGate);
  await p.locator(recvPanel+' .hbr-station').first().waitFor();
  A.equal(await p.locator(recvGate).getAttribute('aria-expanded'),'true');
  A.equal(await p.evaluate(()=>document.activeElement.id),'hbr-title');
  A.equal(await p.locator(recvPanel+' input[type=file],'+recvPanel+' a[download],'+recvPanel+' audio').count(),0);
 }
 await open();
 A.deepEqual(lazy(f,mark),[...overdub,...dual,...pack,...recv].sort());
 const rg=recvPanel+' .hbr-check',rr=recvPanel+' .hbr-result';
 A.ok(await p.locator(rg).isDisabled());
 // Original A preserves both clocks, B mutates MIDI, C mutates WAV.
 const expected=[['A-midi','match'],['A-audio','match'],['B-midi','mismatch'],
  ['B-audio','match'],['C-midi','match'],['C-audio','mismatch']];
 for(const [field,value] of expected)await write(f,recvPanel,'hbr',field,value);
 await p.locator(rg).evaluate(e=>e.click());await frames(p);
 A.ok(await p.locator(rr).isHidden(),'synthetic M457 grade accepted');
 await press(f,rg);
 A.equal(await p.locator(rr).getAttribute('data-hbr-outcome'),'pass');
 const verdict=await p.locator(recvPanel+' .hbr-disposition').textContent();
 A.match(verdict,/接收：A。/);A.match(verdict,/暂缓：B、C。/);
 await press(f,recvPanel+' .hbr-close');A.ok(await active(p,recvGate));
 await open();
 A.ok(await p.locator(rg).isDisabled(),'reopening reused stale receiving answers');
 await packageField('midiEnd','last-note');await packageField('midiEnd','session-end');
 A.ok(await p.locator(recvPanel).isHidden()&&await p.locator(recvGate).isHidden(),'edit/undo resurrected the prior lease');
 await press(f,grade);A.ok(await p.locator(recvGate).isVisible()&&await p.locator(recvPanel).isHidden());
 await open();await press(f,recvPanel+' .hbr-close');
 A.equal(await p.locator('#odh-receipt').inputValue(),receipt);
 A.deepEqual(lazy(f,mark),[...overdub,...dual,...pack,...recv].sort());
 layout(await snapshot(p),f.width);
 return {trustedGrades:['M441','M454','M456','M457'],syntheticRejected:true,forgedRejected:true,
  undoRequiresRecheck:true,noDownloadPrerequisite:true,originalReceiptPreserved:true,closedFocus:true,verdict,assets:lazy(f,mark)};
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
  const term=f.mode==='keyboard'?packageTitle:'hybrid receiving desk',caption=f.mode==='keyboard'?packageTitle:receiveTitle,districts='#academy-study-filter-district';
  await type(p,schoolQuery,term);
  await p.locator(districts).selectOption('field');await witness(p,'school',[roomId],caption);
  await p.locator(districts).selectOption('culture');await witness(p,'school',[],null);
  await p.locator(districts).selectOption('field');await witness(p,'school',[roomId],caption);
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
  A.equal(await p.locator(districts).inputValue(),'field');await witness(p,'school',[roomId],caption);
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
  const term=f.mode==='keyboard'?receiveTitle:'MIDI+PCM 同源交班包',caption=f.mode==='keyboard'?receiveTitle:packageTitle;
  await type(p,search,term);await witness(p,'atlas',[roomId],caption);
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
  const lesson=await hybridRoute(f,mark);
  await p.goBack({waitUntil:'load'});await goto(p,atlas+'#'+roomId);
  const returnRing=await ring(f,locator);
  const back=await snapshot(p);layout(back,f.width);
  A.equal(back.history,arrival.s.history);A.equal(await p.locator(search).inputValue(),term);
  A.equal(await p.locator('#atlas-jump').inputValue(),roomId);
  A.equal(await p.locator('#atlas-count').textContent(),'216 个已登记场景');
  A.deepEqual([back.state?.overtoneAtlasSearchReturn?.focus,back.state?.overtoneAtlasSearchReturn?.launcher,back.state?.overtoneAtlasSearchReturn?.query],
   ['practice-link','odh-open',term]);
  await witness(p,'atlas',[roomId],caption);zero(f);
  return {mode:f.mode,width:f.width,...inv,term,closed:true,focus:back.focus,history:backMode(before,back),show:back.show,
   returnRing,branch:arrival.branch,documents:f.docs,lesson};
 }finally{await ctx.close();}
}
async function boundaries(b,origin,opts){
 const f=await fresh(b,origin,opts),{p,ctx}=f;
 try{
  const hashes=[packGate,packPanel,recvGate,recvPanel,'#hf-hybrid-route'];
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
   audioStarts:0,storageWrites:0,fileURLs:0,nonAssetNetwork:0,downloads:0,physicalDeviceVerified:false,academicAcceptance:false};
  for(const opts of [{width:264,mode:'keyboard'},{width:320,mode:'touch'}]){
   for(const [k,job] of [['academy',academy],['atlas',campus],['boundaries',boundaries]]){
    try{out[k].push(await job(b,origin,opts));}
    catch(e){e.message=k+'/'+opts.mode+': '+e.message;throw e;}
   }
  }
  console.log(JSON.stringify(out));
 }finally{try{await b?.close();}finally{await new Promise(r=>srv.close(r));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
