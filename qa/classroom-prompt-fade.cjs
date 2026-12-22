'use strict';
// M421: independent lesson oracle, genuine Canvas touch and native keyboard.
// The records are fictional; this is not proof of teaching or learner outcomes.
const A = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const Type = { chromium, webkit }[engine];
A.ok(Type, 'Set QA_BROWSER=chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const repository = path.resolve(__dirname, '..');
const room = '/classroom-evidence-lab.html';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json'
};
async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || process.env.QA_APP_ROOT || repository);
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/favicon.ico') return res.writeHead(204).end();
      if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
      const target = await realpath(path.resolve(root, '.' + pathname));
      if (!target.startsWith(root + path.sep)) return res.writeHead(404).end();
      const bytes = await readFile(target);
      res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream',
        'Content-Length': bytes.length, 'Cache-Control': 'no-store' }).end(req.method === 'HEAD' ? undefined : bytes);
    } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
  });
  await new Promise((yes, no) => server.once('error', no).listen(port, '127.0.0.1', yes));
  return { server, root, origin: 'http://127.0.0.1:' + server.address().port };
}
function probe(noCanvas) {
  const mark = window.m421qa = {touch:[], press:[], selectChanges:[], play:[], audio:[], storage:[], history:[], db:[], beacon:[]};
  if (noCanvas) {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(...a) {
      return this.id.startsWith('cpf-') ? null : original.apply(this,a);
    };
  }
  const nameOf = e => e.target.closest('[id]')?.id || '';
  document.addEventListener('touchstart',e => {
    if (e.isTrusted) mark.touch.push(nameOf(e));
  },{capture:true,passive:true});
  document.addEventListener('keydown',e => {
    if (e.isTrusted) mark.press.push([nameOf(e), e.key]);
  },true);
  document.addEventListener('change',e=>{
    const id=nameOf(e);
    if (e.isTrusted && id.startsWith('cpf-')) mark.selectChanges.push([id,e.target.value]);
  },true);
  document.addEventListener('play',e => mark.play.push(nameOf(e)),true);
  for (const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext','Audio']) {
    const C = window[name];
    if (typeof C === 'function') window[name] = new Proxy(C, {construct(target,args,newTarget) {
      mark.audio.push(name);
      return Reflect.construct(target,args,newTarget);
    }});
  }
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function(...args) { mark.play.push('call'); return play.apply(this,args); };
  for (const name of ['getItem','setItem','removeItem','clear']) {
    const method = Storage.prototype[name];
    Storage.prototype[name] = function(...args) { mark.storage.push(name); return method.apply(this,args); };
  }
  for (const name of ['pushState','replaceState']) {
    const method = History.prototype[name];
    History.prototype[name] = function(...args) { mark.history.push(name); return method.apply(this,args); };
  }
  for (const name of ['open','deleteDatabase']) {
    const method = IDBFactory.prototype[name];
    IDBFactory.prototype[name] = function(...args) { mark.db.push(name); return method.apply(this,args); };
  }
  const sendBeacon = Navigator.prototype.sendBeacon;
  if (sendBeacon) Navigator.prototype.sendBeacon = function(...args) {
    mark.beacon.push(String(args[0])); return sendBeacon.apply(this,args);
  };
}
const blank = [null,null,null];
const stations = ['observe','test','scope'];
// Frozen authored answer oracle, independent of imports of the lesson code.
// Guide o1: practiced material; o2: matched new passage but prompted;
//       o3: fresh matched and unprompted; o4: unprompted with changed goal.
// Transfer o2: fresh matched and unprompted but boundary missed, so a positive
// overall label from any of its three alternatives cannot erase that miss.
const keys = {
  guide: ['o3','t2','s4'],
  transfer: ['o2','t4','s1'],
};
const foilKeys = [['o1','o2','o3','o4'],['t1','t2','t3','t4'],['s1','s2','s3','s4']];
const q = (p,id) => p.locator('#cpf-'+id);
const annex = p => q(p,'annex');
const summary = p => annex(p).locator(':scope > summary');
const active = p => p.evaluate(() => document.activeElement?.id);
const fire = (loc,mode) => mode === 'touch' ? loc.tap() : loc.press('Enter');

async function prior(p) {
  return p.evaluate(() => Object.fromEntries(
    ['arrival','observe-panel','coach-panel','check-panel','draft','result','audio-status','status','station','evidence','exercise']
      .map(k => {
        const e = document.getElementById('cel-'+k);
        return [k,e ? [e.textContent,e.value,e.checked,e.disabled,e.hidden,Object.entries(e.dataset).sort()] : null];
      })));
}
async function audit(p) {
  const actual = await p.evaluate(() => {
    const {play,audio,storage,history,db,beacon} = window.m421qa;
    return {play,audio,storage,history,db,beacon,entries:[localStorage.length,sessionStorage.length]};
  });
  A.deepEqual(actual,{play:[],audio:[],storage:[],history:[],db:[],beacon:[],entries:[0,0]});
}
async function viewport(p,width) {
  A.deepEqual(await p.evaluate(() => [innerWidth,innerHeight,document.documentElement.scrollWidth]),[width,568,width],
    'the original room plus annex must not overflow horizontally');
}
async function fit(p) {
  const hitbox = await annex(p).evaluate(el => [...el.querySelectorAll('summary,button,select')]
    .filter(node => node.getClientRects().length).map(node => {
      const {width,height} = node.getBoundingClientRect();
      return [node.id||node.textContent.trim().slice(0,18),width,height];
    }));
  A.ok(hitbox.length >= 7,'expected visible native controls');
  for (const entry of hitbox) A.ok(entry[1]>=43.99 && entry[2]>=43.99,'undersized target '+entry.join(' '));
  return Math.min(...hitbox.flatMap(e=>e.slice(1)));
}
async function raster(canvas) {
  return canvas.evaluate(el => {
    const ctx=el.getContext('2d'), bytes=ctx.getImageData(0,0,el.width,el.height).data;
    let digest=2166136261;
    for (const b of bytes) digest=Math.imul(digest^b,16777619);
    const representative=bytes[(4*(Math.floor(el.height/2)*el.width+Math.floor(el.width/2)))+3];
    return {digest:digest>>>0,opaque:representative};
  });
}
async function trace(p) {
  return p.evaluate(() => ({ canvasTaps:m421qa.touch.filter(id=>id==='cpf-canvas').length,
    enters:m421qa.press.filter(([id,key])=>id.startsWith('cpf-')&&key==='Enter').length,
    tabs:m421qa.press.filter(([,key])=>key==='Tab').length,
    arrows:m421qa.press.filter(([id,key])=>id.startsWith('cpf-')&&/^Arrow(?:Up|Down)$/.test(key)).length,
    trustedSelectIds:[...new Set(m421qa.selectChanges.map(([id])=>id))].sort() }));
}
async function fresh(browser,origin,obs,mode) {
  const context = await browser.newContext({viewport:{width:320,height:568},hasTouch:mode==='touch',
    forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const p = await context.newPage();
    p.setDefaultTimeout(6500);
    p.on('pageerror',e=>obs.errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')obs.errors.push(m.text());});
    p.on('response',r=>{if(r.status()>=400)obs.http.push([r.status(),r.url()]);});
    await context.route('**/*',r=>{
      const req=r.request(), target=new URL(req.url());
      const media=req.resourceType()==='media'||/\.(?:flac|wav|mp3|ogg|m4a|mp4|webm|opus)$/i.test(target.pathname);
      if (media) obs.media.push(req.url());
      if (target.origin!==origin) obs.external.push([req.method(),req.url()]);
      if (!['GET','HEAD'].includes(req.method())) obs.methods.push([req.method(),req.url()]);
      return target.origin===origin && ['GET','HEAD'].includes(req.method()) ? r.continue() : r.abort();
    });
    await p.addInitScript(probe,mode==='noCanvas');
    A.equal((await p.goto(origin+room))?.status(),200);
    await p.waitForFunction(()=>document.querySelector('#cel-station')?.options.length > 0);
    return {p,context};
  } catch (e) { await context.close(); throw e; }
}
const cameras = p => annex(p).evaluate(e=>[e.dataset.arrival,e.dataset.station]);
const draft = p => q(p,'draft').evaluate((e,list)=>list.map(k=>
  e.querySelector('[data-cpf-slot="'+k+'"]')?.dataset.choice||null),stations);
const outcome = p => q(p,'result').getAttribute('data-outcome');

async function empty(p) {
  A.deepEqual(await draft(p),blank);
  A.equal(await outcome(p),null);
  A.ok(await q(p,'result').isHidden(),'blank state must hide the prior receipt');
  A.equal(await q(p,'result').locator('[data-cpf-criterion]').count(),0,
    'incomplete draft must expose no grading rows');
}
async function geometry(p) {
  const c=q(p,'canvas');
  return c.evaluate(async el=>{
    // This API supplies geometry only. The oracle adds independent target
    // bounds/nonoverlap, then witnesses trusted dispatch and actual UI effects.
    const {promptFadeGeometry}=await import('/src/classroom-prompt-fade-game.js');
    const ids=[...document.querySelector('#cpf-choice').options].map(o=>o.value).filter(Boolean);
    const {width,height}=el.getBoundingClientRect();
    const sz=[width,height];
    const box=promptFadeGeometry(...sz,document.querySelector('#cpf-annex').dataset.arrival,ids);
    return {stations:box.stations,chips:box.chips,sz};
  });
}
async function target(p,group,id,wasSelected) {
  const c=q(p,'canvas');
  await c.scrollIntoViewIfNeeded();
  const g=await geometry(p), t=g[group].find(t=>t.id===id);
  A.ok(t,'missing projection '+group+'/'+id);
  A.ok(t.width>=44 && t.height>=44,'projected hit area below 44px '+JSON.stringify(t));
  A.ok(t.x>=22 && t.x<=g.sz[0]-22 && t.y>=22 && t.y<=g.sz[1]-22,'invalid projected center');
  const overlaps=(a,b)=>a.left < b.left+b.width && b.left < a.left+a.width &&
    a.top < b.top+b.height && b.top < a.top+a.height;
  A.ok(![...g.stations,...g.chips].some(other=>other!==t&&overlaps(t,other)),
    'station/choice projection overlaps '+id);
  const before=await raster(c), events=await trace(p);
  A.equal(before.opaque,255,'Canvas central witness is not drawn');
  await c.tap({position:{x:t.x,y:t.y}});
  A.equal((await trace(p)).canvasTaps,events.canvasTaps+1,'tap must be actual trusted touch');
  if (!wasSelected) A.notEqual((await raster(c)).digest,before.digest,'preselect did not redraw actual Canvas');
}
async function pickNative(p,id,value,mode) {
  const loc=q(p,id);
  if (mode==='touch') {
    await loc.selectOption(value);
  } else {
    const {current,next}=await loc.evaluate((e,wanted)=>({
      current:e.selectedIndex,next:[...e.options].findIndex(o=>o.value===wanted)
    }),value);
    A.ok(current>=0 && next>=0,'native select is missing option '+id+'/'+value);
    if(current!==next) {
      const before=await p.evaluate(()=>m421qa.selectChanges.length);
      await loc.focus();
      for(let i=0;i<Math.abs(next-current);i++) await p.keyboard.press(next>current?'ArrowDown':'ArrowUp');
      const changes=await p.evaluate(i=>m421qa.selectChanges.slice(i),before);
      A.deepEqual(changes.at(-1),['cpf-'+id,value],'selection must be an actual trusted keyboard change');
    }
  }
  A.equal(await loc.inputValue(),value);
}
async function go(p,station,mode) {
  const start=await cameras(p), old=await draft(p), result=await outcome(p);
  if (mode==='touch') await target(p,'stations',station,start[1]===station);
  else await pickNative(p,'station',station,mode);
  A.equal(await q(p,'station').inputValue(),station);
  A.deepEqual(await cameras(p),[start[0],station],'preselect may not advance arrival');
  A.deepEqual(await draft(p),old,'preselect may not write');
  A.equal(await outcome(p),result,'preselect may not grade');
  const priorPixels=mode==='touch' ? await raster(q(p,'canvas')) : null;
  // Already-arrived station may disable navigation rather than refocus.
  if(start[0]!==station || await q(p,'go').isEnabled()) {
    await fire(q(p,'go'),mode);
    A.deepEqual(await cameras(p),[station,station]);
    A.equal(await active(p),'cpf-arrival','explicit Go must focus the arrival heading');
  }
  A.deepEqual(await draft(p),old,'travel may not write');
  A.equal(await outcome(p),result,'travel may not grade');
  if (mode==='touch' && start[0]!==station) {
    A.notEqual((await raster(q(p,'canvas'))).digest,priorPixels.digest,'arrival did not change camera projection');
  }
}
async function write(p,station,value,mode) {
  const old=await draft(p), expected=[...old], index=stations.indexOf(station), result=await outcome(p);
  const camera=await cameras(p);
  A.equal(camera[0],station,'test attempted to write at the wrong station');
  if(mode==='touch') await target(p,'chips',value,(await q(p,'choice').inputValue())===value);
  else await pickNative(p,'choice',value,mode);
  A.equal(await q(p,'choice').inputValue(),value,'selected chip points to wrong authored option');
  A.deepEqual(await draft(p),old,'option preselect may not write');
  A.equal(await outcome(p),result,'option preselect may not grade');
  A.deepEqual(await cameras(p),camera,'option preselect may not advance camera');
  const before=mode==='touch'?await raster(q(p,'canvas')):null;
  await fire(q(p,'write'),mode);
  expected[index]=value;
  A.deepEqual(await draft(p),expected,'explicit write should change only the slot under current arrival');
  if (old[index]!==value) {
    A.equal(await outcome(p),null,'edit must invalidate any old receipt');
    A.ok(await q(p,'result').isHidden(),'stale receipt still visible after edit');
    A.equal(await q(p,'result').locator('[data-cpf-criterion]').count(),0,'old receipt criteria stayed exposed after edit');
    if(mode==='touch') A.notEqual((await raster(q(p,'canvas'))).digest,before.digest,'write did not change the projected draft');
  }
}
async function grade(p,wanted,mode) {
  await fire(q(p,'check'),mode);
  A.equal(await outcome(p),wanted.every(Boolean)?'pass':'revise','receipt status disagrees with authored oracle');
  const rows = await q(p,'result').locator('[data-cpf-criterion]').evaluateAll(nodes=>nodes.map(e=>
    [e.dataset.cpfCriterion,e.dataset.ok,e.textContent.trim()]));
  A.equal(rows.length,3,'complete receipt must present each independently graded criterion once');
  for(const [i,station] of stations.entries()) {
    const r=rows.find(e=>e[0]===station);
    A.ok(r,'criterion missing '+station);
    A.equal(r[1],String(wanted[i]),'wrong acceptance '+station);
    A.ok(/[\p{Script=Han}]{2}/u.test(r[2]),'criterion lacks actionable feedback '+station);
  }
}
async function chooseCase(p,id,mode) {
  await pickNative(p,'case',id,mode);
  A.equal(await q(p,'case').inputValue(),id);
}
async function exercise(p,id,mode,foils) {
  const answers=keys[id], scores=[];
  for (const [i,station] of stations.entries()) {
    await go(p,station,mode);
    A.equal(await q(p,'options').locator('[data-cpf-option]').count(),4,'expected four competing choices');
    await write(p,station,answers[i],mode);
    if(i<2) {
      if (await q(p,'check').isEnabled()) await fire(q(p,'check'),mode);
      A.equal(await outcome(p),'incomplete');
      A.equal(await q(p,'result').locator('[data-cpf-criterion]').count(),0,'partial submission exposed answer feedback');
    }
  }
  await grade(p,[true,true,true],mode);
  if (foils) {
    for (const [i,station] of stations.entries()) {
      await go(p,station,mode);
      for(const foil of foilKeys[i].filter(x=>x!==answers[i])) {
        await write(p,station,foil,mode);
        await grade(p,stations.map(k=>k!==station),mode);
        scores.push([station,foil]);
      }
      await write(p,station,answers[i],mode);
      await grade(p,[true,true,true],mode);
    }
  }
  return {correct:[...answers],rejectedInIsolation:scores};
}
async function tabReach(p,id) {
  let tabs=0;
  await summary(p).focus();
  while (await active(p)!=='cpf-'+id && tabs<16) { await p.keyboard.press('Tab'); tabs++; }
  A.ok(tabs>=1 && tabs<16,'true Tab traversal never reached '+id);
  const ring=await q(p,id).evaluate(e=>{
    const s=getComputedStyle(e);
    return [e===document.activeElement,e.matches(':focus-visible'),s.outlineStyle,parseFloat(s.outlineWidth)];
  });
  A.ok(ring[0]&&ring[1]&&ring[2]!=='none'&&ring[3]>=2,'missing visible native keyboard focus '+JSON.stringify(ring));
  return tabs;
}
async function one(browser,origin,obs,mode) {
  const {p,context}=await fresh(browser,origin,obs,mode);
  try {
    A.equal(await annex(p).count(),1,'missing M421 classroom-prompt annex');
      A.equal(await annex(p).getAttribute('open'),null,'optional annex opened by default');
    const old=await prior(p);
    await viewport(p,320);
    await audit(p);
    await fire(summary(p),mode);
    const fallback=mode==='forced'||mode==='noCanvas';
    if(fallback) {
      await q(p,'fallback').waitFor({state:'visible'});
      A.ok(await q(p,'canvas').isHidden(),'renderer should not be required in fallback');
    } else {
      await q(p,'canvas').waitFor({state:'visible'});
      await p.waitForFunction(()=>document.querySelector('#cpf-canvas')?.dataset.renderer==='perspective');
      A.ok(await q(p,'fallback').isHidden());
    }
    if (mode==='forced') A.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),true);
    if (mode!=='touch') await tabReach(p,'station');
    await empty(p);
    A.equal(await q(p,'case').inputValue(),'guide');
    const min0=await fit(p);
    const guide=await exercise(p,'guide',mode,mode==='touch'||mode==='forced');
    await chooseCase(p,'transfer',mode);
    await empty(p);
    const min1=await fit(p);
    const transfer=await exercise(p,'transfer',mode,mode==='touch'||mode==='forced');
    await viewport(p,320);
    await fire(q(p,'reset'),mode);
    await empty(p);
    await chooseCase(p,'guide',mode);
    A.deepEqual(await draft(p),keys.guide,'reset of separate transfer erased guide work');
    await grade(p,[true,true,true],mode);
    await chooseCase(p,'transfer',mode);
    await empty(p);
    A.deepEqual(await prior(p),old,'new room leaked into the old evidence exercise');
    await audit(p);
    const events=await trace(p);
    if (mode==='touch') A.ok(events.canvasTaps>=36,'missing complete Canvas path');
    else {
      A.ok(events.enters>=10&&events.tabs>=1&&events.arrows>=12&&events.canvasTaps===0,'missing native keyboard path');
      A.deepEqual(events.trustedSelectIds,['cpf-case','cpf-choice','cpf-station'],'keyboard did not reach all three native menus');
    }
    A.equal((await p.reload())?.status(),200);
    A.equal(await annex(p).getAttribute('open'),null);
    await fire(summary(p),mode);
    A.equal(await q(p,'case').inputValue(),'guide','reload persisted case choice');
    await empty(p);
    await chooseCase(p,'transfer',mode);
    await empty(p);
    A.deepEqual(await prior(p),old,'reload changed original room');
    await audit(p);
    return {mode,renderer:fallback?'native-fallback':'perspective',minimumHitArea:Math.min(min0,min1),events,
      guide,transfer,independentCaseReset:true,coldReload:true,previousLessonUnchanged:true};
  } finally {await context.close();}
}

(async()=>{
  let browser,local;
  try {
    local=await host();
    browser=await Type.launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
      args:engine==='chromium'?['--disable-dev-shm-usage']:[]});
    const obs={errors:[],http:[],external:[],media:[],methods:[]};
    const variants=[];
    for(const mode of ['touch','keyboard','forced','noCanvas']) variants.push(await one(browser,local.origin,obs,mode));
    A.deepEqual(obs,{errors:[],http:[],external:[],media:[],methods:[]});
    console.log(JSON.stringify({engine,version:browser.version(),serve:process.env.QA_STATIC_DIR?'static':'source',
      viewport:[320,568],variants,observed:obs,storageAccess:0,mediaAttempts:0,physicalOrTeachingOutcomeVerified:false}));
  } finally {
    await browser?.close();
    if(local?.server.listening) await new Promise((yes,no)=>local.server.close(e=>e?no(e):yes()));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
