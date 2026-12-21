'use strict';

// Meaningful native UI path: touching a bridge only picks it, installing it
// writes the curve, and only a separate explicit submission scores the order.
const assert = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const { resolve, extname, sep } = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const port = Number(process.env.QA_PORT || 0);
assert.ok(Number.isInteger(port) && port >= 0 && port <= 65535);
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.svg':'image/svg+xml', '.woff2':'font/woff2' };
const fixtures = {
  guide: { fix:'linear', wrong:'equal-power', reference:'bump', wrongPrediction:'level', frequency:240,
    expectedPower:{ 'dry-a':1, 'dry-b':1, 'equal-power':2, linear:1 } },
  transfer: { fix:'equal-power', wrong:'linear', reference:'level', wrongPrediction:'bump', frequency:320,
    expectedPower:{ 'dry-a':1, 'dry-b':1, 'equal-power':1, linear:.5 } },
};
async function serve() {
  const root = await realpath(process.env.QA_STATIC_DIR || resolve(__dirname, '..'));
  const server = createServer(async (req,res) => {
    if (req.method !== 'GET') return res.writeHead(405).end();
    try {
      const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (url === '/favicon.ico') return res.writeHead(204).end();
      const file = await realpath(resolve(root, '.' + url));
      if (!file.startsWith(root + sep)) return res.writeHead(404).end();
      res.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store'})
        .end(await readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok,no) => server.once('error',no).listen(port,'127.0.0.1',ok));
  return { server, origin:'http://127.0.0.1:' + server.address().port };
}
function observe({noCanvas,noAudio}) {
  const q = globalThis.crossfadeQA = { touches:[], keys:[], contexts:0, starts:[], stops:[], ends:[], states:[],
    pcms:new Map(), clock:() => 0 };
  if (noCanvas) HTMLCanvasElement.prototype.getContext = () => null;
  document.addEventListener('pointerdown', e => {
    if (e.isTrusted && e.pointerType === 'touch') q.touches.push([e.target.id,e.clientX,e.clientY]);
  },true);
  document.addEventListener('keydown', e => {
    if (e.isTrusted) q.keys.push([e.key,e.target.id,e.target.dataset?.cfpCurve,e.target.dataset?.cfpPrediction]);
  },true);
  for (const name of ['AudioContext','webkitAudioContext']) {
    if (noAudio) { Object.defineProperty(globalThis,name,{ value:undefined,configurable:true }); continue; }
    const Base = globalThis[name];
    if (Base) globalThis[name] = class extends Base {
      constructor(...args) {
        super(...args);
        q.contexts++;
        this.addEventListener('statechange', () => q.states.push([this.state,this.currentTime]));
      }
    };
  }
  const P = globalThis.AudioBufferSourceNode?.prototype;
  if (!P) return;
  const start=P.start, stop=P.stop, ids=new WeakMap();
  P.start = function(...args) {
    const id=q.starts.length+1;
    ids.set(this,id);
    q.clock=() => this.context.currentTime;
    this.addEventListener('ended',e=>q.ends.push({id,trusted:e.isTrusted,clock:this.context.currentTime,context:this.context.state}),{once:true});
    const record={id,when:args[0]??0,current:this.context.currentTime,rate:this.buffer?.sampleRate,
      frames:this.buffer?.length,channels:this.buffer?.numberOfChannels};
    const out=start.apply(this,args);
    q.pcms.set(id,this.buffer);
    q.starts.push(record);
    return out;
  };
  P.stop = function(...args) {
    const out=stop.apply(this,args);
    q.stops.push({id:ids.get(this),clock:this.context.currentTime});
    return out;
  };
}
async function open(browser,origin,touch,errors,noAudio=false) {
  const context=await browser.newContext({viewport:{width:320,height:820},hasTouch:touch,
    reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage();
    page.setDefaultTimeout(8500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{ if (r.status()>=400) errors.push(r.status()+' '+r.url()); });
    await page.addInitScript(observe,{noCanvas:!touch,noAudio});
    await context.route('**/*',route=>{
      const req=route.request();
      if(new URL(req.url()).origin===origin&&req.method()==='GET') return route.continue();
      errors.push('unexpected request '+req.method()+' '+req.url()); return route.abort();
    });
    assert.equal((await page.goto(origin+'/crossfade-power-deck.html')).status(),200);
    return {page,context};
  } catch(e) { await context.close(); throw e; }
}
const el=(page,name)=>page.locator('#cfp-'+name);
const picker=(page,type,value)=>page.locator('[data-cfp-'+type+'="'+value+'"]');
const nodeKey=(node)=>node.press('Enter');
const press=(page,name)=>nodeKey(el(page,name));
const state=async page=>el(page,'main').evaluate(node=>{
  const {case:workOrder,picked,curve,prediction}=node.dataset;
  return {workOrder,picked,curve,prediction};
});
const receipt=async page=>el(page,'receipt').evaluate(node=>{
  const {state,curve,prediction}=node.dataset;
  return {state,curve,prediction};
});
async function status(page,wanted,kind='') {
  try {
    await page.waitForFunction(({wanted,kind})=>{
      const a=document.querySelector('#cfp-audio');
      return a?.dataset.state===wanted&&(!kind||a?.dataset.kind===kind);
    },{wanted,kind});
  } catch(error) {
    const diagnostic=await page.evaluate(()=>({audio:document.querySelector('#cfp-audio')?.outerHTML,
      hidden:document.hidden,current:crossfadeQA.clock(),starts:crossfadeQA.starts,stops:crossfadeQA.stops,
      ends:crossfadeQA.ends,states:crossfadeQA.states}));
    throw Error('Audio state '+wanted+'/'+kind+' unsettled: '+JSON.stringify(diagnostic),{cause:error});
  }
}
async function width(page,w) {
  const d=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert.equal(d[0],w);assert.ok(d[1]<=w+1,'horizontal overflow '+JSON.stringify(d));
}
async function geometry(page) {
  const g=await el(page,'canvas').evaluate(async node=>{
    const {crossfadeLayout}=await import('/src/crossfade-power-deck-scene.js');
    const {clientWidth:w,clientHeight:h}=node;
    return {w,h,modules:crossfadeLayout(w,h).modules};
  });
  assert.ok(g.w>=220&&g.h>=145,'Canvas has no usable projection '+JSON.stringify(g));
  assert.deepEqual(g.modules.map(m=>m.id).sort(),['equal-power','linear']);
  for (const t of g.modules) assert.ok(t.w>=44&&t.h>=44&&t.x>=-1&&t.y>=-1&&t.x+t.w<=g.w+1&&t.y+t.h<=g.h+1,
    'under-44px or clipped Canvas target '+JSON.stringify(t));
  const [a,b]=g.modules;
  assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,'overlapping Canvas targets');
  return g.modules;
}
async function nativePick(page,type,value) {
  const node=picker(page,type,value);
  const prev=await page.evaluate(()=>crossfadeQA.keys.length);
  await nodeKey(node);
  assert.equal(await node.getAttribute('aria-pressed'),'true','wrong pressed state '+type+' '+value);
  const usability=await node.evaluate(n=>{
    const r=n.getBoundingClientRect();
    return {focused:document.activeElement===n,w:r.width,h:r.height,style:getComputedStyle(n).outlineStyle};
  });
  assert.ok(usability.focused&&usability.w>=44&&usability.h>=44&&usability.style!=='none',
    'keyboard focus or native target size '+JSON.stringify(usability));
  assert.ok(await page.evaluate(n=>crossfadeQA.keys.slice(n).some(k=>k[0]==='Enter'),prev),'no trusted native keyboard input');
}
async function choose(page,curve,touch) {
  const before=await state(page);
  if (touch) {
    const box=(await geometry(page)).find(m=>m.id===curve);
    const n=await page.evaluate(()=>crossfadeQA.touches.length);
    await el(page,'canvas').tap({position:{x:box.x+box.w/2,y:box.y+box.h/2}});
    assert.deepEqual(await page.evaluate(i=>crossfadeQA.touches.slice(i).map(e=>e[0]),n),['cfp-canvas'],
      'no real trusted Canvas touch');
  } else await nativePick(page,'curve',curve);
  const picked=await state(page);
  assert.equal(picked.picked,curve,'touch or keyboard did not stage physical bridge');
  assert.equal(picked.curve,before.curve,'picking mutates committed routing before Apply');
  assert.equal(picked.prediction,before.prediction,'picking mutates reference hypothesis');
  await press(page,'apply');
  const applied=await state(page);
  assert.equal(applied.curve,curve,'Apply did not install gain rails');
  assert.equal(applied.prediction,before.prediction,'applying curve writes answer for reference');
}
async function axes(page,name,curve,prediction) {
  assert.deepEqual(await receipt(page),{ state:name,curve:curve?'pass':'fail',prediction:prediction?'pass':'fail' });
}
async function workOrder(page,id,touch) {
  const row=fixtures[id];
  const initial=await state(page);
  assert.equal(initial.workOrder,id);
  assert.equal(initial.curve,''); assert.equal(initial.prediction,'');
  assert.deepEqual(await receipt(page),{state:'unsubmitted',curve:'',prediction:''},'ungraded work exposes receipt answer');
  assert.deepEqual(await picker(page,'prediction','bump').getAttribute('aria-pressed'),'false');
  assert.deepEqual(await picker(page,'prediction','level').getAttribute('aria-pressed'),'false');
  assert.equal(await el(page,'preview').isDisabled(),true,'empty draft auditions a curve not chosen by player');
  assert.equal(await el(page,'check').isDisabled(),true,'empty draft can be submitted');
  assert.equal(await el(page,'explanation').isVisible(),false,'pre-submit answer explanation revealed');
  assert.equal(await el(page,'first').isVisible(),false,'prior case reveals its receipt in a fresh case');
  assert.equal(await el(page,'guide-help').isVisible(),id==='guide','guide hint leaked into independent case');
  assert.match(await el(page,'case-summary').innerText(),new RegExp(String(row.frequency)));
  assert.match(await el(page,'case-summary').innerText(),id==='guide'?/相位相同/:/四分之一/);
  const start=touch ? await el(page,'canvas').evaluate(node=>node.toDataURL()) : null;
  await choose(page,row.wrong,touch);
  if (touch) assert.notEqual(await el(page,'canvas').evaluate(node=>node.toDataURL()),start,
    'changing physical module does not visibly rewire the Canvas');
  assert.equal((await receipt(page)).state,'unsubmitted');
  await nativePick(page,'prediction',row.reference);
  await press(page,'check'); await axes(page,'retry',false,true);
  assert.equal(await el(page,'first').isVisible(),true,'no first attempt record');
  const first = await el(page,'first').innerText();
  await choose(page,row.fix,touch);
  assert.equal((await receipt(page)).state,'unsubmitted','changed routing retains stale submitted result');
  await nativePick(page,'prediction',row.wrongPrediction);
  await press(page,'check'); await axes(page,'retry',true,false);
  await nativePick(page,'prediction',row.reference);
  assert.equal((await receipt(page)).state,'unsubmitted','revising hypothesis retains stale submitted result');
  await press(page,'check'); await axes(page,'passed',true,true);
  assert.equal(await el(page,'first').innerText(),first,'successful correction erases first failed submission');
  assert.deepEqual(await page.evaluate(()=>[crossfadeQA.contexts,crossfadeQA.starts.length]),[0,0],
    'navigation, Canvas touches, installs and checking must not start audio');
  return { case:id, failedCurveAndReferenceSeparately:true, revisedAndPassed:true };
}
async function live(page,button,kind,id,actualCurve,interrupt) {
  const row=fixtures[id], before=await receipt(page);
  const previous=await page.evaluate(()=>crossfadeQA.starts.length);
  await press(page,button);
  await page.waitForFunction(n=>crossfadeQA.starts.length===n+1,previous);
  const event=await page.evaluate(()=>crossfadeQA.starts.at(-1));
  assert.ok(event.rate===48000&&event.frames===57600&&event.channels===1,JSON.stringify(event));
  const measured=await page.evaluate(({sid,frequency,sineB,curve})=>{
    const samples=crossfadeQA.pcms.get(sid).getChannelData(0);
    const metric=(start,end)=>{
      let sum=0,error=0;
      for(let n=start;n<end;n++){
        const phase=(n/48000)*frequency*Math.PI*2;
        const a=Math.sin(phase)/5,b=(sineB?Math.sin(phase):Math.cos(phase))/5;
        const expected=curve==='dry-a'?a:curve==='dry-b'?b:curve==='linear'?(a+b)/2:(a+b)/Math.SQRT2;
        sum+=samples[n]**2;error=Math.max(error,Math.abs(samples[n]-expected));
      }
      return {relativePower:sum/(end-start)/.02,error};
    };
    return metric(26400,31200);
  },{sid:event.id,frequency:row.frequency,sineB:id==='guide',curve:actualCurve});
  assert.ok(measured.error<1e-7&&Math.abs(measured.relativePower-row.expectedPower[actualCurve])<1e-6,
    'wrong live midpoint PCM '+JSON.stringify(measured));
  if (interrupt) {
    await status(page,'playing',kind);
    await page.waitForFunction(t=>crossfadeQA.clock()>t+.025,event.when);
    if (interrupt==='stop') await press(page,'stop');
    else await choose(page,row.wrong,false);
    await page.waitForFunction(i=>crossfadeQA.stops.some(e=>e.id===i),event.id);
    await page.waitForFunction(t=>crossfadeQA.clock()>t+.16,event.when);
    assert.ok(['stopped','idle'].includes(await el(page,'audio').getAttribute('data-state')),'interruption or stale ended incorrectly marked complete');
    if(interrupt==='revision') assert.equal((await receipt(page)).state,'unsubmitted');
    else assert.deepEqual(await receipt(page),before,'Stop changes unrelated lesson assessment');
  } else {
    await status(page,'complete',kind);
    await page.waitForFunction(i=>crossfadeQA.ends.some(e=>e.id===i&&e.trusted&&e.context==='running'),event.id);
    assert.deepEqual(await receipt(page),before,'audition must never grant/rerun formal receipt');
  }
  return {kind,curve:actualCurve,midpointPower:Number(measured.relativePower.toFixed(8)),interruptedBy:interrupt||null};
}

(async()=>{
  const {server,origin}=await serve();let browser;
  try{
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const errors=[],results=[];
    for(const touch of [true,false]){
      const {page,context}=await open(browser,origin,touch,errors);
      try{
        await width(page,320);
        if(touch){
          assert.equal(await el(page,'canvas').isVisible(),true);
          for(const w of [320,375,390,480,767,900,1366]){
            await page.setViewportSize({width:w,height:820});await width(page,w);await geometry(page);
          }
          await page.setViewportSize({width:320,height:820});
        }else{
          await el(page,'fallback').waitFor({state:'visible'});
          assert.equal(await el(page,'canvas').isVisible(),false);
          await page.keyboard.press('Tab');
          const first=await page.evaluate(()=>({target:document.activeElement?.getAttribute('href'),
            visible:document.activeElement?.getBoundingClientRect().top>=0}));
          assert.ok(first.target?.startsWith('#')&&first.visible,'keyboard skip not focused and visible '+JSON.stringify(first));
          await page.keyboard.press('Enter');
          assert.equal(await page.evaluate(()=>document.activeElement.id),first.target.slice(1),'skip link failed to move focus');
        }
        const guide=await workOrder(page,'guide',touch);
        await nodeKey(picker(page,'case','transfer'));
        const transfer=await workOrder(page,'transfer',touch);
        await nodeKey(picker(page,'case','guide'));
        assert.equal((await state(page)).curve,fixtures.guide.fix,'independent transfer changed guide');
        assert.equal((await receipt(page)).state,'passed');
        const heard=[];
        if(touch){
          heard.push(await live(page,'reference','equal-power','guide','equal-power'));
          await nodeKey(picker(page,'case','transfer'));
          assert.equal((await state(page)).curve,fixtures.transfer.fix);
          heard.push(await live(page,'dry-a','dry-a','transfer','dry-a'));
          heard.push(await live(page,'dry-b','dry-b','transfer','dry-b'));
          heard.push(await live(page,'preview','draft','transfer','equal-power','stop'));
          heard.push(await live(page,'preview','draft','transfer','equal-power','revision'));
          heard.push(await live(page,'preview','draft','transfer','linear'));
        }else heard.push(await live(page,'preview','draft','guide','linear'));
        const events=await page.evaluate(()=>({touches:crossfadeQA.touches.length,keys:crossfadeQA.keys.length,
          starts:crossfadeQA.starts.length,stops:crossfadeQA.stops.length}));
        assert.equal(events.touches,touch?4:0);
        assert.ok(events.keys>=17,'no complete native keyboard path');
        assert.equal(events.starts,touch?6:1);assert.equal(events.stops,touch?2:0);
        results.push({path:touch?'canvas-touch':'native-noCanvas',width:320,cases:[guide,transfer],heard,events});
      } finally {await context.close();}
    }
    const silent=await open(browser,origin,false,errors,true);
    try{
      await press(silent.page,'reference');
      await status(silent.page,'unavailable');
      assert.equal((await receipt(silent.page)).state,'unsubmitted');
      await choose(silent.page,'linear',false);
      await nativePick(silent.page,'prediction','bump');
      await press(silent.page,'check');await axes(silent.page,'passed',true,true);
      assert.deepEqual(await silent.page.evaluate(()=>[crossfadeQA.contexts,crossfadeQA.starts.length]),[0,0]);
      results.push({path:'no-native-audio',unavailableNotCompleted:true,textEvidenceCheck:true});
    } finally {await silent.context.close();}
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,results}));
  } finally {await browser?.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
