const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs');const {stat}=require('node:fs/promises');
const path=require('node:path');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='showcase-soundcheck',port=Number(process.env.QA_PORT||4603),base='http://127.0.0.1:'+port,url=base+'/'+slug+'.html';
let host;
async function launch(){
 if(!process.env.QA_STATIC){
  host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});return;
 }
 host=createServer(async(req,res)=>{
  const p=new URL(req.url,base).pathname;
  if(![slug+'.html','styles.css','assets/overtone.svg','src/arrangement-atelier-model.js'].includes(p.slice(1))&&!p.startsWith('/src/'+slug+'-')&&p!=='/src/'+slug+'.css')return void res.writeHead(404).end();
  const abs=path.resolve(root,'.'+p);
  try{if(!abs.startsWith(root+'/')||!(await stat(abs)).isFile())throw Error();}catch{return void res.writeHead(404).end();}
  res.setHeader('Content-Type',({'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'})[path.extname(abs)]);
  createReadStream(abs).pipe(res);
 });
 host.listen(port,'127.0.0.1');await once(host,'listening');
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function ready(){for(let i=0;i<65;i++){try{if((await fetch(url)).ok)return;}catch{}await wait(60);}throw Error('not served');}
const $=(p,id)=>p.locator('#sc-'+id);
const cue=(p,i)=>p.locator('[data-cue="'+i+'"]');
const refGuide=[[0,.75,64],[1,.5,67],[1.5,.5,69],[2,1.5,67],[4,1.5,65],[5.5,.5,69]];
const wrongGuide=[[0,.75,64],[1,.5,67],[1.5,.5,70],[2,1,67],[3,.5,67],[4,1.5,65],[5.5,.5,69]];
const refB=[[0,.75,71],[1,.5,74],[1.5,.5,71],[2,1.5,67],[4,.75,64],[5,.75,67]];
const wrongB=[[0,.75,71],[1,.5,75],[1.5,.5,71],[2,1.5,67],[4,.5,64],[4.5,.25,64],[5,.75,67]];
const dist=(a,b,t=.000001)=>assert.ok(Math.abs(a-b)<t,a+' != '+b);
async function audition(p,button,expected,tempo,harmonic){
 await p.evaluate(()=>playedNodes.length=0);await $(p,button).tap();
 await p.waitForFunction(n=>playedNodes.length===n,expected.length*2);
 const actual=await p.evaluate(()=>playedNodes),t=actual[0].at,step=60/tempo;
 for(const [i,[at,len,pitch]] of expected.entries()){
  for(const h of [0,1]){
   const n=actual[2*i+h];dist(n.at,t+step*at);dist(n.stop-n.at,len*step);
   dist(n.hz,440*2**((pitch-69)/12)*(h?harmonic:1),.0003);
  }
 }
 await p.waitForFunction(()=>document.querySelector('#sc-audio').textContent.startsWith('已播放至末尾：'),null,{timeout:8000});
 return actual;
}
(async()=>{let browser;
try{
 await launch();await ready();
 browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
 const p=await browser.newPage({viewport:{width:320,height:700},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await p.addInitScript(()=>{
  const storeKey='overtone-showcase-journey-v1';sessionStorage.setItem(storeKey,'sentinel demonstration only');
  const n=OscillatorNode.prototype,start=n.start,stop=n.stop,ref=new WeakMap();window.playedNodes=[];
  n.start=function(at){const e={at,hz:this.frequency.value,type:this.type};ref.set(this,e);playedNodes.push(e);return start.call(this,at);};
  n.stop=function(at){const e=ref.get(this);if(e&&typeof at==='number'&&e.stop===undefined)e.stop=at;return stop.call(this,at);};
 });
 await p.goto(url);const cv=$(p,'canvas');assert.equal(await cv.getAttribute('data-renderer'),'perspective');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.equal(await p.locator('table').count(),0);
 assert.equal(await p.locator('[data-cue] span').allTextContents().then(a=>a.every(x=>x==='未改动')),true);
 const points=await p.evaluate(async()=>{
  const {soundcheckPoint}=await import('/src/showcase-soundcheck-scene.js');
  const r=document.getElementById('sc-canvas').getBoundingClientRect();
  return Array.from({length:6},(_,i)=>soundcheckPoint(Math.round(r.width),Math.round(r.height),i));
 });
 for(let i=0;i<6;i++){
  const [x,y]=points[i];await cv.tap({position:{x,y}});assert.match(await $(p,'selected').innerText(),new RegExp(' '+(i+1)+'$'));
 }
 await $(p,'submit').tap();assert.match(await $(p,'result').innerText(),/先比较/);
 let before=await cv.evaluate(c=>c.toDataURL());await $(p,'hear-reference').tap();
 await p.waitForFunction(()=>document.body.dataset.playing==='true'&&document.getElementById('sc-audio').textContent.startsWith('正在播放'));
 await $(p,'submit').scrollIntoViewIfNeeded();
 assert.equal(await $(p,'stop').evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e;}),true);
 assert.equal(await cv.evaluate(c=>c.toDataURL()),before);await $(p,'stop').tap();assert.doesNotMatch(await $(p,'receipt').innerText(),/1 \/ 2/);
 await audition(p,'hear-reference',refGuide,98,2);
 const dry=await audition(p,'hear-broken',wrongGuide,98,3);
 assert.equal(dry[0].type,'triangle');
 assert.match(await $(p,'receipt').innerText(),/不检测实际听见/);
 // Correct number/types of operations on the wrong cue still fail; no answer is shown after failure.
 await cue(p,1).tap();await $(p,'lower').tap();
 await cue(p,3).tap();await $(p,'attack').tap();
 await $(p,'submit').tap();
 assert.equal(await $(p,'result').getAttribute('data-passed'),'false');
 assert.doesNotMatch(await $(p,'result').innerText(),/3 号|音位 3|A4|B♭4/);
 await cue(p,1).tap();await $(p,'raise').tap();await cue(p,2).tap();await $(p,'lower').tap();
 await $(p,'submit').tap();assert.equal(await $(p,'result').getAttribute('data-passed'),'true');
 const wet=await audition(p,'hear-draft',refGuide,98,3);
 assert.equal(wet.length,12);
 await $(p,'transfer').tap();assert.equal(await p.locator('table').count(),0);
 assert.match(await $(p,'clock').innerText(),/112 BPM/);
 await audition(p,'hear-reference',refB,112,2);
 await audition(p,'hear-broken',wrongB,112,4);
 await cue(p,1).tap();await $(p,'lower').tap();await cue(p,4).tap();await $(p,'attack').tap();
 await $(p,'submit').tap();assert.equal(await $(p,'result').getAttribute('data-passed'),'true');
 assert.equal(await audition(p,'hear-draft',refB,112,4).then(x=>x.length),12);
 assert.equal(await p.evaluate(()=>sessionStorage.getItem('overtone-showcase-journey-v1')),'sentinel demonstration only');
 const fallback=await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
 await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
 await fallback.goto(url);
 assert.ok(await $(fallback,'fallback').isVisible());
 assert.equal(await fallback.evaluate(()=>sessionStorage.getItem('overtone-showcase-journey-v1')),null);
 async function key(loc){await loc.focus();await fallback.keyboard.press('Enter');}
 await fallback.keyboard.press('Tab');assert.equal(await fallback.evaluate(()=>document.activeElement.className),'sc-skip');
 await fallback.keyboard.press('Enter');assert.equal(await fallback.evaluate(()=>document.activeElement.id),'sc-edit');
 await key($(fallback,'hear-reference'));assert.match(await $(fallback,'audio').innerText(),/不可用/);
 await key($(fallback,'score-toggle'));assert.equal(await fallback.locator('table').count(),2);
 assert.match(await $(fallback,'receipt').innerText(),/已打开事件谱/);assert.doesNotMatch(await $(fallback,'receipt').innerText(),/均播放/);
 assert.doesNotMatch(await $(fallback,'score-panels').innerText(),/正确|错误|修复处/);
 await key(cue(fallback,2));await key($(fallback,'lower'));await key(cue(fallback,3));await key($(fallback,'attack'));
 await key($(fallback,'submit'));assert.equal(await $(fallback,'result').getAttribute('data-passed'),'true');
 assert.equal(await $(fallback,'submit').evaluate(e=>getComputedStyle(e).outlineStyle),'solid');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({standaloneWithoutToken:true,sixProjectedTargets:true,blindNoPreSubmitScore:true,cancelledNotCounted:true,mobileStop:true,
  capturedExactPlan:{guideExpected:12,guideBroken:14,guideRepaired:12,heldOutExpected:12,heldOutBroken:14,heldOutRepaired:12},independentScoreOnlyKeyboard:true,realWrongSiteRejected:true,noAward:true,errors}));
}finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
