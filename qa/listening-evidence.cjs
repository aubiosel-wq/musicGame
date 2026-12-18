const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4691),url='http://127.0.0.1:'+port+'/listening-evidence.html';
  const m=await import(pathToFileURL(resolve(root,'src/listening-evidence-model.js')));
  const {evidenceTargets}=await import(pathToFileURL(resolve(root,'src/listening-evidence-scene.js')));
  const server=process.env.LE_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:950},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.leAudio=[];
      const start=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(when,...rest){
        window.leAudio.push({when,hz:this.frequency.value,wave:this.type});
        return start.call(this,when,...rest);
      };
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),result=p.locator('#le-result');
    await canvas.waitFor();
    const {guide,transfer}=m.CASES;
    const native=id=>p.locator('#le-views [data-view="'+id+'"]');
    const nums=async()=>p.locator('#le-numbers strong').allTextContents();
    const pin=()=>p.locator('#le-pin').click();
    const fill=async values=>{for(const [key,v] of Object.entries(values)){
      const target=p.locator('#le-form [name="'+key+'"]');
      if(key==='claim')await target.selectOption(v);else await target.fill(v);
    }};
    const submit=()=>p.locator('#le-form [type=submit]').click();
    async function expect(expected){
      await submit();
      assert.equal(await result.getAttribute('data-pass'),String(Object.values(expected).every(Boolean)));
      for(const [k,v] of Object.entries(expected))assert.equal(await p.locator('#le-result [data-rule="'+k+'"]').getAttribute('data-pass'),String(v));
    }
    const ok={aggregate:true,location:true,quantity:true,limit:true};
    async function touch(id,r){
      const box=await canvas.boundingBox(),b=evidenceTargets(Math.round(box.width),Math.round(box.height),r.views).find(v=>v.id===id);
      assert.ok(b.w>=44&&b.h>=44);
      const before=await canvas.screenshot();
      await canvas.tap({position:{x:b.x+b.w/2,y:b.y+b.h/2}});
      await p.waitForFunction(key=>document.querySelector('canvas').dataset.view===key,id);
      assert.equal(await native(id).getAttribute('aria-pressed'),'true');
      assert.ok(!before.equals(await canvas.screenshot()),'comparison toggles must repaint the values');
    }
    async function audition(r,arm){
      await p.evaluate(()=>window.leAudio.length=0);
      const b=p.locator('[data-hear='+arm+']');
      await b.click();
      await p.waitForFunction(which=>document.querySelector('[data-hear='+which+']').getAttribute('aria-pressed')==='true',arm);
      const got=await p.evaluate(()=>window.leAudio.slice()),expected=m.stimulusPlan(r,arm).events;
      assert.equal(got.length,expected.length);
      const zero=got[0].when-expected[0].at;
      for(const [i,e] of expected.entries()){
        assert.ok(Math.abs(got[i].when-zero-e.at)<1e-8);
        assert.ok(Math.abs(got[i].hz-440*2**((e.midi-69)/12))<.0001);
        assert.equal(got[i].wave,e.part==='target'?'triangle':'sine');
      }
      await p.locator('#le-stop').click();
      return got.length;
    }
    assert.deepEqual(await nums(),['52.5%','67.5%']);
    await pin();
    await p.setViewportSize({width:390,height:900});
    await touch('strata',guide);assert.deepEqual(await nums(),['40.0%','30.0%','90.0%','80.0%']);await pin();
    await native('weighted').focus();await p.keyboard.press('Enter');assert.deepEqual(await nums(),['65.0%','55.0%']);
    await p.locator('#le-weight').focus();await p.keyboard.press('ArrowLeft');
    assert.deepEqual(await nums(),['77.5%','67.5%']);await pin();
    await fill({aggregate:'-15.0',other:'10.0',claim:'effect'});
    await expect({...ok,limit:false});
    await fill({claim:'mix'});await expect(ok);
    await p.locator('#le-weight').focus();await p.keyboard.press('End');
    assert.deepEqual(await nums(),['52.5%','42.5%']);await pin();await expect(ok);
    assert.match(await p.locator('#le-captures').textContent(),/75%/);
    if(process.env.LE_SCREENSHOTS)await p.screenshot({path:'/tmp/listening-evidence-mobile.png',fullPage:true});
    await p.locator('#le-examples summary').click();const played=[await audition(guide,'A'),await audition(guide,'B')];
    await p.locator('#le-transfer').click();
    assert.equal(await p.locator('#le-claim').inputValue(),'');assert.equal(await p.locator('#le-result').isVisible(),false);
    assert.equal(await p.locator('#le-adjust').isVisible(),false);assert.equal(await native('weighted').count(),0);
    assert.match(await p.locator('#le-captures').textContent(),/尚未/);
    assert.deepEqual(await nums(),['74.3%','68.8%']);await pin();
    await touch('missing',transfer);assert.deepEqual(await nums(),['41.7%','20.0%']);await pin();
    await p.locator('#le-source summary').click();
    assert.deepEqual(await p.locator('#le-table tbody tr').nth(4).locator('td').allTextContents(),['60','35','26','25']);
    await fill({aggregate:'5.5',aAssigned:'35',bAssigned:'60',aMissing:'25',bMissing:'12',lower:'-11.7',upper:'-11.7',claim:'zero'});
    await expect({aggregate:true,location:false,quantity:false,limit:false});
    await touch('bounds',transfer);assert.deepEqual(await nums(),['43.3%','55.0%','85.0%','75.0%']);await pin();
    await fill({aAssigned:'60',lower:'-31.7',upper:'30.0',claim:'uncertain'});
    await expect(ok);
    if(!await p.locator('#le-examples').evaluate(e=>e.open))await p.locator('#le-examples summary').click();
    played.push(await audition(transfer,'A'),await audition(transfer,'B'));
    assert.deepEqual(played,[16,12,10,8]);
    await p.setViewportSize({width:1440,height:950});
    if(process.env.LE_SCREENSHOTS){
      await p.locator('#le-source summary').click();
      await p.locator('#le-examples summary').click();
      await p.screenshot({path:'/tmp/listening-evidence-desktop.png',fullPage:true});
    }
    const fallback=await browser.newPage({viewport:{width:320,height:775},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
    await fallback.goto(url);
    await fallback.locator('#le-fallback').waitFor();
    const skip=fallback.locator('.le-skip');
    assert.equal(await skip.evaluate(e=>getComputedStyle(e).clipPath),'inset(50%)');
    await fallback.keyboard.press('Tab');
    assert.equal(await skip.evaluate(e=>getComputedStyle(e).clipPath),'none');
    assert.equal(await fallback.locator('#le-canvas').isVisible(),false);
    assert.equal(await fallback.evaluate(()=>document.documentElement.scrollWidth),320);
    await fallback.locator('#le-transfer').click();
    for(const id of ['aggregate','missing','bounds']){
      await fallback.locator('#le-views [data-view='+id+']').press('Enter');
      await fallback.locator('#le-pin').press('Enter');
    }
    for(const [key,value] of Object.entries({aggregate:'5.5',aAssigned:'60',bAssigned:'60',aMissing:'25',bMissing:'12',lower:'-31.7',upper:'30.0'}))await fallback.locator('[name='+key+']').fill(value);
    await fallback.locator('#le-claim').selectOption('uncertain');
    await fallback.locator('#le-form [type=submit]').press('Enter');
    assert.equal(await fallback.locator('#le-result').getAttribute('data-pass'),'true');
    await fallback.locator('#le-examples summary').click();
    await fallback.locator('[data-hear=A]').click();
    assert.match(await fallback.locator('#le-audio-status').textContent(),/试听不可用/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({probe:'listeningEvidenceBoundedComparison',result:'PASS',guide:{crude:-15,within:[10,10],sharedWeightsAccepted:[25,75]},transfer:{completeCase:5.5,counts:[60,35,26,25,60,48,33,12],possibleDifference:[-31.7,30],invalidRejected:['wrong denominator','all missing as fail','causal shortcut']},webAudioStarts:played,controls:['390 projected touch','keyboard slider','320 keyboard no Canvas/no Audio','1440 desktop'],pageErrors:errors.length}));
  } finally {await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
