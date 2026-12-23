// Real-browser DOM evidence for the Cadence saved-row cache. No timing or device claim.
// EXPECT_ROW_RETENTION=0 validates the reproducible, exact pre-change behavior.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events'),PW=require('playwright');
const tree=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const {paintedCadenceFrame}=require(path.join(tree,'qa/cadence-workshop-frame.cjs'));
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5574),origin='http://127.0.0.1:'+port;
const expected=process.env.EXPECT_ROW_RETENTION??'1';
assert.ok(['0','1'].includes(expected));
const retained=expected==='1',q=p=>k=>p.locator('#cad-'+k);
const FIELDS=['promised','actual','outcome','grouping','bassBefore','bassAt','sopranoBefore','sopranoAt'];
const row=(p,field)=>q(p)('rows').locator('[data-field="'+field+'"]');
const SOURCES={a:{promised:16,actual:16,outcome:'deceptive',grouping:'backward'},b:{promised:16,actual:24,outcome:'evaded',grouping:'forward'}};
const common={bassBefore:'b3',bassAt:'b4',sopranoBefore:'s7',sopranoAt:'s8'};
async function accessibleRows(p){
 const list=p.getByRole('list',{name:'自己写入的边界与事件'});
 assert.equal(await list.count(),1);
 assert.equal(await list.getByRole('listitem').count(),FIELDS.length);
}

async function boot(browser,{w=1440,h=900,touch=false,noCanvas=false,forced=false}={}){
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:touch,reducedMotion:'reduce',
  forcedColors:forced?'active':'none',serviceWorkers:'block'});
 const remote=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.url().startsWith(origin+'/')&&r.status()>=400)errors.push('HTTP '+r.status());});
 await p.route('**/*',route=>{
  const req=route.request();
  if(req.method()==='GET'&&req.url().startsWith(origin+'/'))return route.continue();
  remote.push(req.method());return route.abort();
 });
 await p.addInitScript(({noCanvas})=>{
  const audit={context:0,pointerUps:0,touchUps:0,enterCanvas:0,commitClicks:0,marks:0};let saved,observer,records=[];
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  const C=window.AudioContext||window.webkitAudioContext;
  if(C){
   const Cap=class extends C{constructor(...a){super(...a);audit.context++;}};
   if(window.AudioContext)window.AudioContext=Cap;else window.webkitAudioContext=Cap;
  }
  document.addEventListener('pointerup',e=>{
   if(e.isTrusted&&e.target.id==='cad-canvas'){audit.pointerUps++;if(e.pointerType==='touch')audit.touchUps++;}
  },true);
  document.addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Enter'&&e.target.id==='cad-canvas')audit.enterCanvas++;},true);
  document.addEventListener('click',e=>{if(e.isTrusted&&e.target.id==='cad-commit')audit.commitClicks++;},true);
  const current=()=>[...document.querySelector('#cad-rows').children].map(el=>
   ({el,key:el.dataset.field,value:el.getAttribute('data-value'),text:el.textContent}));
  window.__cadRowsQA={
   audit,
   begin(){
    const list=document.querySelector('#cad-rows');
    observer?.disconnect();records=[];saved=current();
    observer=new MutationObserver(m=>records.push(...m));
    observer.observe(list,{subtree:true,childList:true,attributes:true,characterData:true});
   },
   finish(){
    const list=document.querySelector('#cad-rows'),after=current();
    records.push(...observer.takeRecords());observer.disconnect();
    const touched=new Set();let rootReplacement=0;
    for(const m of records){
     if(m.target===list&&m.type==='childList'){rootReplacement++;continue;}
     const owner=m.target.nodeType===1?m.target:m.target.parentElement;
     const k=owner?.closest('[data-field]')?.dataset.field;if(k)touched.add(k);
    }
    const out={keys:after.map(x=>x.key),same:after.map((x,i)=>x.el===saved[i]?.el),
     values:Object.fromEntries(after.map(x=>[x.key,x.value])),changed:after.map((x,i)=>saved[i]?.value!==x.value||saved[i]?.text!==x.text?x.key:null).filter(Boolean),
     touched:[...touched],rootReplacement,mutationCount:records.length};
    saved=null;return out;
   },
  };
 },{noCanvas});
 assert.equal((await p.goto(origin+'/cadence-workshop.html')).status(),200);
 const r=q(p);
 await r('rows').locator('[data-field]').last().waitFor();
 await accessibleRows(p);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
 assert.equal(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
 if(forced)assert.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),true);
 assert.equal(await r('canvas').isVisible(),!noCanvas&&!forced);
 return {p,r,assertClean(){assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);}};
}
const snapshot=p=>p.evaluate(()=>({...window.__cadRowsQA.audit}));
const sample=(p,doAction)=>p.evaluate(()=>window.__cadRowsQA.begin()).then(async()=>{
 await doAction();
 return p.evaluate(()=>window.__cadRowsQA.finish());
});
const sameKeys=(actual,expected)=>assert.deepEqual([...actual].sort(),[...expected].sort());
function requireTransition(r,changed=[],{baseline=true,label}={}){
 assert.deepEqual(r.keys,FIELDS);
 sameKeys(r.changed,changed);
 if(retained){
  assert.equal(r.same.every(Boolean),true,label+' must retain each keyed LI');
  assert.equal(r.rootReplacement,0,label+' must not replace row container children');
  sameKeys(r.touched,changed);
  if(!changed.length)assert.equal(r.mutationCount,0,label+' must not rewrite rows with equal presentation');
 } else if(baseline){
  assert.equal(r.same.some(Boolean),false,label+' must reproduce pre-change full row replacement');
  assert.ok(r.rootReplacement>=1,label+' baseline did not mutate row container');
 }
}
async function sealed(p){
 const r=q(p);
 assert.ok(await r('notation-panel').isHidden());assert.ok(await r('check').isDisabled());
 assert.ok(await r('play-promised').isDisabled());assert.ok(await r('play-actual').isDisabled());
 assert.equal(await r('notation-data').locator('[data-event]').count(),0);
 assert.equal(await r('score').locator('[data-event],[data-midi]').count(),0);
 assert.equal(await r('result').getAttribute('data-pass'),null);
}
async function liveRaw(p,take){
 const r=q(p);
 assert.ok(await r('notation-panel').isVisible());assert.equal(await r('notation-data').locator('[data-event]').count(),40);
 assert.equal(await r('score').locator('[data-event]').count(),40);
 assert.equal(await r('score').locator('[data-event="s8"]').getAttribute('data-midi'),take==='a'?'72':'76');
 assert.equal(await r('score').locator('[data-event="s9"]').getAttribute('data-at'),take==='a'?'20':'17');
}
async function genuineTick(p,tick){
 const r=q(p),cv=r('canvas');await paintedCadenceFrame(p,{bitmap:false});
 const at=()=>p.evaluate(async tick=>{
  const cv=document.getElementById('cad-canvas'),rect=cv.getBoundingClientRect();
  const [{publicMeta,newDraft},{projectCadenceWorkshop}]=await Promise.all([
   import('/src/cadence-workshop-model.js'),import('/src/cadence-workshop-scene.js')]);
  const view={meta:publicMeta('guide'),draft:newDraft('guide','a'),tool:'promised',selection:{tick:null},raw:null};
  const h=projectCadenceWorkshop(cv.clientWidth,cv.clientHeight,view,{page:0,area:'choices'}).controls.find(x=>x.kind==='tick'&&x.tick===tick);
  if(!h)return null;
  const x=rect.left+cv.clientLeft+h.x,y=rect.top+cv.clientTop+h.y;
  return {x,y,w:h.w,h:h.h,hit:document.elementFromPoint(x,y)===cv};
 },tick);
 let loc=await at();
 if(loc&&!loc.hit){await p.evaluate(y=>scrollBy(0,y-innerHeight*.73),loc.y);loc=await at();}
 assert.ok(loc?.hit&&loc.w>=44&&loc.h>=44,JSON.stringify(loc));
 await p.touchscreen.tap(loc.x,loc.y);
}
async function set(p,tool,value){
 const r=q(p);await r('tool').selectOption(tool);
 const menu=['promised','actual'].includes(tool)?'tick':['outcome','grouping'].includes(tool)?'choice':'event';
 await r(menu).selectOption(String(value));await r('commit').press('Enter');
}
async function fillGuide(p,take){
 for(const [tool,val] of Object.entries({...SOURCES[take],...common}))await set(p,tool,val);
 await q(p)('check').press('Enter');
 assert.equal(await q(p)('result').getAttribute('data-pass'),'true');
 assert.equal(await q(p)('result').getAttribute('data-evidence'),'score-assisted');
}
async function typeFirst(p){
 const cv=q(p)('canvas');await paintedCadenceFrame(p,{bitmap:false});
 await cv.focus();await cv.press('ArrowRight');
 assert.match(await q(p)('preview').textContent(),/第 1 小节第 1 拍/);
 await cv.press('Enter');
}
async function desktop(browser){
 const {p,r,assertClean}=await boot(browser);
 try{
  await sealed(p);
  const first=await sample(p,()=>typeFirst(p));
  requireTransition(first,[],{label:'trusted Canvas keyboard preselection'});
  assert.ok((await snapshot(p)).enterCanvas>=1);
  assert.equal(await r('tick').inputValue(),'0');
  assert.match(await r('selection').textContent(),/尚未写入/);
  assert.equal(await row(p,'promised').getAttribute('data-value'),null);
  const write=await sample(p,()=>r('commit').press('Enter'));
  requireTransition(write,['promised'],{label:'real keyboard commit'});
  assert.equal(write.values.promised,'0');
  assert.deepEqual(await r('score').locator('[data-marker]').evaluateAll(x=>x.map(n=>[n.dataset.marker,n.dataset.tick])),[['promised','0']]);
  await sealed(p);
  requireTransition(await sample(p,()=>r('commit').press('Enter')),[],{label:'duplicate no-op commit'});
  await set(p,'actual',1);
  const aOpen=await sample(p,()=>r('notation-toggle').press('Enter'));
  requireTransition(aOpen,[],{label:'explicit notation reveal'});
  await liveRaw(p,'a');
  await r('tool').selectOption('sopranoAt');
  await r('event').selectOption('s9');
  const markA=await sample(p,()=>r('commit').press('Enter'));
  requireTransition(markA,['sopranoAt'],{label:'trusted evidence commit'});
  assert.equal(markA.values.sopranoAt,'s9');
  assert.match(await row(p,'sopranoAt').textContent(),/第 3 小节第 3 拍$/);
  requireTransition(await sample(p,()=>r('notation-toggle').press('Enter')),[],{label:'hide previously revealed score'});
  assert.ok(await r('notation-panel').isHidden());
  assert.equal(await r('score').locator('[data-event]').count(),0);
  await r('check').press('Enter');
  assert.equal(await r('result').getAttribute('data-evidence'),'score-assisted');
  const b=await sample(p,()=>r('take').selectOption('b'));
  requireTransition(b,['promised','actual','sopranoAt'],{label:'new take clears old committed display'});
  assert.ok(Object.values(b.values).every(x=>x===null));
  await sealed(p);
  await r('notation-toggle').press('Enter');await liveRaw(p,'b');
  await set(p,'sopranoAt','s9');
  assert.match(await row(p,'sopranoAt').textContent(),/第 3 小节第 1 拍后半$/);
  await r('notation-toggle').press('Enter');
  const restored=await sample(p,()=>r('take').selectOption('a'));
  requireTransition(restored,['promised','actual','sopranoAt'],{label:'same event ID gets its original take-specific clock label'});
  assert.equal(restored.values.sopranoAt,'s9');
  assert.match(await row(p,'sopranoAt').textContent(),/第 3 小节第 3 拍$/);
  assert.ok(await r('notation-panel').isHidden());
  assert.equal(await r('score').locator('[data-event]').count(),0);
  await fillGuide(p,'a');assert.ok(await r('transfer').isDisabled());
  await r('take').selectOption('b');await fillGuide(p,'b');assert.ok(await r('transfer').isEnabled());
  const newCase=await sample(p,()=>r('transfer').press('Enter'));
  requireTransition(newCase,FIELDS,{label:'new independent case clears all prior case evidence'});
  assert.ok(Object.values(newCase.values).every(x=>x===null));await sealed(p);
  await r('guide').press('Enter');await r('take').selectOption('b');
  const reset=await sample(p,()=>r('reset').press('Enter'));
  requireTransition(reset,FIELDS,{label:'reset clears draft, not the disclosure designation'});
  assert.ok(Object.values(reset.values).every(x=>x===null));
  assert.ok(await r('notation-panel').isHidden());assert.equal(await r('score').locator('[data-event]').count(),0);
  await r('check').press('Enter');
  assert.equal(await r('result').getAttribute('data-pass'),'false');
  assert.equal(await r('result').getAttribute('data-evidence'),'score-assisted');
  assert.equal((await snapshot(p)).context,0,'written QA must not invent listening');
  await accessibleRows(p);
  assertClean();
  return {mode:'trusted-desktop-canvas-keyboard',preselect:first,changedCommit:write,sameIDChangedTakeLabel:true,newCase:true,revealAndReset:true,nonvocalWrittenOnly:true};
 }finally{await p.close();}
}
async function alternate(browser,{touch=false,noCanvas=false,forced=false}={}){
 const {p,r,assertClean}=await boot(browser,{w:touch?320:390,h:touch?568:480,touch,noCanvas,forced});
 try{
  await sealed(p);
  const tick=touch?1:2;
  const pre=await sample(p,()=>touch?genuineTick(p,tick):r('tick').selectOption(String(tick)));
  requireTransition(pre,[],{label:touch?'trusted compact Canvas touch preselection':'native fallback form preselection'});
  assert.equal(await r('tick').inputValue(),String(tick));assert.equal(await row(p,'promised').getAttribute('data-value'),null);
  if(touch){
   assert.ok((await snapshot(p)).touchUps>=1);
   await r('return-controls').tap();
   assert.equal(await p.evaluate(()=>document.activeElement?.id),'cad-controls');
   await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement?.id),'cad-take');
  }
  const commit=await sample(p,()=>touch?r('commit').tap():r('commit').press('Enter'));
  requireTransition(commit,['promised'],{label:'explicit compact/fallback commit'});
  assert.equal(commit.values.promised,String(tick));
  assert.equal(await r('score').locator('[data-marker=promised]').getAttribute('data-tick'),String(tick));
  assert.ok((await snapshot(p)).commitClicks>=1);
  await sealed(p);
  const reveal=await sample(p,()=>r('notation-toggle').press('Enter'));
  requireTransition(reveal,[],{label:'compact explicit reveal'});await liveRaw(p,'a');
  assert.equal((await snapshot(p)).context,0);
  assertClean();
  return {mode:touch?'trusted-compact-canvas-touch':forced?'forced-colors-native':'no-canvas-native',preselect:pre,changedCommit:commit,sameWrittenSemantics:true};
 }finally{await p.close();}
}
(async()=>{
 assert.ok(['chromium','webkit'].includes(engine));
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});
 let browser;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Loopback start failed');})]);
  browser=await PW[engine].launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{} )});
  const paths=[await desktop(browser),await alternate(browser,{touch:true}),await alternate(browser,{noCanvas:true})];
  if(engine==='chromium')paths.push(await alternate(browser,{forced:true}));
  console.log(JSON.stringify({engine,version:browser.version(),expectedRetention:retained,paths,
   performanceMeasured:false,physicalDeviceAcceptance:false}));
 }finally{await browser?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
