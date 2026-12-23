'use strict';
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{resolve}=require('node:path'),crypto=require('node:crypto'),{readFile}=require('node:fs/promises'),pw=require('playwright');
const root=resolve(__dirname,'..'),host='127.0.0.1',port=Number(process.env.QA_PORT||4977);
const beforeRoot=process.env.QA_ATLAS_BEFORE,staticRoot=resolve(process.env.QA_STATIC_DIR||resolve(root,'dist'));
assert.ok(Number.isInteger(port)&&port>0&&port+(beforeRoot?1:0)<=65535,'Invalid Atlas port');
const urls={a:'http://'+host+':'+port,b:'http://'+host+':'+(port+1)};
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||process.env.ENGINE||'chromium';
assert.ok(['chromium','webkit'].includes(engine),'Unsupported browser: '+engine);
const servers=[];
function bindStatic(dir,endpoint){
 const child=spawn('python3',['-u','-m','http.server',String(endpoint),'--bind',host],{
  cwd:dir,stdio:['ignore','pipe','pipe'],
 });
 servers.push(child);
 return new Promise((resolveReady,rejectReady)=>{
  let output='',stderr='',done=false;
  const finish=error=>{
   if(done)return;
   done=true;clearTimeout(timer);
   if(error)rejectReady(error);else resolveReady();
  };
  const timer=setTimeout(()=>finish(new Error('Owned Atlas listener did not announce readiness on '+endpoint+': '+stderr)),5000);
  child.stdout.on('data',bytes=>{
   if(done)return;
   output=(output+bytes).slice(-4096);
   if(output.split(/\r?\n/).some(line=>line.startsWith('Serving HTTP on '+host+' port '+endpoint+' (')))finish();
  });
  child.stderr.on('data',bytes=>{if(!done)stderr=(stderr+bytes).slice(-4096);});
  child.once('error',finish);
  child.once('close',(code,signal)=>finish(new Error('Owned Atlas listener exited before binding '+endpoint+' ('+(signal||code)+'): '+stderr)));
 });
}
const initializer=flags=>{
 if(flags.noIntersection)Object.defineProperty(window,'IntersectionObserver',{value:undefined,configurable:true});
 if(flags.noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 const draw=CanvasRenderingContext2D.prototype.drawImage;
 window.atlasViewportQA={blits:0,heldIntersection:null};
 if(flags.holdViewportArrival){
  const Native=window.IntersectionObserver;
  window.IntersectionObserver=class extends Native{
   constructor(callback,options){
    super((entries,instance)=>{
     if(entries.some(e=>e.target.matches('.atlas-canvas')&&e.isIntersecting)&&!atlasViewportQA.revealed)
      atlasViewportQA.heldIntersection=()=>{atlasViewportQA.revealed=true;callback(entries,instance);};
     else callback(entries,instance);
    },options);
   }
  };
 }
 CanvasRenderingContext2D.prototype.drawImage=function(){
  if(this.canvas.matches('.atlas-canvas'))atlasViewportQA.blits++;
  return draw.apply(this,arguments);
 };
};
(async()=>{
 let browser;
 try{
  const served=[];
  for(const [site,dir,endpoint] of [[urls.a,staticRoot,port],...(beforeRoot?[[urls.b,beforeRoot,port+1]]:[])]){
   await bindStatic(dir,endpoint);
   const response=await fetch(site+'/learning-atlas.html',{signal:AbortSignal.timeout(5000)});
   assert.equal(response.status,200,site);
   const bytes=Buffer.from(await response.arrayBuffer());
   assert.deepEqual(bytes,await readFile(resolve(dir,'learning-atlas.html')),'Served wrong Atlas HTML: '+site);
   served.push({baseline:site===urls.b,ownedLoopback:true,atlasSha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  }
  browser=await pw[engine].launch({
   executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{}),
  });
  assert.equal(browser.browserType().name(),engine);
  const source=await import(resolve(root,'src/field-studies.js'));
  const model=await import(resolve(root,'src/learning-atlas-model.js'));
  const scene=await import(resolve(root,'src/learning-atlas-scene.js'));
  const districts=model.makeAtlasDistricts(model.atlasRooms(source.FIELD_STUDIES));
  const all=districts.flatMap(x=>x.pages.flat());
  const shots=[],errors=[],orientations=[],pinch=[],nativeZoom=[],servedDoorSets=[],forcedPaints=[];
  for(const width of [320,1280]){
   for(const [bucket,flags] of [[urls.a,{}],...(beforeRoot?[[urls.b,{baseline:true}]]:[]),[urls.a,{noIntersection:true}],[urls.a,{noCanvas:true}]]){
    const p=await browser.newPage({viewport:{width,height:width===320?655:860},deviceScaleFactor:1,hasTouch:width===320});
    p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(initializer,flags);
    await p.goto(bucket+'/learning-atlas.html');
    const jump=p.locator('#atlas-jump'),canvas=p.locator('.atlas-canvas');
    const loaded=await p.evaluate(async()=>{
      const f=await import('/src/field-studies.js'),m=await import('/src/learning-atlas-model.js');
      return m.makeAtlasDistricts(m.atlasRooms(f.FIELD_STUDIES));
    });
    const registered=loaded.flatMap(x=>x.pages.flat());
    assert.deepEqual(new Set(await jump.locator('option').evaluateAll(rows=>rows.map(n=>n.value))),new Set(registered.map(x=>x.id)));
    assert.equal(await jump.locator('option').count(),registered.length);
    assert.deepEqual(registered.map(x=>x.file),all.map(x=>x.file));
    if(flags.noCanvas&&width===320){
     const sets=[];
     for(const {pages} of loaded)for(const spread of pages){
      await jump.selectOption(spread[0].id);
      const links=await p.locator('#atlas-districts a[data-open]').evaluateAll(els=>els.map(x=>[x.dataset.open,x.getAttribute('href')]));
      assert.deepEqual(links,spread.map(x=>[x.id,'/'+x.file]));
      sets.push(...links);
     }
     assert.equal(sets.length,registered.length);
     assert.deepEqual(new Set(sets.map(x=>x[0])),new Set(registered.map(x=>x.id)));
     servedDoorSets.push({rooms:sets.length,spreads:loaded.reduce((n,x)=>n+x.pages.length,0)});
    }
    // Start on a different spread using native upper-fold control, before mobile map reveal.
    const court=loaded.find(x=>x.pages[0].length>=3&&x.id!==loaded[0].id);
    const spread=court.pages[0],first=spread[0],next=spread[1];
    if(flags.noCanvas&&width===320)await p.reload();
    const button=p.locator('[data-district="'+court.id+'"]');
    if(width===320)await button.tap();else await button.press('Enter');
    assert.equal(await jump.inputValue(),first.id);
    assert.equal(await p.evaluate(()=>localStorage.getItem('overtone-atlas-v1')),null);
    const pre=await p.evaluate(()=>({draws:atlasViewportQA.blits,canvasTop:document.querySelector('.atlas-canvas').getBoundingClientRect().top,h:innerHeight}));
    if(width===320&&!flags.noIntersection&&!flags.noCanvas&&!flags.baseline){
     assert.ok(pre.canvasTop>=pre.h);
     assert.equal(pre.draws,0,'upper controls caused offscreen map work');
    }
    if(flags.noCanvas){
     assert.equal(await canvas.getAttribute('data-atlas-renderer'),'unavailable');
     await p.locator('#atlas-next').press('ArrowRight');
     assert.equal(await jump.inputValue(),next.id);
    }else{
     await canvas.scrollIntoViewIfNeeded();
     await p.waitForFunction(()=>atlasViewportQA.blits>0);
     const original=await canvas.evaluate(c=>c.toDataURL());
     const img=crypto.createHash('sha256').update(original).digest('hex');
     if(!flags.noIntersection)shots.push({width,baseline:flags.baseline===true,img});
     const rect=await canvas.boundingBox(),hit=scene.atlasPortalTargets(Math.round(rect.width),Math.round(rect.height),spread).find(r=>r.id===next.id);
     assert.ok(hit&&hit.width>=44&&hit.height>=44);
     if(width===320)await canvas.tap({position:{x:hit.x,y:hit.y}});else await canvas.click({position:{x:hit.x,y:hit.y}});
     assert.equal(await jump.inputValue(),next.id,'latest spread hit geometry must be present on first visible tap');
     const idleCount=await p.evaluate(()=>atlasViewportQA.blits);
     await p.waitForTimeout(180);
     assert.equal(await p.evaluate(()=>atlasViewportQA.blits),idleCount);
     if(engine==='chromium'&&width===320&&!flags.baseline&&!flags.noIntersection){
      const normal=await canvas.evaluate(c=>c.toDataURL());
      const initial=await p.evaluate(()=>atlasViewportQA.blits);
      await p.emulateMedia({forcedColors:'active'});
      await p.waitForFunction(hash=>document.querySelector('.atlas-canvas').toDataURL()!==hash,normal);
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const on=await p.evaluate(()=>atlasViewportQA.blits);
      await p.emulateMedia({forcedColors:'none'});
      await p.waitForFunction(hash=>document.querySelector('.atlas-canvas').toDataURL()===hash,normal);
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const off=await p.evaluate(()=>atlasViewportQA.blits);
      assert.deepEqual([on-initial,off-on],[1,1]);
      forcedPaints.push({enable:on-initial,restore:off-on});
     }
    }
    if(!flags.baseline&&!flags.noIntersection&&!flags.noCanvas&&width===320){
     const before=await canvas.boundingBox(),third=spread[2];
     await p.setViewportSize({width:655,height:320});
     await canvas.scrollIntoViewIfNeeded();
     const after=await canvas.boundingBox();
     assert.ok(after.width>before.width+80);
     const pos=scene.atlasPortalTargets(Math.round(after.width),Math.round(after.height),spread).find(x=>x.id===third.id);
     await canvas.tap({position:{x:pos.x,y:pos.y}});
     assert.equal(await jump.inputValue(),third.id);
     await p.setViewportSize({width:320,height:655});
     await canvas.scrollIntoViewIfNeeded();
     const returned=await canvas.boundingBox(),back=scene.atlasPortalTargets(Math.round(returned.width),Math.round(returned.height),spread).find(x=>x.id===next.id);
     await canvas.tap({position:{x:back.x,y:back.y}});
     assert.equal(await jump.inputValue(),next.id);
     orientations.push({portrait:Math.round(before.width),landscape:Math.round(after.width),return:Math.round(returned.width),correctFirstTap:true});
     if(engine==='chromium'){
      const cdp=await p.context().newCDPSession(p);
      const beforeScale=await p.evaluate(()=>visualViewport.scale);
      let gestureFailure=null;
      try{await cdp.send('Input.synthesizePinchGesture',{x:150,y:400,scaleFactor:1.3,relativeSpeed:650,gestureSourceType:'touch'});}
      catch(e){gestureFailure=e.message;}
      await p.waitForTimeout(150);
      const scale=await p.evaluate(()=>visualViewport.scale);
      const actualPinch=scale>beforeScale+.05;
      pinch.push(actualPinch?{observable:true,before:beforeScale,after:scale,method:'Chromium browser touch pinch protocol'}:
       {observable:false,before:beforeScale,after:scale,reason:gestureFailure??'headless did not change visual viewport scale'});
      if(!actualPinch)await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1.3});
      const evaluatedScale=await p.evaluate(()=>visualViewport.scale);
      if(evaluatedScale>beforeScale+.05){
       await p.locator('#atlas-next').press('ArrowRight');
       assert.equal(await jump.inputValue(),third.id);
       await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
       await jump.selectOption(next.id);
       nativeZoom.push({observable:true,before:beforeScale,after:evaluatedScale,navigationIntact:true,
        method:actualPinch?'Chromium browser touch pinch protocol':'explicit native visual-viewport scale through browser protocol, no physical pinch claim'});
      }else nativeZoom.push({observable:false,reason:'browser exposed no measurable visual zoom'});
      await cdp.detach();
     }else{
      pinch.push({observable:false,reason:'no browser touch pinch protocol available in this WebKit harness'});
      const oldScale=await p.evaluate(()=>({dpr:devicePixelRatio,scale:visualViewport.scale}));
      await p.keyboard.press('Control+Equal');await p.waitForTimeout(120);
      const newScale=await p.evaluate(()=>({dpr:devicePixelRatio,scale:visualViewport.scale}));
      if(newScale.scale>oldScale.scale+.05||newScale.dpr>oldScale.dpr+.05){
       await p.locator('#atlas-next').press('ArrowRight');
       assert.equal(await jump.inputValue(),third.id);
       await p.keyboard.press('Control+Digit0');await jump.selectOption(next.id);
       nativeZoom.push({observable:true,before:oldScale,after:newScale,navigationIntact:true,method:'native browser keyboard zoom'});
      }else nativeZoom.push({observable:false,reason:'WebKit harness did not deliver observable keyboard zoom'});
     }
    }
    await p.locator('#atlas-bookmark').click();await p.locator('#atlas-rehearsal').click();
    const mark=await p.evaluate(()=>JSON.parse(localStorage.getItem('overtone-atlas-v1')));
    assert.deepEqual(mark,{last:null,visits:[],bookmarks:[next.id],rehearsals:[next.id]});
    await p.reload();
    await jump.selectOption(next.id);
    assert.equal(await p.locator('#atlas-enter').getAttribute('href'),'/'+next.file);
    assert.equal(await p.locator('#atlas-bookmark').getAttribute('aria-pressed'),'true');
    assert.equal(await p.locator('#atlas-rehearsal').getAttribute('aria-pressed'),'true');
    await p.close();
   }
  }
  // Separate race probe: hold a delivered, genuine IntersectionObserver record
  // while a real user tap reaches the newly visible map. No fake geometry or hit.
  const eager=await browser.newPage({viewport:{width:320,height:655},hasTouch:true});
  await eager.addInitScript(initializer,{holdViewportArrival:true});
  eager.on('pageerror',e=>errors.push(e.message));
  await eager.goto(urls.a+'/learning-atlas.html');
  const heldCourt=districts.find(x=>x.pages[0].length>=3&&x.id!==districts[0].id),heldSpread=heldCourt.pages[0];
  await eager.locator('[data-district="'+heldCourt.id+'"]').tap();
  const queuedCanvas=eager.locator('.atlas-canvas');
  await queuedCanvas.scrollIntoViewIfNeeded();
  await eager.waitForFunction(()=>typeof atlasViewportQA.heldIntersection==='function');
  assert.equal(await eager.evaluate(()=>atlasViewportQA.blits),0);
  const box=await queuedCanvas.boundingBox(),wanted=heldSpread[1].id;
  const heldHit=scene.atlasPortalTargets(Math.round(box.width),Math.round(box.height),heldSpread).find(x=>x.id===wanted);
  await queuedCanvas.tap({position:{x:heldHit.x,y:heldHit.y}});
  assert.equal(await eager.locator('#atlas-jump').inputValue(),wanted);
  assert.equal(await eager.evaluate(()=>atlasViewportQA.blits),1,'pointer demand painted current hit geometry before the observer ran');
  await eager.evaluate(()=>atlasViewportQA.heldIntersection());
  assert.equal(await eager.locator('#atlas-enter').getAttribute('data-open'),wanted);
  await eager.close();
  if(beforeRoot)for(const width of [320,1280]){
   const match=shots.filter(s=>s.width===width);
   assert.equal(match.length,2);assert.equal(match[0].img,match[1].img,'visible map must retain identical pixels for this fixed region');
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:browser.version(),serve:'static',served,rooms:all.length,shots,nativeHitAfterOffscreenUpdate:true,firstRealTapWithActualObserverRecordHeld:true,servedDoorSets,orientations,pinch,nativeZoom,forcedPaints,
   eagerCompatibilityFallback:true,canvasFreeKeyboard:true,storageVerified:true,idleDrawSuppressed:true,errors},null,2));
 }finally{await browser?.close();for(const p of servers)p.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
