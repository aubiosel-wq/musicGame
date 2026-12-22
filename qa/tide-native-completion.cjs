'use strict';
// Foreground native Web Audio and trusted keyboard at the real room entry.
// Hold *every* application rAF callback, without pausing the audio clock, changing
// native ended dispatch, or using rAF for driver polls. This is not a speaker test.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile,realpath}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||0);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const range={base:{span:12*(20/76),voices:28,prefix:'ct-'},blind:{span:3,voices:20,prefix:'ctb-'}};
const poll={polling:20,timeout:9000};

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
function install(noCanvas){
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 const nativeFrame=requestAnimationFrame.bind(window),nativeCancel=cancelAnimationFrame.bind(window);
 const entries=new Map(),contextIds=new WeakMap(),contexts=[],oscIds=new WeakMap();
 const keys=[],clicks=[],starts=[],stops=[],unlock=[];
 let held=false,queued=0,seq=0,sentinel=0;
 function queue(id,row){
  row.handle=nativeFrame(now=>{
   row.handle=null;
   if(held){queued++;return;}
   entries.delete(id);row.fn.call(window,now);
  });
 }
 window.requestAnimationFrame=fn=>{
  const id=++seq,row={fn,handle:null};entries.set(id,row);
  if(held)queued++;else queue(id,row);
  return id;
 };
 window.cancelAnimationFrame=id=>{
  const row=entries.get(id);if(!row)return;
  if(row.handle!==null)nativeCancel(row.handle);
  entries.delete(id);
 };
 function freeze(){
  if(held)throw Error('rAF already held');
  held=true;
  for(const row of entries.values())if(row.handle!==null){
   nativeCancel(row.handle);row.handle=null;queued++;
  }
  window.requestAnimationFrame(()=>{sentinel++;});
 }
 function release(){
  held=false;
  for(const [id,row] of entries)if(row.handle===null)queue(id,row);
 }
 function clock(index){
  const c=contexts[index];return c?{now:c.currentTime,state:c.state,rate:c.sampleRate}:null;
 }
 const act=e=>e.target.id||e.target.getAttribute?.('data-ctb-take');
 document.addEventListener('keydown',e=>{if(e.isTrusted&&(e.key==='Enter'||e.key===' '))keys.push({id:act(e),key:e.key,code:e.code});},true);
 document.addEventListener('click',e=>{if(e.isTrusted)clicks.push(act(e));},true);
 const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
 OscillatorNode.prototype.start=function(when,...args){
  const result=start.call(this,when,...args),c=this.context;
  if(!contextIds.has(c)){contextIds.set(c,contexts.length);contexts.push(c);}
  const id=starts.length;oscIds.set(this,id);
  starts.push({id,when,hz:this.frequency.value,context:contextIds.get(c)});
  return result;
 };
 OscillatorNode.prototype.stop=function(...args){
  const result=stop.apply(this,args),id=oscIds.get(this);
  if(id!==undefined)stops.push({id,when:args[0]??null,nativeClock:this.context.currentTime});
  return result;
 };
 function watch(id){
  const el=document.getElementById(id);
  new MutationObserver(records=>{
   if(el.disabled||!records.some(r=>r.oldValue!==null))return;
   const context=starts.at(-1)?.context;
   unlock.push({id,context,...clock(context)});
  }).observe(el,{attributes:true,attributeFilter:['disabled'],attributeOldValue:true});
 }
 window.tideNativeQA={freeze,release,clock,watch,keys,clicks,starts,stops,unlock,
  suspend:index=>contexts[index].suspend(),resume:index=>contexts[index].resume(),
  frames:()=>({held,queued,sentinel,visibility:document.visibilityState})};
}
async function activate(p,locator,id,key='Enter'){
 const [k,c]=await p.evaluate(()=>[tideNativeQA.keys.length,tideNativeQA.clicks.length]);
 await locator.press(key);
 const actions=await p.evaluate(([k,c])=>[tideNativeQA.keys.slice(k),tideNativeQA.clicks.slice(c)],[k,c]);
 assert.deepEqual(actions,[[{id,key:key==='Space'?' ':key,code:key}],[id]],
  'action must be one trusted keyboard activation: '+id);
}
async function usingPage(browser,app,kind,noCanvas,run){
 const info=range[kind],isBlind=kind==='blind',prefix=info.prefix;
 const context=await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce',
  serviceWorkers:'block',hasTouch:true});
 try{
  const p=await context.newPage(),errors=[];
  p.setDefaultTimeout(5500);
  p.on('pageerror',e=>errors.push('uncaught: '+e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text());});
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await context.route('**/*',r=>{
   const q=r.request();
   if(['GET','HEAD'].includes(q.method())&&new URL(q.url()).origin===app.origin)return r.continue();
   errors.push('off origin/method: '+q.method()+' '+q.url());return r.abort();
  });
  await p.addInitScript(install,noCanvas);
  assert.equal((await p.goto(app.origin+'/compound-tide.html')).status(),200);
  await p.locator('[data-tick="11"]').waitFor();
  if(isBlind){
   await activate(p,p.locator('#ct-blind-open'),'ct-blind-open');
   await p.locator('#ctb-controls').waitFor();
  }
  const loc=id=>p.locator('#'+prefix+id),act=id=>activate(p,loc(id),prefix+id,['mute','quiet'].includes(id)?'Space':'Enter');
  const choose=key=>activate(p,p.locator('[data-ctb-take="'+key+'"]'),key);
  const gate=isBlind?'commit':'submit',playButton=isBlind?'play':'phrase';
  assert.equal(await loc('canvas').isVisible(),!noCanvas);
  assert.equal(await loc('fallback').isVisible(),noCanvas);
  assert.deepEqual(await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth]),[320,568,320]);
  await p.evaluate(id=>{tideNativeQA.watch(id);tideNativeQA.freeze();},prefix+gate);
  async function read(){
   const status=await loc(isBlind?'own':'progress').textContent();
   const receipts=isBlind?['A','B'].filter(key=>status.includes('片段 '+key+' · 已完整播放')):status.includes('已完整听过素材');
   return {receipts,disabled:await loc(gate).isDisabled()};
  }
  async function framesHeld(){
   const frames=await p.evaluate(()=>tideNativeQA.frames());
   assert.equal(frames.held,true);
   assert.equal(frames.sentinel,0,'application rAF callback ran during hold');
   assert.ok(frames.queued>=1,'independent rAF sentinel was not queued');
   assert.equal(frames.visibility,'visible','native audio clock must be from the foreground page');
   return frames.queued;
  }
  const initial=isBlind?[]:false;
  const noCredit=async why=>assert.deepEqual(await read(),{receipts:initial,disabled:true},why);
  async function begin(){
   const before=await p.evaluate(()=>({starts:tideNativeQA.starts.length,unlocks:tideNativeQA.unlock.length}));
   await act(playButton);
   await p.waitForFunction(({cursor,n})=>tideNativeQA.starts.length>=cursor+n,
    {cursor:before.starts,n:info.voices},poll);
   const notes=await p.evaluate(n=>tideNativeQA.starts.slice(n),before.starts);
   assert.equal(notes.length,info.voices);
   assert.equal(new Set(notes.map(x=>x.context)).size,1);
   const {when:origin,context}=notes[0];
   assert.ok(Number.isFinite(origin));
   assert.equal(Math.min(...notes.map(x=>x.when)),origin);
   const firstLane=notes.filter(n=>n.hz===(isBlind?180:1480));
   assert.equal(firstLane.length,12);
   assert.ok(firstLane.every((n,i)=>Math.abs(n.when-origin-i*info.span/12)<1e-6),'native pulse clock changed');
   return {origin,end:origin+info.span,context,ids:notes.map(n=>n.id),unlocks:before.unlocks};
  }
  const clock=({context})=>p.evaluate(n=>tideNativeQA.clock(n),context);
  async function runningAt(attempt,min){
   await p.waitForFunction(({context,min})=>{
    const t=tideNativeQA.clock(context);
    return t?.state==='running'&&t.now>=min;
   },{context:attempt.context,min},poll);
   return clock(attempt);
  }
  async function mid(attempt){
   const t=await runningAt(attempt,attempt.origin+.43);
   assert.ok(t.now<attempt.end-.3,'missed controlled cancellation window');
   return t;
  }
  async function cut(attempt){
   const stops=await p.evaluate(ids=>tideNativeQA.stops.filter(x=>ids.includes(x.id)),attempt.ids);
   assert.equal(new Set(stops.filter(s=>s.nativeClock<attempt.end-.1&&
    (s.when===null||Math.abs(s.when-s.nativeClock)<.008)).map(x=>x.id)).size,
    attempt.ids.length,'explicit cancellation did not stop each live oscillator');
  }
  async function overlap(old,replacement){
   const t=await runningAt(old,old.end+.055);
   assert.ok(t.now<replacement.end-.04,'driver missed old/new boundary separation');
   await noCredit('previous run granted credit inside the replacement window');
  }
  async function complete(attempt,receipts){
   const t=await runningAt(attempt,attempt.end+.125);
   const count=await framesHeld();
   const current=await read();
   if(current.disabled){
    console.error(JSON.stringify({kind,noCanvas,expected:receipts,observed:current,clock:t.now,
     expectedEnd:attempt.end,queuedFrames:count,reason:'submission still locked past audio boundary'}));
   }
   assert.deepEqual(current,{receipts,disabled:false},
    kind+' receipt must unlock at native audio end while all application paint is held');
   const evidence=await p.evaluate(n=>tideNativeQA.unlock.slice(n),attempt.unlocks);
   assert.equal(evidence.length,1,'unexpected number of receipt-unlock transitions');
   assert.equal(evidence[0].id,prefix+gate);
   assert.equal(evidence[0].context,attempt.context);
   assert.equal(evidence[0].state,'running');
   assert.ok(evidence[0].now>=attempt.end-128/evidence[0].rate-1e-6,'receipt before audio boundary');
   assert.ok(await loc('stop').isDisabled(),'native end left stop active');
   return {scheduled:attempt.ids.length,origin:attempt.origin,end:attempt.end,
    receiptClock:evidence[0].now,observedClock:t.now,heldFrames:count,receipts};
  }
  await noCredit('empty room inherited a listening receipt');
  const result=await run({p,loc,act,choose,begin,clock,runningAt,mid,cut,overlap,complete,noCredit,framesHeld,read});
  await framesHeld();
  await p.evaluate(()=>tideNativeQA.release());
  await p.waitForFunction(()=>tideNativeQA.frames().sentinel===1,null,poll);
  assert.deepEqual(errors,[],'browser or resource error');
  return result;
 }finally{await context.close();}
}
async function baseStopReplay(io){
 const old=await io.begin();await io.mid(old);
 await io.noCredit('base unlock before completion');
 await io.act('stop');await io.cut(old);
 assert.ok(await io.loc('stop').isDisabled());
 const replay=await io.begin();
 assert.equal(replay.context,old.context);
 await io.overlap(old,replay);
 return {stopped:true,replay:await io.complete(replay,true)};
}
async function blindReplace(io){
 const aOld=await io.begin();await io.mid(aOld);
 await io.noCredit('A unlock before completion');
 await io.choose('b');await io.cut(aOld);
 assert.equal(await io.p.locator('[data-ctb-take="b"]').getAttribute('aria-pressed'),'true');
 const b=await io.begin();
 assert.equal(b.context,aOld.context);
 await io.overlap(aOld,b);
 const bComplete=await io.complete(b,['B']);
 assert.ok(await io.loc('compare').isDisabled(),'one receipt revealed both tapes');
 await io.choose('a');
 assert.deepEqual(await io.read(),{receipts:['B'],disabled:true},'B receipt unlocked unplayed A');
 const a=await io.begin();await io.mid(a);
 assert.deepEqual(await io.read(),{receipts:['B'],disabled:true},'replayed A unlocked early');
 const aComplete=await io.complete(a,['A','B']);
 assert.ok(await io.loc('compare').isDisabled(),'uncommitted drafts revealed the answer');
 return {replaced:'A→B',b:bComplete,a:aComplete};
}
async function muteSuspendReplay(io,{mute,play,receipts}){
 const original=await io.begin();await io.mid(original);
 await io.act(mute);
 assert.ok(await io.loc(mute).isChecked());await io.cut(original);
 assert.ok(await io.loc('stop').isDisabled());
 const n=await io.p.evaluate(()=>tideNativeQA.starts.length);
 await io.act(play);
 assert.equal(await io.p.evaluate(()=>tideNativeQA.starts.length),n,'muted action scheduled audio');
 await io.noCredit('mute obtained a receipt');
 await io.act(mute);assert.equal(await io.loc(mute).isChecked(),false);
 const interrupted=await io.begin();await io.mid(interrupted);
 await io.p.evaluate(id=>tideNativeQA.suspend(id),interrupted.context);
 assert.equal((await io.clock(interrupted)).state,'suspended');
 await io.p.waitForFunction(id=>document.getElementById(id).disabled,await io.loc('stop').getAttribute('id'),poll);
 await io.cut(interrupted);
 await io.noCredit('suspended audio obtained a receipt');
 // Let the existing context clock pass both abandoned endpoints without starting
 // a new app ticket. Resume is a browser perturbation, not an app autoplay claim.
 await io.p.evaluate(id=>tideNativeQA.resume(id),interrupted.context);
 await io.runningAt(interrupted,Math.max(original.end,interrupted.end)+.125);
 await io.noCredit('resuming canceled audio granted a stale receipt');
 await io.framesHeld();
 const replay=await io.begin();await io.mid(replay);
 await io.noCredit('fresh playback after native suspension unlocked early');
 return {mute:true,nativeSuspend:true,replay:await io.complete(replay,receipts)};
}
(async()=>{
 const app=await serve();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   args:engine==='chromium'?['--no-sandbox']:[]});
  const suite=[
   ['baseStopReplay','base',false,baseStopReplay],
   ['blindReplace','blind',false,blindReplace],
   ['baseFallback','base',true,io=>muteSuspendReplay(io,{mute:'mute',play:'phrase',receipts:true})],
   ['blindFallback','blind',true,io=>muteSuspendReplay(io,{mute:'quiet',play:'play',receipts:['A']})],
  ];
  const failed=[];
  for(const [name,kind,noCanvas,run] of suite){
   try{
    const result=await usingPage(browser,app,kind,noCanvas,run);
    console.log(JSON.stringify({engine,version:browser.version(),staticOverride:Boolean(process.env.QA_STATIC_DIR),
     scenario:name,noCanvas,viewport:[320,568],result,physical:false}));
   }catch(error){failed.push(name);console.error(name,error);}
  }
  assert.deepEqual(failed,[],'one or more Tide native completion scenarios failed');
 }finally{try{await browser?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
