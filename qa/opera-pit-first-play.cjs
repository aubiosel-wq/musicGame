'use strict';
const a = require('node:assert/strict');
const pw = require('playwright');
const {spawn} = require('node:child_process');
const {resolve} = require('node:path');
const root = resolve(process.env.QA_APP_ROOT || resolve(__dirname,'..'));
const engine = process.env.QA_BROWSER || 'chromium';
const baseline = process.env.QA_EXPECT_PREVIOUS === '1';
if (baseline && !process.env.QA_APP_ROOT) throw Error('explicit baseline source root required');
const origin = 'http://127.0.0.1:' + Number(process.env.QA_PORT || 44963);
(async () => {
 const server=spawn(process.execPath,['server.mjs','--port',new URL(origin).port],{cwd:root,stdio:'ignore'});
 let browser;
 try {
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok) break; if(i>=100) throw Error('Local server unavailable'); await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const findings=[];
  for(const mode of baseline?['draw']:['draw','forced','native']){
   const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:mode==='draw'?'no-preference':'reduce',forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
   const errors=[], offOrigin=[], el=(id)=>p.locator('#oph-'+id), focus=async loc=>a.equal(await loc.evaluate(n=>document.activeElement===n),true);
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{const req=r.request();if(new URL(req.url()).origin===origin&&req.method()==='GET')return r.continue();offOrigin.push(req.url());return r.abort();});
   await p.addInitScript(mode=>{
    if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
    window.ophFirstPlayAudio={contexts:0,starts:0};
    const Base=window.AudioContext||window.webkitAudioContext;
    const start=OscillatorNode.prototype.start;
    const hook=function(...args){window.ophFirstPlayAudio.starts++;return start.apply(this,args);};
    if (Base) window.AudioContext=class ObservedAudioContext extends Base{constructor(...args){super(...args);window.ophFirstPlayAudio.contexts++;}};
    OscillatorNode.prototype.start=hook;
    window.ophHooksPresent=()=>!!Base&&window.AudioContext.name==='ObservedAudioContext'&&OscillatorNode.prototype.start===hook;
   },mode);
   await p.goto(origin+'/opera-pit-handoff.html');
   await el('take').locator('option').first().waitFor({state:'attached'});
   a.equal(await p.evaluate(()=>ophHooksPresent()),true);
   a.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),mode==='forced','forced-colors emulation actually applies');
   a.equal(await el('canvas').isVisible(),mode==='draw');
   a.equal(await el('stage-keys').isVisible(),mode==='draw');
   a.equal(await el('fallback').isVisible(),mode!=='draw');
   const skip=p.locator('.oph-skip');
   await p.keyboard.press('Tab');await focus(skip);
   const skipRing=await skip.evaluate(n=>{
    const r=n.getBoundingClientRect(),s=getComputedStyle(n),outset=parseFloat(s.outlineWidth)+parseFloat(s.outlineOffset);
    return {x:r.x,y:r.y,w:r.width,h:r.height,outset,visible:n.matches(':focus-visible')&&s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2&&
     r.top>=outset&&r.left>=outset&&r.right+outset<=innerWidth&&r.bottom+outset<=innerHeight&&n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
   });
   a.ok(skipRing.visible,JSON.stringify({mode,skipRing}));
   await p.keyboard.press('Enter');
   if (baseline) {
    a.equal(new URL(p.url()).hash,'#oph-editor','record prior first jump rather than treating it as unexplained failure');
    await focus(el('editor'));
    a.equal(await el('play-draft').evaluate(n=>n.classList.contains('oph-primary')), true);
    a.equal(await el('play-before').evaluate(n=>n.classList.contains('oph-primary')), false);
    a.deepEqual(await p.evaluate(()=>ophFirstPlayAudio),{contexts:0,starts:0});
    a.deepEqual(errors,[]);a.deepEqual(offOrigin,[]);
    findings.push({mode,firstJumpBypassesTransport:true,currentDraftOnlyEmphasis:true});
    await p.close();
    continue;
   }
   await focus(p.getByRole('group',{name:'排练呈现',exact:true}));
   const groupOutline=await el('transport').evaluate(n=>{
    const r=n.getBoundingClientRect(),s=getComputedStyle(n);
    return {top:r.top,hasOutline:s.outlineStyle!=='none',outset:parseFloat(s.outlineWidth)+parseFloat(s.outlineOffset)};
   });
   for(const id of ['play-before','play-draft']) a.equal(await el(id).evaluate(n=>n.classList.contains('oph-primary')),false);
   a.equal(new URL(p.url()).hash,'#oph-transport');
   for(const id of ['take','scope','play-before']){await p.keyboard.press('Tab');await focus(el(id));}
   const rect=await el('play-before').evaluate(n=>{const r=n.getBoundingClientRect();return {w:n.offsetWidth,h:n.offsetHeight,clipped:r.top<0||r.bottom>innerHeight||r.left<0||r.right>innerWidth,centerHit:n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};});
   a.ok(rect.w>=44&&rect.h>=44&&!rect.clipped&&rect.centerHit,JSON.stringify({mode,rect}));
   a.equal(await el('proof').textContent(),'');a.ok(await el('check').isDisabled());
   a.deepEqual(await p.evaluate(()=>ophFirstPlayAudio),{contexts:0,starts:0});
   a.equal(await p.locator('.oph-back').getAttribute('href'),'#oph-editor');
   await el('visual-only').check();await el('play-before').press('Enter');
   const advancing=()=>p.waitForFunction(()=>/第 [1-9][0-9]* 格/u.test(document.querySelector('#oph-playhead').textContent)&&document.querySelector('#oph-proof').textContent.startsWith('正在呈现：'),null,{timeout:6000});
   async function halt(){
    a.ok(await el('stop').isEnabled());
    await el('stop').press('Enter');
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    a.ok(await el('stop').isDisabled());
    a.equal(await el('playhead').textContent(),'未呈现。');
    a.equal(await el('proof').textContent(),'');
    a.ok(await el('check').isDisabled());
   }
   await advancing();await halt();
   a.deepEqual(await p.evaluate(()=>ophFirstPlayAudio),{contexts:0,starts:0});
   let positiveAudio=null;
   if(mode==='draw'){
    await el('visual-only').uncheck();await el('play-before').press('Enter');await advancing();
    positiveAudio=await p.evaluate(()=>ophFirstPlayAudio);
    a.equal(positiveAudio.contexts,1);a.ok(positiveAudio.starts>0);
    await halt();
   }
   a.deepEqual(errors,[]);a.deepEqual(offOrigin,[]);
   findings.push({mode,...rect,skipRing,groupOutline,coldSilentAndUngraded:true,positiveAudio});
   await p.close();
  }
  console.log(JSON.stringify({engine,version:browser.version(),viewport:[320,568],previousWitness:baseline,findings}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
