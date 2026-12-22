'use strict';

// Independent oracle from M411's authored notation contract. The fixture never
// imports the grading or timeline functions whose answers it checks.
const A = require('node:assert/strict');
const { createServer } = require('node:http');
const { realpath, readFile } = require('node:fs/promises');
const { chromium, webkit } = require('playwright');
const path = require('node:path');

const engine=process.env.QA_BROWSER||'chromium';
const type={chromium,webkit}[engine];
const port=Number(process.env.QA_PORT||0);
const checkout=path.resolve(__dirname,'..');
const pagePath='/score-roadmap-promenade.html';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml'};
A.ok(type&&Number.isInteger(port)&&port>=0&&port<=65535);
const fixtures={
  guide:{meter:'4/4',meterTicks:8,first:2,closure:6,cue:'4',closureStart:10,
    elapsed:16,fullElapsed:18,musicalPhase:6,wrongBoundary:4,wrongCue:'3',fullPhase:2},
  transfer:{meter:'3/4',meterTicks:6,first:3,closure:3,cue:'2-and',closureStart:9,
    elapsed:12,fullElapsed:15,musicalPhase:3,wrongBoundary:2,wrongCue:'3',fullPhase:3},
};
const caseNames=Object.keys(fixtures);
const fields=['boundary','closure','cue'];

async function serve(){
  const root=await realpath(process.env.QA_STATIC_DIR||checkout);
  const server=createServer(async(req,res)=>{
    try{
      if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
      const url=decodeURIComponent(new URL(req.url,'http://loopback').pathname);
      if(url==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(path.resolve(root,'.'+url));
      if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
      const data=await readFile(file);
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream',
        'Content-Length':data.length,'Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:data);
    }catch{res.writeHead(404).end();}
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
  return {root,origin:'http://127.0.0.1:'+server.address().port,
    close:()=>new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()))};
}

function installProbe(noCanvas){
  const trace=window.__m411QA={keys:[],taps:[],writes:[],audio:[],history:[]};
  addEventListener('keydown',e=>{if(e.isTrusted)trace.keys.push([e.key,e.target?.id]);},true);
  addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch')trace.taps.push(e.target?.id);},true);
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  for(const name of ['setItem','removeItem','clear']){
    const original=Storage.prototype[name];
    Storage.prototype[name]=function(...args){trace.writes.push([name,args[0]]);return original.apply(this,args);};
  }
  for(const name of ['pushState','replaceState']){
    const original=History.prototype[name];
    History.prototype[name]=function(...args){trace.history.push(name);return original.apply(this,args);};
  }
  addEventListener('hashchange',()=>trace.history.push('hashchange'));
  for(const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
    const Real=globalThis[name];
    if(typeof Real==='function')globalThis[name]=new Proxy(Real,{construct(ctor,args){trace.audio.push(name);return Reflect.construct(ctor,args);}});
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){trace.audio.push('media.play');return play.apply(this,args);};
}

async function openPage(browser,origin,noCanvas){
  const context=await browser.newContext({viewport:{width:320,height:760},hasTouch:!noCanvas,
    forcedColors:noCanvas?'active':'none',reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await context.newPage(),problems=[],requests=[],documents=[];
  try{
    page.setDefaultTimeout(6500);
    page.on('pageerror',e=>problems.push(e.message));
    page.on('console',e=>{if(e.type()==='error')problems.push(e.text());});
    page.on('response',r=>{if(r.status()>=400)problems.push([r.status(),r.url()]);});
    page.on('request',r=>{
      requests.push(r.url());
      if(r.isNavigationRequest())documents.push(r.url());
      if(new URL(r.url()).origin!==origin||r.resourceType()==='media'||!['GET','HEAD'].includes(r.method()))
        problems.push([r.method(),r.resourceType(),r.url()]);
    });
    await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.addInitScript(installProbe,noCanvas);
    A.equal((await page.goto(origin+pagePath))?.status(),200);
    await page.locator('#srp-doors button').first().waitFor({state:'visible'});
    A.ok(await page.locator('#srp-transfer').isDisabled(),'Annex bypassed original transfer gate');
    return {context,page,problems,requests,documents};
  }catch(e){await context.close();throw e;}
}

async function reachAnnex(page,summary){
  A.ok(await summary.isVisible());
  for(let n=0;n<=50;n++){
    if(await summary.evaluate(e=>e===document.activeElement))return n;
    if(n<50)await page.keyboard.press('Tab');
  }
  throw Error('No real forward-Tab path to the closed annex');
}

async function nativeSelect(page,select,value){
  A.ok(await select.isVisible()&&await select.isEnabled());
  const [start,end]=await select.evaluate((el,v)=>[el.selectedIndex,[...el.options].findIndex(x=>x.value===v)],String(value));
  A.ok(end>=0,'missing native option: '+value);
  await select.focus();
  for(let i=0;i<Math.abs(end-start);i++)await page.keyboard.press(start<end?'ArrowDown':'ArrowUp');
  if(await select.inputValue()!==String(value))await page.keyboard.press('Enter');
  A.equal(await select.inputValue(),String(value));
}

async function checkLayout(annex){
  const metrics=await annex.evaluate(el=>({
    width:innerWidth,scroll:document.documentElement.scrollWidth,
    controls:[...el.querySelectorAll('summary,button,select')].filter(e=>e.getClientRects().length).map(e=>{
      const r=e.getBoundingClientRect();return [e.id||e.tagName,r.width,r.height,r.left,r.right];
    }),
  }));
  A.equal(metrics.width,320);A.equal(metrics.scroll,320);
  A.ok(metrics.controls.length>=8,'native parity controls missing');
  for(const [id,w,h,l,r] of metrics.controls)
    A.ok(w>=43.999&&h>=43.999&&l>=-0.1&&r<=320.1,'inaccessible target '+JSON.stringify([id,w,h,l,r]));
  return Math.min(...metrics.controls.map(([,w,h])=>Math.min(w,h)));
}

async function oldSnapshot(p){
  return p.evaluate(()=>Object.fromEntries(
    ['guide','transfer','trace','state','place','result','audio'].map(id=>{
      const n=document.getElementById('srp-'+id);
      return [id,[n.textContent,n.disabled??null,n.getAttribute('aria-pressed'),n.getAttribute('data-pass')]];
    }),
  ));
}

const panel=p=>p.locator('#srp-pickup-loop');
const id=(p,part)=>p.locator('#srp-pl-'+part);
const summary=p=>panel(p).locator(':scope > summary');
const press=(p,part)=>id(p,part).press('Enter');

async function draft(p){
  return Object.fromEntries(await Promise.all([['boundary','boundary'],['closure','tail'],['cue','cue']].map(async ([k,part])=>[k,await id(p,part).inputValue()])));
}
async function noGrade(p){
  A.equal(await id(p,'result').getAttribute('data-passed'),null,'grade was not cleared before next explicit check');
  A.equal(await id(p,'feedback').locator('[data-passed]').count(),0,'individual grade leaked before explicit check');
}
async function noPreview(p){
  A.equal(await id(p,'trace').getAttribute('data-reopen-tick'),null,'preview exists before its explicit button or remained stale after an edit');
}
async function clean(p){
  A.deepEqual(await draft(p),{boundary:'',closure:'',cue:''});
  await noGrade(p);
  await noPreview(p);
}

async function shape(p,closureChoices){
  const canvas=id(p,'canvas');
  await canvas.scrollIntoViewIfNeeded();
  return canvas.evaluate(async (e,opts)=>{
    const r=e.getBoundingClientRect(), {projectPickupLoop}=await import('/src/pickup-loop-scene.js');
    const {choices}=projectPickupLoop(r.width,r.height,opts);
    const data=e.getContext('2d').getImageData(0,0,e.width,e.height).data;
    const colors=new Set();
    for(let i=0;i<data.length;i+=4*91)colors.add(data.slice(i,i+4).join(','));
    return {width:r.width,height:r.height,colors:colors.size,choices};
  },closureChoices);
}
async function geometry(p,closureChoices){
  const {width,height,colors,choices}=await shape(p,closureChoices);
  A.deepEqual(choices.map(x=>x.ticks),closureChoices,'visual route lost a possible printed closure length');
  A.ok(colors>=8,'spatial surface has no meaningful visible trace');
  for(const [i,x] of choices.entries()){
    A.ok(x.width>=43.999&&x.height>=43.999&&x.left>=-0.1&&x.right<=width+0.1&&x.top>=-0.1&&x.bottom<=height+0.1,'small or clipped closure target '+JSON.stringify(x));
    for(const y of choices.slice(i+1))A.ok(
      x.right<=y.left||y.right<=x.left||x.bottom<=y.top||y.bottom<=x.top,'projected targets overlap');
  }
  return {colors,min:Math.min(...choices.map(x=>Math.min(x.width,x.height)))};
}
async function markClosure(p,choices,tick,spatial){
  if(spatial){
    const hit=(await shape(p,choices)).choices.find(x=>x.ticks===tick);
    A.ok(hit,'missing projected closure '+tick);
    await id(p,'canvas').tap({position:{x:hit.x,y:hit.y}});
  }else await nativeSelect(p,id(p,'tail'),tick);
  A.equal((await draft(p)).closure,String(tick),'visual route did not write the same native closure draft');
}

async function grade(p,flags){
  await press(p,'check');
  const seen=await id(p,'feedback').locator('[data-check]').evaluateAll(els=>Object.fromEntries(els.map(e=>[e.dataset.check,e.dataset.passed])));
  A.deepEqual(seen,Object.fromEntries(fields.map((f,i)=>[f,String(flags[i])])),'grade axes changed or were conflated');
  A.equal(await id(p,'result').getAttribute('data-passed'),String(flags.every(Boolean)));
  return flags.map((_,i)=>seen[fields[i]]==='true');
}

async function preview(p,elapsed,musicalPhase,phaseShift,nextBody){
  await press(p,'preview');
  const trace=id(p,'trace');
  A.ok(await trace.isVisible(),'preview never reached the readable trace');
  const raw=await trace.evaluate(e=>['reopenTick','reopenPhase','phaseShift','nextBodyTick','cyclePhase'].map(k=>e.dataset[k]??null));
  A.ok(raw.every(v=>typeof v==='string'&&/^-?\d+$/.test(v)),JSON.stringify(raw));
  const result=raw.map(Number);
  A.deepEqual(result,[elapsed,musicalPhase,phaseShift,nextBody,phaseShift],'elapsed reopening, written phase, and relative phase slip must be distinct');
  const t=(await trace.innerText()).trim();
  A.ok(t.includes(String(elapsed)), 'elapsed reopening is not rendered in visible text: '+t);
  return result;
}

async function playCase(p,key,spatial){
  const f=fixtures[key];
  const choices=key==='guide'?[2,4,6,8]:[1,2,3,6];
  await press(p,'case-'+key);
  A.equal(await id(p,'case-'+key).getAttribute('aria-pressed'),'true');
  await clean(p);
  const scene=spatial?await geometry(p,choices):null;

  await nativeSelect(p,id(p,'boundary'),f.first);
  await nativeSelect(p,id(p,'cue'),f.cue);
  await markClosure(p,choices,f.closure,spatial);
  A.deepEqual(await draft(p),{boundary:String(f.first),closure:String(f.closure),cue:f.cue});
  await noGrade(p);await noPreview(p);
  const matched=await preview(p,f.elapsed,f.musicalPhase,0,f.elapsed+f.first);
  await noGrade(p);
  const check=[];
  check.push(await grade(p,[true,true,true]));

  // A wrong first-downbeat annotation does not physically move the printed downbeat
  // or alter the trace duration; correct duration is not sufficient to pass.
  await nativeSelect(p,id(p,'boundary'),f.wrongBoundary);
  await noGrade(p);await noPreview(p);
  A.deepEqual(await preview(p,f.elapsed,f.musicalPhase,0,f.elapsed+f.first),matched);
  check.push(await grade(p,[false,true,true]));
  await nativeSelect(p,id(p,'boundary'),f.first);

  // Cue count is also independent of elapsed length and the printed boundary.
  await nativeSelect(p,id(p,'cue'),f.wrongCue);
  await noGrade(p);await noPreview(p);
  A.deepEqual(await preview(p,f.elapsed,f.musicalPhase,0,f.elapsed+f.first),matched);
  check.push(await grade(p,[true,true,false]));
  await nativeSelect(p,id(p,'cue'),f.cue);

  await markClosure(p,choices,f.meterTicks,spatial);
  await noGrade(p);await noPreview(p);
  const wrong=await preview(p,f.fullElapsed,0,f.fullPhase,f.fullElapsed+f.first);
  check.push(await grade(p,[true,false,true]));
  return {case:{key,meter:f.meter,boundary:f.first,closure:f.closure,cue:f.cue,matched,fullTail:wrong,checks:check},scene};
}

async function route(browser,origin,noCanvas){
  const {page:p,context,problems,requests,documents}=await openPage(browser,origin,noCanvas);
  try{
    const url=p.url();
    A.equal(await panel(p).evaluate(e=>e.open),false,'annex intercepts original opening');
    A.ok(await id(p,'tail').isHidden());
    // Create a non-default route in the original room, then prove no silent
    // annex action reopens it, modifies the trace, or unlocks its transfer.
    const originalCount=await p.locator('#srp-trace li').count();
    await p.locator('#srp-doors button').first().press('Enter');
    A.equal(await p.locator('#srp-trace li').count(),originalCount+1);
    const old=await oldSnapshot(p);
    const tabs=await reachAnnex(p,summary(p));
    A.ok(tabs>0);
    const requestStart=requests.length;
    await p.keyboard.press('Enter');
    A.equal(await panel(p).evaluate(e=>e.open),true);
    A.ok(await summary(p).evaluate(e=>e===document.activeElement),'opening unexpectedly moved keyboard focus');
    const minTarget=await checkLayout(panel(p));
    A.equal(await panel(p).locator('audio,video,iframe').count(),0);
    A.deepEqual(await panel(p).locator('a[href^="https://"]').evaluateAll(links=>links.map(a=>a.href)),[
      'https://viva.pressbooks.pub/openmusictheory/chapter/simple-meter-and-time-signatures/',
    ]);
    A.equal(await id(p,'canvas').isHidden(),noCanvas);
    A.equal(await id(p,'fallback').isVisible(),noCanvas);
    const results=[];
    for(const k of caseNames)results.push(await playCase(p,k,!noCanvas));
    if(!noCanvas){
      const before=await draft(p), canvas=id(p,'canvas'), c=await canvas.boundingBox();
      await canvas.tap({position:{x:c.width/2,y:10}});
      A.deepEqual(await draft(p),before,'background tap acted as a closure');
    }
    await press(p,'reset');
    await clean(p);
    A.equal(await id(p,'case-transfer').getAttribute('aria-pressed'),'true','reset switched the authored score');
    await summary(p).press('Enter');
    A.equal(await panel(p).evaluate(e=>e.open),false);
    A.deepEqual(await oldSnapshot(p),old,'annex changed original room state');
    A.equal(p.url(),url);
    A.deepEqual(documents,[url]);
    A.deepEqual(requests.slice(requestStart),[],'annex interaction fetched resources');
    A.deepEqual(problems,[],'browser errors or unexpected resources');
    const trace=await p.evaluate(()=>__m411QA);
    A.deepEqual(trace.audio,[],'silent preview started sound');
    A.deepEqual(trace.writes,[],'annex wrote persisted progress');
    A.deepEqual(trace.history,[],'annex changed history');
    const touches=trace.taps.filter(t=>t==='srp-pl-canvas').length;
    A.equal(touches,noCanvas?0:5);
    const checks=trace.keys.filter(([k,id])=>k==='Enter'&&id==='srp-pl-check').length;
    const previews=trace.keys.filter(([k,id])=>k==='Enter'&&id==='srp-pl-preview').length;
    A.equal(checks,8);
    A.equal(previews,8);
    return {tabs,touches,minTarget,checks,previews,cases:results.map(x=>x.case),geometry:results.map(x=>x.scene)};
  }finally{await context.close();}
}

(async()=>{
  const host=await serve();let browser;
  try{
    browser=await type.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const spatial=await route(browser,host.origin,false);
    const fallback=await route(browser,host.origin,true);
    A.deepEqual(spatial.cases,fallback.cases,'spatial and forced-color/noCanvas evidence diverge');
    console.log(JSON.stringify({engine,version:browser.version(),serve:host.root===checkout?'source':'static',
      cases:caseNames,spatial,fallback,noEffects:true}));
  }finally{await browser?.close();await host.close();}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
