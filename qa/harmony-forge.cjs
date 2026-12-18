// Optional Chromium harmony playthrough; see smoke-field-studies.cjs for dependencies.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');
(async () => {
 const port=Number(process.env.QA_PORT||4251);
 const origin='http://127.0.0.1:'+port;
 const root=require('node:path').resolve(__dirname,'..');
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try {
  await once(server.stdout,'data');
  browser = await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
  const p = await browser.newPage({viewport:{width:1390,height:920},reducedMotion:'reduce'});
  const errors = [];
  p.on('pageerror',(e)=>errors.push(e.message));
  p.on('response',(r)=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
    const start=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function(time) {
      (window.harmonyStarts ||= []).push([this.frequency.value,time]);
      return start.call(this,time);
    };
  });
  const url = origin+'/harmony-forge.html';
  await p.goto(url);
  await p.locator('canvas[data-forge-renderer="perspective"]').waitFor();
  assert.equal(await p.locator('[data-lesson=transfer]').isDisabled(),true);
  const set = async(notes)=>{
    for (const [i,note] of notes.entries()) await p.locator(`input[data-part="${i}"][value="${note}"]`).check();
  };
  await set([48,52,60,67]);
  await p.locator('#forge-hear-cadence').click();
  await p.waitForFunction(()=>window.harmonyStarts?.length===24);
  const sounds=await p.evaluate(()=>window.harmonyStarts);
  assert.equal(new Set(sounds.map(x=>x[1])).size,2);
  assert.ok(sounds.some(x=>Math.abs(130.8128-x[0])<.02));
  await p.locator('#forge-submit').click();
  assert.equal(await p.locator('#forge-result').textContent(),'通过 · 终止闭合');
  await p.setViewportSize({width:390,height:860});
  await p.locator('[data-lesson=transfer]').click();
  assert.equal(await p.locator('#forge-reference').isVisible(),false);
  assert.equal(await p.locator('#forge-hint').isVisible(),false);
  await set([55,59,67,74]);
  await p.locator('#forge-submit').click();
  assert.match(await p.locator('#forge-checks [data-pass=false]').textContent(),/平行五度/);
  const bass=p.locator('input[data-part="0"][value="55"]');
  await bass.focus();
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('ArrowLeft');
  assert.equal(await p.locator('input[data-part="0"]:checked').inputValue(),'43');
  await p.locator('#forge-submit').click();
  assert.equal(await p.locator('#forge-result').textContent(),'通过 · 终止闭合');
  await p.locator('#forge-reset').click();
  assert.equal(await p.locator('input[data-part="0"]:checked').inputValue(),'50');
  assert.equal(await p.locator('#forge-feedback').isVisible(),false);
  // Pick the C4 draft octave mark using the actual current x/y projection geometry.
  await p.locator('[data-lesson=guided]').click();
  const b=await p.locator('canvas').boundingBox();
  const zoom=Math.min(b.width*1.35,b.height*2.77);
  const dy=.85+(60-36)*.124-5.75,dz=21.3,c=Math.cos(.2),s=Math.sin(.2),depth=dz*c-dy*s;
  await p.locator('canvas').click({position:{x:b.width/2+1.7*zoom/depth,y:b.height*.485-(dy*c+dz*s)*zoom/depth}});
  assert.equal(await p.locator('input[data-part="2"]:checked').inputValue(),'60');
  const widthResults = [];
  for(const w of [1440,390,320]){
    await p.setViewportSize({width:w,height:900});
    widthResults.push([w,await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)]);
  }
  assert.ok(widthResults.every(([,overflow])=>overflow===0));
  const fallback=await browser.newPage();
  await fallback.addInitScript(()=>{ HTMLCanvasElement.prototype.getContext=()=>null; });
  await fallback.goto(url);
  assert.equal(await fallback.locator('.forge-fallback').isVisible(),true);
  assert.equal(await fallback.locator('#forge-hear-draft').isEnabled(),true);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widthResults, oscillatorStarts:sounds.length, guidedPassed:true, transferParallelRejected:true, transferContraryPassed:true, canvasPick:true, keyboard:true, reducedMotion:true, fallback:true, errors}));
 } finally {
  await browser?.close(); server.kill();
 }
})().catch(e=>{console.error(e); process.exit(1);});
