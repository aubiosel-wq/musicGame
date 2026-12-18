const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {readFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
  const root=resolve(__dirname,'..');
  const {archiveTargets}=await import(pathToFileURL(resolve(root,'src/rights-archive-scene.js')));
  const port=Number(process.env.QA_PORT||4349),url='http://127.0.0.1:'+port+'/rights-archive.html';
  const host=process.env.RA_STATIC?spawn('python3',['-u','-m','http.server','--bind','127.0.0.1',String(port)],{cwd:root}):
    spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let b;
  const errors=[];
  try{
    await once(host.stdout,'data');
    b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await b.newPage({viewport:{width:390,height:870},hasTouch:true,reducedMotion:'reduce',acceptDownloads:true});
    const external=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:'+port)&&!r.url().startsWith('blob:'))external.push(r.url());});
    await p.goto(url);
    const c=p.locator('#ra-canvas[data-ra-renderer=isometric]');await c.waitFor();
    const inp=id=>p.locator('#ra-input-'+id);
    const hit=async(type,index)=>{
      await c.scrollIntoViewIfNeeded();
      const layout=await c.boundingBox(),targets=archiveTargets(Math.round(layout.width),Math.round(layout.height));
      const {x,y}=targets.find(t=>t.type===type&&t.index===index);
      await p.touchscreen.tap(layout.x+x,layout.y+y);
    };
    assert.ok(await p.locator('#ra-transfer').isDisabled());
    await hit('source',0);assert.equal(await inp('source').inputValue(),'project-overview');
    await hit('dock',1);assert.equal(await p.evaluate(()=>document.activeElement.id),'ra-input-performer');
    await inp('performer').selectOption('ishizaka');await inp('license').selectOption('cc0');await inp('release').selectOption('retain-provenance');
    await p.locator('#ra-submit').tap();
    assert.match(await p.locator('#ra-verdict').textContent(),/仍有证据缺口.*3\/4/);
    assert.ok(await p.locator('#ra-download').isDisabled());
    await hit('source',2);assert.equal(await inp('source').inputValue(),'performer-release');
    await p.locator('#ra-submit').tap();
    assert.match(await p.locator('#ra-verdict').textContent(),/4\/4.*首次 3\/4/);
    await p.locator('#ra-transfer').tap();
    assert.equal(await inp('source').inputValue(),'');
    assert.ok(await p.locator('#ra-download').isDisabled());
    await hit('source',1);
    await inp('performer').selectOption('frei');await inp('license').selectOption('bysa');await inp('release').selectOption('credit-share-alike');
    await p.locator('#ra-submit').tap();
    assert.match(await p.locator('#ra-verdict').textContent(),/仍有证据缺口.*3\/4/);
    await hit('source',2);await inp('release').selectOption('cover-too');
    await p.locator('#ra-submit').tap();
    assert.match(await p.locator('#ra-verdict').textContent(),/仍有证据缺口.*3\/4/);
    await inp('release').selectOption('credit-share-alike');await p.locator('#ra-submit').tap();
    const pending=p.waitForEvent('download');await p.locator('#ra-download').tap();
    const downloaded=JSON.parse(await readFile(await (await pending).path(),'utf8'));
    assert.equal(downloaded.performer,'Tobias ToBeFree Frei');
    assert.equal(downloaded.evidence.url,'https://commons.wikimedia.org/wiki/File:03may2020-tobefree.mp3');
    assert.match(downloaded.license.url,/by-sa\/4\.0/);
    assert.match(downloaded.changes,/拟作混音/);assert.equal(downloaded.audioIncluded,false);
    for(const width of [320,390,1440]){
      await p.setViewportSize({width,height:870});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    }
    const q=await b.newPage({viewport:{width:320,height:800},hasTouch:true});
    q.on('pageerror',e=>errors.push(e.message));
    await q.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await q.goto(url);await q.locator('#ra-fallback').waitFor();
    const select=q.locator('#ra-input-source');await select.focus();await q.keyboard.press('End');await q.keyboard.press('Enter');
    assert.equal(await select.inputValue(),'performer-release');
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    console.log(JSON.stringify({liveSourceLinksButNoBackgroundNetwork:true,actualProjectedDockAndFileClicks:true,
      heldOutFalseLicenseProvenanceRejected:true,coverReuseRejected:true,heldOutShareAlikeLicenseExport:downloaded.license.url,
      noAudioRehosted:true,widths:[320,390,1440],fallbackKeyboard:true,errors}));
  }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
