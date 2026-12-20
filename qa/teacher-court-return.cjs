'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||45004);
const base='http://127.0.0.1:'+port,url=base+'/teacher-preparation-court.html',q=(p,k)=>p.locator('#tpc-'+k),g=(p,k)=>p.locator('#eob-'+k);
const move=(p,dir)=>p.locator('#tpc-moves [data-direction='+dir+']').press('Enter');
const stationary=p=>p.waitForFunction(()=>document.querySelector('#tpc-canvas').dataset.motion==='stationary');
const toward=(p,m)=>p.waitForFunction(m=>document.querySelector('#tpc-canvas').dataset.motion===m,m);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({viewport:{width:320,height:568},deviceScaleFactor:1,hasTouch:true});
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype,ellipse=proto.ellipse;
   window.courtTrace=[];window.courtAudio=0;
   proto.ellipse=function(x,y,rx,ry,...args){
    ellipse.call(this,x,y,rx,ry,...args);
    if(this.canvas.id==='tpc-canvas'&&Math.abs(rx/ry-38/39)<1e-9){
     window.courtTrace.push({x,y,phase:this.canvas.dataset.motion,t:performance.now()});
    }
   };
   const ac=window.AudioContext||window.webkitAudioContext;
   if(ac){class Measured extends ac{constructor(...args){super(...args);window.courtAudio++;}}
    if(window.AudioContext)window.AudioContext=Measured;if(window.webkitAudioContext)window.webkitAudioContext=Measured;}
  });
  await p.goto(url);
  await move(p,'right');await stationary(p);
  a.ok(await g(p,'open').isVisible());const source=await q(p,'position').innerText();
  await g(p,'open').press('Enter');await g(p,'transport').waitFor({state:'visible'});
  for(const [k,v] of [['seam-tick','2'],['seam-relation','attack'],['rest-start','4'],['rest-end','6']])await g(p,k).selectOption(v);
  await g(p,'lock').press('Enter');await g(p,'inspect').press('Enter');
  a.match(await g(p,'proof').innerText(),/主动查过记录：A/);
  const keep=await g(p,'proof').innerText();
  const saved=await p.evaluate(()=>Object.entries(localStorage));await g(p,'back').press('Enter');
  await q(p,'canvas').scrollIntoViewIfNeeded();
  await p.evaluate(()=>{window.courtTrace=window.courtTrace.slice(-1);});
  const start=await p.evaluate(()=>courtTrace.at(-1));
  await move(p,'left');
  await toward(p,'outward');
  await p.waitForFunction(({x,y})=>courtTrace.some(f=>f.phase==='outward'&&Math.hypot(f.x-x,f.y-y)>6),start);
  await q(p,'canvas').press('Escape');await toward(p,'returning');
  a.ok(await q(p,'stop').isDisabled());a.ok(await g(p,'open').isHidden());a.equal(await q(p,'enter').getAttribute('href'),null);
  const log=await p.evaluate(()=>courtTrace),first=log.findIndex(r=>r.phase==='returning');
  a.ok(first>0);
  const before=log[first-1],after=log[first];
  a.ok(distance(after,start)>5);
  a.ok(distance(before,after)<1.75+.10*Math.max(0,after.t-before.t),JSON.stringify({before,after,delta:distance(before,after)}));
  await stationary(p);a.equal(await q(p,'position').innerText(),source);
  const allTrace=await p.evaluate(()=>courtTrace);
  const reverse=allTrace.filter(f=>f.phase==='returning');
  a.ok(reverse.length>=3);a.ok(distance(start,reverse.at(-1))<distance(start,reverse[0]));
  a.ok(distance(start,allTrace.at(-1))<1e-6);
  await g(p,'open').press('Enter');await g(p,'transport').waitFor({state:'visible'});
  a.equal(await g(p,'proof').innerText(),keep);a.ok(await g(p,'lock').isDisabled());
  a.deepEqual(await p.evaluate(()=>Object.entries(localStorage)),saved);a.equal(await p.evaluate(()=>courtAudio),0);
  await g(p,'back').press('Enter');
  await p.locator('.tpc-top nav a').first().click();await p.waitForURL(base+'/');await p.goBack();await p.waitForURL(url);
  await stationary(p);a.ok(await g(p,'open').isHidden());a.match(await q(p,'position').innerText(),/备课桌/);
  await move(p,'right');await stationary(p);await g(p,'open').press('Enter');await g(p,'transport').waitFor({state:'visible'});
  a.ok(await g(p,'observe-group').isHidden());a.match(await g(p,'proof').innerText(),/主动查过记录：尚无/);
  await p.close();

  const late=await browser.newPage({viewport:{width:320,height:568}});
  await late.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  let release,seen;
  const firstRequest=new Promise(r=>{seen=r;});
  const hold=new Promise(r=>{release=r;});
  await late.route('**/src/rehearsal-rubric-game.js',async route=>{seen();await hold;await route.continue();});
  await late.goto(url);await move(late,'right');await stationary(late);
  await g(late,'open').press('Enter');await firstRequest;
  await move(late,'left');await toward(late,'outward');
  await late.waitForTimeout(240);await q(late,'canvas').press('Escape');await toward(late,'returning');await stationary(late);
  const ready=late.waitForResponse(r=>r.url().endsWith('/src/rehearsal-rubric-game.js'));
  release();await ready;
  await late.waitForFunction(()=>!document.querySelector('#eob-open').hasAttribute('aria-busy'));
  a.equal(await g(late,'open').getAttribute('aria-expanded'),'false');
  a.ok(await g(late,'root').isHidden());a.match(await q(late,'position').innerText(),/排练核对廊/);
  await g(late,'open').press('Enter');await g(late,'transport').waitFor({state:'visible'});
  a.match(await g(late,'proof').innerText(),/完整合成呈现：尚无/);
  await late.close();
  console.log(JSON.stringify({engine,edge:'rehearsal→bench',before,after,trace:reverse.length,settledOriginal:true,staleOptionalOpenRejected:true,authoredEvidenceRetained:true,coldNavigationCleared:true,hardware:false}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
