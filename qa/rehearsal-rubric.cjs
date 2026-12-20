'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||45002);
const base='http://127.0.0.1:'+port,url=base+'/teacher-preparation-court.html',q=(p,k)=>p.locator('#eob-'+k);
const click=(p,k)=>q(p,k).click(),select=(p,k,v)=>q(p,k).selectOption(String(v));
const status=(p,s)=>p.waitForFunction(s=>document.querySelector('#eob-status')?.textContent.includes(s),s);
const check=p=>q(p,'result').getAttribute('data-pass');
async function lock(p,seam,relation,from,to){
 for(const [k,v] of [['seam-tick',seam],['seam-relation',relation],['rest-start',from],['rest-end',to]])await select(p,k,v);
 await click(p,'lock');
}
async function logged(p,axis,finding,moment){
 await select(p,'axis',axis);await select(p,'finding',finding);await select(p,'moment',moment);await click(p,'write-witness');
}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:1});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(()=>{
   window.eobNative={contexts:[],native:0};
   const AC=window.AudioContext||window.webkitAudioContext;
   if(!AC)return;
   class Measured extends AC {
    constructor(...args){super(...args);window.eobNative.contexts.push(this);}
    createOscillator(){
     const o=super.createOscillator(),start=o.start.bind(o);
     o.start=(...xs)=>{start(...xs);window.eobNative.native++;};
     return o;
    }
   }
   if(window.AudioContext)window.AudioContext=Measured;
   if(window.webkitAudioContext)window.webkitAudioContext=Measured;
  });
  a.equal((await p.goto(url)).status(),200);
  a.ok(await q(p,'open').isHidden());
  await p.locator('#tpc-moves [data-direction=right]').press('Enter');
  const where=await p.locator('#tpc-position').innerText();
  a.match(where,/排练核对廊/);
  await q(p,'open').tap();await q(p,'canvas').waitFor({state:'visible'});
  a.equal(await p.evaluate(()=>document.activeElement.id),'eob-transport');
  a.equal(await p.locator('.tpc-skip').getAttribute('href'),'#eob-transport');
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  a.ok(await q(p,'observe-group').isHidden()&&await q(p,'play-take').isDisabled()&&await q(p,'piece-text').isHidden());
  a.equal(await p.evaluate(()=>window.eobNative.native),0);
  const c=q(p,'canvas'), box=await c.boundingBox();
  a.ok(box.width>=218&&box.height>=515);
  await c.tap({position:{x:Math.round(box.width*.8),y:188}});
  a.ok(await q(p,'observe-group').isHidden());
  await click(p,'play-score');await status(p,'完整呈现');
  a.ok(await q(p,'piece-text').isHidden());
  a.equal(await p.evaluate(()=>window.eobNative.native),3);
  await lock(p,2,'attack',4,6);a.ok(await q(p,'lock').isDisabled());
  a.ok(await q(p,'seam-relation').isDisabled());
  await c.press('ArrowRight');a.equal(await q(p,'take').inputValue(),'B');
  await click(p,'play-take');await status(p,'正在实际呈现');a.ok(await q(p,'piece-text').isHidden());
  await click(p,'stop');a.ok(await q(p,'piece-text').isHidden());a.match(await q(p,'proof').innerText(),/完整合成呈现：尚无/);
  await click(p,'play-take');await status(p,'完整呈现');
  a.match(await q(p,'proof').innerText(),/完整合成呈现：B/);
  await click(p,'inspect');
  a.match(await q(p,'proof').innerText(),/完整合成呈现：B。主动查过记录：B/);
  a.match(await q(p,'piece-text').innerText(),/合奏合成轨.*第 0 格起，第 4 格前/);
  for(const [letter,seam,rest,tick] of [['A','met','met',4],['B','miss','met',4],['C','met','miss',5],['D','met','unknown',4]]){
   await select(p,'take',letter);
   if(letter==='D')a.ok(await q(p,'piece-text').isHidden());
   await click(p,'inspect');
   if(letter==='D')a.match(await q(p,'piece-text').innerText(),/第 0 格起，第 4 格前有材料。未覆盖的时段不可当成静音/);
   await logged(p,'seam',seam,2);await logged(p,'rest',rest,tick);
  }
  await click(p,'check');a.equal(await check(p),'false');
  a.match(await q(p,'result').innerText(),/素材 C.*引用时点不符/);
  await select(p,'take','C');await logged(p,'rest','miss',4);
  await click(p,'check');a.equal(await check(p),'true');
  const before=await q(p,'draft').innerText();
  await click(p,'back');a.equal(await p.locator('#tpc-position').innerText(),where);
  a.equal(await p.evaluate(()=>document.activeElement.id),'eob-open');
  await click(p,'open');await q(p,'canvas').waitFor({state:'visible'});a.equal(await q(p,'draft').innerText(),before);
  await p.locator('.tpc-top nav a').first().click();await p.waitForURL(base+'/');
  await p.goBack();await p.waitForURL(url);
  a.ok(await q(p,'open').isHidden());a.ok(await q(p,'root').isHidden());
  await p.locator('#tpc-moves [data-direction=right]').press('Enter');
  await click(p,'open');await q(p,'canvas').waitFor({state:'visible'});a.ok(await q(p,'observe-group').isHidden());
  for(const mode of ['forced','noCanvas']){
   const f=await browser.newPage({viewport:{width:320,height:568},reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none'});
   await f.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   if(mode==='noCanvas')await f.addInitScript(()=>{
    const native=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='eob-canvas'?null:native.apply(this,args);};
   });
   await f.goto(url);await f.locator('#tpc-moves [data-direction=right]').press('Enter');
   await click(f,'open');await q(f,'fallback').waitFor({state:'visible'});
   a.equal(await f.evaluate(()=>matchMedia('(forced-colors:active)').matches),mode==='forced');
   await f.locator('[data-eob-study=transfer]').click();
   const printed=await q(f,'score-text').textContent();
   a.match(printed,/第 3 格起，第 5 格前 · 延续同一音/);
   await lock(f,3,'carry',5,7);
   await select(f,'take','B');await click(f,'inspect');
   a.match(await q(f,'piece-text').innerText(),/第 5 格起，第 12 格前有材料/);
   a.match(await q(f,'piece-text').innerText(),/所观察时段的合奏轨没有活动事件/);
   a.match(await q(f,'proof').innerText(),/完整合成呈现：尚无。主动查过记录：B/);
   await logged(f,'seam','unknown',3);await logged(f,'rest','met',5);
   a.ok(await q(f,'check').isDisabled());await f.close();
  }
  a.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,width:320,lockBeforeAnyTake:true,referenceNeverCredits:true,stoppedNotCredited:true,independentInspectionAndSound:true,requiredCitations:true,notatedTieInNativeFallback:true,realBackClears:true,human:false}));
 }finally{if(browser)await browser.close();srv.kill();}
})().catch(err=>{console.error(err);process.exitCode=1;});
