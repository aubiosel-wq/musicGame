const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',port=+(process.env.QA_PORT||5140),origin='http://127.0.0.1:'+port;
const $=p=>id=>p.locator('#ts-'+id);
async function text(p,id,part,timeout=8500){
 await p.waitForFunction(([id,part])=>document.getElementById('ts-'+id).textContent.includes(part),[id,part],{timeout});
}
async function exactState(p,id){
 const loc=$(p);
 await p.waitForFunction(id=>document.getElementById('ts-mark-'+id)?.getAttribute('aria-current')==='location',id);
 return loc('location').textContent();
}
async function open(p){
 const bad=[],other=[];
 p.on('pageerror',e=>bad.push(e.message));
 await p.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();other.push(r.request().url());return r.abort();});
 await p.addInitScript(()=>{
  window.tsCounts={ctx:0,start:0,stop:0,writes:0,paints:0,offscreenPaints:0};
  const ct=CanvasRenderingContext2D.prototype,tr=ct.setTransform;
  ct.setTransform=function(...args){
   if(this.canvas.id==='ts-scene'){
    tsCounts.paints++;const r=this.canvas.getBoundingClientRect();
    if(r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)tsCounts.offscreenPaints++;
   }
   return tr.apply(this,args);
  };
  const Base=window.AudioContext||window.webkitAudioContext;
  if(Base)window.AudioContext=class extends Base{constructor(...args){super(...args);tsCounts.ctx++;}};
  if(globalThis.OscillatorNode){
   const proto=OscillatorNode.prototype,old=proto.start,stop=proto.stop;
   proto.start=function(...a){tsCounts.start++;return old.apply(this,a);};
   proto.stop=function(...a){if(!a.length)tsCounts.stop++;return stop.apply(this,a);};
  }
  const save=Storage.prototype.setItem;Storage.prototype.setItem=function(...a){tsCounts.writes++;return save.apply(this,a);};
 });
 assert.equal((await p.goto(origin+'/transmission-stages.html')).status(),200);
 await exactState(p,'arrival');
 return async()=>{
  assert.deepEqual(other,[]);assert.deepEqual(bad,[]);
  assert.equal(await p.evaluate(()=>tsCounts.writes),0);
  assert.equal(await p.evaluate(()=>tsCounts.offscreenPaints),0);
 };
}
async function retarget(p,current,dest){
 const loc=$(p);await loc('scene').scrollIntoViewIfNeeded();
 const entry=await p.evaluate(async ({current,dest})=>{
  const {MARKS,neighbors}=await import('/src/transmission-stages-model.js');
  const {projectTransmissionControls}=await import('/src/transmission-stages-scene.js');
  const c=document.querySelector('#ts-scene'),r=c.getBoundingClientRect(),{targets}=projectTransmissionControls(r.width,r.height,{
   point:MARKS[current].pos,current,reachable:neighbors(current),moving:false,
  });
  const a=targets.find(q=>q.id===dest);return a?{x:r.x+a.x,y:r.y+a.y,width:a.right-a.left,height:a.bottom-a.top,visible:a.visible}:null;
 },{current,dest});
 assert.ok(entry&&entry.width>=44-1e-7&&entry.height>=44-1e-7&&entry.visible!==false);
 await p.touchscreen.tap(entry.x,entry.y);
}
async function live(p){
 const finish=await open(p),loc=$(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await loc('gagaku').isHidden(),true);
 assert.equal(await loc('noh-before').isHidden(),true);
 // This is a physical adjacent action, not a direct navigation.
 await retarget(p,'arrival','gagaku');await exactState(p,'gagaku');
 assert.equal(await loc('room-noh').isHidden(),true);assert.equal(await loc('gagaku').isEnabled(),true);
 const gagakuHref=await loc('room-gagaku').getAttribute('href');
 assert.ok(gagakuHref.endsWith('kangen-winds.html'));
 assert.equal((await p.request.get(new URL(gagakuHref,origin).href)).status(),200);
 assert.equal(await p.evaluate(()=>tsCounts.start),0);
 await loc('gagaku').press('Enter');await text(p,'sound','正在试听');
 const first=await p.evaluate(()=>tsCounts.start);assert.ok(first>0);
 await retarget(p,'gagaku','west');await exactState(p,'west');
 assert.ok(await p.evaluate(()=>tsCounts.stop>=tsCounts.start));
 assert.equal(await loc('noh-before').isHidden(),true);
 await retarget(p,'west','east');await exactState(p,'east');
 await retarget(p,'east','noh');await exactState(p,'noh');
 assert.equal(await p.evaluate(()=>tsCounts.start),first);
 assert.equal(await loc('gagaku').isHidden(),true);
 assert.ok((await loc('room-noh').getAttribute('href')).endsWith('noh-phrase-weave.html'));
 await loc('noh-before').press('Enter');await text(p,'sound','正在试听');
 const second=await p.evaluate(()=>tsCounts.start);assert.ok(second>first);
 await loc('noh-probe').press('Enter');await text(p,'sound','正在试听');
 assert.ok(await p.evaluate(()=>tsCounts.start>0));
 assert.equal(await p.evaluate(()=>tsCounts.ctx),1);
 await loc('stop').press('Escape');await text(p,'sound','已停止');
 assert.equal(await loc('noh-probe').evaluate(e=>document.activeElement===e),true);
 await finish();
 return {true320TouchJourney:true,voiceStopsOnMove:true,sharedAudioContexts:1,distinctArrivalActions:true,noStorage:true,noWhollyOffscreenPaint:true};
}
async function native(p){
 const loc=$(p);await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const finish=await open(p);await loc('fallback').waitFor({state:'visible'});
 assert.equal(await loc('scene').isHidden(),true);
 await loc('next').press('Enter');await exactState(p,'gagaku');
 await loc('next').press('Enter');await exactState(p,'west');
 await loc('next').press('Enter');await exactState(p,'east');
 await loc('next').press('Enter');await exactState(p,'noh');
 assert.equal(await loc('next').getAttribute('aria-disabled'),'true');
 assert.ok((await loc('previous').boundingBox()).height>=44);
 await loc('muted').check();await loc('noh-before').press('Enter');await text(p,'sound','已静音');
 assert.equal(await p.evaluate(()=>tsCounts.ctx),0);
 await loc('previous').press('Enter');await exactState(p,'east');
 await loc('next').press('Enter');await exactState(p,'noh');
 await finish();
 const r=await Promise.all([p.waitForNavigation(),loc('room-noh').press('Enter')]);
 assert.equal(r[0].status(),200);
 await p.locator('#nw-following').locator('option').nth(2).waitFor({state:'attached'});
 return {nativeWaypointPathSame:true,mutedNoContext:true,keyboardReversal:true,realLessonEntrance:true};
}
(async()=>{
 const cwd=require('node:path').resolve(__dirname,'..'),host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b;
 try{
  await once(host.stdout,'data');
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const settings=[{w:320,task:live},{w:1440,task:native}];
  const proofs=await Promise.all(settings.map(async({w,task})=>{
   const p=await b.newPage({viewport:{width:w,height:850},hasTouch:w===320,reducedMotion:w===320?'no-preference':'reduce'});
   try{return await task(p);}finally{await p.close();}
  }));
  console.log(JSON.stringify({engine,version:b.version(),proofs}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
