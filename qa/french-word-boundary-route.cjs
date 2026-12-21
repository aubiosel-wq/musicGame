const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5204),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#fwr-'+id);
async function init(p,noCanvas=false){
 if(noCanvas)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const errs=[],outside=[];
 p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/french-word-boundary-route.html')).status(),200);
 await $(p)('placement').locator('option').nth(8).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errs,[]);assert.deepEqual(outside,[]);};
}
async function commit(p,l,z=null){
 const q=$(p);await q('lane').selectOption(l);
 if(z==null)await q('decision').selectOption('no-link');
 else {await q('decision').selectOption('link');await q('placement').selectOption(String(z));}
 await q('commit').press('Enter');
}
async function check(p,pass){
 const q=$(p);await q('check').press('Enter');assert.equal(await q('result').getAttribute('data-pass'),pass==null?null:String(pass),await q('errors').innerText());
}
async function finish(p,m){
 const q=$(p);await q('play-'+m).press('Enter');
 await p.waitForFunction(()=>document.getElementById('fwr-audio').textContent.includes('播放完毕'));
}
async function regular(p){
 const q=$(p),done=await init(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.ok(await q('lexical-panel').isHidden());
 assert.equal(await q('lexical-data').innerText(),'');
 await q('canvas').scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.getElementById('fwr-canvas').height>445);
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const hit=await p.evaluate(async()=>{
  const {CASES,publicMeta,newDraft}=await import('/src/french-word-boundary-route-model.js'),{projectFrenchBoundaryControls}=await import('/src/french-word-boundary-route-scene.js');
  const el=document.getElementById('fwr-canvas'),r=el.getBoundingClientRect(),c=CASES.guide;
  const {controls}=projectFrenchBoundaryControls(r.width-2*el.clientLeft,r.height-2*el.clientTop,{meta:publicMeta(c),draft:newDraft(c),lane:'a',selection:{lane:'a'}});
  const v=controls.find(o=>o.kind==='place'&&o.startMs===708);
  return {x:r.left+el.clientLeft+v.x,y:r.top+el.clientTop+v.y,w:v.width,h:v.height};
 });
 assert.ok(hit.w>=44&&hit.h>=44);
 await p.waitForFunction(({x,y})=>document.elementFromPoint(x,y)===document.getElementById('fwr-canvas'),hit);
 await p.touchscreen.tap(hit.x,hit.y);
 assert.equal(await q('placement').inputValue(),'708');
 assert.equal(await q('decision').inputValue(),'link');
 assert.equal(await q('rows').locator('[data-lane=a]').getAttribute('data-start'),null);
 await q('commit').press('Enter');
 assert.equal(await q('rows').locator('[data-lane=a]').getAttribute('data-start'),'708');
 await commit(p,'b');
 assert.equal(await q('rows').locator('[data-lane=b]').getAttribute('data-start'),null);
 await check(p,null);
 for(const id of ['a','b']){
  await q('lane').selectOption(id);
  for(const m of ['bare','reference','draft'])await finish(p,m);
 }
 await check(p,true);assert.match(await q('result').innerText(),/不验证实际听辨|不验证.*发音/);
 assert.equal(await q('lexical-data').innerText(),'');
 await commit(p,'a',744);
 const nucleus=q('score').locator('[data-stem=nucleus][data-start-ms="780"]');
 assert.ok(await nucleus.count()>0);
 await check(p,null);
 await finish(p,'draft');await check(p,false);assert.match(await q('errors').innerText(),/覆盖|元音/);
 await q('transfer').press('Enter');
 assert.equal(await q('decision').inputValue(),'');
 await q('lexical-toggle').press('Enter');
 assert.match(await q('lexical-data').innerText(),/les hiboux/);
 await commit(p,'a');await commit(p,'b',636);await check(p,true);
 assert.match(await q('result').innerText(),/词法与谱面核对/);
 done();return {trueProjectedBridgeTime:true,selectionAloneDoesNotWrite:true,completedTwoWordsAudio:true,originalVowelOnsetUnchanged:true,lateCorrectClassRejected:true,heldLexicalSeparate:true};
}
async function native(p){
 const q=$(p),done=await init(p,true);await q('fallback').waitFor();assert.ok(await q('canvas').isHidden());
 await q('muted').check();await commit(p,'a',716);await commit(p,'b');
 await check(p,null);
 await q('lexical-toggle').press('Enter');await check(p,true);
 assert.equal(await q('lexical-data').locator('a').count(),2);
 await q('play-draft').press('Enter');assert.match(await q('audio').innerText(),/静音/);
 done();return {noCanvasNoAudioLexicalRoute:true,sourceNotesNotAdjusted:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b,w;
 try{
  try{await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([c])=>{throw Error('Fixture server exited: '+c);}),
   new Promise((_,reject)=>{w=setTimeout(()=>reject(Error('Fixture server did not start')),8000);})]);}finally{clearTimeout(w);}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{executablePath:process.env.BROWSER_EXECUTABLE||undefined});
  const a=await b.newPage({viewport:{width:320,height:735},hasTouch:true,reducedMotion:'reduce'});
  const projected=await regular(a);await a.close();
  const q=await b.newPage({viewport:{width:1050,height:850},reducedMotion:'reduce'});
  const fallback=await native(q);await q.close();
  console.log(JSON.stringify({engine,version:b.version(),projected,fallback}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
