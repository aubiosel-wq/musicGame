'use strict';
// M434 verifies the frozen fictional observations, not people or a training effect.
const A=require('node:assert/strict');
const {readFile,realpath}=require('node:fs/promises');
const {createServer}=require('node:http');
const path=require('node:path');
const {chromium,webkit}=require('playwright');

const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const Type={chromium,webkit}[engine];
A.ok(Type,'Set QA_BROWSER=chromium or webkit');
const port=Number(process.env.QA_PORT||0);
A.ok(Number.isInteger(port)&&port>=0&&port<=65535,'Invalid QA_PORT');
const repo=path.resolve(__dirname,'..');
const room='/listening-experiment.html';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'};
const annexAsset=/\/listening-distribution[^\/]*\.(?:js|css)$/;
const assets=['/src/listening-distribution-game.js','/src/listening-distribution-model.js','/src/listening-distribution.css'];

async function host(){
  const root=await realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||repo);
  const server=createServer(async(req,res)=>{
    try {
      const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(name==='/favicon.ico')return res.writeHead(204).end();
      if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
      const file=await realpath(path.resolve(root,'.'+name));
      if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
      const bytes=await readFile(file);
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream',
        'Content-Length':bytes.length,'Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:bytes);
    } catch { if(!res.headersSent)res.writeHead(404);res.end(); }
  });
  await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
  return {server,root,origin:'http://127.0.0.1:'+server.address().port};
}

function probe({noCanvas,prefix}){
  const diary=window.m434qa={keys:[],changes:[],touch:[],audio:[],play:[],writes:[],history:[],db:[],beacon:[]};
  if(noCanvas){
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){
      return this.id===prefix+'map'?null:get.apply(this,args);
    };
  }
  const name=e=>e.target.closest('[id]')?.id||'';
  document.addEventListener('touchstart',e=>{if(e.isTrusted)diary.touch.push(name(e));},{capture:true,passive:true});
  document.addEventListener('keydown',e=>{if(e.isTrusted)diary.keys.push([name(e),e.key]);},true);
  document.addEventListener('change',e=>{if(e.isTrusted)diary.changes.push([name(e),e.target.name,e.target.value]);},true);
  document.addEventListener('play',e=>diary.play.push(name(e)),true);
  for(const key of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext','Audio']){
    const method=window[key];
    if(typeof method==='function')window[key]=new Proxy(method,{construct(target,args,newTarget){
      diary.audio.push(key);
      return Reflect.construct(target,args,newTarget);
    }});
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){diary.play.push('call');return play.apply(this,args);};
  for(const key of ['setItem','removeItem','clear']){
    const method=Storage.prototype[key];
    Storage.prototype[key]=function(...args){diary.writes.push(key);return method.apply(this,args);};
  }
  for(const key of ['pushState','replaceState']){
    const method=History.prototype[key];
    History.prototype[key]=function(...args){diary.history.push(key);return method.apply(this,args);};
  }
  for(const key of ['open','deleteDatabase']){
    const method=IDBFactory.prototype[key];
    IDBFactory.prototype[key]=function(...args){diary.db.push(key);return method.apply(this,args);};
  }
  const beacon=Navigator.prototype.sendBeacon;
  if(beacon)Navigator.prototype.sendBeacon=function(...args){diary.beacon.push(String(args[0]));return beacon.apply(this,args);};
}

const facts=Object.freeze({
  guide:{a:[0,2,2,2,2,4],b:[0,0,2,2,4,4],threshold:3,mean:2,total:12,tail:[1,2],strict:[1,2],answer:'b'},
  transfer:{a:[1,4,5,5,5,10],b:[1,2,4,5,8,10],threshold:5,mean:5,total:30,tail:[4,3],strict:[1,2],answer:'a'}
});
const slots=['mean','tail','claim'];
function assertOracle(){
  for(const [id,f] of Object.entries(facts)){
    const cohorts=[f.a,f.b];
    A.deepEqual(cohorts.map(a=>a.length),[6,6],id);
    A.deepEqual(cohorts.map(a=>a.reduce((x,y)=>x+y,0)/a.length),[f.mean,f.mean],id);
    A.deepEqual(cohorts.map(a=>a.filter(x=>x>=f.threshold).length),f.tail,id);
    A.deepEqual(cohorts.map(a=>a.filter(x=>x>f.threshold).length),f.strict,id);
    A.ok(f.answer==='a'?f.tail[0]>f.tail[1]:f.tail[1]>f.tail[0],id);
  }
}
const twoFrames=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const fire=(loc,mode)=>mode==='touch'?loc.tap():loc.press('Enter');
async function diary(p){
  return p.evaluate(()=>{
    const {audio,play,writes,history,db,beacon}=m434qa;
    return {audio,play,writes,history,db,beacon,storage:[localStorage.length,sessionStorage.length]};
  });
}
const silent={audio:[],play:[],writes:[],history:[],db:[],beacon:[],storage:[0,0]};

async function fresh(browser,origin,obs,mode,prefix){
  const context=await browser.newContext({
    viewport:{width:320,height:720},hasTouch:mode==='touch',reducedMotion:'reduce',serviceWorkers:'block'
  });
  try {
    const p=await context.newPage();
    p.setDefaultTimeout(6500);
    const requested=[];
    p.on('pageerror',e=>obs.errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')obs.errors.push(m.text());});
    p.on('response',r=>{if(r.status()>=400)obs.http.push([r.status(),r.url()]);});
    await context.route('**/*',r=>{
      const req=r.request(),u=new URL(req.url());
      const valid=u.origin===origin&&['GET','HEAD'].includes(req.method());
      if(u.origin!==origin)obs.external.push(req.url());
      if(!['GET','HEAD'].includes(req.method()))obs.methods.push(req.method());
      if(req.resourceType()==='media'||/\.(?:wav|mp3|flac|ogg|m4a|mp4|webm|opus)$/i.test(u.pathname))obs.media.push(req.url());
      if(annexAsset.test(u.pathname))requested.push(u.pathname);
      return valid?r.continue():r.abort();
    });
    await p.addInitScript(probe,{noCanvas:mode==='noCanvas',prefix});
    A.equal((await p.goto(origin+room))?.status(),200);
    await p.waitForFunction(()=>document.querySelectorAll('#le-seats select').length===4);
    return {p,context,requested};
  } catch(e){await context.close();throw e;}
}

async function prior(p){
  return p.evaluate(()=>{
    const get=id=>document.getElementById(id);
    const values=q=>Array.from(document.querySelectorAll(q),e=>[e.id,e.value,e.checked??null]);
    return {
      lesson:['le-title','le-question','le-sound','le-stop','le-result','le-result-list','le-transfer'].map(id=>{
        const e=get(id);return [e.textContent.trim(),e.disabled??null,e.getAttribute('aria-pressed'),e.dataset.state??null];
      }),
      state:values('#le-patch input,#le-seats select,#le-bank select,#le-meter,#le-seat-audition'),
      attrition:['lat-annex','lat-case','lat-station','lat-result','lat-draft','lat-ledger','lat-arrival'].map(id=>{
        const e=get(id);return e?[e.textContent.trim(),e.open??null,e.value??null,e.hidden,{...e.dataset}]:null;
      })
    };
  });
}
async function seedPrior(p){
  await p.locator('#le-flag-spacing').press('Space');
  for(const [i,v] of ['AB','BA','AB','BA'].entries())await p.locator('#le-seat-'+(i+1)).selectOption(v);
  for(const [i,v] of ['confounded','absent','isolated'].entries())await p.locator('#le-label-'+i).selectOption(v);
  await p.locator('#le-check').press('Enter');
  A.equal(await p.locator('#le-result').getAttribute('data-state'),'pass','parent lesson was not seeded');
  const priorSummary=p.locator('#lat-annex > summary');
  await priorSummary.press('Enter');
  await p.locator('#lat-ledger tbody tr').first().waitFor();
  await p.locator('#lat-case').selectOption('transfer');
  A.equal(await p.locator('#lat-case').inputValue(),'transfer','prior annex was not seeded');
  await priorSummary.press('Enter');
  A.equal(await p.locator('#lat-annex').getAttribute('open'),null);
  await twoFrames(p);
  return prior(p);
}

const prefix='ld-';
const q=(p,id)=>p.locator('#'+prefix+id);
const summary=p=>q(p,'annex').locator(':scope > summary');
const map=p=>q(p,'map');
const raw=p=>q(p,'observations');
const inspect=p=>q(p,'inspection');
const submit=p=>q(p,'check');
const receipt=p=>q(p,'result');
const samples=(p,g)=>raw(p).locator('[data-ld-group="'+g+'"][data-ld-index]');
const answer=p=>Promise.all(slots.map(k=>q(p,k).inputValue()));
const modeOf=mode=>mode==='touch'?'perspective':'native-fallback';

async function sizes(p,mode){
  const report=[];
  for(const width of [264,320,1366]){
    await p.setViewportSize({width,height:720});
    await twoFrames(p);
    const box=await q(p,'annex').evaluate(el=>{
      const rect=el.getBoundingClientRect();
      const controls=[el.querySelector('summary'),...el.querySelectorAll('button,select')].filter(n=>n?.getClientRects().length);
      return {viewport:[innerWidth,document.documentElement.scrollWidth],bounds:[rect.left,rect.right],
        ctrls:controls.map(n=>{const r=n.getBoundingClientRect();return [n.id||n.textContent.trim().slice(0,18),r.width,r.height,r.left,r.right];})};
    });
    A.deepEqual(box.viewport,[width,width],'horizontal overflow: '+JSON.stringify(box));
    A.ok(box.bounds[0]>=-.01&&box.bounds[1]<=width+.01,'annex extends beyond the viewport: '+JSON.stringify(box.bounds));
    A.ok(box.ctrls.length>=7,'native evidence, grading and case controls missing');
    for(const [name,w,h,l,r] of box.ctrls){
      A.ok(w>=43.99&&h>=43.99,'native hit control below 44px: '+[width,name,w,h].join(' '));
      A.ok(l>=-.01&&r<=width+.01,'clipped native control: '+[width,name,l,r].join(' '));
    }
    if(mode==='noCanvas')A.ok(await map(p).isHidden(),'cannot require Canvas after initialization failure');
    report.push({width,minimumNative:Math.min(...box.ctrls.flatMap(x=>x.slice(1,3)))});
  }
  return report;
}

async function hits(p){
  const loc=map(p);
  const geo=await loc.evaluate(el=>{
    const {width,height}=el.getBoundingClientRect();
    return {view:[width,height],targets:JSON.parse(el.dataset.ldHits||'[]')};
  });
  A.deepEqual(geo.targets.map(t=>t.group).sort(),['a','b'],'one projected control per cohort');
  const bounds=t=>[t.x-t.width/2,t.y-t.height/2,t.x+t.width/2,t.y+t.height/2];
  for(const t of geo.targets){
    A.ok(t.width>=43.99&&t.height>=43.99,'projected cohort target below 44px: '+JSON.stringify(t));
    const [l,u,r,d]=bounds(t);
    A.ok(l>=-.01&&u>=-.01&&r<=geo.view[0]+.01&&d<=geo.view[1]+.01,'projected target clipped: '+JSON.stringify(geo));
  }
  const [a,b]=geo.targets.map(bounds);
  A.ok(a[2]<=b[0]+.01||b[2]<=a[0]+.01||a[3]<=b[1]+.01||b[3]<=a[1]+.01,'cohort targets overlap');
  return geo.targets;
}
async function paint(p){
  const c=map(p);
  await twoFrames(p);
  return c.evaluate(el=>{
    const ctx=el.getContext('2d'), bytes=ctx.getImageData(0,0,el.width,el.height).data;
    let fingerprint=2166136261, opaque=0;
    for(let i=0;i<bytes.length;i++){
      fingerprint=Math.imul(fingerprint^bytes[i],16777619);
      if(i%4===3&&bytes[i]===255)opaque++;
    }
    return {fingerprint:fingerprint>>>0,opaque,pixels:bytes.length/4};
  });
}
async function select(p,k,value){
  const n=q(p,k);
  const idx=await n.evaluate((el,v)=>[el.selectedIndex,[...el.options].findIndex(o=>o.value===v)],value);
  A.ok(idx[0]>=0&&idx[1]>=0,'missing native option: '+k+'/'+value);
  if(idx[0]!==idx[1]){
    const log0=await p.evaluate(()=>m434qa.changes.length);
    await n.focus();
    for(let i=0;i<Math.abs(idx[1]-idx[0]);i++)await p.keyboard.press(idx[1]>idx[0]?'ArrowDown':'ArrowUp');
    const got=await p.evaluate(i=>m434qa.changes.slice(i).at(-1),log0);
    A.ok(got&&got[0]===prefix+k&&got[2]===value,'not a trusted native change: '+JSON.stringify(got));
  }
  A.equal(await n.inputValue(),value,k);
}
async function tabVisible(p,loc,from){
  await from.focus();
  let steps=0;
  while(!await loc.evaluate(el=>el===document.activeElement)&&steps<25){await p.keyboard.press('Tab');steps++;}
  A.ok(steps>0&&steps<25,'Tab did not reach '+await loc.getAttribute('id'));
  const ring=await loc.evaluate(n=>{
    const s=getComputedStyle(n);
    return [n.matches(':focus-visible'),s.outlineStyle,parseFloat(s.outlineWidth)];
  });
  A.ok(ring[0]&&ring[1]!=='none'&&ring[2]>=2,'lost visible focus: '+JSON.stringify(ring));
  return steps;
}
async function clear(p){
  A.ok(await receipt(p).isHidden(),'old receipt remained visible');
  A.equal(await receipt(p).locator('[data-field]').count(),0,'old grading criteria were left in the hidden DOM');
}
async function blank(p){
  A.deepEqual(await answer(p),['','',''],'selection should not carry across cases');
  A.equal(await q(p,'reveal').getAttribute('aria-pressed'),'false','raw view must be opt-in per case');
  A.ok(await raw(p).isHidden(),'raw records revealed without action');
  A.equal(await q(p,'rows').locator('tr').count(),0,'unrevealed raw records remained in the DOM');
  A.ok(await submit(p).isDisabled(),'empty case can submit');
  A.deepEqual(JSON.parse(await map(p).getAttribute('data-ld-hits')||'[]'),[],'unrevealed projection is actionable');
  await clear(p);
}
async function grade(p,want,mode){
  A.ok(await submit(p).isEnabled(),'complete and revealed submission not allowed');
  await fire(submit(p),mode);
  A.ok(await receipt(p).isVisible(),'no explicit grading receipt');
  A.equal(await receipt(p).getAttribute('data-state'),want.every(Boolean)?'pass':'retry');
  const rows=await receipt(p).locator('[data-field]').evaluateAll(elements=>elements.map(e=>
    [e.dataset.field,e.dataset.pass,e.textContent.trim()]));
  A.equal(rows.length,3,'grading receipt should have one result per criterion');
  for(const [i,k] of slots.entries()){
    const r=rows.find(row=>row[0]===k);
    A.ok(r&&r[1]===String(want[i]),'wrong independent grade '+k+': '+JSON.stringify(rows));
    A.match(r[2],/\p{Script=Han}/u,'localized explanation missing for '+k);
  }
  return rows.map(([k,v])=>({criterion:k,pass:v==='true'}));
}
async function corrected(p,key,value){
  await select(p,key,value);
  await clear(p);
}
async function sampleValues(p,g){
  return samples(p,g).evaluateAll(nodes=>nodes.sort((a,b)=>Number(a.dataset.ldIndex)-Number(b.dataset.ldIndex))
    .map((n,i)=>{
      const explicit=n.dataset.ldValue;
      const printed=Array.from(n.textContent.matchAll(/(\d+)\s*(?:ms|毫秒)/ig)).at(-1)?.[1];
      return [Number(n.dataset.ldIndex),explicit??printed??null,n.getAttribute('aria-label'),n.textContent.trim()];
    }));
}
async function readRaw(p,f,mode){
  const groups={};
  A.ok(await raw(p).isVisible(),'raw source inaccessible after reveal');
  A.equal(await raw(p).locator('table thead th[scope=col]').count(),3,'raw evidence needs a native labeled table');
  const hitboxes=await raw(p).locator('tbody button').evaluateAll(nodes=>nodes.map(node=>{
    const box=node.getBoundingClientRect();return [box.width,box.height,box.left,box.right,innerWidth];
  }));
  A.equal(hitboxes.length,12);
  A.ok(hitboxes.every(([w,h,l,r,vp])=>w>=43.99&&h>=43.99&&l>=-.01&&r<=vp+.01),
    'raw native target smaller than 44px or clipped: '+JSON.stringify(hitboxes));
  for(const g of ['a','b']){
    const rows=await sampleValues(p,g);
    A.deepEqual(rows.map(row=>row[0]),[0,1,2,3,4,5],'raw record index missing or repeated');
    A.deepEqual(rows.map(row=>row[1]===null?null:Number(row[1])),f[g],'raw values do not match the independent fixture '+g+': '+JSON.stringify(rows));
    A.ok(rows.every(row=>new RegExp('(?:^|\\D)'+row[1]+'\\s*(?:ms|毫秒)','i').test(row[3])||row[2]&&new RegExp('(?:^|\\D)'+row[1]+'\\s*(?:ms|毫秒)','i').test(row[2])),
      'sample values not visible or represented in an accessible name for '+g+': '+JSON.stringify(rows));
    groups[g]=rows.map(row=>Number(row[1]));
  }
  if(mode==='noCanvas')A.ok(await map(p).isHidden());
  return groups;
}

async function sampleStatus(p,g,i,ms,threshold){
  const report=await inspect(p).textContent();
  A.ok(new RegExp('(?:^|\\W)'+g+'\\s*(?:组|·|系|排|/|[：:])','i').test(report),'inspection did not identify group '+g+': '+report);
  A.match(report,new RegExp('(?:^|\\D)'+ms+'\\s*(?:ms|毫秒)','i'),'inspection did not identify exact source value: '+report);
  A.match(report,new RegExp('(?:^|\\D)'+(i+1)+'(?:\\D|$)'),'inspection did not identify distinct record at repeated value: '+report);
  if(ms===threshold)A.match(report,/正好.{0,18}界线.{0,6}计入/,'exact-threshold source record must count');
  else if(ms<threshold)A.match(report,/低于.{0,18}不计入/,'below-threshold source record must not count');
  else {
    A.match(report,/计入/,'above-threshold source record must count');
    A.doesNotMatch(report,/不计入/);
  }
  A.equal(await samples(p,g).nth(i).getAttribute('aria-pressed'),'true','selected observation not exposed to assistive technology');
  return report.trim();
}
async function rack(p,g,i,ms,threshold){
  const c=map(p);
  await c.scrollIntoViewIfNeeded();
  const t=(await hits(p)).find(t=>t.group===g);
  const before=await p.evaluate(()=>m434qa.touch.filter(id=>id==='ld-map').length);
  await c.tap({position:{x:t.x,y:t.y}});
  A.equal(await p.evaluate(()=>m434qa.touch.filter(id=>id==='ld-map').length),before+1,'expected genuine coordinate touch');
  return sampleStatus(p,g,i,ms,threshold);
}
async function openEvidence(p,id,mode,width){
  const f=facts[id];
  await p.setViewportSize({width,height:720});
  await twoFrames(p);
  await blank(p);
  A.equal(await q(p,id).getAttribute('aria-pressed'),'true','did not switch to '+id);
  const aggregates=await q(p,'summary-numbers').locator('[data-ld-summary]').evaluateAll(cards=>cards.map(card=>
    [card.dataset.ldSummary,card.textContent.trim()]));
  A.deepEqual(aggregates.map(([group])=>group),['a','b']);
  for(const [,label] of aggregates){
    A.match(label,new RegExp('6\\s*条.*均值\\s*'+f.mean+'\\s*ms'));
    A.doesNotMatch(label,/计入|界线|更多/,'aggregate gave away distribution answer');
  }
  A.match(await q(p,'threshold').textContent(),new RegExp('≥\\s*'+f.threshold+'\\s*ms'));
  const priorPaint=mode==='touch'?await paint(p):null;
  await fire(q(p,'reveal'),mode);
  A.equal(await q(p,'reveal').getAttribute('aria-pressed'),'true','reveal did not open raw evidence');
  const got=await readRaw(p,f,mode);
  await clear(p);
  A.ok(await submit(p).isDisabled(),'absence of draft was allowed to grade');
  const reports={a:[],b:[]};
  let minProjected=null,outsideRackUnchanged=null;
  if(mode==='touch'){
    const nextPaint=await paint(p);
    A.ok(priorPaint.opaque>0&&nextPaint.opaque>0,'expected an actual Canvas raster before/after reveal');
    A.notEqual(nextPaint.fingerprint,priorPaint.fingerprint,'evidence reveal did not redraw Canvas');
    minProjected=Math.min(...(await hits(p)).flatMap(t=>[t.width,t.height]));
    for(const g of ['a','b'])for(const [i,ms] of f[g].entries())reports[g].push(await rack(p,g,i,ms,f.threshold));
    const point={x:2,y:2}, targets=await hits(p);
    A.ok(targets.every(t=>Math.abs(point.x-t.x)>t.width/2||Math.abs(point.y-t.y)>t.height/2),'neutral tap landed in a rack');
    const last=await inspect(p).textContent();
    const start=await p.evaluate(()=>m434qa.touch.filter(id=>id==='ld-map').length);
    await map(p).tap({position:point});
    A.equal(await p.evaluate(()=>m434qa.touch.filter(id=>id==='ld-map').length),start+1,'neutral test must tap the actual canvas');
    A.equal(await inspect(p).textContent(),last,'click outside rack altered the selected record');
    outsideRackUnchanged=true;
  }else{
    await tabVisible(p,samples(p,'a').first(),q(p,'reveal'));
    for(const g of ['a','b'])for(const [i,ms] of f[g].entries()){
      const node=samples(p,g).nth(i);
      const n=await p.evaluate(()=>m434qa.keys.length);
      await node.press(i%2?'Space':'Enter');
      const key=await p.evaluate(i=>m434qa.keys.slice(i).at(-1),n);
      A.ok(key&&['Enter',' '].includes(key[1]),'native inspection was not trusted keyboard input');
      reports[g].push(await sampleStatus(p,g,i,ms,f.threshold));
    }
  }
  for(const g of ['a','b']){
    A.equal(new Set(reports[g]).size,6,'inspection collapsed separate observations with equal numeric values');
  }
  A.deepEqual(await answer(p),['','',''],'looking at evidence was treated as answer input');
  return {observations:got,reportByRecord:reports,minimumProjected:minProjected,outsideRackUnchanged};
}
async function rehearse(p,id,mode){
  const f=facts[id],foils={};
  await select(p,'mean',id==='guide'?'a':'same');
  A.ok(await submit(p).isDisabled(),'partial answer should not be accepted');
  await select(p,'tail',id==='guide'?f.answer:facts.guide.answer);
  await select(p,'claim','sample');
  foils[id==='guide'?'differentMean':'guideCopyOrStrictBoundary']=await grade(p,id==='guide'?[false,true,true]:[true,false,true],mode);
  if(id==='guide'){
    await corrected(p,'mean','same');
    await corrected(p,'tail','same');
    foils.sameTail=await grade(p,[true,false,true],mode);
    await corrected(p,'tail',f.answer);
    await corrected(p,'claim','population');
    foils.population=await grade(p,[true,true,false],mode);
    await corrected(p,'claim','causal');
    foils.causal=await grade(p,[true,true,false],mode);
    await corrected(p,'claim','sample');
  }else await corrected(p,'tail',f.answer);
  const passed=await grade(p,[true,true,true],mode);
  await fire(q(p,'reveal'),mode);
  A.ok(await raw(p).isHidden(),'raw views did not close');
  A.ok(await submit(p).isDisabled(),'collapsed evidence still permits grading');
  await clear(p);
  await fire(q(p,'reveal'),mode);
  A.ok(await raw(p).isVisible());
  await clear(p);
  return {passed,foils,threshold:f.threshold,observedCounts:f.tail,strictCounts:f.strict};
}

async function one(browser,origin,obs,mode){
  const {p,context,requested}=await fresh(browser,origin,obs,mode,prefix);
  try {
    const ann=q(p,'annex');
    A.equal(await ann.count(),1,'missing optional distribution annex');
    A.equal(await ann.getAttribute('open'),null,'distribution annex opened without the player');
    const url0=p.url();
    A.deepEqual(requested,[],'new assets loaded on cold room entry');
    const original=await seedPrior(p);
    A.deepEqual(requested,[],'loading & editing the previous exercises should not load the new assets');
    A.deepEqual(await diary(p),silent);
    await fire(summary(p),mode);
    await q(p,'reveal').waitFor();
    if(mode==='touch')await map(p).waitFor();
    else A.ok(await map(p).isHidden(),'noCanvas should present native alternative');
    A.equal(await map(p).getAttribute('data-renderer'),modeOf(mode));
    A.deepEqual([...requested].sort(),[...assets].sort(),'only the expected CSS + two modules may be fetched, each once');
    let initialKeyboardTabs=null;
    if(mode==='noCanvas')initialKeyboardTabs=await tabVisible(p,q(p,'guide'),summary(p));
    const layout=await sizes(p,mode);
    const guideEvidence=await openEvidence(p,'guide',mode,264);
    const guide=await rehearse(p,'guide',mode);
    await fire(q(p,'transfer'),mode);
    const transferEvidence=await openEvidence(p,'transfer',mode,320);
    const transfer=await rehearse(p,'transfer',mode);
    await fire(q(p,'guide'),mode);
    await blank(p);
    await fire(summary(p),mode);
    A.equal(await ann.getAttribute('open'),null);
    if(mode==='noCanvas')A.equal(await summary(p).evaluate(node=>node===document.activeElement),true,
      'closing via keyboard should leave focus on the native summary');
    A.deepEqual(await prior(p),original,'M434 modified base room or existing M423 observations/draft');
    A.equal(p.url(),url0,'scene navigation changed the address');
    A.deepEqual(await diary(p),silent,'distribution exercise must not initiate audio, persistence, history, database or beacon');
    A.deepEqual([...requested].sort(),[...assets].sort(),'case change reloaded the annex assets');
    const events=await p.evaluate(()=>({
      canvasTaps:m434qa.touch.filter(id=>id==='ld-map').length,
      nativeSelects:m434qa.changes.filter(([id])=>id.startsWith('ld-')).length,
      audioAttempts:m434qa.audio.length+m434qa.play.length,
      nativeKeys:m434qa.keys.filter(([id,key])=>id.startsWith('ld-')&&[' ','Enter','ArrowUp','ArrowDown','Tab'].includes(key)).length
    }));
    if(mode==='touch')A.equal(events.canvasTaps,26,'expected 24 trusted source taps and 2 off-rack guards');
    else {
      A.equal(events.canvasTaps,0);
      A.ok(events.nativeSelects>=10&&events.nativeKeys>=30,'no complete native keyboard path: '+JSON.stringify(events));
    }
    A.equal((await p.reload())?.status(),200);
    A.equal(await ann.getAttribute('open'),null,'page reload did not restore collapsed practice');
    A.deepEqual(await diary(p),silent,'old draft persisted across reload');
    await fire(summary(p),mode);
    await q(p,'reveal').waitFor();
    await blank(p);
    return {mode,layout,events,initialKeyboardTabs,guide:{...guide,...guideEvidence},
      transfer:{...transfer,...transferEvidence},parentAndM423Unchanged:true,coldReload:true,lazyRequests:assets};
  } finally {await context.close();}
}

(async()=>{
  assertOracle();
  let browser,local;
  try {
    local=await host();
    browser=await Type.launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
      args:engine==='chromium'?['--disable-dev-shm-usage']:[]});
    const observed={errors:[],http:[],external:[],methods:[],media:[]};
    const variants=[];
    for(const mode of ['touch','noCanvas'])variants.push(await one(browser,local.origin,observed,mode));
    A.deepEqual(observed,{errors:[],http:[],external:[],methods:[],media:[]});
    console.log(JSON.stringify({engine,version:browser.version(),serve:process.env.QA_STATIC_DIR?'static':'source',
      variants,observed,populationInferenceVerified:false,causalityVerified:false,humanData:false}));
  } finally {
    await browser?.close();
    if(local?.server.listening)await new Promise((yes,no)=>local.server.close(e=>e?no(e):yes()));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
