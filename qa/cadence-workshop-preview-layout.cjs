'use strict';
const a=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {createServer}=require('node:http'),{once}=require('node:events'),pw=require('playwright');
const root=process.env.QA_TREE||path.resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium';
const paths=['cadence-workshop.html','assets/overtone.svg',...['css','-game.js','-model.js','-scene.js','-audio.js'].map(s=>'src/cadence-workshop'+(s==='css'?'.':'')+s)];
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'};
const bytes=new Map(paths.map(p=>['/'+p,fs.readFileSync(path.resolve(root,p))]));
const server=createServer((q,r)=>{
 const b=q.method==='GET'&&bytes.get(q.url);
 if(!b)return r.writeHead(404).end();
 r.writeHead(200,{'Content-Type':types[path.extname(q.url)],'Cache-Control':'no-store','Content-Length':b.length}).end(b);
});
const $=p=>id=>p.locator('#cad-'+id);
const key='cadence-workshop.html';
async function point(page){
 const cv=$(page)('canvas');
 await cv.scrollIntoViewIfNeeded();
 const at=()=>page.evaluate(async()=>{
  const c=document.getElementById('cad-canvas'),r=c.getBoundingClientRect();
  const {publicMeta,newDraft}=await import('/src/cadence-workshop-model.js');
  const {projectCadenceWorkshop}=await import('/src/cadence-workshop-scene.js');
  const view={meta:publicMeta('guide'),draft:newDraft('guide','a'),tool:'promised',selection:{tick:null}};
  const q=projectCadenceWorkshop(c.clientWidth,c.clientHeight,view).controls.find(x=>x.kind==='tick'&&x.tick===1);
  return {x:r.x+c.clientLeft+q.x,y:r.y+c.clientTop+q.y};
 });
 let r=await at();const hit=()=>page.evaluate(r=>document.elementFromPoint(r.x,r.y)?.id==='cad-canvas',r);
 if(!await hit()){await page.evaluate(y=>scrollBy(0,y-innerHeight*.73),r.y);r=await at();}
 a.equal(await hit(),true);return r;
}
async function measure(b,orig,{width,height,mode}){
 const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce',hasTouch:mode==='touch',forcedColors:mode==='forced'?'active':'none'});
 const errors=[], outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=> r.request().url().startsWith(orig+'/') ? r.continue() : (outside.push(r.request().url()),r.abort()));
 await p.addInitScript((deny)=>{
   if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
   window.proofTouches=[];
   document.addEventListener('pointerup',e=>{if(e.isTrusted)window.proofTouches.push([e.target.id,e.pointerType]);},true);
 },mode==='denied');
 try {
  a.equal((await p.goto(orig+'/'+key)).status(),200);
  const q=$(p),score=q('score').locator('[data-marker="promised"]');
  await q('tick').locator('option').nth(2).waitFor({state:'attached'});
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  a.equal(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  a.equal(await q('controls').evaluate(e=>getComputedStyle(e).position),'static');
  const forced=await p.evaluate(()=>matchMedia('(forced-colors: active)').matches);
  if(mode==='forced'&&!forced)return {width,height,mode,supported:false};
  let hover=null;
  if(mode==='hover'){
   const h=await q('preview').evaluate(e=>e.getBoundingClientRect().height);
   a.ok(h>=15&&h<=16,'short viewport must reserve a preview line when empty, got '+h);
  }
  if(mode==='hover'||mode==='touch'){
   const r=await point(p);
   if(mode==='hover'){
    await p.mouse.move(r.x,r.y);
    await p.waitForFunction(()=>Boolean(document.querySelector('#cad-preview').textContent.trim()),null,{polling:25,timeout:2000});
    hover=await q('preview').evaluate(e=>({height:e.getBoundingClientRect().height,min:getComputedStyle(e).minHeight}));
    a.ok(hover.height>=15&&hover.height<=16);
    // Mouse motion into the canvas can alter placement while preview appears;
    // verify the same unobstructed hit before making the real trusted input.
    const adjusted=await point(p);
    await p.evaluate(()=>{
     const preview=document.querySelector('#cad-preview');
     const start=window.scrollY,scroll=[];
     const record=()=>scroll.push(window.scrollY);
     const events=[];
     const observer=new MutationObserver(()=>events.push(Boolean(preview.textContent.trim())));
     observer.observe(preview,{childList:true,subtree:true,characterData:true});
     window.addEventListener('scroll',record,{passive:true});
     window.readPreviewLayout=()=>{window.removeEventListener('scroll',record);observer.disconnect();return {start,end:window.scrollY,scroll,events};};
    });
    await p.mouse.click(adjusted.x,adjusted.y);
    await p.waitForFunction(()=>document.getElementById('cad-tick').value==='1',null,{polling:25,timeout:2000});
    const stable=await p.evaluate(async()=>{
     await new Promise(resolve=>setTimeout(resolve,180));return window.readPreviewLayout();
    });
    a.equal(stable.end,stable.start,JSON.stringify(stable));
    a.ok(stable.scroll.every(y=>y===stable.start),JSON.stringify(stable));
    a.deepEqual(stable.events,[false],JSON.stringify(stable));
    const after=await q('preview').evaluate(e=>e.getBoundingClientRect().height);
    a.ok(Math.abs(after-hover.height)<.1,'populated and empty preview must use the same line height');
    hover={...hover,stable,after};
   }else{
    await p.touchscreen.tap(r.x,r.y);
    a.ok(await p.evaluate(()=>window.proofTouches.some(x=>x[0]==='cad-canvas'&&x[1]==='touch')));
   }
   a.equal(await q('tick').inputValue(),'1');
  }else{
   a.equal(await q('canvas').isHidden(),true);a.equal(await q('fallback').isVisible(),true);
   await q('tick').selectOption('1');
  }
  a.equal(await score.count(),0);
  a.equal(await q('return-controls').isVisible(),true);
  await q('return-controls').press('Enter');
  a.equal(await p.evaluate(()=>document.activeElement.id),'cad-controls');
  await p.keyboard.press('Tab');a.equal(await p.evaluate(()=>document.activeElement.id),'cad-take');
  await q('commit').scrollIntoViewIfNeeded();
  const hit=await q('commit').evaluate(e=>{const r=e.getBoundingClientRect();return {hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e,w:r.width,h:r.height};});
  a.ok(hit.hit&&hit.w>=44&&hit.h>=44,JSON.stringify(hit));
  await q('commit').press('Enter');a.equal(await score.getAttribute('data-tick'),'1');
  a.ok(await q('check').isDisabled());
  a.deepEqual(errors,[]);a.deepEqual(outside,[]);
  return {width,height,mode,supported:true,reducedMotion:true,unobstructed:true,focusReturn:true,preselectionThenCommit:true,hover};
 }finally{await p.close();}
}
(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening');let b;
 try {
  b=await pw[engine].launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{} )});
  const orig='http://127.0.0.1:'+server.address().port,rows=[];
  for(const [width,height] of [[320,568],[390,480]])for(const mode of ['hover','touch','denied','forced'])
   rows.push(await measure(b,orig,{width,height,mode}));
  console.log(JSON.stringify({browser:engine,version:b.version(),deviceValidated:false,rows}));
 }finally{await b?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
