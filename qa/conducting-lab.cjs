// Optional native Chromium / WebKit playthrough; see smoke-field-studies.cjs for Playwright setup.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),playwright=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4239);
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
assert.ok(['chromium','webkit'].includes(engine),'Unsupported QA engine '+engine);
const base='http://127.0.0.1:'+port,url=base+'/conducting-lab.html';
const server=process.env.CONDUCTING_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Conducting lab route not served');
  b=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,args:engine==='chromium'?['--disable-dev-shm-usage']:[]});
  const p=await b.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   window.cdAudit={starts:[]};
   const Ctor=window.AudioContext,osc=OscillatorNode.prototype.start;
   window.AudioContext=class extends Ctor{constructor(...args){super(...args);cdAudit.context=this;}};
   OscillatorNode.prototype.start=function(t){cdAudit.starts.push(t);return osc.call(this,t);};
  });
  if(process.env.CONDUCTING_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="conducting-lab.html"]').first().click();}
  const canvas=p.locator('#cd-canvas[data-cd-renderer=perspective]');await canvas.waitFor({timeout:5000});
  assert.equal(await canvas.getAttribute('data-cd-motion'),'reduced');assert.ok(await p.locator('#cd-transfer').isDisabled());
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:970});await p.waitForTimeout(42);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:980});
  if(process.env.CONDUCTING_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-conducting-desktop.png',fullPage:true});
  await p.locator('#cd-start').click();
  await p.waitForFunction(()=>cdAudit.starts.length>=4);
  const realPointer=await p.evaluate(async()=>{
   const {ANCHOR,GATES,makeRound}=await import('./src/conducting-lab-model.js');
   const {gestureCamera,gateScreen}=await import('./src/conducting-lab-scene.js');
   const el=document.querySelector('#cd-canvas'),rect=el.getBoundingClientRect(),cam=gestureCamera(Math.round(rect.width),Math.round(rect.height));
   const context=cdAudit.context,base=cdAudit.starts[0],round=makeRound('guided');
   const now=()=>{
    const ts=context.getOutputTimestamp?.(),t=performance.now();
    return (ts?.contextTime>0&&ts.performanceTime>0&&Math.abs(t-ts.performanceTime)<1000?ts.contextTime+(t-ts.performanceTime)/1000:context.currentTime)-base;
   };
   const send=(name,point)=>{
    const [x,y]=gateScreen(cam,...point);
    el.dispatchEvent(new PointerEvent(name,{bubbles:true,pointerId:7,isPrimary:true,button:0,clientX:rect.left+x,clientY:rect.top+y,pointerType:'touch'}));
   };
   send('pointerdown',ANCHOR);
   let previous=ANCHOR,index=0;
   return new Promise(resolve=>{
    function frame(){
     const t=now(),target=round.times[index];
     if(index>=round.times.length){send('pointerup',previous);resolve(cdAudit.starts.length);return;}
     const window=Math.min(.33,index===0?.33:(target-round.times[index-1])*.8);
     if(t>=target-window){
      const q=GATES[round.strokes[index]],mix=Math.min(1,(t-(target-window))/window);
      const point=[previous[0]+(q.x-previous[0])*mix,previous[1]+(q.y-previous[1])*mix];
      send('pointermove',point);
      if(mix===1){previous=[q.x,q.y];index++;}
     }
     requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
   });
  });
  await p.locator('#cd-result').waitFor({state:'visible',timeout:3500});
  const first=await p.locator('#cd-summary').textContent();
  assert.equal(await p.locator('#cd-result').getAttribute('data-state'),'pass',first+' '+await p.locator('#cd-hits').textContent());
  assert.ok(realPointer>19,'ensemble oscillators were not triggered');
  await p.locator('#cd-transfer').click();
  assert.equal(await canvas.getAttribute('data-cd-guides'),'hidden');
  await p.locator('[data-input=keys]').click();
  await p.evaluate(()=>cdAudit.starts=[]);
  await p.locator('#cd-start').click();await p.waitForFunction(()=>cdAudit.starts.length>=4);
  const second=await p.evaluate(async()=>{
   const {makeRound}=await import('./src/conducting-lab-model.js');
   const context=cdAudit.context,base=cdAudit.starts[0],r=makeRound('transfer'),key={Q:'KeyP',three:'Digit3',four:'Digit4',one:'Digit1',two:'Digit2',R:'KeyR',C:'KeyX'};
   let i=0;
   return new Promise(resolve=>{
    function frame(){
     const ts=context.getOutputTimestamp?.(),now=performance.now();
     const elapsed=(ts?.contextTime>0&&ts.performanceTime>0&&Math.abs(now-ts.performanceTime)<1000?ts.contextTime+(now-ts.performanceTime)/1000:context.currentTime)-base;
     if(elapsed>=r.times[i]){
      document.dispatchEvent(new KeyboardEvent('keydown',{code:key[r.strokes[i]],bubbles:true}));
      i++;
      if(i===r.times.length){resolve(cdAudit.starts.length);return;}
     }
     requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
   });
  });
  await p.locator('#cd-result').waitFor({state:'visible',timeout:3200});
  const summary=await p.locator('#cd-summary').textContent();
  assert.equal(await p.locator('#cd-result').getAttribute('data-state'),'pass',summary);
  assert.match(summary,/不评价空间轨迹/);
  await p.setViewportSize({width:320,height:900});
  if(process.env.CONDUCTING_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-conducting-mobile.png',fullPage:true});
  const fallback=await b.newPage();
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await fallback.goto(url);assert.ok(await fallback.locator('#cd-fallback').isVisible());assert.ok(await fallback.locator('#cd-keys').isVisible());
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:b.version(),widths,guidedContinuousPointer:first,guideAndEnsembleOscillators:realPointer,transferKeys:summary,transferOscillators:second,neutralTransfer:true,reducedMotion:true,canvasFallback:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
