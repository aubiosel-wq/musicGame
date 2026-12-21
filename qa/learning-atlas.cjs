const playwright = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const root = resolve(__dirname, '..');
  const requestedEngine = process.env.QA_BROWSER || 'chromium';
  assert.ok(['chromium','webkit'].includes(requestedEngine),'Set QA_BROWSER to chromium or webkit');
  const { FIELD_STUDIES } = await import(pathToFileURL(resolve(root, 'src/field-studies.js')));
  const { atlasRooms, makeAtlasDistricts } = await import(pathToFileURL(resolve(root, 'src/learning-atlas-model.js')));
  const { atlasPortalTargets } = await import(pathToFileURL(resolve(root, 'src/learning-atlas-scene.js')));
  const districts = makeAtlasDistricts(atlasRooms(FIELD_STUDIES));
  const rooms = districts.flatMap(({pages}) => pages.flat());
  const port = Number(process.env.QA_PORT || 4279);
  const origin = 'http://127.0.0.1:' + port, url = origin + '/learning-atlas.html';
  const server = process.env.ATLAS_STATIC ?
    spawn('python', ['-u', '-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root }) :
    spawn(process.execPath, ['server.mjs', '--port', String(port)], { cwd: root });
  let browser;
  try {
    await once(server.stdout, 'data');
    browser = await playwright[requestedEngine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(requestedEngine==='chromium'?{args:['--disable-dev-shm-usage']}:{}),
    });
    const engine = browser.browserType().name();
    assert.equal(engine, requestedEngine, 'Launched a different browser engine than requested');
    const p = await browser.newPage({ viewport: { width: 1440, height: 950 }, hasTouch: true, reducedMotion: 'reduce' });
    const errors = [];
    p.on('pageerror', (error) => errors.push(error.message));
    await p.addInitScript(()=>{
      window.atlasPaints={main:0,decor:0};
      const draw=CanvasRenderingContext2D.prototype.drawImage,grad=CanvasRenderingContext2D.prototype.createLinearGradient;
      CanvasRenderingContext2D.prototype.drawImage=function(...args){
        if(this.canvas.matches('.atlas-canvas'))atlasPaints.main++;
        return draw.apply(this,args);
      };
      CanvasRenderingContext2D.prototype.createLinearGradient=function(...args){
        if(!this.canvas.isConnected)atlasPaints.decor++;
        return grad.apply(this,args);
      };
    });
    await p.goto(url);
    const canvas = p.locator('canvas[data-atlas-renderer=perspective]');
    await canvas.waitFor();
    const visible = await p.locator('#atlas-jump option').evaluateAll((list) => list.map((a) => a.value));
    assert.deepEqual(new Set(visible), new Set(rooms.map(({ id }) => id)));
    assert.equal(visible.length, rooms.length);
    assert.ok(!visible.includes('learning-atlas'));
    await p.waitForFunction(()=>window.atlasPaints.main>0&&window.atlasPaints.decor>0);
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const materialPaint=await p.evaluate(()=>({...atlasPaints}));
    await p.waitForTimeout(120);
    assert.deepEqual(await p.evaluate(()=>atlasPaints),materialPaint);
    const before = await p.locator('#atlas-room').textContent();
    await p.locator('#atlas-next').focus();
    await p.keyboard.press('ArrowRight');
    assert.notEqual(await p.locator('#atlas-room').textContent(), before);
    const nextPaint=await p.evaluate(()=>({...atlasPaints}));
    assert.ok(nextPaint.main>materialPaint.main);
    assert.equal(nextPaint.decor,materialPaint.decor);
    const pick = async (spread, room, touch=false) => {
      const bounds = await canvas.boundingBox();
      const target=atlasPortalTargets(Math.round(bounds.width),Math.round(bounds.height),spread).find((hit)=>hit.id===room.id);
      assert.ok(target.width>=44&&target.height>=44);
      const position={x:target.x+(touch?14:0),y:target.y+(touch?14:0)};
      await (touch?canvas.tap({position}):canvas.click({position}));
      assert.equal(await p.locator('#atlas-enter').getAttribute('data-open'), room.id);
      assert.equal(await p.locator('#atlas-room').textContent(), room.title);
    };
    await pick(districts[0].pages[0],districts[0].pages[0][0]);
    await p.setViewportSize({ width: 390, height: 900 });
    for (const district of districts) {
      const districtButton=p.locator('#atlas-map-districts [data-district='+district.id+']');
      await districtButton.click();
      assert.equal(await districtButton.getAttribute('aria-pressed'),'true');
      for(const spread of district.pages){
        await p.locator('#atlas-jump').selectOption(spread[0].id);
        assert.deepEqual(await p.locator('#atlas-districts a[data-open]').evaluateAll((list)=>list.map((a)=>a.dataset.open)),spread.map(({id})=>id));
        for(const room of spread)await pick(spread,room,true);
      }
    }
    await p.setViewportSize({ width: 1440, height: 950 });
    await p.locator('#atlas-jump').selectOption('harmony-forge');
    await p.locator('#atlas-districts [data-preview=harmony-forge]').click();
    await p.locator('#atlas-bookmark').click();
    await p.locator('#atlas-rehearsal').click();
    assert.match(await p.locator('#atlas-record').textContent(), /未从图谱打开 · 自记已排练/);
    const previewState = await p.evaluate(() => JSON.parse(localStorage.getItem('overtone-atlas-v1')));
    assert.deepEqual(previewState, { last: null, visits: [], bookmarks: ['harmony-forge'], rehearsals: ['harmony-forge'] });
    assert.equal(await p.locator('#atlas-prereq [data-preview=score-pavilion]').count(), 1);
    if (process.env.ATLAS_SCREENSHOTS) await p.screenshot({ path: '/tmp/learning-atlas-desktop.png', fullPage: true });
    await Promise.all([p.waitForURL('**/harmony-forge.html'), p.locator('#atlas-enter').click()]);
    await p.goBack();
    await p.locator('#atlas-resume').waitFor();
    assert.equal(await p.locator('#atlas-resume').getAttribute('href'), '/harmony-forge.html');
    await p.reload();
    await p.locator('#atlas-jump').selectOption('ear-observatory');
    assert.equal(await p.locator('#atlas-bookmarks [data-open=harmony-forge]').getAttribute('href'),'/harmony-forge.html');
    assert.equal(await p.locator('#atlas-resume').getAttribute('href'),'/harmony-forge.html');
    await p.locator('#atlas-jump').selectOption('harmony-forge');
    assert.equal(await p.locator('#atlas-bookmark').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('#atlas-rehearsal').getAttribute('aria-pressed'), 'true');
    assert.match(await p.locator('#atlas-record').textContent(), /从图谱打开过/);
    await p.setViewportSize({ width: 390, height: 900 });
    if (process.env.ATLAS_SCREENSHOTS) await p.screenshot({ path: '/tmp/learning-atlas-mobile.png', fullPage: true });
    for (const width of [1440, 390, 320]) {
      await p.setViewportSize({ width, height: 900 });
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    }
    await p.locator('.atlas-privacy summary').click();
    await p.locator('#atlas-clear').click();
    assert.equal(await p.evaluate(() => localStorage.getItem('overtone-atlas-v1')), null);
    assert.equal(await p.locator('#atlas-resume').isVisible(), false);
    const fallback = await browser.newPage();
    await fallback.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await fallback.goto(url);
    await fallback.locator('.atlas-fallback').waitFor();
    assert.equal(await fallback.locator('#atlas-jump option').count(), rooms.length);
    assert.equal(await fallback.locator('#atlas-jump').evaluate((el) => el.labels[0].textContent), '按场景名称选择');
    await fallback.locator('#atlas-jump').focus();
    await fallback.keyboard.press('ArrowDown');
    assert.equal(await fallback.locator('#atlas-jump').inputValue(), await fallback.locator('#atlas-enter').getAttribute('data-open'));
    await fallback.locator('#atlas-jump').selectOption('harmony-forge');
    await fallback.locator('#atlas-prereq [data-preview=ear-observatory]').focus();
    await fallback.keyboard.press('Enter');
    assert.equal(await fallback.locator('#atlas-enter').getAttribute('href'),'/ear-observatory.html');
    assert.equal(await fallback.evaluate(()=>document.activeElement.id),'atlas-room');
    await Promise.all([fallback.waitForURL('**/ear-observatory.html'),fallback.locator('#atlas-districts [data-open=ear-observatory]').click()]);
    const search=await browser.newPage({viewport:{width:320,height:780},hasTouch:true,reducedMotion:'reduce'});
    search.on('pageerror',e=>errors.push(e.message));
    await search.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await search.goto(url);
    await search.locator('.atlas-fallback').waitFor();
    const query=search.getByRole('searchbox');
    await query.fill('渐快');
    await search.locator('#atlas-search-results button[data-preview=tempo-trajectory]').focus();
    await search.keyboard.press('Enter');
    assert.equal(await search.locator('#atlas-enter').getAttribute('href'),'/tempo-trajectory.html');
    assert.equal(await search.evaluate(()=>document.activeElement.id),'atlas-room');
    assert.equal(await search.evaluate(()=>localStorage.getItem('overtone-atlas-v1')),null);
    await query.fill('不存在相关结果什么也没有');
    assert.match(await search.locator('#atlas-search-help').textContent(),/没有匹配/);
    await search.getByRole('button',{name:'清除搜索'}).tap();
    assert.equal(await query.inputValue(),'');
    await query.fill('谱作廊');
    assert.equal(await search.locator('#atlas-search-results li').count(),6);
    await search.getByRole('button',{name:'显示更多场景'}).tap();
    assert.ok(await search.locator('#atlas-search-results li').count()>6);
    assert.ok(await search.evaluate(()=>document.activeElement.closest('#atlas-search-results')));
    assert.ok(await search.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await query.fill('渐快');
    await Promise.all([search.waitForURL('**/tempo-trajectory.html'),
      search.locator('#atlas-search-results [data-open=tempo-trajectory]').tap()]);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ engine, version: browser.version(), rooms: rooms.length, manifestOnly: true, canvasPick: true, keyboard: true,
      localResume: true, bookmark: true, selfReportSeparate: true, cleared: true, canvasFallback: true, districtControls: true, nativeCrossDistrict: true, topicSearchNoCanvas: true, searchPreviewDoesNotRecordVisit: true, searchResultPagination: true, cachedMaterialPassAndNoIdlePaint:true, touch: true, errors }));
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
