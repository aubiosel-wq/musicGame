'use strict';
// Witness actual native search/preview/fragment/Back operations, not injected history receipts.
const A=require('node:assert/strict'),pw=require('playwright');
const {createServer}=require('node:http'),{realpath,readFile}=require('node:fs/promises'),path=require('node:path');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const root=path.resolve(process.env.QA_STATIC_DIR||process.env.QA_M436_ROOT||path.resolve(__dirname,'..'));
const baseline=process.env.QA_M436_EXPECT_MISSING==='1';
const port=Number(process.env.QA_PORT||0);
A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
const atlas='/learning-atlas.html',height=568,memo='overtoneAtlasSearchReturn';
const search='#atlas-search',results='#atlas-search-results a[data-open]',more='#atlas-search-more';
const sel=id=>'#atlas-attached-list a[data-atlas-attachment="'+id+'"]';
const preview=id=>'#atlas-search-results button[data-search-preview][data-preview="'+id+'"]';
const destination=(room,id)=>'/'+room+'.html#'+id;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const vectors={
 old:{room:'lyric-prosody-stage',query:'English diphthong',id:'edt-entry',panel:'edt-room',summary:true,limit:6,
  rows:['lyric-prosody-stage'],siblings:['edt-entry']},
 recent:{room:'listening-experiment',query:'音乐',id:'ld-open',panel:'ld-annex',summary:true,limit:12,
  rows:['festival-workshop','showcase-journey','motif-studio','movement-percussion-handoff','adaptive-score','koto-release-studio',
   'koto-lineage-gallery','koto-practice-corridor','koto-press-studio','shakuhachi-notation-room','listening-experiment','evidence-rehearsal-desk'],
  siblings:['ld-open']},
 double:{room:'trumpet-lip-slur-atelier',query:'小号',id:'btb-open',panel:'btb-root',summary:false,limit:6,
  rows:['trumpet-lip-slur-atelier'],siblings:['btb-open','tmb-open']},
};
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const goto=(p,s)=>p.waitForURL(u=>u.pathname+u.search+u.hash===s);
const active=(p,s)=>p.evaluate(s=>!!document.activeElement?.matches(s),s);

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
  }catch{if(!res.headersSent)res.writeHead(404).end();}
 });
 await new Promise((yes,no)=>srv.once('error',no).listen(port,'127.0.0.1',yes));
 return {srv,origin:'http://127.0.0.1:'+srv.address().port};
}
function observe(prefix){
 HTMLCanvasElement.prototype.getContext=()=>null;
 const q=window.__m436={id:crypto.randomUUID(),shows:[],inputs:[]};
 const report=(kind,details)=>console.debug(prefix+JSON.stringify({kind,...details}));
 const identify=el=>el?.dataset?.atlasAttachment||el?.dataset?.preview||el?.id||el?.tagName||null;
 addEventListener('pageshow',e=>q.shows.push({trusted:e.isTrusted,persisted:e.persisted,type:performance.getEntriesByType('navigation')[0]?.type}));
 addEventListener('input',e=>{
  if(e.target.id==='atlas-search')q.inputs.push([e.target.value,e.isTrusted]);
 },true);
 addEventListener('click',e=>{
  const t=e.target.closest?.('a,button,summary');
  if(t)report('click',{target:identify(t),trusted:e.isTrusted,key:e.detail===0});
 },true);
 for(const method of ['setItem','removeItem','clear']){
  const original=Storage.prototype[method];
  Storage.prototype[method]=function(...args){
   report('write',{store:this===localStorage?'local':'session',method,key:args[0]??null});
   return original.apply(this,args);
  };
 }
 for(const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
  const C=globalThis[name];
  if(typeof C==='function')globalThis[name]=new Proxy(C,{construct(target,args){report('audio',{name});return Reflect.construct(target,args);}});
 }
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...args){report('audio',{name:'media.play'});return play.apply(this,args);};
 const devices=navigator.mediaDevices;
 if(devices?.getUserMedia){
  const get=devices.getUserMedia.bind(devices);
  devices.getUserMedia=(...args)=>{report('audio',{name:'mic'});return get(...args);};
 }
}
const prefix='__m436__';
async function fresh(b,origin,width){
 const ctx=await b.newContext({viewport:{width,height},reducedMotion:'reduce',forcedColors:'active',serviceWorkers:'block'});
 try{
  await ctx.addInitScript(observe,prefix);
  const p=await ctx.newPage(),trace=[],errors=[],media=[],docs=[];
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',msg=>{
   const line=msg.text();
   if(line.startsWith(prefix))trace.push(JSON.parse(line.slice(prefix.length)));
   else if(msg.type()==='error')errors.push(line);
  });
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  p.on('request',r=>{
   if(r.resourceType()==='media'||/\.(?:wav|mp3|flac|ogg|m4a|mp4|opus|aac)(?:\?|$)/i.test(r.url()))media.push(r.url());
   if(r.isNavigationRequest()&&r.resourceType()==='document')docs.push(new URL(r.url()).pathname);
  });
  await p.route('**/*',r=>{
   if(new URL(r.request().url()).origin===origin&&['GET','HEAD'].includes(r.request().method()))return r.continue();
   errors.push(r.request().method()+' '+r.request().url());return r.abort();
  });
  return {ctx,p,trace,errors,media,docs};
 }catch(e){await ctx.close();throw e;}
}
async function tab(p,s,limit=75,reverse=false){
 A.ok(await p.locator(s).isVisible(),'Tab target is not visible: '+s);
 for(let i=0;i<=limit;i++){
  if(await active(p,s))return i;
  if(i<limit)await p.keyboard.press(reverse?'Shift+Tab':'Tab');
 }
 throw Error('Native Tab could not reach '+s+' from '+await p.evaluate(()=>document.activeElement.outerHTML.slice(0,130)));
}
const snap=p=>p.evaluate(()=>{
 const stores=s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)]);
 const target=document.activeElement;
 return {doc:__m436.id,show:__m436.shows.at(-1),history:history.length,state:history.state,
  href:location.pathname+location.search+location.hash,query:document.querySelector('#atlas-search')?.value??null,
  room:document.querySelector('#atlas-jump')?.value??null,focus:target?.dataset?.atlasAttachment??(target?.id||target?.tagName),
  rows:[...document.querySelectorAll('#atlas-search-results a[data-open]')].map(a=>a.dataset.open),
  records:[stores(localStorage),stores(sessionStorage)], viewport:[innerWidth,document.documentElement.scrollWidth,document.documentElement.scrollLeft]};
});
async function ring(p,s){
 const r=await p.locator(s).evaluate(n=>{
  const style=getComputedStyle(n),b=n.getBoundingClientRect();
  return {focused:n===document.activeElement,native:n.matches(':focus-visible'),
   outline:style.outlineStyle==='none'?0:parseFloat(style.outlineWidth),offset:parseFloat(style.outlineOffset)||0,
   shown:n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),box:[b.x,b.y,b.width,b.height]};
 });
 A.ok(r.focused&&r.native&&r.shown&&r.outline>=2&&r.box[2]>=44&&r.box[3]>=44,JSON.stringify(r));
 const edge=r.outline+Math.max(0,r.offset);
 A.ok(r.box[1]>=edge-.01&&r.box[1]+r.box[3]+edge<=height+.01,'focus outline clips: '+JSON.stringify(r));
 return r;
}
const noSideEffects=({trace,errors,media})=>{
 A.deepEqual(errors,[]);A.deepEqual(media,[]);
 A.deepEqual(trace.filter(x=>x.kind!=='click'),[],'Unexpected durable write or audio activity');
};
function trusted(trace,target,offset=0){
 A.ok(trace.slice(offset).some(e=>e.kind==='click'&&e.target===target&&e.trusted&&e.key),
  'Missing trusted keyboard activation for '+target+' after '+offset);
}
const fit=(s,w)=>A.deepEqual(s.viewport,[w,w,0]);
const blank=s=>A.deepEqual(s.records,[[],[]]);

async function mount(p,origin,fragment=''){
 A.equal((await p.goto(origin+atlas+fragment)).status(),200);
 await p.locator('.atlas-canvas[data-atlas-renderer="unavailable"] + .atlas-fallback').waitFor();
 await frames(p);
}
async function searchPreview(p,trace,v){
 await tab(p,search);
 await p.keyboard.insertText(v.query);
 A.deepEqual(await p.evaluate(()=>__m436.inputs.at(-1)),[v.query,true]);
 if(v.limit===12){
  A.equal(await p.locator(results).count(),6);
  A.equal(await p.locator(preview(v.room)).count(),0,'Expected the room only after expanding');
  await tab(p,more);
  await p.keyboard.press('Enter');trusted(trace,'atlas-search-more');
 }
 A.deepEqual((await snap(p)).rows,v.rows);
 await tab(p,preview(v.room));
 await p.keyboard.press('Enter');trusted(trace,v.room);
 A.equal(await active(p,'#atlas-room'),true);
 const s=await snap(p);
 A.equal(s.href,atlas+'#'+v.room);A.equal(s.room,v.room);
 A.equal(s.query,v.query);A.deepEqual(s.rows,v.rows);
 A.deepEqual(await p.locator('#atlas-attached-list a[data-atlas-attachment]').evaluateAll(a=>a.map(n=>n.dataset.atlasAttachment)),v.siblings);
}
async function leave(p,trace,v){
 const link=p.locator(sel(v.id));
 A.equal(await link.getAttribute('href'),destination(v.room,v.id));
 A.equal(await link.getAttribute('data-open'),null);
 A.equal(await link.getAttribute('data-atlas-open-direct'),null);
 await tab(p,sel(v.id));await frames(p);
 const before=await snap(p);blank(before);
 const start=trace.length;
 await Promise.all([goto(p,destination(v.room,v.id)),p.keyboard.press('Enter')]);
 await frames(p);trusted(trace,v.id,start);
 const launcher=p.locator('#'+v.id);
 A.equal(await launcher.evaluate(n=>n.matches(':target')&&n===document.activeElement),true,'Native fragment landing focus');
 A.equal(await p.locator('#'+v.panel).evaluate(n=>!n.open),true);
 if(!v.summary){
  A.equal(await launcher.getAttribute('aria-expanded'),'false');
  A.equal(await p.locator('#'+v.panel).isHidden(),true);
 }
 const after=await snap(p);blank(after);
 A.notEqual(after.doc,before.doc,'Native same-tab departure must visit a different document');
 return {before,after};
}
async function back(p,v,width,{previous,seed,expectedHistory}){
 await p.goBack({waitUntil:'load'});await goto(p,atlas+'#'+v.room);
 await p.locator(sel(v.id)).waitFor();
 if(!baseline)await p.waitForFunction(id=>document.activeElement?.dataset?.atlasAttachment===id,v.id);
 await frames(p);
 const s=await snap(p);
 A.equal(s.room,v.room);A.equal(s.history,expectedHistory);fit(s,width);blank(s);
 A.deepEqual(s.show,{trusted:true,persisted:false,type:'back_forward'},'Cold Back required, no warm resume claim');
 A.notEqual(s.doc,previous.doc,'Cold Back did not replace the source document');
 A.deepEqual(s.state?.fixtureRouting,seed,'Unrelated app history payload was lost');
 if(baseline){
  A.notEqual(s.focus,v.id);A.equal(s.query,'');A.deepEqual(s.rows,[]);A.equal(s.state?.[memo],undefined);
  return {query:s.query,focus:s.focus,rows:s.rows,show:s.show};
 }
 const wanted={version:3,href:new URL(atlas+'#'+v.room,p.url()).href,
  destination:new URL(destination(v.room,v.id),p.url()).href,id:v.room,query:v.query,limit:v.limit,selection:v.room,
  emptyBefore:false,focus:'practice-link',launcher:v.id};
 A.deepEqual(s.state?.[memo],wanted,'Back receipt must match the actual locator and query');
 A.equal(s.query,v.query);A.equal(s.focus,v.id);
 A.deepEqual(s.rows,v.rows);
 return {query:s.query,focus:s.focus,rows:s.rows,limit:wanted.limit,version:wanted.version,show:s.show,ring:await ring(p,sel(v.id))};
}
async function positive(b,origin,width,name){
 const v=vectors[name],f=await fresh(b,origin,width);
 const {ctx,p,trace,docs}=f;
 try{
  await mount(p,origin);
  const first=await snap(p);
  const seed={m436:'kept',width,name};
  await p.evaluate(value=>history.replaceState({fixtureRouting:value},''),seed);
  await searchPreview(p,trace,v);
  A.deepEqual((await snap(p)).state,{fixtureRouting:seed},'Search and preview must not create a receipt');
  const one=await leave(p,trace,v);
  A.equal(one.before.history,first.history);
  A.equal(one.after.history,first.history+1);
  const old=await back(p,v,width,{previous:one.before,seed,expectedHistory:one.after.history});
  const repeat=[];
  if(!baseline){
   const afterRestore=await snap(p);
   if(name==='old'){
    const two=await leave(p,trace,v);
    A.equal(two.before.focus,v.id,'Re-entry should use the actually restored link');
    A.equal(two.after.history,one.after.history,'Re-entry should replace the pending forward chain');
    repeat.push(await back(p,v,width,{previous:afterRestore,seed,expectedHistory:two.after.history}));
   }else if(name==='double'){
    // The two doors share one room and query; the second must not restore focus to the first.
    await p.keyboard.press('Tab');A.equal(await active(p,sel('tmb-open')),true,'Next genuine Tab must reach sibling elective');
    const other={...v,id:'tmb-open',panel:'tmb-root'};
    const two=await leave(p,trace,other);
    A.equal(two.after.history,one.after.history);
    repeat.push(await back(p,other,width,{previous:afterRestore,seed,expectedHistory:two.after.history}));
   }
  }
  noSideEffects(f);
  return {name,width,room:v.room,query:v.query,launcher:v.id,restored:old,repeat,docs};
 }finally{await ctx.close();}
}
async function boundary(b,origin,width,kind){
 const f=await fresh(b,origin,width),{ctx,p,trace}=f;
 try{
  const v=kind==='direct'?{room:'masking-control',query:'信号判决台',id:'signal-decision',limit:6,rows:['masking-control'],siblings:['signal-decision']}:kind==='stalePreview'?vectors.old:vectors.recent;
  if(kind==='noSearch'){
   await mount(p,origin,'#'+v.room);
   const entered=await leave(p,trace,v);
   A.equal(entered.after.history,entered.before.history+1);
  }else if(kind==='stalePreview'){
   await mount(p,origin);await searchPreview(p,trace,v);
   // A new trusted, still-matching query is not the preview the visitor chose.
   await tab(p,search,75,true);
   await p.keyboard.press('Control+a');
   await p.keyboard.insertText('双元音');
   A.deepEqual(await p.evaluate(()=>__m436.inputs.at(-1)),['双元音',true]);
   const changed=await snap(p);
   A.equal(changed.query,'双元音');A.deepEqual(changed.rows,[v.room]);A.equal(changed.room,v.room);
   const entered=await leave(p,trace,v);
   A.equal(entered.after.history,entered.before.history+1);
  }else{
   await mount(p,origin);await searchPreview(p,trace,v);
   A.equal(await p.locator(sel(v.id)).getAttribute('data-atlas-open-direct'),'true');
   A.equal(await p.locator(sel(v.id)).getAttribute('data-open'),null);
   await tab(p,sel(v.id));const offset=trace.length;
   await Promise.all([goto(p,destination(v.room,v.id)),p.keyboard.press('Enter')]);trusted(trace,v.id,offset);
   await p.locator('#sd-title').waitFor();
   A.equal(await p.locator('#signal-decision').evaluate(el=>el.open),true);
   A.equal(await active(p,'#sd-title'),true);
   A.equal(await p.locator('#sd-atlas-return').getAttribute('href'),atlas+'?return-practice=signal-decision#masking-control');
  }
  await p.goBack({waitUntil:'load'});await goto(p,atlas+'#'+v.room);
  await p.locator(sel(v.id)).waitFor();await frames(p);
  const s=await snap(p);
  A.equal(s.room,v.room);A.equal(s.query,'');A.deepEqual(s.rows,[]);A.equal(s.state?.[memo],undefined);
  A.notEqual(s.focus,v.id);fit(s,width);blank(s);noSideEffects(f);
  return {kind,width,room:v.room,automaticQuery:false,restoredLocator:false,receipt:false,directOpen:kind==='direct',show:s.show};
 }finally{await ctx.close();}
}
(async()=>{
 A.ok(['chromium','webkit'].includes(engine));
 const {srv,origin}=await serve();let b;
 try{
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const receipt={engine,version:b.version(),serve:process.env.QA_STATIC_DIR?'static':'source',baseline,paths:[],boundaries:[]};
  for(const [name,width] of (baseline?[['old',264],['recent',320]]:[['old',264],['recent',320],['double',320]]))
   receipt.paths.push(await positive(b,origin,width,name));
  if(!baseline){
   receipt.boundaries.push(await boundary(b,origin,264,'noSearch'));
   receipt.boundaries.push(await boundary(b,origin,264,'stalePreview'));
   receipt.boundaries.push(await boundary(b,origin,320,'direct'));
  }
  console.log(JSON.stringify(receipt));
 }finally{try{await b?.close();}finally{await new Promise(r=>srv.close(r));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
