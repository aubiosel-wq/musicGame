'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49121);
const base='http://127.0.0.1:'+port,url=base+'/shakuhachi-notation-room.html',keys=['depart','reach','leave','home'];
const q=(p,k)=>p.locator('#spg-'+k),click=(p,k)=>q(p,k).click(),sel=(p,k,v)=>q(p,k).selectOption(String(v));
const status=(p,text)=>p.waitForFunction(text=>document.querySelector('#spg-status')?.textContent.includes(text),text);
async function assign(p,k,v){await sel(p,k,v);if(await q(p,'write-'+k).isEnabled())await click(p,'write-'+k);}
async function at(p,k,v){await sel(p,'position',k);await sel(p,'tick',v);if(await q(p,'write').isEnabled())await click(p,'write');}
async function fit(p,k,knots){
 await assign(p,'gesture',k);await assign(p,'breath','continuous');
 for(const [i,tick] of knots.entries())await at(p,keys[i],tick);
}
async function check(p,pass){await click(p,'check');a.equal(await q(p,'result').getAttribute('data-pass'),String(pass));}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(()=>{
   const Native=window.AudioContext||window.webkitAudioContext;
   window.spgNative={contexts:0,tracks:[]};
   if(!Native)return;
   class Wrapped extends Native{
    constructor(...args){super(...args);window.spgNative.contexts++;}
    createOscillator(){
     const osc=super.createOscillator(),on=osc.start.bind(osc),off=osc.stop.bind(osc),schedule=osc.frequency.setValueAtTime.bind(osc.frequency);
     const r={cuts:0};
     osc.frequency.setValueAtTime=(f,t)=>{r.initial=f;return schedule(f,t);};
     osc.start=time=>{on(time);Object.assign(r,{shape:osc.type,time});window.spgNative.tracks.push(r);};
     osc.stop=(...args)=>{off(...args);if(args.length)r.booked=args[0];else r.cuts++;};
     return osc;
    }
   }
   if(window.AudioContext)window.AudioContext=Wrapped;
   if(window.webkitAudioContext)window.webkitAudioContext=Wrapped;
  });
  a.equal((await p.goto(url)).status(),200);
  const old=p.locator('#sr-state');await p.locator('#sr-rest').click();const oldText=await old.innerText();
  await p.locator('#sr-mute').check();
  a.ok(await q(p,'root').isHidden());
  await q(p,'open').tap();await p.waitForFunction(()=>document.activeElement.id==='spg-transport');
  const canvas=q(p,'canvas');await canvas.waitFor();
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  a.ok(await q(p,'visual-only').isChecked());
  const cold=await q(p,'draft').innerText(),literal=await q(p,'source').textContent();
  a.match(cold,/未写/);
  const target=await canvas.evaluate(async el=>{
   const {projectShakuhachiPitchGesture}=await import('/src/shakuhachi-pitch-gesture-scene.js');
   const {getStudy}=await import('/src/shakuhachi-pitch-gesture-model.js');
   const s=projectShakuhachiPitchGesture(el.clientWidth,el.clientHeight,getStudy('guide'),{selected:'depart'});
   const t=s.targets.find(z=>z.value===2);
   return {x:t.x+t.w/2+el.clientLeft,y:t.y+t.h/2+el.clientTop,w:t.w,h:t.h,d:el.width/el.clientWidth};
  });
  a.ok(Math.min(target.w,target.h)>=44);a.equal(target.d,2);
  await canvas.tap({position:{x:target.x,y:target.y}});a.equal(await q(p,'position').inputValue(),'leave');
  await canvas.press('ArrowRight');a.equal(await q(p,'position').inputValue(),'home');
  await p.locator('[data-spg-view=profile]').click();a.equal(await q(p,'draft').innerText(),cold);
  await click(p,'play-reference');await status(p,'静默时钟');a.equal(await p.evaluate(()=>spgNative.contexts),0);
  await click(p,'stop');
  await q(p,'visual-only').uncheck();await sel(p,'scope','tube');
  await click(p,'play-draft');await status(p,'没有启动音频');a.equal(await p.evaluate(()=>spgNative.contexts),0);
  await fit(p,'meri',[2,4,6,8]);await check(p,true);
  a.equal(await q(p,'source').textContent(),literal);
  await at(p,'reach',5);await check(p,false);a.match(await q(p,'result').innerText(),/覆盖整个指定保持时窗：请复核/);
  await at(p,'reach',4);
  await assign(p,'breath','reattack');await check(p,false);a.match(await q(p,'result').innerText(),/在同一次起音里完成：请复核/);
  await click(p,'play-draft');await status(p,'正在播放');
  let actual=await p.evaluate(()=>spgNative.tracks.slice(-2));
  a.equal(actual.length,2);a.deepEqual(actual.map(x=>x.shape),['triangle','triangle']);
  a.ok(Math.abs(actual[0].booked-actual[1].time)<1e-9);
  await click(p,'stop');a.ok(await p.evaluate(()=>spgNative.tracks.some(r=>r.cuts>0)));
  await assign(p,'breath','continuous');await check(p,true);
  await click(p,'play-draft');await status(p,'实际播放完成。');a.match(await q(p,'proof').innerText(),/仅草稿/);
  a.equal(await p.evaluate(()=>spgNative.tracks.length),3);
  await p.locator('[data-spg-study=transfer]').click();
  await fit(p,'kari',[3,6,8,10]);await check(p,true);
  await assign(p,'gesture','meri');await check(p,false);a.match(await q(p,'result').innerText(),/相对音高的正确方向：请复核/);
  await assign(p,'gesture','kari');await check(p,true);
  const held=await q(p,'draft').innerText();
  await click(p,'back');a.equal(await p.evaluate(()=>document.activeElement.id),'spg-open');
  a.equal(await old.innerText(),oldText);a.ok(await p.locator('#sr-mute').isChecked());
  await click(p,'open');await canvas.waitFor();a.equal(await q(p,'draft').innerText(),held);
  await p.goto(base+'/');await p.goBack();await p.waitForURL(url);a.ok(await q(p,'root').isHidden());
  await click(p,'open');await canvas.waitFor();a.equal(await q(p,'draft').innerText(),cold);
  for(const mode of ['forced','noCanvas']){
   const f=await browser.newPage({viewport:{width:320,height:568},forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce'});
   if(mode==='noCanvas')await f.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='spg-canvas'?null:get.apply(this,args);};});
   await f.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   await f.goto(url);await click(f,'open');await q(f,'fallback').waitFor();a.ok(await q(f,'canvas').isHidden());
   await fit(f,'meri',[3,4,7,9]);await check(f,true);await f.close();
  }
  a.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,width:320,projectedInput:true,dpr:2,actualSourceSplit:true,fullTubeReceipt:true,wrongMiddleAndWrongDirection:true,legacyDraftRetained:true,physical:false}));
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
