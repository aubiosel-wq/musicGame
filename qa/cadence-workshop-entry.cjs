// From the learner's actual Academy menu and Atlas search, not a synthetic route.
'use strict';
const assert=require('node:assert/strict'),{once}=require('node:events'),{spawn}=require('node:child_process');
const path=require('node:path'),engines=require('playwright');
const root=path.resolve(__dirname,'..'),port=+(process.env.QA_PORT||5409),url='http://127.0.0.1:'+port;
const engine=process.env.QA_BROWSER||'chromium';
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});let browser;
 try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Application server exited');})]);
  browser=await engines[engine].launch(engine==='chromium'&&process.env.BROWSER_EXECUTABLE?
   {executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const accepted=[];
  for(const mode of ['wide-menu','narrow-touch-atlas','narrow-no-canvas-keyboard']){
   const small=!mode.startsWith('wide'),deny=mode.includes('no-canvas');
   const page=await browser.newPage({viewport:small?{width:320,height:568}:{width:1440,height:900},hasTouch:small,reducedMotion:'reduce'});
   const errors=[],outside=[];
   try{
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('response',r=>{if(r.url().startsWith(url+'/')&&r.status()>=400)errors.push(r.status()+' '+r.url());});
    await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
    await page.addInitScript(({deny})=>{
     window.cadEntryProbe={gestures:0,contexts:0};
     if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
     const Native=window.AudioContext||window.webkitAudioContext;
     if(Native){const K=class extends Native{constructor(...args){super(...args);window.cadEntryProbe.contexts++;}};if(window.AudioContext)window.AudioContext=K;else window.webkitAudioContext=K;}
     document.addEventListener('click',e=>{if(e.isTrusted)window.cadEntryProbe.gestures++;},true);
    },{deny});
    await page.goto(url+'/');
    if(!small) await page.locator('.study-group a[href="./cadence-workshop.html"]').click();
    else {
     await page.locator('[data-action="nav-toggle"]').tap();
     const atlas=page.locator('.study-group a[href="./learning-atlas.html"]');
     if(deny)await atlas.press('Enter');else await atlas.tap();
     await page.waitForURL('**/learning-atlas.html');
     await page.locator('#atlas-search').fill('终止回避');
     const match=page.locator('.atlas-search-preview').filter({hasText:'终止辨听工坊'});
     if(deny)await match.press('Enter');else await match.tap();
     await page.waitForFunction(()=>document.querySelector('#atlas-jump')?.value==='cadence-workshop');
     const entry=page.locator('#atlas-enter');
     if(deny)await entry.press('Enter');else await entry.tap();
    }
    await page.waitForURL('**/cadence-workshop.html');
    await page.getByRole('heading',{name:'同一低音，两种句法'}).waitFor();
    const q=s=>page.locator('#cad-'+s);
    assert.equal(await q('fallback').isVisible(),deny);
    assert.equal(await q('check').isDisabled(),true);
    assert.equal(await q('transfer').isDisabled(),true);
    assert.equal(await q('play-promised').isDisabled(),true);
    assert.equal(await q('play-actual').isDisabled(),true);
    assert.equal(await q('notation-data').locator('li').count(),0);
    assert.equal(await q('score').locator('[data-event]').count(),0);
    const before=await page.evaluate(()=>({width:document.documentElement.scrollWidth,win:innerWidth,...window.cadEntryProbe}));
    assert.equal(before.width,before.win);assert.equal(before.contexts,0);
    await q('tick').selectOption('16');
    assert.equal(await q('score').locator('[data-marker]').count(),0);
    if(deny)await q('commit').press('Enter');else if(small)await q('commit').tap();else await q('commit').click();
    assert.equal(await q('score').locator('[data-marker="promised"]').getAttribute('data-tick'),'16');
    assert.equal(await q('score').locator('[data-marker="actual"]').count(),0);
    assert.equal(await q('play-promised').isDisabled(),true);
    assert.ok((await page.evaluate(()=>window.cadEntryProbe.gestures))>0);
    const back=page.locator('header.cad-bar a[href$="#cadence-workshop"]');
    if(deny)await back.press('Enter');else if(small)await back.tap();else await back.click();
    await page.waitForURL('**/learning-atlas.html#cadence-workshop');
    await page.waitForFunction(()=>document.querySelector('#atlas-jump')?.value==='cadence-workshop');
    assert.equal(await page.locator('#atlas-room').textContent(),'终止辨听工坊');
    assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
    accepted.push({mode,width:before.width,firstVisitAudioContexts:before.contexts,sealedSource:true,explicitCommit:true,returnedToSelectedAtlasRoom:true});
   } finally{await page.close();}
  }
  console.log(JSON.stringify({engine,deviceAcceptance:false,accepted}));
 }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
