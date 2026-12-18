// Run: BROWSER_EXECUTABLE=/path/to/chromium node qa/rehearsal-equity.cjs
// Executes the actual lesson in Chromium via a loopback-only static entry (no registry edits).
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {readFile,mkdir}=require('node:fs/promises');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const root=resolve(__dirname,'..');
const port=Number(process.env.QA_PORT||4642);
const url='http://127.0.0.1:'+port+'/rehearsal-equity.html';
const capture=process.env.CAPTURE_DIR;
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',svg:'image/svg+xml'};
const h=createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  if(!/^\/(rehearsal-equity\.html|src\/rehearsal-equity[\w-]*\.(css|js)|assets\/overtone\.svg)$/.test(pathname)){res.writeHead(404);return res.end();}
  try{const body=await readFile(root+pathname);res.writeHead(200,{'content-type':types[pathname.split('.').at(-1)]});res.end(body);}
  catch{res.writeHead(404);res.end();}
});
const guidePlans=[['window','text',1],['upper','board',2],['center','text',2]];
const heldPlans=[['north','board',2],['quiet','text',1],['bench','both',1],['arrival','text',2]];
async function shot(page,name){
  if(capture){await mkdir(capture,{recursive:true});await page.screenshot({path:resolve(capture,name+'.png')});}
}
async function edit(page,lab,form,keyboard=false){
  await page.locator('#eq-'+form)[keyboard?'press':'tap'](...(keyboard?['Enter']:[]));
  for(const [i] of lab.repairs[form]){
    const cell=lab.score[i];
    await page.locator('#eq-grid [data-tick="'+i+'"]')[keyboard?'press':'tap'](...(keyboard?['Enter']:[]));
    await page.locator('#eq-kind').selectOption(cell.kind);
    if(cell.kind!=='rest')await page.locator('#eq-pitch').selectOption(String(cell.pitch));
    await page.locator('#eq-save')[keyboard?'press':'tap'](...(keyboard?['Enter']:[]));
  }
}
async function assign(page,plans){
  for(const [who,form,slot] of plans){
    await page.locator('#eq-seats [data-seat="'+who+'"]').tap();
    await page.locator('#eq-format').selectOption(form);
    await page.locator('#eq-slot').selectOption(String(slot));
  }
}
async function grade(page,pass){
  await page.locator('#eq-grade').tap();
  assert.equal(await page.locator('#eq-result-title').textContent(),pass?'两稿等价 · 各席有案':'还有条件未满足');
}
async function audio(page,button,expected){
  const n=await page.evaluate(()=>window.eqStarts.length);
  await page.locator('#eq-play-'+button).tap();
  await page.waitForFunction(({n,count})=>window.eqStarts.length>=n+count,{n,count:expected.events.length});
  const observed=await page.evaluate(n=>window.eqStarts.slice(n),n);
  assert.equal(observed.length,expected.events.length);
  const t0=observed[0].time-expected.events[0].time;
  for(const [i,x] of observed.entries()){
    const wanted=expected.events[i];
    assert.ok(Math.abs(x.hz-wanted.hz)<.001);
    assert.ok(Math.abs(x.time-t0-wanted.time)<1e-6);
    assert.ok(Math.abs(x.end-x.time-wanted.length)<1e-6);
    assert.equal(x.type,'triangle');
  }
  await page.locator('#eq-stop').tap();
  return observed.length;
}
(async()=>{
  const {LABS,blank,audible,pitchName}=await import(pathToFileURL(resolve(root,'src/rehearsal-equity-model.js')).href);
  const {courtLayout}=await import(pathToFileURL(resolve(root,'src/rehearsal-equity-scene.js')).href);
  const G=LABS.guide,T=LABS.transfer;
  let browser;
  try{
    h.listen(port,'127.0.0.1');await once(h,'listening');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const main=await browser.newPage({viewport:{width:390,height:840},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];
    main.on('pageerror',e=>errors.push(e.message));
    main.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    await main.addInitScript(()=>{
      window.eqStarts=[];
      const start=OscillatorNode.prototype.start, stop=OscillatorNode.prototype.stop, running=new WeakMap();
      OscillatorNode.prototype.start=function(time=0){
        const observation={time,hz:this.frequency.value,type:this.type};
        eqStarts.push(observation);running.set(this,observation);return start.call(this,time);
      };
      OscillatorNode.prototype.stop=function(time=0){
        const found=running.get(this);if(found&&found.end===undefined)found.end=time;
        return stop.call(this,time);
      };
    });
    await main.goto(url);
    await main.locator('#eq-seats button').last().waitFor();
    assert.equal(await main.locator('#eq-transfer').isDisabled(),true);
    assert.equal(await main.evaluate(()=>document.documentElement.scrollWidth),390);
    const scene=main.locator('#eq-canvas');
    await scene.scrollIntoViewIfNeeded();
    const r=await scene.boundingBox(),layout=courtLayout(r.width,r.height,3);
    const target=layout.seats[2];
    await scene.tap({position:{x:target.cx,y:target.cy}});
    assert.match(await main.locator('#eq-need').textContent(),/中庭席/);
    await shot(main,'guide-court-390');
    const snapshots=[await audio(main,'ref',audible(G,G.score)),await audio(main,'text',audible(G,blank(G).drafts.text)),
      await audio(main,'board',audible(G,blank(G).drafts.board))];
    await edit(main,G,'text');
    await main.locator('#eq-board').tap();
    assert.match(await main.locator('#eq-grid [data-tick="8"]').getAttribute('aria-label'),/起音/);
    await edit(main,G,'board');
    assert.match(await main.locator('#eq-grid [data-tick="8"]').getAttribute('aria-label'),/沿用上一音/);
    assert.match(await main.locator('#eq-grid [data-tick="10"]').getAttribute('aria-label'),/起音/);
    assert.equal(await main.locator('#eq-grid [data-tick="8"] b').textContent(),'▬');
    await assign(main,guidePlans);await grade(main,true);
    for(const f of ['text','board'])snapshots.push(await audio(main,f,audible(G,G.score)));
    await main.locator('#eq-transfer').tap();
    assert.match(await main.locator('#eq-meter').textContent(),/3\/4/);
    assert.equal(await main.locator('#eq-grid button').count(),12);
    assert.doesNotMatch(await main.locator('#eq-result-title').textContent(),/证书|学会/);
    await edit(main,T,'text');await edit(main,T,'board');await assign(main,heldPlans);
    await assign(main,[['bench','board',1]]);await grade(main,false);
    assert.match(await main.locator('#eq-result-rows li').filter({hasText:'回廊席'}).textContent(),/未预留两套/);
    await assign(main,[['bench','both',2]]);await grade(main,false);
    assert.match(await main.locator('#eq-result-rows li').filter({hasText:'北廊席'}).textContent(),/资源超额/);
    await assign(main,[['bench','both',1]]);await grade(main,true);
    assert.match(await main.locator('#eq-result-rows li').filter({hasText:'回廊席'}).textContent(),/偏好仍待确认/);
    await assign(main,[['quiet','text',2]]);await grade(main,true);
    for(const f of ['ref','text','board'])snapshots.push(await audio(main,f,audible(T,T.score)));
    await shot(main,'held-board-and-report-390');
    const desk=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    await desk.goto(url);await desk.locator('#eq-seats button').first().waitFor();
    await shot(desk,'guide-overview-1440');await desk.close();
    const fallback=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,forcedColors:'active',reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{
      HTMLCanvasElement.prototype.getContext=()=>null;
      Object.defineProperty(window,'AudioContext',{value:undefined,configurable:true});
      Object.defineProperty(window,'webkitAudioContext',{value:undefined,configurable:true});
    });
    await fallback.goto(url);await fallback.locator('#eq-nocanvas').waitFor();
    assert.equal(await fallback.locator('#eq-canvas').isVisible(),false);
    assert.equal(await fallback.evaluate(()=>document.documentElement.scrollWidth),320);
    await fallback.locator('#eq-play-ref').press('Enter');
    assert.match(await fallback.locator('#eq-audio-state').textContent(),/声音不可用/);
    await fallback.locator('.eq-source summary').press('Enter');
    assert.equal(await fallback.locator('#eq-original li').count(),16);
    await edit(fallback,G,'text',true);await edit(fallback,G,'board',true);await assign(fallback,guidePlans);
    await fallback.locator('#eq-grade').press('Enter');
    assert.equal(await fallback.locator('#eq-result-title').textContent(),'两稿等价 · 各席有案');
    const NativeCell=fallback.locator('#eq-grid [data-tick="8"]');
    assert.match(await NativeCell.getAttribute('aria-label'),new RegExp(pitchName(67)));
    assert.ok((await NativeCell.boundingBox()).height>=44);
    await NativeCell.press('Tab');await shot(fallback,'forced-native-320');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({rehearsalEquityExactDualMaterials:true,actualWebAudioNoteCounts:snapshots,guidedCopyWrongThenExact:true,
      sourceTransferMeterChanged:true,uncertaintyCannotGuessOrOversubscribe:true,twoAcceptedHeldPlans:true,
      projectedTouch:true,forcedNativeNoCanvasNoAudio320:true,desktop1440:true,errors},null,2));
  }finally{await browser?.close();h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
