'use strict';

// User-gesture verification. Observe rendered geometry and actual Web Audio
// buffers; do not make DOM mutations to move clocks or score a draft.
const assert = require('node:assert/strict');
const {readFile,realpath} = require('node:fs/promises');
const {createServer} = require('node:http');
const {resolve,extname,sep,isAbsolute} = require('node:path');
const pw = require('playwright');
const engine=process.env.QA_BROWSER||'chromium', port=Number(process.env.QA_PORT||0);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2'};
const rows={
  guide:{freqs:[300,500,700],clocks:[1100,1400,1800],fold:300,source:700,low:400},
  transfer:{freqs:[250,600,950],clocks:[1500,1900,2400],fold:250,source:950,low:550},
};
const node=(page,id)=>page.locator('#sf-'+id);
const data=(page,id,...fields)=>node(page,id).evaluate((n,k)=>k.map(x=>n.dataset[x]??''),fields);
const draft=page=>data(page,'draft','frequency','clock');
const receipt=page=>data(page,'receipt','state','frequency','clock','first');
const audio=page=>data(page,'audio','state','kind','heard');
const counts=page=>page.evaluate(()=>{const q=sampleFoldQA;return {touches:q.touches.length,
  canvasTouches:q.touches.filter(x=>x==='sf-stage').length,keys:q.keys.length,starts:q.starts.length,
  stops:q.stops.length,trustedEnds:q.ends.filter(e=>e.trusted).length};});
function measure({noCanvas,noAudio}){
  const q=globalThis.sampleFoldQA={touches:[],keys:[],starts:[],stops:[],ends:[],buffers:new Map()};
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touches.push(e.target.closest('button,canvas,summary,a')?.id||e.target.id);
  },true);
  document.addEventListener('keydown',e=>{if(e.isTrusted)q.keys.push([e.target.id,e.key]);},true);
  if(noAudio)for(const name of ['AudioContext','webkitAudioContext'])
    Object.defineProperty(globalThis,name,{value:undefined,configurable:true});
  const proto=globalThis.AudioBufferSourceNode?.prototype;
  if(!proto)return;
  const start=proto.start, stop=proto.stop, ids=new WeakMap();
  proto.start=function(...args){
    const out=start.apply(this,args), id=q.starts.length+1;
    ids.set(this,id);
    q.starts.push({id,at:performance.now(),channels:this.buffer?.numberOfChannels,
      frames:this.buffer?.length,rate:this.buffer?.sampleRate});
    q.buffers.set(id,this.buffer);
    this.addEventListener('ended',e=>q.ends.push({id,trusted:e.isTrusted}),{once:true});
    return out;
  };
  proto.stop=function(...args){
    const out=stop.apply(this,args);q.stops.push(ids.get(this));return out;
  };
}
async function serve(){
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const server=createServer(async(req,res)=>{
    if(req.method!=='GET')return res.writeHead(405).end();
    try {
      const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if(path==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+path));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      const content=await readFile(file);
      res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
      res.end(content);
    } catch { if(!res.headersSent)res.writeHead(404);res.end(); }
  });
  await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
  return {root,server,origin:'http://127.0.0.1:'+server.address().port};
}
async function open(browser,origin,mode,errors){
  const context=await browser.newContext({viewport:{width:320,height:780},hasTouch:mode==='touch',
    reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    await page.addInitScript(measure,{noCanvas:mode!=='touch',noAudio:mode==='silent'});
    await context.route('**/*',r=>{
      const req=r.request();
      if(req.method()==='GET'&&new URL(req.url()).origin===origin)return r.continue();
      errors.push(req.method()+' '+req.url());return r.abort();
    });
    assert.equal((await page.goto(origin+'/sample-fold.html')).status(),200);
    return {page,context};
  } catch (error) { await context.close();throw error; }
}
async function gesture(page,el,touch,position){
  const id=await el.getAttribute('id')||'';
  if(touch){
    const b=await el.boundingBox();
    assert.ok(b?.width>=44&&b?.height>=44,id+' target smaller than 44px');
    const before=(await counts(page)).touches;
    await el.tap({position});
    assert.deepEqual(await page.evaluate(base=>sampleFoldQA.touches.slice(base),before),[id],
      id+' did not receive a trusted touch');
  }else{
    const tag=await el.evaluate(n=>n.tagName);
    assert.ok(['BUTTON','SUMMARY','A'].includes(tag),id+' not native keyboard control: '+tag);
    const before=(await counts(page)).keys;
    await el.press('Enter');
    assert.ok(await page.evaluate(({before,id})=>sampleFoldQA.keys.slice(before).some(([target,key])=>target===id&&key==='Enter'),{before,id}),
      id+' did not receive Enter');
  }
}
const act=(page,id,touch)=>gesture(page,node(page,id),touch);
async function checkWidth(page,w){
  await page.setViewportSize({width:w,height:780});
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  assert.deepEqual(await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[w,w],
    'horizontal clipping at '+w+'px');
}
async function canvasTargets(page,row){
  const stage=node(page,'stage');
  await stage.waitFor();
  await page.waitForFunction(()=>{try{return JSON.parse(document.querySelector('#sf-stage').dataset.targets).length===6;}catch{return false;}});
  const points=JSON.parse(await stage.getAttribute('data-targets')), box=await stage.boundingBox();
  assert.deepEqual(points.map(p=>p.kind+'/'+p.value).sort(),
    [...row.freqs.map(x=>'frequency/'+x),...row.clocks.map(x=>'clock/'+x)].sort());
  for(const [i,p] of points.entries()){
    assert.ok(p.w>=44&&p.h>=44&&p.x-p.w/2>=-.75&&p.y-p.h/2>=-.75
      &&p.x+p.w/2<=box.width+.75&&p.y+p.h/2<=box.height+.75,'smaller or clipped Canvas target '+JSON.stringify(p));
    for(const q of points.slice(0,i))
      assert.ok(Math.abs(p.x-q.x)>=(p.w+q.w)/2-.5||Math.abs(p.y-q.y)>=(p.h+q.h)/2-.5,
        'overlapping Canvas targets '+JSON.stringify({p,q}));
  }
  return points;
}
async function choose(page,row,kind,value,touch){
  const before=await draft(page);
  const key=kind==='clock'?'clock-':'freq-';
  if(touch){
    const p=(await canvasTargets(page,row)).find(q=>q.kind===kind&&q.value===value);
    assert.ok(p);
    await gesture(page,node(page,'stage'),true,{x:p.x,y:p.y});
  }else{
    await act(page,key+value,false);
    const focused=await node(page,key+value).evaluate(n=>{
      const r=n.getBoundingClientRect(), s=getComputedStyle(n);
      return [n===document.activeElement,s.outlineStyle,r.width,r.height];
    });
    assert.ok(focused[0]&&focused[1]!=='none'&&focused[2]>=44&&focused[3]>=44,
      'native option lacks visible focus/target '+JSON.stringify(focused));
  }
  const want=[...before];want[kind==='clock'?1:0]=String(value);
  assert.deepEqual(await draft(page),want,'selection altered other field');
  assert.equal(await node(page,key+value).getAttribute('aria-pressed'),'true');
}
async function submit(page,touch,expected){
  await act(page,'submit',touch);
  assert.deepEqual(await receipt(page),expected,'scoring axes, receipt or first attempt changed');
}
async function evidence(page,row,touch){
  const details=node(page,'evidence'), table=node(page,'samples'), before=[await draft(page),await receipt(page),await counts(page)];
  assert.equal(await details.getAttribute('open'),null,'sample evidence default-open');
  assert.equal(await table.isVisible(),false,'sample values exposed without explicit comparison');
  const summary=details.locator('summary');
  await gesture(page,summary,touch);
  assert.ok(await table.isVisible(),'no sample evidence after explicit reveal');
  // The browser queues the native details 'toggle' event; the nine rows are
  // intentionally constructed only after that real event, not on initial load.
  await page.waitForFunction(()=>document.querySelectorAll('#sf-samples tbody tr').length===9);
  assert.deepEqual(await table.locator('th').allTextContents(),['时间 ms','源音','候选'],'sample witness uses ambiguous columns');
  assert.equal(await table.locator('tbody tr').count(),9);
  assert.deepEqual(await table.locator('tbody td:nth-child(3)').allTextContents(),Array(9).fill('—'),
    'blank draft supplied candidate evidence automatically');
  const text=await table.innerText();
  assert.ok(/\d/.test(text),'no numerical sample evidence');
  assert.deepEqual([await draft(page),await receipt(page), (await counts(page)).starts], [before[0],before[1],before[2].starts],
    'opening visual evidence changed draft/receipt or played sound');
  return await table.locator('tbody tr').count();
}
async function settledAudio(page,state,kind){
  await page.waitForFunction(({state,kind})=>{
    const n=document.querySelector('#sf-audio');
    return n?.dataset.state===state&&(!kind||n.dataset.kind===kind);
  },{state,kind});
}
async function verifyBuffer(page,id,hz){
  const summary=await page.evaluate(({id,hz})=>{
    const q=sampleFoldQA, note=q.starts[id-1], buffer=q.buffers.get(id);
    if(!note||!buffer)return null;
    const {channels,frames,rate}=note, pcm=buffer.getChannelData(0);
    const ramp=Math.round(rate*.015); let max=0, maxError=0;
    for(let i=0;i<pcm.length;i++){
      const expected=.18*Math.min(1,i/ramp,(frames-1-i)/ramp)*Math.cos(2*Math.PI*hz*i/rate);
      maxError=Math.max(maxError,Math.abs(pcm[i]-expected));max=Math.max(max,Math.abs(pcm[i]));
    }
    return {channels,frames,rate,max,maxError,edges:[pcm[0],pcm[frames-1]]};
  },{id,hz});
  assert.ok(summary&&summary.channels===1&&summary.frames===Math.round(summary.rate*.5), 'wrong live buffer shape');
  assert.ok(summary.max>=.17&&summary.max<=.181&&summary.maxError<=4e-8&&summary.edges.every(x=>x===0),
    'wrong native live monitor '+hz+'Hz: '+JSON.stringify(summary));
  return summary.maxError;
}
async function complete(page,kind,hz,touch){
  const before=await counts(page), heard=Number((await audio(page))[2]||0), score=await receipt(page);
  await act(page,'play-'+kind,touch);
  await settledAudio(page,'ended',kind);
  assert.equal((await counts(page)).starts,before.starts+1,'monitor did not start exactly one native buffer');
  assert.equal(Number((await audio(page))[2]),heard+1,'natural monitor did not independently credit completed playback');
  assert.ok(await page.evaluate(id=>sampleFoldQA.ends.some(e=>e.id===id&&e.trusted),before.starts+1),'missing trusted native completion');
  assert.deepEqual(await receipt(page),score,'natural preview changed scoring');
  return verifyBuffer(page,before.starts+1,hz);
}
async function cancel(page,touch,onCancel){
  const before=await counts(page), heard=Number((await audio(page))[2]||0);
  await act(page,'play-proposed',touch);
  await settledAudio(page,'playing','proposed');
  const live=(await counts(page)).starts;
  assert.equal(live,before.starts+1);
  await onCancel();
  await page.waitForFunction(id=>sampleFoldQA.stops.includes(id),live);
  // Some engines do not emit ended after stop+disconnect. Observe past the
  // original endpoint instead of requiring that optional cancellation event.
  await page.waitForFunction(id=>performance.now()-sampleFoldQA.starts[id-1].at>=530,live);
  return {heard,live};
}
async function capture(page,root,name){
  const requested=process.env.QA_SAMPLE_FOLD_CAPTURE_DIR;
  if(!requested)return;
  assert.ok(isAbsolute(requested));
  const dir=await realpath(requested);
  assert.ok(dir!==root&&!dir.startsWith(root+sep),'capture directory under checkout');
  await node(page,'stage').screenshot({path:resolve(dir,engine+'-'+name+'.png'),animations:'disabled'});
}
const BASE=['idle','','',''];
async function scenario(browser,app,mode,errors){
  const {page,context}=await open(browser,app.origin,mode,errors);
  const touch=mode==='touch', silent=mode==='silent';
  try {
    for(const w of [320,390,768,1366,320])await checkWidth(page,w);
    assert.equal(await node(page,'fallback').isVisible(),!touch,'wrong fallback state');
    if(!touch){
      assert.equal(await node(page,'stage').isVisible(),false);
      await page.keyboard.press('Tab');
      assert.ok(await page.locator('.sf-skip').evaluate(a=>a===document.activeElement),'native first Tab did not find the skip link');
      await page.keyboard.press('Enter');
      assert.ok(await node(page,'controls').evaluate(n=>n===document.activeElement),'skip link did not reach native controls');
    } else await canvasTargets(page,rows.guide);
    const reports=[];
    for(const [caseId,row] of Object.entries(rows)){
      if(caseId==='transfer')await act(page,'transfer',touch);
      assert.deepEqual(await data(page,'main','case'),[caseId]);
      assert.deepEqual(await draft(page),['','']);
      assert.deepEqual(await receipt(page),BASE);
      assert.ok(await node(page,'play-proposed').isDisabled(),'blank clock can be auditioned');
      assert.equal(Number((await audio(page))[2]||0),0,'new case inherited preview credit');
      const samplesShown=await evidence(page,row,touch);
      if(touch)await capture(page,app.root,caseId+'-unsubmitted');
      await choose(page,row,'frequency',row.freqs[1],touch);
      await choose(page,row,'clock',row.clocks[2],touch);
      await submit(page,touch,['revise','fail','pass','revise']);
      const witness=node(page,'samples').locator('tbody tr');
      const readColumns=()=>witness.evaluateAll(rs=>rs.map(r=>[...r.cells].slice(1).map(c=>Number(c.textContent))));
      assert.ok((await readColumns()).some(([a,b])=>Math.abs(a-b)>.3),'wrong trial unexpectedly matches all sample ticks');
      await choose(page,row,'frequency',row.fold,touch);
      assert.ok((await readColumns()).every(([a,b])=>Number.isFinite(a)&&a===b),'correct candidate disagrees on sample ticks');
      await choose(page,row,'clock',row.clocks[1],touch);
      await submit(page,touch,['revise','pass','fail','revise']);
      assert.match(await node(page,'explanation').innerText(),/恰好两倍/);
      assert.match(await node(page,'explanation').innerText(),/相位/);
      assert.ok((await readColumns()).every(([a,b])=>Number.isFinite(a)&&a===b),
        'changing proposed clock retroactively changed original sample witness');
      let audioErrors=[];
      if(silent){
        const score=await receipt(page), before=(await counts(page)).starts;
        await act(page,'play-proposed',touch);await settledAudio(page,'unavailable','proposed');
        assert.deepEqual(await receipt(page),score,'audio fallback rewrote receipt');
        assert.equal((await counts(page)).starts,before);
        assert.equal(Number((await audio(page))[2]||0),0,'silent path awarded hearing');
      }else{
        audioErrors=[await complete(page,'source',row.source,touch),await complete(page,'base',row.fold,touch),
          await complete(page,'proposed',row.source,touch)];
        const {heard}=await cancel(page,touch,()=>choose(page,row,'clock',row.clocks[0],touch));
        assert.equal(Number((await audio(page))[2]),heard,'draft changed mid-preview but was credited');
        assert.equal((await audio(page))[0],'stopped','changing clock did not stop obsolete proposal');
        audioErrors.push(await complete(page,'proposed',row.low,touch));
        const stop=await cancel(page,touch,()=>act(page,'stop',touch));
        assert.equal(Number((await audio(page))[2]),stop.heard,'manually stopped preview was credited');
        assert.equal((await audio(page))[0],'stopped');
      }
      await choose(page,row,'clock',row.clocks[2],touch);
      await submit(page,touch,['pass','pass','pass','revise']);
      if(touch)await capture(page,app.root,caseId+'-passed');
      reports.push({case:caseId,samplesShown,failedBoundaryEvenAtSameCosine:true,
        independentWrongFrequency:true,finalPass:true,liveMonitors:audioErrors.length,
        maxLiveSampleError:Math.max(0,...audioErrors)});
    }
    const guideCount=silent?0:4, transferScore=await receipt(page);
    let aborted;
    if(!silent)aborted=await cancel(page,touch,()=>act(page,'guide',touch));
    else await act(page,'guide',touch);
    assert.deepEqual(await receipt(page),['pass','pass','pass','revise'],'guide receipt not isolated from transfer');
    assert.deepEqual(await draft(page),['300','1800']);
    assert.equal(Number((await audio(page))[2]||0),guideCount,'case switch leaked audition credit');
    await act(page,'reset',touch);
    assert.deepEqual(await draft(page),['','']);
    assert.deepEqual(await receipt(page),['idle','','','revise'],'reset erased initial failure or retained draft scoring');
    await act(page,'transfer',touch);
    assert.deepEqual(await receipt(page),transferScore,'reset changed other case');
    assert.equal(Number((await audio(page))[2]||0),guideCount,'case switch cancellation earned preview credit');
    if(aborted)assert.ok(await page.evaluate(id=>sampleFoldQA.stops.includes(id),aborted.live));
    const result=await counts(page);
    if(touch)assert.ok(result.touches>15&&result.canvasTouches>=8&&result.keys===0);
    else assert.ok(result.touches===0&&result.keys>=15);
    if(silent)assert.equal(result.starts,0);
    return {mode,counts:result,cases:reports};
  } finally { await context.close(); }
}
(async()=>{
  const app=await serve();
  let browser;
  try {
    browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const results=[], errors=[];
    for(const mode of ['touch','keyboard','silent'])results.push(await scenario(browser,app,mode,errors));
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,results}));
  } finally {
    await browser?.close();
    await new Promise(yes=>app.server.close(yes));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
