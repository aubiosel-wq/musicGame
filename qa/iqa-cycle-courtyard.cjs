const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url'),pw=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4994),origin='http://127.0.0.1:'+port;
const $=(p,k)=>p.locator('#iq-'+k);
(async()=>{
 const name=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
 const M=await import(pathToFileURL(resolve(root,'src/iqa-cycle-courtyard-model.js')).href);
 const S=await import(pathToFileURL(resolve(root,'src/iqa-cycle-courtyard-scene.js')).href);
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let b;const errs=[],external=[],checks=[];
 try{
  await once(srv.stdout,'data');
  b=await pw[name].launch(name==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  async function open(w,noCanvas=false){
   const p=await b.newPage({viewport:{width:w,height:w===320?640:890},hasTouch:w===320,isMobile:w===320&&name==='chromium',reducedMotion:'reduce'});
   p.on('pageerror',e=>errs.push(e.message));
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==origin){external.push(u.origin);return r.abort();}
    return r.continue();
   });
   await p.addInitScript(noCanvas=>{
    // Keep the independently shuffled case bank reproducible for this fixture only.
    Math.random=()=>.999999;
    window.__iqa={tones:[],hits:[],rejected:0};
    addEventListener('pointerup',e=>__iqa.hits.push([e.isTrusted,e.target.id]),true);
    if(noCanvas){
     HTMLCanvasElement.prototype.getContext=()=>null;
     const disabled=()=>{__iqa.rejected++;throw Error('audio blocked by fixture');};
     window.AudioContext=window.webkitAudioContext=disabled;
    }else{
     const schedule=OscillatorNode.prototype.start,set=AudioParam.prototype.setValueAtTime,first=new WeakMap();
     AudioParam.prototype.setValueAtTime=function(hz,at){if(!first.has(this))first.set(this,hz);return set.apply(this,arguments);};
     OscillatorNode.prototype.start=function(at){__iqa.tones.push({at,hz:first.get(this.frequency)??this.frequency.value});return schedule.apply(this,arguments);};
    }
   },noCanvas);
   await p.goto(origin+'/');if(w===320)await p.getByRole('button',{name:'Open navigation'}).tap();
   await p.locator('a[href="./iqa-cycle-courtyard.html"]').click();
   await p.waitForFunction(()=>document.querySelector('#iq-title').textContent.includes('Masmudi'));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   return p;
  }
  async function write(p,data){
   for(const [i,mark] of data.entries())if(mark){
    await $(p,'slot').selectOption(String(i));await $(p,'place-'+mark).press('Enter');
   }
  }
  async function submit(p,id){
   await $(p,'choice').selectOption(id);await $(p,'grade').press('Enter');
   return {pass:await $(p,'result').getAttribute('data-pass'),mode:await $(p,'result').getAttribute('data-mode')};
  }
  const toneSet={dum:[111,186],tak:[515],ornament:[585],click:[1050]};
  async function audition(p,plan){
   const c=$(p,'canvas');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const bits=await c.evaluate(e=>e.toDataURL());
   await p.evaluate(()=>__iqa.tones=[]);await $(p,'reference').press('Enter');
   await p.waitForFunction(()=>document.querySelector('#iq-audio').textContent.startsWith('正在试听'));
   const did=await p.evaluate(()=>__iqa.tones);
   const want=plan.events.flatMap(e=>toneSet[e.mark].map(hz=>({hz,at:e.when})));
   assert.equal(did.length,want.length);
   for(const [i,x] of want.entries()){
    assert.equal(did[i].hz,x.hz);assert.ok(Math.abs(did[i].at-did[0].at-x.at)<.000001);
   }
   assert.equal(await c.evaluate(e=>e.toDataURL()),bits);
   assert.equal(await $(p,'study-text').textContent(),'');
   await $(p,'stop').focus();await p.keyboard.press('Escape');
   assert.equal(await p.evaluate(()=>document.activeElement.id),'iq-reference');
   return did.length;
  }
  async function projected(p,w,shape,kind,i=0){
   const c=$(p,'canvas');await c.scrollIntoViewIfNeeded();
   const r=await c.boundingBox(),g=shape(r.width,r.height);
   const local=kind==='slot'?g.points[i]:{x:g.cx+g.dx*(kind==='dum'?0:.82),y:g.cy};
   const x=r.x+local.x,y=r.y+local.y;
   if(w===320)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
   assert.deepEqual(await p.evaluate(()=>__iqa.hits.at(-1)),[true,'iq-canvas']);
  }
  for(const w of (process.env.QA_PCM_ONLY?[]:[320,1440])){
   const p=await open(w);
   try{
    assert.equal(await p.evaluate(()=>__iqa.tones.length),0);
    const mas=M.skeleton(M.PATTERNS.masmudi),wah=M.skeleton(M.PATTERNS.wahda);
    const a=await audition(p,M.transport(mas,84,2));
    await projected(p,w,S.courtLayout,'slot',2);
    assert.equal(await $(p,'slot').inputValue(),'2');
    await projected(p,w,S.courtLayout,'dum');
    assert.match(await $(p,'position').textContent(),/第 3 格 · dum/);
    await projected(p,w,S.courtLayout,'tak');
    assert.match(await $(p,'position').textContent(),/第 3 格 · tak/);
    assert.equal((await submit(p,'masmudi')).pass,'false');
    await write(p,mas);
    assert.equal((await submit(p,'wahda')).pass,'false');
    assert.equal((await submit(p,'masmudi')).pass,'true');
    await $(p,'transfer').press('Enter');
    assert.match(await $(p,'title').textContent(),/独立试奏 1/);
    assert.ok(!(await $(p,'info').textContent()).includes('Wahda'));
    const b=await audition(p,M.transport(M.projected(M.PATTERNS.wahda,[5,13,15]),93,3));
    const incorrect=wah.slice();[incorrect[3],incorrect[4]]=[incorrect[4],incorrect[3]];
    await write(p,incorrect);
    assert.deepEqual(await submit(p,'wahda'),{pass:'false',mode:'draft-input'});
    assert.match(await $(p,'errors').textContent(),/独立试听不显示原始击点/);
    await $(p,'slot').selectOption('4');await $(p,'clear-slot').press('Enter');
    await write(p,wahlike(wah));
    assert.deepEqual(await submit(p,'wahda'),{pass:'true',mode:'draft-input'});
    await $(p,'next').press('Enter');assert.equal(await $(p,'result').textContent(),'');
    assert.ok(!(await $(p,'info').textContent()).includes('Masmudi'));
    checks.push({w,a,b,wrongCountPreservingPlacementRejected:true});
   }finally{await p.close();}
  }
  function wahlike(seq){const d=seq.slice();d[1]='ornament';d[10]='ornament';return d;}
  const p=process.env.QA_PCM_ONLY?null:await open(320,true);
  if(p)try{
   await $(p,'fallback').waitFor({state:'visible'});
   await $(p,'muted').check();await $(p,'reference').press('Enter');
   assert.match(await $(p,'audio').textContent(),/静音/);
   await $(p,'study').locator('summary').press('Enter');await $(p,'study-text').locator('p').waitFor();
   assert.match(await $(p,'study-text').textContent(),/8|留空/);
   await write(p,M.skeleton(M.PATTERNS.masmudi));assert.deepEqual(await submit(p,'masmudi'),{pass:'true',mode:'notation'});
   assert.equal(await p.evaluate(()=>__iqa.rejected),0);
  }finally{await p.close();}
  const p2=await open(1440);
  try{
   const result=await p2.evaluate(async()=>{
    const {renderIqa}=await import('/src/iqa-cycle-courtyard-audio.js');
    const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
    const rate=48000,ctx=new Offline(1,rate,rate),t=[.09,.30,.55];
    renderIqa(ctx,{events:[{when:t[0],mark:'dum'},{when:t[1],mark:'tak'},{when:t[2],mark:'ornament'}]},0);
    const x=(await ctx.startRendering()).getChannelData(0);
    const rms=(a,b)=>Math.sqrt(x.slice(Math.round(a*rate),Math.round(b*rate)).reduce((s,y)=>s+y*y,0)/Math.round((b-a)*rate));
    return {lowTail:rms(.15,.17),highTail:rms(.36,.38),hardEdge:rms(.305,.325),softEdge:rms(.555,.575),blank:rms(.46,.49)};
   });
   assert.ok(result.lowTail>.001&&result.highTail===0,JSON.stringify(result));
   assert.ok(result.hardEdge>result.softEdge*1.5&&result.softEdge>0,JSON.stringify(result));
   assert.equal(result.blank,0);
   console.log(JSON.stringify({browser:name,checks,pcm:result,quietNativeSeparate:true}));
  }finally{await p2.close();}
  assert.deepEqual(errs,[]);assert.deepEqual(external,[]);
 }finally{await b?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
