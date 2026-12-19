// Loopback playfield acceptance. Browser audio notes are timing proxies, never voices.
'use strict';
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),pw=require('playwright');
const port=+(process.env.QA_PORT||5512),engine=process.env.QA_BROWSER||'chromium',base='http://127.0.0.1:'+port;
const exact={
 guide:[{ipa:'iː',bridge:20},{ipa:'ɪ',bridge:22}],
 transfer:[{ipa:'ʏ',bridge:14},{ipa:'yː',bridge:18}],
};
const q=p=>k=>p.locator('#glb-'+k);
async function boot(b,{fallback=false,forced=false,viewport={width:320,height:568}}={}){
 const notes=[],errors=[],outside=[];
 const p=await b.newPage({viewport,hasTouch:true,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
 await p.exposeFunction('__germanQA',value=>notes.push(value));
 await p.addInitScript(({fallback})=>{
  if(fallback)HTMLCanvasElement.prototype.getContext=()=>null;
  const C=window.AudioContext||window.webkitAudioContext;
  if(C){
   const Capture=class extends C{
    createOscillator(){
     const o=super.createOscillator(),f=o.frequency.setValueAtTime.bind(o.frequency),a=o.start.bind(o),s=o.stop.bind(o);
     let hz=null;o.frequency.setValueAtTime=(v,t)=>{hz=v;return f(v,t);};
     o.start=(at,...args)=>{window.__germanQA({kind:'start',hz,at});return a(at,...args);};
     o.stop=(...args)=>{
      if(!args.length){
       // Fixture-owned numeric receipt in the fresh nonpersistent context.
       // A pagehide's asynchronous exposed-function call may die with its page.
       const key='fixture-glb-native-cancel-count';
       sessionStorage.setItem(key,String(Number(sessionStorage.getItem(key)||0)+1));
       window.__germanQA({kind:'cancel'});
      }
      return s(...args);
     };return o;
    }
   };
   if(window.AudioContext)window.AudioContext=Capture;else window.webkitAudioContext=Capture;
  }
  window.__germanPointer=false;
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.target.id==='glb-canvas')window.__germanPointer=true;},true);
 },{fallback});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base+'/'))errors.push(String(r.status()));});
 await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 assert.equal((await p.goto(base+'/german-lyric-bridge.html')).status(),200);
 await q(p)('word').locator('option').nth(1).waitFor({state:'attached'});
 return {p,notes,clean(){assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);}};
}
async function mark(p,index,kind,value){
 const r=q(p);await r('word').selectOption(String(index));await r('kind').selectOption(kind);
 await r('choice').selectOption(String(value));await r('commit').press('Enter');
}
async function submit(p,pass){
 const r=q(p);await r('check').press('Enter');assert.equal(await r('result').getAttribute('data-pass'),String(pass));
}
async function finish(p,study){
 for(const [i,x] of exact[study].entries()){
  await mark(p,i,'ipa',x.ipa);await mark(p,i,'carry','continue');await mark(p,i,'bridge',x.bridge);
 }
}
async function projectedFirst(p){
 const r=q(p),cv=r('canvas');await cv.scrollIntoViewIfNeeded();
 const point=()=>p.evaluate(async()=>{
  const e=document.getElementById('glb-canvas'),b=e.getBoundingClientRect();
  const [{getStudy,emptyDraft},{sceneLayout}]=await Promise.all([import('/src/german-lyric-bridge-model.js'),import('/src/german-lyric-bridge-scene.js')]);
  const v={meta:getStudy('guide'),index:0,kind:'ipa',draft:emptyDraft('guide'),pending:null};
  const t=sceneLayout(e.clientWidth,e.clientHeight,v)?.picks.find(x=>x.value==='iː');
  if(!t)return null;
  const x=b.left+e.clientLeft+t.x,y=b.top+e.clientTop+t.y;
  return {x,y,w:t.w,h:t.h,hit:document.elementFromPoint(x,y)===e};
 });
 let t=await point();
 if(t&&!t.hit){await p.evaluate(y=>scrollBy(0,y-innerHeight*.76),t.y);t=await point();}
 assert.ok(t?.hit&&t.w>=44&&t.h>=44,JSON.stringify(t));
 if(engine==='chromium')await p.touchscreen.tap(t.x,t.y);else await p.mouse.click(t.x,t.y);
 assert.equal(await p.evaluate(()=>window.__germanPointer),true);
 assert.equal(await r('choice').inputValue(),'iː');
 assert.equal(await r('rows').locator('[data-word="0"]').getAttribute('data-ipa'),null);
 if(engine==='chromium')await r('return-controls').tap();else await r('return-controls').click();
 assert.equal(await p.evaluate(()=>location.hash),'#glb-controls');
 assert.equal(await p.evaluate(()=>document.activeElement?.id),'glb-controls');
 await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement?.id),'glb-word');
 await r('commit').press('Enter');
 assert.equal(await r('rows').locator('[data-word="0"]').getAttribute('data-ipa'),'iː');
}
async function actual(b){
 const {p,notes,clean}=await boot(b),r=q(p);
 try{
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.ok(await r('canvas').isVisible());assert.ok(await r('transfer').isDisabled());
  assert.equal(notes.length,0);
  await projectedFirst(p);
  await r('canvas').focus();await r('canvas').press('ArrowRight');
  assert.match(await r('hover').textContent(),/舞台焦点/);
  await mark(p,0,'carry','restart');await mark(p,0,'bridge',24);
  await submit(p,false);
  assert.match(await r('feedback').textContent(),/勿在同音延音线重新起音.*勿覆盖下一音节/);
  await finish(p,'guide');await submit(p,true);assert.ok(await r('transfer').isEnabled());
  assert.equal(notes.length,0,'score-only path did not manufacture an audition');
  await r('word').selectOption('0');await r('muted').check();await r('preview').press('Enter');
  assert.match(await r('audio').textContent(),/已静音/);assert.equal(notes.length,0);
  await r('muted').uncheck();await r('preview').press('Enter');
  await p.waitForFunction(()=>document.getElementById('glb-audio').textContent.includes('正在试听'),null,{timeout:5500});
  for(let i=0;i<35&&notes.filter(x=>x.kind==='start').length<21;i++)await new Promise(r=>setTimeout(r,15));
  const starts=notes.filter(x=>x.kind==='start'),origin=Math.min(...starts.map(x=>x.at)),near=(a,b)=>Math.abs(a-b)<.002;
  assert.equal(starts.length,21);
  const tone=(m,t)=>starts.some(e=>Math.abs(e.hz-440*2**((m-69)/12))<.02&&near(e.at-origin,t));
  assert.ok(tone(66,4*.128));assert.equal(tone(66,16*.128),false);assert.ok(tone(64,24*.128));assert.ok(tone(91,20*.128));
  assert.match(await r('audio').textContent(),/没有人声/);
  const prior=starts.length;
  const cancellations=()=>p.evaluate(()=>Number(sessionStorage.getItem('fixture-glb-native-cancel-count')||0));
  const beforeLeave=await cancellations();
  await p.locator('.glb-bar a').first().click();await p.waitForURL('**/index.html');
  assert.ok(await cancellations()>beforeLeave);
  await p.goBack();await r('word').locator('option').nth(1).waitFor({state:'attached'});
  assert.equal(notes.filter(x=>x.kind==='start').length,prior);
  if(await r('transfer').isDisabled()){await finish(p,'guide');await submit(p,true);}
  await r('transfer').press('Enter');assert.match(await r('title').textContent(),/三拍/);
  await finish(p,'transfer');await mark(p,1,'ipa','ʏ');await mark(p,1,'bridge',14);await submit(p,false);
  await mark(p,1,'ipa','yː');await mark(p,1,'bridge',17);await submit(p,true);
  assert.match(await r('result').textContent(),/没有评估发音/);clean();
  return {projected:true,shortViewportAnchorFocus:true,strictFoils:true,independentTransfer:true,tiedReferenceAndNativeCue:true,homeCanceled:true,quietBack:true};
 }finally{await p.close();}
}
async function alternate(b,{forced=false}={}){
 const {p,notes,clean}=await boot(b,{fallback:!forced,forced}),r=q(p);
 try{
  assert.ok(await r('canvas').isHidden()&&await r('fallback').isVisible());
  await finish(p,'guide');await submit(p,true);
  await r('transfer').press('Enter');await finish(p,'transfer');await submit(p,true);assert.equal(notes.length,0);
  clean();return {forcedColors:forced,noCanvas:!forced,writtenPath:true};
 }finally{await p.close();}
}
(async()=>{
 const child=spawn(process.execPath,['server.mjs','--port',String(port)],{stdio:['ignore','pipe','inherit']});
 let b;
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Start failed');})]);
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const results=[await actual(b),await alternate(b)];
  if(engine==='chromium')results.push(await alternate(b,{forced:true}));
  console.log(JSON.stringify({engine,version:b.version(),results,physicalDeviceAcceptance:false,pronunciationMeasured:false}));
 }finally{await b?.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
