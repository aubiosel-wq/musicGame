const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const type=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5134),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#nw-'+id);
async function phrase(p,id,x,deadline=10500){
 await p.waitForFunction(([id,x])=>document.querySelector('#nw-'+id).textContent.includes(x),[id,x],{timeout:deadline});
}
async function loaded(p){
 const errors=[],off=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();off.push(r.request().url());return r.abort();});
 assert.equal((await p.goto(base+'/noh-phrase-weave.html')).status(),200);
 await $(p)('following').locator('option').nth(2).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(off,[]);};
}
async function guess(p,id,wrong){
 const loc=$(p),e=await p.evaluate(async id=>{
  const {ROUNDS,reviewEvidence}=await import('/src/noh-phrase-weave-model.js');
  return reviewEvidence(ROUNDS[id]);
 },id);
 const w=wrong?e.witnesses.at(0):e.witnesses.at(-1),selected={
  following:e.followingTake,'moved-take':e.followingTake,'moved-token':w.token,'moved-time':w.movedAt,
  'held-take':e.heldTake,'held-token':w.token,'held-time':w.heldAt,
 };
 if(wrong==='label')selected.following=e.heldTake;
 if(wrong==='late')selected['moved-time']=w.before;
 if(wrong==='outer'){selected['held-token']=1;selected['held-time']=0;}
 for(const [id,key] of Object.entries(selected)){
  if(id.endsWith('-time')){await loc(id).fill(String(key));await loc(id).press('Tab');}
  else await loc(id).selectOption(String(key));
 }
}
async function score(p,pass,lane){
 const loc=$(p);await loc('check').press('Enter');
 assert.equal(await loc('result').getAttribute('data-pass'),String(pass),await loc('errors').textContent());
 assert.equal(await loc('result').getAttribute('data-route'),lane);
}
async function native(p){
 const loc=$(p);await p.addInitScript(()=>{
  HTMLCanvasElement.prototype.getContext=()=>null;
  window.nwAudioAttempts=0;window.AudioContext=function(){++window.nwAudioAttempts;throw new Error('Disabled');};
 });
 const done=await loaded(p);await loc('fallback').waitFor({state:'visible'});
 assert.equal(await loc('canvas').isHidden(),true);
 await loc('reference').press('Enter');await phrase(p,'audio','未能启动');
 await loc('text-mode').press('Enter');await loc('text-evidence').waitFor({state:'visible'});
 assert.equal(await loc('reference').isDisabled(),true);
 assert.equal(await loc('transfer').isDisabled(),true);
 await guess(p,'guide','outer');await score(p,false,'text');await guess(p,'guide');await score(p,true,'text');
 await loc('transfer').press('Enter');await guess(p,'transfer','label');await score(p,false,'text');
 await guess(p,'transfer');await score(p,true,'text');await phrase(p,'result','独立不等于演错');
 assert.equal(await p.evaluate(()=>window.nwAudioAttempts),1);
 assert.ok((await loc('check').boundingBox()).height>=44);
 done();return {nativeNoCanvas:true,independentText:true,outerAndWrongLabelsRejected:true,unseenAnotherTake:true};
}
async function live(p){
 const done=await loaded(p),loc=$(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await loc('text-evidence').isHidden(),true);
 assert.equal(await loc('transfer').isDisabled(),true);
 const projected=async (take,seconds,activeMarker)=>{
  await loc('canvas').scrollIntoViewIfNeeded();
  return p.evaluate(async ({take,seconds,activeMarker})=>{
   const c=document.querySelector('#nw-canvas'),{width:w,height:h,x,y}=c.getBoundingClientRect();
   const {projectNohControls}=await import('/src/noh-phrase-weave-scene.js');
   const g=projectNohControls(w,h,{seconds:6.4,take:'A',phase:'before',activeMarker,markers:{}});
   const row=g.rails.find(q=>q.take===take);
   return {x:x+g.secondX(seconds),y:y+row.y,px:row.height};
  },{take,seconds,activeMarker});
 };
 const a=await projected('A',2.1,'moved');
 assert.ok(a.px>=44-1e-7);await p.touchscreen.tap(a.x,a.y);
 assert.equal(await loc('moved-take').inputValue(),'A');assert.equal(await loc('moved-time').inputValue(),'2.10');
 await loc('marker-held').press('Enter');
 const b=await projected('B',2.4,'held');assert.ok(b.px>=44-1e-7);await p.touchscreen.tap(b.x,b.y);
 assert.equal(await loc('held-take').inputValue(),'B');assert.equal(await loc('held-time').inputValue(),'2.40');
 assert.equal(await loc('moved-time').inputValue(),'2.10');
 await loc('marker-moved').press('Enter');
 // User's 0.05s marker is physically adjustable without attacking the source notes or revealing which take moves.
 await guess(p,'guide');
 if(await loc('later').count()){
  const before=Number(await loc('moved-time').inputValue());await loc('later').press('Enter');
  assert.ok(Math.abs(Number(await loc('moved-time').inputValue())-before-.05)<1e-7);
 }
 await loc('check').press('Enter');await phrase(p,'result','先完整听');
 await loc('local').press('Enter');await phrase(p,'audio','额外高音标记');await phrase(p,'audio','播放结束');
 await loc('check').press('Enter');await phrase(p,'result','短窗与提前停止');
 await loc('reference').press('Enter');await phrase(p,'audio','正在试听');await loc('stop').press('Escape');
 await loc('check').press('Enter');await phrase(p,'result','先完整听');
 for(const [phase,take] of [['before','a'],['probe','a'],['probe','b']]){
  await loc(phase).press('Enter');await loc('take-'+take).press('Enter');
  await loc('reference').press('Enter');await phrase(p,'audio','播放结束');
 }
 await guess(p,'guide','late');await score(p,false,'hearing');await phrase(p,'errors','实际移动');
 await guess(p,'guide');await score(p,true,'hearing');await phrase(p,'result','邻近实际敲击移动');
 assert.equal(await loc('transfer').isEnabled(),true);
 await loc('transfer').press('Enter');assert.equal(await loc('text-evidence').isHidden(),true);
 await loc('text-mode').press('Enter');assert.equal(await loc('transfer').isDisabled(),true);
 done();return {independentProjectedMarks:true,controlledSoundsBothTakesAndBaseline:true,probeIsNotCompletion:true,exactLocalMarker:true,counterfactualRejected:true,separateRoutes:true};
}
(async()=>{
 const dir=require('node:path').resolve(__dirname,'..'),server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:dir});let b;
 try{
  await once(server.stdout,'data');
  b=await pw[type].launch(type==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const proof=await Promise.all([{w:320,fn:live},{w:1440,fn:native}].map(async({w,fn})=>{
   const p=await b.newPage({viewport:{width:w,height:780},hasTouch:w===320,reducedMotion:'reduce'});
   try{return await fn(p);}finally{await p.close();}
  }));
  console.log(JSON.stringify({engine:type,version:b.version(),proof}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
