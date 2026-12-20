'use strict';
const a = require('node:assert/strict'), pw = require('playwright'), {spawn} = require('node:child_process'), {resolve} = require('node:path');
const root = resolve(__dirname,'..'), engine = process.env.QA_BROWSER || 'chromium', port = Number(process.env.QA_PORT || 44997);
const base = 'http://127.0.0.1:' + port;
const url = base+'/french-word-boundary-route.html';
const id = (p, k) => p.locator('#fwe-'+k);
const select = (p,k,v) => id(p,k).selectOption(v);
const click = (p,k) => id(p,k).click();
const blank = p => id(p,'written').innerText();
const flags = p => p.locator('#fwe-result').getAttribute('data-pass');
async function caseWrite(p, target, verse, anchor){
 await select(p,'target',target);
 await select(p,'verse',verse);await click(p,'write-verse');
 await select(p,'anchor',anchor);await click(p,'write-anchor');
}
async function waitText(p, key, text) {
 await p.waitForFunction(([key,text]) => document.querySelector('#fwe-'+key).textContent.includes(text),[key,text]);
}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:1});
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(()=>{
   window.fweStarts=[];window.fweCuts=0;window.fweContexts=[];
   const AC=window.AudioContext||window.webkitAudioContext;
   if(!AC)return;
   class Measured extends AC {
    constructor(...args){super(...args);window.fweContexts.push(this);}
    createOscillator(){
     const osc=super.createOscillator(), start=osc.start.bind(osc), stop=osc.stop.bind(osc);
     osc.start=when=>{start(when);window.fweStarts.push([this.currentTime,when,osc.type]);};
     osc.stop=(...args)=>{stop(...args);if(!args.length)window.fweCuts++;};
     return osc;
    }
   }
   if(window.AudioContext)window.AudioContext=Measured;
   if(window.webkitAudioContext)window.webkitAudioContext=Measured;
  });
  a.equal((await p.goto(url)).status(),200);
  a.ok(await p.locator('#fwr-stage').isVisible());
  a.ok(!await id(p,'root').isVisible());
  const originalSelection=await p.locator('#fwr-selection').innerText();
  await p.locator('#fwr-muted').check();
  await id(p,'open').tap();
  await id(p,'root').waitFor({state:'visible'});
  a.equal(await p.evaluate(()=>document.activeElement.id),'fwe-transport');
  a.equal(await p.locator('.fwr-skip').getAttribute('href'),'#fwe-transport');
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  a.ok(await id(p,'quiet').isChecked());
  a.equal(await p.evaluate(()=>window.fweStarts.length),0);
  await id(p,'quiet').uncheck();
  const c=id(p,'canvas');
  a.ok(await c.isVisible());
  const b=await c.boundingBox();a.ok(b.width>=216&&b.height>=455);
  const cold=await blank(p);
  await c.tap({position:{x:Math.round(b.width*.75),y:87}});
  a.equal(await id(p,'target').inputValue(),'ending');
  await c.tap({position:{x:Math.round(b.width*5/6),y:365}});
  a.equal(await id(p,'anchor').inputValue(),'n6');
  a.equal(await blank(p),cold);
  await c.focus();
  await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter');
  a.equal(await id(p,'target').inputValue(),'brume');a.equal(await blank(p),cold);
  await caseWrite(p,'brume','yes','n3');await caseWrite(p,'ending','no','n6');
  await click(p,'check');a.equal(await flags(p),'true');
  await click(p,'play-bare');
  await waitText(p,'status','正在声响');
  const first=await p.evaluate(()=>window.fweStarts.map(([now,when,type])=>({delay:when-now,type})));
  a.equal(first.length,10);
  a.ok(first.every(n=>n.delay>.07&&['sine','triangle'].includes(n.type)));
  a.equal(first.filter(n=>n.type==='sine').length,6);
  await p.waitForFunction(()=>{
   const c=window.fweContexts[0], [first]=window.fweStarts;
   return c?.state==='running' && first && c.currentTime>=first[1]+.025;
  });
  await click(p,'stop');
  a.equal(await p.evaluate(()=>window.fweCuts),10);
  a.match(await id(p,'receipts').innerText(),/原谱 未完成/);
  await click(p,'play-bare');await waitText(p,'status','完整呈现结束');
  a.match(await id(p,'receipts').innerText(),/原谱 已完成/);
  await click(p,'play-draft');await waitText(p,'status','完整呈现结束');
  a.deepEqual(await p.evaluate(()=>[window.fweContexts.length,window.fweStarts.length]),[1,32]);
  a.match(await id(p,'receipts').innerText(),/当前稿 已完成/);
  await select(p,'verse','yes');await click(p,'write-verse');
  a.match(await id(p,'receipts').innerText(),/当前稿 已完成/);
  await select(p,'anchor','none');await click(p,'write-anchor');
  a.match(await id(p,'receipts').innerText(),/当前稿 未完成/);
  await p.locator('[data-fwe-study="transfer"]').click();
  a.match(await id(p,'score-text').innerText(),/620 毫秒 · «bru» · MIDI 69 · 620–930 毫秒 · 同音节换音高/);
  await caseWrite(p,'brume','no','n3');await caseWrite(p,'ending','no','none');
  await click(p,'check');a.equal(await flags(p),'false');
  a.match(await id(p,'result').innerText(),/诗律计数：符合本例。谱面起点：请复核/);
  await select(p,'target','brume');await select(p,'anchor','none');await click(p,'write-anchor');
  await select(p,'target','ending');await select(p,'anchor','n6');await click(p,'write-anchor');
  await click(p,'check');a.equal(await flags(p),'true');
  const beforeBack=await blank(p);
  await click(p,'back');
  a.ok(await p.locator('#fwr-stage').isVisible());a.equal(await p.locator('#fwr-selection').innerText(),originalSelection);
  a.equal(await p.evaluate(()=>document.activeElement.id),'fwe-open');
  a.equal(await p.locator('.fwr-skip').getAttribute('href'),'#fwr-stage');
  await click(p,'open');await c.waitFor({state:'visible'});a.equal(await blank(p),beforeBack);
  await p.locator('.fwr-bar a').first().click();await p.waitForURL(base+'/index.html');
  await p.goBack();await p.waitForURL(url);
  a.ok(!await id(p,'root').isVisible());
  await click(p,'open');await c.waitFor({state:'visible'});a.equal(await blank(p),cold);
  for(const mode of ['forced','noCanvas']){
   const slow=await browser.newPage({viewport:{width:320,height:568}, reducedMotion:'reduce', forcedColors:mode==='forced'?'active':'none'});
   await slow.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   await slow.addInitScript(({ mode })=>{
    if(mode==='noCanvas'){
     const native=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='fwe-canvas'?null:native.apply(this,args);};
    }
    const ac=window.AudioContext||window.webkitAudioContext;
    if(ac){
      const Wrapped=class extends ac {constructor(...args){super(...args);window.fweContextCount++;}};
      window.fweContextCount=0; if(window.AudioContext)window.AudioContext=Wrapped; if(window.webkitAudioContext)window.webkitAudioContext=Wrapped;
    }
   },{mode});
   await slow.goto(url);await click(slow,'open');await id(slow,'fallback').waitFor({state:'visible'});
   a.equal(await slow.evaluate(()=>matchMedia('(forced-colors: active)').matches),mode==='forced');
   a.ok(!await id(slow,'canvas').isVisible());
   await id(slow,'quiet').check();await click(slow,'play-draft');await waitText(slow,'status','静音时序结束');
   a.equal(await slow.evaluate(()=>window.fweContextCount),0);a.match(await id(slow,'receipts').innerText(),/当前稿 未完成/);
   await caseWrite(slow,'brume','yes','n3');await caseWrite(slow,'ending','no','n6');await click(slow,'check');a.equal(await flags(slow),'true');
   await slow.close();
  }
  console.log(JSON.stringify({engine,width:320,touchPreselect:true,nativeFocus:true,independentAxes:true,actualPlaybackLifecycle:true,nativeLiveSources:10,forcedIndependently:true,quietNoContext:true,realBackCold:true,softwareOnly:true}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
