// Verify the original room in either declared local browser; no registry dependency.
const assert=require('node:assert/strict'),{chromium,webkit}=require('playwright'),{createServer}=require('node:http'),{once}=require('node:events');
const {readFile,mkdir}=require('node:fs/promises'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const engine=process.env.QA_BROWSER||'chromium';
const launcher={chromium,webkit}[engine];
assert.ok(launcher,'Set QA_BROWSER=chromium or webkit');
const root=resolve(process.env.QA_STATIC_DIR||resolve(__dirname,'..')),port=+(process.env.QA_PORT||4681),capture=process.env.CAPTURE_DIR;
const url='http://127.0.0.1:'+port+'/s06-production-handoff.html';
const MIME={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',svg:'image/svg+xml'};
const host=createServer(async(req,res)=>{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(!/^\/(s06-production-handoff\.html|src\/s06-production-handoff[\w-]*\.(css|js)|assets\/overtone\.svg)$/.test(p)){res.writeHead(404);return res.end();}
 try{const data=await readFile(root+p);res.writeHead(200,{'content-type':MIME[p.split('.').at(-1)]});res.end(data);}
 catch{res.writeHead(404);res.end();}
});
const locator=(p,k)=>p.locator('#hf-'+k);
const choose=async(p,desk,keyboard=false)=>{
 const b=locator(p,'desks').locator('[data-desk="'+desk+'"]');
 if(keyboard)await b.press('Enter');else await b.tap();
 assert.equal(await b.getAttribute('aria-pressed'),'true');
};
const verdict=async(p,mode,reason)=>{
 await locator(p,'verdict').selectOption(mode);await locator(p,'reason').selectOption(reason);
};
async function grade(p,pass,label,keyboard=false){
 const check=locator(p,'check');if(keyboard)await check.press('Enter');else await check.tap();
 assert.equal(await locator(p,'result').getAttribute('data-passed'),String(pass));
 assert.equal(await locator(p,'result').getAttribute('data-disposition'),label);
}
async function photo(p,name){
 if(capture){await mkdir(capture,{recursive:true});await p.screenshot({path:resolve(capture,name+'.png')});}
}
async function sync(p,B,C){
 await choose(p,'sync');await locator(p,'B').selectOption(B);await locator(p,'C').selectOption(C);
}
async function score(p,cues,a,b){
 await choose(p,'spot');
 for(const [key,value] of Object.entries(cues))await locator(p,'cues').locator('select[data-cue="'+key+'"]').selectOption(String(value));
 await locator(p,'quiet-in').selectOption(String(a));await locator(p,'quiet-out').selectOption(String(b));
}
(async()=>{
 let browser;
 try{
  host.listen(port,'127.0.0.1');await once(host,'listening');
  browser=await launcher.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const {deskLayout}=await import(pathToFileURL(resolve(root,'src/s06-production-handoff-scene.js')).href);
  const errors=[],assets=[];
  const p=await browser.newPage({viewport:{width:390,height:650},hasTouch:true,reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>assets.push(r.url()));
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await p.addInitScript(()=>{
   const Audio=window.AudioContext;window.m130Audio=0;
   if(Audio)window.AudioContext=new Proxy(Audio,{construct(C,args){window.m130Audio++;return Reflect.construct(C,args);}});
  });
  await p.goto(url);const canvas=locator(p,'canvas');
  await p.waitForFunction(()=>document.querySelector('#hf-canvas')?.dataset.renderer==='perspective');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
  assert.match(await locator(p,'revision').textContent(),/R07-L03.*24 fps/);
  assert.ok(await locator(p,'r11').isEnabled());
  await photo(p,'390-court');
  await canvas.scrollIntoViewIfNeeded();
  const dims=await canvas.boundingBox(),target=deskLayout(dims.width,dims.height).desks[1];
  await canvas.tap({position:{x:target.cx,y:target.cy}});
  assert.equal(await locator(p,'spot').isVisible(),true);
  assert.equal(await locator(p,'sync').isVisible(),false);
  await locator(p,'frame').focus();await p.keyboard.press('PageUp');
  await locator(p,'frame').evaluate(e=>{e.value='96';e.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.match(await locator(p,'shot').textContent(),/发车台.*f96.*f144/);
  assert.match(await locator(p,'now').textContent(),/f96 · 4\.000 s/);
  await sync(p,'b-lock','c-lock');
  // A global pass does not start unless the exact cue card and the independent disposition both pass.
  await score(p,{light:60,cart:120,gate:144},108,132);
  await choose(p,'delivery');await verdict(p,'ready','verified');await grade(p,false,'unverified');
  assert.equal(await locator(p,'proof').locator('[data-rule=cues]').getAttribute('data-pass'),'false');
  assert.ok(await locator(p,'issue').isDisabled());
  await score(p,{light:60,cart:96,gate:144},108,132);
  await choose(p,'delivery');await grade(p,true,'ready');
  assert.equal(await locator(p,'packet-box').isVisible(),false,'passing is not automatic issue or send');
  await locator(p,'issue').tap();
  const packet=JSON.parse(await locator(p,'packet').inputValue());
  assert.deepEqual(packet.cuts,[24,96,144,216]);assert.deepEqual(packet.cueIntent.map(x=>x.frame),[60,96,144]);
  assert.equal(packet.pictureVersion,'R07-L03');assert.equal(packet.disposition,'READY');
  assert.deepEqual(packet.evidence.map(x=>x.residualFrames),[1,-1]);
  assert.deepEqual(packet.silence,{startInclusive:108,endExclusive:132});
  assert.match(await locator(p,'result').textContent(),/未发送/);
  await photo(p,'390-ready-packet');
  await choose(p,'sync');await locator(p,'C').selectOption('c-fit');
  await choose(p,'delivery');
  assert.equal(await locator(p,'packet').inputValue(),'');
  assert.ok(await locator(p,'issue').isDisabled());
  await grade(p,false,'unverified');
  await locator(p,'r11').tap();
  assert.match(await locator(p,'revision').textContent(),/R11-L05.*24 fps/);
  await sync(p,'b-locked','c-before');await score(p,{strap:42,rail:78,roll:156},96,120);
  await choose(p,'delivery');await verdict(p,'ready','verified');await grade(p,false,'unverified');
  await verdict(p,'hold','revision');await grade(p,true,'hold');
  assert.match(await locator(p,'result').textContent(),/HOLD.*不产生下游工单/);
  assert.ok(await locator(p,'issue').isDisabled());
  // Deliberately dispatch a synthetic click even though normal native input is disabled:
  // the handler's pure packet gate must still reject this correct HOLD.
  await locator(p,'issue').dispatchEvent('click');
  assert.equal(await locator(p,'packet-box').isVisible(),false);
  assert.equal(await locator(p,'packet').inputValue(),'');
  await photo(p,'390-hold-no-packet');
  assert.deepEqual(await p.evaluate(()=>({local:localStorage.length,session:sessionStorage.length,audio:window.m130Audio,files:document.querySelectorAll('input[type=file],audio,video').length})),
    {local:0,session:0,audio:0,files:0});
  assert.ok(assets.every(x=>new URL(x).origin===new URL(url).origin&&/\.(?:html|js|css|svg)$/.test(x)));
  assert.equal(await p.locator('a[href$=".html"],a[href*=showcase]').count(),0,'the study does not jump into or credit other rooms');
  await p.reload();
  assert.match(await locator(p,'revision').textContent(),/R07-L03/);
  assert.equal(await locator(p,'B').inputValue(),'');
  assert.equal(await locator(p,'packet-box').isVisible(),false);
  await p.close();
  const desktop=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  await desktop.goto(url);await photo(desktop,'1440-court');await desktop.close();
  const short=await browser.newPage({viewport:{width:320,height:568},reducedMotion:'reduce',forcedColors:'active'});
  short.on('pageerror',e=>errors.push(e.message));
  await short.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await short.goto(url);assert.equal(await short.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.equal(await locator(short,'fallback').isVisible(),true);
  assert.equal(await locator(short,'canvas').isVisible(),false);
  await short.keyboard.press('Tab');assert.match(await short.evaluate(()=>document.activeElement.className),/hf-skip/);
  await short.keyboard.press('Enter');assert.equal(await short.evaluate(()=>document.activeElement.id),'hf-work');
  await locator(short,'B').selectOption('b-lock');await locator(short,'C').selectOption('c-lock');
  await choose(short,'spot',true);
  for(const [key,value] of [['light',60],['cart',96],['gate',144]])await locator(short,'cues').locator('select[data-cue="'+key+'"]').selectOption(String(value));
  await locator(short,'quiet-in').selectOption('108');await locator(short,'quiet-out').selectOption('132');
  await choose(short,'delivery',true);await verdict(short,'ready','verified');await grade(short,true,'ready',true);
  assert.equal(await locator(short,'check').evaluate(e=>getComputedStyle(e).outlineStyle),'solid');
  await locator(short,'issue').press('Enter');assert.deepEqual(JSON.parse(await locator(short,'packet').inputValue()),packet);
  await photo(short,'320-native-forced-ready');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:browser.version(),s06ProductionHandoffMetadataOnly:true,readyCreatesExplicitPacket:true,heldCorrectButNoPacket:true,
    oldCZeroCannotMasquerade:true,packetInvalidatesOnEdit:true,receiptDoesNotWriteStoredState:true,projectedTouch390:true,
    nativeNoCanvasForced320:true,desktop1440:true,lockedCuts:packet.cuts,silence:packet.silence,errors},null,2));
 }finally{await browser?.close();host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
