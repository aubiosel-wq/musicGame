// Optional Chromium timing fixture; see smoke-field-studies.cjs for dependencies.
const { chromium }=require('playwright');
const { once }=require('node:events');
const { spawn }=require('node:child_process');
const assert=require('node:assert/strict');
(async()=>{
 const port=Number(process.env.QA_PORT||4258);
 const origin='http://127.0.0.1:'+port;
 const root=require('node:path').resolve(__dirname,'..');
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  await once(server.stdout,'data');
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
  const p=await browser.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.addInitScript(()=>{
    const start=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(time){
      (window.pavilionNotes ||= []).push([this.frequency.value,time]);
      return start.call(this,time);
    };
  });
  const url=origin+'/score-pavilion.html';
  await p.goto(url);
  const canvas=p.locator('canvas[data-pavilion-renderer=perspective]');
  await canvas.waitFor();
  assert.equal(await p.locator('[data-mode=transfer]').isDisabled(),true);
  assert.equal(await p.locator('#sp-score .sp-staffline').count(),10);
  assert.equal(await p.locator('#sp-score .sp-note').count(),8);
  const box=await canvas.boundingBox(),zoom=Math.min(box.width*1.23,box.height*3.38);
  const qy=1.3-8.25,qz=3+16.5,cd=Math.cos(.44),sd=Math.sin(.44),dep=qz*cd-qy*sd;
  await canvas.click({position:{x:box.width/2+.5*zoom/dep,y:box.height*.63-(qy*cd+qz*sd)*zoom/dep}});
  await p.waitForFunction(()=>window.pavilionNotes?.some(([hz])=>Math.abs(hz-261.6256)<.02));
  const run=async(mode,keys,tempo)=>{
    await p.locator('[data-mode='+mode+']').click();
    await p.locator('#sp-start').click();
    assert.equal(await p.locator('.sp-guiding').count(),mode==='guided'?1:0);
    await p.evaluate(async({keys,tempo})=>{
      const start=performance.now();
      for(const [at,bank,key] of keys){
        await new Promise(r=>setTimeout(r,Math.max(0,start+at*60000/tempo-performance.now())));
        document.body.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,code:'Digit'+bank}));
        document.body.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,code:'Key'+key}));
        if(document.querySelector('[data-mode=transfer][aria-pressed=true]')&&document.querySelector('.sp-guiding,[data-guide=true]'))
          throw new Error('Transfer exposed a live answer cue');
      }
    },{keys,tempo});
    await p.locator('#sp-results').waitFor({state:'visible',timeout:11500});
    const summary=await p.locator('#sp-summary').textContent();
    assert.match(summary,/音高 8\/8 · 相对节奏 7\/7 · 多弹 0 音/);
    return summary;
  };
  const guided=await run('guided',[[0,2,'A'],[.5,2,'S'],[1,2,'D'],[2,2,'G'],[4,1,'F'],[5,1,'G'],[6,1,'A'],[7,2,'A']],68);
  assert.equal(await p.locator('[data-mode=transfer]').isEnabled(),true);
  await p.setViewportSize({width:390,height:880});
  const transfer=await run('transfer',[[0,1,'G'],[1,1,'H'],[1.5,1,'J'],[2,2,'S'],[4,2,'T'],[4.5,2,'D'],[5,2,'S'],[6,1,'G']],76);
  assert.equal(await p.locator('.sp-signature-acc').count(),2);
  assert.equal(await p.locator('#sp-demo').isVisible(),false);
  for(const width of [1440,390,320]){
    await p.setViewportSize({width,height:900});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  }
  const fallback=await browser.newPage();
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
  await fallback.goto(url);
  await fallback.locator('.sp-fallback').waitFor();
  assert.equal(await fallback.locator('[data-note="60"]').isEnabled(),true);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({guided,transfer,canvasWebAudioC4:true,canvasFallback:true,overflowWidths:[1440,390,320],reducedMotion:true,errors}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exit(1)});
