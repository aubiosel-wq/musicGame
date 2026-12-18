// Optional Chromium integration. Set COMPRESSOR_STATIC_QA=1 prior to route registration.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4276);
const base='http://127.0.0.1:'+port,url=base+'/compressor-studio.html';
const server=process.env.COMPRESSOR_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Compressor studio route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:965},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   window.csBuffers=[];const nodes=new WeakMap();
   const connect=AudioNode.prototype.connect, start=AudioBufferSourceNode.prototype.start;
   AudioNode.prototype.connect=function(d,...args){nodes.set(this,d);return connect.call(this,d,...args);};
   AudioBufferSourceNode.prototype.start=function(t,...args){
    const data=this.buffer.getChannelData(0),d=this.buffer.sampleRate,peaks=[];
    for(let z=0;z<5;z++){
     const from=Math.round(d*(z*.312+.029)),end=Math.round(d*(z*.312+.231));let max=0;
     for(let i=from;i<end;i++)max=Math.max(max,Math.abs(data[i]));peaks.push(20*Math.log10(max));
    }
    csBuffers.push({t,peaks,pad:nodes.get(this).gain.value,seconds:this.buffer.duration,samples:data.length});
    return start.call(this,t,...args);
   };
  });
  if(process.env.COMPRESSOR_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="compressor-studio.html"]').first().click();}
  const canvas=p.locator('#cs-canvas[data-cs-renderer=perspective]');await canvas.waitFor({timeout:5000});
  assert.equal(await canvas.getAttribute('data-cs-motion'),'reduced');
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:965});await p.waitForTimeout(41);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:965});await p.waitForTimeout(45);
  assert.equal(await p.evaluate(()=>csBuffers.length),0);
  await p.locator('#cs-submit').click();assert.match(await p.locator('#cs-status').textContent(),/先用这些参数/);
  const pos=async (type,value)=>p.evaluate(async ({type,value})=>{
   const {compressorProject,kneePoint,ratioPoint}=await import('./src/compressor-studio-scene.js');
   const q=document.querySelector('#cs-canvas').getBoundingClientRect(),P=compressorProject(Math.round(q.width),Math.round(q.height));
   const k=Object.fromEntries(['threshold','ratio','makeup'].map(v=>[v,Number(document.querySelector('#cs-'+v).value)]));
   k[type]=value;
   const [x,y]=(type==='threshold'?kneePoint:ratioPoint)(P,k);return{x:q.left+x,y:q.top+y};
  },{type,value});
  const drag=async(type,to)=>{
   await canvas.scrollIntoViewIfNeeded();
   const from=await pos(type,Number(await p.locator('#cs-'+type).inputValue())),end=await pos(type,to);
   await p.mouse.move(from.x,from.y);await p.mouse.down();await p.mouse.move(end.x,end.y,{steps:16});await p.mouse.up();
   assert.equal(await p.locator('#cs-'+type).inputValue(),String(to));
  };
  await drag('threshold',-24);await drag('ratio',4);
  await p.locator('#cs-probe').click();assert.match(await p.locator('#cs-metrics').textContent(),/−24.0 dBFS.*4.00:1/);
  await p.locator('#cs-submit').click();assert.equal(await p.locator('#cs-status').getAttribute('data-state'),'pass');
  if(process.env.COMPRESSOR_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-compressor-desktop.png',fullPage:true});
  await p.locator('#cs-dry').click();await p.waitForFunction(()=>csBuffers.length===1);await p.locator('#cs-stop').click();
  await p.locator('#cs-wet').click();await p.waitForFunction(()=>csBuffers.length===2);await p.locator('#cs-stop').click();
  const [a,z]=await p.evaluate(()=>csBuffers);
  assert.equal(a.seconds,1.56);assert.equal(a.seconds,z.seconds);assert.equal(a.samples,z.samples);
  assert.ok(Math.abs(a.pad-.065)<1e-7);assert.equal(a.pad,z.pad);
  for(const [i,n]of [-33,-25,-23.5,-21,-19.5].entries())assert.ok(Math.abs(z.peaks[i]-n)<.04);
  assert.ok(Math.abs(a.peaks[4]+6)<.04);
  await p.locator('#cs-transfer').click();assert.equal(await p.locator('#cs-data tr').count(),0);
  await drag('threshold',-30);
  await p.locator('#cs-ratio').selectOption('1');
  await p.locator('#cs-makeup').focus();for(let i=0;i<6;i++)await p.keyboard.press('ArrowLeft');
  assert.equal(await p.locator('#cs-makeup').inputValue(),'-6');
  await p.locator('#cs-probe').click();await p.locator('#cs-submit').click();assert.equal(await p.locator('#cs-status').getAttribute('data-state'),'retry');
  assert.match(await p.locator('[data-level="-21"]').textContent(),/−27.0.*−27.0/);
  assert.equal(await p.locator('[data-check=below]').getAttribute('data-pass'),'false');
  await p.locator('#cs-makeup').focus();for(let i=0;i<6;i++)await p.keyboard.press('ArrowRight');
  await drag('ratio',3);assert.equal(await p.locator('#cs-data tr').count(),0);
  await p.locator('#cs-probe').click();await p.locator('#cs-submit').click();
  assert.equal(await p.locator('#cs-status').getAttribute('data-state'),'pass');assert.match(await p.locator('#cs-result').textContent(),/首答 0\/5/);
  await p.locator('#cs-wet').click();await p.waitForFunction(()=>csBuffers.length===3);await p.locator('#cs-stop').click();
  const t=await p.evaluate(()=>csBuffers[2]);
  for(const [i,n]of [-40,-34,-29.333333,-25.333333,-22.666667].entries())assert.ok(Math.abs(t.peaks[i]-n)<.04);
  await p.setViewportSize({width:320,height:900});
  if(process.env.COMPRESSOR_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-compressor-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#cs-fallback').isVisible());
  await f.locator('#cs-threshold').focus();for(let i=0;i<4;i++)await f.keyboard.press('ArrowLeft');
  await f.locator('#cs-ratio').selectOption('4');await f.locator('#cs-probe').tap();await f.locator('#cs-submit').tap();
  assert.equal(await f.locator('#cs-status').getAttribute('data-state'),'pass');assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,actualKneeAndRatioDrag:true,measureHardKneeAndAboveRatio:true,realDryAndWetBuffers:true,guideWetPeaks:z.peaks,transferWetPeaks:t.peaks,fixedMonitorPad:z.pad,rejectedOutputGainShortcut:true,heldOutFirstPreserved:true,keyboardTouchWithoutCanvas:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
