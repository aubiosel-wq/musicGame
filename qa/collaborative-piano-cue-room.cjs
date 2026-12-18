const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5206),base='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#cpc-'+id);
const voicings={guide:[[57,60],[53,59],[52,55]],transfer:[[50,53],[52,58],[57,60]]};
async function init(p,noCanvas=false){
 if(noCanvas)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const outside=[],errors=[];
 await p.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
 p.on('pageerror',e=>errors.push(e.message));
 assert.equal((await p.goto(base+'/collaborative-piano-cue-room.html')).status(),200);
 await $(p)('anchor').locator('option').nth(10).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);};
}
async function edge(p,panel,edge,anchor,offset){
 const q=$(p);
 await q('panel').selectOption(panel);await q('edge').selectOption(edge);await q('anchor').selectOption(anchor);
 await q('offset').selectOption(String(offset));await q('commit').press('Enter');
}
async function full(p,id){
 const q=$(p);
 for(const x of [['return','start','v3:on',0],['carry','start','v4:off',175],['carry','end','v5:on',225],['close','start','v7:on',0],['close','end','v7:off',0]])await edge(p,...x);
 for(const [i,panel] of ['return','carry','close'].entries()){
  await q('panel').selectOption(panel);await q('edge').selectOption('pitch');
  for(const j of [0,1]){
   await q('pitch-slot').selectOption(String(j));await q('pitch').selectOption(String(voicings[id][i][j]));await q('commit').press('Enter');
  }
 }
}
async function check(p,pass){
 const q=$(p);await q('check').press('Enter');
 assert.equal(await q('result').getAttribute('data-pass'),pass==null?null:String(pass),await q('errors').innerText());
}
async function play(p,take,complete){
 const q=$(p);await q('take').selectOption(take);await q('play').press('Enter');
 await p.waitForFunction(()=>document.getElementById('cpc-audio').textContent.includes('正在试听'));
 if(complete)await p.waitForFunction(()=>document.getElementById('cpc-audio').textContent.includes('播放完毕'));
 else await q('stop').press('Escape');
}
async function probe(p){
 const q=$(p),done=await init(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await q('evidence-data').innerText(),'');
 assert.ok(await q('evidence-panel').isHidden());
 assert.match(await q('panels').innerText(),/保留 G 低音/);
 assert.equal(await q('edge').locator('option[value=end]').count(),0);
 await q('canvas').scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.getElementById('cpc-canvas').height>450);
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const point=await p.evaluate(async()=>{
  const {CASES,publicMeta,newDraft}=await import('/src/collaborative-piano-cue-room-model.js');
  const {projectCollaborativePiano}=await import('/src/collaborative-piano-cue-room-scene.js');
  const c=document.getElementById('cpc-canvas'),r=c.getBoundingClientRect(),meta=publicMeta(CASES.guide);
  const h=projectCollaborativePiano(r.width-c.clientLeft*2,r.height-c.clientTop*2,{meta,draft:newDraft(CASES.guide),take:'a',selection:{panel:'return',edge:'start'}});
  const x=h.controls.find(x=>x.kind==='panel'&&x.panel==='carry');
  return {x:r.x+c.clientLeft+x.x,y:r.y+c.clientTop+x.y,w:x.w,h:x.h};
 });
 assert.ok(point.w>=44&&point.h>=44);
 await p.waitForFunction(({x,y})=>document.elementFromPoint(x,y)===document.getElementById('cpc-canvas'),point);
 await p.touchscreen.tap(point.x,point.y);
 assert.equal(await q('panel').inputValue(),'carry');assert.match(await q('panels').innerText(),/尚未写入/);
 await full(p,'guide');
 await check(p,null);
 await play(p,'a',false);await check(p,null);
 await play(p,'a',true);await play(p,'b',true);
 await check(p,true);assert.match(await q('result').innerText(),/完成两条合听/);
 assert.equal(await q('evidence-data').innerText(),'');
 await q('evidence-toggle').press('Enter');
 await p.waitForFunction(()=>document.getElementById('cpc-evidence-data').textContent.includes('ms'));
 await edge(p,'return','start','grid:6',175);
 await check(p,false);assert.match(await q('errors').innerText(),/演示 B：随唱接入/);
 await edge(p,'return','start','v3:on',0);await check(p,true);
 await q('transfer').press('Enter');await q('evidence-toggle').press('Enter');
 await full(p,'transfer');await check(p,true);
 await edge(p,'carry','start','v5:on',0);await check(p,false);assert.match(await q('errors').innerText(),/跨过下一个声部起音/);
 done();
 return {realProjectedPanel:true,returnLengthNotEditable:true,completeBothAuditionsRequired:true,takeBExposesGridDependency:true,newTransferNeedsEarlySustainedPiano:true};
}
async function native(p){
 const q=$(p),done=await init(p,true);
 await q('fallback').waitFor();assert.ok(await q('canvas').isHidden());await q('muted').check();
 await q('evidence-toggle').press('Enter');await full(p,'guide');await check(p,true);
 assert.match(await q('result').innerText(),/看过谱面时点/);
 await edge(p,'close','end','v7:off',-25);await check(p,false);assert.match(await q('errors').innerText(),/同一时点收音/);
 done();return {canvasAndAudioNotRequiredForScoreEvidence:true,earlyCutRejected:true};
}
(async()=>{
 const root=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});let browser,w;
 try{
  try{await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([c])=>{throw Error('Local server exited: '+c);}),
   new Promise((_,reject)=>{w=setTimeout(()=>reject(Error('Local server did not start')),8000);})]);}finally{clearTimeout(w);}
  browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const p=await browser.newPage({viewport:{width:320,height:740},hasTouch:true,reducedMotion:'reduce'});
  const spatial=await probe(p);await p.close();
  const n=await browser.newPage({viewport:{width:1200,height:850},reducedMotion:'reduce'});
  const fallback=await native(n);await n.close();
  console.log(JSON.stringify({engine,version:browser.version(),spatial,fallback}));
 }finally{await browser?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
