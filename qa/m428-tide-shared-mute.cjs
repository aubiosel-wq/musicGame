'use strict';

// Same-document consent to sound. Observe native sources, never fake their clock
// or increment any learning receipt. Do not confuse it with OS/global mute.
const A=require('node:assert/strict'),path=require('node:path'),pw=require('playwright');
const {readFile,realpath,stat}=require('node:fs/promises'),{createServer}=require('node:http');
const engine=process.env.QA_BROWSER||'chromium';
const root=path.resolve(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||path.resolve(__dirname,'..'));
const pagePath='/compound-tide.html',key='overtone-academy-v1';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
async function host(){
 const dir=await realpath(root);
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const rel=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(rel==='/favicon.ico')return res.writeHead(204).end();
   const file=await realpath(path.resolve(dir,'.'+rel));
   if(!file.startsWith(dir+path.sep)||!(await stat(file)).isFile())return res.writeHead(404).end();
   res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'})
      .end(req.method==='HEAD'?undefined:await readFile(file));
  }catch{res.writeHead(404).end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(0,'127.0.0.1',yes));
 return {dir,server,origin:'http://127.0.0.1:'+server.address().port};
}
function probe(preset){
 const storage=[],actions=[],rows=[],byNode=new WeakMap(),native=globalThis.AudioContext||globalThis.webkitAudioContext;
 if(preset)localStorage.setItem('overtone-academy-v1',JSON.stringify({muted:true}));
 for(const k of ['setItem','removeItem','clear']){
  const fn=Storage.prototype[k];
  Storage.prototype[k]=function(...a){storage.push(k);return fn.apply(this,a);};
 }
 document.addEventListener('click',e=>{const x=e.target.closest('button,input');if(x?.id)actions.push([x.id,e.isTrusted]);},true);
 const hook=P=>{
  if(!P)return;
  const start=P.start,stop=P.stop;
  P.start=function(when,...rest){
   const r={kind:P===OscillatorNode.prototype?'osc':P===AudioBufferSourceNode.prototype?'buffer':'constant',
    start:when,stop:[],disconnects:[]};
   rows.push(r);byNode.set(this,r);return start.call(this,when,...rest);
  };
  P.stop=function(when,...rest){
   const r=byNode.get(this);
   if(r)r.stop.push({time:when??this.context.currentTime,called:this.context.currentTime});
   return stop.call(this,when,...rest);
  };
 };
 for(const P of [OscillatorNode.prototype,globalThis.ConstantSourceNode?.prototype,AudioBufferSourceNode.prototype])hook(P);
 const disconnect=AudioNode.prototype.disconnect;
 AudioNode.prototype.disconnect=function(...a){byNode.get(this)?.disconnects.push(this.context.currentTime);return disconnect.apply(this,a);};
 if(native)globalThis.AudioContext=new Proxy(native,{construct(T,a){globalThis.__m428Mute.contexts++;return Reflect.construct(T,a);}});
 globalThis.__m428Mute={storage,actions,rows,contexts:0,preset};
}
const q=(p,id)=>p.locator('#'+id), snap=p=>p.evaluate(()=>structuredClone(__m428Mute));
const paint=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function on(p,id,mode){
 const b=q(p,id);
 if(mode==='touch')await b.tap();
 else {await b.focus();await p.keyboard.press((await b.getAttribute('type'))==='checkbox'?'Space':'Enter');}
 const x=(await snap(p)).actions.at(-1);A.deepEqual(x,[id,true]);
}
async function muted(p,id,mode,expected,proof){
 const before=await snap(p);
 await on(p,id,mode);await paint(p);
 const after=await snap(p);
 A.equal(after.contexts,before.contexts,'muted action created an AudioContext');
 A.equal(after.rows.length,before.rows.length,'muted action made real native audio sources');
 A.match(await q(p,expected).textContent(),/静音/);
 A.ok(await q(p,proof).isDisabled(),'muted attempt issued a listening receipt');
 return {mode,id,voices:0,contexts:0};
}
async function fresh(browser,origin,mode,preset=false){
 const context=await browser.newContext({viewport:{width:320,height:568},hasTouch:mode==='touch',reducedMotion:'reduce',serviceWorkers:'block'});
 await context.addInitScript(probe,preset);
 if(mode==='keyboard')await context.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
 const p=await context.newPage(),errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 p.on('request',rq=>{if(new URL(rq.url()).origin!==origin)outside.push(rq.url());});
 A.equal((await p.goto(origin+pagePath)).status(),200);
 await p.locator('[data-tick="11"]').waitFor();
 return {context,p,errors,outside};
}
const linked=async(p,v)=>{
 A.equal(await q(p,'ct-mute').isChecked(),v,'base room mute state');
 A.equal(await q(p,'ctb-quiet').isChecked(),v,'anonymous station mute state');
};
async function one(browser,origin,mode,preset){
 const {context,p,errors,outside}=await fresh(browser,origin,mode,preset);
 try{
  if(!preset)await on(p,'ct-mute',mode);
  A.ok(await q(p,'ct-mute').isChecked());
  const checked=[await muted(p,'ct-phrase',mode,'ct-audio','ct-submit')];
  await on(p,'ct-blind-open',mode);await q(p,'ctb-controls').waitFor();
  // Exercise Play even on the defective parent before comparing checkboxes:
  // proves the violation is an actual native schedule, not just visual state.
  checked.push(await muted(p,'ctb-play',mode,'ctb-status','ctb-commit'));
  await linked(p,true);
  if(preset){A.deepEqual((await snap(p)).storage,[]);A.deepEqual(errors,[]);A.deepEqual(outside,[]);return {mode,academyFixture:true,checked};}
  await on(p,'ctb-quiet',mode);await linked(p,false);
  const before=await snap(p);
  await on(p,'ctb-play',mode);
  await p.waitForFunction(n=>__m428Mute.rows.length>n,before.rows.length);
  await p.waitForFunction(()=>document.querySelector('#ctb-status')?.textContent.includes('正在播放'));
  A.ok(await q(p,'ctb-commit').isDisabled());
  await on(p,'ctb-quiet',mode);await linked(p,true);
  const after=await snap(p);
  const cut=after.rows.slice(before.rows.length);
  const voices=cut.filter(x=>x.kind==='osc');
  const tail=cut.filter(x=>x.kind==='buffer');
  A.equal(voices.length,20);A.equal(tail.length,1);
  A.ok(cut.every(x=>x.stop.length>=2&&x.disconnects.length>0),'muting did not detach every old source');
  const bound=tail[0].stop[0].time;
  A.ok(tail[0].stop.at(-1).time<bound-.1,'mute did not stop the true audio completion marker early');
  checked.push(await muted(p,'ctb-play',mode,'ctb-status','ctb-commit'));
  await on(p,'ctb-back',mode);await q(p,'ct-base').waitFor();
  await linked(p,true);
  checked.push(await muted(p,'ct-phrase',mode,'ct-audio','ct-submit'));
  await on(p,'ct-mute',mode);await linked(p,false);
  await on(p,'ct-blind-open',mode);await q(p,'ctb-controls').waitFor();
  A.equal((await snap(p)).rows.length,after.rows.length,'unmuting or opening the room autoplays');
  await linked(p,false);
  await on(p,'ctb-play',mode);
  await p.waitForFunction(()=>!document.querySelector('#ctb-commit').disabled,null,{timeout:8000});
  A.match(await q(p,'ctb-own').textContent(),/片段 A · 已完整播放/);
  const played=await snap(p);
  A.equal(played.rows.length-after.rows.length,21);
  // Prior actual complete listening is not newly awarded while muted, nor
  // deleted when changing a preference.
  await on(p,'ctb-quiet',mode);await linked(p,true);
  await on(p,'ctb-play',mode);await paint(p);
  A.equal((await snap(p)).rows.length,played.rows.length);
  A.ok(await q(p,'ctb-commit').isEnabled());
  await on(p,'ctb-back',mode);await q(p,'ct-base').waitFor();
  A.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
  A.deepEqual((await snap(p)).storage,[]);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  A.deepEqual(await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[320,320]);
  return {mode,academyFixture:false,checked,interrupted:{voices:voices.length,markers:tail.length,disconnected:cut.length},
   explicitCleanReplay:played.rows.length-after.rows.length,retainedCompletedReceipt:true,noStorageWrites:true};
 }finally{await context.close();}
}
async function reverse(browser,origin){
 const mode='keyboard', {context,p,errors,outside}=await fresh(browser,origin,mode);
 try{
  await on(p,'ct-blind-open',mode);await q(p,'ctb-controls').waitFor();
  await on(p,'ctb-quiet',mode);
  await on(p,'ctb-back',mode);await q(p,'ct-base').waitFor();
  const checked=[await muted(p,'ct-phrase',mode,'ct-audio','ct-submit')];
  await linked(p,true);
  A.deepEqual((await snap(p)).storage,[]);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  return {mode,reverse:true,checked};
 }finally{await context.close();}
}
(async()=>{
 let browser,h;
 try{
  h=await host();A.ok(['chromium','webkit'].includes(engine));
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const rows=[],failures=[];
  for(const [mode,preset] of [['touch',false],['keyboard',false],['keyboard',true]]){
   try{rows.push(await one(browser,h.origin,mode,preset));}
   catch(e){failures.push({mode,preset,message:e.message});}
  }
  try{rows.push(await reverse(browser,h.origin));}
  catch(e){failures.push({mode:'keyboard',reverse:true,message:e.message});}
  console.log(JSON.stringify({engine,version:browser.version(),tree:h.dir,rows,failures}));
  A.deepEqual(failures,[],'M428 shared mute behavior');
 }finally{await browser?.close();if(h)await new Promise(ok=>h.server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
