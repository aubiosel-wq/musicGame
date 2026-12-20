'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49091);
const base='http://127.0.0.1:'+port,url=base+'/figured-bass-workshop.html';
const q=(p,id)=>p.locator('#obf-'+id),click=(p,id)=>q(p,id).click();
const select=(p,id,value)=>q(p,id).selectOption(String(value));
const status=(p,s)=>p.waitForFunction(s=>document.querySelector('#obf-status')?.textContent.includes(s),s);
const roles=['tenor','alto','soprano'];
const G=[[55,60,64],[55,60,67],[57,62,72],[62,65,71],[55,64,72]];
const G2=[[52,60,67],[55,60,64],[60,62,69],[59,65,74],[60,64,67]];
const T=[[50,58,62],[50,55,67],[51,60,69],[57,66,72],[62,67,70]];
async function write(p,slot,part,midi){
 await select(p,'slot',slot);await select(p,'voice',part);await select(p,'pitch',midi??'');
 if(await q(p,'write').isEnabled())await click(p,'write');
}
async function fill(p,rows){
 for(const [i,row] of rows.entries())for(const [j,num] of row.entries())await write(p,i,roles[j],num);
}
async function checked(p,passed){
 await click(p,'check');a.equal(await q(p,'result').getAttribute('data-pass'),String(passed));
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>120)throw Error('local app did not start');await new Promise(r=>setTimeout(r,40));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(()=>{
   const Native=window.AudioContext||window.webkitAudioContext;
   window.obfWitness={starts:[],contexts:0,stops:0};
   if(!Native)return;
   class Wrapped extends Native{
    constructor(...args){super(...args);window.obfWitness.contexts++;}
    createOscillator(){
     const oscillator=super.createOscillator(),frequency=oscillator.frequency.setValueAtTime.bind(oscillator.frequency),start=oscillator.start.bind(oscillator);
     const stop=oscillator.stop.bind(oscillator);
     oscillator.stop=(...args)=>{const out=stop(...args);if(!args.length)window.obfWitness.stops++;return out;};
     let authored;
     oscillator.frequency.setValueAtTime=(hz,time)=>{authored=hz;return frequency(hz,time);};
     oscillator.start=(time)=>{start(time);window.obfWitness.starts.push({time,authored});};
     return oscillator;
    }
   }
   if(window.AudioContext)window.AudioContext=Wrapped;
   if(window.webkitAudioContext)window.webkitAudioContext=Wrapped;
  });
  a.equal((await p.goto(url)).status(),200);
  a.ok(!await q(p,'root').isVisible());
  await p.locator('#fb-pitch').selectOption('52');
  const legacy=await p.locator('#fb-frames').innerText();
  await p.locator('#fb-save').click();a.ok(await p.locator('#fb-hear-a').isEnabled());
  await q(p,'open').tap();
  await p.waitForFunction(()=>document.activeElement.id==='obf-transport');
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const c=q(p,'canvas');await c.waitFor({state:'visible'});
  const size=await c.evaluate(e=>[e.width,e.clientWidth,e.height,e.clientHeight]);a.equal(size[0],size[1]*2);a.equal(size[2],size[3]*2);
  const cold=await q(p,'draft').innerText();
  a.equal((cold.match(/未写/g)||[]).length,15);
  const fixed=await q(p,'source').textContent();
  await checked(p,false);a.equal(await q(p,'result').getAttribute('data-complete'),'false');
  a.ok(await q(p,'play').isEnabled());
  await select(p,'scope','soprano');await click(p,'play');await status(p,'没有启动声音');
  a.equal(await p.evaluate(()=>obfWitness.contexts),0);
  const hit=await c.evaluate(async el=>{
   const {projectOpenFiguredBass}=await import('/src/open-figured-bass-scene.js');
   const {getStudy}=await import('/src/open-figured-bass-model.js');
   const pick=projectOpenFiguredBass(el.clientWidth,el.clientHeight,getStudy('guide')).targets.find(x=>x.kind==='slot'&&x.value===2);
   return {x:pick.x+pick.w*.5+el.clientLeft,y:pick.y+pick.h*.5+el.clientTop,hit:[pick.w,pick.h]};
  });
  a.ok(Math.min(...hit.hit)>=44);
  await c.tap({position:{x:hit.x,y:hit.y}});a.equal(await q(p,'slot').inputValue(),'2');
  await c.press('ArrowLeft');a.equal(await q(p,'slot').inputValue(),'1');
  await c.press('ArrowUp');a.equal(await q(p,'voice').inputValue(),'alto');
  await p.locator('[data-obf-view=compare]').click();
  a.equal(await q(p,'draft').innerText(),cold);a.equal(await q(p,'source').textContent(),fixed);
  a.equal(await p.evaluate(()=>obfWitness.contexts),0);
  await fill(p,G);await checked(p,true);
  await write(p,0,'alto',64);await write(p,0,'soprano',60);
  await checked(p,false);
  a.deepEqual([...new Set(await q(p,'result').locator('[data-issue]').evaluateAll(rows=>rows.map(r=>r.dataset.issue)))],['crossing']);
  const foil=await q(p,'draft').innerText();
  a.match(foil,/女低 A E4.*高声 S C4/);
  await fill(p,G2);await checked(p,true);
  a.equal(await q(p,'source').textContent(),fixed);
  await select(p,'scope','soprano');await click(p,'play');await status(p,'正在试听');
  const scheduled=await p.evaluate(()=>obfWitness.starts);
  a.equal(scheduled.length,5);
  a.deepEqual(scheduled.map(e=>Math.round(69+12*Math.log2(e.authored/440))),G2.map(r=>r[2]));
  a.deepEqual(scheduled.map(e=>Math.round((e.time-scheduled[0].time)*1000)),[0,600,1200,2400,3000]);
  await click(p,'back');
  a.ok(await p.evaluate(()=>obfWitness.stops>=1&&obfWitness.stops<=5));
  a.equal(await p.evaluate(()=>document.activeElement.id),'obf-open');
  a.equal(await p.locator('#fb-frames').innerText(),legacy);a.ok(await p.locator('#fb-hear-a').isEnabled());
  await q(p,'open').click();a.match(await q(p,'proof').innerText(),/尚无/);
  a.equal(await p.evaluate(()=>obfWitness.starts.length),5);
  await p.locator('[data-obf-study=transfer]').click();
  const held=await q(p,'source').textContent();a.match(held,/7\/♯3/);
  a.equal((await q(p,'draft').innerText()).match(/未写/g)?.length,15);
  await fill(p,T);await checked(p,true);
  await write(p,1,'tenor',55);await write(p,1,'alto',62);await checked(p,false);
  a.deepEqual([...new Set(await q(p,'result').locator('[data-issue]').evaluateAll(rows=>rows.map(r=>r.dataset.issue)))],['parallel']);
  await p.goto(base+'/');await p.goBack();await p.waitForURL(url);
  a.ok(!await q(p,'root').isVisible());
  await click(p,'open');await p.waitForFunction(()=>document.activeElement.id==='obf-transport');
  a.equal(await q(p,'draft').innerText(),cold);
  a.deepEqual(errors,[]);
  for(const mode of ['forced','noCanvas']){
   const other=await b.newPage({viewport:{width:320,height:568},reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none'});
   if(mode==='noCanvas')await other.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='obf-canvas'?null:get.apply(this,args);};
   });
   await other.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   await other.goto(url);await click(other,'open');await q(other,'fallback').waitFor({state:'visible'});
   a.ok(!await q(other,'canvas').isVisible());await write(other,1,'soprano',67);
   a.match(await q(other,'draft').innerText(),/高声 S G4/);
   a.equal(await other.evaluate(()=>document.documentElement.scrollWidth),320);
   await other.close();
  }
  console.log(JSON.stringify({engine,width:320,actualDpr:2,projectedTouchAndKeyboard:true,coldNoSoprano:true,twoAuthoredSopranoPaths:true,nativeGuideSopranoOscillators:5,multisetRoleContrast:true,isolatedParallelHeldout:true,legacyVisitKept:true,forcedAndNoCanvas:true,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
