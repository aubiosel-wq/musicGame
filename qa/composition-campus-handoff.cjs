'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||45003);
const base='http://127.0.0.1:'+port,wing=base+'/composition-study-wing.html',arc=base+'/composition-practice-arcade.html';
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
 let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  for(const mode of ['normal','noCanvas']){
   const p=await browser.newPage({viewport:{width:320,height:568},reducedMotion:'reduce',hasTouch:true});
   const errors=[],headers=[],plinth=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',async route=>{
    const req=route.request(),href=new URL(req.url());
    if(href.origin!==base)return route.abort();
    if(href.pathname==='/composition-practice-arcade.html')headers.push(await req.allHeaders());
    if(href.pathname==='/src/arcade-graphic-score-game.js')plinth.push(href.pathname);
    return route.continue();
   });
   await p.addInitScript(mode=>{
    const ac=window.AudioContext||window.webkitAudioContext;
    if(ac){
     window.mappingAudio=0;
     class Marked extends ac {constructor(...args){super(...args);window.mappingAudio++;}}
     if(window.AudioContext)window.AudioContext=Marked;
     if(window.webkitAudioContext)window.webkitAudioContext=Marked;
    }
    if(mode==='noCanvas'){
     const orig=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(...args){return ['csw-canvas','cpa-canvas','gsp-canvas'].includes(this.id)?null:orig.apply(this,args);};
    }
   },mode);
   await p.goto(wing+'?localprobe=public#route');
   const link=p.locator('[data-activity="arcade-graphic-score-plinth"]');
   await link.waitFor({state:'visible'});
   a.equal(await link.count(),1);
   a.equal(await link.getAttribute('href'),'/composition-practice-arcade.html');
   a.equal(await link.getAttribute('rel'),'noreferrer');
   a.ok(await link.evaluate(e=>e.closest('[data-slot]').dataset.slot==='CM-312'&&e.closest('[data-evidence]').dataset.evidence==='next'&&
    !e.hasAttribute('data-room')&&e.getBoundingClientRect().height>=44));
   a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
   if(mode==='noCanvas')a.ok(await p.locator('#csw-fallback').isVisible());
   const saved=await p.evaluate(()=>Object.entries(localStorage));
   await link.press('Enter');await p.waitForURL(arc);
   const c=p.locator('#cpa-canvas'), entry=p.locator('#cpa-plinth-open');
   const q=p.locator('#gsp-root');
   a.equal(await c.getAttribute('data-waypoint'),'entry');
   a.equal(await c.getAttribute('data-state'),'stationary');
   a.ok(await q.isHidden()&&await entry.isHidden());
   a.ok(await p.locator('#cpa-enter').isDisabled());
   if(mode==='noCanvas')a.ok(await p.locator('#cpa-fallback').isVisible());
   a.equal(await p.evaluate(()=>document.referrer),'');
   a.ok(headers.length===1&&!headers[0].referer);
   a.deepEqual(await p.evaluate(()=>Object.entries(localStorage)),saved);
   await entry.evaluate(e=>e.click()); // intentionally no trusted entry on arrival
   a.ok(await q.isHidden());a.deepEqual(plinth,[]);
   await p.locator('#cpa-moves [data-direction=north]').press('Enter');
   a.equal(await c.getAttribute('data-waypoint'),'concourse');a.ok(await entry.isVisible());a.ok(await q.isHidden());
   await entry.press('Enter');await p.locator('#gsp-transport').waitFor({state:'visible'});
   a.equal(await p.evaluate(()=>document.activeElement.id),'gsp-transport');
   if(mode==='noCanvas')a.ok(await p.locator('#gsp-fallback').isVisible());
   a.match(await p.locator('#gsp-receipts').innerText(),/实现 A：尚无；实现 B：尚无/);
   a.ok(await p.locator('#gsp-check').isDisabled());
   a.equal(await p.evaluate(()=>window.mappingAudio),0);
   a.deepEqual(await p.evaluate(()=>Object.entries(localStorage)),saved);
   a.equal(plinth.length,1);
   a.deepEqual(errors,[]);await p.close();
  }
  console.log(JSON.stringify({engine,width:320,fixedCampusLink:true,noIncomingReferrer:true,nativeFallback:true,entryNotUnsolicited:true,concourseExplicitAccess:true,coverageUnchanged:true}));
 }finally{if(browser)await browser.close();server.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
