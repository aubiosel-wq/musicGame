const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createServer}=require('node:http'),{once}=require('node:events');
const {createReadStream}=require('node:fs');const {stat}=require('node:fs/promises');
const path=require('node:path');const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),slug='duet-blocking-studio',port=Number(process.env.QA_PORT||4632),base='http://127.0.0.1:'+port,url=base+'/'+slug+'.html';
let host;
async function launch(){
 if(!process.env.QA_STATIC){host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});return;}
 host=createServer(async(req,res)=>{
  const p=new URL(req.url,base).pathname;
  if(![slug+'.html','styles.css','assets/overtone.svg'].includes(p.slice(1))&&!p.startsWith('/src/'+slug+'-')&&p!=='/src/'+slug+'.css')return void res.writeHead(404).end();
  const abs=path.resolve(root,'.'+p);
  try{if(!abs.startsWith(root+'/')||!(await stat(abs)).isFile())throw Error();}catch{return void res.writeHead(404).end();}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml'})[path.extname(abs)]);
  createReadStream(abs).pipe(res);
 });
 host.listen(port,'127.0.0.1');await once(host,'listening');
}
async function ready(){for(let i=0;i<70;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,55));}throw Error('not served');}
const $=(p,k)=>p.locator('#db-'+k);
const m=(p,k)=>p.locator('#db-marks [data-key="'+k+'"]'),floor=(p,k)=>p.locator('#db-floor [data-key="'+k+'"]');
const guideA=['L1','L2','C1','L1',1],guideB=['L1','L2','C1','R2',0],heldA=['L1','C1','C1','R1',1],heldB=['L1','C1','C1','C2',0];
const roles=['opening','reply','leadClose','replyClose'];
const guide=[['a',.50,67,.53],['a',1.25,69,.50],['a',2,67,.42],['b',4,62,.52],['b',4.75,65,.46],['b',5.50,67,.56],
 ['a',8.25,67,.66],['b',8.25,64,.61],['a',9,64,.75],['b',9,60,.70],['a',10,67,.70],['b',10,62,.70]];
const held=[['b',1,65,.61],['b',1.75,62,.50],['b',2.42,64,.55],['a',4.8,69,.47],['a',5.4,67,.56],['a',6.15,70,.66],
 ['a',9.25,67,.67],['b',9.25,64,.65],['a',10.25,72,.67],['b',10.25,68,.62],['a',11.25,69,.71],['b',11.25,65,.70]];
async function set(p,values,keyboard=false){
 for(const [i,k] of roles.entries()){
  if(keyboard){await m(p,k).focus();await p.keyboard.press('Enter');await floor(p,values[i]).focus();await p.keyboard.press('Enter');}
  else{await m(p,k).tap();await floor(p,values[i]).tap();}
 }
 await $(p,'entry').selectOption(String(values[4]));
}
async function submit(p,ok){await $(p,'submit').tap();assert.equal(await $(p,'result').getAttribute('data-passed'),String(ok));}
const near=(x,y,t=1e-6)=>assert.ok(Math.abs(x-y)<t,x+' != '+y);
const gain=(sx,sz,px,pz)=>1/(1+.105*Math.hypot(px-sx,pz-sz));
async function play(p,id,midi,tempo){
 await p.evaluate(()=>voices.length=0);await $(p,id).tap();
 await p.waitForFunction(()=>voices.length===24);
 const out=await p.evaluate(()=>voices),clock=out[0].at-midi[0][1]*60/tempo;
 for(const [i,[role,w,pitch,span]] of midi.entries())for(const j of [0,1]){
  const e=out[i*2+j];
  near(e.at-clock,w*60/tempo);near(e.off-e.at,span*60/tempo);
  near(e.freq,440*2**((pitch-69)/12)*(j?(role==='a'?2:3):1),.00025);
 }
 await p.keyboard.press('Escape');assert.match(await $(p,'audio').innerText(),/已停止/);
 return out;
}
const instrument=()=>{
 const op=OscillatorNode.prototype,start=op.start,stop=op.stop,ap=AudioParam.prototype,ramp=ap.exponentialRampToValueAtTime;
 const sk=AudioNode.prototype,connect=sk.connect,targets=new WeakMap(),ramps=new WeakMap(),ids=new WeakMap();
 window.voices=[];
 ap.exponentialRampToValueAtTime=function(v,t){const arr=ramps.get(this)??[];arr.push([v,t]);ramps.set(this,arr);return ramp.call(this,v,t);};
 sk.connect=function(dest,...args){if(this instanceof OscillatorNode&&dest instanceof GainNode)targets.set(this,dest.gain);return connect.call(this,dest,...args);};
 op.start=function(at){const env=ramps.get(targets.get(this));const rec={at,freq:this.frequency.value,peak:env?.[0]?.[0]};ids.set(this,rec);voices.push(rec);return start.call(this,at);};
 op.stop=function(off){const rec=ids.get(this);if(rec&&typeof off==='number'&&rec.off===undefined)rec.off=off;return stop.call(this,off);};
};
(async()=>{let browser;
try{
 await launch();await ready();browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
 const p=await browser.newPage({viewport:{width:320,height:710},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.addInitScript(instrument);
 await p.goto(url);const c=$(p,'canvas');assert.equal(await c.getAttribute('data-renderer'),'perspective');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await c.scrollIntoViewIfNeeded();
 const touch=await p.evaluate(async()=>{
  const r=document.getElementById('db-canvas').getBoundingClientRect();
  const {markPoint}=await import('/src/duet-blocking-studio-scene.js');
  return markPoint(Math.round(r.width),Math.round(r.height),'L1');
 });
 await c.tap({position:{x:touch[0],y:touch[1]}});
 assert.match(await m(p,'opening').innerText(),/L1/);
 await set(p,guideA);await submit(p,true);await $(p,'save').tap();
 await $(p,'compare').tap();assert.equal(await $(p,'result').getAttribute('data-compared'),'false');
 await set(p,guideB);await submit(p,true);await $(p,'compare').tap();assert.equal(await $(p,'result').getAttribute('data-compared'),'true');
 const A=await play(p,'a',guide,92),B=await play(p,'live',guide,92);
 near(A[14].peak,.155*gain(0,-4.1,-2.8,1.15));near(B[14].peak,.155*gain(0,-4.1,2.8,3.25));
 assert.ok(Math.abs(A[14].peak-B[14].peak)>.010);
 await $(p,'transfer').tap();assert.ok(await $(p,'hint').isHidden());assert.ok(await $(p,'guide-a').isHidden());
 assert.match(await $(p,'rules').innerText(),/送信人.*106 BPM|106 BPM.*送信人/);
 await set(p,['C2','C1','L1','C1',0]);await submit(p,false);
 const critical=p.locator('#db-feedback li');assert.equal(await critical.count(),1);
 assert.equal(await critical.getAttribute('data-issue'),'protected');assert.match(await critical.innerText(),/不能用尾声音量抵消/);
 await set(p,heldA);await submit(p,true);await $(p,'save').tap();
 await set(p,heldB);await submit(p,true);await $(p,'compare').tap();assert.equal(await $(p,'result').getAttribute('data-compared'),'true');
 const a=await play(p,'a',held,106),b=await play(p,'live',held,106);
 near(a[12].peak,.155*gain(2.45,-3.85,2.8,1.15));near(b[12].peak,.155*gain(2.45,-3.85,0,3.25));
 assert.ok(Math.abs(a[12].peak-b[12].peak)>.014);
 await set(p,['L1','R1','R1','L1',1]);await submit(p,false);
 assert.match(await p.locator('[data-issue=separation]').innerText(),/最小间距/);

 const fallback=await browser.newPage({viewport:{width:320,height:720},reducedMotion:'reduce'});
 await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
 await fallback.goto(url);assert.ok(await $(fallback,'fallback').isVisible());
 await fallback.keyboard.press('Tab');assert.equal(await fallback.evaluate(()=>document.activeElement.className),'db-skip');
 await fallback.keyboard.press('Enter');assert.equal(await fallback.evaluate(()=>document.activeElement.id),'db-edit');
 await set(fallback,guideA,true);
 await $(fallback,'submit').focus();await fallback.keyboard.press('Enter');assert.equal(await $(fallback,'result').getAttribute('data-passed'),'true');
 assert.equal(await $(fallback,'submit').evaluate(e=>getComputedStyle(e).outlineStyle),'solid');
 await $(fallback,'live').focus();await fallback.keyboard.press('Enter');assert.match(await $(fallback,'audio').innerText(),/音频不可用/);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({actualProjectedTouch320:true,immutableScoreVerifiedFourTakes:true,synthGainMeasuredFromGeometryTwoScenes:true,
  bothCasesTwoValidPlans:true,protectedMaskCannotBeOffsetByCoda:true,continuousCrossingRejected:true,noCanvasNoAudioKeyboard:true,errors}));
}finally{await browser?.close();if(host?.close)host.close();else host?.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
