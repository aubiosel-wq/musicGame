'use strict';

// Real keyboard/touch input and live browser audio transport at a 320px
// viewport. The tested pitches are literals independent of app model data.
const A = require('node:assert/strict');
const { realpath, readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { resolve, extname, sep } = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
A.ok(['chromium','webkit'].includes(engine), 'Unsupported browser');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535);
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
const id = (p,k) => p.locator('#hpb-' + k);
const pcs = (p,k) => p.locator('[data-hpb-case="' + k + '"]');
const key = (p,s) => p.locator('[data-hpb-string="' + s + '"]');
const pedal = (p,letter,v) => p.locator('[data-hpb-pedal="' + letter + '"][data-position="' + v + '"]');
const click = (p,k) => id(p,k).press('Enter');
const grade = p => id(p,'result').getAttribute('data-state');
const audioState = p => id(p,'audio').getAttribute('data-state');
const tunes = async (p, letter) => Promise.all([4,5].map(o => key(p,letter+o).getAttribute('data-midi')));
const picks = p => p.locator('[data-hpb-string][aria-pressed="true"]').evaluateAll(xs => xs.map(x=>x.dataset.hpbString).sort());
const selected = (p,letter,v) => pedal(p,letter,v).getAttribute('aria-pressed');
const literal = {
  guide:{ group:'C', alt:'D', base:60, altBase:62, duration:.9 },
  transfer:{ group:'F', alt:'G', base:65, altBase:67, duration:1.04 },
};

async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || resolve(__dirname,'..'));
  const server = createServer(async (req,res) => {
    if (req.method !== 'GET') return res.writeHead(405).end();
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (pathname === '/favicon.ico') return res.writeHead(204).end();
      const file = await realpath(resolve(root,'.'+pathname));
      if (!file.startsWith(root+sep)) return res.writeHead(404).end();
      res.writeHead(200,{ 'Content-Type':types[extname(file)] || 'application/octet-stream',
        'Cache-Control':'no-store' }).end(await readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(port,'127.0.0.1',ok));
  return { server, origin:'http://127.0.0.1:'+server.address().port };
}
function audioProbe(disable) {
  if (disable) HTMLCanvasElement.prototype.getContext = () => null;
  const q = window.hpbLocalQA = { starts:[], stops:[], ends:[], touches:[], keys:[], audioContexts:0, clock:() => 0 };
  for (const name of ['AudioContext','webkitAudioContext']) {
    const Base = window[name];
    if (Base) window[name] = class extends Base {
      constructor(...args) { super(...args); q.audioContexts++; }
    };
  }
  document.addEventListener('pointerdown', e=>{
    if(e.isTrusted && e.pointerType==='touch') q.touches.push(e.target.id);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.isTrusted) q.keys.push([e.key, e.target.id || e.target.getAttribute('data-hpb-string')]);
  },true);
  const proto = window.AudioBufferSourceNode?.prototype;
  if (!proto) return;
  const start = proto.start, stop = proto.stop, ids = new WeakMap();
  proto.start = function(...args) {
    const source = q.starts.length + 1;
    ids.set(this, source);
    q.clock = () => this.context.currentTime;
    this.addEventListener('ended',() => q.ends.push({id:source,at:this.context.currentTime}),{once:true});
    const record = { id:source, duration:this.buffer?.duration||0, rate:this.buffer?.sampleRate||0,
      clock:this.context.currentTime, when:args[0]??0 };
    const result = start.apply(this,args);
    q.starts.push(record);
    return result;
  };
  proto.stop = function(...args) {
    const result = stop.apply(this,args);
    q.stops.push({ id:ids.get(this)??null, at:this.context.currentTime });
    return result;
  };
}
async function newPage(browser,origin,touch,errors) {
  const context = await browser.newContext({ viewport:{width:320,height:735}, reducedMotion:'reduce', hasTouch:touch,
    serviceWorkers:'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{ if(r.status()>=400) errors.push(r.status()+' '+r.url()); });
  await context.route('**/*',route=> {
    const request = route.request();
    if (request.method()==='GET' && new URL(request.url()).origin===origin) return route.continue();
    errors.push('unexpected request '+request.method()+' '+request.url());
    return route.abort();
  });
  await page.addInitScript(audioProbe,!touch);
  A.equal((await page.goto(origin+'/harp-pedal-banks.html')).status(),200);
  await pcs(page,'guide').waitFor();
  return {page,context};
}
async function layout(p) {
  const [view,doc] = await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
  A.equal(view,320);
  A.ok(doc<=view+1,'320px viewport overflow: '+doc);
}
async function tapString(p, string, editable) {
  const canvas = id(p,'canvas');
  await canvas.scrollIntoViewIfNeeded();
  const rect = await canvas.boundingBox();
  A.ok(rect?.width>=220 && rect.height>=160,JSON.stringify(rect));
  const tiles = await canvas.evaluate(async (node,editable)=>{
    const {harpTapTargets} = await import('/src/harp-pedal-banks-scene.js');
    return harpTapTargets(node.clientWidth,node.clientHeight,editable);
  },editable);
  A.equal(new Set(tiles.map(v=>v.id)).size,14,'one physical target per string');
  A.ok(tiles.every(v=>v.width>=44 && v.height>=44 &&
    v.x-v.width/2>=0 && v.x+v.width/2<=rect.width &&
    v.y-v.height/2>=0 && v.y+v.height/2<=rect.height),'unusable Canvas hit rectangle at 320px');
  for(let i=0;i<tiles.length;i++) for(let j=i+1;j<tiles.length;j++) {
    const a=tiles[i],b=tiles[j];
    A.ok(Math.abs(a.x-b.x)>=(a.width+b.width)/2 || Math.abs(a.y-b.y)>=(a.height+b.height)/2,
      'intersecting hit targets: '+a.id+'/'+b.id);
  }
  const target = tiles.find(row=>row.id===string);
  A.ok(target && Number.isFinite(target.x) && Number.isFinite(target.y),JSON.stringify(target));
  A.ok(target.x > 0 && target.x < rect.width && target.y > 0 && target.y < rect.height,JSON.stringify({target,rect}));
  const prior = await grade(p);
  const previousTouches = await p.evaluate(()=>hpbLocalQA.touches.filter(x=>x==='hpb-canvas').length);
  await canvas.tap({ position:{ x:target.x, y:target.y } });
  A.equal(await p.evaluate(()=>hpbLocalQA.touches.filter(x=>x==='hpb-canvas').length),previousTouches+1,'trusted native canvas tap missing');
  A.equal(await key(p,string).getAttribute('aria-pressed'),'true',string+' canvas and native controls disagree');
  const next = await grade(p);
  A.ok(next===prior||next==='unsubmitted','Canvas input must not auto-grade: '+next);
}
async function pegWindows(p, family, editable) {
  return id(p,'canvas').evaluate(async (node,{family,editable})=>{
    const {harpTapTargets} = await import('/src/harp-pedal-banks-scene.js');
    const ctx = node.getContext('2d');
    const sx = node.width / node.clientWidth, sy = node.height / node.clientHeight;
    const tiles = harpTapTargets(node.clientWidth,node.clientHeight,editable);
    return [4,5].map(octave=>{
      const t=tiles.find(q=>q.id===family+octave);
      // A local 12×24 patch around the left notch, not the glyph/tile label.
      // Movement must be visible in both physical registers, not only in DOM.
      const x=Math.round((t.x-t.width*.345-6)*sx);
      const y=Math.round((t.y-t.height*.275-12)*sy);
      return [...ctx.getImageData(x,y,Math.round(12*sx),Math.round(24*sy)).data];
    });
  },{family,editable});
}
async function setNative(p,letter,v) {
  const target = pedal(p,letter,v);
  await target.press('Enter');
  A.equal(await target.getAttribute('aria-pressed'),'true',letter+' '+v+' did not latch');
}
async function assertPair(p,letter,midi,v) {
  A.deepEqual(await tunes(p,letter),[String(midi+v),String(midi+12+v)],letter+' pedal must link both registers');
}
async function bindCase(p,current,touch) {
  const row = literal[current], {group:g,alt:a,base:b,altBase:ab} = row;
  const edits = [g,a];
  const choose = async (s,withCanvas=false) => {
    if(touch&&withCanvas) await tapString(p,s,edits);
    else {
      await key(p,s).press('Enter');
      A.equal(await key(p,s).getAttribute('aria-pressed'),'true');
    }
  };
  await click(p,'reset');
  A.deepEqual(await picks(p),[]);
  A.deepEqual(await tunes(p,g),['','']);
  A.deepEqual(await tunes(p,a),['','']);
  await click(p,'check');
  A.equal(await grade(p),'incomplete');
  await choose(g+'4',true);
  await choose(g+'5',true);
  A.deepEqual(await picks(p),[g+'4',g+'5']);
  let neutralNotches;
  for(const v of [-1,0,1]) {
    await setNative(p,g,v);
    await assertPair(p,g,b,v);
    A.deepEqual(await tunes(p,a),['',''],'unrelated pedal unexpectedly changed');
    A.deepEqual(await picks(p),[g+'4',g+'5'],'changing pedal changed physical string selection');
    if(touch && v===0) neutralNotches = await pegWindows(p,g,edits);
    if(touch && v===1) {
      const shifted = await pegWindows(p,g,edits);
      for(let bank=0;bank<2;bank++){
        const difference=shifted[bank].filter((value,i)=>Math.abs(value-neutralNotches[bank][i])>12).length;
        A.ok(difference>20,'rendered notch does not visibly adjust in register '+(bank+4));
      }
    }
  }
  await setNative(p,a,0);
  await click(p,'check'); // Same lettering in both banks with upper target pitch reached.
  A.equal(await grade(p),'retry');
  await setNative(p,g,0);
  await setNative(p,a,-1);
  await assertPair(p,a,ab,-1);
  await assertPair(p,g,b,0);
  await click(p,'check'); // A correct pedal setup still does not substitute for selecting the right string.
  A.equal(await grade(p),'retry');
  await choose(a+'5',true);
  A.deepEqual(await picks(p),[g+'4',a+'5']);
  A.deepEqual(await tunes(p,g),[String(b),String(b+12)]);
  A.equal(await key(p,a+'5').getAttribute('data-midi'),String(b+13));
  await click(p,'check');
  A.equal(await grade(p),'match',await id(p,'result').textContent());
  A.equal(await p.evaluate(()=>hpbLocalQA.starts.length),0,'editing, reset and grading must not start sound');
  await layout(p);
  return { case:current, matchingStrings:[g+'4',a+'5'], pitches:[b,b+13], linkedPedalPositions:[-1,0,1] };
}
async function awaitAudio(p,state,kind,timeout=9000) {
  await p.waitForFunction(({state,kind})=>{
    const el = document.getElementById('hpb-audio');
    return el?.dataset.state===state && (!kind || el.dataset.kind===kind);
  },{state,kind},{timeout});
}
async function playUntil(p,button,kind,want,interrupt=null) {
  const n = await p.evaluate(()=>hpbLocalQA.starts.length);
  const old = await grade(p);
  await click(p,button);
  await p.waitForFunction(n=>hpbLocalQA.starts.length===n+1,n);
  const started = await p.evaluate(()=>hpbLocalQA.starts.at(-1));
  A.ok(started.rate>=8000 && Math.abs(started.duration-want)<.002,JSON.stringify(started));
  if (interrupt) {
    await awaitAudio(p,'playing',kind);
    await p.waitForFunction(t=>hpbLocalQA.clock()>=t+.025,Math.max(started.when,started.clock));
    await click(p,interrupt);
    await p.waitForFunction(i=>hpbLocalQA.stops.some(v=>v.id===i),started.id);
    const at = await p.evaluate(i=>hpbLocalQA.stops.find(v=>v.id===i).at,started.id);
    await p.waitForFunction(t=>hpbLocalQA.clock()>=t+.08,at);
    A.ok(['idle','stopped'].includes(await audioState(p)),interrupt+' was replaced by a completion');
  } else {
    await awaitAudio(p,'complete',kind);
    await p.waitForFunction(i=>hpbLocalQA.ends.some(v=>v.id===i),started.id);
  }
  if(interrupt==='reset') A.equal(await grade(p),'unsubmitted');
  else A.equal(await grade(p),old,'listening must not issue or change grade');
  return { kind,duration:started.duration,sampleRate:started.rate,...(interrupt?{interruptedBy:interrupt}:{}) };
}
(async () => {
  const {server,origin} = await host();
  let browser;
  try {
    browser = await playwright[engine].launch({ executablePath:process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{}) });
    const errors=[], results=[];
    for(const touch of [true,false]){
      const {page:p,context} = await newPage(browser,origin,touch,errors);
      try {
        await layout(p);
        if(touch) A.ok(await id(p,'canvas').isVisible(),'Canvas input missing');
        else {
          await id(p,'fallback').waitFor({state:'visible'});
          A.ok(!await id(p,'canvas').isVisible(),'Disabled Canvas is still presented as actionable');
        }
        const guide = await bindCase(p,'guide',touch);
        await pcs(p,'transfer').press('Enter');
        A.deepEqual(await picks(p),[],'guide selection leaked into transfer');
        A.deepEqual(await tunes(p,'F'),['',''],'guide pedal leaked into transfer');
        const transfer = await bindCase(p,'transfer',touch);
        await pcs(p,'guide').press('Enter');
        A.deepEqual(await picks(p),['C4','D5'],'switching back lost the guide draft');
        A.equal(await selected(p,'C',0),'true');
        A.equal(await selected(p,'D',-1),'true');
        await pcs(p,'transfer').press('Enter');
        A.deepEqual(await picks(p),['F4','G5'],'switching back lost transfer draft');
        const heard = [];
        if(touch) {
          heard.push(await playUntil(p,'reference','target',literal.transfer.duration));
          heard.push(await playUntil(p,'foil','foil',literal.transfer.duration));
          heard.push(await playUntil(p,'preview','draft',literal.transfer.duration,'stop'));
          heard.push(await playUntil(p,'preview','draft',literal.transfer.duration,'reset'));
          A.deepEqual(await picks(p),[]);
          A.deepEqual(await tunes(p,'F'),['','']);
          A.ok(['stopped','idle'].includes(await audioState(p)));
        } else {
          heard.push(await playUntil(p,'isolate-F','pedal',literal.transfer.duration));
        }
        const events = await p.evaluate(()=>({touches:hpbLocalQA.touches, keys:hpbLocalQA.keys.length,
          started:hpbLocalQA.starts.length, stopped:hpbLocalQA.stops.filter(s=>s.id!==null).length}));
        A.ok(events.keys>=20,'native keyboard evidence missing');
        A.equal(events.started,heard.length,'edit/switch/reset must not start sound');
        if(touch) A.ok(events.touches.filter(t=>t==='hpb-canvas').length>=6,'not all physical string choices used Canvas touch');
        else A.deepEqual(events.touches,[]);
        results.push({ mode:touch?'canvas-touch':'native-keyboard', width:320,cases:[guide,transfer],heard,events });
      } finally { await context.close(); }
    }
    A.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),built:!!process.env.QA_STATIC_DIR,results}));
  } finally {
    await browser?.close();
    await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
