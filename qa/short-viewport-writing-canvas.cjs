// Real browser touch/pointer and keyboard workflow, not physical-device testing.
'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const path=require('node:path');
const playwright=require('playwright');
const root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5472);
if(!['chromium','webkit'].includes(engine))throw new Error('Unsupported QA engine '+engine);
const address='http://127.0.0.1:'+port;
const rooms=[
 {slug:'root-bass-transcription',prefix:'rbt',pick:'58',attribute:'data-bass',marker:'#rbt-rows [data-slot="1"]'},
 {slug:'fugue-answer-atelier',prefix:'faa',pick:'74',attribute:'data-midi',marker:'#faa-rows [data-lane="answer"][data-slot="1"]'},
];
async function open(browser,room,{w=320,h=568,denied=false,forced=false,touch=false}={}){
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:touch,forcedColors:forced?'active':'none',reducedMotion:'reduce'});
 const errors=[],foreign=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await p.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():(foreign.push(r.request().url()),r.abort()));
 await p.addInitScript(({denied})=>{
   if(denied)HTMLCanvasElement.prototype.getContext=()=>null;
   window.roomTouchEvents=[];
   document.addEventListener('pointerdown',e=>{if(e.isTrusted)window.roomTouchEvents.push([e.target.id,e.pointerType]);},true);
 },{denied});
 await p.goto(address+'/'+room.slug+'.html');
 assert.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),forced);
 const q=id=>p.locator('#'+room.prefix+'-'+id);
 await q('score').locator('svg').waitFor();
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
 return {p,q,done:()=>{assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);}};
}
async function target(p,{prefix,slug}){
 return p.evaluate(async ({prefix,slug})=>{
  const c=document.getElementById(prefix+'-canvas'),r=c.getBoundingClientRect();
  const {publicMeta,newDraft}=await import('/src/'+slug+'-model.js');
  const s=await import('/src/'+slug+'-scene.js');
  const v=prefix==='rbt'?s.projectRootBass(c.clientWidth,c.clientHeight,
   {meta:publicMeta('guide'),draft:newDraft('guide','a'),tool:'pins',selection:{slot:0,role:'bass'}},{area:'context',page:0}):
   s.projectFugueAnswer(c.clientWidth,c.clientHeight,
   {meta:publicMeta('guide'),draft:newDraft('guide'),tool:'answer',selection:{slot:0,midi:null,launch:null}},{area:'slot',page:0});
  const n=v.controls.find(x=>x.kind==='slot'&&x.slot===1);
  if(!n)return null;
  const x=r.x+c.clientLeft+n.x,y=r.y+c.clientTop+n.y;
  return {x,y,correctSurface:document.elementFromPoint(x,y)===c};
 },{prefix,slug});
}
async function inspect(c){
 return c.evaluate(e=>{
   const r=e.getBoundingClientRect();
   return {width:r.width,height:r.height,atTop:document.elementFromPoint(r.x+r.width*.5,r.y+72)===e,
     atBottom:document.elementFromPoint(r.x+r.width*.5,r.bottom-8)===e};
 });
}
async function compact(browser,room){
 const {p,q,done}=await open(browser,room,{touch:true});
 try{
  assert.equal(await q('controls').evaluate(e=>getComputedStyle(e).position),'static');
  await q('canvas').evaluate(e=>scrollBy(0,e.getBoundingClientRect().top-8));
  const r=await inspect(q('canvas'));
  assert.ok(r.width>=247&&r.height<=541&&r.atTop&&r.atBottom,JSON.stringify(r));
  const v=await target(p,room);
  assert.ok(v?.correctSurface,JSON.stringify(v));
  await p.touchscreen.tap(v.x,v.y);
  assert.equal(await q('slot').inputValue(),'1');
  assert.ok(await p.evaluate(id=>window.roomTouchEvents.some(e=>e[0]===id&&e[1]==='touch'),room.prefix+'-canvas'));
  assert.equal(await p.locator(room.marker+'['+room.attribute+']').count(),0);
  await q('return-controls').tap();
  assert.equal(new URL(p.url()).hash,'#'+room.prefix+'-controls');
  assert.equal(await p.evaluate(()=>document.activeElement?.id),room.prefix+'-controls');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement?.id),room.prefix+'-tool');
  await q('pitch').selectOption(room.pick);
  await q('commit').scrollIntoViewIfNeeded();
  const button=await q('commit').evaluate(e=>{
   const r=e.getBoundingClientRect();
   return {width:r.width,height:r.height,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e};
  });
  assert.ok(button.hit&&button.width>=44&&button.height>=44,JSON.stringify(button));
  assert.equal(await p.locator(room.marker+'['+room.attribute+']').count(),0);
  await q('commit').tap();
  assert.equal(await p.locator(room.marker+'['+room.attribute+']').getAttribute(room.attribute),room.pick);
  done();return {room:room.slug,dimensions:'320x568',canvasHeight:r.height,unoccluded:true,projectedTouch:true,returnFocus:true,oneCommit:true};
 }finally{await p.close();}
}
async function fallback(browser,room,{forced=false}={}){
 const {p,q,done}=await open(browser,room,{denied:!forced,forced});
 try{
  assert.ok(await q('canvas').isHidden());
  assert.ok(await q('fallback').isVisible());assert.ok(await q('return-controls').isVisible());
  await q('return-controls').press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement?.id),room.prefix+'-controls');
  await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement?.id),room.prefix+'-tool');
  await q('slot').selectOption('1');
  await q('pitch').selectOption(room.pick);
  assert.equal(await p.locator(room.marker+'['+room.attribute+']').count(),0);
  await q('commit').press('Enter');
  assert.equal(await p.locator(room.marker+'['+room.attribute+']').getAttribute(room.attribute),room.pick);
  done();return {room:room.slug,forced,canvasDenied:!forced,nativeKeyboard:true};
 }finally{await p.close();}
}
async function tall(browser,room){
 const {p,q,done}=await open(browser,room,{h:820});
 try{assert.equal(await q('controls').evaluate(e=>getComputedStyle(e).position),'sticky');
  assert.ok(await q('return-controls').isHidden());
  done();return {room:room.slug,tallStickyRetained:true};
 }finally{await p.close();}
}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  const ready=await Promise.race([once(srv.stdout,'data').then(([s])=>String(s)),once(srv,'exit').then(([c])=>{throw Error('Fixture server exited: '+c);})]);
  assert.ok(ready.includes(String(port)));
  b=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
  const results=[];
  for(const room of rooms)results.push(await compact(b,room),await fallback(b,room),await tall(b,room),await fallback(b,room,{forced:true}));
  console.log(JSON.stringify({engine,version:b.version(),softwareOnly:true,results}));
 }finally{await b?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
