const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url'),pw=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||5005),origin='http://127.0.0.1:'+port;
const $=(p,k)=>p.locator('#ja-'+k);
(async()=>{
 const name=process.env.QA_BROWSER==='webkit'?'webkit':'chromium',mod=await import(pathToFileURL(resolve(root,'src/jins-listening-arc-model.js')).href);
 const scene=await import(pathToFileURL(resolve(root,'src/jins-listening-arc-scene.js')).href);
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let b;const errors=[],forbidden=[],out=[];
 try{
  await once(srv.stdout,'data');
  b=await pw[name].launch(name==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  async function open(w,native=false){
   const p=await b.newPage({viewport:{width:w,height:w===320?640:900},hasTouch:w===320,isMobile:w===320&&name==='chromium',reducedMotion:'reduce',forcedColors:native?'active':'none'});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{
    const url=r.request().url();if(!url.startsWith(origin+'/')){forbidden.push(url);return r.abort();}
    return r.continue();
   });
   await p.addInitScript(native=>{
    Math.random=()=>.25;
    window.jaProbe={notes:[],trusted:[],invalid:0};
    addEventListener('pointerup',e=>jaProbe.trusted.push([e.isTrusted,e.target.id]),true);
    if(native){
     HTMLCanvasElement.prototype.getContext=()=>null;
     const no=()=>{jaProbe.invalid++;throw Error('audio disabled for native fallback');};
     window.AudioContext=window.webkitAudioContext=no;return;
    }
    const first=new WeakMap(),st=OscillatorNode.prototype.start,set=AudioParam.prototype.setValueAtTime,stop=OscillatorNode.prototype.stop,known=new WeakMap();
    AudioParam.prototype.setValueAtTime=function(x,t){if(!first.has(this))first.set(this,x);return set.apply(this,arguments);};
    OscillatorNode.prototype.start=function(at){const n={f:first.get(this.frequency)??this.frequency.value,at,stop:null};jaProbe.notes.push(n);known.set(this,n);jaProbe.ctx=this.context;return st.apply(this,arguments);};
    OscillatorNode.prototype.stop=function(t){const n=known.get(this);if(n&&n.stop===null)n.stop=t;return stop.apply(this,arguments);};
   },native);
   await p.goto(origin+'/');if(w===320)await p.getByRole('button',{name:'Open navigation'}).tap();
   await p.locator('a[href="./jins-listening-arc.html"]').click();
   await p.waitForFunction(()=>document.querySelector('#ja-title').textContent.includes('Rast'));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   return p;
  }
  const nextFrame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const guideR=mod.ROUNDS.guideRast,guideB=mod.ROUNDS.guideBayati,heldR=mod.ROUNDS.transferRast,heldB=mod.ROUNDS.transferBayati;
  async function fill(p,r,correction=r.neutralCents,wrongTime=false){
   const at=r.evidenceNeutralTicks[0]+(wrongTime?1:0);
   if(await $(p,'edit-open').getAttribute('aria-pressed')==='false')await $(p,'edit-open').press('Enter');
   await $(p,'slot').selectOption(String(at));await $(p,'repair-cents').fill(String(correction));await $(p,'repair-apply').press('Enter');
   await $(p,'return-slot').selectOption(String(r.returnTick));await $(p,'return-pitch').selectOption(String(r.centerCents));await $(p,'return-apply').press('Enter');
   await $(p,'choice').selectOption(r.family);await $(p,'grade').press('Enter');
   return {result:await $(p,'result').getAttribute('data-pass'),mode:await $(p,'result').getAttribute('data-mode')};
  }
  async function exact(p,button,plan,{complete=false,sealed=null}={}){
   await p.evaluate(()=>jaProbe.notes=[]);
   await $(p,button).press('Enter');
   await p.waitForFunction(()=>document.querySelector('#ja-audio').textContent.startsWith('正在试听'));
   const all=await p.evaluate(()=>jaProbe.notes),wanted=plan.events.flatMap(v=>(v.kind==='count'?[1]:[1,2,3]).map(m=>({f:v.hz*m,at:v.start,stop:v.end})));
   assert.equal(all.length,wanted.length);assert.ok(all.length>0);
   const q=all[0].at-wanted[0].at;
   for(const [i,e] of wanted.entries()){
    assert.ok(Math.abs(e.f-all[i].f)<1e-7);assert.ok(Math.abs(q+e.at-all[i].at)<1e-7);
    assert.ok(Math.abs(q+e.stop-all[i].stop)<1e-7);
   }
   if(sealed!==null){
    await nextFrame(p);assert.equal(await $(p,'canvas').evaluate(c=>c.toDataURL()),sealed);
    assert.equal(await $(p,'evidence').textContent(),'');
   }
   if(complete){
    await p.waitForFunction(()=>document.querySelector('#ja-audio').textContent.includes('播放结束。'));
    assert.ok(await $(p,'stop').isDisabled());
   }else{
    const beforeStop=await p.evaluate(()=>({active:document.activeElement.id,disabled:document.querySelector('#ja-stop').disabled,status:document.querySelector('#ja-audio').textContent,time:jaProbe.ctx.currentTime}));
    assert.equal(beforeStop.disabled,false,JSON.stringify(beforeStop));
    await $(p,'stop').press('Escape');
    const afterStop=await p.evaluate(()=>({active:document.activeElement.id,disabled:document.querySelector('#ja-stop').disabled,status:document.querySelector('#ja-audio').textContent}));
    assert.equal(afterStop.disabled,true,JSON.stringify({beforeStop,afterStop}));
    assert.equal(afterStop.active,'ja-'+button,JSON.stringify({beforeStop,afterStop}));
   }
   return all;
  }
  for(const w of [320,1440]){
   const p=await open(w);
   try{
    const c=$(p,'canvas');assert.equal(await p.evaluate(()=>jaProbe.notes.length),0);
    await nextFrame(p);const map=await c.evaluate(e=>e.toDataURL());
    assert.ok(await $(p,'transfer').isDisabled());
    const orig=await exact(p,'reference',mod.referencePlan(guideR,'C4',{countIn:2}),{sealed:map});
    assert.deepEqual(await fill(p,guideR,guideR.neutralCents+12),{result:'false',mode:'draft-only'});
    assert.deepEqual(await fill(p,guideR),{result:'true',mode:'draft-only'});
    assert.ok(await $(p,'transfer').isDisabled());
    await $(p,'next').press('Enter');assert.match(await $(p,'title').textContent(),/Bayati/);
    assert.deepEqual(await fill(p,guideB),{result:'true',mode:'draft-only'});
    assert.equal(await $(p,'transfer').isDisabled(),false);
    await $(p,'transfer').press('Enter');
    await nextFrame(p);const heldMap=await c.evaluate(e=>e.toDataURL());assert.equal(heldMap,map);
    const a=await exact(p,'reference',mod.referencePlan(heldR,'F3',{countIn:2}),{sealed:heldMap,complete:w===320});
    assert.deepEqual(await fill(p,heldR,heldR.neutralCents,true),{result:'false',mode:w===320?'whole-reference-input':'draft-only'});
    assert.deepEqual(await fill(p,heldR),{result:'true',mode:w===320?'whole-reference-input':'draft-only'});
    const box=await c.boundingBox();await c.scrollIntoViewIfNeeded();
    const box2=await c.boundingBox()??box;
    const target=scene.projectJinsControls(box2.width,box2.height,{phase:'draft',station:'full'}).slots.find(e=>e.i===10);
    const x=box2.x+target.x,y=box2.y+target.y;
    if(w===320)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
    assert.deepEqual(await p.evaluate(()=>jaProbe.trusted.at(-1)),[true,'ja-canvas']);
    assert.equal(await $(p,'slot').inputValue(),'10');
    await $(p,'span-last').selectOption('12');assert.equal(await $(p,'span-first').inputValue(),'10');
    await $(p,'repair-cents').fill(String(heldR.neutralCents));await $(p,'repair-apply').press('Enter');
    const draft=mod.emptyDraft();draft.neutralAt=10;draft.neutralCents=heldR.neutralCents;
    draft.returnAt=heldR.returnTick;draft.centerCents=heldR.centerCents;
    const local=await exact(p,'span-audio',mod.draftPlan(heldR,'F3',draft,{span:[10,12]}));assert.equal(local.length,3);
    await $(p,'next').press('Enter');await nextFrame(p);
    const vol=await exact(p,'reference',mod.referencePlan(heldB,'F3',{countIn:2}),{sealed:heldMap});
    assert.equal(a[2].f,vol[2].f);
    assert.deepEqual(await fill(p,heldB),{result:'true',mode:'draft-only'});
    out.push({w,orig:orig.length,held:vol.length,sharedAxisHz:a[2].f,localCount:local.length});
   }finally{await p.close();}
  }
  const p=await open(320,true);
  try{
   await $(p,'fallback').waitFor({state:'visible'});
   assert.equal(await $(p,'evidence').textContent(),'');
   await $(p,'muted').check();await $(p,'reference').press('Enter');
   assert.match(await $(p,'audio').textContent(),/静音/);
   await $(p,'reveal').locator('summary').press('Enter');await $(p,'evidence').locator('li').first().waitFor();
   assert.match(await $(p,'evidence').textContent(),/Hz/);
   assert.deepEqual(await fill(p,guideR),{result:'true',mode:'notation'});
   assert.equal(await p.evaluate(()=>jaProbe.invalid),0);
  }finally{await p.close();}
  assert.deepEqual(errors,[]);assert.deepEqual(forbidden,[]);
  console.log(JSON.stringify({browser:name,out,blindReferencePixels:true,numericPathSeparate:true,localDraftSpanReachesEnd:true}));
 }finally{await b?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
