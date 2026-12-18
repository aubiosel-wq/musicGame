const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5200),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#frd-'+id);
const routes={
 guide:[['u1','b1'],['u7','b4'],['u9','b5'],['u13','b6'],['u16','b7']],
 transfer:[['u3','b1'],['u6','b2'],['u7','b3'],['u10','b4'],['u13','b5']]
};
async function init(p,{noCanvas=false,paintWitness=false}={}){
 if(noCanvas)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 if(paintWitness)await p.addInitScript(()=>{
  const base=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(t,...args){
   if(this.canvas.id==='frd-canvas'&&typeof t==='string'&&t.startsWith('i5'))this.canvas.dataset.i5Visible='yes';
   return base.call(this,t,...args);
  };
 });
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/foreground-reduction-desk.html')).status(),200);
 await $(p)('source-event').locator('option').nth(15).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);};
}
async function select(p,f,role,id){
 const q=$(p);
 await q('frame').selectOption('f'+f);await q('lane').selectOption(role);
 await q('source-event').selectOption(id);await q('commit').press('Enter');
}
async function setAll(p,c){
 for(const [i,[upper,bass]] of routes[c].entries()){
  await select(p,i+1,'upper',upper);await select(p,i+1,'bass',bass);
 }
}
async function result(p,pass){
 const q=$(p);await q('check').press('Enter');
 assert.equal(await q('result').getAttribute('data-pass'),String(pass),await q('errors').innerText());
}
async function projected(p){
 const q=$(p),done=await init(p,{paintWitness:true});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.ok(await q('transfer').isDisabled());
 await setAll(p,'guide');
 // The projection picks an audible real source event, not a prefilled draft or normalized bass note.
 await q('frame').selectOption('f2');await q('lane').selectOption('bass');
 await q('canvas').scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.querySelector('#frd-canvas').dataset.i5Visible==='yes');
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const xy=await p.evaluate(async()=>{
  const {CASES,publicMeta,newDraft}=await import('/src/foreground-reduction-desk-model.js');
  const {projectForegroundControls}=await import('/src/foreground-reduction-desk-scene.js');
  const el=document.getElementById('frd-canvas'),r=el.getBoundingClientRect(),meta=publicMeta(CASES.guide);
  const {controls}=projectForegroundControls(r.width-el.clientLeft*2,r.height-el.clientTop*2,{meta,draft:newDraft(CASES.guide),frame:'f2',lane:'bass',sourceId:'b4'});
  const c=controls.find(x=>x.kind==='source'&&x.sourceId==='i5');
  return {x:r.x+el.clientLeft+c.x,y:r.y+el.clientTop+c.y,w:c.width,h:c.height};
 });
 assert.ok(xy.w>=44&&xy.h>=44);
 await p.waitForFunction(({x,y})=>document.elementFromPoint(x,y)===document.getElementById('frd-canvas'),xy);
 await p.touchscreen.tap(xy.x,xy.y);
 assert.equal(await q('source-event').inputValue(),'i5');
 assert.equal(await q('lane').inputValue(),'bass');
 assert.ok(await q('reduction').locator('[data-source-id=b4]').count()>0);
 const position=await q('reduction').locator('.frd-tray').evaluate(el=>{
  el.scrollLeft=Math.min(330,el.scrollWidth-el.clientWidth);return el.scrollLeft;
 });
 assert.ok(position>=100);
 await q('commit').press('Enter');
 assert.equal(await q('reduction').locator('.frd-tray').evaluate(el=>el.scrollLeft),position);
 assert.ok(await q('reduction').locator('[data-source-id=i5][data-voice=inner]').count()>0);
 assert.equal(await q('reduction').locator('[data-source-id=i5][data-voice=bass]').count(),0);
 await result(p,false);assert.match(await q('errors').innerText(),/实际声部不对/);
 await q('stem').selectOption('inner');
 await q('play-draft').press('Enter');
 await p.waitForFunction(()=>document.getElementById('frd-audio').textContent.includes('正在试听'));
 await q('stop').press('Escape');
 assert.equal(await q('play-draft').evaluate(e=>e===document.activeElement),true);
 await select(p,2,'bass','b4');await result(p,true);
 await q('transfer').press('Enter');assert.equal(await q('source-event').inputValue(),'');
 await setAll(p,'transfer');await result(p,true);
 await select(p,5,'upper','u15');await result(p,false);
 assert.match(await q('errors').innerText(),/太早或太晚|同时到达/);
 done();return {projectedAuthenticEvent:true,commitNotImplicit:true,sameEditionReadingPositionPreserved:true,wrongBassKeptInnerVoice:true,legitimateOtherReading:true,lateSamePitchRejected:true};
}
async function native(p){
 const q=$(p),done=await init(p,{noCanvas:true});
 await q('fallback').waitFor();assert.ok(await q('canvas').isHidden());
 await q('muted').check();await setAll(p,'guide');await result(p,true);
 assert.match(await q('result').innerText(),/没有试听记录/);
 await q('play-source').press('Enter');assert.match(await q('audio').innerText(),/没有播放/);
 done();return {nativeNoAudioCanVerifyNotation:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b,w;
 try{
  try{
   await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([code])=>{throw Error('Local fixture server exited: '+code);}),
    new Promise((_,reject)=>{w=setTimeout(()=>reject(Error('Local fixture server did not start')),8000);})]);
  }finally{clearTimeout(w);}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const p=await b.newPage({viewport:{width:320,height:735},hasTouch:true,reducedMotion:'reduce'});
  const a=await projected(p);await p.close();
  const n=await b.newPage({viewport:{width:1050,height:850},reducedMotion:'reduce'});
  const f=await native(n);await n.close();
  console.log(JSON.stringify({engine,version:b.version(),a,f}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
