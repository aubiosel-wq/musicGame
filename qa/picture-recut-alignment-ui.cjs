/* M339 independent keyboard/touch/Canvas-native gameplay integration.
   Uses a synthetic visualization clock, not native PCM/hardware timing. */
const A=require('node:assert/strict');
const {launchAndServe}=require('./picture-recut-alignment-runner.cjs');
const q=(p,id)=>p.locator('#pra-'+id);
const key=(p,id)=>q(p,id).press('Enter');
const select=(p,id,v)=>q(p,id).selectOption(String(v));
const text=(p,id)=>q(p,id).innerText();
const off=async(p,id)=>A.ok(await q(p,id).isDisabled(),'expected disabled: '+id);
const on=async(p,id)=>A.ok(await q(p,id).isEnabled(),'expected enabled: '+id);
const isHidden=async(p,id)=>A.ok(await q(p,id).isHidden(),'expected hidden: '+id);
const advance=(p,xs)=>p.evaluate(async values=>{
 for(const t of values){
  __pra.time=__pra.start+t;
  await new Promise(resolve=>requestAnimationFrame(resolve));
 }
},xs);
const mark=p=>p.evaluate(()=>__pra.start=__pra.time);
const hold=(p,here)=>q(p,here+'-panel').waitFor({state:'visible'});
const expectedTitles={picture:'看片台',align:'对位台',review:'回看席'};
async function travel(p,from,to){
 const draft=await text(p,'draft');
 await select(p,'station',to);await hold(p,from);await isHidden(p,to+'-panel');A.equal(await text(p,'draft'),draft);
 await mark(p);await key(p,'go');
 if(await q(p,'station').isDisabled())await advance(p,[250,500,750,1000,1250,1500,1750,2000]);
 await hold(p,to);A.equal(await text(p,'arrival'),expectedTitles[to]);A.equal(await text(p,'draft'),draft);
 A.equal(await p.evaluate(()=>document.activeElement.id),'pra-arrival');
}
async function frame(p,n){
 const s=q(p,'frame');await s.press('Home');await p.keyboard.press('ArrowRight');
 for(let i=1;i<n;i++)await p.keyboard.press('ArrowRight');
 A.equal(await s.inputValue(),String(n));
 return text(p,'frame-state');
}
async function cue(p,k,v){
 const before=await text(p,'draft');
 await select(p,'cue',k);await select(p,'cue-frame',v);
 A.equal(await text(p,'draft'),before,'cue input is only a preselection');
 await key(p,'write-cue');
}
async function bed(p,start,end,join){
 const before=await text(p,'draft');
 await select(p,'bed-start',start);await select(p,'bed-end',end);await select(p,'bed-join',join);
 A.equal(await text(p,'draft'),before,'bed edit is only a preselection');
 await key(p,'write-bed');
}
function samplePlan(events,unit){
 return events.map(([id,voice,start,end])=>[id,voice,start,end,start*unit,end*unit])
  .sort((a,b)=>a[2]-b[2]||a[0].localeCompare(b[0]));
}
async function timeline(p,expected){
 const actual=await q(p,'event-timeline').locator('li[data-id]').evaluateAll(list=>list.map(({dataset:e})=>
  [e.id,e.voice,+e.startFrame,+e.endFrame,+e.startSample,+e.endSample]).sort((a,b)=>a[2]-b[2]||a[0].localeCompare(b[0])));
 A.deepEqual(actual,expected);
}
async function start(p,id){
 await mark(p);await key(p,'play-'+id);await on(p,'stop');
}
async function finish(p,ms,step=43){
 // Sampling every <=43 ms demonstrates all ~160 ms time bins and every >=100 ms hit.
 const interior=Array.from({length:Math.ceil(ms/step)},(_,j)=>j*step);
 await advance(p,[...interior,ms+5]);
 await p.waitForFunction(()=>document.querySelector('#pra-stop').disabled);
}
const original=/旧版混合：已呈现/,current=/当前改剪草稿混合：已呈现/;
async function proof(p,a,b){
 const s=await text(p,'proof');A.equal(original.test(s),a,s);A.equal(current.test(s),b,s);
}
async function check(p,flags){
 await on(p,'check');await key(p,'check');
 A.equal(await q(p,'result').getAttribute('data-passed'),String(flags.every(Boolean)));
 A.deepEqual((await q(p,'result').locator('li').allTextContents()).map(s=>s.trim().endsWith('：符合')),flags);
}
(async()=>{
 const run=await launchAndServe();
 const errors=[],outside=[];
 try{
  async function open(native){
   const page=await run.browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:native?'reduce':'no-preference'});
   page.on('pageerror',e=>errors.push(e.stack??String(e)));
   await page.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(run.url+'/'))return route.continue();
    outside.push(url);return route.abort();
   });
   await page.addInitScript(({native})=>{
    const clock=window.__pra={time:20000,start:20000,writes:0,starts:0,taps:0,contextReads:0};
    performance.now=()=>clock.time;
    const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>raf(()=>f(clock.time));
    if(native)HTMLCanvasElement.prototype.getContext=()=>{clock.contextReads++;return null;};
    for(const call of ['setItem','removeItem','clear']){
     const impl=Storage.prototype[call];Storage.prototype[call]=function(...args){clock.writes++;return impl.apply(this,args);};
    }
    const AC=window.AudioContext??window.webkitAudioContext;
    if(AC){
     const orig=AC.prototype.createBufferSource;AC.prototype.createBufferSource=function(...args){clock.starts++;return orig.apply(this,args);};
    }
    document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.closest('#pra-read'))clock.taps++;},true);
   },{native});
   await page.goto(run.url+'/picture-recut-alignment.html');
   await page.waitForFunction(mode=>document.querySelector('#pra-stage-shell').dataset.renderer===mode,native?'native':'canvas');
   A.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
   await hold(page,'picture');await off(page,'cut');await off(page,'frame');await proof(page,false,false);
   A.equal(await q(page,'fallback').isVisible(),native);
   return page;
  }
  const g=await open(false);
  await q(g,'read').tap();
  A.ok(await g.evaluate(()=>__pra.taps)>0,'no trusted touch opened the picture reel');
  A.equal(await q(g,'cut').inputValue(),'original');
  await select(g,'cut','revised');
  A.match(await frame(g,59),/第\s*59\s*帧.*源帧\s*11(?:\D|$)/);
  A.match(await frame(g,60),/第\s*60\s*帧.*源帧\s*0(?:\D|$)/);
  await travel(g,'picture','align');
  for(const [id,at] of [['a',36],['b',74],['c',118]])await cue(g,id,at);
  await bed(g,36,96,'continuous');
  await travel(g,'align','review');
  await q(g,'visual-only').check();
  await off(g,'check');
  await start(g,'original');await advance(g,[150,1500]);await key(g,'stop');await proof(g,false,false);
  await start(g,'original');await advance(g,[5005]);
  await g.waitForFunction(()=>document.querySelector('#pra-stop').disabled);
  await proof(g,false,false);
  await select(g,'mode','cues');await start(g,'original');
  await timeline(g,samplePlan([['a','hit',24,27],['b','hit',62,65],['c','hit',106,109]],2000));
  await finish(g,5000);await proof(g,false,false);
  await select(g,'mode','mix');
  await start(g,'original');
  await timeline(g,samplePlan([['a','hit',24,27],['b','hit',62,65],['c','hit',106,109],['bed-a','bed',36,84]],2000));
  await finish(g,5000);await proof(g,true,false);await off(g,'check');
  await start(g,'draft');
  await timeline(g,samplePlan([['a','hit',36,39],['b','hit',74,77],['c','hit',118,121],['bed-a','bed',36,96]],2000));
  await finish(g,5500);await proof(g,true,true);await isHidden(g,'result');
  await check(g,[false,true,true,true]);
  await travel(g,'review','align');await cue(g,'a',24);await bed(g,36,96,'restart');
  await travel(g,'align','review');
  await proof(g,true,false);await off(g,'check');await isHidden(g,'result');
  await start(g,'draft');
  await timeline(g,samplePlan([['a','hit',24,27],['b','hit',74,77],['c','hit',118,121],['bed-a','bed',36,60],['bed-b','bed',60,96]],2000));
  await finish(g,5500);await check(g,[true,true,true,false]);
  await travel(g,'review','align');await bed(g,36,96,'continuous');await travel(g,'align','review');
  await proof(g,true,false);await off(g,'check');
  await start(g,'draft');await finish(g,5500);await check(g,[true,true,true,true]);
  A.deepEqual(await g.evaluate(()=>[__pra.writes,__pra.starts]),[0,0]);await g.close();

  const t=await open(true);await t.locator('[data-pra-case=transfer]').press('Enter');
  await key(t,'read');A.match(await frame(t,59),/第\s*59\s*帧.*源帧\s*11(?:\D|$)/);
  await select(t,'cut','revised');A.match(await frame(t,48),/第\s*48\s*帧.*源帧\s*12(?:\D|$)/);
  await travel(t,'picture','align');
  for(const [id,at] of [['a',24],['b',48],['c',58],['d',90]])await cue(t,id,at);
  await bed(t,36,68,'continuous');
  await travel(t,'align','review');await q(t,'visual-only').check();
  await start(t,'original');
  await timeline(t,samplePlan([['a','hit',24,27],['b','hit',54,57],['c','hit',70,73],['d','hit',102,105],['bed-a','bed',36,80]],1600));
  await finish(t,4400);await proof(t,true,false);
  await start(t,'draft');
  await timeline(t,samplePlan([['a','hit',24,27],['b','hit',48,51],['c','hit',58,61],['d','hit',90,93],['bed-a','bed',36,68]],1600));
  await finish(t,4000);await check(t,[true,false,true,true]);
  await travel(t,'review','align');await select(t,'cue','b');await key(t,'clear-cue');await travel(t,'align','review');
  await proof(t,true,false);
  await start(t,'draft');
  const dropped=samplePlan([['a','hit',24,27],['c','hit',58,61],['d','hit',90,93],['bed-a','bed',36,68]],1600);
  await timeline(t,dropped);await finish(t,4000);await off(t,'check');
  await travel(t,'review','align');await cue(t,'b','drop');await travel(t,'align','review');
  await proof(t,true,false);await off(t,'check');
  await start(t,'draft');await timeline(t,dropped);await finish(t,4000);await check(t,[true,true,true,true]);
  await key(t,'reset');await hold(t,'picture');await off(t,'frame');await proof(t,false,false);
  A.deepEqual(await t.evaluate(()=>[__pra.writes,__pra.starts]),[0,0]);await t.close();
  A.deepEqual({errors,outside},{errors:[],outside:[]});
  console.log(JSON.stringify({browser:run.engine,version:run.browser.version(),passed:true,modules:['guide 320px Canvas/touch','transfer 320px native/keyboard','foil, replay and draft invalidation','proof intervals / raw event integer coordinates','visual-only no audio and storage writes']},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
