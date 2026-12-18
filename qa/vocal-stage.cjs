const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const port = Number(process.env.QA_PORT || 4287);
  const root = resolve(__dirname, '..'), url = 'http://127.0.0.1:' + port + '/vocal-stage.html';
  const server = process.env.VOCAL_STATIC ?
    spawn('python', ['-u','-m','http.server', String(port),'--bind','127.0.0.1'], { cwd: root }) :
    spawn(process.execPath, ['server.mjs', '--port', String(port)], { cwd: root });
  let browser;
  try {
    await once(server.stdout,'data');
    browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: ['--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'] });
    const p = await browser.newPage({ viewport: { width: 1440, height: 910 }, reducedMotion: 'reduce' });
    const errors = [];
    p.on('pageerror',(error)=>errors.push(error.message));
    await p.addInitScript(()=>{
      const start=OscillatorNode.prototype.start, ramp=AudioParam.prototype.exponentialRampToValueAtTime;
      OscillatorNode.prototype.start=function(at){
        (window.vocalTones??=[]).push({at,hz:this.frequency.value,type:this.type});return start.call(this,at);
      };
      AudioParam.prototype.exponentialRampToValueAtTime=function(gain,at){
        (window.vocalGains??=[]).push({gain,at});return ramp.call(this,gain,at);
      };
      if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{
        window.vocalAskedMic=true;throw new Error('Unexpected microphone request');
      };
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-vocal-renderer=perspective]');
    await canvas.waitFor();
    assert.equal(await p.locator('[data-text=transfer]').isDisabled(),true);
    await p.locator('[data-index="0"]').focus();
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.locator('[data-index="1"]').getAttribute('aria-pressed'),'true');
    const bounds=await canvas.boundingBox(),f=Math.min(bounds.width*1.31,bounds.height*2.92),c=Math.cos(.43),s=Math.sin(.43);
    const x=-8.05+16.1/16,dy=1.19-10.65,dz=7.48+18.8,depth=dz*c-dy*s;
    await canvas.click({position:{x:bounds.width/2+x*f/depth,y:bounds.height*.60-(dy*c+dz*s)*f/depth+3}});
    assert.equal(await p.locator('[data-index="0"]').getAttribute('aria-pressed'),'true');
    await p.locator('#vs-accompaniment').uncheck();
    await p.locator('[data-play=original]').click();
    await p.waitForFunction(()=>window.vocalTones?.length===14);
    const equal = await p.evaluate(()=>window.vocalTones.filter(({type})=>type==='triangle').map(({at})=>at));
    for(let i=1;i<equal.length;i++)assert.ok(Math.abs((equal[i]-equal[i-1])-60/82)<.001);
    await p.locator('#vs-submit').click();
    assert.match(await p.locator('#vs-result').textContent(),/继续排演/);
    const set=async (spec)=>{
      for(const [i,[len,accent,rest=0]] of spec.entries()){
        await p.locator('[data-index="'+i+'"]').click();
        await p.locator('#vs-length').selectOption(String(len));
        await p.locator('#vs-accent').setChecked(Boolean(accent));
        if(i<spec.length-1)await p.locator('#vs-rest').selectOption(String(rest));
      }
    };
    await set([[1,0],[2,1],[1,0],[3,1,1],[1,0],[2,1],[1,0]]);
    await p.locator('#vs-accompaniment').check();
    await p.evaluate(()=>{window.vocalTones=[];window.vocalGains=[];});
    await p.locator('[data-play=draft]').click();
    await p.waitForFunction(()=>window.vocalTones?.length===20);
    const sound=await p.evaluate(()=>({ tones:window.vocalTones,gains:window.vocalGains.map(({gain})=>gain) }));
    const top=sound.tones.filter(({type})=>type==='triangle');
    assert.equal(top.length,7);
    assert.ok(Math.abs(top[4].at-top[3].at-4*30/82)<.001);
    assert.ok(sound.gains.includes(.245)&&sound.gains.includes(.134)&&sound.gains.includes(.046));
    await p.locator('#vs-submit').click();
    assert.match(await p.locator('#vs-result').textContent(),/通过/);
    if(process.env.VOCAL_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-vocal-desktop.png',fullPage:true});
    await p.setViewportSize({width:390,height:900});
    await p.locator('[data-text=transfer]').click();
    assert.equal(await p.locator('#vs-example').isVisible(),false);
    assert.match(await p.locator('#vs-text-title').textContent(),/Beyond the river/);
    await set([[1,0],[2,1],[1,0],[2,1],[1,0,1],[2,1],[1,0],[3,1]]);
    await p.locator('#vs-submit').click();
    assert.match(await p.locator('#vs-result').textContent(),/通过/);
    if(process.env.VOCAL_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-vocal-mobile.png',fullPage:true});
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:910});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    }
    const fallback=await browser.newPage();
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(url);
    await fallback.locator('.vs-fallback').waitFor();
    assert.equal(await fallback.locator('[data-index]').count(),7);
    assert.equal(await p.evaluate(()=>Boolean(window.vocalAskedMic)),false);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({canvasPick:true,keyboard:true,originalRejected:true,guidedPassed:true,transferPassed:true,
      transferNoExample:true,noteDurationAndRest:true,dynamicAccent:true,accompaniment:true,microphoneRequested:false,
      canvasFallback:true,widths:[1440,390,320],errors}));
  } finally { await browser?.close(); server.kill(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
