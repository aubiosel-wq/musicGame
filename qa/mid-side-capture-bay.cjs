const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5196),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#msb-'+id);
async function has(p,id,str){
 await p.waitForFunction(([id,str])=>document.getElementById('msb-'+id).textContent.includes(str),[id,str],{timeout:12000});
}
async function init(p){
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/mid-side-capture-bay.html')).status(),200);
 await $(p)('mid-pattern').locator('option').nth(3).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);};
}
async function setWidth(loc,target){
 if(await loc.evaluate(e=>e.tagName==='SELECT'))await loc.selectOption(String(target));
 else if(await loc.getAttribute('type')==='range'){
  const min=Number(await loc.getAttribute('min')||0),step=Number(await loc.getAttribute('step')||.01),n=Math.round((target-min)/step);
  const maxSteps=Math.round((Number(await loc.getAttribute('max')||1)-min)/step),fromStart=n<=maxSteps/2;
  await loc.press(fromStart?'Home':'End');
  for(let i=0;i<(fromStart?n:maxSteps-n);i++)await loc.press(fromStart?'ArrowRight':'ArrowLeft');
 }else{await loc.fill(String(target));await loc.press('Tab');}
 assert.equal(Number(await loc.inputValue()),target);
}
async function build(p,which){
 const q=$(p),transfer=which==='transfer',my=transfer?30:0,sy=transfer?120:-90;
 for(const [id,y,pattern] of [['mid',my,'cardioid'],['side',sy,'figure8']]){
  await q(id+'-mount').selectOption('coincident');
  await q(id+'-pattern').selectOption(pattern);
  await q(id+'-yaw').selectOption(String(y));
 }
 for(const [id,value] of [['l-mid-sign',1],['r-mid-sign',1],['l-side-sign',transfer?-1:1],['r-side-sign',transfer?1:-1],['r-mid-delay',0]])
  await q(id).selectOption(String(value));
 await setWidth(q('width-narrow'),.32);await setWidth(q('width-wide'),.72);
}
async function both(p){
 const q=$(p);
 for(const mode of ['narrow','wide']){
  await q('width-pass').selectOption(mode);await q('measure').press('Enter');
  await has(p,'state',mode==='narrow'?'已测 较窄':'已测 较宽');
  await has(p,'meters','原始折叠与所选 Mid');
 }
}
async function check(p,value){
 const q=$(p);await q('check').press('Enter');assert.equal(await q('result').getAttribute('data-pass'),String(value),await q('errors').innerText());
}
async function regular(p){
 const done=await init(p),q=$(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await q('transfer').isDisabled(),true);
 await q('check').press('Enter');await has(p,'result','各查看一次较窄与较宽');
 await q('canvas').scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.querySelector('#msb-canvas').height>215);
 const pick=await p.evaluate(async()=>{
  const c=document.getElementById('msb-canvas'),r=c.getBoundingClientRect(),
    {CASES,publicMeta,emptyDraft}=await import('/src/mid-side-capture-bay-model.js'),
    {projectMidSideControls}=await import('/src/mid-side-capture-bay-scene.js');
  const g=projectMidSideControls(r.width-c.clientLeft*2,r.height-c.clientTop*2,{meta:publicMeta(CASES.guide),draft:emptyDraft(CASES.guide),
    tool:'mount',active:'mid',branch:{channel:'R',source:'mid'}});
  const t=g.controls.find(x=>x.kind==='slot'&&x.slot==='coincident');
  return {x:r.x+c.clientLeft+t.x,y:r.y+c.clientTop+t.y,w:t.right-t.left,h:t.bottom-t.top};
 });
 assert.ok(pick.w>=44-1e-7&&pick.h>=44-1e-7);await p.touchscreen.tap(pick.x,pick.y);
 assert.equal(await q('mid-mount').inputValue(),'coincident');assert.equal(await q('side-mount').inputValue(),'');
 await build(p,'guide');await both(p);await check(p,true);
 await q('view').selectOption('fold');await q('play').press('Enter');
 await has(p,'audio','折叠单声道');await q('stop').press('Escape');
 assert.equal(await q('play').evaluate(e=>e===document.activeElement),true);
 await q('r-mid-delay').selectOption('48');await has(p,'meters','尚未测量');
 await both(p);await check(p,false);await has(p,'errors','原始折叠');
 await q('r-mid-delay').selectOption('0');await both(p);await check(p,true);
 await q('transfer').press('Enter');assert.equal(await q('mid-mount').inputValue(),'');
 await build(p,'transfer');await both(p);await check(p,true);
 await q('side-yaw').selectOption('-60');await both(p);await check(p,false);
 assert.match(await q('errors').innerText(),/方向|左右|宽度/);
 done();return {noHiddenSetup:true,physicalProjectedMicrophonePlacement:true,twoRealMeasurements:true,actualFoldAudition:true,oneMidDelayDetected:true,equivalentRotatedSigns:true};
}
async function history(p){
 const q=$(p);
 await p.addInitScript(()=>{
  const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Audio||typeof Audio.prototype.createBufferSource!=='function')return;
  const make=Audio.prototype.createBufferSource,key='m195:audit';
  const mark=name=>{const a=JSON.parse(sessionStorage.getItem(key)||'{}');a[name]=(a[name]||0)+1;sessionStorage.setItem(key,JSON.stringify(a));};
  Audio.prototype.createBufferSource=function(){
   const node=make.call(this),start=node.start,stop=node.stop;
   node.start=function(...args){const result=start.apply(this,args);mark('starts');return result;};
   node.stop=function(...args){const result=stop.apply(this,args);mark('stops');return result;};
   return node;
  };
 });
 await init(p);await build(p,'guide');
 await q('view').selectOption('stereo');await q('play').press('Enter');
 await has(p,'audio','正在试听');
 const audit=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('m195:audit')||'{}'));
 assert.equal((await audit()).starts,1);
 // A real navigable page and browser Back, not an injected visibility event.
 await Promise.all([p.waitForURL('**/index.html'),p.locator('header.msb-bar a').first().click()]);
 assert.equal((await audit()).stops,1);
 await p.goBack();
 await p.waitForFunction(()=>{
   const select=document.getElementById('msb-mid-mount');
   return select?.options.length>2&&select.value===''&&document.getElementById('msb-stop').disabled;
 });
 assert.equal((await audit()).starts,1);
 assert.equal((await audit()).stops,1);
 assert.equal(await q('mid-yaw').inputValue(),'');
 assert.equal(await q('view').inputValue(),'stereo');
 return {realNavigationCutsPlayingBuffer:true,historyNoAutoplay:true,canonicalBlankControlledSelects:true};
}
async function native(p){
 const q=$(p);await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const done=await init(p);await q('fallback').waitFor({state:'visible'});assert.equal(await q('canvas').isHidden(),true);
 await build(p,'guide');await both(p);await check(p,true);
 await q('muted').check();await q('play').press('Enter');await has(p,'audio','已静音');assert.equal(await q('stop').isDisabled(),true);
 assert.ok((await q('check').boundingBox()).height>=44);
 done();return {noCanvasNoAudioDigitalEvaluation:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b;
 try{
  let initWatch;
  try{
   await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([code])=>{throw Error('Local fixture server exited: '+code);}),
    new Promise((_,reject)=>{initWatch=setTimeout(()=>reject(Error('Local fixture server did not start')),8000);})]);
  }finally{clearTimeout(initWatch);}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const rows=await Promise.all([{w:320,fn:regular},{w:1440,fn:native}].map(async ({w,fn})=>{
   const p=await b.newPage({viewport:{width:w,height:830},hasTouch:w===320,reducedMotion:'reduce'});
   try{return await fn(p);}finally{await p.close();}
  }));
  const hp=await b.newPage({viewport:{width:980,height:830},reducedMotion:'reduce'});
  try{rows.push(await history(hp));}finally{await hp.close();}
  console.log(JSON.stringify({engine,version:b.version(),rows}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
