const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4388),origin='http://127.0.0.1:'+port;
  const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});let browser;
  try{
    await once(host.stdout,'data');
    const engine=process.env.QA_BROWSER||process.env.DRAWER_ENGINE||'chromium';
    assert.ok(['chromium','webkit'].includes(engine));
    browser=engine==='webkit'?await webkit.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined}):await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:320,height:780},reducedMotion:'reduce',hasTouch:true});
    const failures=[];p.on('pageerror',e=>failures.push(e.message));
    const open=p.getByRole('button',{name:'Open navigation'}),close=p.getByRole('button',{name:'Close navigation'});
    const snippet=()=>p.evaluate(()=>({active:document.activeElement?.dataset.action,inSidebar:document.querySelector('#sidebar').contains(document.activeElement),
      outsideInert:document.querySelector('#main-view').inert&&document.querySelector('#topbar').inert&&document.querySelector('.skip-link').inert}));
    for(const width of [320,390]){
      await p.setViewportSize({width,height:800});await p.goto(origin);
      await open.focus();await p.keyboard.press('Enter');
      assert.equal(await close.isVisible(),true);assert.deepEqual(await snippet(),{active:'nav-hide',inSidebar:true,outsideInert:true});
      assert.equal(await p.locator('#sidebar').getAttribute('aria-modal'),'true');
      await p.keyboard.press('Shift+Tab');
      assert.deepEqual(await snippet(),{active:'open-help',inSidebar:true,outsideInert:true});
      await p.keyboard.press('Tab');assert.deepEqual(await snippet(),{active:'nav-hide',inSidebar:true,outsideInert:true});
      await p.keyboard.press('Escape');assert.equal((await snippet()).active,'nav-toggle');assert.equal((await snippet()).outsideInert,false);
      await open.tap();await p.locator('.sidebar a[href="#graduate"]').first().focus();await p.keyboard.press('Enter');
      await p.waitForURL('**/#graduate');assert.equal(await p.evaluate(()=>document.activeElement.id),'main-view');
      await open.tap();await p.locator('.sidebar [data-action=open-help]').focus();await p.keyboard.press('Enter');
      assert.ok(await p.getByRole('dialog',{name:'Keyboard Shortcuts'}).isVisible());
      await p.keyboard.press('Escape');
      assert.equal((await snippet()).active,'open-help');
      await p.keyboard.press('Escape');assert.equal((await snippet()).active,'nav-toggle');
      await open.tap();await p.setViewportSize({width:1024,height:800});
      await p.waitForFunction(()=>!document.querySelector('#sidebar').hasAttribute('aria-modal'));
      assert.equal((await snippet()).outsideInert,false);
      assert.equal(await p.locator('#sidebar').evaluate(x=>x.inert),false);
      assert.equal(await p.evaluate(()=>document.activeElement.id),'main-view');
    }
    assert.deepEqual(failures,[]);
    console.log(JSON.stringify({engine,version:browser.version(),mobileDrawerFocusTrapped:true,escapeReturnsToMobileTrigger:true,internalNavigationFocus:true,
      nativeHelpDialogNestedCorrectly:true,resizeDoesNotLeaveInertPage:true,widths:[320,390,1024],errors:failures}));
  }finally{await browser?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
