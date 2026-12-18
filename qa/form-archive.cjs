// Optional Chromium acceptance; install Playwright outside the app and set NODE_PATH and BROWSER_EXECUTABLE.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
(async()=>{
  const root=resolve(__dirname,'..');
  const {ARCHIVES,sliceAudio}=await import(root+'/src/form-archive-model.js');
  const port=Number(process.env.QA_PORT || 4258);
  const origin='http://127.0.0.1:'+port;
  const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try {
    assert.ok(await Promise.race([
      once(server.stdout,'data').then(([line])=>String(line).includes(origin)),
      once(server,'exit').then(()=>false),
    ]));
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400)errors.push(r.status()+' '+r.url());});
    await p.addInitScript(()=>{
      const start=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(time=0){
        (window.formAudio ||= []).push({time,hz:this.frequency.value});
        return start.call(this,time);
      };
    });
    await p.goto(origin+'/');
    await p.getByRole('button',{name:'Open navigation'}).tap();
    await p.locator('a[href="./form-archive.html"]').click();
    await p.waitForURL(origin+'/form-archive.html');
    assert.equal(new URL(p.url()).pathname,'/form-archive.html');
    const canvas=p.locator('#form-canvas');
    await canvas.waitFor();
    const initial=await canvas.evaluate(c=>c.toDataURL());
    // Tap the front rail, then use keyboard marking on the same perspective scene.
    await canvas.tap({position:{x:190,y:123}});
    await canvas.focus();
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Enter');
    assert.equal(await p.locator('#form-segments select').count(),2);
    await p.keyboard.press('Backspace');
    assert.equal(await p.locator('#form-segments select').count(),1);
    assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),initial);
    assert.ok(await p.locator('#form-transfer').isDisabled());
    await p.locator('#form-reveal').tap();
    const mark=async(at)=>{
      await p.locator('#form-tick').evaluate((slider,v)=>{
        slider.value=String(v);
        slider.dispatchEvent(new Event('input',{bubbles:true}));
      },at);
      await p.locator('#form-add').tap();
    };
    await mark(15); await mark(33);
    for(const [at,label] of [[0,'D'],[15,'F'],[33,'D']]) {
      await p.locator('[data-section-label="'+at+'"]').selectOption(label);
    }
    await p.locator('#form-submit').tap();
    assert.equal(await p.locator('#form-result-title').textContent(),'结构匹配');
    assert.match(await p.locator('#form-summary').textContent(),/命中 2\/2/);
    assert.ok(await p.locator('#form-transfer').isEnabled());
    await p.locator('#form-transfer').tap();
    assert.equal(await p.locator('#form-reveal').isVisible(),false);
    assert.equal(await p.locator('#form-segments select').count(),1);
    assert.doesNotMatch(await p.locator('main').innerText(),/五部回旋|沿河回廊/);
    const neutral=await canvas.evaluate(c=>c.toDataURL());
    await p.evaluate(()=>window.formAudio=[]);
    await p.locator('#form-play').tap();
    await p.waitForFunction(()=>window.formAudio?.length>5);
    const schedule=await p.evaluate(()=>window.formAudio);
    const plan=sliceAudio(ARCHIVES[0]);
    assert.equal(schedule.length,plan.events.reduce((n,e)=>n+(e.bass?1:3),0));
    const t0=Math.min(...schedule.map(({time})=>time));
    for(const event of plan.events){
      const hz=440*2**((event.pitch-69)/12);
      assert.ok(schedule.some(n=>Math.abs(n.hz-hz)<.001&&Math.abs(n.time-t0-event.offset)<1e-6));
    }
    await p.waitForTimeout(1300);
    assert.equal(await canvas.evaluate(c=>c.toDataURL()),neutral);
    await p.getByText('全曲播放完毕。可重听或核对你的标记。',{exact:true}).waitFor({timeout:20000});
    assert.equal(await canvas.evaluate(c=>c.toDataURL()),neutral);
    assert.equal(await p.locator('#form-segments select').count(),1);
    for(const at of [8,20,28,40]) await mark(at);
    for(const [at,label] of [[0,'E'],[8,'B'],[20,'E'],[28,'D'],[40,'E']]) {
      await p.locator('[data-section-label="'+at+'"]').selectOption(label);
    }
    await p.locator('#form-evidence-a').selectOption('0');
    await p.locator('#form-evidence-b').selectOption('20');
    await p.locator('#form-relation').selectOption('return');
    await p.locator('#form-basis').selectOption('rhythm');
    await p.locator('#form-compare').tap();
    await p.getByText('已完成两段对照。可记录关系和辨认依据。',{exact:true}).waitFor({timeout:10000});
    await p.locator('#form-submit').tap();
    assert.equal(await p.locator('#form-result-title').textContent(),'结构匹配');
    assert.match(await p.locator('#form-summary').textContent(),/五部回旋.*命中 4\/4.*主题关系 10\/10/);
    assert.match(await p.locator('#form-result-list').innerText(),/试听的片段关系与参考一致/);
    assert.ok(await p.locator('#form-add').isDisabled());
    await p.locator('#form-next').tap();
    assert.equal(await p.locator('#form-segments select').count(),1);
    await p.setViewportSize({width:320,height:750});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=1));
    assert.deepEqual(errors,[]);
    const fallback=await browser.newPage();
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(origin+'/form-archive.html');
    assert.ok(await fallback.locator('#form-fallback').isVisible());
    assert.ok(await fallback.locator('#form-add').isEnabled());
    console.log(JSON.stringify({guideHalfBeatAlternative:true, blindCanvasUnchanged:true, audioScheduleVerified:true, rondoAndAuditoryEvidence:true, touchAndKeyboard:true, mobile320NoOverflow:true, fallback:true, pageErrors:errors}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
