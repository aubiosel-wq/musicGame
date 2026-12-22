const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5172),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#srp-'+id);
const goodGuide=[1,2,3,4,2,3,5,6,7,8,6,7,9,'end'];
const wrongGuide=[1,2,3,5,2,3,4,6,7,8,6,7,9,'end'];
const goodTransfer=[21,22,23,24,25,23,24,26,27,28,22,23,24,26,27,29,30,'end'];
const wrongTransfer=[21,22,23,24,26,23,24,25,27,28,22,23,24,26,27,29,30,'end'];
async function verifyText(p,id,fragment){
 await p.waitForFunction(([id,x])=>document.getElementById('srp-'+id).textContent.includes(x),[id,fragment],{timeout:10000});
}
const where=(p,id)=>verifyText(p,'place',id==='end'?'结束台':'第 '+id+' 小节');
async function open(p){
 const errors=[],off=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();off.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/score-roadmap-promenade.html')).status(),200);
 await where(p,1);
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(off,[]);};
}
async function travel(p,path,from){
 for(const id of path.slice(from)){
  const button=$(p)('doors').locator('[data-destination="'+id+'"]');await button.press('Enter');await where(p,id);
 }
}
async function check(p,pass){
 await $(p)('check').press('Enter');
 assert.equal(await $(p)('result').getAttribute('data-pass'),String(pass),await $(p)('errors').innerText());
}
async function live(p){
 const loc=$(p),done=await open(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await loc('transfer').isDisabled(),true);
 await loc('canvas').scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>{
  const c=document.getElementById('srp-canvas'),r=c.getBoundingClientRect();
  return c.height>220&&r.width>132&&r.top<innerHeight&&r.bottom>0;
 });
 const xy=await p.evaluate(async()=>{
  const c=document.getElementById('srp-canvas'),b=c.getBoundingClientRect(),
   {CASES,publicMeta,neighbors}=await import('/src/score-roadmap-promenade-model.js'),
   {projectPromenadeControls}=await import('/src/score-roadmap-promenade-scene.js'),
   m=publicMeta(CASES.guide),project=projectPromenadeControls(b.width-c.clientLeft*2,b.height-c.clientTop*2,{meta:m,current:1,point:m.points[1],visits:[1],reachable:neighbors(CASES.guide,1),moving:false});
  const t=project.gates.find(t=>t.to===2);return {x:b.x+c.clientLeft+t.x,y:b.y+c.clientTop+t.y,w:t.right-t.left,h:t.bottom-t.top};
 });
 assert.ok(xy.w>=44-1e-7&&xy.h>=44-1e-7);await p.touchscreen.tap(xy.x,xy.y);await where(p,2);
 assert.match(await loc('trace').innerText(),/2/);
 await p.emulateMedia({reducedMotion:'reduce'});
 await travel(p,wrongGuide,2);await check(p,false);
 await verifyText(p,'errors','第一次/第二次结尾');
 await loc('voice').selectOption('upper');await loc('play').press('Enter');
 await verifyText(p,'audio','正在试听：我的路线 · 上声部');
 await loc('stop').press('Escape');assert.equal(await loc('play').evaluate(e=>document.activeElement===e),true);
 await loc('reset').press('Enter');await where(p,1);
 await travel(p,goodGuide,1);await check(p,true);
 await loc('transfer').press('Enter');await where(p,21);
 assert.equal(await loc('result').getAttribute('data-pass'),null);
 await travel(p,wrongTransfer,1);await check(p,false);
 await loc('reset').press('Enter');await where(p,21);
 await travel(p,goodTransfer,1);await check(p,true);
 await loc('voice').selectOption('lower');await loc('click').check();
 await p.evaluate(()=>{window.srpBackEvidence=true;});
 await loc('play').press('Enter');await verifyText(p,'audio','正在试听：我的路线 · 下声部');
 await Promise.all([p.waitForURL(base+'/index.html'),p.locator('.srp-bar a[href="./index.html"]').press('Enter')]);
 await p.goBack({waitUntil:'domcontentloaded'});
 await loc('doors').waitFor({state:'attached'});
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const state=await p.evaluate(()=>({
  same:window.srpBackEvidence===true,voice:document.querySelector('#srp-voice').value,click:document.querySelector('#srp-click').checked,
  active:!document.querySelector('#srp-stop').disabled,pass:document.querySelector('#srp-result').dataset.pass??null,
 }));
 assert.equal(state.active,false);assert.equal(state.voice,state.same?'lower':'both');assert.equal(state.click,state.same);
 assert.equal(state.pass,state.same?'true':null);
 done();return {physicalProjectedGate:true,wrongSameBagPlayableAndRejected:true,legalSegnoCodaBothCases:true,actualPrefixPlaybackAndStop:true,nativeHistoryStateHonest:true};
}
async function fallback(p){
 const loc=$(p);
 await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const done=await open(p);
 await loc('fallback').waitFor({state:'visible'});assert.equal(await loc('canvas').isHidden(),true);
 assert.ok((await loc('doors').locator('button').first().boundingBox()).height>=44);
 await loc('muted').check();await loc('play').press('Enter');await verifyText(p,'audio','已静音');
 await travel(p,[1,2,3],1);await loc('undo').press('Enter');await where(p,2);
 await check(p,false);await verifyText(p,'errors','终止符');
 await loc('reset').press('Enter');await travel(p,goodGuide,1);await check(p,true);
 done();return {keyboardNoCanvas:true,noAuditionNeededForReading:true,nativeUndoPreserved:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b;
 try{
  await once(host.stdout,'data');
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{executablePath:process.env.BROWSER_EXECUTABLE||undefined});
  const cases=[{w:320,fn:live},{w:1440,fn:fallback}];
  const results=await Promise.all(cases.map(async({w,fn})=>{
   const p=await b.newPage({viewport:{width:w,height:840},hasTouch:w===320,reducedMotion:w===320?'no-preference':'reduce'});
   try{return await fn(p);}finally{await p.close();}
  }));
  console.log(JSON.stringify({engine,version:b.version(),results}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
