'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const {withStemNullDownloads}=require('./stem-null-downloads.cjs');
const root=resolve(__dirname,'..'),host='127.0.0.1',port=Number(process.env.QA_PORT||4894);
const base='http://'+host+':'+port,url=base+'/stem-null-studio.html';
const servedRoot=resolve(process.env.QA_STATIC_DIR||root);
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
withStemNullDownloads(root,async downloadsPath=>{
 const server=spawn('python3',['-u','-m','http.server',String(port),'--bind',host],
  {cwd:servedRoot,stdio:['ignore','pipe','ignore']});
 let serverError,startup='';
 server.once('error',error=>{serverError=error;});
 server.stdout.on('data',chunk=>{startup=(startup+chunk).slice(-4096);});
 function serverAlive(){
  if(serverError)throw serverError;
  assert.ok(server.exitCode===null&&server.signalCode===null,'Stem studio server exited before readiness');
 }
 let browser;
 try{
  let ready=false;
  for(let i=0;i<60;i++){
   serverAlive();
   if(startup.includes('('+base+'/)')){
    try{ready=(await fetch(url,{method:'HEAD'})).ok;}catch{}
    serverAlive();
    if(ready)break;
   }
   await wait(50);
  }
  assert.ok(ready,'Stem studio page failed to serve');
  const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
  browser=await (engine==='webkit'?webkit:chromium).launch({
   downloadsPath,executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{}),
  });
  const p=await browser.newPage({viewport:{width:1280,height:860}});
  const requests=[],bad=[];
  p.on('request',r=>requests.push(r.url()));
  p.on('pageerror',e=>bad.push(e.message));
  p.on('response',r=>{if(r.status()>=400)bad.push(r.url()+': '+r.status());});
  await p.addInitScript(()=>{
    window.snProbe={writes:[],stops:0};
    const a=AudioBufferSourceNode.prototype.start,b=AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.start=function(...x){
      snProbe.writes.push({buffer:this.buffer,from:x[1]});return a.apply(this,x);
    };
    AudioBufferSourceNode.prototype.stop=function(...x){snProbe.stops++;return b.apply(this,x);};
  });
  await p.goto(url);
  const canvas=p.locator('#sn-scene[data-renderer=perspective]');
  await canvas.waitFor({timeout:7000});
  for(const width of [1280,760,390,320]){
    await p.setViewportSize({width,height:860});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.ok(await p.evaluate(async()=>{
      const {padPoints}=await import('./src/stem-null-studio-scene.js');
      const {CASES}=await import('./src/stem-null-studio-model.js');
      const r=document.querySelector('#sn-scene').getBoundingClientRect();
      return Object.values(CASES).flatMap(v=>padPoints(r.width,r.height,v)).every(p=>p.cx>5&&p.cy>5&&p.cx<r.width-5&&p.cy<r.height-5);
    }),'projected pads must remain on canvas');
  }
  assert.equal(await p.evaluate(()=>snProbe.writes.length),0);
  await p.setViewportSize({width:1280,height:860});
  const pass=()=>p.locator('#sn-verdict').getAttribute('data-state');
  const gate=p.locator('[data-case=transfer]');assert.ok(await gate.isDisabled());
  await p.locator('#sn-check').click();
  await p.waitForFunction(()=>document.querySelector('#sn-verdict').dataset.state==='retry');
  assert.equal(await p.locator('[data-download]').count(),0);
  await p.locator('#sn-cancel-demo').click();
  assert.match(await p.locator('#sn-demo-result').textContent(),/0 处非零.*分轨却有泄漏/);
  async function inspectListen(id,window){
    const n=await p.evaluate(()=>snProbe.writes.length);
    await p.locator(id).click();await p.waitForFunction(n=>snProbe.writes.length===n+1,n);
    const out=await p.evaluate(([n,g])=>{
      const info=snProbe.writes[n],buffer=info.buffer,k=buffer.getChannelData(0);
      let energy=0;
      for(let i=g[0]*2000;i<g[1]*2000;i++)energy+=k[i]**2;
      return {energy,rate:buffer.sampleRate,sourceSamples:buffer.length,from:info.from};
    },[n,window]);
    await p.locator('#sn-stop').click();return out;
  }
  const sm=await inspectListen('#sn-demo-master',[40,50]),ss=await inspectListen('#sn-demo-solo',[40,50]);
  assert.equal(sm.energy,0);assert.ok(ss.energy>0);assert.equal(sm.rate,48000);assert.equal(sm.from,40/24);
  await p.locator('#sn-cancel-demo').click();
  // Actual browser pointer selection in projection; second source and fine values via accessible controls.
  async function hit(kind,id){
    const pt=await p.evaluate(async([kind,id])=>{
      const {padPoints}=await import('./src/stem-null-studio-scene.js');
      const {CASES}=await import('./src/stem-null-studio-model.js');
      const r=document.querySelector('#sn-scene').getBoundingClientRect();
      const {cx,cy}=padPoints(r.width,r.height,CASES.guide).find(q=>q.kind===kind&&q.id===id);return {x:cx,y:cy};
    },[kind,id]);
    await canvas.click({position:pt});
  }
  await hit('source','ember');await hit('role','music');
  assert.equal(await p.locator('#sn-music-source').inputValue(),'ember');
  await p.getByRole('button',{name:'配乐 −1 帧',exact:true}).click();assert.equal(await p.locator('#sn-music-offset').inputValue(),'-2000');
  async function patch(r,s,n,g,sign){
    await p.locator('#sn-'+r+'-source').selectOption(s);
    await p.locator('#sn-'+r+'-offset').fill(String(n));
    await p.locator('#sn-'+r+'-gain').selectOption(g);
    await p.locator('#sn-'+r+'-sign').selectOption(String(sign));
  }
  await p.locator('#sn-music-gain').selectOption('half');
  await patch('fx','beryl',2000,'unit',-1);
  await p.locator('#sn-check').click();
  await p.waitForFunction(()=>document.querySelector('#sn-verdict').dataset.state==='retry');
  assert.match(await p.locator('#sn-audit').textContent(),/非零样本：配乐 80000/);
  assert.equal(await p.locator('[data-download]').count(),0);
  await p.getByRole('button',{name:'配乐 −1 样本',exact:true}).click();
  assert.equal(await p.locator('#sn-music-offset').inputValue(),'-2001');
  await p.locator('#sn-check').click();
  await p.waitForFunction(()=>document.querySelector('#sn-verdict').dataset.state==='pass');
  assert.equal(await pass(),'pass');
  const silent=await inspectListen('#sn-difference',[0,96]);assert.equal(silent.energy,0);
  async function download(name){
   const [d]=await Promise.all([p.waitForEvent('download'),p.locator('[data-download='+name+']').click()]);
   const stream=await d.createReadStream(),chunks=[];
   for await (const part of stream)chunks.push(part);
   return {name:d.suggestedFilename(),buf:Buffer.concat(chunks)};
  }
  async function auditDownload(id,roles,N,guards){
   const f=await download('receipt'),manifest=JSON.parse(f.buf.toString('utf8'));
   assert.equal(manifest.fixture,id);assert.equal(manifest.timebase.samples,N);
   assert.equal(manifest.mastersMinusReference.nonzero,0);assert.equal(manifest.writtenMasterMinusSignedStemSum.nonzero,0);
   assert.ok(manifest.quietGuards.every(g=>g.pass));
   const exact={},samples={};
   for(const r of [...roles,'master']){
    const d=await download(r),b=d.buf;
    assert.equal(d.name,manifest.files[r].name);assert.equal(b.length,44+2*N);
    const digest=createHash('sha256').update(b).digest('hex');assert.equal(digest,manifest.files[r].sha256);
    assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt32LE(24),48000);assert.equal(b.readUInt16LE(22),1);
    assert.equal(b.toString('ascii',36,40),'data');assert.equal(b.readUInt32LE(40),N*2);
    for(const [from,to] of guards)for(let i=from*2000;i<to*2000;i++)assert.equal(b.readInt16LE(44+2*i),0);
    exact[r]=digest;samples[r]=b;
   }
   let nonzeroMaster=0;
   for(let i=0;i<N;i++){
    const v=44+2*i,s=roles.reduce((sum,r)=>sum+samples[r].readInt16LE(v),0);
    assert.equal(samples.master.readInt16LE(v),s,'independent repr of signed sum sample '+i);if(s!==0)nonzeroMaster++;
   }
   assert.ok(nonzeroMaster>0);return exact;
  }
  const g=await auditDownload('guide',['music','fx'],192000,[[40,50]]);
  await gate.click();
  assert.match(await p.locator('#sn-stage-title').textContent(),/双门/);
  assert.equal(await p.locator('[data-download]').count(),0);
  await patch('music','prism',2, 'double',-1);
  await patch('fx','nickel',-4000,'half',1);
  await patch('air','quartz',1999,'unit',1);
  await p.locator('#sn-check').click();
  await p.waitForFunction(()=>document.querySelector('#sn-verdict').dataset.state==='pass');
  const t=await auditDownload('transfer',['music','fx','air'],288000,[[52,64],[126,132]]);
  assert.notEqual(t.music,g.music);
  await p.locator('#sn-candidate').click();
  await p.waitForFunction(()=>document.querySelector('#sn-now').dataset.state==='playing');
  const before=await p.evaluate(()=>snProbe.stops);
  await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.ok(await p.evaluate(before=>snProbe.stops>before,before)); // Synthetic event, real source.
  if(process.env.QA_SCREENSHOT)await p.screenshot({path:process.env.QA_SCREENSHOT,fullPage:true});
  await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await p.locator('#sn-air-offset').fill('1998');
  assert.equal(await p.locator('[data-download]').count(),0);
  await p.locator('#sn-check').click();await p.waitForFunction(()=>document.querySelector('#sn-verdict').dataset.state==='retry');
  const f=await browser.newPage({viewport:{width:320,height:860},hasTouch:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);
  assert.ok(await f.locator('#sn-fallback').isVisible());
  await f.locator('#sn-music-source').selectOption('ember');
  const val=f.locator('#sn-music-offset');await val.focus();await val.fill('-2000');
  await f.getByRole('button',{name:'配乐 −1 样本',exact:true}).tap();assert.equal(await val.inputValue(),'-2001');
  assert.deepEqual(requests.filter(x=>!x.startsWith(base+'/')),[]);
  assert.deepEqual(requests.filter(x=>/\.(?:wav|mp3|flac)(?:$|\?)/i.test(x)),[]);
  assert.deepEqual(bad,[]);
  console.log(JSON.stringify({engine,version:browser.version(),viewportChecks:[1280,760,390,320],guide:g,transfer:t,
   oneSampleSpillDetected:80000,signedCancellation:true,damagedStemReallyAudible:ss.energy>0,contextTimebase:sm.rate,downloadedSignedSum:true,
   realAudioSyntheticPagehide:true,canvasPointerAndNativeFallback:true,noMediaRequests:true,errors:bad}));
 }finally{try{await browser?.close();}finally{server.kill();}}
},{servedRoot}).catch(e=>{console.error(e);process.exitCode=1;});
