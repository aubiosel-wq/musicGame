'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49181),base='http://127.0.0.1:'+port,url=base+'/compressor-studio.html';
const q=(p,k)=>p.locator('#sdc-'+k),click=(p,k)=>q(p,k).click(),sel=(p,k,v)=>q(p,k).selectOption(String(v));
const status=(p,text)=>p.waitForFunction(text=>document.querySelector('#sdc-status')?.textContent.includes(text),text);
async function choose(p,id,v,button){await sel(p,id,v);if(await q(p,button).isEnabled())await click(p,button);}
async function knobs(p,attack,release,limit){
 await sel(p,'attack',attack);await sel(p,'release',release);await sel(p,'limit',limit);
 if(await q(p,'write-dynamics').isEnabled())await click(p,'write-dynamics');
}
async function grade(p,passed){
 await click(p,'check');a.equal(await q(p,'result').getAttribute('data-pass'),String(passed));
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=120)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await p.addInitScript(()=>{
   const Native=window.AudioContext||window.webkitAudioContext;
   window.sdcNative={contexts:0,packets:[],cuts:0};
   if(!Native)return;
   class Wrapped extends Native{
    constructor(...args){super(...args);sdcNative.contexts++;}
    createBufferSource(){
     const src=super.createBufferSource(),start=src.start.bind(src),stop=src.stop.bind(src);
     src.start=(...args)=>{start(...args);sdcNative.packets.push([src.buffer?.length,src.buffer?.sampleRate]);};
     src.stop=(...args)=>{stop(...args);if(!args.length)sdcNative.cuts++;};return src;
    }
   }
   if(window.AudioContext)window.AudioContext=Wrapped;
   if(window.webkitAudioContext)window.webkitAudioContext=Wrapped;
  });
  a.equal((await p.goto(url)).status(),200);
  await p.locator('#cs-threshold').press('ArrowRight');await p.locator('#cs-probe').click();
  const legacy=await p.locator('#cs-metrics').innerText(),knob=await p.locator('#cs-threshold').inputValue();
  a.ok(await q(p,'root').isHidden());await q(p,'open').tap();
  await p.waitForFunction(()=>document.activeElement.id==='sdc-transport');
  const canvas=q(p,'canvas');await canvas.waitFor();
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const cold=await q(p,'draft').innerText(),guideLedger=await q(p,'source-ledger').textContent();
  a.match(guideLedger,/\[780, 980\).*\[1920, 2100\)/);a.match(guideLedger,/\[1260, 1500\)/);
  const target=await canvas.evaluate(async el=>{
   const {projectSidechainDucking}=await import('/src/sidechain-ducking-scene.js');
   const {getStudy}=await import('/src/sidechain-ducking-model.js');
   const shape=projectSidechainDucking(el.clientWidth,el.clientHeight,getStudy('guide'),{viewpoint:'stage'});
   const t=shape.targets.find(t=>t.value==='cue');
   return {x:t.x+t.w*.5+el.clientLeft,y:t.y+t.h*.5+el.clientTop,w:t.w,h:t.h,ratio:el.width/el.clientWidth};
  });
  a.ok(Math.min(target.w,target.h)>=44);a.equal(target.ratio,2);
  await canvas.tap({position:{x:target.x,y:target.y}});a.equal(await q(p,'source').inputValue(),'cue');
  a.equal(await q(p,'draft').innerText(),cold);
  await p.locator('[data-sdc-view=trace]').click();a.equal(await q(p,'draft').innerText(),cold);
  a.equal(await p.evaluate(()=>sdcNative.contexts),0);
  await choose(p,'source','cue','write-source');await choose(p,'key-output','silent','write-output');await knobs(p,80,140,9);
  await grade(p,true);a.equal(await q(p,'source-ledger').textContent(),guideLedger);
  a.match(await q(p,'trace').innerText(),/\[640, 1040\).*\[1780, 2160\)/);
  await choose(p,'key-output','mix','write-output');await grade(p,false);
  a.equal(await q(p,'result').locator('[data-check=isolation]').getAttribute('data-ok'),'false');
  a.equal(await q(p,'result').locator('[data-check=protection]').getAttribute('data-ok'),'true');
  await choose(p,'key-output','silent','write-output');await choose(p,'source','decoy','write-source');await grade(p,false);
  a.equal(await q(p,'result').locator('[data-check=protection]').getAttribute('data-ok'),'false');
  await choose(p,'source','cue','write-source');await grade(p,true);
  await sel(p,'scope','detector');await q(p,'visual-only').check();
  await click(p,'play');await status(p,'静默');a.equal(await p.evaluate(()=>sdcNative.contexts),0);
  await click(p,'stop');await q(p,'visual-only').uncheck();await sel(p,'scope','mix');
  await click(p,'play');await status(p,'正在播放');
  a.deepEqual(await p.evaluate(()=>sdcNative.packets),[[172800,48000]]);
  await click(p,'back');a.equal(await p.evaluate(()=>document.activeElement.id),'sdc-open');
  a.equal(await p.locator('#cs-metrics').innerText(),legacy);a.equal(await p.locator('#cs-threshold').inputValue(),knob);
  a.ok(await p.evaluate(()=>sdcNative.cuts>0));
  await click(p,'open');await canvas.waitFor();a.match(await q(p,'proof').innerText(),/尚无/);
  await p.locator('[data-sdc-study=transfer]').click();
  a.match(await q(p,'source').locator('option[value=cue]').innerText(),/外部 B/);
  a.match(await q(p,'scope').locator('option[value=decoy]').innerText(),/外部 A/);
  a.match(await q(p,'source-ledger').textContent(),/\[600, 700\).*\[1660, 1840\).*\[2860, 3000\)/);
  await choose(p,'source','cue','write-source');await choose(p,'key-output','silent','write-output');await knobs(p,80,200,7);
  await grade(p,true);
  await knobs(p,80,520,9);await grade(p,false);
  a.equal(await q(p,'result').locator('[data-check=recovery]').getAttribute('data-ok'),'false');
  const held=await q(p,'draft').innerText();
  await click(p,'back');await click(p,'open');await canvas.waitFor();a.equal(await q(p,'draft').innerText(),held);
  await p.goto(base+'/');await p.goBack();await p.waitForURL(url);a.ok(await q(p,'root').isHidden());
  await click(p,'open');await canvas.waitFor();a.equal(await q(p,'draft').innerText(),cold);
  for(const kind of ['forced','noCanvas']){
   const f=await b.newPage({viewport:{width:320,height:568},forcedColors:kind==='forced'?'active':'none',reducedMotion:'reduce'});
   if(kind==='noCanvas')await f.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='sdc-canvas'?null:get.apply(this,args);};});
   await f.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   await f.goto(url);await click(f,'open');await q(f,'fallback').waitFor();
   a.ok(await q(f,'canvas').isHidden());
   await choose(f,'source','cue','write-source');await choose(f,'key-output','silent','write-output');await knobs(f,120,200,7);
   await grade(f,true);await f.close();
  }
  a.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,width:320,dpr:2,trustedPort:true,sameProgramSource:false,
   explicitRoutingAndOutput:true,transferPortOrderChanged:true,fixedLegacyReceipt:true,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
