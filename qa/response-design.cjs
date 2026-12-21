'use strict';

// Actual trusted touch/keyboard actions against source or an explicit build.
// JS on the page observes state and native audio; does not write game state.
const assert = require('node:assert/strict');
const {readFile,realpath,mkdir} = require('node:fs/promises');
const {createServer} = require('node:http');
const {resolve,extname,sep} = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
const port = Number(process.env.QA_PORT || 0);
assert.ok(['chromium','webkit'].includes(engine) && Number.isInteger(port) && port >= 0 && port <= 65535);
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2'};
const id = (page, name) => page.locator('#rd-'+name);
async function serve(){
  const root=await realpath(process.env.QA_STATIC_DIR || resolve(__dirname,'..'));
  const server=createServer(async(req,res)=>{
    if(req.method!=='GET')return res.writeHead(405).end();
    try{
      const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if(url==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+url));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      const data=await readFile(file);
      return res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream',
        'Cache-Control':'no-store'}).end(data);
    }catch{
      return res.headersSent ? res.end() : res.writeHead(404).end();
    }
  });
  await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
  return {server,origin:'http://127.0.0.1:'+server.address().port};
}
function observe({noCanvas,noAudio}){
  const q=globalThis.responseDesignQA={touches:[],keys:[],starts:[],ends:[],stops:[],buffers:new Map()};
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  document.addEventListener('pointerdown',event=>{
    if(event.isTrusted && event.pointerType==='touch')
      q.touches.push(event.target.closest('button,canvas')?.id||event.target.id);
  },true);
  document.addEventListener('keydown',event=>{
    if(event.isTrusted)q.keys.push([event.target.id,event.key]);
  },true);
  if(noAudio)for(const name of ['AudioContext','webkitAudioContext'])
    Object.defineProperty(globalThis,name,{value:undefined,configurable:true});
  const proto=globalThis.AudioBufferSourceNode?.prototype;
  if(!proto)return;
  const start=proto.start,stop=proto.stop,ids=new WeakMap();
  proto.start=function(...args){
    const result=start.apply(this,args), id=q.starts.length+1;
    ids.set(this,id);
    q.starts.push({id,at:performance.now(),rate:this.buffer?.sampleRate,frames:this.buffer?.length,
      channels:this.buffer?.numberOfChannels});
    q.buffers.set(id,this.buffer);
    this.addEventListener('ended',event=>q.ends.push({id,trusted:event.isTrusted}),{once:true});
    return result;
  };
  proto.stop=function(...args){
    const result=stop.apply(this,args);q.stops.push(ids.get(this));return result;
  };
}
async function open(browser,origin,mode,errors){
  const context=await browser.newContext({viewport:{width:320,height:816},hasTouch:mode==='touch',
    reducedMotion:'reduce',serviceWorkers:'block'});
  try{
    const page=await context.newPage();page.setDefaultTimeout(8500);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{if(response.status()>=400)errors.push(response.status()+' '+response.url());});
    await page.addInitScript(observe,{noCanvas:mode!=='touch',noAudio:mode==='silent'});
    await context.route('**/*',route=>{
      const req=route.request();
      if(req.method()==='GET' && new URL(req.url()).origin===origin)return route.continue();
      errors.push('unexpected '+req.method()+' '+req.url());return route.abort();
    });
    assert.equal((await page.goto(origin+'/response-design.html')).status(),200);
    return {page,context};
  }catch(error){await context.close();throw error;}
}
async function gesture(page,name,touch,position){
  const el=id(page,name), target='rd-'+name;
  if(touch){
    const box=await el.boundingBox();
    assert.ok(box?.width>=44 && box?.height>=44,target+' under 44px');
    const start=await page.evaluate(()=>responseDesignQA.touches.length);
    await el.tap({position});
    assert.deepEqual(await page.evaluate(i=>responseDesignQA.touches.slice(i),start),[target],target+' did not get trusted touch');
  }else{
    const start=await page.evaluate(()=>responseDesignQA.keys.length);
    assert.equal(await el.evaluate(node=>node.tagName),'BUTTON',target+' nonnative control');
    await el.press('Enter');
    assert.ok(await page.evaluate(({i,target})=>responseDesignQA.keys.slice(i).some(k=>k[0]===target&&k[1]==='Enter'),{i:start,target}),
      target+' did not get trusted Enter');
  }
}
async function checkWidth(page,w){
  await page.setViewportSize({width:w,height:816});
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  assert.deepEqual(await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[w,w],
    'horizontal clipping at '+w+'px');
}
const data=(page,name,keys)=>id(page,name).evaluate((n,keys)=>keys.map(key=>n.dataset[key]??''),keys);
const cases = {
  guide: {score:['attack','rest','attack','hold'], sameCount:['attack','hold','rest','attack'],
    routes:['pads','keys'], altRoutes:['dual','dual'], inaccessible:['keys','keys'],
    midi:60, ms:250, runs:[[0,250],[500,1000]], spans:[['2','3']], foilSpans:[['0','1']]},
  transfer:{score:['attack','hold','rest','attack','hold','hold','rest','rest'],
    sameCount:['attack','hold','rest','attack','attack','hold','rest','rest'],
    routes:['keys','keys'], altRoutes:['pads','dual'], inaccessible:['pads','pads'],
    midi:67, ms:180, runs:[[0,360],[540,1080]], spans:[['0','1'],['3','4'],['4','5']], foilSpans:[['0','1'],['4','5']]},
};
async function targets(page,stage,ids){
  const el=id(page,stage);
  await el.waitFor({state:'visible'});
  await page.waitForFunction(({stage,len})=>{
    const n=document.getElementById('rd-'+stage);
    try{return JSON.parse(n.dataset.targets).length===len;}catch{return false;}
  },{stage,len:ids.length});
  const box=await el.boundingBox(), points=JSON.parse(await el.getAttribute('data-targets'));
  assert.deepEqual(points.map(t=>String(t.id)).sort(),[...ids].sort(),stage+' wrong spatial targets');
  for(const [i,p] of points.entries()){
    assert.ok(p.w>=44 && p.h>=44 && p.x-p.w/2>=-.75 && p.y-p.h/2>=-.75
      && p.x+p.w/2<=box.width+.75 && p.y+p.h/2<=box.height+.75,
    stage+' clipped or small hit region '+JSON.stringify({p,box}));
    for(const q of points.slice(0,i))
      assert.ok(Math.abs(p.x-q.x)>=((p.w+q.w)/2)-.5 || Math.abs(p.y-q.y)>=((p.h+q.h)/2)-.5,
        stage+' overlaps '+JSON.stringify({p,q}));
  }
  return points;
}
const readDraft=(page,row)=>Promise.all(row.score.map((_,i)=>id(page,'step-'+i).getAttribute('data-value')));
const readRoutes=page=>Promise.all([0,1].map(i=>id(page,'route-'+i).getAttribute('data-mode')));
const links=async(page,stage)=>JSON.parse(await id(page,stage+'-stage').getAttribute('data-links'));
const gradeKeys=['state','passed','rhythm','access-0','access-1','authorship-0','authorship-1','route-0','route-1'];
const readGrade=page=>id(page,'result').evaluate((n,keys)=>keys.map(key=>n.getAttribute('data-'+key)||''),gradeKeys);
const emptyGrade=['unsubmitted','','','','','','','',''];
const verdict=(good,rhythm,access,authors)=>[good?'passed':'revise',good,rhythm,...access,...authors,
  ...access.map((a,i)=>a&&authors[i])].map(String);
async function select(page,kind,index,touch,row){
  const stage=kind==='desk'?'route-stage':'rhythm-stage';
  const before=kind==='desk'?await readRoutes(page):await readDraft(page,row);
  if(touch){
    const ids=(kind==='desk'?[0,1]:row.score.map((_,i)=>i)).map(String);
    const target=(await targets(page,stage,ids)).find(t=>Number(t.id)===index);
    await gesture(page,stage,true,{x:target.x,y:target.y});
  }else{
    await gesture(page,kind+'-'+index,false);
    const focused=await id(page,kind+'-'+index).evaluate(n=>{
      const b=n.getBoundingClientRect();
      return [n===document.activeElement,getComputedStyle(n).outlineStyle,b.width,b.height];
    });
    assert.ok(focused[0]&&focused[1]!=='none'&&focused[2]>=44&&focused[3]>=44,
      'native '+kind+' focus or target too small '+JSON.stringify(focused));
  }
  assert.deepEqual(await data(page,kind+'-selected',['index']),[String(index)],kind+' selector activated wrong item');
  assert.equal(await id(page,kind+'-'+index).getAttribute('aria-pressed'),'true');
  assert.deepEqual(kind==='desk'?await readRoutes(page):await readDraft(page,row),before,
    'selection alone rewrote a draft');
}
async function assign(page,row,routes,touch){
  for(const [i,mode] of routes.entries()){
    if((await readRoutes(page))[i]===mode)continue;
    await select(page,'desk',i,touch,row);
    await gesture(page,'mode-'+mode,touch);
  }
  assert.deepEqual(await readRoutes(page),routes);
}
async function write(page,row,steps,touch){
  for(const [i,value] of steps.entries()){
    if((await readDraft(page,row))[i]===value)continue;
    await select(page,'step',i,touch,row);
    await gesture(page,'value-'+(value||'clear'),touch);
  }
  assert.deepEqual(await readDraft(page,row),steps);
}
const counts=page=>page.evaluate(()=>{const q=responseDesignQA;return {
  touches:q.touches.length,canvas:q.touches.filter(x=>x==='rd-route-stage'||x==='rd-rhythm-stage').length,
  keys:q.keys.length, starts:q.starts.length,stopCalls:q.stops.length,
  trustedEndEvents:q.ends.filter(x=>x.trusted).length};});
async function submit(page,touch,expected){
  await gesture(page,'submit',touch);
  assert.deepEqual(await readGrade(page),expected,'separate assessment dimensions incorrect');
}
async function assessment(page,name,mode){
  const row=cases[name], touch=mode==='touch', silent=mode==='silent';
  assert.deepEqual(await data(page,'main',['case']),[name]);
  assert.deepEqual(await readGrade(page),emptyGrade);
  assert.deepEqual(await readRoutes(page),['','']);
  assert.deepEqual(await readDraft(page,row),row.score.map(()=>''));
  assert.equal(await id(page,'first').isVisible(),false,'other case first receipt leaked');
  assert.equal(await id(page,'submit').isDisabled(),true,'unsigned blank evidence can be submitted');
  assert.equal(await id(page,'play-draft').isDisabled(),true,'empty score would play');
  if(touch&&name==='guide'){
    await write(page,row,['hold','hold','',''],true);
    assert.deepEqual(await links(page,'rhythm'),[],'orphan hold bars represented a nonexistent duration');
    assert.equal(await id(page,'play-draft').isDisabled(),true,'orphan holds synthesized an onset');
    await write(page,row,['','','',''],true);
  }
  const n=(await counts(page)).starts;
  const details=id(page,'reference');
  assert.equal(await details.locator('summary').isVisible(),true,'source rhythm missing');
  if(!touch)await details.locator('summary').press('Enter');
  else await details.locator('summary').tap();
  assert.equal(await details.getAttribute('open'),'','native reference text is not independently available');
  assert.ok((await id(page,'reference-scores').innerText()).trim().length>0,'no source rhythm text');
  assert.deepEqual(await readDraft(page,row),row.score.map(()=>''));
  assert.equal((await counts(page)).starts,n,'reading reference autoplayed an answer');
  if(!touch)await details.locator('summary').press('Enter');
  else await details.locator('summary').tap();
  let first=null;
  if(!silent){
    await assign(page,row,['auto',row.routes[1]],touch);
    assert.deepEqual(await readDraft(page,row),row.score.map(()=>''),
      'auto support secretly wrote the answer');
    const scene=id(page,'rhythm-stage');
    const pixels=touch?await scene.evaluate(n=>n.toDataURL()):null;
    await write(page,row,row.score,touch);
    if(touch){
      await scene.evaluate(n=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
      assert.notEqual(await scene.evaluate(n=>n.toDataURL()),pixels,'actual spatial draft did not change');
    }
    await submit(page,touch,verdict(false,true,[true,true],[false,true]));
    first=(await id(page,'first').innerText()).trim();
    assert.ok(first,'no original failure receipt');
    await assign(page,row,row.inaccessible,touch);
    assert.deepEqual(await readGrade(page),emptyGrade,'route edit retained stale grade');
    await submit(page,touch,verdict(false,true,name==='guide'?[false,true]:[true,false],[true,true]));
    await assign(page,row,row.routes,touch);
    await write(page,row,row.sameCount,touch);
    if(touch)assert.deepEqual(await links(page,'rhythm'),row.foilSpans,
      'connectors did not distinguish the actual draft edges from expected edges');
    assert.deepEqual(await readGrade(page),emptyGrade,'rhythm edit retained stale grade');
    await submit(page,touch,verdict(false,false,[true,true],[true,true]));
  }
  await assign(page,row,mode==='keyboard'?row.altRoutes:row.routes,touch);
  await write(page,row,row.score,touch);
  await submit(page,touch,verdict(true,true,[true,true],[true,true]));
  if(touch){
    assert.deepEqual(await links(page,'rhythm'),row.spans,
      'missing or phantom audible-span connectors, including edge between rows');
    assert.deepEqual(await links(page,'route'),(await readRoutes(page)).map((route,i)=>[route,String(i)]));
  }
  if(first)assert.equal((await id(page,'first').innerText()).trim(),first,'revision rewrote first failure');
  return {case:name,foils:!silent,routes:await readRoutes(page),score:await readDraft(page,row)};
}
async function state(page,want){
  await page.waitForFunction(v=>document.getElementById('rd-playback')?.dataset.state===v,want);
}
const previewCount=async page=>Number((await data(page,'preview-count',['count']))[0]);
async function transport(page,name,mode){
  const row=cases[name], touch=mode==='touch', before=(await counts(page)).starts, receipt=await readGrade(page);
  if(mode==='silent'){
    if(!await id(page,'play-draft').isDisabled()) {
      await gesture(page,'play-draft',false);await state(page,'unavailable');
    }
    assert.equal((await counts(page)).starts,before);
    assert.equal(await previewCount(page),0,'no audio minted preview credit');
    assert.deepEqual(await readGrade(page),receipt,'failed preview affected authored assessment');
    return {unavailable:true};
  }
  const duration=row.score.length*row.ms;
  assert.equal(await previewCount(page),0);
  await gesture(page,'play-draft',touch);await state(page,'playing');
  assert.deepEqual(await data(page,'playback',['kind']),['draft']);
  const run=await page.evaluate(i=>responseDesignQA.starts[i],before);
  assert.equal(run.channels,1);
  assert.equal(run.frames,Math.round(run.rate*duration/1000));
  await gesture(page,'stop',touch);await state(page,'stopped');
  assert.ok(await page.evaluate(id=>responseDesignQA.stops.includes(id),run.id),'manual stop did not stop real source');
  // An explicit stop need not deliver 'ended' on both engines after disconnect.
  // Observe unchanged state after original duration, and separately a natural end.
  await page.waitForFunction(limit=>performance.now()>=limit,run.at+duration+100);
  assert.equal(await previewCount(page),0,'canceled preview incorrectly counted');
  await state(page,'stopped');
  await gesture(page,'play-draft',touch);await state(page,'complete');
  assert.equal(await previewCount(page),1);
  const evidence=await page.evaluate(({i,row})=>{
    const q=responseDesignQA, node=q.starts[i], pcm=q.buffers.get(node.id).getChannelData(0);
    const rate=node.rate, at=ms=>Math.round(rate*ms/1000);
    const runs=row.runs.map(p=>p.map(at));
    let peak=0,maxDelta=0,guard=0;
    for(let f=0;f<pcm.length;f++){
      const segment=runs.find(([a,b])=>f>=a&&f<b);
      if(!segment){if(pcm[f]!==0)throw Error('draft audio present in exact rest at '+f);guard++;continue;}
      const k=f-segment[0];
      const e=Math.min(1,k/at(8),(segment[1]-1-f)/at(16));
      const want=.18*e*Math.sin(2*Math.PI*440*2**((row.midi-69)/12)*k/rate);
      peak=Math.max(peak,Math.abs(pcm[f]));maxDelta=Math.max(maxDelta,Math.abs(want-pcm[f]));
    }
    return {maxDelta,peak,guard,trusted:q.ends.some(e=>e.id===node.id&&e.trusted),stopped:q.stops.includes(node.id)};
  },{i:before+1,row});
  assert.ok(evidence.peak>.17 && evidence.maxDelta<=5e-8 && evidence.guard>0 && evidence.trusted && !evidence.stopped,
    'live authored draft witness failed '+JSON.stringify(evidence));
  assert.deepEqual(await readGrade(page),receipt,'preview changed assessment');
  return {cancelUncredited:true,naturalCompletion:true,oracle:evidence};
}
(async()=>{
  const {server,origin}=await serve();
  let browser;
  try{
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const results=[],errors=[],snapshot=process.env.QA_RESPONSE_SNAPSHOT_DIR;
    if(snapshot)await mkdir(snapshot,{recursive:true});
    for(const mode of ['touch','keyboard','silent']){
      const {page,context}=await open(browser,origin,mode,errors);
      try{
        await id(page,'step-0').waitFor({state:'visible'});
        await checkWidth(page,320);
        if(mode==='touch'){
          for(const w of [320,390,768,1366]){
            await checkWidth(page,w);
            await targets(page,'route-stage',['0','1']);
            await targets(page,'rhythm-stage',['0','1','2','3']);
          }
          await checkWidth(page,320);
        }else{
          for(const kind of ['route','rhythm'])
            assert.equal(await id(page,kind+'-fallback').isVisible(),true,kind+' native fallback absent');
          await page.keyboard.press('Tab');
          assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('rd-skip')),true,
            'native skip link is not first by keyboard');
          await page.keyboard.press('Enter');
          assert.equal(await page.evaluate(()=>document.activeElement.id),'rd-native',
            'native skip did not focus equivalent route controls');
          await page.keyboard.press('Tab');
          assert.equal(await page.evaluate(()=>document.activeElement.id),'rd-desk-0',
            'next keyboard stop after skip is not first selectable desk');
        }
        const a=await assessment(page,'guide',mode);
        if(mode==='touch'&&snapshot)
          await id(page,'rhythm-stage').screenshot({path:resolve(snapshot,engine+'-guide-timeline.png')});
        a.audio=await transport(page,'guide',mode);
        const prior=(await counts(page)).starts;
        await gesture(page,'transfer',mode==='touch');
        await state(page,'idle');
        assert.equal(await previewCount(page),0,'preview count inherited by different case');
        assert.equal((await counts(page)).starts,prior,'case switch started audio');
        const b=await assessment(page,'transfer',mode);
        if(mode==='touch'&&snapshot){
          await id(page,'route-stage').screenshot({path:resolve(snapshot,engine+'-transfer-rooms.png')});
          await id(page,'rhythm-stage').screenshot({path:resolve(snapshot,engine+'-transfer-timeline.png')});
        }
        b.audio=await transport(page,'transfer',mode);
        await gesture(page,'guide',mode==='touch');
        assert.deepEqual(await readDraft(page,cases.guide),cases.guide.score,'case revisit lost authored draft');
        assert.deepEqual(await readGrade(page),verdict(true,true,[true,true],[true,true]),'case revisit lost valid result');
        const priorFirst=(await id(page,'first').innerText()).trim();
        await gesture(page,'reset',mode==='touch');
        assert.deepEqual(await readDraft(page,cases.guide),cases.guide.score.map(()=>''));
        assert.deepEqual(await readGrade(page),emptyGrade,'reset retained a stale assessment');
        assert.equal((await id(page,'first').innerText()).trim(),priorFirst,'reset changed first attempt');
        assert.equal(await previewCount(page),mode==='silent'?0:1,'reset changed historical listening count');
        await gesture(page,'transfer',mode==='touch');
        assert.deepEqual(await readDraft(page,cases.transfer),cases.transfer.score,'reset touched the other case');
        assert.deepEqual(await readGrade(page),verdict(true,true,[true,true],[true,true]));
        const observed=await counts(page);
        assert.ok(mode==='touch'?observed.canvas>=8&&observed.touches>=25&&observed.keys===0:
          observed.keys>=20 && observed.canvas===0 && observed.touches===0,
          'unexpected trusted gesture evidence '+JSON.stringify(observed));
        assert.equal(observed.starts,mode==='silent'?0:4);
        results.push({mode,counts:observed,cases:[a,b]});
      }finally{await context.close();}
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,results}));
  }finally{
    if(browser)await browser.close();
    await new Promise(ok=>server.close(ok));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
