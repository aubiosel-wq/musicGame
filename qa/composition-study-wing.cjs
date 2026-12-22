'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path'),{readFile}=require('node:fs/promises');
const {createServer,request}=require('node:http');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||7190),origin='http://127.0.0.1:'+port,root=resolve(__dirname,'..');
const f=(p,n)=>p.locator('#csw-'+n);
const titles={structure:'结构与对位',orchestration:'音色与配器',portfolio:'写作与作品集'};
(async()=>{
 const upstream=port+500,srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(upstream)},stdio:'ignore'});let b;
 const relay=createServer((req,res)=>{
  if(req.headers['x-wing-fixture']==='redirect'&&req.url==='/src/berklee-composition-2026f.json'){
   res.writeHead(302,{location:'https://example.com/composition-data'}).end();return;
  }
  const proxy=request({host:'127.0.0.1',port:upstream,path:req.url,method:req.method},out=>{res.writeHead(out.statusCode,out.headers);out.pipe(res);});
  proxy.on('error',()=>res.writeHead(503).end());proxy.end();
 });
 relay.listen(port,'127.0.0.1');
 try{
  await once(relay,'listening');
  for(let i=0;i<125;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  const path='src/berklee-composition-2026f.json';
  const authored=await readFile(resolve(root,path),'utf8');
  A.equal(await fetch(origin+'/'+path).then(r=>r.text()),authored);
  const copied=await readFile(resolve(root,'dist',path),'utf8').catch(()=>null);
  if(process.env.QA_STATIC_BUILT==='1')A.equal(copied,authored);
  const data=JSON.parse(authored);
  b=await P[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--no-sandbox']}:{})});
  const allOutside=[],errors=[];
  async function open(opts={}){
   const p=await b.newPage({viewport:{width:320,height:670},hasTouch:true,reducedMotion:'reduce',forcedColors:opts.noCanvas?'active':'none',...(opts.missing?{extraHTTPHeaders:{'x-wing-fixture':'redirect'}}:{})});
   p.on('pageerror',e=>{
    // Linux WebKit can additionally surface the intentional fetch rejection
    // for this one negative fixture as a synthetic PageError.
    const expected=opts.missing&&e.message.includes('/127.0.0.1:'+port+'/'+path)&&e.message.endsWith('due to access control checks.');
    if(!expected)errors.push(e.message);
   });
   await p.route('**/*',r=>{
    if(r.request().url().startsWith(origin+'/'))return r.continue();
    allOutside.push(r.request().url());return r.abort();
   });
   await p.addInitScript(o=>{
    const q=window.__wingQA={starts:0,writes:0,touch:0};
    if(o.noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
    for(const fn of ['setItem','removeItem','clear']){
     const method=Storage.prototype[fn];Storage.prototype[fn]=function(...args){q.writes++;return method.apply(this,args);};
    }
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(Audio){class Counted extends Audio{constructor(...args){super(...args);q.starts++;}}
     if(window.AudioContext)window.AudioContext=Counted;else window.webkitAudioContext=Counted;}
    document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='csw-canvas')q.touch++;},true);
   },opts);
   await p.goto(origin+'/composition-study-wing.html');
   if(opts.missing)await p.waitForFunction(()=>document.querySelector('#csw-summary').textContent.includes('未能载入'));
   else await f(p,'source').locator('a').waitFor();
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
   return p;
  }
  const stats=p=>p.evaluate(()=>__wingQA);
  async function roster(p,id){
   const expected=data.slots.filter(s=>s.gallery===id);
   const view=await f(p,'evidence-list').locator(':scope > li').evaluateAll(es=>es.map(e=>({
    id:e.dataset.slot,block:e.dataset.block,states:[...e.querySelectorAll('[data-evidence]')].map(t=>t.dataset.evidence),
    hrefs:[...e.querySelectorAll('[data-room]')].map(a=>[a.dataset.room,a.getAttribute('href')]),
   })));
   A.deepEqual(view.map(x=>[x.id,x.block,x.states]),expected.map(s=>[s.id,s.block,s.targets.map(t=>t.status)]));
   const hrefs=new Map(view.flatMap(s=>s.hrefs));
   for(const [room,href] of hrefs){A.match(href,new RegExp('^/'+room+'\\.html$'));A.equal((await fetch(origin+href,{method:'HEAD'})).status,200);}
   A.equal(await f(p,'selection').innerText(),titles[id]);
  }
  const p=await open();await roster(p,'structure');
  A.equal(await f(p,'source').locator('a').getAttribute('href'),'https://college.berklee.edu/sites/default/files/2026-05/2026f-composition-degree-grid.pdf#page=1');
  const pos=await p.evaluate(async()=>{
   const c=document.querySelector('#csw-canvas'),r=c.getBoundingClientRect();
   const {projectCompositionStudyWing}=await import('/src/composition-study-wing-scene.js');
   const g=projectCompositionStudyWing(Math.round(r.width),Math.round(r.height),{selectedGallery:'structure'});
   return g.targets.find(x=>x.value==='orchestration');
  });
  A.ok(pos&&pos.w>=44&&pos.h>=44,JSON.stringify(pos));
  await f(p,'canvas').tap({position:{x:pos.x,y:pos.y}});
  await roster(p,'orchestration');A.equal(await f(p,'gallery').inputValue(),'orchestration');
  A.equal(new URL(p.url()).pathname,'/composition-study-wing.html');
  await f(p,'canvas').press('End');await roster(p,'portfolio');
  A.deepEqual(await stats(p),{starts:0,writes:0,touch:1});await p.close();
  const native=await open({noCanvas:true});
  A.ok(await f(native,'canvas').isHidden());A.ok(await f(native,'fallback').isVisible());
  A.ok(await f(native,'gallery').evaluate(e=>e.getBoundingClientRect().height>=44));
  for(const id of Object.keys(titles)){await f(native,'gallery').selectOption(id);await roster(native,id);}
  A.deepEqual(await stats(native),{starts:0,writes:0,touch:0});await native.close();
  const bad=await open({missing:true});A.equal(await f(bad,'evidence-list').locator('li').count(),0);await bad.close();
  A.deepEqual(allOutside,[]);A.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:b.version(),catalogVersion:'2026F',threeGalleries:true,
   scopedEvidenceOnly:true,explicitTouch:1,forcedNative:true,unsafeRedirectRejected:true,gradedOrStored:false,artOrDegreeCertified:false}));
 }finally{await b?.close();relay.close();relay.closeAllConnections();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
