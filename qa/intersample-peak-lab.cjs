// Muted calibration: trust browser actions; no device certification.
'use strict';
const A=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),P=require('playwright'),path=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5682),origin='http://127.0.0.1:'+port;
const tree=process.env.QA_TREE||path.resolve(__dirname,'..');
const q=p=>name=>p.locator('#ipl-'+name);
async function write(p,tool,value,channel){
 const r=q(p);await r('tool').selectOption(tool);if(channel)await r('channel').selectOption(channel);
 await r('value').selectOption(String(value));await r('commit').press('Enter');
}
async function expectGrade(p,yes){
 const r=q(p);await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),String(yes));
}
async function projected(p){
 const r=q(p),cv=r('canvas');
 await r('tool').selectOption('interval');await r('region').selectOption('48000');
 await cv.scrollIntoViewIfNeeded();
 const point=await p.evaluate(async()=>{
  const {getStudy,waveform}=await import('/src/intersample-peak-lab-model.js'),{projectPeakLab}=await import('/src/intersample-peak-lab-scene.js');
  const n=document.getElementById('ipl-canvas'),r=n.getBoundingClientRect();
  const g=projectPeakLab(n.clientWidth,n.clientHeight,{meta:getStudy('guide'),wave:waveform('guide',1,'left'),tool:'interval',overlay:true,region:48000,channel:'left',take:'b'});
  const t=g.controls.find(c=>c.track&&c.value==='q192002');
  if(!t)return null;
  const x=r.left+n.clientLeft+t.x,y=r.top+n.clientTop+t.y;
  return {x,y,w:t.w,h:t.h,hit:document.elementFromPoint(x,y)===n};
 });
 A.ok(point?.hit&&point.w>=44&&point.h>=44,JSON.stringify(point));
 await p.touchscreen.tap(point.x,point.y);
 A.equal(await p.evaluate(()=>window.__ipeak.touch),1);
 A.equal(await r('value').inputValue(),'q192002');
 A.equal(await r('rows').locator('[data-take=b]').getAttribute('data-witness'),null);
 await r('commit').press('Enter');
 A.equal(await r('rows').locator('[data-take=b]').getAttribute('data-witness'),'left:q192002');
}
async function exercise(browser,{deny=false,forced=false}={}){
 const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(deny=>{
  const a=window.__ipeak={touch:0,audio:0,media:0};
  for(const key of ['AudioContext','webkitAudioContext'])if(window[key])window[key]=class extends window[key]{constructor(...x){super(...x);a.audio++;}};
  HTMLMediaElement.prototype.play=function(){a.media++;return Promise.reject(Error('No calibration playback'));};
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  document.addEventListener('pointerup',ev=>{if(ev.isTrusted&&ev.pointerType==='touch'&&ev.target.id==='ipl-canvas')a.touch++;},true);
 },deny);
 try{
  A.equal((await p.goto(origin+'/')).status(),200);
  await p.getByRole('button',{name:'Open navigation'}).click();
  await p.locator('a[href="./intersample-peak-lab.html"]').click();
  const r=q(p);
  // The A/B options already exist in static HTML. Wait for the room to initialize,
  // so a correctly hidden pending Canvas is not mistaken for native fallback.
  await p.locator('#ipl-stage[data-ready="true"]').waitFor({state:'attached'});
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  A.equal(await r('stage').getAttribute('data-renderer'),deny||forced?'native':'canvas');
  A.equal(await r('loading').isHidden(),true);
  A.equal(await r('canvas').isHidden(),deny||forced);
  A.equal(await r('fallback').isHidden(),!deny&&!forced);
  A.ok(await r('source-meter').getAttribute('data-sample-peak'));
  A.equal(await r('overlay').getAttribute('aria-pressed'),'false');
  A.equal(await r('source-meter').getAttribute('data-true-peak'),null);
  A.equal(await r('reconstruction').locator('li').count(),0);
  const rawA=await r('source-meter').getAttribute('data-sample-peak');
  await r('overlay').press('Enter');
  A.equal(await r('reconstruction').locator('[data-quarter]').count(),49);
  const aPeak=+(await r('source-meter').getAttribute('data-true-peak'));
  await write(p,'interval','none');await write(p,'gain',0);await write(p,'decision','within');
  await r('take').selectOption('b');
  const rawB=await r('source-meter').getAttribute('data-sample-peak');
  A.ok(Math.abs(+rawA-+rawB)<1e-5);
  A.equal(await r('source-meter').getAttribute('data-true-peak'),null);
  await r('overlay').press('Enter');
  A.ok(+(await r('source-meter').getAttribute('data-true-peak'))-aPeak>2.8);
  if(!deny&&!forced)await projected(p);
  await write(p,'gain',-1);await write(p,'decision','above');
  await write(p,'interval','q192002','right');await expectGrade(p,false);
  const wrong=r('feedback').locator('[data-take=b]');
  A.equal(await wrong.getAttribute('data-verdict-pass'),'true');A.equal(await wrong.getAttribute('data-witness-pass'),'false');
  await write(p,'interval','q192002','left');await write(p,'gain',0);await expectGrade(p,false);
  A.equal(await wrong.getAttribute('data-witness-pass'),'true');A.equal(await wrong.getAttribute('data-ceiling'),'false');
  await write(p,'gain',-6);await expectGrade(p,false);A.equal(await wrong.getAttribute('data-retained'),'false');
  await write(p,'gain',-1);await expectGrade(p,true);
  await r('transfer').press('Enter');
  A.equal(await r('rows').locator('[data-witness]').count(),0);
  await write(p,'interval','none');await write(p,'gain',0);await write(p,'decision','within');
  await r('take').selectOption('b');await r('overlay').press('Enter');
  await write(p,'gain',-1);await write(p,'decision','above');
  await write(p,'interval','q192003','left');await expectGrade(p,false);
  await write(p,'interval','q192003','right');await expectGrade(p,true);
  await r('return-controls').press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'ipl-controls');
  A.deepEqual(await p.evaluate(()=>{const a=window.__ipeak;return [a.audio,a.media];}),[0,0]);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  return {deny,forced,muteVerified:true,sourceSealedUntilExplicitOverlay:true,independentWitnessFoils:true,transferRight:true,
   trustedTouch:!deny&&!forced,nativeFocus:true,physicalDeviceAcceptance:false};
 }finally{await p.close();}
}
(async()=>{
 const child=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server stopped');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const results=[await exercise(b),await exercise(b,{deny:true})];
  if(engine==='chromium')results.push(await exercise(b,{forced:true}));
  console.log(JSON.stringify({engine,version:b.version(),results}));
 }finally{await b?.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
