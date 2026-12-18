// Chromium acceptance; QA_STATIC=1 before registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
 const E=[1.5,7.3,-13.8],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const f=unit(E.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-E[i]);
 const z=Math.min(w/14.65,h/8.2)*Math.hypot(...E)/dot(v,f);return {x:w*.5+z*dot(v,r),y:h*.55-z*dot(v,u)};
}
(async()=>{
 const root=resolve(__dirname,'..'),M=await import(root+'/src/compound-tide-model.js');
 const port=Number(process.env.QA_PORT||4363),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
 const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready);
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:390,height:900},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>{
   const old=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(when=0){(window.ctAudio||=[]).push({when,hz:this.frequency.value,type:this.type});return old.call(this,when);};
  });
  await p.goto(origin+'/');
  if(direct)await p.goto(origin+'/compound-tide.html');
  else{await p.getByRole('button',{name:'Open navigation'}).tap();await p.locator('a[href="./compound-tide.html"]').click();await p.waitForURL(origin+'/compound-tide.html');}
  const b=id=>p.locator('#ct-'+id),canvas=b('canvas');await canvas.waitFor();
  async function hit(n){
   await canvas.scrollIntoViewIfNeeded();const r=await canvas.boundingBox(),i=Math.floor(n/6);
   const q=project(r.width,r.height,[-4.76+(n%6)*1.9,[.58,1.02][i]*.74+.16,[-1.35,1.65][i]]);
   await p.touchscreen.tap(r.x+q.x,r.y+q.y);assert.equal(await p.locator('[data-tick="'+n+'"]').getAttribute('aria-pressed'),'true');
  }
  async function capture(c,btn,kind,marks=[],complete=false){
   await p.evaluate(()=>window.ctAudio=[]);await b(btn).tap();const want=M.take(c,kind,marks);
   await p.waitForFunction(n=>window.ctAudio.length===n,want.length);
   const audio=await p.evaluate(()=>window.ctAudio),t0=audio[0].when;
   for(const [i,e] of want.entries()){
    assert.ok(Math.abs(audio[i].when-t0-e.at)<1e-6);assert.ok(Math.abs(audio[i].hz-e.hz)<.001);assert.equal(audio[i].type,e.type);
   }
   if(complete)await p.waitForFunction(()=>document.querySelector('#ct-progress').textContent.includes('已完整听过'),null,{timeout:6500});
   else await b('stop').tap();
  }
  const c=M.CASES[0];
  await capture(c,'grid','grid');await capture(c,'triple','triple');await capture(c,'duple','compound');
  await capture(c,'phrase','phrase',[],true);
  for(const n of [0,2,4,6,8,10])await p.locator('[data-tick="'+n+'"]').tap();
  await b('submit').tap();assert.match(await b('proof').textContent(),/2\+2\+2/);
  assert.ok(await b('transfer').isDisabled());
  await b('clear').tap();
  for(const n of [0,1,2,3,4,5])await p.locator('[data-tick="'+n+'"]').tap();
  await b('submit').tap();assert.match(await b('proof').textContent(),/六个细分/);
  await b('clear').tap();
  for(const n of [0,3,6])await hit(n);
  await p.locator('[data-tick="8"]').focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter');
  assert.equal(await p.locator('[data-tick="9"]').getAttribute('aria-pressed'),'true');
  await capture(c,'marked','marked',M.ANCHORS);
  await b('submit').tap();assert.match(await b('result').textContent(),/都找到 3\+3/);
  await b('transfer').tap();assert.match(await b('case').textContent(),/钢片浪涌.*92/);
  assert.ok(await b('duple').isDisabled());
  const neutral=await canvas.evaluate(x=>x.toDataURL());await capture(M.CASES[1],'phrase','phrase',[],true);
  assert.equal(await canvas.evaluate(x=>x.toDataURL()),neutral);
  for(const n of [0,3,6,9])await hit(n);
  await b('submit').tap();assert.match(await b('result').textContent(),/都找到/);
  await b('next').tap();assert.match(await b('case').textContent(),/暗湾木笛/);
  assert.deepEqual(errors,[]);
  if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
  const fb=await browser.newPage({viewport:{width:320,height:800},hasTouch:true,reducedMotion:'reduce'});
  await fb.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;localStorage.setItem('overtone-academy-v1','{"muted":true}');});
  await fb.goto(origin+'/compound-tide.html');assert.ok(await fb.locator('#ct-fallback').isVisible());
  assert.ok(await fb.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  await fb.locator('[data-tick="3"]').tap();assert.equal(await fb.locator('[data-tick="3"]').getAttribute('aria-pressed'),'true');
  await fb.locator('#ct-phrase').tap();assert.match(await fb.locator('#ct-audio').textContent(),/已静音/);
  console.log('M63 QA passed: touched actual 3D spots, native keys, precise 6/8/3/4/grid/draft Web Audio, rejected six markers and 3/4, held-out visible neutrality, 320px Canvas fallback.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
