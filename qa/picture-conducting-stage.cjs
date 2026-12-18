const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs');const {stat}=require('node:fs/promises');
const path=require('node:path');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='picture-conducting-stage',port=Number(process.env.QA_PORT||4607),base='http://127.0.0.1:'+port,url=base+'/'+slug+'.html';
let host;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function startServer(){
 if(!process.env.QA_STATIC){
  host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});return;
 }
 host=createServer(async(req,res)=>{
  const p=new URL(req.url,base).pathname;
  if(![slug+'.html','styles.css','assets/overtone.svg'].includes(p.slice(1))&&!p.startsWith('/src/'+slug+'-')&&p!=='/src/'+slug+'.css')return void res.writeHead(404).end();
  const abs=path.resolve(root,'.'+p);
  try{if(!abs.startsWith(root+'/')||!(await stat(abs)).isFile())throw Error();}catch{return void res.writeHead(404).end();}
  res.setHeader('Content-Type',({'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'})[path.extname(abs)]);
  createReadStream(abs).pipe(res);
 });
 host.listen(port,'127.0.0.1');await once(host,'listening');
}
async function ready(){for(let i=0;i<70;i++){try{if((await fetch(url)).ok)return;}catch{}await sleep(60);}throw Error('not served');}
const $=(p,k)=>p.locator('#pc-'+k), close=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' != '+y);
const spec={
 guide:{meter:[4,3,5],tempo:[100,120,100],start:[.60,3.0,4.5],cues:[1.8,3.0,5.7],pitches:[[62,67,71],[74,69,71],[65,68,74]]},
 transfer:{meter:[3,5,4],tempo:[80,120,100],start:[.50,2.75,5.25],cues:[1.25,4.25,5.25],pitches:[[74,69,71],[65,68,74],[62,67,71]]},
};
async function map(p,c,keyboard=false){
 const rs=p.locator('#pc-map-rows fieldset');
 for(let i=0;i<3;i++){
  await rs.nth(i).locator('select').nth(0).selectOption(String(c.meter[i]));
  await rs.nth(i).locator('select').nth(1).selectOption(String(c.tempo[i]));
 }
 if(keyboard){await $(p,'check').focus();await p.keyboard.press('Enter');}else await $(p,'check').tap();
 assert.equal(await $(p,'map-result').getAttribute('data-passed'),'true');
}
const elapsedTarget=(p,t)=>p.waitForFunction(({start,t})=>window.acObserved.currentTime>=window.cueNodes[0].on-start+t,{start:spec[p.v].start[0],t},{timeout:8500});
async function startLive(p){
 await p.evaluate(()=>cueNodes.length=0);await $(p,'live').tap();
 await p.waitForFunction(()=>document.body.dataset.live==='true'&&window.cueNodes.length>=12);
}
async function finish(p){await p.waitForFunction(()=>document.body.dataset.mode==='idle',null,{timeout:9500});return p.evaluate(()=>cueNodes);}
function checkClickPlan(nodes,c){
 const beats=nodes.slice(0,12),origin=beats[0].on-c.start[0];
 let i=0;
 for(let bar=0;bar<3;bar++)for(let beat=0;beat<c.meter[bar];beat++,i++){
  close(beats[i].on-origin,c.start[bar]+beat*60/c.tempo[bar]);
  close(beats[i].off-beats[i].on,beat===0?.155:.095);
  assert.equal(beats[i].frequency,beat===0?1190:715);
 }
 assert.equal(i,12);
 return origin;
}
function checkCuePlan(nodes,origin,c,whichs){
 assert.equal(nodes.length,12+3*whichs.length);
 for(const [n,j] of whichs.entries())for(let voice=0;voice<3;voice++){
  const i=12+n*3+voice,v=nodes[i],base=nodes[12+n*3].on;
  assert.ok(Math.abs(base-origin-c.cues[j])<=.165,'cue late/early '+base+' target '+(origin+c.cues[j]));
  close(v.on-base,voice*.092); close(v.off-v.on,voice===2?.29:.14);
  assert.ok(Math.abs(v.frequency-440*2**((c.pitches[j][voice]-69)/12))<.00006);
 }
}
const hook=()=>{
 const n=OscillatorNode.prototype,start=n.start,stop=n.stop,info=new WeakMap();
 window.cueNodes=[];
 n.start=function(on){const k={on,frequency:this.frequency.value};info.set(this,k);window.cueNodes.push(k);window.acObserved=this.context;return start.call(this,on);};
 n.stop=function(off){const k=info.get(this);if(k&&typeof off==='number'&&k.off===undefined)k.off=off;return stop.call(this,off);};
};
(async()=>{let browser;
try{
 await startServer();await ready();
 browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
 const p=await browser.newPage({viewport:{width:320,height:720},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.addInitScript(hook);
 await p.goto(url);const canvas=$(p,'canvas');assert.equal(await canvas.getAttribute('data-renderer'),'perspective');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await $(p,'check').tap();assert.equal(await $(p,'map-result').getAttribute('data-passed'),'false');
 await map(p,spec.guide);p.v='guide';
 const before=await canvas.evaluate(c=>c.toDataURL());
 await startLive(p);
 const point=await p.evaluate(async()=>{
  const {padPoint}=await import('/src/picture-conducting-stage-scene.js'),r=document.getElementById('pc-canvas').getBoundingClientRect();
  return padPoint(Math.round(r.width),Math.round(r.height),0,0);
 });
 await elapsedTarget(p,1.73);await canvas.tap({position:{x:point[0],y:point[1]}});
 await elapsedTarget(p,2.94);await p.locator('button[data-cue=b]').tap();
 await elapsedTarget(p,5.64);await p.keyboard.press('3');
 let nodes=await finish(p),origin=checkClickPlan(nodes,spec.guide);
 checkCuePlan(nodes,origin,spec.guide,[0,1,2]);
 assert.equal(await $(p,'live-result').getAttribute('data-count'),'3');
 assert.equal(await $(p,'live-result').getAttribute('data-passed'),'true');
 assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),before);

 await $(p,'transfer').tap();await map(p,spec.transfer);p.v='transfer';
 await startLive(p);
 await elapsedTarget(p,1.24);
 const backedUp=await p.evaluate(()=>{
  const input=new KeyboardEvent('keydown',{bubbles:true,key:'2',cancelable:true});
  const start=performance.now();while(performance.now()-start<245){/* intentional handler backlog */}
  const nativeAge=performance.now()-input.timeStamp;
  document.body.dispatchEvent(input);
  return nativeAge;
 });
 assert.ok(backedUp>=225);
 await elapsedTarget(p,3.21);await p.locator('button[data-cue=b]').tap();
 await elapsedTarget(p,4.18);await p.keyboard.press('3');
 await elapsedTarget(p,5.19);await p.locator('button[data-cue=a]').tap();
 nodes=await finish(p);origin=checkClickPlan(nodes,spec.transfer);checkCuePlan(nodes,origin,spec.transfer,[1,2]);
 assert.equal(await $(p,'live-result').getAttribute('data-count'),'2');
 assert.equal(await $(p,'live-result').getAttribute('data-blocked'),'2');
 assert.match(await $(p,'live-result').innerText(),/处理时已错过发声窗口/);
 assert.match(await $(p,'live-result').innerText(),/留白处/);
 assert.equal(await $(p,'live-result').getAttribute('data-passed'),'false');
 await startLive(p);
 await elapsedTarget(p,1.19);await p.keyboard.press('2');
 await elapsedTarget(p,4.19);await p.locator('button[data-cue=c]').tap();
 await elapsedTarget(p,5.19);await p.keyboard.press('1');
 nodes=await finish(p);origin=checkClickPlan(nodes,spec.transfer);checkCuePlan(nodes,origin,spec.transfer,[0,1,2]);
 assert.equal(await $(p,'live-result').getAttribute('data-passed'),'true');

 const fallback=await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
 await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
 await fallback.goto(url);assert.ok(await $(fallback,'fallback').isVisible());
 await fallback.keyboard.press('Tab');assert.equal(await fallback.evaluate(()=>document.activeElement.className),'pc-skip');
 await fallback.keyboard.press('Enter');assert.equal(await fallback.evaluate(()=>document.activeElement.id),'pc-map');
 await map(fallback,spec.guide,true);
 await $(fallback,'live').focus();await fallback.keyboard.press('Enter');
 assert.match(await $(fallback,'status').innerText(),/音频不可用/);
 await fallback.locator('#pc-paper summary').focus();await fallback.keyboard.press('Enter');
 for(const [i,index] of [2,4,9].entries())await fallback.locator('#pc-paper-fields select').nth(i).selectOption(String(index));
 await $(fallback,'paper-check').focus();await fallback.keyboard.press('Enter');
 assert.equal(await $(fallback,'paper-result').getAttribute('data-passed'),'true');
 assert.equal(await $(fallback,'live-result').getAttribute('data-count'),null);
 assert.match(await $(fallback,'paper-result').innerText(),/不属于实时/);

 const held=await browser.newPage();
 await held.addInitScript(hook);await held.addInitScript(()=>{
  const state=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'state'),resume=AudioContext.prototype.resume;
  let released=false;
  Object.defineProperty(AudioContext.prototype,'state',{get(){return released?state.get.call(this):'suspended';}});
  AudioContext.prototype.resume=function(){return new Promise(resolve=>{window.releasePaperClock=()=>{released=true;resolve(resume.call(this));};});};
 });
 await held.goto(url);await $(held,'live').click();
 await held.waitForFunction(()=>typeof window.releasePaperClock==='function');
 await held.evaluate(()=>{window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));window.releasePaperClock();});
 await held.waitForTimeout(450);
 assert.equal(await held.evaluate(()=>cueNodes.length),0);
 assert.equal(await held.evaluate(()=>document.body.dataset.mode),'idle');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({guideThreeSounded:true,heldOutThreeSounded:true,measuredClicksAndAccentPerTake:12,acceptedPhrasesThreeOscillatorsEach:true,actualProjectedTap320:true,
  browserTimestampBacklogBlocked:true,silenceGateNoOscillators:true,noAudioNativeScoreOnly:true,pendingResumeCancelledOnPagehide:true,errors}));
}finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
