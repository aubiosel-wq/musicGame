'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44984),origin='http://127.0.0.1:'+port;
const guide={p:[1,5,48],q:[4,6,67],r:[8,11,57]},west={...guide,s:[6,7,74]},east={p:[7,11,48],q:[6,8,67],r:[1,4,57],s:[5,6,74]};
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});const results=[];
  for(const mode of ['draw','forced','native']){
   const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
   const errors=[],off=[];p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{const q=r.request();if(new URL(q.url()).origin===origin&&q.method()==='GET')return r.continue();off.push(q.url());return r.abort();});
   await p.addInitScript(mode=>{
    if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
    const q=window.gspNative={contexts:0,on:[],off:[]};
    const Base=window.AudioContext??window.webkitAudioContext;
    if(Base)window.AudioContext=class extends Base{constructor(...args){super(...args);q.contexts++;}};
    const on=OscillatorNode.prototype.start,off=OscillatorNode.prototype.stop;
    OscillatorNode.prototype.start=function(t,...args){q.on.push([t,this.frequency.value,this.type]);return on.call(this,t,...args);};
    OscillatorNode.prototype.stop=function(t,...args){if(Number.isFinite(t))q.off.push(t);return Number.isFinite(t)?off.call(this,t,...args):off.call(this,...args);};
   },mode);
   await p.goto(origin+'/composition-practice-arcade.html');
   const x=id=>p.locator('#gsp-'+id),click=id=>x(id).press('Enter'),set=(id,value)=>x(id).selectOption(String(value));
   const choose=(k,v)=>p.locator(`[data-gsp-${k}="${v}"]`).press('Enter');
   const counts=()=>p.evaluate(()=>[gspNative.contexts,gspNative.on.length,gspNative.off.length]);
   const cpa=p.locator('#cpa-canvas'), cpaButton=p.locator('#cpa-plinth-open');
   a.equal(await cpaButton.isHidden(),true);
   await p.locator('#cpa-moves [data-direction=north]').press('Enter');
   a.equal(await cpa.getAttribute('data-waypoint'),'concourse');
   const locus=await cpa.evaluate(n=>[n.dataset.waypoint,n.dataset.x,n.dataset.z]);
   await cpaButton.press('Enter');await x('transport').waitFor();
   a.ok(await x('transport').evaluate(n=>n===document.activeElement));
   a.equal(await p.locator('.cpa-skip').getAttribute('href'),'#gsp-transport');
   a.equal(await x('canvas').isVisible(),mode==='draw');
   a.equal(await x('fallback').isVisible(),mode!=='draw');
   a.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),mode==='forced');
   a.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   const fixed=await x('source').textContent();
   if(mode==='draw'){
    const cv=x('canvas');await cv.scrollIntoViewIfNeeded();const bb=await cv.boundingBox();
    const target=await p.evaluate(async({width,height})=>{
     const g=await import('/src/arcade-graphic-score-scene.js'),m=await import('/src/arcade-graphic-score-model.js');
     return g.projectGraphicScorePlinth(width,height,m.getStudy('guide')).targets.find(t=>t.value==='q');
    },bb);
    a.ok(target.w>=44&&target.h>=44);await p.touchscreen.tap(bb.x+target.x,bb.y+target.y);
    a.equal(await x('plate').inputValue(),'q');a.equal(await x('start').inputValue(),'');
   }
   await choose('side','east');a.equal(await x('source').textContent(),fixed);a.match(await x('map-note').textContent(),/东侧.*由西往东/);
   await click('play-full');a.deepEqual(await counts(),[0,0,0]);a.ok(await x('check').isDisabled());
   async function writeVersion(ver,table,dir,{only=null}={}){
    await choose('version',ver);
    if(dir){await set('direction',dir);await click('write-direction');}
    for(const [id,[start,end,midi]] of Object.entries(table)){
     if(only&&id!==only)continue;
     await set('plate',id);await set('start',start);await set('end',end);await set('pitch',midi);
     if(await x('play-full').isEnabled())throw Error('Uncommitted choices should not become the audible plan');
     await click('write-note');
    }
   }
   const complete=()=>p.waitForFunction(()=>document.querySelector('#gsp-clock').textContent==='时间轴已走完。',null,{timeout:9000});
   async function play(ver){await choose('version',ver);await click('play-full');await complete();}
   if(mode==='draw'){
    await writeVersion('a',guide,'west-east');await writeVersion('b',guide,'west-east');
    await play('a');a.ok(await x('check').isDisabled());
    await play('b');await click('check');
    a.match(await x('result').textContent(),/两版还没有真正发声不同/);a.deepEqual(await counts(),[1,6,6]);
    await writeVersion('b',{r:[8,11,60]},null,{only:'r'});a.ok(await x('check').isDisabled());
    await play('b');await click('check');
    a.match(await x('result').textContent(),/两份实现都符合作者图例/);
    const guideGraph=await p.evaluate(()=>gspNative.on.map(x=>x[1]));
    a.equal(guideGraph[2],220);a.equal(guideGraph[8],Math.fround(261.6255653005986),'native AudioParam C4, represented as Float32');
    a.deepEqual(await counts(),[1,9,9]);
    await choose('study','transfer');await choose('side','west');a.match(await x('map-note').textContent(),/西侧.*由东往西/);
    a.ok(await x('result').isHidden());a.ok(await x('check').isDisabled());
    await writeVersion('a',west,'east-west');await writeVersion('b',{...east,r:[1,4,60]},'east-west');
    await play('a');await play('b');await click('check');
    for(const id of ['P','Q','R','S'])a.match(await x('result').textContent(),new RegExp(id+'：起音、收声待核对'));
    await writeVersion('a',east,null);a.ok(await x('result').isHidden());a.ok(await x('check').isDisabled());
    a.match(await x('receipts').textContent(),/实现 B：试听完整/);await play('a');await click('check');
    a.match(await x('result').textContent(),/两份实现都符合作者图例/);
    a.deepEqual(await counts(),[1,21,21]);
   }else{
    await x('quiet').check();await writeVersion('a',guide,'west-east');
    await writeVersion('b',{...guide,r:[8,11,60]},'west-east');
    await play('a');await play('b');await click('check');
    a.match(await x('result').textContent(),/两份实现都符合作者图例/);
    a.match(await x('result').textContent(),/仅核对记谱，没有产生试听结果/);
    a.deepEqual(await counts(),[0,0,0]);
   }
   await click('back');a.equal(await x('root').isHidden(),true);a.ok(await cpaButton.evaluate(n=>document.activeElement===n));
   a.deepEqual(await cpa.evaluate(n=>[n.dataset.waypoint,n.dataset.x,n.dataset.z]),locus);
   a.equal(await p.locator('.cpa-skip').getAttribute('href'),'#cpa-controls');
   if(mode==='draw'){
    await cpaButton.press('Enter');await x('transport').waitFor();
    a.match(await x('receipts').textContent(),/实现 B：试听完整/); // same visit retains the workspace
    await click('back');
    await p.locator('.cpa-nav a').first().press('Enter');await p.waitForURL(origin+'/index.html');
    await p.goBack();await p.waitForFunction(()=>document.querySelector('#cpa-canvas')?.dataset.waypoint==='entry');
    a.equal(await cpaButton.isHidden(),true);
    await p.locator('#cpa-moves [data-direction=north]').press('Enter');
    await cpaButton.press('Enter');await x('transport').waitFor();
    a.equal(await x('root').locator('[data-gsp-study="guide"]').getAttribute('aria-pressed'),'true');
    a.match(await x('receipts').textContent(),/实现 A：尚无；实现 B：尚无/);
    a.equal(await x('start').inputValue(),'');a.ok(await x('check').isDisabled());
   }
   a.deepEqual(errors,[]);a.deepEqual(off,[]);
   results.push(mode);await p.close();
  }
  console.log(JSON.stringify({engine,version:browser.version(),results,actualDifferentPitches:true,unchangedGeometryFromView:true,coldNoAudioAndNoAutograde:true,retainsExactConcourse:true,coldHistoryReset:true,physical:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
