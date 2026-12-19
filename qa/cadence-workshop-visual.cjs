const {spawn}=require('node:child_process'),{once}=require('node:events'),{join}=require('node:path');
const assert=require('node:assert/strict'),pw=require('playwright');
const port=+(process.env.QA_PORT||5444),base='http://127.0.0.1:'+port;
const q=p=>k=>p.locator('#cad-'+k);
async function boot(p,{deny=false}={}){
 if(deny)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const outside=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 assert.equal((await p.goto(base+'/cadence-workshop.html')).status(),200);await q(p)('tick').locator('option').nth(5).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);};
}
async function clickTime(p,t,method){
 const $=q(p),cv=$('canvas');
 await cv.scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.getElementById('cad-canvas').width>255);
 const locate=()=>p.evaluate(async tick=>{
  const e=document.getElementById('cad-canvas'),r=e.getBoundingClientRect();
  const {publicMeta,newDraft}=await import('/src/cadence-workshop-model.js');
  const {projectCadenceWorkshop}=await import('/src/cadence-workshop-scene.js');
  const meta=publicMeta('guide'),tool=document.getElementById('cad-tool').value;
  const proj=projectCadenceWorkshop(e.clientWidth,e.clientHeight,{meta,draft:newDraft('guide','a'),tool,selection:{tick:null}},{page:0});
  const c=proj.controls.find(x=>x.kind==='tick'&&x.tick===tick);
  return c&&{x:r.x+e.clientLeft+c.x,y:r.y+e.clientTop+c.y,w:c.w,h:c.h};
 },t);
 let a=await locate();assert.ok(a&&a.w>=46&&a.h>=46,JSON.stringify(a));
 if(!await p.evaluate(a=>document.elementFromPoint(a.x,a.y)?.id==='cad-canvas',a)){
  await p.evaluate(a=>scrollBy(0,a.y-innerHeight*.79),a);a=await locate();
 }
 assert.ok(await p.evaluate(a=>document.elementFromPoint(a.x,a.y)?.id==='cad-canvas',a),JSON.stringify(a));
 await (method==='touch'?p.touchscreen.tap(a.x,a.y):p.mouse.click(a.x,a.y));
}
const mark=(p,k)=>q(p)('score').locator('[data-marker="'+k+'"]');
async function mobile(browser){
 const p=await browser.newPage({viewport:{width:320,height:760},hasTouch:true,reducedMotion:'reduce'}),end=await boot(p),$=q(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
 assert.equal(await $('controls').evaluate(e=>getComputedStyle(e).position),'sticky');
 assert.ok(await $('check').isDisabled());assert.ok(await $('play-promised').isDisabled());assert.ok(await $('play-actual').isDisabled());
 assert.equal(await $('score').locator('[data-event]').count(),0);assert.equal(await $('notation-data').textContent(),'');
 await $('canvas').scrollIntoViewIfNeeded();const initial=await $('canvas').evaluate(x=>x.toDataURL());
 await $('take').selectOption('b');const next=await $('canvas').evaluate(x=>x.toDataURL());assert.equal(initial,next,'blank A and B exact same image');
 await $('take').selectOption('a');
 await clickTime(p,1,'touch');assert.equal(await $('tick').inputValue(),'1');assert.equal(await mark(p,'promised').count(),0);
 assert.match(await $('selection').innerText(),/尚未写入/);
 await $('commit').press('Enter');assert.equal(await mark(p,'promised').getAttribute('data-tick'),'1');
 await $('tool').selectOption('actual');await $('tick').selectOption('1');await $('commit').press('Enter');
 assert.equal(await mark(p,'actual').getAttribute('data-tick'),'1');assert.equal(await mark(p,'promised').getAttribute('data-tick'),'1');
 assert.notEqual(await mark(p,'actual').getAttribute('d'),await mark(p,'promised').getAttribute('d'));
 assert.ok(await $('play-promised').isDisabled());assert.ok(await $('play-actual').isDisabled());
 await $('tool').selectOption('bassBefore');assert.ok(await $('event').isDisabled());assert.ok(await $('commit').isDisabled());
 await $('notation-toggle').press('Enter');assert.equal(await $('notation-toggle').getAttribute('aria-expanded'),'true');
 assert.ok(await $('score').locator('[data-event][data-line=bass][data-midi]').count()>0);
 assert.ok(await $('score').locator('[data-event][data-line=soprano][data-midi]').count()>0);
 assert.ok(await $('score').locator('[data-event][data-line=inner][data-midi]').count()>0);
 assert.ok(await $('play-promised').isEnabled());assert.ok(await $('play-actual').isEnabled());
 if(process.env.QA_VISUAL_OUTPUT){
   const files=process.env.QA_VISUAL_OUTPUT;await $('canvas').scrollIntoViewIfNeeded();
   await $('canvas').screenshot({path:join(files,'M209-320-explicit-notation.png')});
   await $('score').screenshot({path:join(files,'M209-320-paper.png')});
 }
 await $('notation-toggle').press('Enter');assert.equal(await $('notation-toggle').getAttribute('aria-expanded'),'false');
 assert.equal(await $('notation-data').textContent(),'');assert.equal(await $('score').locator('[data-event]').count(),0);
 await $('take').selectOption('b');assert.equal(await mark(p,'promised').count(),0);
 assert.ok(await $('check').isDisabled());
 await $('take').selectOption('a');assert.equal(await mark(p,'promised').getAttribute('data-tick'),'1');
 end();await p.close();return {width:320,touch:true,differentShapesAtSameTick:true,takeBlindBitmapSame:true,notationExplicit:true};
}
async function compact(browser){
 const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true}),end=await boot(p),$=q(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await $('controls').evaluate(e=>getComputedStyle(e).position),'static');
 assert.ok(await $('return-controls').isVisible());
 await clickTime(p,1,'touch');assert.equal(await $('tick').inputValue(),'1');assert.equal(await mark(p,'promised').count(),0);
 if(process.env.QA_VISUAL_OUTPUT){
  await $('canvas').scrollIntoViewIfNeeded();await p.screenshot({path:join(process.env.QA_VISUAL_OUTPUT,'M209-320x568-static-canvas.png')});
 }
 await $('return-controls').tap();assert.equal(await p.evaluate(()=>location.hash),'#cad-controls');
 assert.equal(await p.evaluate(()=>document.activeElement?.id),'cad-controls');
 await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement?.id),'cad-take');
 const hit=await $('commit').evaluate(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,actual:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e};});
 assert.ok(hit.w>=44&&hit.h>=44&&hit.actual,JSON.stringify(hit));
 assert.match(await $('selection').innerText(),/尚未写入/);await $('commit').tap();assert.equal(await mark(p,'promised').getAttribute('data-tick'),'1');
 end();await p.close();return {width:320,height:568,staticDock:true,actualTouchHit:true,returnAnchorFocus:true,ordinaryTabIntoDock:true,oneCommit:true};
}
async function desktop(browser){
 const p=await browser.newPage({viewport:{width:1440,height:900}}),end=await boot(p),$=q(p);
 await $('canvas').scrollIntoViewIfNeeded();await $('canvas').press('ArrowRight');assert.match(await $('preview').innerText(),/预选/);
 assert.equal(await $('tick').inputValue(),'');await $('canvas').press('Enter');assert.equal(await $('tick').inputValue(),'0');
 assert.equal(await mark(p,'promised').count(),0);await $('commit').press('Enter');assert.equal(await mark(p,'promised').getAttribute('data-tick'),'0');
 end();await p.close();return {width:1440,keyboardPreviewSelectCommit:true};
}
async function fallback(browser,{deny=false,forced=false}={}){
 const p=await browser.newPage({viewport:{width:320,height:690},forcedColors:forced?'active':'none'}),end=await boot(p,{deny}),$=q(p);
 assert.ok(await $('canvas').isHidden());assert.ok(await $('fallback').isVisible());
 await $('tick').selectOption('2');await $('commit').press('Enter');assert.equal(await mark(p,'promised').getAttribute('data-tick'),'2');
 await $('notation-toggle').press('Enter');assert.ok(await $('score').locator('[data-event]').count()>0);
 assert.ok(await $('event').isDisabled());await $('tool').selectOption('sopranoAt');assert.ok(await $('event').isEnabled());
 await $('event').selectOption({index:1});await $('commit').press('Enter');assert.ok(await $('rows').locator('[data-field=sopranoAt][data-value]').count());
 end();await p.close();return {width:320,forced,deny,nativeCommit:true,scoreOptIn:true};
}
(async()=>{
 const app=spawn(process.execPath,['server.mjs','--port',String(port)],{stdio:['ignore','pipe','inherit']});
 let b;
 try{
  await once(app.stdout,'data');b=await pw.chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const result=[await mobile(b),await compact(b),await desktop(b),await fallback(b,{forced:true}),await fallback(b,{deny:true})];
  console.log(JSON.stringify({engine:b.version(),checks:result}));
 }finally{await b?.close();app.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
