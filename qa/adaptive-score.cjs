const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const port = Number(process.env.QA_PORT || 4294);
  const root = resolve(__dirname, '..'), url = 'http://127.0.0.1:' + port + '/adaptive-score.html';
  const server = process.env.ADAPTIVE_STATIC ?
    spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}) :
    spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try {
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      args:['--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
    const p=await browser.newPage({viewport:{width:1440,height:915},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',(e)=>errors.push(e.message));
    await p.addInitScript(()=>{
      const start=OscillatorNode.prototype.start,ramp=AudioParam.prototype.linearRampToValueAtTime;
      OscillatorNode.prototype.start=function(at){(window.m20Notes??=[]).push({at,hz:this.frequency.value,type:this.type});return start.call(this,at);};
      AudioParam.prototype.linearRampToValueAtTime=function(value,at){(window.m20Fades??=[]).push({value,at});return ramp.call(this,value,at);};
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-adaptive-renderer=perspective]');
    await canvas.waitFor();
    assert.equal(await p.locator('[data-case=transfer]').isDisabled(),true);
    const box=await canvas.boundingBox(),f=Math.min(box.width*1.38,box.height*3.12),c=Math.cos(.34),s=Math.sin(.34);
    const a=1.52-10.45,b=10.3+19.6,d=b*c-a*s;
    await canvas.click({position:{x:box.width/2,y:box.height*.625-(a*c+b*s)*f/d}});
    assert.equal(await p.locator('[data-zone=bridge]').getAttribute('aria-pressed'),'true');
    async function setup(tension,calm,fade){
      await p.locator('[data-state=calm][data-layer=bells]').check();
      await p.locator('[data-state=tension][data-layer=edge]').check();
      await p.locator('[data-section=calm]').selectOption(calm);
      await p.locator('[data-section=tension]').selectOption(tension);
      await p.locator('#as-fade').selectOption(fade);
    }
    async function start(mode){
      await p.locator('#as-mode').selectOption(mode);
      await p.evaluate(()=>{window.m20Notes=[];window.m20Fades=[];});
      await p.locator('#as-start').click();
      await p.waitForFunction(()=>document.querySelector('#as-clock').textContent.includes('第 1 小节'));
    }
    async function at(zone,i,section){
      const control=p.locator('[data-zone='+zone+']');
      await control.focus();await p.keyboard.press('Enter');
      await p.waitForFunction(({count,section})=>{
        const log=document.querySelector('#as-log').textContent.split(' → ');
        return log.length===count&&log.at(-1).endsWith('/ '+section);
      },{count:i,section},{timeout:9000});
    }
    await setup('B','A','.5');
    await start('vertical');
    await at('bridge',1,'A');
    assert.equal(await p.locator('#as-submit').isDisabled(),true);
    await p.locator('#as-start').click();
    await start('horizontal');
    await at('bridge',1,'B');
    assert.equal(await p.locator('#as-submit').isDisabled(),true);
    await p.locator('#as-start').click();
    await start('full');
    await at('bridge',1,'B');
    await at('shelter',2,'A');
    await at('bridge',3,'B');
    const observed=await p.evaluate(()=>({notes:window.m20Notes,fades:window.m20Fades}));
    const down=observed.notes.filter(({hz,type})=>type==='sine'&&Math.abs(hz-82.40689)<.015).map(({at})=>at);
    const sec=60/108;
    assert.ok(down.length>=4);
    for(let i=1;i<4;i++){
      assert.ok(Math.abs(down[i]-down[i-1]-4*sec)<1e-6);
      for(const value of [0,1])assert.ok(observed.fades.some((e)=>e.value===value&&Math.abs(e.at-down[i]-.5*sec)<1e-6));
    }
    await p.locator('#as-submit').click();
    assert.match(await p.locator('#as-result').textContent(),/通过/);
    if(process.env.ADAPTIVE_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-adaptive-desktop.png',fullPage:true});
    await p.setViewportSize({width:390,height:900});
    await p.locator('[data-case=transfer]').click();
    assert.equal(await p.locator('#as-guidance').isVisible(),false);
    await setup('A','B','2');
    await start('full');
    await at('outlook',1,'B');await at('bridge',2,'A');await at('shelter',3,'B');
    await p.locator('#as-submit').click();
    assert.match(await p.locator('#as-result').textContent(),/通过/);
    if(process.env.ADAPTIVE_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-adaptive-mobile.png',fullPage:true});
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:910});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    }
    const fallback=await browser.newPage();
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(url);await fallback.locator('.as-fallback').waitFor();
    assert.equal(await fallback.locator('[data-zone]').count(),3);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({canvasPick:true,keyboard:true,comparisonModes:true,guidedPassed:true,transferPassed:true,
      downbeats:down.slice(0,4),actualCrossfadeAtBar:true,canvasFallback:true,widths:[1440,390,320],errors}));
  } finally {await browser?.close();server.kill();}
})().catch((error)=>{console.error(error);process.exitCode=1;});
