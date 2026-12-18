// Synthetic portal scalability, not a device FPS/latency or WCAG certification.
// Optional back-to-back comparison: set ATLAS_BASELINE_REF to the pre-pagination
// revision (read-only git show), or ATLAS_BASELINE_DIR to a copy of its files.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const root=resolve(__dirname,'..');
const baselineRef=process.env.ATLAS_BASELINE_REF,baselineDir=process.env.ATLAS_BASELINE_DIR;
const atlasFiles=['learning-atlas.html','src/learning-atlas-model.js','src/learning-atlas-game.js','src/learning-atlas-scene.js','src/learning-atlas.css'];
const types={html:'text/html',js:'text/javascript',css:'text/css'};
const baseline=baselineRef||baselineDir ? new Map(atlasFiles.map(file=>[file,baselineDir ?
  readFileSync(resolve(baselineDir,file),'utf8') :
  execFileSync('git',['show',baselineRef+':'+file],{cwd:root,encoding:'utf8'})])) : null;

const fixture=(count)=>Array.from({length:count},(_,i)=>{
  const id='fixture-room-'+String(i+1).padStart(2,'0');
  return {id,file:id+'.html',title:'合成练习门廊 '+(i+1)+(i===count-1?' · 很长的跨分区名称 · ResponsiveFixtureIdentifier':'')};
});
const round=(n)=>Number(n.toFixed(3));

(async()=>{
  const {atlasRooms,makeAtlasDistricts}=await import(pathToFileURL(resolve(root,'src/learning-atlas-model.js')));
  const {atlasPortalTargets}=await import(pathToFileURL(resolve(root,'src/learning-atlas-scene.js')));
  const port=Number(process.env.QA_PORT||4288),url='http://127.0.0.1:'+port+'/learning-atlas.html';
  const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    async function open(data,{old=false,noCanvas=false,width=320}={}){
      const p=await browser.newPage({viewport:{width,height:850},hasTouch:true,reducedMotion:'reduce'});
      const errors=[];
      p.on('pageerror',(error)=>errors.push(error.message));
      await p.addInitScript((noCanvas)=>{
        if(noCanvas){HTMLCanvasElement.prototype.getContext=()=>null;return;}
        window.atlasFixtureDraws=0;
        const original=CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText=function(text,...args){
          if(this.canvas.classList.contains('atlas-canvas')&&/^\d{2,}$/.test(text))window.atlasFixtureDraws++;
          return original.call(this,text,...args);
        };
      },noCanvas);
      await p.route('**/*',async(route)=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if(file==='src/field-studies.js')return route.fulfill({contentType:'text/javascript',body:'export const FIELD_STUDIES='+JSON.stringify(data)+';'});
        if(old&&baseline.has(file))return route.fulfill({contentType:types[file.split('.').at(-1)],body:baseline.get(file)});
        if(data.some((row)=>row.file===file))return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Local synthetic browser fixture</title><p>Route fixture only; no lesson content.</p>'});
        return route.continue();
      });
      await p.goto(url);
      await p.locator('canvas[data-atlas-renderer="'+(noCanvas?'unavailable':'perspective')+'"]').waitFor({state:'attached'});
      return {p,errors};
    }
    async function measure(p){
      // This fixture measures the visible renderer, not a hidden map.
      await p.locator('.atlas-canvas').scrollIntoViewIfNeeded();
      await p.waitForFunction(()=>window.atlasFixtureDraws>0);
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const m=await p.evaluate(()=>{
        const next=document.querySelector('#atlas-next');
        for(let i=0;i<15;i++)next.click();
        const samples=[],calls=[];
        for(let i=0;i<120;i++){
          const before=window.atlasFixtureDraws,start=performance.now();
          next.click();
          samples.push(performance.now()-start);calls.push(window.atlasFixtureDraws-before);
        }
        samples.sort((a,b)=>a-b);
        return {measurements:samples.length,median:samples[59],p95:samples[113],
          minimumPortalLabels:Math.min(...calls),maximumPortalLabels:Math.max(...calls)};
      });
      return {...m,median:round(m.median),p95:round(m.p95)};
    }
    const results=[];
    for(const count of [25,60]){
      const data=fixture(count);
      const [{pages}]=makeAtlasDistricts(atlasRooms(data));
      const {p,errors}=await open(data);
      const canvas=p.locator('canvas[data-atlas-renderer=perspective]'),jump=p.getByRole('combobox',{name:'按场景名称选择'});
      assert.equal(await jump.locator('option').count(),count);
      let checked=0;
      for(const [index,spread] of pages.entries()){
        assert.match(await p.locator('#atlas-page-label').textContent(),new RegExp('分区 '+(index+1)+' / '+pages.length+' · '+spread.length+' 门廊'));
        assert.equal(await p.locator('#atlas-districts a[data-open]').count(),spread.length);
        const {width,height}=await canvas.boundingBox();
        const targets=atlasPortalTargets(Math.round(width),Math.round(height),spread);
        for(const hit of targets){
          assert.ok(hit.width>=44&&hit.height>=44);
          await canvas.tap({position:{x:hit.left+4,y:hit.top+4}});
          assert.equal(await jump.inputValue(),hit.id);
          assert.equal(await p.locator('#atlas-districts [data-preview="'+hit.id+'"]').getAttribute('aria-pressed'),'true');
          checked++;
        }
        const pageNext=p.getByRole('button',{name:'下一分区 →'});
        await pageNext.focus();
        await p.keyboard.press('Enter');
        assert.equal(await p.evaluate(()=>document.activeElement.id),'atlas-page-next');
      }
      assert.equal(await jump.inputValue(),data[0].id);
      let controls=Infinity;
      for(const width of [320,390,1440]){
        await p.setViewportSize({width,height:900});
        await jump.selectOption(data.at(-1).id);
        const minimum=await p.locator('#atlas-map-districts button, #atlas-jump, #atlas-districts button, #atlas-districts a, #atlas-pages button, #atlas-next, #atlas-prev').evaluateAll(
          els=>Math.min(...els.filter((e)=>e.offsetWidth).map((e)=>e.getBoundingClientRect().height)));
        controls=Math.min(minimum,controls);
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      }
      assert.ok(controls>=44);
      await p.setViewportSize({width:390,height:850});
      const optimized=await measure(p);
      assert.ok(optimized.maximumPortalLabels<=6&&optimized.minimumPortalLabels>0);
      const {p:neutral,errors:neutralErrors}=await open(data,{noCanvas:true});
      const select=neutral.getByRole('combobox',{name:'按场景名称选择'});
      await select.selectOption(data.at(-1).id);
      await select.focus();
      await neutral.keyboard.press('ArrowUp');
      assert.equal(await select.inputValue(),data.at(-2).id);
      await neutral.locator('#atlas-bookmark').click();
      await neutral.locator('#atlas-rehearsal').click();
      const link=neutral.locator('#atlas-districts a[data-open="'+data.at(-2).id+'"]');
      await link.focus();
      await Promise.all([neutral.waitForURL('**/'+data.at(-2).file),neutral.keyboard.press('Enter')]);
      await neutral.goto(url);
      assert.equal(await neutral.locator('#atlas-resume').getAttribute('href'),'/'+data.at(-2).file);
      await select.selectOption(data[0].id);
      assert.equal(await neutral.locator('#atlas-bookmarks a').getAttribute('href'),'/'+data.at(-2).file);
      assert.equal(await neutral.locator('#atlas-rehearsal').getAttribute('aria-pressed'),'false');
      assert.deepEqual(errors,[]);assert.deepEqual(neutralErrors,[]);
      const result={syntheticRooms:count,maximumPortalsPerSpread:Math.max(...pages.map(page=>page.length)),spreads:pages.length,
        mobileTargetsPicked:checked,nativeControlsMinimumHeightCssPx:controls,nativeKeyboardAndNoCanvas:true,optimized};
      if(baseline){
        const {p:old,errors:oldErrors}=await open(data,{old:true,width:390});
        result.baseline=await measure(old);
        assert.equal(result.baseline.maximumPortalLabels,count);
        assert.deepEqual(oldErrors,[]);
        await old.close();
      }
      results.push(result);
      await neutral.close();await p.close();
    }
    console.log(JSON.stringify({browser:browser.version(),fixture:'single district; sequential scripted DOM clicks; instrumentation counts Canvas fillText calls; synchronous handler milliseconds only',baseline:baselineRef||(baselineDir?'snapshot directory':null),results}));
  }finally{
    await browser?.close();server.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
