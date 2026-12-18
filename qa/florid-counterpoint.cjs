const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const pw=require('playwright'),port=+(process.env.QA_PORT||5103),origin='http://127.0.0.1:'+port;
const guide=[[0,2,60],[2,2,67],[4,4,65],[8,2,64],[10,2,67,true],[12,2,67],[14,2,65],[16,2,62],[18,1,57],[19,1,59],[20,2,60],[22,2,59,true],[24,2,59],[26,2,59],[28,4,60]];
const transfer=[[0,4,65],[4,2,64],[6,1,62],[7,1,64],[8,2,67],[10,2,67,true],[12,2,67],[14,2,65],[16,2,64],[18,1,67],[19,1,65],[20,2,64],[22,2,60],[24,2,64],[26,2,67],[28,4,65]];
async function proof(p,w){
 const $=id=>p.locator('#fc-'+id),errors=[],remote=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith(origin))remote.push(r.url());});
 assert.equal((await p.goto(origin+'/florid-counterpoint.html')).status(),200);
 await $('bar').locator('option').nth(7).waitFor({state:'attached'});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
 assert.equal(await $('transfer').isDisabled(),true);
 assert.equal(await $('compare-audio').isDisabled(),true);
 const route=await p.evaluate(async()=>{
  const c=document.querySelector('#fc-canvas'),r=c.getBoundingClientRect();
  const {projectFloridControls}=await import('/src/florid-counterpoint-scene.js');
  const g=projectFloridControls(r.width,r.height,{cantus:[48,50,52,50,53,52,50,48],focusTick:0});
  return {x:r.x+g.bars[1].x,y:r.y+g.bars[1].y};
 });
 if(route.y>p.viewportSize().height)await $('canvas').scrollIntoViewIfNeeded();
 const actual=await p.evaluate(async()=>{
  const c=document.querySelector('#fc-canvas'),r=c.getBoundingClientRect();
  const {projectFloridControls}=await import('/src/florid-counterpoint-scene.js');
  const g=projectFloridControls(r.width,r.height,{cantus:[48,50,52,50,53,52,50,48],focusTick:0});
  return {x:r.x+g.bars[1].x,y:r.y+g.bars[1].y};
 });
 if(w===320)await p.touchscreen.tap(actual.x,actual.y);else await p.mouse.click(actual.x,actual.y);
 assert.equal(await $('bar').inputValue(),'1');
 await $('canvas').press('ArrowRight');assert.equal(await $('slot').inputValue(),'1');
 const pick=async t=>{await $('bar').selectOption(''+Math.floor(t/4));await $('slot').selectOption(''+(t%4));};
 const put=async rows=>{
  for(const [t,n,m] of rows){
   await pick(t);await $('pitch').selectOption(''+m);await $('length').selectOption(''+n);await $('write').press('Enter');
  }
  for(const [t,,,isTie] of rows)if(isTie){await pick(t);await $('tie').press('Enter');assert.equal(await $('untie').evaluate(e=>e===document.activeElement),true);}
 };
 const mark=async at=>{await pick(at);await $('mark').press('Enter');};
 const check=async pass=>{await $('check').press('Enter');assert.equal(await $('result').getAttribute('data-pass'),String(pass),await $('errors').innerText());};
 const cnt=await $('cantus-text').textContent();
 await put(guide);assert.equal(await $('cantus-text').textContent(),cnt);
 await check(false);assert.match(await $('errors').innerText(),/标出一次延宕/);
 await mark(24);await check(false);assert.match(await $('errors').innerText(),/旗子|题面/);
 await mark(12);await check(true);assert.match(await $('result').innerText(),/4–3/);
 assert.equal(await $('compare-audio').isEnabled(),true);
 await $('compare-audio').press('Enter');
 await p.waitForFunction(()=>document.querySelector('#fc-audio').textContent.includes('正在试听'));
 await $('stop').press('Escape');
 assert.equal(await $('compare-audio').evaluate(e=>document.activeElement===e),true);
 await pick(10);await $('untie').press('Enter');await check(false);
 assert.match(await $('errors').innerText(),/重拍不协和/);assert.equal(await $('compare-audio').isDisabled(),true);
 await $('transfer').press('Enter');assert.match(await $('brief').innerText(),/不提示小节/);
 await put(transfer);await mark(16);await check(false);assert.match(await $('errors').innerText(),/旗子不在/);
 await mark(12);await check(true);assert.match(await $('result').innerText(),/7–6/);
 await $('muted').check();
 await $('mix-audio').press('Enter');assert.match(await $('audio').innerText(),/已静音/);
 assert.equal(await $('stop').isDisabled(),true);
 assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
 return {w,firstStagePick:true,prepared43:true,alternateHeldOut76:true,unmarkedAndRestartRejected:true,quietPath:true};
}
(async()=>{
 const name=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
 const cwd=require('node:path').resolve(__dirname,'..');
 const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd});let b;
 try{
  await once(host.stdout,'data');
  b=await pw[name].launch(name==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const rows=await Promise.all([320,1440].map(async w=>{
   const p=await b.newPage({viewport:{width:w,height:w===320?770:960},hasTouch:w===320,reducedMotion:'reduce'});
   try{return await proof(p,w);}finally{await p.close();}
  }));
  const n=await b.newPage({viewport:{width:320,height:700}});
  await n.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await n.goto(origin+'/florid-counterpoint.html');
  await n.locator('#fc-fallback').waitFor({state:'visible'});
  await n.locator('#fc-pitch').selectOption('60');await n.locator('#fc-write').press('Enter');
  assert.match(await n.locator('#fc-draft-text').textContent(),/C4/);
  assert.ok((await n.locator('#fc-write').boundingBox()).height>=44);
  console.log(JSON.stringify({browser:name,rows,noCanvasNative:true}));
 }finally{await b?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
