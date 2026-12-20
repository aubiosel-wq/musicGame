'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||45007);
const base='http://127.0.0.1:'+port,url=base+'/foreground-reduction-desk.html';
const q=(p,k)=>p.locator('#nvl-'+k), click=(p,k)=>q(p,k).click(), sel=(p,k,v)=>q(p,k).selectOption(String(v));
const status=(p,t)=>p.waitForFunction(t=>document.querySelector('#nvl-status').textContent.includes(t),t);
async function write(p,lane,i,value){
 await sel(p,'lane',lane);await sel(p,'index',i);if(await q(p,'event').inputValue()!==value)await sel(p,'event',value);
 if(await q(p,'write-pin').isEnabled())await click(p,'write-pin');
}
async function direction(p,value){await sel(p,'direction',value);if(await q(p,'write-direction').isEnabled())await click(p,'write-direction');}
async function branch(p,lane,value){await sel(p,'lane',lane);await sel(p,'branch',value);if(await q(p,'write-branch').isEnabled())await click(p,'write-branch');}
async function writeFull(p,id){
 const g=id==='guide';
 for(const [lane,pins] of [
  ['parent',g?['u0','u2','u6']:['u0','u3','u7']],
  ['upper',g?['u0','u1','u2']:['u0','u1','u3']],
  ['bass',g?['b0','b2','b3']:['b3','b4','b5']],
 ])for(const [i,pin] of pins.entries())await write(p,lane,i,pin);
 await direction(p,g?'fall':'rise');
 await branch(p,'upper','first');await branch(p,'bass',g?'first':'second');
}
const grade=p=>q(p,'result').getAttribute('data-pass');
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({viewport:{width:320,height:568},deviceScaleFactor:1,hasTouch:true});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(()=>{
   const AC=window.AudioContext||window.webkitAudioContext;window.nvlTrace={contexts:0,starts:[],cuts:0};
   if(!AC)return;
   class Native extends AC{
    constructor(...args){super(...args);window.nvlTrace.contexts++;}
    createOscillator(){
     const n=super.createOscillator(),on=n.start.bind(n), off=n.stop.bind(n);
     n.start=t=>{on(t);window.nvlTrace.starts.push([t,n.type]);};
     n.stop=(...args)=>{off(...args);if(!args.length)window.nvlTrace.cuts++;};return n;
    }
   }
   if(window.AudioContext)window.AudioContext=Native;
   if(window.webkitAudioContext)window.webkitAudioContext=Native;
  });
  a.equal((await p.goto(url)).status(),200);
  const frd=k=>p.locator('#frd-'+k);
  await frd('frame').selectOption('f1');await frd('lane').selectOption('upper');await frd('source-event').selectOption('u1');await frd('commit').press('Enter');
  a.ok(await frd('reduction').locator('[data-source-id="u1"]').count()>0);
  const legacy=await frd('reduction').innerText();
  await frd('muted').check();
  a.ok(await q(p,'root').isHidden());
  await q(p,'open').tap();
  const c=q(p,'canvas');await c.waitFor({state:'visible'});
  a.equal(await p.evaluate(()=>document.activeElement.id),'nvl-transport');
  a.ok(await q(p,'visual-only').isChecked());
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  a.equal(await p.locator('.frd-skip').getAttribute('href'),'#nvl-transport');
  const cold=await q(p,'draft').innerText(),b=await c.boundingBox();
  a.ok(b.width>238 && b.height>=470);
  const target=await p.evaluate(async()=>{
   const el=document.querySelector('#nvl-canvas'),{projectNestedVoiceLinks}=await import('/src/nested-voice-links-scene.js');
   const {getStudy,emptyDraft,graphView}=await import('/src/nested-voice-links-model.js');
   const id='guide',shape=projectNestedVoiceLinks(el.clientWidth,el.clientHeight,getStudy(id),{distance:'overview',graph:graphView(id,emptyDraft(id))});
   const t=shape.targets.find(x=>x.kind==='lane'&&x.value==='bass'&&x.index===2);
   return {x:t.x+t.w/2+el.clientLeft,y:t.y+t.h/2+el.clientTop,w:t.w,h:t.h};
  });
  a.ok(target.w>=44&&target.h>=44);
  await c.tap({position:{x:target.x,y:target.y}});
  a.equal(await q(p,'lane').inputValue(),'bass');a.equal(await q(p,'index').inputValue(),'2');
  a.equal(await q(p,'draft').innerText(),cold);a.equal(await p.evaluate(()=>nvlTrace.starts.length),0);
  await c.press('ArrowRight');await status(p,'切换近看范围');
  a.match(await q(p,'view-note').innerText(),/\[9, 24\).*还未写两端/);
  a.equal(await p.locator('[data-nvl-view=second]').getAttribute('aria-pressed'),'true');
  a.equal(await q(p,'draft').innerText(),cold);
  await writeFull(p,'guide');await click(p,'check');a.equal(await grade(p),'true');
  await write(p,'parent',1,'u4');await click(p,'check');a.equal(await grade(p),'false');
  a.match(await q(p,'result').innerText(),/音型方向与固定低音支撑：请复核/);
  await write(p,'parent',1,'u2');await click(p,'check');a.equal(await grade(p),'true');
  await q(p,'visual-only').uncheck();await sel(p,'scope','all');
  await click(p,'play');await status(p,'正在呈现');
  a.equal(await p.evaluate(()=>nvlTrace.starts.length),15);
  await click(p,'stop');a.match(await q(p,'proof').innerText(),/尚无/);
  await sel(p,'scope','upper');
  await click(p,'play');await status(p,'完整呈现结束。');
  a.match(await q(p,'proof').innerText(),/完整原上声/);
  a.equal(await p.evaluate(()=>nvlTrace.starts.length),22);
  await branch(p,'bass','second');await click(p,'check');a.equal(await grade(p),'false');
  a.match(await q(p,'result').innerText(),/低音短组：归入实际覆盖它的分支：请复核/);
  a.match(await q(p,'proof').innerText(),/完整原上声/);
  await p.locator('[data-nvl-study=transfer]').click();
  await writeFull(p,'transfer');await click(p,'check');a.equal(await grade(p),'true');
  await write(p,'upper',1,'u4');await click(p,'check');a.equal(await grade(p),'false');
  a.match(await q(p,'result').innerText(),/上声短组：来源、时序与经过关系：请复核/);
  await write(p,'upper',1,'u2');await click(p,'check');a.equal(await grade(p),'true');
  const done=await q(p,'draft').innerText();
  await click(p,'back');a.equal(await p.evaluate(()=>document.activeElement.id),'nvl-open');
  a.equal(await frd('reduction').innerText(),legacy);a.equal(await p.locator('.frd-skip').getAttribute('href'),'#frd-stage');
  await click(p,'open');await c.waitFor({state:'visible'});a.equal(await q(p,'draft').innerText(),done);
  await p.locator('.frd-bar a').first().click();await p.waitForURL(base+'/index.html');
  await p.goBack();await p.waitForURL(url);a.ok(await q(p,'root').isHidden());
  await click(p,'open');await c.waitFor();a.equal(await q(p,'draft').innerText(),cold);
  for(const mode of ['forced','noCanvas']){
   const n=await browser.newPage({viewport:{width:320,height:568},reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none'});
   await n.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   if(mode==='noCanvas')await n.addInitScript(()=>{
    const real=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='nvl-canvas'?null:real.apply(this,args);};
   });
   await n.goto(url);await click(n,'open');await q(n,'fallback').waitFor({state:'visible'});
   a.equal(await n.evaluate(()=>matchMedia('(forced-colors:active)').matches),mode==='forced');
   await writeFull(n,'guide');await click(n,'check');a.equal(await grade(n),'true');await n.close();
  }
  a.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,width:320,explicitAuthoring:true,zoomDoesNotWrite:true,pitchDuplicateFoil:true,correctMotionWrongBranch:true,scopesPlayWholeSource:true,oldDraftAndColdHistory:true,hardware:false}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
