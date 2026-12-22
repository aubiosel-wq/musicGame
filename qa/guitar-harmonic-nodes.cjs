'use strict';
// M424 independent authored natural harmonic oracle, native inputs and actual
// Web Audio graphs. An ideal-string lesson is not hardware or player validation.
const A = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || process.env.QA_ENGINE || 'chromium';
const Type = { chromium, webkit }[engine];
A.ok(Type, 'Set QA_BROWSER=chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const repository = path.resolve(__dirname, '..');
const room = '/guitar-sustain-atelier.html';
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
  const mark = window.m424qa = {touch:[], press:[], selectChanges:[], play:[], audio:[], rows:[], storage:[], history:[], db:[], beacon:[]};
  if (noCanvas) {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(...a) {
      return this.id.startsWith('ghn-') ? null : original.apply(this,a);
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
    if (e.isTrusted && id.startsWith('ghn-')) mark.selectChanges.push([id,e.target.value]);
  },true);
  document.addEventListener('play',e => mark.play.push(nameOf(e)),true);
  const seen = new Set(), gains=new WeakMap();
  for (const key of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext']) {
    const ctor = window[key];
    if (typeof ctor !== 'function') continue;
    if (!seen.has(ctor.prototype) && typeof ctor.prototype.createOscillator === 'function') {
      seen.add(ctor.prototype);
      const makeGain=ctor.prototype.createGain;
      Object.defineProperty(ctor.prototype,'createGain',{configurable:true,writable:true,value:function(...args){
        const context=this,node=makeGain.apply(context,args),param=node.gain,record={cancels:[],sets:[],disconnects:[]};
        gains.set(node,record);
        const end=node.disconnect.bind(node),set=param.setValueAtTime.bind(param),cancel=param.cancelScheduledValues.bind(param);
        node.disconnect=(...a)=>{const result=end(...a);record.disconnects.push(context.currentTime);return result;};
        param.setValueAtTime=(v,t)=>{const result=set(v,t);record.sets.push([v,t]);return result;};
        param.cancelScheduledValues=(t)=>{const result=cancel(t);record.cancels.push(t);return result;};
        return node;
      }});
      const factory = ctor.prototype.createOscillator;
      Object.defineProperty(ctor.prototype, 'createOscillator', { configurable: true, writable: true,
        value: function (...args) {
          const context = this, osc = factory.apply(context, args), freq = osc.frequency;
          const start = osc.start.bind(osc), stop = osc.stop.bind(osc), disconnect = osc.disconnect.bind(osc), schedule = freq.setValueAtTime.bind(freq);
          mark.audioClock = () => context.currentTime;
          const set = [];
          const connections = []; let gain=null; const connect = osc.connect.bind(osc);
          osc.connect = (...args) => { const v = connect(...args); connections.push(context.currentTime);gain=gains.get(args[0])??null;return v; };
          freq.setValueAtTime = (v, t) => { set.push([v, t]); return schedule(v, t); };
          let row;
          osc.addEventListener('ended', () => { if (row) { row.ended = true; row.endTime = context.currentTime; } });
          osc.start = (when = 0) => {
            const result = start(when);
            const scheduledFrequency = set.filter(pair => pair[1] <= when + 1e-9).at(-1)?.[0] ?? freq.value;
            row = { hz: scheduledFrequency, start: when, stops: [], currentTime: context.currentTime,
              contextState: context.state, ended: false, endTime: null, disconnects: [], connections,gain };
            mark.rows.push(row);
            return result;
          };
          osc.stop = (when = 0) => {
            const result = stop(when);
            if (row) row.stops.push({ when, at: context.currentTime });
            return result;
          };
          osc.disconnect = (...args) => {
            const result = disconnect(...args);
            if (row) row.disconnects.push(context.currentTime);
            return result;
          };
          return osc;
        } });
    }
    window[key] = new Proxy(ctor, { construct(target, args, newTarget) {
      const value = Reflect.construct(target, args, newTarget);
      mark.audio.push(key);
      return value;
    } });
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
const q=(p,id)=>p.locator('#ghn-'+id);
const annex=p=>q(p,'annex'), summary=p=>annex(p).locator(':scope > summary');
const active=p=>p.evaluate(()=>document.activeElement?.id);
const fire=(loc,mode)=>mode==='touch'?loc.tap():loc.press('Enter');
const blank=[null,null,null], stations=['string','node','pitch'];
const frequencies=midi=>440*2**((midi-69)/12);
const targetCases={
  guide:{string:'g3',midi:55,multiple:3,pitch:'d5',nodes:['one-third','two-thirds'],wrongPitch:'d4'},
  transfer:{string:'a2',midi:45,multiple:4,pitch:'a4',nodes:['one-quarter','three-quarters'],wrongPitch:'a3'}
};
const fractions={'one-quarter':.25,'one-third':1/3,'one-half':.5,'two-thirds':2/3,'three-quarters':.75};
const expectedSpan=(50400-2400)/48000;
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
  return p.evaluate(() => ({ canvasTaps:m424qa.touch.filter(id=>id==='ghn-canvas').length,
    enters:m424qa.press.filter(([id,key])=>id.startsWith('ghn-')&&key==='Enter').length,
    tabs:m424qa.press.filter(([,key])=>key==='Tab').length,
    arrows:m424qa.press.filter(([id,key])=>id.startsWith('ghn-')&&/^Arrow(?:Up|Down)$/.test(key)).length,
    trustedSelectIds:[...new Set(m424qa.selectChanges.map(([id])=>id))].sort() }));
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
    await p.waitForFunction(()=>document.querySelector('#gsa-note')?.options.length===4);
    return {p,context};
  } catch (e) { await context.close(); throw e; }
}
const cameras = p => annex(p).evaluate(e=>[e.dataset.arrival,e.dataset.station]);
const draft=p=>q(p,'draft').locator(':scope > li[data-value]').evaluateAll(xs=>xs.map(x=>x.dataset.value||null));
const outcome=p=>q(p,'result').getAttribute('data-outcome');
const rowsOf=p=>q(p,'result').locator('[data-ghn-criterion]');
async function empty(p) {
  A.deepEqual(await draft(p),blank);
  A.equal(await rowsOf(p).count(),0,'blank draft must not have a receipt');
  A.ok(await q(p,'play').isDisabled(),'unset string and node must not permit listening');
}
async function geometry(p) {
  const c=q(p,'canvas');
  return c.evaluate(async el=>{
    // This API supplies geometry only. The oracle adds independent target
    // bounds/nonoverlap, then witnesses trusted dispatch and actual UI effects.
    const {harmonicNodeGeometry}=await import('/src/guitar-harmonic-nodes-game.js');
    const ids=[...document.querySelector('#ghn-choice').options].map(o=>o.value).filter(Boolean);
    const {width,height}=el.getBoundingClientRect();
    const sz=[width,height];
    const box=harmonicNodeGeometry(...sz,document.querySelector('#ghn-annex').dataset.arrival,ids);
    return {stations:box.stations,chips:box.chips,sz};
  });
}
const overlaps=(a,b)=>a.left < b.left+b.width && b.left < a.left+a.width &&
  a.top < b.top+b.height && b.top < a.top+a.height;
function verifyProjection(g) {
  const cells=[...g.stations,...g.chips];
  A.equal(g.stations.length,3);
  A.ok(g.chips.length>=4&&g.chips.length<=6,'unexpected set of station options');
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
      const before=await p.evaluate(()=>m424qa.selectChanges.length);
      await loc.focus();
      for(let i=0;i<Math.abs(next-current);i++) await p.keyboard.press(next>current?'ArrowDown':'ArrowUp');
      const changes=await p.evaluate(i=>m424qa.selectChanges.slice(i),before);
      A.deepEqual(changes.at(-1),['ghn-'+id,value],'selection must be an actual trusted keyboard change');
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
    await p.waitForFunction(id=>document.querySelector('#ghn-annex')?.dataset.arrival===id,station);
    A.deepEqual(await cameras(p),[station,station]);
    A.equal(await active(p),'ghn-arrival','explicit Go must focus the arrival heading');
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
    A.equal(await rowsOf(p).count(),0,'old receipt criteria stayed exposed after edit');
    if(mode==='touch') A.notEqual((await raster(q(p,'canvas'))).digest,before.digest,'write did not change the projected draft');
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
  A.equal(await rowsOf(p).count(),0,
    'a genuinely closed and microtask-reopened annex must not retain a stale harmonic receipt');
  return true;
}
async function chooseCase(p,id,mode) {
  await pickNative(p,'case',id,mode);
  A.equal(await q(p,'case').inputValue(),id);
}
async function tabReach(p,id) {
  let tabs=0;
  await summary(p).focus();
  while (await active(p)!=='ghn-'+id && tabs<16) { await p.keyboard.press('Tab'); tabs++; }
  A.ok(tabs>=1 && tabs<16,'true Tab traversal never reached '+id);
  const ring=await q(p,id).evaluate(e=>{
    const s=getComputedStyle(e);
    return [e===document.activeElement,e.matches(':focus-visible'),s.outlineStyle,parseFloat(s.outlineWidth)];
  });
  A.ok(ring[0]&&ring[1]&&ring[2]!=='none'&&ring[3]>=2,'missing visible native keyboard focus '+JSON.stringify(ring));
  return tabs;
}

async function prior(p) {
  return p.evaluate(()=>{
    const root=document;
    const keys=['note','tool','string','fret','release','rows','trace','trace-status','result','feedback','audio','transfer'];
    return keys.map(k=>{
      const node=root.getElementById('gsa-'+k);
      return node&&[k,node.value??null,node.textContent,node.disabled??null,node.getAttribute('aria-pressed'),Object.entries(node.dataset).sort()];
    });
  });
}
async function seedOriginal(p) {
  await p.locator('#gsa-note').selectOption('0');
  await p.locator('#gsa-string').selectOption('5');
  await p.locator('#gsa-fret').selectOption('3');
  await p.locator('#gsa-commit-position').press('Enter');
  A.equal(await p.locator('#gsa-rows [data-note="0"]').getAttribute('data-string'),'5','old room draft seed did not persist');
  await p.locator('#gsa-trace').press('Enter');
  return prior(p);
}
async function noElse(p) {
  const traces=await p.evaluate(()=>{
    const {play,storage,history,db,beacon}=m424qa;
    return {play,storage,history,db,beacon,entries:[localStorage.length,sessionStorage.length]};
  });
  A.deepEqual(traces,{play:[],storage:[],history:[],db:[],beacon:[],entries:[0,0]});
}
const audio=p=>p.evaluate(()=>({contexts:[...m424qa.audio],rows:JSON.parse(JSON.stringify(m424qa.rows)),now:m424qa.audioClock?.()??null}));
const activeAudio=p=>q(p,'audio').getAttribute('data-active');
const phase=p=>q(p,'audio').getAttribute('data-phase');
async function noAudioBeforePlay(p) {
  const t=await audio(p);A.deepEqual(t.contexts,[]);A.deepEqual(t.rows,[]);
  A.notEqual(await activeAudio(p),'true');
}
async function select(p,station,id,mode) {
  if((await cameras(p))[0]!==station)await go(p,station,mode);
  if(mode==='touch')await target(p,'chips',id,(await q(p,'choice').inputValue())===id);
  else await pickNative(p,'choice',id,mode);
  A.equal(await q(p,'choice').inputValue(),id);
}
async function author(p,values,mode) {
  for(const [i,station] of stations.entries())if((await draft(p))[i]!==values[i]){
    await go(p,station,mode);await write(p,station,values[i],mode);
  }
  A.deepEqual(await draft(p),values);
}
async function grade(p,want,mode) {
  A.ok(await q(p,'check').isEnabled());
  await fire(q(p,'check'),mode);
  const rows=await rowsOf(p).evaluateAll(xs=>xs.map(x=>[x.dataset.ghnCriterion,x.dataset.ok,x.textContent.trim()]));
  A.equal(rows.length,3,'provide independently inspectable string/node/pitch criteria');
  for(const [i,key] of stations.entries()){
    const row=rows.find(x=>x[0]===key);
    A.ok(row&&/[\p{Script=Han}]{2}/u.test(row[2]),'missing readable '+key+' feedback');
    A.equal(row[1],String(want[i]),'wrong result for '+key);
  }
  const result=await outcome(p);
  if(result!==null) A.equal(result,want.every(Boolean)?'pass':'revise');
}
async function projection(p,id) {
  const c=q(p,'canvas');
  const trace=await c.evaluate(async(el,values)=>{
    const {harmonicStringGeometry}=await import('/src/guitar-harmonic-nodes-game.js');
    const {width,height}=el.getBoundingClientRect(), ctx=el.getContext('2d');
    const rows=Object.entries(values).map(([id,fraction])=>({id,fraction,position:fraction}));
    const g=harmonicStringGeometry(width,height,rows);
    const get=p=>{
      let hash=2166136261;
      const x=Math.floor(el.width/width*p.x),y=Math.floor(el.height/height*p.y);
      const img=ctx.getImageData(Math.max(0,x-6),Math.max(0,y-6),12,12);
      for(const b of img.data)hash=Math.imul(hash^b,16777619);
      const center=ctx.getImageData(x,y,1,1).data;
      return {hash:hash>>>0,luma:.2126*center[0]+.7152*center[1]+.0722*center[2]};
    };
    return {start:g.start,end:g.end,w:width,h:height,nodes:g.nodes.map(n=>({id:n.id,x:n.x,y:n.y,fraction:n.fraction,pixel:get(n)})),
      selected:el.dataset.node||null};
  },fractions);
  const order=Object.fromEntries(trace.nodes.map(n=>[n.id,n]));
  A.deepEqual(Object.keys(order).sort(),Object.keys(fractions).sort(),'all fractional markers have visual witnesses');
  const d=trace.end.map((v,i)=>v-trace.start[i]),d2=d[0]**2+d[1]**2;
  A.ok(d2>=99,'do not collapse the rendered string');
  const actual={};
  for(const [node,f] of Object.entries(fractions)){
    const p0=order[node];
    A.ok(p0.x>=0&&p0.x<=trace.w&&p0.y>=0&&p0.y<=trace.h,'fractional mark outside scene');
    A.ok(Math.abs(p0.fraction-f)<=1e-7,'wrong physical length fraction: '+node);
    const v=[p0.x-trace.start[0],p0.y-trace.start[1]];
    const t=(v[0]*d[0]+v[1]*d[1])/d2;
    A.ok(Math.abs(t-f)<=.02,'wrong location on the projected string: '+JSON.stringify({node,t,f}));
    actual[node]={...p0,t};
  }
  return {actual,selected:trace.selected,case:id};
}
async function startAudio(p,mode,base,n) {
  const t0=await audio(p), wanted=frequencies(base)*n;
  A.notEqual(await activeAudio(p),'true','old player still active before preview');
  A.ok(await q(p,'play').isEnabled(),'a written string/node should be previewable');
  await fire(q(p,'play'),mode);
  await p.waitForFunction(i=>m424qa.rows.length>=i+3,t0.rows.length);
  const t=await audio(p), rows=t.rows.slice(t0.rows.length);
  A.equal(rows.length,3,'expect exactly three real oscillator starts');
  A.equal(t.contexts.length,1,'one AudioContext reused for the annex');
  A.equal(await activeAudio(p),'true');
  A.equal(await phase(p),'playing');
  A.ok(Math.abs(Number(await q(p,'audio').getAttribute('data-frequency'))-wanted)<.12);
  A.equal(await q(p,'audio').getAttribute('data-mode'),String(n));
  for(const [i,r] of rows.entries()){
    const hz=wanted*(i+1);
    A.ok(Math.abs(r.hz-hz)<=.001,'scheduled oscillator not the observed ideal fractional harmonic: '+JSON.stringify({row:r,hz}));
    A.equal(r.connections.length,1,'one real oscillator→gain connection per partial');
    A.ok(r.gain && r.gain.sets.length>=2,'envelope should run on a real connected gain node');
    A.ok(!r.ended && r.contextState==='running');
    A.ok(Math.abs(r.start-rows[0].start)<.0001,'partials do not share onset');
    A.equal(r.stops.length,1);
    A.ok(Math.abs(r.stops[0].when-r.start-expectedSpan)<.0001,'not the model-authored duration');
  }
  return {index:t0.rows.length,endAt:Math.max(...rows.map(r=>r.stops[0].when)),actualHz:rows.map(r=>r.hz),n};
}
async function complete(p,v) {
  // A natural release must come from the real Web Audio source completions,
  // not from clearing an active badge in the UI.
  await p.waitForFunction(i=>m424qa.rows.slice(i,i+3).every(r=>r.ended),v.index);
  await p.waitForFunction(()=>document.querySelector('#ghn-audio')?.dataset.active==='false');
  A.equal(await phase(p),'ended');
  const trace=await audio(p), rows=trace.rows.slice(v.index,v.index+3);
  A.equal(trace.rows.length,v.index+3,'natural finish scheduled a surprise graph');
  for(const r of rows) {
    A.ok(r.endTime>=r.stops[0].when-.006,'a natural source ended early');
    A.equal(r.stops.length,1,'natural graph was manually stopped');
    A.ok(r.disconnects.length>=1&&r.gain.disconnects.length>=1,'finished oscillator/gain still connected');
  }
  return {n:v.n,actualHz:v.actualHz,ended:rows.length,rangeSeconds:expectedSpan};
}
async function canceled(p,v,action) {
  const after=await audio(p),rs=after.rows.slice(v.index,v.index+3);
  A.notEqual(await activeAudio(p),'true','still active after '+action);
  A.ok(['stopped','idle'].includes(await phase(p)),'stale pending/playing phase after '+action);
  A.equal(await rowsOf(p).count(),0,'old receipt from obsolete draft/case after '+action);
  A.equal(after.rows.length,v.index+3,'action started a new sound without an audition');
  for(const r of rs) {
    A.ok(r.stops.length>=2,'no explicit real early oscillator stop after '+action);
    A.ok(r.stops.at(-1).at<v.endAt-.01,'cancel arrived only after the old schedule ended: '+action);
    A.ok(r.stops.at(-1).when===0 || r.stops.at(-1).when<v.endAt-.01,'stop did not cut old horizon');
    A.ok(r.disconnects.some(t=>t<v.endAt-.01)&&r.gain.disconnects.some(t=>t<v.endAt-.01),'old oscillator/gain still connected after '+action);
    A.ok(r.gain.cancels.length>=1&&r.gain.sets.at(-1)[0]===0,'canceled gain still had future envelope values');
  }
  return {reason:action,stopped:3,disconnected:3,gainDisconnected:3,oldHorizon:v.endAt};
}
async function settleCanceled(p,list,count) {
  if(list.length) await p.waitForFunction(t=>m424qa.audioClock()>=t+.075,Math.max(...list.map(x=>x.oldHorizon)));
  A.notEqual(await activeAudio(p),'true','old completion resurrected active audio');
  A.equal((await audio(p)).rows.length,count,'no extra graph after obsolete audio horizon');
  A.equal(await rowsOf(p).count(),0,'old completion resurrected obsolete receipt');
  return true;
}
async function casePlay(p,id,mode,live) {
  // Never derive answer IDs or target pitches from the implementation under test.
  const model=targetCases[id], route=node=>[model.string,node,model.pitch];
  const caseReport={accepted:[],rejected:[],projections:[],played:[],canceled:[]};
  for(const node of model.nodes){
    await author(p,route(node),mode);await grade(p,[true,true,true],mode);
    caseReport.accepted.push(route(node));
    if(mode==='touch'){
      await go(p,'node',mode);
      if(id==='guide'&&!caseReport.nodeLayout)caseReport.nodeLayout=await sizes(p,false);
      const projected=await projection(p,id);
      A.equal(projected.selected,node,'selected fractional marker is not the written token');
      const m=projected.actual[node], mirror=projected.actual[model.nodes.find(x=>x!==node)];
      A.ok(m.pixel.luma>mirror.pixel.luma+75,'actual rendered active marker not visibly distinct from mirrored neutral marker');
      caseReport.projections.push({node,fraction:m.fraction,pixel:m.pixel.hash,litMinusOther:m.pixel.luma-mirror.pixel.luma,
        coordinate:[m.x,m.y]});
    }
    if(live)caseReport.played.push(await complete(p,await startAudio(p,mode,model.midi,model.multiple)));
  }
  if(live) A.deepEqual(caseReport.played[0].actualHz,caseReport.played[1].actualHz,'mirror node changed actual audible frequencies');
  if(mode==='touch'){
    const [a,b]=caseReport.projections;
    A.notDeepEqual(a.coordinate,b.coordinate,'symmetric pads sent to same physical mark');
    A.notEqual(a.fraction,b.fraction);
  }
  const wrong=[
    {id:'midpoint',draft:route('one-half'),criteria:[true,false,true]},
    {id:'other-string',draft:['d3',model.nodes[0],model.pitch],criteria:[false,true,true]},
    {id:'other-register',draft:[model.string,model.nodes[0],model.wrongPitch],criteria:[true,true,false]}
  ];
  for(const f of wrong) {
    await author(p,f.draft,mode);await grade(p,f.criteria,mode);
    caseReport.rejected.push([f.id,f.criteria]);
    if(live&&f.id==='midpoint') caseReport.played.push(await complete(p,await startAudio(p,mode,model.midi,2)));
    if(live&&f.id==='other-register') caseReport.played.push(await complete(p,await startAudio(p,mode,model.midi,model.multiple)));
  }
  await author(p,route(model.nodes[0]),mode);await grade(p,[true,true,true],mode);
  caseReport.saved=route(model.nodes[0]);
  return caseReport;
}
async function one(browser,origin,obs,mode) {
  const {p,context}=await fresh(browser,origin,obs,mode);
  try {
    A.equal(await annex(p).count(),1,'missing M424 guitar harmonic nodes annex');
    A.equal(await annex(p).getAttribute('open'),null,'annex is optional and closed');
    const cold=await prior(p), original=await seedOriginal(p);
    await noAudioBeforePlay(p);await noElse(p);
    await fire(summary(p),mode);
    const fallback=mode==='forced'||mode==='noCanvas';
    if(fallback){
      await q(p,'fallback').waitFor({state:'visible'});A.ok(await q(p,'canvas').isHidden());
    } else {
      await q(p,'canvas').waitFor({state:'visible'});
      await p.waitForFunction(()=>document.querySelector('#ghn-canvas')?.dataset.renderer==='perspective');
      A.ok(await q(p,'fallback').isHidden());
    }
    if(mode==='forced')A.ok(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches));
    if(mode!=='touch')await tabReach(p,'station');
    await empty(p);A.equal(await q(p,'case').inputValue(),'guide');
    const layout=await sizes(p,fallback);
    const guide=await casePlay(p,'guide',mode,mode==='touch');
    if(mode==='touch'){
      await select(p,'node','two-thirds',mode);
      const still=await draft(p);A.deepEqual(still,guide.saved,'preselect silently changed written node');
      const v=await startAudio(p,mode,55,3);
      await fire(q(p,'write'),mode);
      const actual=await draft(p);A.deepEqual(actual,['g3','two-thirds','d5']);
      guide.canceled.push(await canceled(p,v,'edit'));
      // Send a trusted native summary close then force same-task reopen as the
      // web platform can coalesce the toggle; previous verdict must not survive.
      await grade(p,[true,true,true],mode);
      const w=await startAudio(p,mode,55,3);
      await coalescedClose(p);
      guide.canceled.push(await canceled(p,w,'rapid-close'));
      A.deepEqual(await draft(p),actual,'closing annex should preserve authored draft');
      const x=await startAudio(p,mode,55,3);
      // Case select receives focus and real ArrowDown even in touch-enabled context.
      await chooseCase(p,'transfer','keyboard');
      guide.canceled.push(await canceled(p,x,'case-switch'));
      await settleCanceled(p,guide.canceled,x.index+3);
    } else {
      if(mode==='noCanvas'){
        const v=await startAudio(p,mode,55,3);
        await fire(summary(p),mode);
        A.equal(await annex(p).getAttribute('open'),null);
        await fire(summary(p),mode);
        guide.canceled.push(await canceled(p,v,'fallback-close'));
        await settleCanceled(p,guide.canceled,v.index+3);
      }
      await chooseCase(p,'transfer',mode);
    }
    await empty(p);
    const transfer=await casePlay(p,'transfer',mode,mode==='touch'||mode==='noCanvas');
    await fire(q(p,'reset'),mode);await empty(p);
    await chooseCase(p,'guide',mode);
    A.deepEqual(await draft(p),mode==='touch'?['g3','two-thirds','d5']:guide.saved,'other case reset erased guide');
    A.equal(await rowsOf(p).count(),0,'case switch revived obsolete receipt');
    A.deepEqual(await prior(p),original,'annex changed original room drafts, controls or grades');
    await noElse(p);
    const events=await trace(p);
    if(mode==='touch')A.ok(events.canvasTaps>=20);
    else {
      A.ok(events.enters>=10&&events.arrows>=12&&events.tabs>=1&&events.canvasTaps===0);
      A.deepEqual(events.trustedSelectIds,['ghn-case','ghn-choice','ghn-station']);
    }
    A.equal((await p.reload())?.status(),200);
    A.equal(await annex(p).getAttribute('open'),null);
    await fire(summary(p),mode);
    A.equal(await q(p,'case').inputValue(),'guide');
    await empty(p);
    await noAudioBeforePlay(p);await noElse(p);
    A.deepEqual(await prior(p),cold,'cold reload of original game differs from unplayed document');
    return {mode,renderer:fallback?'native-fallback':'perspective',layout,events,guide,transfer,originalUnchanged:true,coldReload:true,noMediaStorageOrNetwork:true};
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
     viewport:[320,568],variants,observed:obs,physicalTechniqueVerified:false,originalRoomIsolated:true}));
 } finally {
   await browser?.close();
   if(local?.server.listening) await new Promise((yes,no)=>local.server.close(e=>e?no(e):yes()));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
