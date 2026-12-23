'use strict';
const engines = require('playwright');
const { createServer } = require('node:http');
const { createHash } = require('node:crypto');
const { mkdtemp, readFile, realpath, stat } = require('node:fs/promises');
const { once } = require('node:events');
const { tmpdir } = require('node:os');
const { extname, join, resolve, sep } = require('node:path');
const assert = require('node:assert/strict');

const ROOT = resolve(__dirname, '..');
const ROOM = '/adaptive-score.html';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

async function serve(port, staticDir) {
  const dir = await realpath(staticDir || ROOT);
  const expectedPage = await readFile(join(dir, ROOM.slice(1)));
  const server = createServer(async (req, res) => {
    try {
      if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
      const name = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (name === '/favicon.ico') return res.writeHead(204).end();
      const type = TYPES[extname(name)];
      if (!type) return res.writeHead(404).end();
      const file = await realpath(resolve(dir, '.' + name));
      if (!file.startsWith(dir + sep) || !(await stat(file)).isFile()) return res.writeHead(404).end();
      const data = await readFile(file);
      res.writeHead(200, {'Content-Type':type, 'Content-Length':data.length, 'Cache-Control':'no-store'});
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  });
  server.listen(port, '127.0.0.1');
  await once(server,'listening');
  return {server, origin:'http://127.0.0.1:' + server.address().port, roomSha256:digest(expectedPage)};
}

(async () => {
  const engine = process.env.QA_BROWSER || 'chromium';
  assert.ok(['chromium','webkit'].includes(engine),'QA_BROWSER must be chromium or webkit');
  const rawPort = process.env.QA_PORT || '0';
  assert.match(rawPort,/^\d{1,5}$/,'Invalid QA_PORT');
  const port = Number(rawPort);
  assert.ok(port <= 65535,'Invalid QA_PORT');
  const staticDir = process.env.QA_STATIC_DIR || (process.env.ADAPTIVE_STATIC ? join(ROOT,'dist') : null);
  const {server,origin,roomSha256} = await serve(port,staticDir);
  const url = origin + ROOM;
  let browser;
  try {
    const screenshots = process.env.ADAPTIVE_SCREENSHOTS ? await mkdtemp(join(tmpdir(),'overtone-adaptive-')) : null;
    browser=await engines[engine].launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
    assert.equal(browser.browserType().name(),engine,'Wrong Playwright browser type');
    const p=await browser.newPage({viewport:{width:1440,height:915},reducedMotion:'reduce'});
    const errors=[];
    const responses=[];
    const guard=async page=>{
      page.on('pageerror',(e)=>errors.push(e.message));
      page.on('response',response=>{if(response.status()>=400)responses.push(response.status()+' '+new URL(response.url()).pathname);});
      await page.route('**/*',route=>{
        if(new URL(route.request().url()).origin===origin)return route.continue();
        errors.push('Unexpected off-origin request');return route.abort();
      });
    };
    await guard(p);
    await p.addInitScript(()=>{
      const start=OscillatorNode.prototype.start,ramp=AudioParam.prototype.linearRampToValueAtTime;
      OscillatorNode.prototype.start=function(at){const result=start.call(this,at);(window.m20Notes??=[]).push({at,hz:this.frequency.value,type:this.type});return result;};
      AudioParam.prototype.linearRampToValueAtTime=function(value,at){const result=ramp.call(this,value,at);(window.m20Fades??=[]).push({value,at});return result;};
    });
    const response=await p.goto(url);
    assert.equal(response?.status(),200,'Adaptive score page not loaded');
    assert.equal(digest(await response.body()),roomSha256,'Served room bytes mismatch');
    const agent=await p.evaluate(()=>navigator.userAgent);
    assert.ok(engine==='chromium'?/\b(?:Headless)?Chrome\//.test(agent):/\bVersion\/[\d.]+.*\bSafari\//.test(agent)&&!/\b(?:Headless)?Chrome\//.test(agent),'Native user agent differs from requested engine');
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
    if(screenshots)await p.screenshot({path:join(screenshots,'desktop.png'),fullPage:true});
    await p.setViewportSize({width:390,height:900});
    await p.locator('[data-case=transfer]').click();
    assert.equal(await p.locator('#as-guidance').isVisible(),false);
    await setup('A','B','2');
    await start('full');
    await at('outlook',1,'B');await at('bridge',2,'A');await at('shelter',3,'B');
    await p.locator('#as-submit').click();
    assert.match(await p.locator('#as-result').textContent(),/通过/);
    if(screenshots)await p.screenshot({path:join(screenshots,'mobile.png'),fullPage:true});
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:910});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    }
    const fallback=await browser.newPage();
    await guard(fallback);
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    assert.equal((await fallback.goto(url))?.status(),200);await fallback.locator('.as-fallback').waitFor();
    assert.equal(await fallback.locator('[data-zone]').count(),3);
    assert.deepEqual(errors,[]);
    assert.deepEqual(responses,[]);
    console.log(JSON.stringify({engine,browserType:browser.browserType().name(),version:browser.version(),
      package:staticDir?'static':'source',roomSha256,canvasPick:true,keyboard:true,comparisonModes:true,guidedPassed:true,transferPassed:true,
      downbeats:down.slice(0,4),actualCrossfadeAtBar:true,canvasFallback:true,widths:[1440,390,320],errors,...(screenshots?{screenshots}:{})}));
  } finally {
    try{await browser?.close();}finally{await new Promise((yes,no)=>server.close(error=>error?no(error):yes()));}
  }
})().catch((error)=>{console.error(error);process.exitCode=1;});
