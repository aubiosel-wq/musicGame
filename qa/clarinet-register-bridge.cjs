'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44932),origin='http://127.0.0.1:'+port;
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let n=0;;n++){if((await fetch(origin).catch(()=>null))?.ok)break;if(n>=100)throw Error('Test server unavailable');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const errors=[],off=[],reports=[];
  for(const mode of ['draw','forced','native']){
   const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{const x=r.request();if(new URL(x.url()).origin===origin&&x.method()==='GET')return r.continue();off.push(x.url());return r.abort();});
   await p.addInitScript(mode=>{
    if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
    const q=window.crbAudio={contexts:0,starts:[]},Old=window.AudioContext||window.webkitAudioContext;
    window.AudioContext=class extends Old{constructor(...a){super(...a);q.contexts++;}};
    const o=BaseAudioContext.prototype.createOscillator;
    BaseAudioContext.prototype.createOscillator=function(...args){
     const n=o.call(this,...args), param=n.frequency,set=param.setValueAtTime, start=n.start, stop=n.stop;
     const record={times:[]};
     param.setValueAtTime=function(hz,t){record.times.push([hz,t]);return set.call(this,hz,t);};
     n.start=function(t){record.t=t;record.type=this.type;q.starts.push(record);return start.call(this,t);};
     n.stop=function(t){record.end??=t;return stop.call(this,t);};return n;
    };
   },mode);
   await p.goto(origin+'/clarinet-register-bridge.html');
   const el=x=>p.locator('#crb-'+x);const click=x=>el(x).press('Enter'),set=(x,y)=>el(x).selectOption(String(y));
   await el('start-body').locator('option').first().waitFor({state:'attached'});
   const done=()=>p.waitForFunction(()=>document.querySelector('#crb-playhead').textContent.includes('完成'),null,{timeout:8000});
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   if(mode==='draw'){
    const c=el('canvas');await c.scrollIntoViewIfNeeded();const r=await c.boundingBox();
    const target=await p.evaluate(async({w,h})=>{
     const G=await import('/src/clarinet-register-bridge-scene.js'),M=await import('/src/clarinet-register-bridge-model.js');
     return G.projectClarinetRegisterBridge(w,h,M.getStudy('guide')).targets.find(t=>t.value==='body');
    },{w:r.width,h:r.height});
    const old=await el('ledger').textContent();
    A.ok(target.w>=44&&target.h>=44);await p.touchscreen.tap(r.x+target.x,r.y+target.y);
    A.match(await el('status').textContent(),/只预选按孔组合/);A.equal(await el('ledger').textContent(),old);
    await c.press('ArrowRight');await c.press('Enter');A.ok(await el('register-tick').evaluate(e=>document.activeElement===e));
    await set('scope','band');await click('play-before');await done();
    A.equal(await el('check').isDisabled(),true);A.ok(!(await el('proof').textContent()).includes('控制状态'));
    await set('scope','all');await click('play-draft');await done();await click('check');
    A.match(await el('result').textContent(),/待检查：两音的衔接时刻/);
    let record=await p.evaluate(()=>crbAudio.starts.filter(r=>r.type==='triangle').at(-1));
    A.equal(record.times.length,2);A.ok(Math.abs(record.times[1][1]-record.t-1.25)<.001);
    await set('register-tick',4);await click('write-register');A.ok(await el('result').isHidden());A.ok(await el('check').isDisabled());
    await click('play-draft');await done();await click('check');A.match(await el('result').textContent(),/符合本案/);
    record=await p.evaluate(()=>crbAudio.starts.filter(r=>r.type==='triangle').at(-1));
    A.equal(record.times.length,2);A.ok(Math.abs(record.times[1][1]-record.t-1)<.001);
    await p.locator('[data-study=transfer]').press('Enter');
    await set('body-tick',3);await set('body','f-b');await click('write-body');await click('clear-register');
    await click('play-draft');await done();await click('check');A.match(await el('result').textContent(),/符合本案/);
    record=await p.evaluate(()=>crbAudio.starts.filter(r=>r.type==='triangle').at(-1));
    A.equal(record.times.length,2);A.ok(Math.abs(record.times[1][1]-record.t-.42)<.001);
    A.ok(Math.abs(record.times[0][0]-415.304698)<.001&&Math.abs(record.times[1][0]-466.163762)<.001);
    reports.push({mode,actualTouch:true,liveLateThenFixed:true,realUninterruptedFrequencyChange:true});
   }else{
    A.equal(await el('canvas').isHidden(),true);A.ok(await el('fallback').isVisible());A.equal(await el('stage-keys').isHidden(),true);
    await el('visual-only').check();await set('register-tick',4);await click('write-register');await click('play-draft');await done();
    await click('check');A.match(await el('result').textContent(),/不表示听过/);
    A.deepEqual(await p.evaluate(()=>[crbAudio.contexts,crbAudio.starts.length]),[0,0]);
    reports.push({mode,realNativePath:true,quiet:true});
   }
   await p.close();
  }
  A.deepEqual(errors,[]);A.deepEqual(off,[]);
  console.log(JSON.stringify({engine,version:browser.version(),reports,physicalTechniqueVerified:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
