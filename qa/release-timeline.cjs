'use strict';
// Independent synthetic scheduling oracle and native Linux browser interaction.
// No recorder, payment, messaging, external calendar, or real release service.

const assert = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const { resolve, sep, isAbsolute, extname } = require('node:path');
const pw = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const port = Number(process.env.QA_PORT || 0);
const built = Boolean(process.env.QA_STATIC_DIR);
assert.ok(['chromium','webkit'].includes(engine));
assert.ok(Number.isInteger(port) && port >= 0 && port <= 65535);

const ids = ['master','art','validation','intake'];
const cases = {
  guide: {
    dates:[6,7,8], validDates:[7], announced:7, earliest:7,
    windows:[[0,1,2],[0,1,2,3],[1,2,3,4],[3,4,5,6]],
    ready:[0,0,0,0], duration:[3,2,2,2],
    sameDateFoil:[0,0,2,5], valid:[0,0,3,5], alternate:[0,1,3,5]
  },
  transfer: {
    dates:[8,9,10], validDates:[9,10], announced:8, earliest:9,
    windows:[[0,1,2],[0,1,2,3,4],[3,4,5,6],[5,6,7,8]],
    ready:[0,2,0,0], duration:[5,2,2,2],
    valid:[0,2,5,7], alternate:[1,3,6,8]
  },
};
const el = (page,id) => page.locator('#rt-'+id);
const data = (page,id,...fields) => el(page,id).evaluate((n,f)=>f.map(k=>n.dataset[k]??''),fields);
const draft = page => data(page,'draft',...ids,'release','decision');
const receipt = page => data(page,'receipt','state','first','readiness','dependencies','frontier','decision');
async function ledger(page,row,days) {
  const observed=await el(page,'rows').locator('tr').evaluateAll(nodes=>nodes.map(n=>[
    n.dataset.task,n.dataset.start??'',n.dataset.end??'',n.querySelector('th[scope=row]')?.textContent?.trim()??''
  ]));
  assert.ok(observed.every(x=>x[3]),'native wall ledger lost semantic row headers');
  assert.deepEqual(observed.map(x=>x.slice(0,3)),ids.map((id,i)=>[
    id,days[i]===null?'':String(days[i]),days[i]===null?'':String(days[i]+row.duration[i])
  ]),'displayed half-open starts/ends differ from independent wall plan');
}
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};

function observe({noCanvas}) {
  const q = globalThis.releaseQA={touches:[],keys:[],storage:0,idb:0,audio:0,starts:0,hash:0};
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  addEventListener('pointerdown',e=>{
    if(e.isTrusted&&e.pointerType==='touch')q.touches.push(e.target.closest('button,canvas,a,summary')?.id||e.target.id);
  },true);
  addEventListener('keydown',e=>{if(e.isTrusted)q.keys.push([e.target.id,e.key]);},true);
  addEventListener('hashchange',()=>q.hash++);
  for(const name of ['setItem','removeItem','clear']){
    const original=Storage.prototype[name];
    Storage.prototype[name]=function(...args){q.storage++;return original.apply(this,args);};
  }
  for(const name of ['add','put','delete','clear']){
    const original=globalThis.IDBObjectStore?.prototype[name];
    if(original)IDBObjectStore.prototype[name]=function(...args){q.idb++;return original.apply(this,args);};
  }
  for(const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext','Audio']){
    const Original=globalThis[name];
    if(Original)globalThis[name]=class extends Original {constructor(...args){super(...args);q.audio++;}};
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){q.starts++;return play.apply(this,args);};
}
const counts = page => page.evaluate(()=>({
  touches:releaseQA.touches.length, canvasTouches:releaseQA.touches.filter(id=>id==='rt-stage').length,
  keys:releaseQA.keys.length
}));
const sideEffects = page => page.evaluate(()=>{
  const q=releaseQA;
  const get=s=>Object.fromEntries(Object.keys(s).sort().map(k=>[k,s.getItem(k)]));
  return {path:location.href,history:history.length,hash:q.hash,storage:q.storage,idb:q.idb,audio:q.audio,
    starts:q.starts,local:get(localStorage),session:get(sessionStorage)};
});

async function serve() {
  const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
  const server=createServer(async(req,res)=>{
    if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
    try {
      const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if(path==='/favicon.ico')return res.writeHead(204).end();
      const file=await realpath(resolve(root,'.'+path));
      if(!file.startsWith(root+sep))return res.writeHead(404).end();
      const content=await readFile(file);
      res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:content);
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
  return {root,server,origin:'http://127.0.0.1:'+server.address().port};
}

async function open(browser,origin,touch,errors) {
  const context=await browser.newContext({viewport:{width:320,height:780},hasTouch:touch,
    reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage(), navigation=[];
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>errors.push('page: '+e.message));
    page.on('framenavigated',f=>{if(f===page.mainFrame())navigation.push(f.url());});
    page.on('download',d=>errors.push('unexpected download '+d.suggestedFilename()));
    page.on('popup',p=>{errors.push('unexpected popup '+p.url());p.close().catch(()=>{});});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    await page.addInitScript(observe,{noCanvas:!touch});
    await context.route('**/*',r=>{
      const req=r.request(), url=new URL(req.url());
      if(url.origin===origin&&['GET','HEAD'].includes(req.method())&&
         !['fetch','xhr','websocket','eventsource','ping','media'].includes(req.resourceType()))return r.continue();
      errors.push('unexpected '+req.resourceType()+' '+req.method()+' '+req.url());return r.abort();
    });
    assert.equal((await page.goto(origin+'/release-timeline.html')).status(),200);
    return {page,context,navigation};
  } catch(e){await context.close();throw e;}
}

async function frames(page) {
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
}
async function width(page,w) {
  await page.setViewportSize({width:w,height:780});
  await frames(page);
  assert.deepEqual(await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[w,w],
    'horizontal clipping at '+w+' CSS pixels');
}
async function gesture(page,node,touch,position) {
  const id=await node.getAttribute('id')||'';
  const before=await counts(page);
  if(touch){
    const b=await node.boundingBox();
    assert.ok(b?.width>=44&&b?.height>=44,id+' target is smaller than 44 CSS pixels');
    await node.tap({position});
    assert.deepEqual(await page.evaluate(n=>releaseQA.touches.slice(n),before.touches),[id],
      'not a trusted touch on '+id);
  }else{
    assert.equal(await node.evaluate(n=>n.tagName),'BUTTON',id+' is not a native button');
    await node.press('Enter');
    assert.ok(await page.evaluate(({n,id})=>releaseQA.keys.slice(n).some(k=>k[0]===id&&k[1]==='Enter'),
      {n:before.keys,id}),id+' did not receive real Enter');
  }
}
const act = (page,id,touch) => gesture(page,el(page,id),touch);

async function targetState(page) {
  const stage=el(page,'stage');
  const points=JSON.parse(await stage.getAttribute('data-targets')||'[]');
  const box=await stage.boundingBox();
  assert.ok(box,'Canvas did not have a rendered box');
  assert.ok(points.length>4&&new Set(points.map(x=>x.id)).size===points.length,'missing or duplicate Canvas targets');
  for(const [i,p] of points.entries()){
    assert.ok(typeof p.id==='string'&&[p.x,p.y,p.w,p.h].every(Number.isFinite)&&p.w>=44&&p.h>=44&&
      p.x-p.w/2>=-.75&&p.y-p.h/2>=-.75&&p.x+p.w/2<=box.width+.75&&p.y+p.h/2<=box.height+.75,
      'clipped or undersized Canvas target '+JSON.stringify(p));
    for(const q of points.slice(0,i))
      assert.ok(Math.abs(p.x-q.x)>=(p.w+q.w)/2-.5||Math.abs(p.y-q.y)>=(p.h+q.h)/2-.5,
        'overlapping Canvas targets '+JSON.stringify({p,q}));
  }
  return points;
}
async function canvas(page,id) {
  const p=(await targetState(page)).find(n=>n.id===id);
  assert.ok(p,'missing '+id+' Canvas geometry');
  await gesture(page,el(page,'stage'),true,{x:p.x,y:p.y});
}
async function task(page,row,taskId,day,touch) {
  const before=await draft(page), index=ids.indexOf(taskId);
  if(touch)await canvas(page,'task-'+taskId);
  else await act(page,'task-'+taskId,false);
  assert.equal(await el(page,'task-'+taskId).getAttribute('aria-pressed'),'true','task not observably selected');
  assert.deepEqual(await draft(page),before,'selecting task silently moved a bar');
  if(touch){
    const points=await targetState(page);
    assert.deepEqual(points.filter(n=>n.id.startsWith('day-')).map(n=>+n.id.slice(4)).sort((a,b)=>a-b),row.windows[index],
      'Canvas day choices diverge from this task’s independent window');
    await canvas(page,'day-'+day);
  }else{
    await act(page,'day-'+day,false);
    const focus=await el(page,'day-'+day).evaluate(n=>{
      const r=n.getBoundingClientRect(),s=getComputedStyle(n);
      return [n===document.activeElement,s.outlineStyle,r.width,r.height];
    });
    assert.ok(focus[0]&&focus[1]!=='none'&&focus[2]>=44&&focus[3]>=44,
      'native editing control lacks visible focus/target '+JSON.stringify(focus));
  }
  const next=[...before];next[index]=String(day);
  assert.deepEqual(await draft(page),next,'editing one task altered a different draft field');
}
async function starts(page,row,days,touch) {
  for(let i=0;i<ids.length;i++)await task(page,row,ids[i],days[i],touch);
}
async function date(page,day,touch) {
  const before=await draft(page);
  await act(page,'release-'+day,touch);
  const after=await draft(page);
  assert.deepEqual(after.slice(0,4),before.slice(0,4),'choosing date changed schedule');
  assert.equal(after[4],String(day),'target date did not receive user choice');
  assert.ok(after[5]===''||after[5]===before[5],'target date implicitly acknowledged a date change');
}
async function submit(page,touch,state,first,bits) {
  await act(page,'submit',touch);
  assert.deepEqual(await receipt(page),[state,first,...bits.map(x=>x?'1':'0')],'independent criterion or history mismatch');
}
async function capture(page,root,key) {
  const path=process.env.QA_RELEASE_TIMELINE_CAPTURE_DIR;
  if(!path)return;
  assert.ok(isAbsolute(path),'capture directory must be absolute');
  const real=await realpath(path);
  assert.ok(real!==root&&!real.startsWith(root+sep),'captures must stay outside the checkout/build directory');
  await el(page,'stage').screenshot({path:resolve(real,engine+'-'+key+'.png'),animations:'disabled'});
}

async function oracle(page) {
  return page.evaluate(async({cases,ids})=>{
    const app=await import('/src/release-timeline-model.js'), total={drafts:0,passes:{guide:0,transfer:0},spans:0};
    const different=(actual,expected,label)=>{
      if(actual!==expected)throw new Error(label+': expected '+expected+', got '+actual);
    };
    for(const [key,r] of Object.entries(cases)){
      const domain=app.RELEASE_TIMELINE_CASES[key], seen=new Set();
      different(domain.tasks.map(x=>x.id).join(','),ids.join(','),key+' task order');
      different(JSON.stringify(domain.releaseChoices),JSON.stringify(r.dates),key+' release choices');
      different(JSON.stringify(domain.tasks.map(x=>x.startChoices)),JSON.stringify(r.windows),key+' starts');
      const [A,B,C,D]=r.windows;
      for(const a of A)for(const b of B)for(const c of C)for(const d of D){
        const values=[a,b,c,d], end=values.map((n,i)=>n+r.duration[i]);
        const starts=Object.fromEntries(ids.map((id,i)=>[id,values[i]]));
        const plan=app.getReleaseTimelinePlan(key,{starts,releaseDay:null,decision:null});
        different(plan.earliestDay,r.earliest,key+' earliest day');
        different(plan.intakeEndDay,end[3],key+' scheduled intake end');
        const spans=plan.spans.map(x=>[x.id,x.start,x.end]);
        different(JSON.stringify(spans),JSON.stringify(ids.map((id,i)=>[id,values[i],end[i]])),key+' calendar spans');
        total.spans+=4;
        for(const releaseDay of r.dates)for(const decision of ['keep','move']){
          const actual=app.gradeReleaseTimeline(key,{starts,releaseDay,decision});
          const readiness=values.every((n,i)=>n>=r.ready[i]);
          const dependencies=c>=end[0]&&c>=end[1]&&d>=end[2];
          const frontier=releaseDay>=end[3];
          const policy=r.validDates.includes(releaseDay)&&decision===(releaseDay===r.announced?'keep':'move');
          const expected={readiness,dependencies,frontier,decision:policy,passed:readiness&&dependencies&&frontier&&policy};
          for(const [field,want] of Object.entries(expected))different(actual[field],want,JSON.stringify({key,values,releaseDay,decision,field}));
          total.drafts++;
          if(expected.passed){total.passes[key]++;seen.add(releaseDay);}
        }
      }
      different(JSON.stringify([...seen].sort((a,b)=>a-b)),JSON.stringify(r.validDates),key+' feasible dates');
      if(total.passes[key]<2)throw new Error('expected multiple valid drafts in '+key);
    }
    return total;
  },{cases,ids});
}

async function scenario(browser,app,touch,errors) {
  const {page,context,navigation}=await open(browser,app.origin,touch,errors);
  try{
    const initial=await sideEffects(page);
    assert.equal(initial.storage+initial.idb+initial.audio+initial.starts,0,'side effect during startup');
    assert.equal((await data(page,'main','case'))[0],'guide');
    assert.deepEqual(await draft(page),Array(6).fill(''),'guide opened with an answer');
    assert.deepEqual(await receipt(page),['idle','','','','',''],'guide opened scored');
    assert.equal(await el(page,'explanation').isVisible(),false,'guide initially reveals a solution');
    await ledger(page,cases.guide,[null,null,null,null]);
    for(const w of [320,390,768,1366])await width(page,w);
    await width(page,320);
    if(touch)await targetState(page);
    else{
      assert.ok(await el(page,'fallback').isVisible(),'no Canvas native alternative is absent');
      await page.keyboard.press('Tab');
      const skip=await page.evaluate(()=>({tag:document.activeElement.tagName,href:document.activeElement.getAttribute('href')}));
      assert.ok(skip.tag==='A'&&skip.href?.startsWith('#'),'native keyboard skip control missing');
      const beforeSkip=await sideEffects(page), skipURL=new URL(skip.href,beforeSkip.path).href;
      const skipNavigation=[...navigation,skipURL];
      await Promise.all([
        page.waitForEvent('framenavigated',frame=>frame===page.mainFrame()&&frame.url()===skipURL),
        page.keyboard.press('Enter'),
      ]);
      // Focus, History API state and location can already reflect the native
      // link while its hashchange task is still queued. Account for exactly
      // that one allowed same-document transition before the app baseline.
      await page.waitForFunction(n=>releaseQA.hash===n,beforeSkip.hash+1);
      assert.equal(await page.evaluate(()=>document.activeElement.id),skip.href.slice(1),'skip did not focus its native target');
      assert.deepEqual(await sideEffects(page),{...beforeSkip,path:skipURL,history:beforeSkip.history+1,hash:beforeSkip.hash+1},
        'native skip caused more than one allowed same-document transition');
      assert.deepEqual(navigation,skipNavigation,'native skip navigation differed from its anchor target');
    }
    const journeyStart=await sideEffects(page), navigationStart=[...navigation];
    const guide=cases.guide, transfer=cases.transfer;
    await starts(page,guide,guide.sameDateFoil,touch);
    await ledger(page,guide,guide.sameDateFoil);
    await date(page,7,touch);
    await act(page,'keep',touch);
    await submit(page,touch,'retry','retry',[true,false,true,true]);
    await task(page,guide,'validation',3,touch);
    assert.equal((await receipt(page))[1],'retry','schedule edit erased original attempt');
    await submit(page,touch,'pass','retry',[true,true,true,true]);
    if(touch)await capture(page,app.root,'guide-first-pass');
    await task(page,guide,'art',guide.alternate[1],touch);
    await ledger(page,guide,guide.alternate);
    await submit(page,touch,'pass','retry',[true,true,true,true]);
    const finalGuide=await draft(page), finalGuideReceipt=await receipt(page);
    await act(page,'transfer',touch);
    assert.equal((await data(page,'main','case'))[0],'transfer');
    assert.deepEqual(await draft(page),Array(6).fill(''),'second case inherited or prefilled an answer');
    assert.equal((await receipt(page))[0],'idle');
    assert.equal(await el(page,'explanation').isVisible(),false,'transfer initially reveals a solution');
    await starts(page,transfer,transfer.valid,touch);
    await ledger(page,transfer,transfer.valid);
    await date(page,8,touch);
    await act(page,'keep',touch);
    await submit(page,touch,'retry','retry',[true,true,false,false]);
    await date(page,9,touch);
    await act(page,'keep',touch);
    await submit(page,touch,'retry','retry',[true,true,true,false]);
    assert.deepEqual((await draft(page)).slice(-2),['9','keep']);
    await act(page,'move',touch);
    await submit(page,touch,'pass','retry',[true,true,true,true]);
    if(touch)await capture(page,app.root,'transfer-first-pass');
    await task(page,transfer,'art',1,touch);
    await submit(page,touch,'retry','retry',[false,true,true,true]);
    await starts(page,transfer,transfer.alternate,touch);
    await ledger(page,transfer,transfer.alternate);
    await submit(page,touch,'retry','retry',[true,true,false,true]);
    await date(page,10,touch);
    await act(page,'move',touch);
    await submit(page,touch,'pass','retry',[true,true,true,true]);
    const finalTransfer=await draft(page), finalTransferReceipt=await receipt(page);
    await act(page,'guide',touch);
    assert.deepEqual(await draft(page),finalGuide,'case switch did not preserve guide draft');
    assert.deepEqual(await receipt(page),finalGuideReceipt,'case switch altered earlier receipt');
    await act(page,'reset',touch);
    assert.deepEqual(await draft(page),Array(6).fill(''),'reset did not clear guide draft');
    assert.deepEqual(await receipt(page),['idle','retry','','','',''],'reset erased first failure or retained stale score');
    await act(page,'transfer',touch);
    assert.deepEqual(await draft(page),finalTransfer,'guide reset polluted transfer draft');
    assert.deepEqual(await receipt(page),finalTransferReceipt,'guide reset polluted transfer result');
    assert.deepEqual(await sideEffects(page),journeyStart,'simulated calendar interacted with storage/audio/real navigation');
    assert.deepEqual(navigation,navigationStart,'simulated release navigated the application');
    const actions=await counts(page);
    if(touch)assert.ok(actions.canvasTouches>=24&&actions.keys===0);
    else assert.ok(actions.keys>=34&&actions.touches===0);
    const independent=touch?await oracle(page):null;
    return {mode:touch?'touch':'keyboard-noCanvas',actions,
      verified:['same-date wrong dependency','two valid guide plans','advertised date infeasible',
        'explicit move decision','independent readiness and frontier foils','two valid transfer dates','case isolation','first failure survives reset','no real side effects'],
      ...(independent?{independent}:{})};
  }finally{await context.close();}
}

(async()=>{
  const app=await serve();
  let browser;
  try{
    browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
    const errors=[], results=[];
    for(const touch of [true,false])results.push(await scenario(browser,app,touch,errors));
    assert.deepEqual(errors,[],'browser/runtime network errors');
    console.log(JSON.stringify({engine,version:browser.version(),built,results}));
  }finally{
    await browser?.close();
    await new Promise(yes=>app.server.close(yes));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
