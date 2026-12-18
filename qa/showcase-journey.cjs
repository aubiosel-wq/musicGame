const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4381),origin='http://127.0.0.1:'+port;
  const C=await import(pathToFileURL(resolve(root,'src/contour-relay-model.js')));
  const T=await import(pathToFileURL(resolve(root,'src/tie-engraving-model.js')));
  const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});let browser;
  try{
    await once(host.stdout,'data');browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:900},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
    await p.goto(origin+'/showcase-journey.html');await p.locator('#sj-start').tap();
    const data=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('overtone-showcase-journey-v1')));
    const nonce=(await data()).token;
    assert.equal(await p.evaluate(()=>document.activeElement.id),'sj-enter');
    await p.locator('#sj-steps [data-stop="2"]').tap();
    assert.match(await p.locator('#sj-title').textContent(),/合奏席/);
    assert.match(await p.locator('#sj-context').textContent(),/预览席位.*听辨席/);
    assert.match(await p.locator('#sj-enter').getAttribute('href'),/contour-relay/);
    await p.locator('#sj-enter').tap();await p.waitForURL('**/contour-relay.html?showcase='+nonce);
    async function match(c,want){
      await p.locator('#cr-group').tap();
      await p.waitForFunction(()=>document.querySelector('#cr-progress').textContent.includes('3/3 条'),null,{timeout:13000});
      for(const [j,row] of C.IDS.entries()){
        await p.locator('#cr-lanes button').nth(j).tap();
        for(const [i,d] of C.contour(c.offsets[row]).entries()){
          await p.locator('[data-edge="'+i+'"]').tap();await p.locator('[data-dir="'+d+'"]').tap();
        }
      }
      await p.locator('#cr-match').selectOption(want?c.good:c.good==='A'?'B':'A');await p.locator('#cr-submit').tap();
    }
    await match(C.CASES[0],true);assert.deepEqual((await data()).done,[]);
    assert.equal(await p.locator('#showcase-return').count(),0);
    await p.locator('#cr-transfer').tap();await match(C.CASES[1],false);assert.deepEqual((await data()).done,[]);
    assert.doesNotMatch(await p.locator('#cr-proof').textContent(),/正确方向|↑|↓|[0-5]\/5/);
    await p.locator('#cr-match').selectOption(C.CASES[1].good);
    assert.equal(await p.locator('#cr-submit').isDisabled(),true);
    assert.deepEqual((await data()).done,[]);
    await p.locator('#cr-group').tap();
    await p.waitForFunction(()=>document.querySelector('#cr-progress').textContent.includes('3/3 条'),null,{timeout:13000});
    await p.locator('#cr-submit').tap();
    assert.deepEqual((await data()).done,['contour-relay']);
    await p.reload();await p.locator('#showcase-return a').waitFor();
    assert.deepEqual((await data()).done,['contour-relay']);
    async function back(next){
      await p.locator('#showcase-return a').tap();await p.waitForURL('**/showcase-journey.html');
      await p.locator('#sj-enter').tap();await p.waitForURL('**/'+next+'.html?showcase='+nonce);
    }
    await back('tie-engraving');
    async function engrave(c){
      for(const note of T.targetSegments(c)){
        await p.locator('#te-slot').selectOption(String(note.at));await p.locator('#te-length').selectOption(String(note.length));
        await p.locator('#te-tie').setChecked(note.tie);await p.locator('#te-write').tap();
      }
      await p.locator('#te-submit').tap();
    }
    await engrave(T.CASES[0]);assert.deepEqual((await data()).done,['contour-relay']);
    await p.locator('#te-transfer').tap();await engrave(T.CASES[1]);assert.deepEqual((await data()).done,['contour-relay','tie-engraving']);
    await back('arrangement-atelier');
    await p.locator('#aa-transfer').tap();
    for(const [i,part] of ['oboe','viola'].entries())await p.locator('button[data-span="'+i+'"][data-owner="'+part+'"]').tap();
    for(const [i,pitch] of [36,43,41,45,43,47,36,40].entries()){
      await p.locator('button[data-slot="'+i+'"]').tap();
      await p.locator('#aa-player').selectOption('bassoon');await p.locator('#aa-pitch').selectOption(String(pitch));
    }
    await p.locator('#aa-submit').tap();
    assert.equal(await p.locator('#aa-result').getAttribute('data-passed'),'true');
    assert.deepEqual((await data()).done,['contour-relay','tie-engraving','arrangement-atelier']);
    await p.locator('#showcase-return a').tap();await p.waitForURL('**/showcase-journey.html');
    assert.match(await p.locator('#sj-progress').textContent(),/3 \/ 3/);
    assert.equal(await p.locator('#sj-enter').isVisible(),false);
    const q=await browser.newPage({viewport:{width:320,height:800},reducedMotion:'reduce'});
    await q.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await q.goto(origin+'/showcase-journey.html');assert.ok(await q.locator('#sj-fallback').isVisible());
    assert.equal(await q.evaluate(()=>sessionStorage.getItem('overtone-showcase-journey-v1')),null);
    await q.locator('#sj-start').focus();await q.keyboard.press('Enter');
    assert.match(await q.locator('#sj-progress').textContent(),/0 \/ 3/);
    assert.equal(await q.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({showcaseFullJourney:true,allThreeActualTransferGrades:true,guidedAndWrongAnswersNotCounted:true,
      sessionIsolation:true,keyboardNoCanvas:true,errors}));
  }finally{await browser?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
