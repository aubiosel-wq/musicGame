'use strict';
// Fixed query/route witnesses independent of the matcher under test.
// Local Linux browsers only; trusted text insertion is not a physical IME test.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { createReadStream } = require('node:fs');
const { realpath, stat } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const root = resolve(__dirname, '..');
const built = Boolean(process.env.QA_STATIC_DIR);
const academicPath = '/index.html#campaign';
const query = '#academy-study-filter-query';
const district = '#academy-study-filter-district';
const status = '#academy-study-filter-status';
const links = '#field-study-nav a[data-study-id]';
const toggle = '[data-action="nav-toggle"]';
const firstId = 'six-four-fork';
const firstLink = links + '[data-study-id="' + firstId + '"]';
const activationPrefix = 'course-alias-trusted-activation:';
const teach = [
  ['终止四六', firstId, 'score'],
  ['经过四六', firstId, 'score'],
  ['cadential six-four', firstId, 'score'],
  ['passing six-four', firstId, 'score'],
  ['ＣＡＤＥＮＴＩＡＬ six–four', firstId, 'score'],
  ['metric modulation', 'metric-pivot-deck', 'score'],
  ['ring modulation', 'ring-sideband', 'sound'],
  ['aliasing', 'sample-fold', 'sound'],
  ['奈奎斯特', 'sample-fold', 'sound'],
];
const reject = ['踏板四六', 'Flam Drag', 'cadential passing six-four', 'cadential six-four 档案',
  '环形调制 aliasing', '——'];
const mime = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2',
};

async function serve(dir) {
  const server = createServer(async (req,res)=>{
    try {
      if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end();
      const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const file = await realpath(resolve(dir,path==='/'?'index.html':'.'+path));
      if (!file.startsWith(dir+sep)) return res.writeHead(404).end();
      const info = await stat(file);
      if (!info.isFile()) return res.writeHead(404).end();
      res.writeHead(200,{'content-type':mime[extname(file)] || 'application/octet-stream',
        'content-length':info.size,'cache-control':'no-store'});
      if (req.method==='HEAD') return res.end();
      createReadStream(file).on('error',e=>res.destroy(e)).pipe(res);
    } catch {res.writeHead(404).end();}
  });
  const port=Number(process.env.QA_PORT || 0);
  assert.ok(Number.isInteger(port) && port>=0 && port<=65535);
  await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
  return {base:'http://127.0.0.1:'+server.address().port,
    close:()=>new Promise((ok,no)=>server.close(e=>e?no(e):ok()))};
}

function observe(prefix) {
  const p=window.courseAliasQA={id:crypto.randomUUID(),shown:[],inputs:[],enters:[],activations:[]};
  addEventListener('pageshow',e=>p.shown.push({trusted:e.isTrusted,persisted:e.persisted,
    type:performance.getEntriesByType('navigation')[0]?.type}));
  addEventListener('input',e=>{
    if (e.target?.matches('#academy-study-filter-query,#atlas-search'))
      p.inputs.push({value:e.target.value,trusted:e.isTrusted});
  },true);
  addEventListener('keydown',e=>{
    if (e.key==='Enter' && e.target?.matches('#academy-study-filter-query,#field-study-nav a[data-study-id]'))
      p.enters.push({id:e.target.dataset.studyId??e.target.id,trusted:e.isTrusted});
  },true);
  addEventListener('click',e=>{
    const link=e.target.closest?.('#field-study-nav a[data-study-id]');
    if (link) {
      const receipt={id:link.dataset.studyId,trusted:e.isTrusted,defaultPrevented:e.defaultPrevented,detail:e.detail};
      p.activations.push(receipt); console.log(prefix+JSON.stringify(receipt));
    }
  });
}

async function instrument(page, base) {
  const problems=[], requests=[], commits=[];
  page.setDefaultTimeout(8500);
  await page.addInitScript(observe,activationPrefix);
  page.on('pageerror',e=>problems.push(e.message));
  page.on('response',r=>{if(r.status()>=400) problems.push(r.status()+' '+r.url());});
  page.on('framenavigated',f=>{if(f===page.mainFrame()) commits.push(f.url());});
  page.on('request',r=>{
    if (r.isNavigationRequest() && r.resourceType()==='document' && r.frame()===page.mainFrame()) requests.push(r.url());
  });
  await page.route('**/*',r=>{
    const req=r.request();
    if (req.url().startsWith(base+'/') && ['GET','HEAD'].includes(req.method())) return r.continue();
    problems.push(req.method()+' '+req.url()); return r.abort();
  });
  return { problems, requests, commits };
}
const ready=page=>page.waitForFunction(()=>window.courseAliasQA?.shown.some(e=>e.trusted));
const focus=(page,selector)=>page.waitForFunction(s=>document.activeElement?.matches(s),selector);
const documentState=page=>page.evaluate(()=>({id:courseAliasQA.id,href:location.href,length:history.length,
  shown:courseAliasQA.shown,enters:courseAliasQA.enters,activations:courseAliasQA.activations}));

async function outcome(page, roster, term, area, ids) {
  const v=await page.evaluate(([l,q,d,s])=>({
    value:document.querySelector(q).value, district:document.querySelector(d).value,
    role:document.querySelector(s).getAttribute('role'), status:document.querySelector(s).textContent,
    all:[...document.querySelectorAll(l)].map(n=>[n.dataset.studyId,n.getAttribute('href')]),
    visible:[...document.querySelectorAll(l)].filter(n=>!n.hidden && n.getClientRects().length)
      .map(n=>[n.dataset.studyId,n.getAttribute('href')]),
  }),[links,query,district,status]);
  assert.equal(v.value,term); assert.equal(v.district,area);
  assert.deepEqual(v.all,roster,'existing links or registration order changed');
  assert.deepEqual(v.visible,roster.filter(([id])=>ids.includes(id)),JSON.stringify({term,area,ids}));
  assert.equal(v.visible.length,ids.length);
  assert.equal(v.role,'status');
  assert.equal(v.status,ids.length?`${ids.length} of ${roster.length} field studies`:'No field studies found.');
}
async function focusVisible(page) {
  await page.waitForFunction(s=>{
    const a=document.querySelector(s), r=a.getBoundingClientRect(), clip=a.closest('.navigation').getBoundingClientRect();
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2), css=getComputedStyle(a);
    return document.activeElement===a && a.contains(hit) && r.width>=44 && r.height>=44 &&
      r.top>=Math.max(0,clip.top)-1 && r.bottom<=Math.min(clip.bottom,innerHeight)+1 &&
      a.matches(':focus-visible') && css.outlineStyle!=='none' && parseFloat(css.outlineWidth)>=2;
  },firstLink);
}

async function academy(browser,base,roster,width,height) {
  const small=width===320, context=await browser.newContext({viewport:{width,height},
    reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage(), probe=await instrument(page,base);
    const school=base+academicPath, target=base+'/six-four-fork.html';
    assert.equal((await page.goto(school)).status(),200);
    await page.locator(query).waitFor({state:'attached'});
    await ready(page);
    if (small) {
      await page.keyboard.press('Tab');
      await focus(page,'.skip-link');
      await page.keyboard.press('Tab');
      await focus(page,toggle);
      await page.keyboard.press('Enter');
      await focus(page,'#sidebar .drawer-close');
    }
    const initial=await documentState(page), q=page.locator(query), d=page.locator(district);
    await outcome(page,roster,'','all',roster.map(([id])=>id));
    const witnesses=[];
    const check=async (term,area,ids)=>{
      await d.selectOption(area);
      await q.fill(term);
      await outcome(page,roster,term,area,ids);
      witnesses.push({term,area,ids});
    };
    for (const [term,id,area] of teach) {
      await check(term,'all',[id]);
      await check(term,area,[id]);
      await check(term,area==='score'?'sound':'score',[]);
    }
    for (const term of reject) await check(term,'all',[]);
    await check('hemiola','all',['hemiola-bridge']);
    await check('sight singing','all',['sightsinging-pitch-studio','sightsinging-phrase-studio']);
    await check('','all',roster.map(([id])=>id));
    await d.selectOption('score');
    await q.focus();
    await page.keyboard.insertText('终止四六');
    await outcome(page,roster,'终止四六','score',[firstId]);
    assert.ok(await page.evaluate(()=>courseAliasQA.inputs.some(e=>e.trusted && e.value==='终止四六')));
    await page.keyboard.press('Enter');
    await focus(page,firstLink);
    await focusVisible(page);
    const first=await documentState(page);
    assert.deepEqual({...first,enters:[]},initial,'first Enter changed the document/history or activated the link');
    assert.deepEqual(first.enters,[{id:'academy-study-filter-query',trusted:true}]);
    assert.deepEqual(probe.requests,[school.split('#')[0]],'search or first Enter requested another document');
    assert.deepEqual(probe.commits.filter((url,i,a)=>!i || a[i-1]!==url),[school]);

    const clickReceipt=page.waitForEvent('console',m=>m.text().startsWith(activationPrefix));
    const [, , receipt]=await Promise.all([page.waitForURL(target),page.keyboard.press('Enter'),clickReceipt]);
    const click=JSON.parse(receipt.text().slice(activationPrefix.length));
    await ready(page);
    assert.deepEqual(click,{trusted:true,defaultPrevented:false,id:firstId,detail:0});
    assert.equal(await page.locator('#sf-app h1').textContent(),'终止与经过四六桥');
    const room=await documentState(page);
    assert.notEqual(room.id,initial.id);
    assert.equal(room.href,target);
    assert.equal(room.length,initial.length+1);
    assert.equal(room.shown.at(-1).type,'navigate');

    await page.goBack({waitUntil:'load'});
    await page.waitForURL(school); await ready(page);
    await focus(page,firstLink);
    await outcome(page,roster,'终止四六','score',[firstId]);
    assert.equal(await page.locator('#sidebar').getAttribute('aria-modal'),small?'true':null);
    const back=await documentState(page), traversal=back.shown.at(-1);
    assert.equal(back.length,room.length);
    assert.ok(traversal.trusted && (traversal.persisted || traversal.type==='back_forward'));
    assert.deepEqual(probe.commits.filter((url,i,a)=>!i || a[i-1]!==url),[school,target,school]);
    assert.deepEqual(probe.requests,[school.split('#')[0],target,...(traversal.persisted?[]:[school.split('#')[0]])]);
    assert.deepEqual(probe.problems,[]);
    return {width,height,verifiedCases:witnesses.length,witnesses,
      keyboard:{first:'same document, exact link focused',second:click},
      back:{query:'终止四六',district:'score',focus:firstId,...traversal}};
  } finally { await context.close(); }
}

async function atlas(browser,base) {
  const context=await browser.newContext({viewport:{width:320,height:780},reducedMotion:'reduce',serviceWorkers:'block'});
  try {
    const page=await context.newPage(), probe=await instrument(page,base);
    await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    assert.equal((await page.goto(base+'/learning-atlas.html')).status(),200);
    await page.locator('.atlas-fallback').waitFor();
    const input=page.locator('#atlas-search'), result='#atlas-search-results a[data-open]';
    const witnesses=[];
    for (const [term,id] of teach) {
      await input.fill(term);
      assert.deepEqual(await page.locator(result).evaluateAll(a=>a.map(n=>[n.dataset.open,n.getAttribute('href')])),
        [[id,'/'+id+'.html']],term);
      witnesses.push([term,id]);
    }
    for (const term of reject) {
      await input.fill(term);
      assert.equal(await page.locator(result).count(),0,term);
      assert.match(await page.locator('#atlas-search-help').textContent(),/没有匹配/);
    }
    assert.equal(await page.evaluate(()=>localStorage.getItem('overtone-atlas-v1')),null);
    assert.deepEqual(probe.problems,[]);
    return {width:320,noCanvas:true,witnesses,negative:reject};
  } finally { await context.close(); }
}

(async()=>{
  assert.ok(['chromium','webkit'].includes(engine));
  const dir=await realpath(built?process.env.QA_STATIC_DIR:root);
  const {FIELD_STUDIES}=await import(pathToFileURL(resolve(dir,'src/field-studies.js')).href);
  const roster=FIELD_STUDIES.map(({id,file})=>[id,'./'+file]);
  assert.ok(roster.length>=206 && new Set(roster.map(([id])=>id)).size===roster.length);
  let server,browser;
  try {
    server=await serve(dir);
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
    const academyResults=[];
    for(const [width,height] of [[320,568],[1366,820]]) academyResults.push(await academy(browser,server.base,roster,width,height));
    const atlasResults=await atlas(browser,server.base);
    console.log(JSON.stringify({engine,version:browser.version(),built,rooms:roster.length,academy:academyResults,atlas:atlasResults}));
  } finally {try {await browser?.close();} finally {await server?.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
