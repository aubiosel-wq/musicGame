'use strict';
// M423: independent fictional ledger oracle, genuine Canvas and native keyboard.
// No participant is actually recruited, recorded, or studied.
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
const room = '/listening-experiment.html';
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
  const mark = window.m423qa = {touch:[], press:[], selectChanges:[], play:[], audio:[], storage:[], history:[], db:[], beacon:[]};
  if (noCanvas) {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(...a) {
      return this.id.startsWith('lat-') ? null : original.apply(this,a);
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
    if (e.isTrusted && id.startsWith('lat-')) mark.selectChanges.push([id,e.target.value]);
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
const stations = ['observe','plan','scope'];
// Authored facts are intentionally hardcoded, independent of production model imports.
const keys = { guide: [['o2','p3','s4']], transfer: [['o3','p2','s1']] };
const namesByDesk = [['o1','o2','o3','o4'],['p1','p2','p3','p4'],['s1','s2','s3','s4']];
const foils = Object.fromEntries(Object.entries(keys).map(([id,[correct]])=>[
  id,namesByDesk.flatMap((choices,i)=>choices.filter(x=>x!==correct[i]).map(instead=>({
    label:stations[i]+'-single-foil-'+instead,
    draft:correct.map((x,j)=>j===i?instead:x),
    rows:correct.map((_,j)=>j!==i)
  })))
]));
const factOracle = {
  guide: [
    ['g1','AB','AB','complete'], ['g2','AB','AB','complete'], ['g3','AB','AB','complete'],
    ['g4','AB',null,'interrupted'], ['g5','BA','BA','complete'], ['g6','BA','BA','complete'],
    ['g7','BA',null,'interrupted'], ['g8','BA',null,'absent'], ['g1-copy','AB',null,'duplicate']
  ],
  transfer: [
    ['t1','AB','AB','complete'], ['t2','AB','AB','complete'],
    ['t3','AB',null,'interrupted'], ['t4','AB',null,'interrupted'],
    ['t5','BA','BA','complete'], ['t6','BA','BA','complete'],
    ['t7','BA',null,'absent'], ['t8','BA',null,'absent']
  ]
};
const tallies = {
  guide: { assigned:{AB:4,BA:4}, completed:{AB:3,BA:2}, excluded:{interrupted:2,absent:1,duplicate:1} },
  transfer: { assigned:{AB:4,BA:4}, completed:{AB:2,BA:2}, excluded:{interrupted:2,absent:2,duplicate:0} }
};
const q = (p,id) => p.locator('#lat-'+id);
const annex = p => q(p,'annex');
const summary = p => annex(p).locator(':scope > summary');
const active = p => p.evaluate(() => document.activeElement?.id);
const fire = (loc,mode) => mode === 'touch' ? loc.tap() : loc.press('Enter');

async function prior(p) {
  return p.evaluate(()=>{
    const ids=['guide','transfer','title','question','canvas','sound','stop','seat-audition','meter',
      'measures','result','result-list','check','reset'];
    const room=Object.fromEntries(ids.map(id=>{
      const el=document.querySelector('#le-'+id);
      return [id,el?[el.textContent,el.value??null,!!el.disabled,el.getAttribute('aria-pressed'),Object.entries(el.dataset).sort()]:null];
    }));
    room.flags=[...document.querySelectorAll('#le-patch input')].map(e=>[e.id,e.checked]);
    room.seats=[...document.querySelectorAll('#le-seats select')].map(e=>[e.id,e.value]);
    room.labels=[...document.querySelectorAll('#le-bank select')].map(e=>[e.id,e.value]);
    return room;
  });
}
async function seedOriginalRoom(p) {
  const flag=p.locator('#le-flag-spacing');
  await flag.press('Space');
  for (const [i,v] of ['AB','BA','AB','BA'].entries()) await p.locator('#le-seat-'+(i+1)).selectOption(v);
  for (const [i,v] of ['confounded','absent','isolated'].entries()) await p.locator('#le-label-'+i).selectOption(v);
  await p.locator('#le-check').press('Enter');
  const snapshot=await prior(p);
  A.deepEqual(snapshot.flags.find(([id])=>id==='le-flag-spacing'),['le-flag-spacing',true]);
  A.deepEqual(snapshot.seats.map(([,order])=>order),['AB','BA','AB','BA']);
  A.equal(snapshot.result[4].find(pair=>pair[0]==='state')?.[1],'pass','original listening experiment was not seeded as passed');
  A.equal(snapshot.transfer[2],false,'old lesson transfer not unlocked');
  return snapshot;
}
async function ledger(p,id) {
  const table=q(p,'ledger'), rows=table.locator('tbody > tr');
  A.ok(await table.isVisible(),'the authored ledger must be visible and usable without Canvas');
  A.equal(await table.evaluate(e=>e.tagName),'TABLE','ledger must retain native table semantics');
  A.ok(await table.locator('thead th').count()>=3,'ledger columns need screen-reader headers');
  A.equal(await rows.locator('input,select,button,[contenteditable=true]').count(),0,
    'frozen historical ledger must not provide editors');
  const raw=await rows.evaluateAll(items=>items.map(tr=>[
    tr.dataset.id,tr.dataset.assigned,tr.dataset.completed||null,tr.dataset.state,tr.innerText.replace(/\s+/g,' ').trim()
  ]));
  A.deepEqual(raw.map(row=>row.slice(0,4)),factOracle[id],'authored order, completion or exclusion data changed');
  const byOrder={
    assigned:{AB:0,BA:0},completed:{AB:0,BA:0},excluded:{interrupted:0,absent:0,duplicate:0}
  };
  const reasons={g4:/提前退出|第一段\s*A/,g7:/中途断开|第一段\s*B/,
    g8:/未到/,'g1-copy':/重[传复]|重覆|重送/,t3:/第一段\s*A/,t4:/第一段\s*A/,t7:/未到/,t8:/未到/};
  for (const [row,assigned,complete,state,text] of raw) {
    A.ok(text.replace(/[\s→➜›>]/g,'').includes(assigned), 'marked original assignment cannot be visually hidden for '+row);
    A.ok(/[\p{Script=Han}]{2}/u.test(text), 'a visible status/reason is needed for '+row);
    if(reasons[row]) A.match(text,reasons[row],'visible incomplete/duplicate evidence lost in '+row);
    if(state!=='duplicate') byOrder.assigned[assigned]++;
    if(state==='complete') {
      A.equal(complete,assigned,'valid completion must carry its original order');
      byOrder.completed[complete]++;
    } else {
      A.equal(complete,null,'excluded pattern cannot substitute for completion');
      byOrder.excluded[state]++;
    }
  }
  A.deepEqual(byOrder,tallies[id], 'ledger tally incorporated a duplicated or excluded seat');
  return {rows:raw.length,...byOrder};
}
async function projectedFacts(p,id) {
  const cv=q(p,'canvas');
  return cv.evaluate(async(el,rows)=>{
    const {attritionRecordGeometry}=await import('/src/listening-attrition-game.js');
    const {width,height}=el.getBoundingClientRect(),ctx=el.getContext('2d');
    const observations=rows.map(([id,order,completedOrder,state])=>({id,seat:id.replace(/-copy$/,''),order,completedOrder,state}));
    const groups=attritionRecordGeometry(width,height,observations);
    const read=(x,y)=>{
      const raw=ctx.getImageData(Math.floor(el.width/width*x),Math.floor(el.height/height*y),1,1).data;
      return (raw[0]*.2126+raw[1]*.7152+raw[2]*.0722);
    };
    return {
      counts:[el.dataset.assignedAb,el.dataset.assignedBa,el.dataset.completedAb,el.dataset.completedBa].map(Number),
      groups:groups.map(g=>({order:g.order,lane:g.lane,records:g.seats.map(s=>({
        id:s.id,state:s.state,
        center:read(s.x,s.y), background:read(s.x+s.r*1.47,s.y),
        rim:Math.max(...[-.7,-.25,.25,.7].map(d=>read(s.x+s.r+d,s.y)))
      }))}))
    };
  },factOracle[id]).then(g=>{
    const tally=tallies[id];
    A.deepEqual(g.counts,[tally.assigned.AB,tally.assigned.BA,tally.completed.AB,tally.completed.BA]);
    A.deepEqual(g.groups.map(x=>x.order+'-'+x.lane),['AB-assigned','AB-completed','BA-assigned','BA-completed']);
    let solidCompletionMarks=0, assignedRims=0;
    for(const band of g.groups) {
      const assigned=band.lane==='assigned';
      const want=factOracle[id].filter(([,order,completed,state])=>assigned?
        order===band.order&&state!=='duplicate':completed===band.order).map(([id,,,state])=>[id,state]);
      A.deepEqual(band.records.map(({id,state})=>[id,state]),want,'projected cabinet must mirror distinct historical seats');
      for(const m of band.records){
        if(assigned){
          A.ok(m.rim>m.background+30,'assignment lacks actual projected ring: '+JSON.stringify(m));
          if(m.state==='complete') A.ok(m.center<m.rim-30,'planned and completed marks alike: '+JSON.stringify(m));
          assignedRims++;
        } else {
          A.ok(m.center>m.background+55,'completed row lacks actual solid mark: '+JSON.stringify(m));
          solidCompletionMarks++;
        }
      }
    }
    return {assignedRims,solidCompletionMarks,distinctNoninteractiveCabinets:true};
  });
}
async function audit(p) {
  const actual = await p.evaluate(() => {
    const {play,audio,storage,history,db,beacon} = window.m423qa;
    return {play,audio,storage,history,db,beacon,entries:[localStorage.length,sessionStorage.length]};
  });
  A.deepEqual(actual,{play:[],audio:[],storage:[],history:[],db:[],beacon:[],entries:[0,0]});
}
async function viewport(p,width) {
  // A real viewport resize can expose the new innerWidth one frame before
  // the width media query is painted. Check the settled browser rendering.
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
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
  return p.evaluate(() => ({ canvasTaps:m423qa.touch.filter(id=>id==='lat-canvas').length,
    enters:m423qa.press.filter(([id,key])=>id.startsWith('lat-')&&key==='Enter').length,
    tabs:m423qa.press.filter(([,key])=>key==='Tab').length,
    arrows:m423qa.press.filter(([id,key])=>id.startsWith('lat-')&&/^Arrow(?:Up|Down)$/.test(key)).length,
    trustedSelectIds:[...new Set(m423qa.selectChanges.map(([id])=>id))].sort() }));
}
async function fresh(browser,origin,obs,mode,allowMotion=false) {
  const context = await browser.newContext({viewport:{width:320,height:568},hasTouch:mode==='touch',
    forcedColors:mode==='forced'?'active':'none',reducedMotion:allowMotion?'no-preference':'reduce',serviceWorkers:'block'});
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
    await p.waitForFunction(()=>document.querySelectorAll('#le-seats select').length===4);
    return {p,context};
  } catch (e) { await context.close(); throw e; }
}
const cameras = p => annex(p).evaluate(e=>[e.dataset.arrival,e.dataset.station]);
const draft = p => q(p,'draft').evaluate((e,list)=>list.map(k=>
  e.querySelector('[data-lat-draft="'+k+'"]')?.dataset.choice||null),stations);
const outcome = p => q(p,'result').getAttribute('data-outcome');

async function empty(p) {
  A.deepEqual(await draft(p),blank);
  A.ok([null,'incomplete',''].includes(await outcome(p)),'blank has a graded state');
  A.ok(await q(p,'result').isHidden() || (await outcome(p))==='incomplete','blank state kept prior receipt visible');
  A.equal(await q(p,'result').locator('[data-lat-criterion]').count(),0,
    'incomplete draft must expose no grading rows');
}
async function geometry(p) {
  const c=q(p,'canvas');
  return c.evaluate(async el=>{
    // This API supplies geometry only. The oracle adds independent target
    // bounds/nonoverlap, then witnesses trusted dispatch and actual UI effects.
    const {attritionGeometry}=await import('/src/listening-attrition-game.js');
    const ids=[...document.querySelector('#lat-choice').options].map(o=>o.value).filter(Boolean);
    const {width,height}=el.getBoundingClientRect();
    const sz=[width,height];
    const box=attritionGeometry(...sz,document.querySelector('#lat-annex').dataset.arrival,ids);
    return {stations:box.stations,chips:box.chips,sz};
  });
}
const overlaps=(a,b)=>a.left < b.left+b.width && b.left < a.left+a.width &&
  a.top < b.top+b.height && b.top < a.top+a.height;
function verifyProjection(g) {
  const cells=[...g.stations,...g.chips];
  A.equal(g.stations.length,3);
  A.equal(g.chips.length,4);
  for (const t of cells) {
    A.ok(t.width>=44 && t.height>=44,'projected hit area below 44px '+JSON.stringify(t));
    A.ok(t.left>=-.01 && t.top>=-.01 && t.left+t.width<=g.sz[0]+.01 && t.top+t.height<=g.sz[1]+.01,
      'projected target extends outside Canvas: '+JSON.stringify({target:t,size:g.sz}));
    A.ok(!cells.some(other=>other!==t && overlaps(t,other)),'station/choice projection overlaps '+t.id);
  }
  return Math.min(...cells.flatMap(t=>[t.width,t.height]));
}
async function sizes(p,fallback) {
  const out=[];
  for (const width of [264,320,1366]) {
    await p.setViewportSize({width,height:568});
    await viewport(p,width);
    if(fallback) A.ok(await q(p,'canvas').isHidden(),'fallback rerendered Canvas at '+width);
    out.push({width,nativeMinimum:await fit(p),projectedMinimum:fallback?null:verifyProjection(await geometry(p))});
  }
  await p.setViewportSize({width:320,height:568});
  await viewport(p,320);
  return out;
}
async function target(p,group,id,wasSelected) {
  const c=q(p,'canvas');
  await c.scrollIntoViewIfNeeded();
  const g=await geometry(p), t=g[group].find(t=>t.id===id);
  A.ok(t,'missing projection '+group+'/'+id);
  verifyProjection(g);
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
      const before=await p.evaluate(()=>m423qa.selectChanges.length);
      await loc.focus();
      for(let i=0;i<Math.abs(next-current);i++) await p.keyboard.press(next>current?'ArrowDown':'ArrowUp');
      const changes=await p.evaluate(i=>m423qa.selectChanges.slice(i),before);
      A.deepEqual(changes.at(-1),['lat-'+id,value],'selection must be an actual trusted keyboard change');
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
    await p.waitForFunction(id=>document.querySelector('#lat-annex')?.dataset.arrival===id,station);
    A.deepEqual(await cameras(p),[station,station]);
    A.equal(await active(p),'lat-arrival','explicit Go must focus the arrival heading');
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
    A.ok([null,'incomplete',''].includes(await outcome(p)),'edit must invalidate any old receipt');
    A.ok(await q(p,'result').isHidden() || (await outcome(p))==='incomplete','stale receipt still visible after edit');
    A.equal(await q(p,'result').locator('[data-lat-criterion]').count(),0,'old receipt criteria stayed exposed after edit');
    if(mode==='touch') A.notEqual((await raster(q(p,'canvas'))).digest,before.digest,'write did not change the projected draft');
  }
}
async function grade(p,wanted,mode,verdict) {
  await fire(q(p,'check'),mode);
  A.equal(await outcome(p),wanted.every(Boolean)?'pass':'revise','receipt status disagrees with authored oracle');
  A.equal(await q(p,'result').getAttribute('data-verdict'),verdict,'wrong audit verdict');
  const rows = await q(p,'result').locator('[data-lat-criterion]').evaluateAll(nodes=>nodes.map(e=>
    [e.dataset.latCriterion,e.dataset.ok,e.textContent.trim()]));
  A.equal(rows.length,3,'complete receipt must present each independently graded criterion once');
  for(const [i,station] of stations.entries()) {
    const r=rows.find(e=>e[0]===station);
    A.ok(r,'criterion missing '+station);
    A.equal(r[1],String(wanted[i]),'wrong acceptance '+station);
    A.ok(/[\p{Script=Han}]{2}/u.test(r[2]),'criterion lacks actionable feedback '+station);
  }
}
async function coalescedClose(p) {
  // The detail really closes on a trusted tap. Reopen from the open-attribute
  // observer's microtask, before the queued native toggle event can run.
  // This deliberately witnesses a coalesced browser toggle, not a fake click.
  await annex(p).evaluate(root=>{
    const witness=window.closeOpenCoalesce={trustedClose:false,closed:false,reopened:false};
    root.querySelector('summary').addEventListener('click',e=>{
      witness.trustedClose=e.isTrusted && root.open;
    },{capture:true,once:true});
    const observer=new MutationObserver(records=>{
      if(root.open || !records.some(row=>row.attributeName==='open' && row.oldValue!==null))return;
      observer.disconnect();
      witness.closed=true;
      root.open=true;
      witness.reopened=root.open;
    });
    observer.observe(root,{attributes:true,attributeFilter:['open'],attributeOldValue:true});
  });
  await fire(summary(p),'touch');
  await p.waitForFunction(()=>window.closeOpenCoalesce?.reopened);
  const actual=await p.evaluate(()=>window.closeOpenCoalesce);
  A.deepEqual(actual,{trustedClose:true,closed:true,reopened:true});
  A.equal(await q(p,'result').locator('[data-lat-criterion]').count(),0,
    'a genuinely closed and microtask-reopened annex must not retain a stale audit receipt');
  return true;
}
async function chooseCase(p,id,mode) {
  await pickNative(p,'case',id,mode);
  A.equal(await q(p,'case').inputValue(),id);
}
async function author(p,plan,mode,{partial=false}={}) {
  for (const [i,station] of stations.entries()) {
    if((await draft(p))[i]===plan[i]) continue;
    await go(p,station,mode);
    A.equal(await q(p,'options').locator('[data-lat-option]').count(),4,'expected four competing choices at '+station);
    await write(p,station,plan[i],mode);
    if(partial&&i<2) {
      if(await q(p,'check').isEnabled()) await fire(q(p,'check'),mode);
      A.ok([null,'incomplete',''].includes(await outcome(p)),'partial input was graded');
      A.equal(await q(p,'result').locator('[data-lat-criterion]').count(),0,'partial submission exposed answer feedback');
    }
  }
}
async function exercise(p,id,mode,challenge) {
  const passVerdict='accepted';
  const accepted=[],rejected=[];
  for (const [i,plan] of keys[id].entries()) {
    await author(p,plan,mode,{partial:i===0});
    await grade(p,[true,true,true],mode,passVerdict);
    accepted.push([...plan]);
  }
  if(challenge) {
    for(const f of foils[id]) {
      await author(p,f.draft,mode);
      await grade(p,f.rows,mode,'revise');
      rejected.push({label:f.label,draft:f.draft,rows:f.rows});
    }
  }
  const saved=keys[id].at(-1);
  await author(p,saved,mode);
  await grade(p,[true,true,true],mode,passVerdict);
  return {accepted,rejected,saved,verdict:passVerdict};
}
async function tabReach(p,id) {
  let tabs=0;
  await summary(p).focus();
  while (await active(p)!=='lat-'+id && tabs<16) { await p.keyboard.press('Tab'); tabs++; }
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
    A.equal(await annex(p).count(),1,'missing M423 listening attrition annex');
    A.equal(await annex(p).getAttribute('open'),null,'optional annex opened by default');
    const cold=await prior(p);
    const old=await seedOriginalRoom(p);
    await viewport(p,320);
    await audit(p);
    await fire(summary(p),mode);
    const fallback=mode==='forced'||mode==='noCanvas';
    if(fallback) {
      await q(p,'fallback').waitFor({state:'visible'});
      A.ok(await q(p,'canvas').isHidden(),'renderer should not be required in fallback');
    } else {
      await q(p,'canvas').waitFor({state:'visible'});
      await p.waitForFunction(()=>document.querySelector('#lat-canvas')?.dataset.renderer==='perspective');
      A.ok(await q(p,'fallback').isHidden());
    }
    if (mode==='forced') A.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),true);
    if (mode!=='touch') await tabReach(p,'station');
    await empty(p);
    A.equal(await q(p,'case').inputValue(),'guide');
    const layout=await sizes(p,fallback);
    const min0=await fit(p);
    const guideFacts=await ledger(p,'guide');
    const guideProjection=fallback?null:await projectedFacts(p,'guide');
    const beforeCase=mode==='touch'?await raster(q(p,'canvas')):null;
    const guide=await exercise(p,'guide',mode,mode==='touch'||mode==='forced');
    A.deepEqual(await ledger(p,'guide'),guideFacts,'grading modified historical guide observations');
    await chooseCase(p,'transfer',mode);
    await empty(p);
    const min1=await fit(p);
    const transferFacts=await ledger(p,'transfer');
    const transferProjection=fallback?null:await projectedFacts(p,'transfer');
    if(beforeCase) {
      A.deepEqual(await cameras(p),['observe','observe'],'blank transfer should start at the same camera');
      A.notEqual((await raster(q(p,'canvas'))).digest,beforeCase.digest,
        'changing immutable ledger at the same blank audit station did not redraw the projection');
    }
    const transfer=await exercise(p,'transfer',mode,mode==='touch'||mode==='forced');
    A.deepEqual(await ledger(p,'transfer'),transferFacts,'grading modified historical transfer observations');
    await viewport(p,320);
    await fire(q(p,'reset'),mode);
    await empty(p);
    await chooseCase(p,'guide',mode);
    A.deepEqual(await draft(p),guide.saved,'reset of separate transfer erased guide work');
    A.equal(await q(p,'result').locator('[data-lat-criterion]').count(),0,'cross-case leaked an old receipt');
    await grade(p,[true,true,true],mode,'accepted');
    await fire(summary(p),mode);
    A.equal(await annex(p).getAttribute('open'),null);
    await fire(summary(p),mode);
    A.deepEqual(await draft(p),guide.saved,'close/reopen corrupted in-memory draft');
    A.equal(await q(p,'result').locator('[data-lat-criterion]').count(),0,'closed annex revived stale audit receipt');
    let observedCoalescedClose=false;
    if(mode==='touch') {
      await grade(p,[true,true,true],mode,'accepted');
      observedCoalescedClose=await coalescedClose(p);
      A.deepEqual(await draft(p),guide.saved,'coalesced reopen corrupted the saved draft');
    }
    await chooseCase(p,'transfer',mode);
    await empty(p);
    A.deepEqual(await prior(p),old,'attrition annex changed the original listening experiment');
    await audit(p);
    const events=await trace(p);
    if (mode==='touch') A.ok(events.canvasTaps>=18,'missing complete Canvas path');
    else {
      A.ok(events.enters>=10&&events.tabs>=1&&events.arrows>=12&&events.canvasTaps===0,'missing native keyboard path');
      A.deepEqual(events.trustedSelectIds,['lat-case','lat-choice','lat-station'],'keyboard did not reach all three native menus');
    }
    A.equal((await p.reload())?.status(),200);
    A.equal(await annex(p).getAttribute('open'),null);
    await fire(summary(p),mode);
    A.equal(await q(p,'case').inputValue(),'guide','reload persisted case choice');
    await empty(p);
    await chooseCase(p,'transfer',mode);
    await empty(p);
    A.deepEqual(await prior(p),cold,'reload did not restore old room cold baseline');
    await audit(p);
    return {mode,renderer:fallback?'native-fallback':'perspective',minimumHitArea:Math.min(min0,min1),events,
      guide,transfer,facts:{guide:guideFacts,transfer:transferFacts},projection:{guide:guideProjection,transfer:transferProjection},layout,observedCoalescedClose,independentCaseReset:true,coldReload:true,previousLessonUnchanged:true};
  } finally {await context.close();}
}

async function motionRun(browser,origin,obs) {
  const {p,context}=await fresh(browser,origin,obs,'keyboard',true);
  try {
    A.equal(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),false);
    await fire(summary(p),'keyboard');
    const a=annex(p), canvas=q(p,'canvas');
    await canvas.waitFor({state:'visible'});
    await p.waitForFunction(()=>document.querySelector('#lat-canvas')?.dataset.renderer==='perspective');
    await a.evaluate(root=>{
      const marks=window.travelMarks=[];
      const node=k=>document.querySelector('#lat-'+k);
      new MutationObserver(()=>marks.push({
        t:performance.now(),moving:root.dataset.traveling,arrival:root.dataset.arrival,
        destination:root.dataset.station,open:root.open,
        locked:node('go').disabled&&node('write').disabled&&node('check').disabled,
      })).observe(root,{attributes:true,attributeFilter:['data-traveling','data-arrival','data-station','open']});
    });
    await pickNative(p,'station','plan','keyboard');
    const before=await raster(canvas);
    await q(p,'go').press('Enter');
    await p.waitForFunction(()=>document.querySelector('#lat-annex')?.dataset.arrival==='plan');
    A.equal(await active(p),'lat-arrival');
    A.notEqual((await raster(canvas)).digest,before.digest,'normal motion did not move the projected marker');
    const first=await p.evaluate(()=>travelMarks);
    const start=first.find(row=>row.moving==='true'&&row.arrival==='observe'&&row.destination==='plan');
    const finish=first.find(row=>row.moving==='false'&&row.arrival==='plan');
    A.ok(start?.locked && finish && finish.t>start.t,'expected distinct guarded motion and arrival: '+JSON.stringify(first));
    A.deepEqual(await draft(p),blank);
    // Cancel with trusted keyboard input while walking in the other direction;
    // arrival must remain at the plan station and focus must not be stolen when it reopens.
    await pickNative(p,'station','scope','keyboard');
    await q(p,'go').press('Enter');
    await summary(p).press('Enter');
    await p.waitForFunction(()=>{
      const root=document.querySelector('#lat-annex');
      return !root?.open && root?.dataset.traveling==='false';
    });
    await fire(summary(p),'keyboard');
    A.deepEqual(await cameras(p),['plan','plan'],'canceled journey leaked its destination');
    A.notEqual(await active(p),'lat-arrival','cancel/reopen focused a phantom arrival');
    await empty(p);
    const canceled=await p.evaluate(()=>travelMarks);
    A.ok(canceled.some(row=>row.moving==='true'&&row.destination==='scope') &&
      !canceled.some(row=>row.arrival==='scope'),'collapse did not cancel the active trip: '+JSON.stringify(canceled));
    await audit(p);
    return {actualMotion:true,lockedDuringTravel:true,collapseCanceledArrival:true,observedTravelMs:Math.round(finish.t-start.t)};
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
    const motion=await motionRun(browser,local.origin,obs);
    A.deepEqual(obs,{errors:[],http:[],external:[],media:[],methods:[]});
    console.log(JSON.stringify({engine,version:browser.version(),serve:process.env.QA_STATIC_DIR?'static':'source',
      viewport:[320,568],motion,variants,observed:obs,storageAccess:0,mediaAttempts:0,humanParticipantOrCausalInferenceVerified:false}));
  } finally {
    await browser?.close();
    if(local?.server.listening) await new Promise((yes,no)=>local.server.close(e=>e?no(e):yes()));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
