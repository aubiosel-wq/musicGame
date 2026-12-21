'use strict';

// Use native touch and keyboard events. DOM reads are observations, not edits.
const assert = require('node:assert/strict');
const {readFile,realpath} = require('node:fs/promises');
const {createServer} = require('node:http');
const {resolve,extname,sep} = require('node:path');
const playwright=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||0);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml','.woff2':'font/woff2'};
const cards={
  guide:{prefix:'g',pairs:['ab','cd'],one:'c',start:[90,350,520,870],midi:[60,64,62,67],ms:1100},
  transfer:{prefix:'t',pairs:['ac','bd'],one:'b',start:[80,350,640,880],midi:[65,67,69,72],ms:1200},
};
const el=(page,name)=>page.locator('#fc-'+name);
async function serve(){
  const base=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const server=createServer(async(req,res)=>{
    if(req.method!=='GET')return res.writeHead(405).end();
    try{
      const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if(url==='/favicon.ico')return res.writeHead(204).end();
      const path=await realpath(resolve(base,'.'+url));
      if(!path.startsWith(base+sep))return res.writeHead(404).end();
      return res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream','Cache-Control':'no-store'})
        .end(await readFile(path));
    }catch{if(!res.headersSent)return res.writeHead(404).end();return res.end();}
  });
  await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
  return {server,origin:'http://127.0.0.1:'+server.address().port};
}
function observe({noCanvas,noAudio}){
  const q=globalThis.fieldComparisonQA={touches:[],keys:[],starts:[],stops:[],ends:[],buffers:new Map()};
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  document.addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touches.push(e.target.closest('button,canvas')?.id||e.target.id);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.isTrusted)q.keys.push([e.target.id,e.key]);
  },true);
  if(noAudio)for(const name of ['AudioContext','webkitAudioContext'])
    Object.defineProperty(globalThis,name,{value:undefined,configurable:true});
  const proto=globalThis.AudioBufferSourceNode?.prototype;
  if(!proto)return;
  const start=proto.start,stop=proto.stop,ids=new WeakMap();
  proto.start=function(...args){
    const result=start.apply(this,args), id=q.starts.length+1;
    ids.set(this,id);
    q.starts.push({id,at:performance.now(),rate:this.buffer?.sampleRate,frames:this.buffer?.length,channels:this.buffer?.numberOfChannels});
    q.buffers.set(id,this.buffer);
    this.addEventListener('ended',event=>q.ends.push({id,trusted:event.isTrusted}),{once:true});
    return result;
  };
  proto.stop=function(...args){
    const result=stop.apply(this,args);q.stops.push(ids.get(this));return result;
  };
}
async function open(browser,origin,mode,errors){
  const context=await browser.newContext({viewport:{width:320,height:816},
    hasTouch:mode==='touch',reducedMotion:'reduce',serviceWorkers:'block'});
  try{
    const page=await context.newPage();
    page.setDefaultTimeout(8500);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',res=>{if(res.status()>=400)errors.push(res.status()+' '+res.url());});
    await page.addInitScript(observe,{noCanvas:mode!=='touch',noAudio:mode==='silent'});
    await context.route('**/*',route=>{
      const req=route.request();
      if(req.method()==='GET'&&new URL(req.url()).origin===origin)return route.continue();
      errors.push('unexpected request '+req.method()+' '+req.url());return route.abort();
    });
    assert.equal((await page.goto(origin+'/field-comparison.html')).status(),200);
    await el(page,'record').waitFor({state:'visible'});
    return {page,context};
  }catch(error){await context.close();throw error;}
}
async function screen(page,width){
  assert.deepEqual(await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[width,width],
    'horizontal clipping at '+width+'px');
}
async function geometry(page){
  const canvas=el(page,'stage');
  await canvas.waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('#fc-projection')?.dataset.hitA);
  return el(page,'projection').evaluate(n=>{
    const d=n.dataset, b=document.querySelector('#fc-stage').getBoundingClientRect();
    const [w,h]=[+d.hitWidth,+d.hitHeight];
    const points='abcd'.split('').map(id=>{
      const [u,v]=JSON.parse(n.getAttribute('data-hit-'+id));
      return {id,x:b.width*u/100,y:b.height*v/100};
    });
    return {w,h,cw:b.width,ch:b.height,points};
  });
}
async function centers(page){
  const g=await geometry(page);
  assert.ok(g.w>=44&&g.h>=44,'tiny Canvas hit area '+JSON.stringify(g));
  for(const [i,c] of g.points.entries()){
    assert.ok(c.x-g.w/2>=-1&&c.x+g.w/2<=g.cw+1&&c.y-g.h/2>=-1&&c.y+g.h/2<=g.ch+1,
      'Canvas hit area clipped '+JSON.stringify(g));
    for(const p of g.points.slice(0,i))assert.ok(Math.abs(c.x-p.x)>=g.w-.5||Math.abs(c.y-p.y)>=g.h-.5,
      'overlapping Canvas hit areas '+JSON.stringify(g));
  }
  return g.points;
}
async function key(page,name){
  const id='fc-'+name, button=el(page,name);
  assert.equal(await button.evaluate(n=>n.tagName),'BUTTON',id+' lacks native button semantics');
  const k=await page.evaluate(()=>fieldComparisonQA.keys.length);
  await button.press('Enter');
  assert.ok(await page.evaluate(({k,id})=>fieldComparisonQA.keys.slice(k).some(x=>x[0]===id&&x[1]==='Enter'),{k,id}),
    id+' did not use a trusted key');
}
async function activate(page,name,touch){
  if(!touch)return key(page,name);
  const button=el(page,name),id='fc-'+name;
  const b=await button.boundingBox();
  assert.ok(b?.width>=44&&b?.height>=44,id+' under 44px on the touch route');
  const n=await page.evaluate(()=>fieldComparisonQA.touches.length);
  await button.tap();
  assert.deepEqual(await page.evaluate(n=>fieldComparisonQA.touches.slice(n),n),[id],
    id+' did not use a trusted native touch');
}
async function select(page,round,id,touch){
  if(touch){
    const canvas=el(page,'stage');
    const p=(await centers(page)).find(x=>x.id===id);
    const n=await page.evaluate(()=>fieldComparisonQA.touches.length);
    await canvas.tap({position:{x:p.x,y:p.y}});
    assert.deepEqual(await page.evaluate(n=>fieldComparisonQA.touches.slice(n),n),['fc-stage'],
      'record selected without a trusted Canvas pointer');
  }else{
    const button=el(page,'inspect-'+id);
    await key(page,'inspect-'+id);
    const b=await button.evaluate(n=>{
      const r=n.getBoundingClientRect();
      return {focused:n===document.activeElement,w:r.width,h:r.height,outline:getComputedStyle(n).outlineStyle};
    });
    assert.ok(b.focused&&b.w>=44&&b.h>=44&&b.outline!=='none','native inspect focus/target unavailable '+JSON.stringify(b));
  }
  const wanted=cards[round].prefix+'-'+id;
  assert.equal(await el(page,'record').getAttribute('data-record'),wanted,'record inspection misrouted');
  for(const other of 'abcd')assert.equal(await el(page,'inspect-'+other).getAttribute('aria-pressed'),String(id===other));
}
const pairs=(page)=>Promise.all([0,1].map(i=>el(page,'pair-'+i).evaluate(n=>[n.dataset.first||'',n.dataset.second||''])));
const review=(page)=>el(page,'result').evaluate(n=>[n.dataset.state,n.dataset.comparison,n.dataset.claim,n.dataset.passed]);
const blank=['unsubmitted','','',''];
async function link(page,round,choices,touch){
  await select(page,round,choices[0],touch);
  await activate(page,'link',touch);
  await select(page,round,choices[1],touch);
  await activate(page,'link',touch);
}
async function thisCase(page,round,touch,fullFoils){
  const {prefix,pairs:matched}=cards[round];
  const expected=p=>p.split('').map(x=>prefix+'-'+x);
  assert.deepEqual(await pairs(page),[['',''],['','']],'draft leaked into fresh case');
  assert.deepEqual(await review(page),blank);
  assert.equal(await el(page,'first').isVisible(),false,'fresh case exposed a previous verdict');
  if(touch)await centers(page);
  if(fullFoils){
    const wrong=['ad','bc'];
    const canvas=el(page,'stage');
    const firstPixels=touch?await canvas.evaluate(n=>n.toDataURL()):null;
    await link(page,round,wrong[0],touch);
    await link(page,round,wrong[1],touch);
    if(touch){
      await canvas.evaluate(n=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
      assert.notEqual(await canvas.evaluate(n=>n.toDataURL()),firstPixels,'draft connections did not visibly change the Canvas scene');
    }
    assert.deepEqual(await pairs(page),wrong.map(expected),'spatial linking silently corrected a confounded draft');
    await activate(page,'claim-local',touch);
    assert.deepEqual(await review(page),blank,'premature scoring leaked an answer');
    await activate(page,'review',touch);
    assert.deepEqual(await review(page),['revise','false','true','false']);
    const first=await el(page,'first').innerText();
    assert.ok(first.trim(),'no original failure receipt');
    await activate(page,'clear-pair-0',touch);
    assert.deepEqual(await pairs(page),[['',''],expected(wrong[1])]);
    await activate(page,'clear-pair-1',touch);
    assert.deepEqual(await pairs(page),[['',''],['','']]);
    assert.deepEqual(await review(page),blank,'draft deletion retained stale grading');
    // Reverse both directions and the pair-slot order; presentation order is not evidence.
    const reversed=matched.slice().reverse().map(s=>s.split('').reverse().join(''));
    for(const pair of reversed)await link(page,round,pair,touch);
    assert.deepEqual((await pairs(page)).map(x=>[...x].sort()),reversed.map(x=>expected(x).sort()));
    await activate(page,'claim-causal',touch);
    await activate(page,'review',touch);
    assert.deepEqual(await review(page),['revise','true','false','false']);
    await activate(page,'claim-local',touch);
    assert.deepEqual(await review(page),blank,'claim edit retained stale grading');
    await activate(page,'review',touch);
    assert.deepEqual(await review(page),['passed','true','true','true']);
    assert.equal(await el(page,'first').innerText(),first,'revision rewrote the historical failure');
  }else{
    for(const pair of matched)await link(page,round,pair,touch);
    await activate(page,'claim-local',touch);
    await activate(page,'review',touch);
    assert.deepEqual(await review(page),['passed','true','true','true']);
  }
  return {case:round,via:touch?'canvas + native touch':'native keyboard',testedFoils:fullFoils};
}
async function playing(page,state,id){
  await page.waitForFunction(({state,id})=>{
    const n=document.querySelector('#fc-playback');
    return n?.dataset.state===state&&(!id||n.dataset.record===id);
  },{state,id});
}
async function audition(page,round,touch){
  const row=cards[round], id=row.prefix+'-'+row.one;
  const baseline=await review(page);
  await select(page,round,row.one,touch);
  const old=await page.evaluate(()=>fieldComparisonQA.starts.length);
  await activate(page,'listen',touch);await playing(page,'playing',id);
  const run=await page.evaluate(n=>fieldComparisonQA.starts[n],old);
  assert.equal(run.channels,1);
  assert.equal(run.frames,Math.round(run.rate*row.ms/1000));
  await activate(page,'stop',touch);
  await playing(page,'stopped');
  assert.ok(await page.evaluate(n=>fieldComparisonQA.stops.includes(n),run.id),'stop UI did not stop the real audio source');
  // Chromium and WPE need not both deliver a callback after stopping and
  // disconnecting a source. Check its real stop and absence of hearing credit
  // beyond the original natural end, then verify a different natural event.
  await page.waitForFunction(limit=>performance.now()>=limit,run.at+row.ms+100);
  await playing(page,'stopped');
  assert.equal(await el(page,'record').getAttribute('data-heard'),'false','stopped audition was credited after its original end');
  assert.deepEqual(await review(page),baseline,'interruption minted or removed an assessment receipt');
  await activate(page,'listen',touch);await playing(page,'complete',id);
  assert.equal(await el(page,'record').getAttribute('data-heard'),'true','naturally completed audition not independently credited');
  const evidence=await page.evaluate(({old,row})=>{
    const q=fieldComparisonQA, n=q.starts[old+1], pcm=q.buffers.get(n.id).getChannelData(0);
    const sr=n.rate, at=x=>Math.round(x*sr/1000), durations=[115,130,145,165], gains=[.18,.16,.18,.15];
    let max=0,positive=0;
    for(let i=0;i<4;i++){
      const start=at(row.start[i]), frames=at(durations[i]), hz=440*2**((row.midi[i]-69)/12);
      if(pcm[start-1]!==0||pcm[start+frames]!==0)return {badEdge:i};
      for(let k=0;k<frames;k+=37){
        const e=Math.min(1,k/at(8),(frames-1-k)/at(18));
        const delta=Math.abs(pcm[start+k]-Math.sin(2*Math.PI*hz*k/sr)*gains[i]*e);
        if(Math.abs(pcm[start+k])>1e-4)positive++;
        max=Math.max(max,delta);
      }
    }
    return {max,positive,stopped:q.stops.includes(n.id),completed:q.ends.some(e=>e.id===n.id&&e.trusted)};
  },{old,row});
  assert.ok(evidence.positive>200&&evidence.max<=5e-8&&evidence.completed&&!evidence.stopped,
    'natural completion or audible timing does not match '+JSON.stringify(evidence));
  assert.deepEqual(await review(page),baseline,'audition silently altered independent pair/claim result');
  return {record:id,interruption:true,nativeCompletion:true,maxLiveBufferSampleError:evidence.max};
}
(async()=>{
  const {server,origin}=await serve();
  let browser;
  try{
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{} )});
    const errors=[],results=[];
    for(const mode of ['touch','keyboard','silent']){
      const {page,context}=await open(browser,origin,mode,errors);
      try{
        await screen(page,320);
        if(mode==='touch'){
          for(const width of [320,390,768,1366]){
            await page.setViewportSize({width,height:816});
            await screen(page,width);await centers(page);
          }
          await page.setViewportSize({width:320,height:816});
        }else assert.equal(await el(page,'fallback').isVisible(),true,'native fallback message missing');
        if(mode==='silent'){
          assert.equal(await el(page,'timing').isVisible(),true,'visual timing evidence absent without audio');
          await select(page,'guide','c',false);
          const summary=el(page,'timing').locator('summary');
          await summary.press('Enter');
          assert.equal(await el(page,'timing').getAttribute('open'),'','visual timing evidence cannot be opened with native input');
          const rows=await el(page,'events').locator('tr').evaluateAll(nodes=>nodes.map(x=>Number(x.cells[1]?.textContent)));
          assert.deepEqual(rows,cards.guide.start,'no-audio timing table did not expose the independently expected onset positions');
          if(!await el(page,'listen').isDisabled()){
            await key(page,'listen');
            await playing(page,'unavailable');
          }
        }
        if(mode==='touch'&&process.env.QA_FIELD_SNAPSHOT_DIR){
          await el(page,'stage').screenshot({path:resolve(process.env.QA_FIELD_SNAPSHOT_DIR,engine+'-guide-unpaired.png')});
        }
        const a=await thisCase(page,'guide',mode==='touch',mode!=='silent');
        if(mode==='touch'&&process.env.QA_FIELD_SNAPSHOT_DIR){
          await el(page,'stage').screenshot({path:resolve(process.env.QA_FIELD_SNAPSHOT_DIR,engine+'-guide-paired.png')});
        }
        if(mode!=='silent')a.audio=await audition(page,'guide',mode==='touch');
        else assert.equal(await page.evaluate(()=>fieldComparisonQA.starts.length),0);
        const beforeSwitch=await page.evaluate(()=>fieldComparisonQA.starts.length);
        await activate(page,'round-transfer',mode==='touch');
        assert.equal(await el(page,'hint').isVisible(),false,'guided answer hint leaked into independent case');
        assert.equal(await page.evaluate(()=>fieldComparisonQA.starts.length),beforeSwitch,'case switch played audio automatically');
        await playing(page,'idle');
        assert.equal(await el(page,'record').getAttribute('data-heard'),'false','hearing credit leaked into independent case');
        const b=await thisCase(page,'transfer',mode==='touch',mode!=='silent');
        if(mode==='touch'&&process.env.QA_FIELD_SNAPSHOT_DIR){
          await el(page,'stage').screenshot({path:resolve(process.env.QA_FIELD_SNAPSHOT_DIR,engine+'-transfer-paired.png')});
        }
        if(mode!=='silent')b.audio=await audition(page,'transfer',mode==='touch');
        const counts=await page.evaluate(()=>({touches:fieldComparisonQA.touches.length,
          canvasTaps:fieldComparisonQA.touches.filter(x=>x==='fc-stage').length,keys:fieldComparisonQA.keys.length,
          starts:fieldComparisonQA.starts.length}));
        assert.ok((mode==='touch' ? counts.keys===0&&counts.touches===57&&counts.canvasTaps===18 : counts.keys>0&&counts.touches===0)
          &&counts.starts===(mode==='silent'?0:4),
          mode+' wrong input/audio evidence counts '+JSON.stringify(counts));
        results.push({mode,counts,cases:[a,b]});
      }finally{await context.close();}
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,results}));
  }finally{
    if(browser)await browser.close();
    await new Promise(ok=>server.close(ok));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
