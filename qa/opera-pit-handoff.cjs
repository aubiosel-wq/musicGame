'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44941),origin='http://127.0.0.1:'+port;
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server unavailable');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const errors=[],external=[];
  async function arrive(mode){
   const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{const req=r.request();if(new URL(req.url()).origin===origin&&req.method()==='GET')return r.continue();external.push(req.url());return r.abort();});
   await p.addInitScript(mode=>{
    if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
    const q=window.ophAudio={sources:[],contexts:0},Base=window.AudioContext||window.webkitAudioContext;
    window.AudioContext=class extends Base{constructor(...a){super(...a);q.contexts++;}};
    const old=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(t=0,...args){q.sources.push({t,hz:this.frequency.value,wave:this.type});return old.call(this,t,...args);};
   },mode);
   await p.goto(origin+'/opera-pit-handoff.html');await p.locator('#oph-take option').first().waitFor({state:'attached'});
   return p;
  }
  const p=await arrive('draw'),el=k=>p.locator('#oph-'+k),set=(k,v)=>el(k).selectOption(String(v)),click=k=>el(k).press('Enter');
  async function commit(k,anchor,offset){await set('anchor-'+k,anchor);await set('offset-'+k,offset);await click('bind-'+k);}
  const complete=()=>p.waitForFunction(()=>document.querySelector('#oph-status').textContent.includes('已呈现')||document.querySelector('#oph-status').textContent.includes('继续呈现')||document.querySelector('#oph-status').textContent.includes('第三轮 C 已可选'),null,{timeout:27000});
  A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  A.equal(await el('check').isDisabled(),true);A.equal(await el('proof').textContent(),'');
  const c=el('canvas');await c.scrollIntoViewIfNeeded();const bbox=await c.boundingBox();
  const target=await p.evaluate(async s=>{
   const G=await import('/src/opera-pit-handoff-scene.js'),M=await import('/src/opera-pit-handoff-model.js');
   return G.projectOperaPitHandoff(s.width,s.height,M.getStudy('guide')).targets.find(t=>t.value==='prep');
  },bbox);
  A.ok(target.w>=44&&target.h>=44);await p.touchscreen.tap(bbox.x+target.x,bbox.y+target.y);A.match(await el('status').textContent(),/已预选静默准备/);
  await c.press('Enter');A.ok(await el('anchor-prep').evaluate(n=>n===document.activeElement));
  await p.locator('[data-study=transfer]').press('Enter');
  const cOption=el('take').locator('option[value=c]');
  // Native option state is authoritative; the generic matcher can return
  // false for a hidden OPTION even when its real disabled property is true.
  const thirdState=()=>cOption.evaluate(o=>({disabled:o.disabled,hidden:o.hidden}));
  const locked={disabled:true,hidden:true}, unlocked={disabled:false,hidden:false};
  A.equal(await el('take').inputValue(),'a');
  A.deepEqual(await thirdState(),locked);A.equal(await el('proof').textContent(),'');
  await p.evaluate(()=>{document.querySelector('#oph-take').value='c';});
  await click('play-draft');A.match(await el('status').textContent(),/先完整呈现/);
  A.deepEqual(await p.evaluate(()=>[ophAudio.contexts,ophAudio.sources.length]),[0,0]);
  await commit('support1','absolute',30);await commit('support2','absolute',55);await commit('launch','absolute',90);
  await el('visual-only').check();await set('take','a');await click('play-draft');
  await set('take','b'); // future selection does not substitute the running A
  await complete();A.match(await el('ledger').textContent(),/初排 A（静默）/);
  A.ok(!(await el('ledger').textContent()).includes('复排 B（静默）'));A.deepEqual(await thirdState(),locked);
  await click('play-draft');await complete();A.deepEqual(await thirdState(),unlocked);A.equal(await el('check').isDisabled(),true);
  await el('visual-only').uncheck();await set('take','c');await click('play-draft');await complete();await click('check');
  A.match(await el('result').textContent(),/第三轮 C.*待检查：第一处承接/);
  A.match(await el('proof').textContent(),/唱段弱起 · 第 88 格/);
  const before=await p.evaluate(()=>ophAudio.sources.length);A.equal(before,44);
  await commit('support1','pit1',0);await commit('support2','pit2',0);await commit('launch','number',0);
  A.equal(await el('check').isDisabled(),true);A.ok(await el('result').isHidden());A.deepEqual(await thirdState(),unlocked);
  await click('play-draft');await complete();A.match(await el('proof').textContent(),/唱段弱起 · 第 92 格/);
  A.equal(await el('check').isDisabled(),true,'after repair, current C alone is not an all-takes receipt');
  const starts=await p.evaluate(n=>[ophAudio.sources.slice(0,n),ophAudio.sources.slice(n)],before);
  A.equal(starts[1].length,44);
  // The first support remains the same set of notes; the authored retake
  // offset between its first voice and first accompaniment changes by 400ms.
  const rel=a=>a.find(x=>Math.abs(x.hz-391.995436)<.001).t-a.find(x=>Math.abs(x.hz-146.832384)<.001).t;
  A.ok(Math.abs(rel(starts[0])-rel(starts[1])-.4)<.005);
  for(const mode of ['native','forced']){
   const f=await arrive(mode),loc=k=>f.locator('#oph-'+k);
   A.ok(await loc('canvas').isHidden());A.ok(await loc('stage-keys').isHidden());A.ok(await loc('fallback').isVisible());
   await loc('anchor-prep').selectOption('ready');await loc('offset-prep').selectOption('1');await loc('bind-prep').press('Enter');
   A.match(await loc('ledger').textContent(),/静默准备：台上准备就绪/);
   await loc('visual-only').check();await loc('scope').selectOption('stage');await loc('play-draft').press('Enter');await loc('stop').press('Enter');
   A.deepEqual(await f.evaluate(()=>[ophAudio.contexts,ophAudio.sources.length]),[0,0]);A.ok(await loc('check').isDisabled());
   await f.close();
  }
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  console.log(JSON.stringify({engine,version:browser.version(),realScopeAudition:true,hiddenC:true,cAudible400msCorrection:true,
   preservedSourceAndRetakeTiming:true,nativeForcedControlsAndAbort:true,physicalChoirOrOpera:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
