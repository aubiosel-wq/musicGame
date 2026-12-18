// Optional Chromium integration. Set HISTORICAL_STATIC_QA=1 to use a temporary static server before route registration.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4254);
const base='http://127.0.0.1:'+port,url=base+'/historical-phrase-lab.html';
const server=process.env.HISTORICAL_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Historical phrase route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:970},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   window.hpProbe=[];const f=new WeakMap(),set=AudioParam.prototype.setValueAtTime,start=OscillatorNode.prototype.start;
   AudioParam.prototype.setValueAtTime=function(v,t){f.set(this,v);return set.call(this,v,t);};
   OscillatorNode.prototype.start=function(t){hpProbe.push({at:t,hz:f.get(this.frequency)});return start.call(this,t);};
  });
  if(process.env.HISTORICAL_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="historical-phrase-lab.html"]').first().click();}
  const canvas=p.locator('#hp-canvas[data-hp-renderer=perspective]');await canvas.waitFor({timeout:5000});
  assert.equal(await canvas.getAttribute('data-hp-motion'),'reduced');
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:970});await p.waitForTimeout(40);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:970});await p.waitForTimeout(40);
  const point=async(data)=>p.evaluate(async(o)=>{
   const {historicalProject,labMarkPoint,labBookPoint}=await import('./src/historical-phrase-lab-scene.js');
   const r=document.querySelector('#hp-canvas').getBoundingClientRect(),P=historicalProject(Math.round(r.width),Math.round(r.height));
   const [x,y]=o.book?labBookPoint(P,o.book):labMarkPoint(P,o.i,o.n);return{x,y};
  },data);
  await canvas.click({position:await point({i:0,n:8})});assert.equal(await p.locator('#hp-slot').inputValue(),'0');
  await canvas.click({position:await point({book:'baumont'})});assert.equal(await p.locator('#hp-source').inputValue(),'baumont');
  assert.match(await p.locator('#hp-source-link').getAttribute('href'),/conservatoiredeparis/);
  await canvas.click({position:await point({book:'couperin'})});assert.match(await p.locator('#hp-source-link').getAttribute('href'),/1717.*\/45$/);
  await p.locator('#hp-timing').selectOption('mild');await p.locator('#hp-pair').click();
  await p.waitForFunction(()=>hpProbe.length===6);
  const p1=await p.evaluate(()=>hpProbe.filter(x=>x.hz>300));
  assert.equal(p1.length,4);assert.equal(p1[0].hz,p1[2].hz);assert.equal(p1[1].hz,p1[3].hz);
  const deltaA=p1[1].at-p1[0].at,deltaB=p1[3].at-p1[2].at;
  assert.ok(Math.abs(deltaA-.50*60/88)<1e-5);assert.ok(Math.abs(deltaB-.58*60/88)<1e-5);
  await p.locator('#hp-stop').click();await p.locator('#hp-submit').click();assert.equal(await p.locator('#hp-errors li[data-reason=missing]').count(),2);
  const save=async(i,kind,source,obs)=>{
   await p.locator('#hp-slot').selectOption(String(i));await p.locator('#hp-kind').selectOption(kind);await p.locator('#hp-source').selectOption(source);
   await p.locator('#hp-observation').selectOption(obs);await p.locator('#hp-attach').click();
  };
  await save(0,'support','couperin','conjunct');await save(2,'scope','couperin','leap');
  await p.locator('#hp-submit').click();assert.equal(await p.locator('#hp-status').getAttribute('data-state'),'pass');
  if(process.env.HISTORICAL_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-historical-desktop.png',fullPage:true});
  await p.locator('#hp-transfer').click();assert.ok(await p.locator('#hp-hint').isHidden());
  assert.match(await p.locator('#hp-case-code').textContent(),/108 BPM.*F 大调/);
  await canvas.click({position:await point({i:3,n:10})});assert.equal(await p.locator('#hp-slot').inputValue(),'3');
  await p.locator('#hp-timing').selectOption('clear');await p.evaluate(()=>hpProbe.length=0);
  await p.locator('#hp-pair').click();await p.waitForFunction(()=>hpProbe.length===6);
  const p2=await p.evaluate(()=>hpProbe.filter(x=>x.hz>300));
  assert.ok(Math.abs(p2[3].at-p2[2].at-.66*60/108)<1e-5);await p.locator('#hp-stop').click();
  await save(3,'support','realization','conjunct');await save(2,'scope','couperin','leap');
  assert.ok(await p.locator('#hp-timing').isDisabled());await p.locator('#hp-submit').click();
  assert.equal(await p.locator('#hp-errors li[data-reason=source]').count(),1);assert.equal(await p.locator('#hp-errors li[data-reason=observation]').count(),1);
  await save(3,'support','couperin','conjunct');await save(2,'scope','couperin','dotted');
  await p.locator('#hp-submit').click();assert.equal(await p.locator('#hp-status').getAttribute('data-state'),'pass');
  await p.setViewportSize({width:320,height:900});
  if(process.env.HISTORICAL_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-historical-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#hp-fallback').isVisible());
  await f.locator('#hp-slot').focus();await f.keyboard.press('ArrowDown');assert.equal(await f.locator('#hp-slot').inputValue(),'1');
  await f.locator('[data-beat="5"]').tap();assert.equal(await f.locator('#hp-slot').inputValue(),'5');
  await f.locator('#hp-timing').selectOption('clear');assert.match(await f.locator('#hp-status').textContent(),/原始谱面与 A 不变/);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,projectedBooksAndBeat:true,actualGuideABOnsetsSec:[deltaA,deltaB],actualTransferOnsetSec:p2[3].at-p2[2].at,wrongSourceAndObservationRejected:true,immutableDotted:true,guidePass:true,transferPass:true,reducedMotion:true,keyboardTouchNoCanvas:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
