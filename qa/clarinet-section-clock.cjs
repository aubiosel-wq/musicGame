'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44979),origin='http://127.0.0.1:'+port;
(async()=>{
 let browser;const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('Local server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});const outcomes=[];
  for(const mode of ['draw','forced','native']){
   const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
   const faults=[],off=[];p.on('pageerror',e=>faults.push(e.message));await p.route('**/*',r=>{const q=r.request();if(new URL(q.url()).origin===origin&&q.method()==='GET')return r.continue();off.push(q.url());return r.abort();});
   await p.addInitScript(mode=>{
    if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
    const q=window.csrClockProof={origin:null,clock:null,trace:[],contexts:0,starts:0,stops:0};
    const Base=window.AudioContext??window.webkitAudioContext;
    if(Base)window.AudioContext=class extends Base{constructor(...args){super(...args);q.contexts++;}};
    const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
    OscillatorNode.prototype.start=function(at,...args){q.starts++;q.clock=this.context;if(q.origin===null||at<q.origin)q.origin=at;return start.call(this,at,...args);};
    OscillatorNode.prototype.stop=function(at,...args){if(Number.isFinite(at))q.stops++;return Number.isFinite(at)?stop.call(this,at,...args):stop.call(this,...args);};
   },mode);
   await p.goto(origin+'/orchestral-part-prep.html');
   const el=id=>p.locator('#csr-'+id),doKey=id=>el(id).press('Enter');
   await doKey('open');await el('transport').waitFor();
   a.equal(await el('canvas').isVisible(),mode==='draw');
   a.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),mode==='forced');
   await p.evaluate(()=>{
    const q=csrClockProof,meter=document.querySelector('#csr-meter');
    const watch=new MutationObserver(()=>{
     const {state,mode,bin}=meter.dataset,k=q.clock;
     const item={state,mode,bin:bin===undefined?null:Number(bin),native:mode==='audio'&&k&&q.origin!==null?(k.currentTime-q.origin)*1000:null,
      sampleRate:k?.sampleRate??null,shown:meter.querySelectorAll('[data-now]').length};
     q.trace.push(item);
    });
    watch.observe(meter,{attributes:true,attributeFilter:['data-state','data-mode','data-bin']});
   });
   const reference=el('play-ref');await reference.scrollIntoViewIfNeeded();
   const fullVisible=()=>p.evaluate(()=>{
    const els=['csr-play-ref','csr-meter'], rects=els.map(k=>document.getElementById(k).getBoundingClientRect());
    return rects.every(r=>r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&r.height>0);
   });
   a.ok(await fullVisible(),'player must see the button and public clock together before starting');
   a.equal(await el('meter').getAttribute('data-state'),'idle');
   if(mode==='draw'){
    await doKey('play-ref');
    await p.waitForFunction(()=>document.querySelector('#csr-meter').dataset.state==='done',null,{timeout:7500});
    const actual=await p.evaluate(()=>({trace:csrClockProof.trace,n:[csrClockProof.contexts,csrClockProof.starts,csrClockProof.stops]}));
    a.deepEqual(actual.n,[1,20,20]);
    const audible=actual.trace.filter(r=>r.state==='running'&&r.mode==='audio');
    a.deepEqual(audible.map(r=>r.bin),[0,1,2,3,4,5]);
    for(const row of audible){
     const block=128/row.sampleRate*1000+1;
     a.ok(row.shown===1&&row.native>=row.bin*250-block&&row.native<(row.bin+1)*250+block,JSON.stringify(row));
    }
    a.ok(await fullVisible(),'no automatic scroll separating player clock');
    a.ok(await reference.evaluate(n=>n===document.activeElement));a.ok(await el('check').isDisabled());
    outcomes.push({mode,audioBins:audible.map(r=>r.bin),nativeOriginSigned:true});
   }else{
    await el('quiet').check();
    await reference.scrollIntoViewIfNeeded();a.ok(await fullVisible());
    await doKey('play-ref');
    await p.waitForFunction(()=>document.querySelector('#csr-meter').dataset.state==='done',null,{timeout:7500});
    const silent=await p.evaluate(()=>({bins:csrClockProof.trace.filter(r=>r.state==='running'&&r.mode==='visual').map(r=>r.bin),n:[csrClockProof.contexts,csrClockProof.starts]}));
    a.deepEqual(silent.bins,[0,1,2,3,4,5]);a.deepEqual(silent.n,[0,0]);a.ok(await el('check').isDisabled());
    a.match(await el('receipts').textContent(),/参考呈现：尚无/);
    a.match(await el('meter-readout').textContent(),/静默/);
    await doKey('play-ref');await p.waitForFunction(()=>document.querySelector('#csr-meter').dataset.state==='running');
    await doKey('stop');
    a.equal(await el('meter').getAttribute('data-state'),'idle');a.equal(await el('meter').getAttribute('data-bin'),null);
    a.equal(await el('meter').locator('[data-now]').count(),0);
    outcomes.push({mode,silentBins:silent.bins,stopUnmarks:true});
   }
   a.equal(await el('meter').locator('[data-now]').count(),0);
   a.deepEqual(faults,[]);a.deepEqual(off,[]);await p.close();
  }
  console.log(JSON.stringify({engine,version:browser.version(),outcomes,publicClockOnly:true,physical:false}));
 }finally{await browser?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
