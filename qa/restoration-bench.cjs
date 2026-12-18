const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4490),origin='http://127.0.0.1:'+port,url=origin+'/restoration-bench.html';
  const model=await import(pathToFileURL(resolve(root,'src/restoration-bench-model.js')));
  const {repairTargets}=await import(pathToFileURL(resolve(root,'src/restoration-bench-scene.js')));
  const server=process.env.RB_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:950},hasTouch:true,reducedMotion:'reduce',acceptDownloads:true});
    const errors=[],network=[];p.on('pageerror',e=>errors.push(e.message));
    p.on('response',res=>{if(res.url().endsWith('.wav'))network.push([res.url(),res.status(),res.headers()['content-type']]);});
    await p.addInitScript(()=>{
      window.rbAudio=[];
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(time,offset=0,duration,...args){
        const buf=this.buffer,signal=[];
        for(let c=0;c<buf.numberOfChannels;c++){
          const channel=buf.getChannelData(c);
          let square=0,weighted=0;
          for(let i=0;i<channel.length;i++){square+=channel[i]*channel[i];weighted+=channel[i]*(1+i%23);}
          signal.push([square,weighted]);
        }
        window.rbAudio.push({time,offset,duration,channels:buf.numberOfChannels,frames:buf.length,hz:buf.sampleRate,signal});
        return start.call(this,time,offset,duration,...args);
      };
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),result=p.locator('#rb-result');
    await canvas.waitFor();
    const ready=()=>p.waitForFunction(()=>document.querySelector('#rb-proof').textContent.includes('相符。'));
    await ready();
    assert.equal(await p.locator('#rb-proof').getAttribute('data-compute-mode'),'worker');
    assert.equal(await p.locator('#rb-segments button').count(),15);
    assert.equal(await p.locator('#rb-export').isDisabled(),true);
    assert.equal(network.length,1);
    const cell=(n)=>p.locator('#rb-segments [data-window="'+n+'"]');
    const file=(room)=>readFileSync(resolve(root,'.'+room.asset));
    const source=(room)=>{const clean=model.decodePCM16(file(room)).channels;return {clean,raw:model.distort(clean,room)};};
    const settings=(room,windows)=>({frequency:room.hum,intensity:'balanced',patch:'precise',windows,lowpass:false});
    const values=(all)=>all.map(samples=>{
      let square=0,weighted=0;
      for(let i=0;i<samples.length;i++){square+=samples[i]*samples[i];weighted+=samples[i]*(1+i%23);}
      return [square,weighted];
    });
    const currentMetrics=()=>p.locator('#rb-scores li[data-metric]').evaluateAll(items=>Object.fromEntries(items.map(el=>[el.dataset.metric,Number(el.dataset.db)])));
    async function mark(n){
      if(n!==null)await cell(n).click();
      await p.locator('#rb-mark').click();
    }
    async function listen(key,expected,offset,duration){
      await p.evaluate(()=>window.rbAudio.length=0);
      const active=p.locator('[data-play="'+key+'"]');
      await active.click();
      await p.waitForFunction(()=>window.rbAudio.length===1);
      const track=await p.evaluate(()=>window.rbAudio[0]);
      assert.deepEqual([track.channels,track.frames,track.hz,track.offset,track.duration],[2,180000,24000,offset,duration]);
      assert.deepEqual(track.signal,values(expected));
      assert.ok(track.time>0);
      await p.locator('#rb-stop').click();
    }
    async function run(doesPass,knownMetric=null){
      await p.locator('#rb-run').click();
      await p.waitForFunction(()=>Boolean(document.querySelector('#rb-result').dataset.passed));
      assert.equal(await result.getAttribute('data-passed'),String(doesPass));
      assert.equal(await result.getAttribute('data-compute-mode'),'worker');
      assert.equal(await p.locator('#rb-export').isEnabled(),doesPass);
      assert.equal(await p.locator('#rb-provenance').isEnabled(),doesPass);
      if(knownMetric)assert.equal(await p.locator('#rb-scores [data-metric='+knownMetric+']').getAttribute('data-pass'),'false');
      return currentMetrics();
    }
    async function download(room,{clean,raw},expected){
      const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#rb-export').click()]);
      assert.equal(download.suggestedFilename(),'overtone-restored-'+room.id+'.wav');
      const bytes=readFileSync(await download.path());
      assert.equal(bytes.length,720044);
      assert.deepEqual(bytes,Buffer.from(model.exportWave(expected)));
      const decoded=model.decodePCM16(bytes),score=model.evaluateRestoration(room,clean,raw,decoded.channels);
      assert.equal(score.passed,true);
      assert.deepEqual([decoded.sampleRate,decoded.frames,decoded.channelCount,decoded.bits],[24000,180000,2,16]);
      assert.match(await p.locator('#rb-download').textContent(),/720,044 字节/);
      const sha256=createHash('sha256').update(bytes).digest('hex');
      const [sidecar]=await Promise.all([p.waitForEvent('download'),p.locator('#rb-provenance').click()]);
      assert.equal(sidecar.suggestedFilename(),'overtone-restored-'+room.id+'.provenance.json');
      const data=JSON.parse(readFileSync(await sidecar.path(),'utf8'));
      assert.equal(data.audio.sha256,sha256);
      assert.equal(data.audio.bytes,bytes.length);
      assert.equal(data.origin.cleanExcerptWavSha256,room.sha256);
      assert.equal(data.origin.performer,'Kimiko Ishizaka');
      assert.equal(data.origin.license.id,'CC0-1.0');
      assert.equal(data.alterations.originalRecordingFaultsAsserted,false);
      assert.deepEqual(data.alterations.attemptedProcessing.windows,room.id==='guided'?[2,6,11]:[1,5,9,10]);
      return {bytes:bytes.length,sha256};
    }

    const guided=model.ROOMS.guided,originGuide=source(guided);
    await p.setViewportSize({width:390,height:900});await canvas.scrollIntoViewIfNeeded();
    const bb=await canvas.boundingBox(),position=repairTargets(Math.round(bb.width),Math.round(bb.height))[2].center;
    await canvas.tap({position:{x:position[0],y:position[1]}});
    assert.match(await p.locator('#rb-window').textContent(),/区段 3 · 1.00–1.50/);
    await listen('segment',originGuide.raw,1,.5);
    await listen('clean',originGuide.clean,0,7.5);
    await mark(null);await mark(6);await mark(11);
    await p.locator('#rb-frequency').selectOption('60');await run(false,'hum');
    await p.locator('#rb-frequency').selectOption('50');
    await p.locator('#rb-patch').selectOption('wide');await run(false,'attack');
    await p.locator('#rb-patch').selectOption('precise');
    await p.locator('#rb-lowpass').check();await run(false,'music');
    await p.locator('#rb-lowpass').uncheck();
    const g=await run(true),gWet=model.restore(originGuide.raw,settings(guided,[2,6,11])).audio;
    await listen('raw',originGuide.raw,0,7.5);await listen('after',gWet,0,7.5);
    const gWave=await download(guided,originGuide,gWet);
    if(process.env.RB_SCREENSHOTS)await p.screenshot({path:'/tmp/restoration-bench-mobile.png',fullPage:true});

    const transfer=model.ROOMS.transfer,originTransfer=source(transfer);
    await p.locator('#rb-transfer').click();await ready();
    assert.equal(network.length,2);
    assert.match(await p.locator('#rb-case').textContent(),/Variatio 1/);
    assert.equal(await p.locator('[data-play=clean]').isVisible(),false);
    assert.equal(await p.locator('#rb-segments [data-marked="1"]').count(),0);
    assert.equal(await p.locator('#rb-frequency').inputValue(),'0');
    await cell(0).focus();await p.keyboard.press('ArrowRight');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.window),'1');
    await mark(null);await mark(5);await mark(9);
    await p.locator('#rb-frequency').selectOption('60');
    await run(false,'click');
    await mark(10);
    const t=await run(true),tWet=model.restore(originTransfer.raw,settings(transfer,[1,5,9,10])).audio;
    await listen('segmentAfter',tWet,5,.5);
    const tWave=await download(transfer,originTransfer,tWet);
    assert.notEqual(tWave.sha256,gWave.sha256);
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:900});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      assert.ok(await p.locator('#rb-segments button').evaluateAll(buttons=>buttons.every(b=>b.getBoundingClientRect().width>=44&&b.getBoundingClientRect().height>=44)));
    }
    await p.setViewportSize({width:1440,height:950});
    if(process.env.RB_SCREENSHOTS)await p.screenshot({path:'/tmp/restoration-bench-desktop.png',fullPage:true});

    const fallback=await browser.newPage({viewport:{width:320,height:900},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.Worker=undefined;});
    await fallback.goto(url);await fallback.locator('#rb-fallback').waitFor();
    await fallback.waitForFunction(()=>document.querySelector('#rb-proof').textContent.includes('相符。'));
    assert.equal(await fallback.locator('#rb-proof').getAttribute('data-compute-mode'),'fallback');
    await fallback.locator('#rb-run').click();
    await fallback.waitForFunction(()=>document.querySelector('#rb-result').dataset.computeMode==='fallback');
    await fallback.locator('#rb-segments [data-window="1"]').focus();
    await fallback.keyboard.press('ArrowRight');
    await fallback.locator('#rb-mark').click();
    assert.equal(await fallback.locator('#rb-segments [data-window="2"]').getAttribute('data-marked'),'1');
    await fallback.locator('[data-play=raw]').click();
    await fallback.waitForFunction(()=>document.querySelector('[data-play=raw]').getAttribute('aria-pressed')==='true');

    const altered=await browser.newPage();
    const corrupt=Buffer.from(file(guided));corrupt[80]^=1;
    await altered.route('**/assets/restoration-bench-aria.wav',route=>route.fulfill({contentType:'audio/wav',body:corrupt}));
    await altered.goto(url);
    await altered.waitForFunction(()=>document.querySelector('#rb-proof').textContent.includes('无法加载或核验'));
    assert.equal(await altered.locator('#rb-run').isDisabled(),true);
    assert.ok(network.every(([_,status,mime])=>status===200&&/^audio\/(x-)?wav\b/i.test(mime)));
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({actualArchiveAudio:true,actualBufferPlayback:true,portableExportProvenanceHashesMatch:true,appWorkerProcessingWithVerifiedFallback:true,sourceHashesVerified:true,alteredAssetRejected:true,
      guided:{metrics:g,...gWave},transfer:{metrics:t,...tWave},wideAndMuffledRejected:true,wrongHumRejected:true,missingClickRejected:true,
      canvasTouch:true,nativeKeyboardAndNoCanvas:true,widths:[1440,390,320],errors}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
