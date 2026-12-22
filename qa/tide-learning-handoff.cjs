'use strict';
// Same-page first-visit workflow, independent of the game's grade/timing models.
// The test observes native Web Audio scheduling, not physical sound or learning.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile,realpath}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||0);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const tick=(p,n)=>p.locator('[data-tick="'+n+'"]');
const cell=(p,n)=>p.locator('[data-ctb-cell="'+n+'"]');
const base=(p,id)=>p.locator('#ct-'+id);
const blind=(p,id)=>p.locator('#ctb-'+id);
const good=[0,3,6,9],wrong=[1,4,7,10];

async function serve(){
 const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(path==='/favicon.ico')return res.writeHead(204).end();
   const file=await realpath(resolve(root,'.'+path));
   if(!file.startsWith(root+sep))return res.writeHead(404).end();
   const bytes=await readFile(file);
   res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream',
    'Content-Length':bytes.length,'Cache-Control':'no-store'});
   res.end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
 return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((yes,no)=>
  server.close(err=>err?no(err):yes()))};
}
function observe(noCanvas){
 const q=window.tideHandoffQA={keys:[],clicks:[],starts:[],stops:[],peaks:[],contexts:0};
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 const tag=e=>e.target.id||e.target.getAttribute?.('data-tick')||e.target.getAttribute?.('data-ctb-cell')||
  e.target.getAttribute?.('data-ctb-take')||e.target.className;
 document.addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Enter')q.keys.push(tag(e));},true);
 document.addEventListener('click',e=>{if(e.isTrusted)q.clicks.push(tag(e));},true);
 const nativeContexts=new WeakMap(),contextId=c=>{
  if(!nativeContexts.has(c))nativeContexts.set(c,++q.contexts);
  return nativeContexts.get(c);
 };
 const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
 const oscillatorIds=new WeakMap();
 OscillatorNode.prototype.start=function(when,...rest){
  const r=start.call(this,when,...rest);
  const id=q.starts.length+1;
  oscillatorIds.set(this,id);
  q.starts.push({id,when,clock:this.context.currentTime,context:contextId(this.context),hz:this.frequency.value});
  return r;
 };
 OscillatorNode.prototype.stop=function(...args){
  const r=stop.call(this,...args);
  q.stops.push({id:oscillatorIds.get(this),when:args[0]??null,clock:this.context.currentTime});
  return r;
 };
 const ramp=AudioParam.prototype.linearRampToValueAtTime;
 AudioParam.prototype.linearRampToValueAtTime=function(value,when){
  const answer=ramp.call(this,value,when);
  q.peaks.push({value,when});
  return answer;
 };
}
async function usingPage(browser,app,noCanvas,run){
 const context=await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce',
  serviceWorkers:'block',hasTouch:true});
 try{
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(5500);
  page.on('pageerror',e=>errors.push('uncaught: '+e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text());});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await context.route('**/*',r=>{
   const q=r.request();
   if(['GET','HEAD'].includes(q.method())&&new URL(q.url()).origin===app.origin)return r.continue();
   errors.push('off origin/method: '+q.method()+' '+q.url());return r.abort();
  });
  await page.addInitScript(observe,noCanvas);
  assert.equal((await page.goto(app.origin+'/compound-tide.html')).status(),200);
  await tick(page,11).waitFor();
  assert.deepEqual(await page.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth]),
   [320,568,320]);
  const timeOrigin=await page.evaluate(()=>performance.timeOrigin);
  const result=await run(page),url=new URL(page.url());
  assert.deepEqual([url.origin,url.pathname,url.search,await page.evaluate(()=>performance.timeOrigin)],
   [app.origin,'/compound-tide.html','',timeOrigin],'handoff changed documents or passed URL parameters');
  assert.deepEqual(errors,[],'browser or resource error');
  return result;
 }finally{await context.close();}
}

const counters=p=>p.evaluate(()=>[tideHandoffQA.starts.length,tideHandoffQA.stops.length,
 tideHandoffQA.peaks.length,tideHandoffQA.contexts,tideHandoffQA.keys.length,tideHandoffQA.clicks.length]);
async function enter(p,locator,expected,{skip=false}={}){
 const before=await counters(p);
 await locator.press('Enter');
 const routed=await p.evaluate(([key,click])=>[tideHandoffQA.keys.slice(key),tideHandoffQA.clicks.slice(click)],before.slice(4));
 assert.deepEqual(routed[0],[expected],'not one genuine keyboard action');
 if(!skip)assert.deepEqual(routed[1],[expected],'not one genuine activation');
}
async function focused(p,id){
 await p.waitForFunction(id=>document.activeElement?.id===id,id);
}
const stable=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const marks=(p,selector,attribute)=>p.locator(selector+'[aria-pressed="true"]').evaluateAll((ns,attr)=>
 ns.map(n=>Number(n.getAttribute(attr))).sort((a,b)=>a-b),attribute);
const baseMarks=p=>marks(p,'[data-tick]','data-tick');
const blindMarks=p=>marks(p,'[data-ctb-cell]','data-ctb-cell');
async function setMarks(p,ns,get){
 for(const n of ns)await enter(p,get(p,n),String(n));
}
async function baseState(p){
 return {marks:await baseMarks(p),caseName:await base(p,'case').textContent(),
  result:await base(p,'result').textContent(),proof:await base(p,'proof').textContent(),
  feedback:await base(p,'feedback').isVisible()};
}
async function notOffered(p){
 assert.ok(await base(p,'blind-continue').isHidden(),'contextual action revealed without current final pass');
 assert.ok(await base(p,'blind-open').isVisible(),'ungated footer disappeared');
}
async function noBlindScore(p){
 assert.ok(await blind(p,'feedback').isHidden());
 assert.equal(await blind(p,'feedback').textContent(),'');
 assert.doesNotMatch(await blind(p,'root').innerText(),/(?:[236]\/8|3\/4|2\s*\+\s*2|3\s*\+\s*3|BPM)/);
}
async function openBlind(p,opener){
 const before=await counters(p);
 await enter(p,base(p,opener),'ct-'+opener);
 await blind(p,'controls').waitFor();await focused(p,'ctb-controls');
 assert.equal(await base(p,opener).getAttribute('aria-expanded'),'true');
 assert.equal(await base(p,opener==='blind-open'?'blind-continue':'blind-open').getAttribute('aria-expanded'),'false');
 assert.ok(await base(p,'base').isHidden());
 assert.ok(await base(p,'original-tag').isHidden());
 assert.equal(await p.locator('.ct-skip').getAttribute('href'),'#ctb-controls');
 const skip=p.locator('.ct-skip');
 await enter(p,skip,'ct-skip',{skip:true});await focused(p,'ctb-controls');
 await stable(p);
 const end=await counters(p);
 assert.equal(end[0],before[0],'opening comparison autoplayed');
 assert.equal(end[3],before[3],'opening comparison started a new audio context');
 return {before,end};
}
async function blankBlind(p){
 await noBlindScore(p);
 assert.equal(await p.locator('[data-ctb-cell]').count(),12);
 assert.deepEqual(await blindMarks(p),[],'base anchors gave comparison marks');
 assert.ok(await blind(p,'compare').isDisabled());
 assert.ok(await blind(p,'commit').isDisabled());
 assert.ok(await blind(p,'stop').isDisabled());
 const receipt=await blind(p,'own').textContent();
 assert.equal((receipt.match(/尚无完整试听/g)||[]).length,2);
 assert.equal((receipt.match(/尚未提交/g)||[]).length,2);
}
async function back(p,opener){
 await enter(p,blind(p,'back'),'ctb-back');
 assert.ok(await blind(p,'root').isHidden());
 assert.equal(await p.locator('.ct-skip').getAttribute('href'),'#ct-transport');
 assert.equal(await base(p,opener).getAttribute('aria-expanded'),'false');
 await focused(p,'ct-'+opener);
}

async function playBase(p,{name,bpm,events}){
 assert.match(await base(p,'case').textContent(),name);
 assert.ok(await base(p,'submit').isDisabled(),'case inherited a complete listening receipt');
 assert.deepEqual(await baseMarks(p),[]);
 const start=await counters(p);
 await enter(p,base(p,'phrase'),'ct-phrase');
 await p.waitForFunction(()=>document.querySelector('#ct-progress').textContent.includes('已完整听过素材')&&
  document.querySelector('#ct-audio').textContent==='播放结束。',null,{timeout:8500});
 const s=await p.evaluate(start=>tideHandoffQA.starts.slice(start),start[0]);
 assert.equal(s.length,events);
 const grid=s.filter(n=>n.hz===1480),bass=s.filter(n=>n.hz<300);
 assert.equal(grid.length,12);
 const origin=grid[0].when,step=20/bpm;
 assert.ok(grid.every((n,i)=>Math.abs(n.when-origin-i*step)<1e-6));
 assert.deepEqual(bass.map(n=>Math.round((n.when-origin)/step)),good,'base audible accent clock differs');
 const native=await p.evaluate(({n,id})=>{
  const stops=tideHandoffQA.stops.slice(n).filter(x=>x.id===id);
  return {id,listenerEnded:stops.length>=2&&stops.at(-1).clock,context:tideHandoffQA.starts.find(x=>x.id===id).context};
 },{n:start[1],id:grid[0].id});
 assert.ok(native.listenerEnded>=origin+12*step-.002,'natural listening receipt before native clock completion');
 return {bpm,events,scheduledBassTicks:good,completedNativeClock:true,context:native.context};
}
async function playBlind(p,key){
 const start=await counters(p);
 await enter(p,blind(p,'play'),'ctb-play');
 await p.waitForFunction(()=>document.querySelector('#ctb-status').textContent.includes('已完整播放'),
  null,{timeout:8500});
 const {starts,peaks}=await p.evaluate(([n,,k])=>({starts:tideHandoffQA.starts.slice(n),peaks:tideHandoffQA.peaks.slice(k)}),start);
 assert.equal(starts.length,20);
 const lower=starts.filter(x=>x.hz===180),upper=starts.filter(x=>x.hz!==180);
 assert.equal(lower.length,12);assert.equal(upper.length,8);
 const startAt=lower[0].when;
 assert.ok(lower.every((n,i)=>Math.abs(n.when-startAt-.25*i)<1e-6));
 const strong=peaks.filter(n=>n.value===.15);
 const heard=strong.map(n=>lower.findIndex(x=>Math.abs(x.when+.006-n.when)<1e-6));
 assert.ok([4,6].includes(heard.length)&&heard.every(n=>n!==-1),
  'missing timed strong lower-lane witness on the native audio gain envelope');
 assert.deepEqual(heard,heard.length===4?good:[0,2,4,6,8,10]);
 assert.deepEqual(await blindMarks(p),[]);
 await noBlindScore(p);
 await setMarks(p,heard,cell);
 await enter(p,blind(p,'commit'),'ctb-commit');
 await noBlindScore(p);
 return {key,marks:heard,context:starts[0].context,upper:upper.map(n=>[Math.round((n.when-startAt)*48000),n.hz])};
}

async function pathway(p){
 const stages=[
  {name:/引导听拍.*76/,bpm:76,events:28},
  {name:/独立标记 1\/3.*钢片浪涌.*92/,bpm:92,events:27},
  {name:/独立标记 2\/3.*暗湾木笛.*66/,bpm:66,events:26},
  {name:/独立标记 3\/3.*岛屿回声.*105/,bpm:105,events:26},
 ];
 const visits=[];
 assert.ok(await blind(p,'root').isHidden());
 assert.ok(await base(p,'canvas').isVisible());
 assert.ok(await base(p,'transfer').isDisabled());
 await notOffered(p);
 for(const [i,stage] of stages.entries()){
  if(i>0)await enter(p,base(p,i===1?'transfer':'next'),i===1?'ct-transfer':'ct-next');
  visits.push(await playBase(p,stage));
  if(i===3){
   await setMarks(p,wrong,tick);
   await enter(p,base(p,'submit'),'ct-submit');
   assert.match(await base(p,'proof').textContent(),/数量对了，但落点/);
   assert.match(await base(p,'result').textContent(),/再分开听/);
   await notOffered(p);
   await enter(p,base(p,'clear'),'ct-clear');
  }
  await setMarks(p,good,tick);
  await enter(p,base(p,'submit'),'ct-submit');
  await focused(p,'ct-result');
  assert.match(await base(p,'result').textContent(),/两小节都找到 3\+3/);
  if(i<3)await notOffered(p);
 }
 const opener='blind-continue';
 assert.ok(await base(p,opener).isVisible());
 assert.equal(await base(p,opener).getAttribute('aria-controls'),'ctb-root');
 assert.ok(await base(p,'next').isHidden());
 const complete=await baseState(p);

 // Start a fresh rehearsal after passing. Entering the next activity must
 // synchronously cancel these scheduled nodes, not let both rooms play.
 const active=await counters(p);
 await enter(p,base(p,'grid'),'ct-grid');
 await p.waitForFunction(()=>!document.getElementById('ct-stop').disabled);
 const pending=await p.evaluate(n=>tideHandoffQA.starts.slice(n),active[0]);
 assert.equal(pending.length,12);
 const opening=await openBlind(p,opener);
 assert.equal(opening.before[0]-active[0],12);
 const cutoff=await p.evaluate(({n,ids})=>tideHandoffQA.stops.slice(n)
  .filter(e=>ids.includes(e.id)&&Math.abs(e.when-e.clock)<1e-6),
 {n:opening.before[1],ids:pending.map(n=>n.id)});
 assert.equal(new Set(cutoff.map(n=>n.id)).size,12,'handoff did not cancel each base oscillator at its live clock');
 assert.ok(await base(p,'stop').isDisabled());
 await blankBlind(p);
 await enter(p,p.locator('[data-ctb-take="b"]'),'b');
 await blankBlind(p);
 await enter(p,p.locator('[data-ctb-take="a"]'),'a');
 const a=await playBlind(p,'a');
 assert.ok(await blind(p,'compare').isDisabled(),'one completed take revealed both');
 await enter(p,p.locator('[data-ctb-take="b"]'),'b');
 const b=await playBlind(p,'b');
 assert.deepEqual(a.upper,b.upper,'native upper line differs across anonymous takes');
 assert.notDeepEqual(a.marks,b.marks);
 assert.equal(a.context,b.context);
 assert.notEqual(a.context,visits[0].context,'comparison and base share one verified native owner');
 assert.ok(await blind(p,'compare').isEnabled());
 await enter(p,blind(p,'compare'),'ctb-compare');
 assert.match(await blind(p,'feedback').textContent(),/两种听法都标对了/);
 await focused(p,'ctb-feedback');
 await back(p,opener);
 assert.deepEqual(await baseState(p),complete,'comparison changed draft or final feedback');
 await enter(p,tick(p,9),'9');
 assert.deepEqual(await baseMarks(p),[0,3,6]);
 assert.ok(await base(p,'feedback').isHidden(),'changed draft retained stale verdict');
 await notOffered(p);
 await enter(p,tick(p,9),'9');
 assert.ok(await base(p,opener).isHidden(),'editing back silently re-issued handoff');
 await enter(p,base(p,'submit'),'ct-submit');
 assert.ok(await base(p,opener).isVisible());
 return {cases:visits,earlyAndWrongBlocked:true,editedDraftRevokes:true,
  baseOscillatorsCancelledAtHandoff:12,openedQuietAndBlank:true,contextualFocusRestored:true,
  finalDraftAndFeedbackPreserved:true,anonymousFeedbackAfterTwo: true,
  observedBlindPulseCounts:[a.marks.length,b.marks.length],sameUpperEvents:a.upper.length,
  trustedEnters:(await counters(p))[4]};
}
async function independentFooter(p){
 assert.ok(await base(p,'fallback').isVisible());
 assert.ok(await base(p,'transfer').isDisabled());
 await notOffered(p);
 const opening=await openBlind(p,'blind-open');
 assert.deepEqual(opening.end.slice(0,4),[0,0,0,0]);
 assert.ok(await blind(p,'fallback').isVisible());
 await blankBlind(p);
 await enter(p,cell(p,7),'7');
 assert.deepEqual(await blindMarks(p),[7]);
 assert.ok(await blind(p,'commit').isDisabled(),'editing with no listening created a receipt');
 await back(p,'blind-open');
 assert.deepEqual(await baseMarks(p),[]);
 assert.ok(await base(p,'transfer').isDisabled());
 assert.ok(await base(p,'submit').isDisabled());
 return {noCanvas:true,ungated:true,quietAndUncredited:true,directFocusRestored:true,
  trustedEnters:(await counters(p))[4]};
}
(async()=>{
 const app=await serve();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   args:engine==='chromium'?['--no-sandbox']:[]});
  const journey=await usingPage(browser,app,false,pathway);
  const direct=await usingPage(browser,app,true,independentFooter);
  console.log(JSON.stringify({engine,version:browser.version(),built:Boolean(process.env.QA_STATIC_DIR),
   viewport:[320,568],journey,direct,physical:false,
   limit:'Browsers and native Web Audio observed by software; no physical hearing, player mastery or Hall timing observation.'}));
 }finally{try{await browser?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
