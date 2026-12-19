// Actual local inputs and synthetic source time; no physical gesture/listening qualification.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),path=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5721),origin='http://127.0.0.1:'+port;
const root=process.env.QA_TREE||path.resolve(__dirname,'..'),q=p=>key=>p.locator('#ate-'+key);
const sequence=['clap','little','ring','middle','clap','wave','clap','wave'];
const startKey='qa-ate-start',stopKey='qa-ate-stop',bufferStop='qa-ate-buffer-stop',oscStop='qa-ate-osc-stop';
async function boot(browser,{compact=false,deny=false,forced=false}={}){
 const w=compact?320:1440,h=compact?568:900;
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:compact,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
 const bad=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():(bad.push(r.request().url()),r.abort()));
 await p.addInitScript(({deny,startKey,stopKey,bufferStop,oscStop})=>{
  const v=window.__adiAudit={sources:0,taps:0,starts:[],buffers:[]},ids=new WeakMap();let found=0;
  const bump=key=>sessionStorage.setItem(key,String(Number(sessionStorage.getItem(key)||0)+1));
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='ate-canvas')v.taps++;},true);
  const C=window.AudioContext||window.webkitAudioContext;
  if(C){
   const Wrapped=class extends C{
    constructor(...args){super(...args);v.sources++;}
    createBufferSource(){
     const src=super.createBufferSource(),start=src.start.bind(src),stop=src.stop.bind(src);
     src.start=(at,...args)=>{if(!ids.has(src.buffer))ids.set(src.buffer,++found);v.buffers.push({at,length:src.buffer.length,sampleRate:src.buffer.sampleRate,duration:args[1],id:ids.get(src.buffer)});bump(startKey);return start(at,...args);};
     src.stop=(...args)=>{if(!args.length){bump(stopKey);bump(bufferStop);}return stop(...args);};
     return src;
    }
    createOscillator(){
     const o=super.createOscillator(),f=o.frequency.setValueAtTime.bind(o.frequency),p=o.start.bind(o),s=o.stop.bind(o);let hz,n;
     o.frequency.setValueAtTime=(value,t)=>{hz=value;return f(value,t);};
     o.start=(at,...rest)=>{n={at,hz,until:null};v.starts.push(n);bump(startKey);return p(at,...rest);};
     o.stop=(...args)=>{if(!args.length){bump(stopKey);bump(oscStop);}else if(n)n.until=args[0];return s(...args);};
     return o;
    }
   };
   if(window.AudioContext)window.AudioContext=Wrapped;else window.webkitAudioContext=Wrapped;
  }
 },{deny,startKey,stopKey,bufferStop,oscStop});
 await p.goto(origin+'/');if(compact)await p.getByRole('button',{name:'Open navigation'}).click();
 await p.locator('a[href="./adi-tala-entry-court.html"]').click();const r=q(p);
 await r('station').locator('option').nth(7).waitFor({state:'attached'});
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
 A.equal(await r('canvas').isHidden(),deny||forced);
 A.equal(await r('assist-events').locator('tbody tr').count(),0);
 A.equal(await p.evaluate(()=>window.__adiAudit.sources),0);
 return {p,r,clean:()=>{A.deepEqual(bad,[]);A.deepEqual(errors,[]);}};
}
async function write(p,tool,value,station=0){
 const r=q(p);await r('tool').selectOption(tool);
 if(tool!=='grouping')await r('station').selectOption(String(station));
 await r('value').selectOption(String(value));await r('commit').press('Enter');
}
async function phase(p,tool,tick,sub){
 await write(p,tool,tick,Math.floor(tick/sub));
}
async function structure(p,group='422',swapped=false){
 await write(p,'grouping',group);
 for(const [i,v] of sequence.entries())await write(p,'gesture',swapped&&i===1?'ring':swapped&&i===2?'little':v,i);
}
async function grade(p,mode,ok){
 const r=q(p);await r('check').press('Enter');
 A.equal(await r('result').getAttribute('data-mode'),mode);
 A.equal(await r('result').getAttribute('data-pass'),String(ok));
}
const cnt=(p,k)=>p.evaluate(k=>Number(sessionStorage.getItem(k)||0),k);
async function playing(p){
 const r=q(p),n=await cnt(p,startKey);
 await r('source').press('Enter');
 await p.waitForFunction(({n,k})=>Number(sessionStorage.getItem(k)||0)>n,{n,k:startKey},{polling:25,timeout:4500});
 return n;
}
async function natural(p,pulseCount){
 const r=q(p),before=await p.evaluate(()=>[window.__adiAudit.buffers.length,window.__adiAudit.starts.length]);
 await playing(p);
 const events=await p.evaluate(([buf,osc])=>({buffers:window.__adiAudit.buffers.slice(buf),phrase:window.__adiAudit.starts.length-osc}),before);
 A.equal(events.buffers.length,pulseCount);
 A.equal(events.phrase,36);
 A.ok(events.buffers.every(e=>e.length>=Math.floor(.035*e.sampleRate)&&e.length<=Math.ceil(.035*e.sampleRate)&&e.duration===.035));
 A.equal(new Set(events.buffers.map(e=>e.id)).size,1,'one identical native PCM neutral buffer per source run');
 const dt=pulseCount===64?.14:.16;
 A.ok(events.buffers.every((e,i)=>Math.abs(e.at-events.buffers[0].at-i*dt)<1e-7));
 await p.waitForFunction(()=>document.getElementById('ate-audio').dataset.sourceComplete==='true',null,{polling:25,timeout:14000});
 A.equal(await r('audio').getAttribute('data-active'),'false');
 A.equal(await r('audio').getAttribute('data-assisted'),'false');
}
async function compactTap(p){
 const r=q(p),cv=r('canvas');await cv.scrollIntoViewIfNeeded();
 const point=async()=>p.evaluate(async()=>{
  const {getStudy}=await import('/src/adi-tala-entry-court-model.js');
  const {projectAdiTalaCourt}=await import('/src/adi-tala-entry-court-scene.js');
  const c=document.querySelector('#ate-canvas'),rect=c.getBoundingClientRect();
  const v=projectAdiTalaCourt(c.clientWidth,c.clientHeight,getStudy('guide'),{station:0,tool:'gesture',pending:null});
  const hit=v.targets.find(t=>t.kind==='station'&&t.value===2);
  if(!hit)return null;
  const x=rect.left+c.clientLeft+hit.x,y=rect.top+c.clientTop+hit.y;
  return {x,y,w:hit.w,h:hit.h,clickable:document.elementFromPoint(x,y)===c};
 });
 let t=await point();
 if(t&&!t.clickable){await p.evaluate(y=>scrollBy(0,y-innerHeight*.72),t.y);t=await point();}
 A.ok(t?.clickable&&t.w>=44&&t.h>=44,JSON.stringify(t));
 await p.touchscreen.tap(t.x,t.y);A.equal(await p.evaluate(()=>window.__adiAudit.taps),1);
 A.equal(await r('station').inputValue(),'2');
 A.equal(await r('rows').locator('[data-station="2"]').getAttribute('data-value'),'');
}
async function ears(browser){
 const {p,r,clean}=await boot(browser);
 try{
  await structure(p);await phase(p,'entry',5,4);await phase(p,'return',7,4);
  await grade(p,'structure-only',false);
  A.equal(await r('result').getAttribute('data-gesture'),'true');
  await playing(p);await r('stop').press('Enter');
  A.equal(await r('audio').getAttribute('data-source-complete'),'false');
  A.equal(await r('assist-events').locator('tbody tr').count(),0);
  await natural(p,64);await grade(p,'listening',true);
  await phase(p,'return',0,4);await grade(p,'listening',false);
  A.equal(await r('result').getAttribute('data-entry'),'true');A.equal(await r('result').getAttribute('data-return'),'false');
  await phase(p,'return',7,4);await grade(p,'listening',true);
  await r('transfer').press('Enter');
  A.equal(await r('audio').getAttribute('data-source-complete'),'false');
  await structure(p,'242',true);await phase(p,'entry',2,3);await phase(p,'return',4,3);
  await natural(p,48);await grade(p,'listening',false);
  A.equal(await r('result').getAttribute('data-grouping'),'false');A.equal(await r('result').getAttribute('data-gesture'),'false');
  A.equal(await r('result').getAttribute('data-entry'),'true');A.equal(await r('result').getAttribute('data-return'),'true');
  await structure(p);await grade(p,'listening',true);
  await playing(p);const stop=await cnt(p,stopKey),n=await cnt(p,startKey),bufferBefore=await cnt(p,bufferStop),oscBefore=await cnt(p,oscStop);
  await p.locator('a[href="./index.html"]').click();
  A.ok(await cnt(p,stopKey)>stop,'actual Home cancels audio');
  A.ok(await cnt(p,bufferStop)>bufferBefore&&await cnt(p,oscStop)>oscBefore,'actual Home cancels both neutral PCM and phrase lanes');
  await p.goBack();await r('source').waitFor({state:'attached'});await p.waitForTimeout(225);
  A.equal(await cnt(p,startKey),n,'return must not autoplay');
  clean();return {listeningGuideAndTransfer:true,earlyStopNotComplete:true,independentFoils:true,nativeExitStop:true,quietBack:true};
 }finally{await p.close();}
}
async function written(browser,opt){
 const {p,r,clean}=await boot(browser,{compact:true,...opt});
 try{
  if(!opt.deny&&!opt.forced)await compactTap(p);
  await structure(p);await phase(p,'entry',5,4);await phase(p,'return',7,4);
  await grade(p,'structure-only',false);
  await r('assist').press('Enter');
  A.equal(await r('assist-events').locator('tbody tr').count(),12);
  A.equal(await r('audio').getAttribute('data-source-complete'),'false');
  await grade(p,'score-assisted',true);
  await r('transfer').press('Enter');A.equal(await r('assist-events').isHidden(),true);
  await r('assist').press('Enter');await structure(p);await phase(p,'entry',2,3);await phase(p,'return',4,3);
  await grade(p,'score-assisted',true);
  await r('reset').press('Enter');A.equal(await r('audio').getAttribute('data-assisted'),'true');
  await r('return-controls').press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'ate-value');
  A.equal(await p.evaluate(()=>window.__adiAudit.sources),0);
  clean();return {scoreAssistedOnly:true,transfer:true,noCanvas:!!opt.deny,forcedColors:!!opt.forced,actualTouch:!opt.deny&&!opt.forced};
 }finally{await p.close();}
}
(async()=>{
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Local server exited');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const results=[await ears(b),await written(b,{}),await written(b,{deny:true})];
  if(engine==='chromium')results.push(await written(b,{forced:true}));
  console.log(JSON.stringify({engine,version:b.version(),results,physicalDeviceAcceptance:false,actualHearingMeasured:false}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
