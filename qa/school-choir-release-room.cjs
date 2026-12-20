'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||44921),origin='http://127.0.0.1:'+port;
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('server not ready');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const errors=[],outside=[],reports=[];
  for(const mode of ['draw','native','forced']){
   const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
   p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{
    const req=r.request();if(new URL(req.url()).origin===origin&&req.method()==='GET')return r.continue();outside.push(req.url());return r.abort();
   });
   await p.addInitScript(mode=>{
    if(mode==='native')HTMLCanvasElement.prototype.getContext=()=>null;
    const q=window.probe={nodes:[],contexts:0};const Base=window.AudioContext||window.webkitAudioContext;
    window.AudioContext=class extends Base{constructor(...a){super(...a);q.contexts++;}};
    for(const [Proto,role] of [[OscillatorNode.prototype,'tone'],[AudioBufferSourceNode.prototype,'marker']]){
     const start=Proto.start,stop=Proto.stop,known=new WeakMap();
     Proto.start=function(t=0,...args){const row={role,t,hz:this.frequency?.value??null,wave:this.type??null,frames:this.buffer?.length??null};known.set(this,row);q.nodes.push(row);return start.call(this,t,...args);};
     Proto.stop=function(t=0,...args){const row=known.get(this);if(row&&row.stop===undefined)row.stop=t;return stop.call(this,t,...args);};
    }
   },mode);await p.goto(origin+'/school-choir-release-room.html');
   const el=id=>p.locator('#scr-'+id);await el('closure').locator('option').first().waitFor({state:'attached'});
   const click=id=>el(id).press('Enter'),set=(k,v)=>el(k).selectOption(String(v));
   const wait=()=>p.waitForFunction(()=>document.querySelector('#scr-playhead').textContent.includes('完成'),null,{timeout:6500});
   async function edit(st,c,r){await set('section',st);await set('closure',c);await set('release',r);await click('write');}
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));A.equal(await el('check').isDisabled(),true);
   if(mode==='draw'){
    await el('canvas').scrollIntoViewIfNeeded();const box=await el('canvas').boundingBox();
    const fit=await p.evaluate(async({w,h})=>{
     const G=await import('/src/school-choir-release-room-scene.js'),M=await import('/src/school-choir-release-room-model.js');
     return G.projectSchoolChoirReleaseRoom(w,h,M.getStudy('guide')).targets.find(t=>t.value==='b');
    },{w:box.width,h:box.height});
    A.ok(fit.w>=44&&fit.h>=44);const old=await el('ledger').textContent();
    await p.touchscreen.tap(box.x+fit.x,box.y+fit.y);A.equal(await el('section').inputValue(),'b');A.equal(await el('ledger').textContent(),old);
    await el('canvas').press('ArrowUp');await el('canvas').press('Enter');A.ok(await el('closure').evaluate(e=>document.activeElement===e));
    await set('scope','a-next');await click('play-before');await wait();
    const orig=await p.evaluate(()=>probe.nodes);
    A.equal(orig.length,5);const time=orig[0].t;
    A.equal(orig.filter(n=>n.role==='marker').length,1);A.ok(Math.abs(orig.find(n=>n.role==='marker').t-time-1.92)<1e-5);
    A.ok(orig.some(n=>n.wave==='sine'&&Math.abs(n.t-time-2.08)<1e-5));A.equal(await el('check').isDisabled(),true);
    await edit('a',46,48);await set('scope','all');await click('play-draft');await wait();await click('check');
    A.match(await el('result').textContent(),/当前稿的收尾符合/);
    await p.locator('[data-study=transfer]').press('Enter');await click('play-draft');await wait();await click('check');
    A.match(await el('result').textContent(),/收声覆盖下句入口/);
    const before=await p.evaluate(()=>probe.nodes.length);await el('result').getByRole('button').press('Enter');
    A.equal(await el('scope').inputValue(),'b-next');A.ok(await el('play-draft').evaluate(e=>document.activeElement===e));
    A.equal(await p.evaluate(()=>probe.nodes.length),before);
    await click('play-draft');await wait();
    const broken=await p.evaluate(from=>probe.nodes.slice(from),before),marker=broken.find(e=>e.role==='marker'),cue=broken.find(e=>e.wave==='sine');
    A.equal(broken.length,6);A.ok(Math.abs(marker.t-cue.t)<1e-7);A.ok(Math.abs((marker.stop-marker.t)-.018)<1e-7);
    await edit('b',46,48);await set('scope','all');await click('play-draft');await wait();await click('check');
    A.match(await el('result').textContent(),/当前稿的收尾符合/);
    reports.push({mode,actualProjection:true,guideAUntil1840:true,transferCollisionThenRepair:true});
   }else{
    A.ok(await el('canvas').isHidden());A.ok(await el('stage-keys').isHidden());A.ok(await el('fallback').isVisible());
    await el('visual-only').check();await edit('a',47,48);await click('play-draft');await wait();await click('check');
    A.match(await el('result').textContent(),/符合委托/);A.match(await el('result').textContent(),/不声称听过/);
    A.deepEqual(await p.evaluate(()=>[probe.contexts,probe.nodes.length]),[0,0]);
    reports.push({mode,quiet:true,usable:true});
   }
   await p.close();
  }
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:browser.version(),reports,realChoirVerified:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
