'use strict';
const {installPercussionWitness,expectedPercussionHead}=require('./percussion-frame-witness.cjs');
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44999);
const base='http://127.0.0.1:'+port,url=base+'/orchestra-stage.html';
const q=(p,k)=>p.locator('#pcw-'+k),click=(p,k)=>q(p,k).click(),sel=(p,k,v)=>q(p,k).selectOption(String(v));
const text=(p,k,v)=>p.waitForFunction(([k,v])=>document.getElementById('pcw-'+k)?.textContent.includes(v),[k,v]);
async function write(p,k,v){if(await q(p,k).inputValue()!==String(v))await sel(p,k,v);if(await q(p,'write-'+k).isEnabled())await click(p,'write-'+k);}
async function result(p,grade,d){await click(p,'check');a.equal(await q(p,'result').getAttribute('data-pass'),String(grade));if(d)a.match(await q(p,'result').innerText(),d);}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:1});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(installPercussionWitness);
  a.equal((await p.goto(url)).status(),200);
  const level=p.locator('#orch-level');
  await level.press('End');await level.press('ArrowLeft');
  const prior=await level.inputValue();
  const priorOutput=await p.locator('#orch-level-value').innerText();
  await p.locator('#orch-mute').check();
  a.ok(!await q(p,'root').isVisible());
  await q(p,'open').tap();
  const c=q(p,'canvas');await c.waitFor({state:'visible'});
  a.equal(await p.evaluate(()=>document.activeElement.id),'pcw-transport');
  a.equal(await p.locator('.orch-skip').getAttribute('href'),'#pcw-transport');
  a.ok(await q(p,'visual-only').isChecked());
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const cold=await q(p,'draft').innerText(), b=await c.boundingBox();
  a.ok(b.width>=218&&b.height>=430);
  const tap=await p.evaluate(async({w,h})=>{
   const [{projectPercussionChangeWalk},{getStudy}]=await Promise.all([import('/src/percussion-change-walk-scene.js'),import('/src/percussion-change-walk-model.js')]);
   return projectPercussionChangeWalk(w,h,getStudy('guide')).targets.find(x=>x.value==='west');
  },{w:Math.round(b.width),h:Math.round(b.height)});
  await c.tap({position:{x:tap.x,y:tap.y}});
  a.equal(await q(p,'pad').inputValue(),'west');a.equal(await q(p,'draft').innerText(),cold);
  a.ok(!(await p.evaluate(()=>pcwProof.lastFrameText)).includes('当前已装鼓'));
  await c.press('ArrowRight');a.equal(await q(p,'pad').inputValue(),'east');
  await write(p,'pad','east');
  a.ok((await p.evaluate(()=>pcwProof.lastFrameText)).includes('当前已装鼓'));
  await write(p,'departure',17);await write(p,'cue','oboe');await result(p,true);
  await write(p,'departure',18);await result(p,false,/晚于所选提示的起点/);
  await write(p,'departure',15);await result(p,false,/仍在主动演奏/);
  await click(p,'play-draft');await text(p,'status','仅看');
  a.equal(await p.evaluate(()=>pcwProof.contexts.length),0);
  await click(p,'stop');a.match(await q(p,'proof').innerText(),/尚无/);
  await p.locator('[data-pcw-study=transfer]').click();
  await write(p,'pad','east');await write(p,'departure',9);await write(p,'cue','early');
  await result(p,false,/不属于指定的真实声部时窗/);
  await write(p,'cue','cue-copy');await result(p,false,/小字提示不能增加声音/);
  await write(p,'pad','west');await write(p,'departure',10);await write(p,'cue','flute');await result(p,true);
  await q(p,'visual-only').uncheck();
  await click(p,'play-draft');await text(p,'status','正在呈现');
  await p.waitForFunction(()=>pcwProof.heads.some(x=>x.ms>2812.5&&x.ms<2937.5),null,{timeout:8500})
   .catch(err=>{throw new Error('No eligible same-draw walk sample: '+err.message);});
  const mid=await p.evaluate(()=>pcwProof.heads.find(x=>x.ms>2812.5&&x.ms<2937.5));
  const [xx,yy]=expectedPercussionHead(mid);
  a.ok(Number.isFinite(mid.paintMs)&&mid.paintMs>=mid.ms-1e-6&&Number.isInteger(mid.frame),JSON.stringify(mid));
  a.ok(Math.hypot(mid.x-xx,mid.y-yy)<4,JSON.stringify({mid,xx,yy}));
  await text(p,'status','实际呈现完整结束');
  a.equal(await p.evaluate(()=>pcwProof.contexts.length),1,'This fixture signs exactly one audible run on one context');
  a.deepEqual(await p.evaluate(()=>pcwProof.starts.map(x=>x[0])),['buffer','osc','osc','osc','buffer']);
  a.match(await q(p,'proof').innerText(),/当前换位/);
  const done=await q(p,'draft').innerText();
  await click(p,'back');
  a.equal(await p.evaluate(()=>document.activeElement.id),'pcw-open');
  a.equal(await p.locator('.orch-skip').getAttribute('href'),'#orch-console');
  a.equal(await level.inputValue(),prior);
  a.equal(await p.locator('#orch-level-value').innerText(),priorOutput);
  await click(p,'open');await c.waitFor({state:'visible'});a.equal(await q(p,'draft').innerText(),done);
  await p.locator('.orch-bar a').first().click();await p.waitForURL(base+'/');
  await p.goBack();await p.waitForURL(url);a.ok(!await q(p,'root').isVisible());
  await click(p,'open');await c.waitFor({state:'visible'});a.equal(await q(p,'draft').innerText(),cold);
  for(const mode of ['forced','noCanvas']){
   const p2=await browser.newPage({viewport:{width:320,height:568},reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none'});
   await p2.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   if(mode==='noCanvas')await p2.addInitScript(()=>{
    const orig=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='pcw-canvas'?null:orig.apply(this,args);};
   });
   await p2.goto(url);await click(p2,'open');await q(p2,'fallback').waitFor({state:'visible'});
   a.ok(!await q(p2,'canvas').isVisible());a.equal(await p2.evaluate(()=>matchMedia('(forced-colors:active)').matches),mode==='forced');
   await write(p2,'pad','east');await write(p2,'departure',16);await write(p2,'cue','cello');await result(p2,true);
   await p2.close();
  }
  a.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,width:320,nativeOscillators:3,nativePercussion:2,actualWalkDrawing:{at:mid.ms,paintReadAt:mid.paintMs,x:mid.x,y:mid.y},quietNoContext:true,sameEntryCanMissCue:true,legacyDraftAndTrueBack:true,hardware:false}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
