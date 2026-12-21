'use strict';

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
  guide: { fix:'triplet-quarter', wrong:'quarter', spare:'dotted-quarter', bpm:135, wrongBpm:90,seam:96000,
    old:[0,32000,64000], pivots:{quarter:[32000,64000],'triplet-quarter':[53333,74667]},
    incoming:{90:[128000,160000,192000],135:[117333,138667,160000]} },
  transfer: { fix:'dotted-quarter',wrong:'quarter',spare:'triplet-quarter',bpm:96,wrongBpm:144,seam:120000,
    old:[0,20000,40000,60000,80000,100000],pivots:{quarter:[80000,100000],'dotted-quarter':[60000,90000]},
    incoming:{96:[150000,180000,210000],144:[140000,160000,180000]} }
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
  const q = globalThis.metricPivotQA = { touches:[], keys:[], contexts:0, starts:[], stops:[], ends:[], states:[],
    pcms:new Map(), clock:() => 0 };
  if (noCanvas) HTMLCanvasElement.prototype.getContext = () => null;
  document.addEventListener('pointerdown', e => {
    if (e.isTrusted && e.pointerType === 'touch') q.touches.push([e.target.id,e.clientX,e.clientY]);
  },true);
  document.addEventListener('keydown', e => {
    if (e.isTrusted) q.keys.push([e.key,e.target.id,e.target.dataset?.mpdPivot,e.target.dataset?.mpdBpm]);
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
    assert.equal((await page.goto(origin+'/metric-pivot-deck.html')).status(),200);
    return {page,context};
  } catch(e) { await context.close(); throw e; }
}
const el=(page,name)=>page.locator('#mpd-'+name);
const picker=(page,type,value)=>page.locator('[data-mpd-'+type+'="'+value+'"]');
const nodeKey=(node)=>node.press('Enter');
const press=(page,name)=>nodeKey(el(page,name));
const state=async page=>el(page,'main').evaluate(node=>{
  const {case:workOrder,picked,pivot,bpm}=node.dataset;
  return {workOrder,picked,pivot,bpm};
});
const receipt=async page=>el(page,'receipt').evaluate(node=>{
  const {state,pivot,bpm}=node.dataset;
  return {state,pivot,bpm};
});
async function status(page,wanted,kind='') {
  try {
    await page.waitForFunction(({wanted,kind})=>{
      const a=document.querySelector('#mpd-audio');
      return a?.dataset.state===wanted&&(!kind||a?.dataset.kind===kind);
    },{wanted,kind});
  } catch(error) {
    const diagnostic=await page.evaluate(()=>({audio:document.querySelector('#mpd-audio')?.outerHTML,
      hidden:document.hidden,current:metricPivotQA.clock(),starts:metricPivotQA.starts,stops:metricPivotQA.stops,
      ends:metricPivotQA.ends,states:metricPivotQA.states}));
    throw Error('Audio state '+wanted+'/'+kind+' unsettled: '+JSON.stringify(diagnostic),{cause:error});
  }
}
async function width(page,w) {
  const d=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  assert.equal(d[0],w);assert.ok(d[1]<=w+1,'horizontal overflow '+JSON.stringify(d));
}
async function geometry(page) {
  const g=await el(page,'canvas').evaluate(async node=>{
    const {metricPivotLayout}=await import('/src/metric-pivot-deck-scene.js');
    const {clientWidth:w,clientHeight:h}=node;
    return {w,h,plates:metricPivotLayout(w,h).plates};
  });
  assert.ok(g.w>=220&&g.h>=145,'inoperative canvas '+JSON.stringify(g));
  assert.deepEqual(g.plates.map(m=>m.id).sort(),['dotted-quarter','quarter','triplet-quarter']);
  for(const t of g.plates) assert.ok(t.w>=44&&t.h>=44&&t.x>=-1&&t.y>=-1&&t.x+t.w<=g.w+1&&t.y+t.h<=g.h+1,
    'smaller than 44px or clipped plate '+JSON.stringify(t));
  for(const [i,a] of g.plates.entries())for(const b of g.plates.slice(i+1))
    assert.ok(a.x+a.w<=b.x+.1||b.x+b.w<=a.x+.1||a.y+a.h<=b.y+.1||b.y+b.h<=a.y+.1,'overlapping plates');
  return g.plates;
}
async function nativePick(page,type,value) {
  const node=picker(page,type,value);
  const previous=await page.evaluate(()=>metricPivotQA.keys.length);
  await nodeKey(node);
  assert.equal(await node.getAttribute('aria-pressed'),'true','incorrect pressed state '+type+' '+value);
  const usability=await node.evaluate(n=>{
    const r=n.getBoundingClientRect();
    return {focused:document.activeElement===n,w:r.width,h:r.height,style:getComputedStyle(n).outlineStyle};
  });
  assert.ok(usability.focused&&usability.w>=44&&usability.h>=44&&usability.style!=='none',
    'keyboard focus or target size '+JSON.stringify(usability));
  assert.ok(await page.evaluate(n=>metricPivotQA.keys.slice(n).some(k=>k[0]==='Enter'),previous),
    'missing trusted keyboard input');
}
async function stage(page,pivot,touch) {
  const before=await state(page), mail=await receipt(page);
  if (touch) {
    const box=(await geometry(page)).find(m=>m.id===pivot);
    const previous=await page.evaluate(()=>metricPivotQA.touches.length);
    await el(page,'canvas').tap({position:{x:box.x+box.w/2,y:box.y+box.h/2}});
    assert.deepEqual(await page.evaluate(n=>metricPivotQA.touches.slice(n).map(x=>x[0]),previous),['mpd-canvas'],
      'missing trusted direct Canvas touch');
  } else await nativePick(page,'pivot',pivot);
  assert.deepEqual(await state(page),{...before,picked:pivot},'staging plate changes another stored choice');
  assert.deepEqual(await receipt(page),mail,'staging plate alters existing grade');
}
async function apply(page,pivot) {
  const before=await state(page);
  await press(page,'apply');
  assert.deepEqual(await state(page),{...before,pivot},'install changes unrelated BPM');
  const focus=await page.evaluate(()=>{
    const n=document.activeElement,r=n.getBoundingClientRect();
    return {id:n.id,bpm:n.dataset.mpdBpm??null,visible:r.bottom>0&&r.top<innerHeight};
  });
  assert.ok(focus.visible&&(before.bpm?focus.id==='mpd-check':focus.bpm!==null),'Apply made focus inaccessible '+JSON.stringify(focus));
}
async function axes(page,name,pivot,bpm) {
  assert.deepEqual(await receipt(page),{state:name,pivot:pivot?'pass':'fail',bpm:bpm?'pass':'fail'});
}
async function workOrder(page,id,touch) {
  const row=fixtures[id];
  assert.equal((await state(page)).workOrder,id);
  assert.equal((await state(page)).pivot,'');
  assert.equal((await state(page)).bpm,'');
  assert.deepEqual(await receipt(page),{state:'unsubmitted',pivot:'',bpm:''},'new order is pregraded');
  assert.equal(await el(page,'preview').isDisabled(),true);
  for(const value of [row.wrong,row.fix,row.spare])
    assert.equal(await picker(page,'pivot',value).getAttribute('aria-pressed'),'false');
  const blank=touch?await el(page,'canvas').evaluate(n=>n.toDataURL()):null;
  await stage(page,row.wrong,touch);
  await apply(page,row.wrong);
  if(touch)await page.waitForFunction(start=>document.querySelector('#mpd-canvas').toDataURL()!==start,blank);
  assert.equal(await el(page,'preview').isDisabled(),true,'missing new rate accepted for preview');
  await nativePick(page,'bpm',row.bpm);
  await press(page,'check'); await axes(page,'retry',false,true);
  const first=await el(page,'first').innerText();
  assert.ok(await el(page,'first').isVisible()&&first.trim(),'first wrong-pivot receipt is not recorded');
  await stage(page,row.fix,touch);
  await axes(page,'retry',false,true);
  await apply(page,row.fix);
  assert.deepEqual(await receipt(page),{state:'unsubmitted',pivot:'',bpm:''});
  const earlierTrack=touch?await el(page,'canvas').evaluate(n=>n.toDataURL()):null;
  await nativePick(page,'bpm',row.wrongBpm);
  if(touch)await page.waitForFunction(start=>document.querySelector('#mpd-canvas').toDataURL()!==start,earlierTrack);
  await press(page,'check'); await axes(page,'retry',true,false);
  await nativePick(page,'bpm',row.bpm);
  assert.equal((await receipt(page)).state,'unsubmitted','wrong tempo receipt persisted after edit');
  await press(page,'check'); await axes(page,'passed',true,true);
  await stage(page,row.spare,touch);
  await axes(page,'passed',true,true);
  assert.equal(await el(page,'first').innerText(),first,'correcting a draft rewrites its first receipt');
  assert.deepEqual(await page.evaluate(()=>[metricPivotQA.contexts,metricPivotQA.starts.length]),[0,0],
    'navigation, plan editing and checks do not authorize audio');
  return {case:id,correctBpmWrongPivotRejected:true,correctPivotWrongBpmRejected:true,firstReceiptUnchanged:true};
}
async function live(page,button,kind,id,pivot,bpm,interrupt=null) {
  const row=fixtures[id], before=await receipt(page);
  const previous=await page.evaluate(()=>metricPivotQA.starts.length);
  const carriers=[...row.old.map(frame=>[frame,210,.11]),
    ...[...row.pivots[pivot],row.seam].map(frame=>[frame,540,.15]),
    ...(bpm===null?[]:[row.seam,...row.incoming[bpm]].map(frame=>[frame,770,.14]))];
  const frames=Math.max(...carriers.map(c=>c[0]))+4000;
  await press(page,button);
  await page.waitForFunction(n=>metricPivotQA.starts.length===n+1,previous);
  const event=await page.evaluate(()=>metricPivotQA.starts.at(-1));
  assert.deepEqual([event.rate,event.frames,event.channels],[48000,frames,1],'actual playing native buffer shape');
  assert.ok(event.when>=event.current-.005&&event.when-event.current<.5,'bad AudioContext-native start lead');
  const metrics=await page.evaluate(({sid,carriers,total})=>{
    const actual=metricPivotQA.pcms.get(sid).getChannelData(0), expected=new Float64Array(total);
    for(const [frame,freq,amplitude] of carriers)for(let n=1;n<2399;n++){
      const envelope=n<240?n/240:n<=2039?1:(2399-n)/360;
      expected[frame+n]+=Math.sin(n/48000*freq*Math.PI*2)*amplitude*envelope;
    }
    let maximum=0;
    for(let i=0;i<actual.length;i++)maximum=Math.max(maximum,Math.abs(actual[i]-expected[i]));
    return {maximum,frames:actual.length};
  },{sid:event.id,carriers,total:frames});
  assert.ok(metrics.maximum<1.3e-7,'wrong live witness PCM '+JSON.stringify(metrics));
  if (interrupt) {
    await status(page,'playing',kind);
    await page.waitForFunction(t=>metricPivotQA.clock()>t+.025,event.when);
    if(interrupt==='stop'){
      await press(page,'stop');
      assert.equal(await page.evaluate(()=>document.activeElement?.id),'mpd-'+button,
        'Stop should return keyboard focus to the audition that opened it');
    }
    else {
      await stage(page,row.wrong,false);
      await status(page,'playing',kind);
      assert.equal(await page.evaluate(i=>metricPivotQA.stops.some(e=>e.id===i),event.id),false,'stage-only stops active listening');
      await apply(page,row.wrong);
    }
    await page.waitForFunction(i=>metricPivotQA.stops.some(e=>e.id===i),event.id);
    await page.waitForFunction(t=>metricPivotQA.clock()>t+.16,event.when);
    assert.ok(['stopped','idle'].includes(await el(page,'audio').getAttribute('data-state')),
      'stop or stale ended awarded a natural completion');
    if(interrupt==='revision')assert.equal((await receipt(page)).state,'unsubmitted');
    else assert.deepEqual(await receipt(page),before);
  }else{
    await status(page,'complete',kind);
    await page.waitForFunction(i=>metricPivotQA.ends.some(e=>e.id===i&&e.trusted&&e.context==='running'),event.id);
    assert.deepEqual(await receipt(page),before,'listening altered an unrelated grade');
  }
  return {kind,pivot,bpm,frames,maxError:metrics.maximum,interruptedBy:interrupt};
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
          await el(page,'canvas').waitFor({state:'visible'});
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
          assert.ok(first.target?.startsWith('#')&&first.visible,'skip link not focused/visible '+JSON.stringify(first));
          await page.keyboard.press('Enter');
          assert.equal(await page.evaluate(()=>document.activeElement.id),first.target.slice(1),'skip link did not move focus');
        }
        const guide=await workOrder(page,'guide',touch);
        await nodeKey(picker(page,'case','transfer'));
        const transfer=await workOrder(page,'transfer',touch);
        await nodeKey(picker(page,'case','guide'));
        assert.equal((await state(page)).pivot,fixtures.guide.fix);
        assert.equal((await state(page)).bpm,String(fixtures.guide.bpm),'switching orders rewrites the guide');
        await axes(page,'passed',true,true);
        const heard=[];
        if(touch){
          heard.push(await live(page,'source','source','guide',fixtures.guide.fix,null));
          await nodeKey(picker(page,'case','transfer'));
          const {fix,wrong,bpm}=fixtures.transfer;
          heard.push(await live(page,'preview','draft','transfer',fix,bpm,'stop'));
          heard.push(await live(page,'preview','draft','transfer',fix,bpm,'revision'));
          heard.push(await live(page,'preview','draft','transfer',wrong,bpm));
        }else heard.push(await live(page,'preview','draft','guide',fixtures.guide.fix,fixtures.guide.bpm));
        const events=await page.evaluate(()=>({touches:metricPivotQA.touches.length,keys:metricPivotQA.keys.length,
          starts:metricPivotQA.starts.length,stops:metricPivotQA.stops.length}));
        assert.equal(events.touches,touch?6:0);
        assert.ok(events.keys>=15,'no complete native keyboard path');
        assert.equal(events.starts,touch?4:1);assert.equal(events.stops,touch?2:0);
        results.push({path:touch?'canvas-touch':'native-noCanvas',width:320,cases:[guide,transfer],heard,events});
      }finally{await context.close();}
    }
    const quiet=await open(browser,origin,false,errors,true);
    try{
      await press(quiet.page,'source');await status(quiet.page,'unavailable');
      assert.deepEqual(await receipt(quiet.page),{state:'unsubmitted',pivot:'',bpm:''});
      await stage(quiet.page,fixtures.guide.fix,false);await apply(quiet.page,fixtures.guide.fix);
      await nativePick(quiet.page,'bpm',fixtures.guide.bpm);await press(quiet.page,'check');
      await axes(quiet.page,'passed',true,true);
      assert.deepEqual(await quiet.page.evaluate(()=>[metricPivotQA.contexts,metricPivotQA.starts.length]),[0,0]);
      results.push({path:'no-native-audio',unavailableNotCompleted:true,textEvidenceCheck:true});
    } finally{await quiet.context.close();}
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,results}));
  }finally{await browser?.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
