'use strict';

// Native gesture and numerical-evidence fixture. The independent DFT below
// imports neither the exercise's signal fixtures nor its analysis code.
const assert=require('node:assert/strict');
const {readFile,realpath}=require('node:fs/promises');
const {createServer}=require('node:http');
const path=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const app=path.resolve(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||path.resolve(__dirname,'..'));
const baseline=process.env.QA_M438_EXPECT_BASELINE==='1';
const tree=process.env.QA_STATIC_DIR?'static':'source',port=Number(process.env.QA_PORT||0),route='/sample-fold.html';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png'};
const modules=['/src/spectrum-window-game.js','/src/spectrum-window-model.js','/src/spectrum-window.css'];
const cases={
 guide:{n:64,rate:1024,parts:[[8.5,.5]],cal:8,probe:[4,13],answer:{shape:'hann',scale:'coherent',claim:'one-offgrid'}},
 transfer:{n:96,rate:1536,parts:[[13,.5],[15,.5]],cal:13,probe:[13,14,15],answer:{shape:'rect',scale:'coherent',claim:'two-aligned'}},
};
const axes=['shape','scale','claim'];
const widthStates=[264,320,1366];
const stage=p=>q(p,'canvas');
const q=(p,k)=>p.locator('#spw-'+k);
const o=(p,k)=>p.locator('#sf-'+k);
const mark=(p,keys)=>q(p,'draft').evaluate((n,k)=>k.map(x=>n.dataset[x]??''),keys);
const draft=p=>mark(p,axes);
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const layoutWidth=p=>p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.documentElement.scrollLeft]);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
function magnitude(c,k,shape){
 // Sum real and imaginary projections into an independently synthesized
 // cosine signal, using a periodic—not symmetric—taper.
 let a=0,b=0,norm=0;
 for(let i=0;i<c.n;i++){
  const t=i/c.n,theta=2*Math.PI*k*t;
  const x=c.parts.reduce((s,[bin,amp])=>s+amp*Math.cos(2*Math.PI*bin*t),0);
  const w=shape==='rect'?1:Math.sin(Math.PI*t)**2;
  a+=w*x*Math.cos(theta);b+=w*x*Math.sin(theta);norm+=w;
 }
 return Math.hypot(a,b)*(k===0||k===c.n/2?1:2)/norm;
}
async function web(){
 const root=await realpath(app);
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const u=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   if(u==='/favicon.ico')return res.writeHead(204).end();
   const f=await realpath(path.resolve(root,'.'+u));
   if(!f.startsWith(root+path.sep))return res.writeHead(404).end();
   const bytes=await readFile(f);
   res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});
   return res.end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((y,n)=>server.once('error',n).listen(port,'127.0.0.1',y));
 return {server,origin:'http://127.0.0.1:'+server.address().port};
}
function probe(block){
 const log=window.__spwQA={touch:[],key:[],change:[],store:[],history:[],audio:[],deny:0};
 if(block){
  const old=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...a){
   if(this.id==='spw-canvas'){log.deny++;return null;}
   return old.apply(this,a);
  };
 }
 document.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch')log.touch.push(e.target.id);},true);
 document.addEventListener('keydown',e=>{if(e.isTrusted)log.key.push([e.target.id,e.key]);},true);
 document.addEventListener('change',e=>{if(e.isTrusted)log.change.push([e.target.id,e.target.value]);},true);
 for(const k of ['setItem','removeItem','clear']){
  const old=Storage.prototype[k];Storage.prototype[k]=function(...a){log.store.push(k);return old.apply(this,a);};
 }
 for(const k of ['pushState','replaceState']){
  const old=History.prototype[k];History.prototype[k]=function(...a){log.history.push(k);return old.apply(this,a);};
 }
 for(const k of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
  const old=window[k];if(typeof old!=='function')continue;
  try{window[k]=new Proxy(old,{construct(t,args,nt){log.audio.push(k);return Reflect.construct(t,args,nt);}});}catch{}
 }
 for(const k of ['AudioBufferSourceNode','OscillatorNode']){
  const node=window[k]?.prototype;if(!node)continue;
  const old=node.start;node.start=function(...a){log.audio.push(k+'.start');return old.apply(this,a);};
 }
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...a){log.audio.push('media.play');return play.apply(this,a);};
}
const trace=p=>p.evaluate(()=>__spwQA);
async function cold(browser,origin,canvas,on){
 const ctx=await browser.newContext({viewport:{width:320,height:780},hasTouch:canvas,reducedMotion:'reduce',serviceWorkers:'block'});
 try{
  const page=await ctx.newPage(),requests=[];
  page.setDefaultTimeout(8500);
  page.on('request',r=>{
   const u=new URL(r.url());
   if(modules.includes(u.pathname))requests.push(u.pathname);
  });
  page.on('pageerror',err=>on.errors.push(err.message));
  page.on('response',r=>{if(r.status()>=400)on.http.push([r.status(),r.url()]);});
  await ctx.route('**/*',r=>{
   const req=r.request(),s=new URL(req.url());
   if(s.origin!==origin){on.external.push(s.href);return r.abort();}
   if(!['GET','HEAD'].includes(req.method())){on.methods.push([req.method(),s.pathname]);return r.abort();}
   if(req.resourceType()==='media'){on.media.push(s.pathname);return r.abort();}
   return r.continue();
  });
  await page.addInitScript(probe,!canvas);
  assert.equal((await page.goto(origin+route)).status(),200);
  return {ctx,page,requests};
 }catch(e){await ctx.close();throw e;}
}
async function press(el){
 const p=el.page(),before=(await trace(p)).key.length,id=await el.getAttribute('id');
 await el.press('Enter');
 assert.ok((await trace(p)).key.slice(before).some(([k,v])=>k===id&&v==='Enter'),'no trusted Enter on '+id);
}
async function chooseSelect(el,v){
 const p=el.page(),id=await el.getAttribute('id');
 const [from,goal]=await el.evaluate((n,v)=>[n.selectedIndex,[...n.options].findIndex(a=>a.value===v)],v);
 assert.ok(goal>=0,id+' missing '+v);
 if(from!==goal){
  const hr=(await trace(p)).change.length;
  await el.focus();
  for(let i=0;i<Math.abs(goal-from);i++)await p.keyboard.press(goal>from?'ArrowDown':'ArrowUp');
  assert.ok((await trace(p)).change.slice(hr).some(([k,value])=>k===id&&value===v),'no trusted native change '+id+'='+v);
 }
 assert.equal(await el.inputValue(),v);
}
async function snapParent(p){
 return p.evaluate(()=>{
  const e=id=>document.getElementById('sf-'+id);
  const values=['main','draft','receipt','audio'].map(id=>[...Object.entries(e(id).dataset)].sort());
  return {values,strings:['case-summary','feedback','first'].map(id=>e(id).textContent),
   aria:[...document.querySelectorAll('#sf-controls button[aria-pressed]')].map(n=>[n.id,n.getAttribute('aria-pressed')])};
 });
}
async function seed(p){
 await press(o(p,'freq-300'));await press(o(p,'clock-1800'));await press(o(p,'submit'));
 assert.equal(await o(p,'receipt').getAttribute('data-state'),'pass');
 assert.equal(await o(p,'audio').getAttribute('data-state'),'idle');
 return snapParent(p);
}
async function geometry(p){
 const data=await stage(p).evaluate(async n=>{
  const {projectSpectrumWindow}=await import('/src/spectrum-window-game.js');
  return {w:n.clientWidth,h:n.clientHeight,left:n.clientLeft,top:n.clientTop,targets:projectSpectrumWindow(n.clientWidth,n.clientHeight).targets};
 });
 assert.deepEqual(data.targets.map(t=>t.field+'='+t.value).sort(),['scale=coherent','scale=raw','shape=hann','shape=rect']);
 for(const a of data.targets){
  assert.ok(a.w>=43.99&&a.h>=43.99&&a.x>=-.05&&a.y>=-.05&&a.x+a.w<=data.w+.05&&a.y+a.h<=data.h+.05,JSON.stringify(a));
  for(const b of data.targets)if(a!==b)assert.ok(a.x+a.w<=b.x+.05||b.x+b.w<=a.x+.05||a.y+a.h<=b.y+.05||b.y+b.h<=a.y+.05,'overlapping targets');
 }
 return data;
}
async function bitmap(p){
 return stage(p).evaluate(n=>{
  const a=n.getContext('2d').getImageData(0,0,n.width,n.height).data;
  let count=0,h=2166136261;
  for(let j=0;j<a.length;j+=4){if(a[j+1]>35)count++;h=Math.imul(h^(a[j]+(a[j+1]<<8)+(a[j+2]<<16)),16777619);}
  return [h,count];
 });
}
async function plot(p){
 return stage(p).evaluate(n=>{
  const bytes=n.getContext('2d').getImageData(0,0,n.width,Math.round(300*n.height/n.clientHeight)).data;
  let h=2166136261;
  for(let j=0;j<bytes.length;j+=4)h=Math.imul(h^(bytes[j]+(bytes[j+1]<<8)+(bytes[j+2]<<16)),16777619);
  return h>>>0;
 });
}
async function choose(p,field,v,canvas){
 const before=await draft(p),idx=axes.indexOf(field);
 if(before[idx]===v)return;
 if(canvas&&field!=='claim'){
  const hit=await geometry(p),r=hit.targets.find(x=>x.field===field&&x.value===v);
  assert.ok(r);
  const old=await bitmap(p),count=(await trace(p)).touch.length;
  assert.ok(old[1]>1000,'projection has no visible raster');
  await stage(p).tap({position:{x:hit.left+r.x+r.w/2,y:hit.top+r.y+r.h/2}});
  await frames(p);
  assert.deepEqual((await trace(p)).touch.slice(count),['spw-canvas']);
  assert.notEqual((await bitmap(p))[0],old[0],'projection did not repaint on real touch');
 }else await chooseSelect(q(p,field),v);
 before[idx]=v;
 assert.deepEqual(await draft(p),before,'choice contaminated another answer dimension');
 assert.equal(await q(p,field).inputValue(),v);
}
async function score(p,expected){
 await press(q(p,'check'));
 const r=q(p,'result');
 assert.equal(await r.isVisible(),true);
 assert.equal(await r.getAttribute('data-pass'),String(expected.every(Boolean)));
 for(const [i,k] of axes.entries())assert.equal(await r.locator('[data-criterion='+k+']').getAttribute('data-ok'),String(expected[i]));
 return expected;
}
async function compare(p,c){
 assert.equal(await q(p,'evidence').isVisible(),true,'paired numerical evidence not visible');
 const rows=await q(p,'evidence').locator('[data-bin]').evaluateAll(values=>values.map(n=>({
  k:Number(n.dataset.bin),r:Number(n.dataset.rect),h:Number(n.dataset.hann),
  hz:Number(n.querySelector('.spw-frequency')?.textContent?.match(/[-.\d]+/)?.[0]??NaN),
  drawn:[...n.querySelectorAll('td')].slice(-2).map(td=>Number(td.textContent)),
 })));
 const data=c.probe.map(k=>rows.find(x=>x.k===k));
 for(const [i,x] of data.entries()){
  assert.ok(x&&Number.isFinite(x.r)&&Number.isFinite(x.h),JSON.stringify(data));
  assert.equal(x.hz,c.probe[i]*c.rate/c.n);
  assert.ok(x.drawn.length===2&&Math.abs(x.drawn[0]-x.r)<.000006&&Math.abs(x.drawn[1]-x.h)<.000006,JSON.stringify(x));
  assert.ok(Math.abs(x.r-magnitude(c,x.k,'rect'))<.0006&&Math.abs(x.h-magnitude(c,x.k,'hann'))<.0006,JSON.stringify(x));
 }
 if(c.n===64)assert.ok(data.every(x=>x.r>.025&&x.h<.005),'guide does not reduce two remote bins');
 else{
  const gap=data.find(x=>x.k===14);
  assert.ok(gap.r<.0006&&Math.abs(gap.h-.5)<.0006,'window-created middle is not correctly sized');
  assert.ok(data.filter(x=>x.k!==14).every(x=>Math.abs(x.r-.5)<.0006),'aligned tones lost their amplitudes');
 }
 return data;
}
async function calibration(p,c,scale){
 const [reportedBin,level,divisor]=await q(p,'calibration').evaluate(n=>['bin','value','divisor'].map(k=>Number(n.dataset[k])));
 assert.equal(reportedBin,c.cal);
 assert.ok(Math.abs(level-(scale==='raw'?.25:.5))<.0006);
 assert.ok(Math.abs(divisor-(scale==='raw'?c.n:c.n/2))<1e-12,JSON.stringify({divisor,scale}));
 return {scale,bin:reportedBin,level,divisor};
}
async function checkLayout(p,canvas){
 const dimensions=[];
 for(const w of widthStates){
  await p.setViewportSize({width:w,height:780});
  await frames(p);
  assert.deepEqual(await layoutWidth(p),[w,w,0],'overflow at '+w);
  const nodes=await q(p,'exercise').locator('button,select').evaluateAll(els=>els.filter(x=>x.getClientRects().length).map(x=>[x.getBoundingClientRect().width,x.getBoundingClientRect().height]));
  assert.ok(nodes.length>=8&&nodes.flat().every(x=>x>=43.99),'native hit size issue '+JSON.stringify({w,nodes}));
  const g=canvas?await geometry(p):null;
  dimensions.push({width:w,native:Math.min(...nodes.flat()),projected:g?Math.min(...g.targets.flatMap(t=>[t.w,t.h])):null});
 }
 return dimensions;
}
async function run(browser,origin,canvas,on){
 const {ctx,page:p,requests}=await cold(browser,origin,canvas,on);
 try{
  const before=await seed(p),url=p.url();
  if(baseline){
   assert.equal(await q(p,'open').count(),0);assert.deepEqual(requests,[]);
   return {mode:canvas?'touch':'noCanvas',oldState:before.values[2]};
  }
  assert.equal(await q(p,'room').evaluate(n=>n.open),false);
  assert.equal(await q(p,'exercise').count(),0);assert.deepEqual(requests,[]);
  await press(q(p,'open'));
  await p.locator('#spw-stage[data-ready=true]').waitFor();
  assert.equal(await q(p,'stage').getAttribute('data-renderer'),canvas?'canvas':'native');
  assert.deepEqual(requests.slice().sort(),modules,'annex asset loads are not exactly the three expected files');
  assert.equal(await q(p,'fallback').isVisible(),!canvas);
  const layouts=await checkLayout(p,canvas),results=[];
  for(const [id,c] of Object.entries(cases)){
   await p.setViewportSize({width:id==='guide'?264:320,height:780});
   await press(q(p,id));await frames(p);
   assert.deepEqual(await draft(p),['','','']);
   assert.equal(await q(p,'result').isVisible(),false);
   const bins=await compare(p,c), foils={},cal=[];
   const right=c.answer;
   const wrongShape=right.shape==='rect'?'hann':'rect';
   await choose(p,'shape',wrongShape,canvas);
   await choose(p,'scale',right.scale,canvas);
   cal.push(await calibration(p,c,'coherent'));
   await choose(p,'claim',right.claim,canvas);
   foils.shape=await score(p,[false,true,true]);
   const wrongPlot=canvas?await plot(p):null;
   await choose(p,'shape',right.shape,canvas);
   const rightPlot=canvas?await plot(p):null;
   if(canvas)assert.notEqual(rightPlot,wrongPlot,'the changing window did not repaint the sampling and spectrum plot itself');
   await choose(p,'scale','raw',canvas);
   if(canvas)assert.equal(await plot(p),rightPlot,'independent Hann calibration accidentally changed the main plot');
   cal.push(await calibration(p,c,'raw'));
   foils.scale=await score(p,[true,false,true]);
   await choose(p,'scale','coherent',canvas);
   await choose(p,'claim','extra-tones',canvas);
   foils.claim=await score(p,[true,true,false]);
   await choose(p,'claim',right.claim,canvas);
   const matched=await score(p,[true,true,true]);
   assert.deepEqual(await compare(p,c),bins,'answer writes mutated the analytical evidence');
   if(!canvas){
    const focused=await q(p,'shape').evaluate(n=>{const s=getComputedStyle(n);return [n===document.activeElement,s.outlineStyle,parseFloat(s.outlineWidth)];});
    // Do not use programmatic focus to earn the accessibility check.
    await q(p,'shape').press('Tab');
    const focus=await p.evaluate(()=>{const n=document.activeElement,s=getComputedStyle(n);return [n.id,n.matches(':focus-visible'),s.outlineStyle,parseFloat(s.outlineWidth)];});
    assert.deepEqual(focus.slice(0,2),['spw-scale',true]);assert.ok(focus[2]!=='none'&&focus[3]>=2,JSON.stringify({focus,focused}));
   }
   results.push({id,bins,cal,foils,matched,plotChangeIndependentOfCalibration:canvas?true:null});
  }
  await press(q(p,'reset'));
  assert.deepEqual(await draft(p),['','','']);
  await press(q(p,'back'));
  assert.equal(await q(p,'room').evaluate(n=>n.open),false);
  assert.equal(await q(p,'open').evaluate(n=>n===document.activeElement),true);
  assert.equal(await q(p,'exercise').isVisible(),false);
  assert.equal(p.url(),url);
  assert.deepEqual(requests.slice().sort(),modules,'close/reset unexpectedly fetched more assets');
  assert.deepEqual(await snapParent(p),before,'legacy sampling exercise changed');
  const t=await trace(p);
  assert.deepEqual([t.store,t.history,t.audio], [[],[],[]]);
  assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
  const touches=t.touch.filter(x=>x==='spw-canvas').length, changes=t.change.filter(x=>x[0].startsWith('spw-')).length;
  if(canvas)assert.ok(touches>=10&&t.deny===0);else assert.ok(touches===0&&changes>=14&&t.deny>0);
  return {mode:canvas?'touch':'noCanvas',assets:modules,layouts,cases:results,parentPreserved:true,untouched:true,counts:{touches,changes,denied:t.deny},closedFocus:'spw-open'};
 }finally{await ctx.close();}
}
(async()=>{
 const {origin,server}=await web();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const on={errors:[],http:[],external:[],methods:[],media:[]},variants=[];
  for(const canvas of [true,false])variants.push(await run(browser,origin,canvas,on));
  assert.deepEqual(on,{errors:[],http:[],external:[],methods:[],media:[]});
  console.log(JSON.stringify({engine,version:browser.version(),serve:tree,baseline,variants,observed:on,numericStudyOnly:true}));
 }finally{try{await browser?.close();}finally{await new Promise(r=>server.close(r));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
