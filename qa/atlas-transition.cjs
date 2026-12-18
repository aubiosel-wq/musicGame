// Locally delayed navigation fixture. These numbers describe state-feedback
// timing under the fixture, not production load speeds or assistive-tech certification.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const http=require('node:http');
const fs=require('node:fs');

(async()=>{
  const root=resolve(__dirname,'..'),baseRef=process.env.ATLAS_ENTRY_BASELINE,baseDir=process.env.ATLAS_ENTRY_BASELINE_DIR;
  const port=Number(process.env.QA_PORT||4412),origin='http://127.0.0.1:'+(port+1),beforeOrigin='http://127.0.0.1:'+(port+2);
  const files=['/src/learning-atlas-game.js','/src/learning-atlas.css'];
  const compareBaseline=baseRef||baseDir;
  const prior=new Map(compareBaseline?files.map(path=>[path,baseDir?fs.readFileSync(resolve(baseDir,path.slice(1))):execFileSync('git',['show',baseRef+':'+path.slice(1)],{cwd:root})]):[]);
  const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;const proxies=[];
  const slowDoc=510,slowWav=350;
  function proxy(listen,before){
    const server=http.createServer((req,res)=>{
      const url=new URL(req.url,origin),path=url.pathname;
      if(before&&prior.has(path)){
        res.setHeader('Content-Type',path.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8');res.end(prior.get(path));return;
      }
      const delay=['/concert-hall.html','/restoration-bench.html'].includes(path)?slowDoc:path.endsWith('.wav')?slowWav:0;
      setTimeout(()=>{
        const request=http.request({hostname:'127.0.0.1',port,path:req.url,method:req.method},up=>{
          res.writeHead(up.statusCode,up.headers);up.pipe(res);
        });
        request.on('error',e=>res.destroy(e));request.end();
      },delay);
    });
    proxies.push(server);return new Promise(r=>server.listen(listen,'127.0.0.1',r));
  }
  try{
    await once(server.stdout,'data');
    await proxy(port+1,false);if(compareBaseline)await proxy(port+2,true);
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const errors=[];
    async function page(width,opts={}){
      const p=await browser.newPage({viewport:{width,height:900},hasTouch:width<600,reducedMotion:'reduce',...opts});
      p.on('pageerror',e=>errors.push(e.message));
      await p.addInitScript(()=>{
        // Window bubble runs after Atlas has handled the click and before default
        // navigation begins. Capture further samples from inside the old document.
        window.addEventListener('click',event=>{
          const link=event.target.closest?.('a[data-open]');
          if(!link)return;
          const stamp=performance.timeOrigin+performance.now(),measure=()=>{
            const b=document.querySelector('.atlas-departure'),bounds=b?.getBoundingClientRect(),style=b&&getComputedStyle(b);
            return {ms:Math.round(performance.timeOrigin+performance.now()-stamp),label:b?.textContent||'',
              onScreen:Boolean(b?.dataset.state==='opening'&&bounds?.top>=0&&bounds.bottom<=innerHeight&&bounds.left>=0&&bounds.right<=innerWidth),
              focusStyle:link.dataset.atlasDeparting||null,role:b?.getAttribute('role')??null,
              pointerEvents:style?.pointerEvents??null};
          };
          const data={stamp,handled:measure()};
          const save=()=>sessionStorage.setItem('fixture-atlas-departure',JSON.stringify(data));
          save();
          requestAnimationFrame(()=>{data.frame=measure();save();});
          setTimeout(()=>{data.wait=measure();save();},140);
          if(window.fixtureHoldNativeNavigation)event.preventDefault();
        });
      });
      return p;
    }
    const cases=[['concert-hall','.hall-canvas[data-hall-renderer=perspective]','#hall-listen'],
      ['restoration-bench','#rb-canvas[data-renderer=perspective]','#rb-run']];
    async function measure(width,before,room,selector,enabled){
      const p=await page(width),site=before?beforeOrigin:origin;
      const requests=[];
      await p.goto(site+'/learning-atlas.html');
      await p.locator('#atlas-jump').selectOption(room);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      const entry=p.locator('#atlas-enter');
      const href=await entry.getAttribute('href');
      p.on('request',req=>{if(req.url().startsWith(site))requests.push(new URL(req.url()).pathname);});
      if(width===390)await entry.press('Enter',{noWaitAfter:true});
      else if(width===320)await entry.tap({noWaitAfter:true});
      else await entry.click({noWaitAfter:true});
      await p.waitForURL('**/'+room+'.html');
      await p.locator(selector).waitFor();
      const warmup=await p.evaluate(()=>{
        const data=JSON.parse(sessionStorage.getItem('fixture-atlas-departure')),nav=performance.getEntriesByType('navigation')[0];
        return {data,documentResponseMs:Math.round(performance.timeOrigin+nav.responseStart-data.stamp),
          stageSeenMs:Math.round(performance.timeOrigin+performance.now()-data.stamp),
          audioHint:document.querySelector('#rb-audio')?.textContent??null};
      });
      await p.waitForFunction(id=>!document.querySelector(id).disabled,enabled);
      const loaded=await p.evaluate(()=>{
        const stamp=JSON.parse(sessionStorage.getItem('fixture-atlas-departure')).stamp;
        return {controlsReadyMs:Math.round(performance.timeOrigin+performance.now()-stamp),
          wavBytes:performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.wav')).reduce((n,e)=>n+e.encodedBodySize,0)};
      });
      const readyRequestset=[...new Set(requests)].sort();
      if(room==='restoration-bench')assert.equal(loaded.wavBytes,720044);
      else assert.equal(loaded.wavBytes,0);
      if(!before){
        assert.equal(warmup.data.handled.onScreen,true);
        assert.match(warmup.data.handled.label,/正在进入「/);
        assert.equal(warmup.data.handled.role,'status');assert.equal(warmup.data.handled.pointerEvents,'none');
        assert.equal(warmup.data.handled.focusStyle,'true');
        assert.equal(warmup.data.frame?.onScreen,true);
        assert.equal(warmup.data.wait?.onScreen,true);
        assert.ok(warmup.data.wait.ms<warmup.documentResponseMs);
      }else{
        assert.equal(warmup.data.handled.onScreen,false);
        assert.equal(warmup.data.handled.label,'');
      }
      assert.equal(href,'/'+room+'.html');
      await p.goBack();
      await p.locator('#atlas-resume').waitFor();
      assert.equal(await p.locator('#atlas-resume').getAttribute('href'),href);
      if(!before)assert.equal(await p.locator('.atlas-departure[data-state]').count(),0);
      await p.close();
      return {width,room,before,...warmup,...loaded,requests:readyRequestset,nativeResume:true};
    }
    const results=[];
    for(const width of [320,390,1440]){
      for(const [room,selector,enabled] of cases){
        const reference=compareBaseline?await measure(width,true,room,selector,enabled):null;
        const current=await measure(width,false,room,selector,enabled);
        if(reference)assert.deepEqual(current.requests,reference.requests);
        results.push({width,room,reference,current});
      }
      // Capture the same viewport while the test deliberately holds native
      // departure after the Atlas click handler; live navigation is tested above.
      if(process.env.ATLAS_ENTRY_CAPTURES){
        for(const before of (compareBaseline?[true,false]:[false])){
          const p=await page(width,{forcedColors:'none'});
          await p.goto((before?beforeOrigin:origin)+'/learning-atlas.html');
          await p.locator('#atlas-jump').selectOption('restoration-bench');
          await p.evaluate(()=>window.fixtureHoldNativeNavigation=true);
          await p.locator('#atlas-enter').click({noWaitAfter:true});
          await p.screenshot({path:'/tmp/atlas-entry-'+(before?'before':'after')+'-'+width+'.png'});
          await p.close();
        }
      }
    }
    const split=await page(320,{forcedColors:'active'});
    await split.goto(origin+'/learning-atlas.html');
    await split.locator('#atlas-jump').selectOption('restoration-bench');
    await split.evaluate(()=>{
      window.fixtureHoldNativeNavigation=true;
      document.querySelector('#atlas-enter').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true}));
    });
    assert.equal(await split.locator('.atlas-departure[data-state]').count(),0);
    await split.evaluate(()=>{
      const link=document.querySelector('#atlas-enter');link.target='_blank';link.click();link.removeAttribute('target');
    });
    assert.equal(await split.locator('.atlas-departure[data-state]').count(),0);
    await split.locator('#atlas-enter').press('Enter',{noWaitAfter:true});
    const status=split.locator('.atlas-departure[data-state="opening"]');
    await status.waitFor();
    const box=await status.boundingBox();
    assert.ok(box&&box.width<=296&&box.x>=0&&box.x+box.width<=320);
    const attr=await split.locator('#atlas-enter').getAttribute('data-atlas-departing');
    assert.equal(attr,'true');
    await split.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    assert.equal(await split.locator('.atlas-departure[data-state]').count(),0);
    assert.equal(await split.locator('#atlas-enter').getAttribute('data-atlas-departing'),null);
    assert.equal(await split.locator('#atlas-enter').isEnabled(),true);
    await split.close();
    assert.deepEqual(errors,[]);
    const evidence={probe:'atlasNativeDepartureFeedback',baseline:baseRef||(baseDir?"frozen-files":null),localArtificialDelayMs:{document:slowDoc,wav:slowWav},
      outcomes:results.map(r=>({width:r.width,room:r.room,beforeVisible:r.reference?.data.wait?.onScreen??null,afterVisible:r.current.data.wait.onScreen,
        firstFrameFeedbackMs:r.current.data.frame.ms,waitingFeedbackMs:r.current.data.wait.ms,afterResponseMs:r.current.documentResponseMs,
        afterStageObservedMs:r.current.stageSeenMs,afterControlsReadyMs:r.current.controlsReadyMs,wavBytes:r.current.wavBytes,
        requestsUnchanged:r.reference?true:null,nativeResume:r.current.nativeResume})),
      modifiedAndNewTabRemainUnmarked:true,forcedColor320:true,staleFeedbackClearedOnReturn:true,pageErrors:errors};
    if(process.env.ATLAS_ENTRY_TRACE)fs.writeFileSync(process.env.ATLAS_ENTRY_TRACE,JSON.stringify(results,null,2));
    console.log(JSON.stringify(evidence));
  }finally{await browser?.close();for(const p of proxies)p.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
