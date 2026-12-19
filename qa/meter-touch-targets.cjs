// Narrow target regression: real browser geometry, trusted input, no learning/hardware claim.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||6005),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..'),
 baseline=process.env.METER_CAPTURE_BASELINE==='1';
const widths=[320,334,335,336,359,360,361,390,468,638,639,640,641,642,648,649,650,655,680,700,767,899,900,901,1024,1440];
async function measure(p,width){
 await p.setViewportSize({width,height:700});
 await p.waitForFunction(w=>window.innerWidth===w&&document.querySelectorAll('#meter-native button').length===12,width);
 return p.evaluate(()=>{
  const n=document.getElementById('meter-native'),rect=n.getBoundingClientRect();
  const groups=[...n.children].map(g=>{
   const r=g.getBoundingClientRect(),buttons=[...g.querySelectorAll('button')].map(b=>{
    const r=b.getBoundingClientRect();
    return {tick:+b.dataset.tick,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,
      cssMin:getComputedStyle(b).minWidth,label:b.textContent.trim()};
   });
   return {left:r.left,right:r.right,width:r.width,top:r.top,columns:getComputedStyle(g).gridTemplateColumns,
    rows:[...new Set(buttons.map(x=>x.top))].map(y=>buttons.filter(x=>x.top===y).length),buttons};
  });
  return {width:innerWidth,clientWidth:document.documentElement.clientWidth,dpr:devicePixelRatio,scrollWidth:document.documentElement.scrollWidth,
   view:{left:rect.left,right:rect.right,width:rect.width,columns:getComputedStyle(n).gridTemplateColumns},groups};
 });
}
function signed(row,w,requireMin){
 A.equal(row.width,w);
 A.deepEqual(row.groups.map(x=>x.buttons.map(b=>b.tick)),[[0,1,2,3,4,5],[6,7,8,9,10,11]]);
 A.ok(row.groups.every(g=>g.buttons.every(b=>b.label.length)));
 const minimum=Math.min(...row.groups.flatMap(g=>g.buttons.map(b=>Math.min(b.width,b.height))));
 if(requireMin){
  A.ok(row.scrollWidth<=row.clientWidth,JSON.stringify(row));
  for(const g of row.groups){
   for(const b of g.buttons)A.ok(b.width>=44&&b.height>=44&&b.left>=g.left&&b.right<=g.right&&b.left>=0&&b.right<=row.clientWidth,JSON.stringify(row));
   for(const group of g.rows)A.ok([3,6].includes(group),JSON.stringify(row));
  }
 }
 return {width:w,gutter:w-row.clientWidth,bankWidth:row.view.width,dpr:row.dpr,minimum,groups:row.groups.map(g=>g.rows),outer:row.view.columns};
}
async function boot(b,{deny=false,forced=false,dpr=1}={}){
 const p=await b.newPage({viewport:{width:641,height:700},deviceScaleFactor:dpr,hasTouch:true,
  reducedMotion:'reduce',forcedColors:forced?'active':'none'});
 p.setDefaultTimeout(8000);
 const err=[],outside=[];p.on('pageerror',e=>err.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  window.__meterTouch={tap:[],contexts:0};
  document.addEventListener('pointerup',e=>{
   if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest('#meter-native button'))window.__meterTouch.tap.push(+e.target.closest('button').dataset.tick);
  },true);
  const C=window.AudioContext||window.webkitAudioContext;
  if(C){
   const P=class extends C{constructor(...a){super(...a);window.__meterTouch.contexts++;}};
   if(window.AudioContext)window.AudioContext=P;else window.webkitAudioContext=P;
  }
 },deny);
 await p.goto(origin+'/meter-engine.html',{waitUntil:'domcontentloaded'});
 await p.locator('#meter-native [data-tick="11"]').waitFor({state:'attached'});
 return {p,clean:()=>{A.deepEqual(err,[]);A.deepEqual(outside,[]);}};
}
async function trial(b,opt={}){
 const {p,clean}=await boot(b,opt);
 try{
  const use=opt.deny||opt.forced?[320,390,641,1440]:widths,rows=[];
  for(const w of use)rows.push(signed(await measure(p,w),w,!baseline));
  let reserved=[],noContainer=[];
  if(!baseline&&!opt.deny&&!opt.forced){
   for(const w of [320,641,649,664,700]){
    await measure(p,w);
    const before=await p.locator('#meter-native').evaluate(n=>{
     const width=n.getBoundingClientRect().width;
     n.style.width=String(width-15)+'px';
     return width;
    });
    const r=signed(await measure(p,w),w,true);
    A.ok(Math.abs(before-r.bankWidth-15)<.25,JSON.stringify({w,before,r}));
    reserved.push(r);
    await p.locator('#meter-native').evaluate(n=>n.style.removeProperty('width'));
   }
   const fallback=await p.addStyleTag({content:'#meter-native { container-type: normal !important; }'});
   for(const w of [320,641,1440]){
    const r=signed(await measure(p,w),w,true);A.deepEqual(r.groups,[[3,3],[3,3]]);noContainer.push(r);
   }
   await fallback.evaluate(n=>n.remove());
  }
  if(!baseline){
   await measure(p,641);
   const beat=n=>p.locator('#meter-native button[data-tick="'+n+'"]');const b0=beat(0),b1=beat(1);
   await b0.scrollIntoViewIfNeeded();const pt=await b0.evaluate(n=>{
    const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    return {x,y,hits:document.elementFromPoint(x,y)?.closest('button')===n};
   });
   A.ok(pt.hits);await p.touchscreen.tap(pt.x,pt.y);
   A.equal(await b0.getAttribute('aria-pressed'),'true');
   await b0.focus();await p.keyboard.press('Tab');A.equal(await p.evaluate(()=>document.activeElement?.dataset.tick),'1');
   await p.keyboard.press('Enter');A.equal(await b1.getAttribute('aria-pressed'),'true');
   await p.locator('input[value=marks]').check();
   await measure(p,320);
   await p.locator('input[value=beats]').check();
   A.equal(await b0.getAttribute('aria-pressed'),'true');A.equal(await b1.getAttribute('aria-pressed'),'true');
   A.deepEqual(await p.evaluate(()=>window.__meterTouch.tap),[0]);
   A.equal(await p.evaluate(()=>window.__meterTouch.contexts),0);
   if(opt.deny)A.ok(await p.locator('#meter-fallback').isVisible());
  }
  clean();return {rows,reserved,noContainer,reservedWidthStressCssPx:reserved.length?15:0,deny:!!opt.deny,forced:!!opt.forced,realTouchAndKeyboard:!baseline,hardware:false};
 }finally{await p.close();}
}
(async()=>{
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Local QA server exited');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const results=[await trial(b,{dpr:1}),...(baseline?[]:[await trial(b,{deny:true,dpr:1.5}),...(engine==='chromium'?[await trial(b,{forced:true,dpr:2})]:[])])];
  if(baseline)A.ok(results[0].rows.some(x=>x.minimum<44),'historical deterministic geometry foil must reproduce');
  console.log(JSON.stringify({engine,version:b.version(),baseline,results}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
