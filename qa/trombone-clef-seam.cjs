'use strict';
const a=require('node:assert/strict'), pw=require('playwright'), {spawn}=require('node:child_process'), {resolve}=require('node:path');
const root=resolve(__dirname,'..'), engine=process.env.QA_BROWSER||'chromium', port=Number(process.env.QA_PORT||44995);
const base='http://127.0.0.1:'+port,url=base+'/trombone-slide-studio.html';
const loc=(p,k)=>p.locator('#tcw-'+k),click=(p,k)=>loc(p,k).click(),sel=(p,k,v)=>loc(p,k).selectOption(String(v));
const status=(p,s)=>p.waitForFunction(s=>document.querySelector('#tcw-status').textContent.includes(s),s);
const flags=p=>loc(p,'result').getAttribute('data-pass');
async function writeSlot(p,i,staff,alter,position,partial){
 await sel(p,'slot',i);await sel(p,'staff',staff);await sel(p,'alter',alter);await click(p,'write-staff');
 await sel(p,'position',position);await sel(p,'partial',partial);await click(p,'write-slide');
}
async function join(p,val){await sel(p,'join',val);await click(p,'write-join');}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({viewport:{width:320,height:568},deviceScaleFactor:1,hasTouch:true});
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(()=>{
   window.tcwNative=[];window.tcwCuts=[];window.tcwContexts=[];window.tcwBuses=[];
   const AC=window.AudioContext||window.webkitAudioContext;
   if(!AC)return;
   class Instrumented extends AC {
    constructor(...args){super(...args);window.tcwContexts.push(this);this.firstBus=true;}
    createGain(){
     const n=super.createGain(),disconnect=n.disconnect.bind(n);
     if(this.firstBus){
      this.firstBus=false;
      n.disconnect=(...args)=>{window.tcwBuses.push(this.currentTime);return disconnect(...args);};
     }
     return n;
    }
    createOscillator(){
     const n=super.createOscillator(), start=n.start.bind(n), stop=n.stop.bind(n);
     const row={start:null,end:null,cut:null};
     n.start=t=>{start(t);row.start=t;window.tcwNative.push(row);};
     n.stop=(...xs)=>{stop(...xs);if(xs.length)row.end=xs[0];else{row.cut=this.currentTime;window.tcwCuts.push(row.cut);}};
     return n;
    }
   }
   if(window.AudioContext)window.AudioContext=Instrumented;
   if(window.webkitAudioContext)window.webkitAudioContext=Instrumented;
  });
  a.equal((await p.goto(url)).status(),200);
  await p.locator('[data-study="transfer"]').click();
  await p.locator('#tst-position').selectOption('4');await p.locator('#tst-partial').selectOption('4');
  await p.locator('#tst-commit').click();
  const old=await p.locator('#tst-draft').innerText();
  a.match(old,/第 4 把位/);
  a.equal(await p.locator('[data-study="transfer"]').getAttribute('aria-pressed'),'true');
  const saved=await p.evaluate(()=>localStorage.getItem('overtone-academy-v1'));
  await p.locator('#tst-visual-only').check();
  a.ok(!await loc(p,'root').isVisible());
  await loc(p,'open').tap();
  await loc(p,'canvas').waitFor({state:'visible'});
  a.ok(await loc(p,'visual-only').isChecked());
  a.equal(await p.evaluate(()=>document.activeElement.id),'tcw-transport');
  a.equal(await p.locator('.tst-skip').getAttribute('href'),'#tcw-transport');
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  a.match(await loc(p,'brief').innerText(),/低音谱号 → 次中音谱号 · 目标实音 D4 · 1920/);
  const cold=await loc(p,'draft').innerText(), c=loc(p,'canvas'), b=await c.boundingBox();
  a.ok(b.width>=211&&b.height>=512);
  await c.tap({position:{x:Math.round(b.width*.75),y:32}});
  a.equal(await loc(p,'slot').inputValue(),'1');a.equal(await loc(p,'draft').innerText(),cold);
  await c.focus();await p.keyboard.press('Home');await p.keyboard.press('ArrowUp');
  a.equal(await loc(p,'slot').inputValue(),'0');a.equal(await loc(p,'staff').inputValue(),'0');
  a.equal(await loc(p,'draft').innerText(),cold);
  await c.tap({position:{x:Math.round(b.width*.5),y:Math.round(b.height-32)}});
  a.equal(await loc(p,'partial').inputValue(),'5');a.equal(await loc(p,'draft').innerText(),cold);
  await click(p,'play-reference');await status(p,'仅看时序');await click(p,'stop');
  a.equal(await p.evaluate(()=>window.tcwContexts.length),0);
  a.match(await loc(p,'proof').innerText(),/原稿：尚未完整播放/);
  await loc(p,'visual-only').uncheck();
  await click(p,'play-reference');await status(p,'正在呈现');
  await p.waitForFunction(()=>window.tcwContexts[0]?.currentTime>=window.tcwNative[0]?.start+.02);
  a.equal(await p.evaluate(()=>window.tcwNative.length),5);
  await click(p,'stop');
  const stopped=await p.evaluate(()=>({cuts:window.tcwCuts,buses:window.tcwBuses,sources:window.tcwNative}));
  a.equal(stopped.buses.length,1);a.ok(stopped.cuts.length>=1);
  a.ok(stopped.sources.every(x=>x.cut!==null||x.end<=stopped.buses[0]+.005));
  a.match(await loc(p,'proof').innerText(),/原稿：尚未完整播放/);
  await click(p,'play-reference');await status(p,'实际呈现完整结束');
  a.match(await loc(p,'proof').innerText(),/原稿：已完整播放；当前草稿：尚无完整播放/);
  await writeSlot(p,0,11,0,1,5);await writeSlot(p,1,11,0,1,5);await join(p,'tie');
  await click(p,'check');a.equal(await flags(p),'false');
  a.match(await loc(p,'result').innerText(),/谱面读出的实音：请复核/);
  await writeSlot(p,1,7,0,4,6);await click(p,'check');a.equal(await flags(p),'false');
  a.match(await loc(p,'result').innerText(),/把位与分音响出的目标音：符合/);
  a.match(await loc(p,'result').innerText(),/接缝两边的同一配置：请复核/);
  await click(p,'play-instrument');await status(p,'正在呈现');a.match(await loc(p,'status').innerText(),/不能连成一个持续音/);await click(p,'stop');
  await writeSlot(p,0,11,0,4,6);await click(p,'check');a.equal(await flags(p),'true');
  await click(p,'play-written');await status(p,'实际呈现完整结束');
  a.match(await loc(p,'proof').innerText(),/当前草稿：听谱面已完整播放/);
  await p.locator('[data-tcw-study="transfer"]').click();
  a.match(await loc(p,'brief').innerText(),/次中音谱号 → 低音谱号 · 目标实音 C4 · 1650/);
  await writeSlot(p,0,6,0,6,6);await writeSlot(p,1,9,1,6,6);await join(p,'attack');
  await click(p,'check');a.equal(await flags(p),'false');
  a.match(await loc(p,'result').innerText(),/谱面读出的实音：符合/);
  a.match(await loc(p,'result').innerText(),/谱号与准确写法：请复核/);
  await writeSlot(p,1,10,0,6,6);await click(p,'check');a.equal(await flags(p),'true');
  const before=await loc(p,'draft').innerText();
  await click(p,'back');
  a.equal(await p.evaluate(()=>document.activeElement.id),'tcw-open');
  a.equal(await p.locator('#tst-draft').innerText(),old);
  a.equal(await p.locator('[data-study="transfer"]').getAttribute('aria-pressed'),'true');
  a.equal(await p.evaluate(()=>localStorage.getItem('overtone-academy-v1')),saved);
  a.equal(await p.locator('.tst-skip').getAttribute('href'),'#tst-controls');
  await click(p,'open');await loc(p,'canvas').waitFor({state:'visible'});a.equal(await loc(p,'draft').innerText(),before);
  await p.locator('.tst-nav a').first().click();await p.waitForURL(base+'/index.html');
  await p.goBack();await p.waitForURL(url);
  a.ok(!await loc(p,'root').isVisible());
  await click(p,'open');await loc(p,'canvas').waitFor({state:'visible'});a.equal(await loc(p,'draft').innerText(),cold);
  for(const mode of ['forced','noCanvas']){
   const q=await browser.newPage({viewport:{width:320,height:568}, reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none'});
   await q.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   if(mode==='noCanvas')await q.addInitScript(()=>{
    const native=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='tcw-canvas'?null:native.apply(this,args);};
   });
   await q.goto(url);await click(q,'open');await loc(q,'fallback').waitFor({state:'visible'});
   a.ok(!await loc(q,'canvas').isVisible());
   a.equal(await q.evaluate(()=>matchMedia('(forced-colors:active)').matches),mode==='forced');
   await writeSlot(q,0,11,0,1,5);await writeSlot(q,1,7,0,1,5);await join(q,'tie');await click(q,'check');a.equal(await flags(q),'true');
   await q.close();
  }
  console.log(JSON.stringify({engine,width:320,trustedTouch:true,referenceVsDraftEvidence:true,nativeStop:true,clefFoils:true,quietNoPreferenceWrite:true,coldBack:true,forcedAndNoCanvasSeparate:true,onlySoftware:true}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
