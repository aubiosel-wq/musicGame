const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url'),pw=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4948),origin='http://127.0.0.1:'+port;
const pick=(p,k)=>p.locator('#ct-'+k);
(async()=>{
 const browserType=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
 const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 const M=await import(pathToFileURL(resolve(root,'src/choir-tuning-loft-model.js')).href);
 const G=await import(pathToFileURL(resolve(root,'src/choir-tuning-loft-scene.js')).href);
 let browser;
 try{
  await once(host.stdout,'data');
  browser=await pw[browserType].launch(browserType==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}:{});
  const errors=[],external=[],all=[];
  async function open(w,noCanvas=false){
   const p=await browser.newPage({viewport:{width:w,height:w===320?640:900},hasTouch:w===320,isMobile:w===320&&browserType!=='webkit',reducedMotion:'reduce'});
   p.on('pageerror',err=>errors.push(String(err)));
   await p.route('**/*',route=>{
    const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
    external.push(u.origin);return route.abort();
   });
   await p.addInitScript(noCanvas=>{
    window.loft={notes:[],pans:[],clicks:[],starts:0,stops:0};
    if(noCanvas){
     HTMLCanvasElement.prototype.getContext=()=>null;
     const denied=()=>{loft.starts++;throw Error('AudioContext unavailable');};
     window.AudioContext=window.webkitAudioContext=denied;
    }else{
     const realStart=OscillatorNode.prototype.start,realStop=OscillatorNode.prototype.stop;
     OscillatorNode.prototype.start=function(t=0){
      loft.notes.push([this.frequency.value,t]);loft.starts++;return realStart.call(this,t);
     };
     OscillatorNode.prototype.stop=function(t=0){loft.stops++;return realStop.call(this,t);};
     if(window.StereoPannerNode){
      const connect=StereoPannerNode.prototype.connect;
      StereoPannerNode.prototype.connect=function(...args){loft.pans.push(this.pan.value);return connect.apply(this,args);};
     }
    }
    addEventListener('pointerup',e=>loft.clicks.push({trusted:e.isTrusted,type:e.pointerType,target:e.target.id}),true);
   },noCanvas);
   await p.goto(origin+'/');
   if(w===320)await p.getByRole('button',{name:'Open navigation'}).tap();
   await p.locator('a[href="./choir-tuning-loft.html"]').click();
   assert.equal(new URL(p.url()).pathname,'/choir-tuning-loft.html');
   await p.waitForFunction(()=>document.querySelector('#ct-title').textContent.includes('晨排'));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   return p;
  }
  async function hit(p,w,r,kind,i){
   const c=pick(p,'canvas');await c.scrollIntoViewIfNeeded();
   const rct=await c.boundingBox();
   const t=G.hotspots(rct.width,rct.height,r).find(x=>x.kind===kind&&x.i===i);
   assert.ok(t.point[0]<rct.width&&t.point[1]<rct.height);
   const x=rct.x+t.point[0],y=rct.y+t.point[1];
   assert.ok(await c.evaluate((e,[x,y])=>document.elementFromPoint(x,y)===e,[x,y]));
   if(w===320)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
   assert.equal(await p.evaluate(()=>loft.clicks.at(-1)?.trusted),true);
  }
  async function audio(p,round,seat,voices,d,btn){
   const expected=M.plan(round,{seat,voices},d,btn==='after');
   await p.evaluate(()=>{loft.notes=[];loft.pans=[];});
   await pick(p,btn).click();
   await p.waitForFunction(n=>loft.notes.length===n,nnotes(expected));
   const heard=await p.evaluate(()=>({a:loft.notes,pans:loft.pans}));
   assert.equal(heard.a.length,nnotes(expected));
   assert.equal(new Set(heard.a.map(x=>x[1])).size,1);
   const wanted=expected.events.flatMap(n=>n.partials.map(h=>h.f));
   heard.a.forEach(([f],i)=>assert.ok(Math.abs(f-wanted[i])<.00035,[f,wanted[i]]));
   if(heard.pans.length){assert.equal(heard.pans.length,voices.length);heard.pans.forEach((a,i)=>assert.ok(Math.abs(a-expected.events[i].pan)<1e-6));}
   await pick(p,'stop').press('Enter');
   assert.ok(await pick(p,'stop').isDisabled());
   assert.equal(await p.evaluate(()=>document.activeElement.id),'ct-'+btn);
   return heard;
  }
  const nnotes=s=>s.events.reduce((n,x)=>n+x.partials.length,0);
  const draft=async(p,voice,cents,reason)=>{
   await pick(p,'target').selectOption(String(voice));await pick(p,'cents').fill(String(cents));
   await p.locator('input[value="'+reason+'"]').check();
   await pick(p,'grade').press('Enter');return pick(p,'result').getAttribute('data-pass');
  };
  for(const w of [320,1440]){
   const p=await open(w);
   try{
    const g=M.ROUNDS.guide,t=M.ROUNDS.transfer;
    assert.ok(await pick(p,'transfer').isDisabled());assert.equal(await pick(p,'measure').locator('tr').count(),0);
    assert.equal(await p.evaluate(()=>loft.starts),0);
    await hit(p,w,g,'seat',0);
    assert.equal(await pick(p,'seats').locator('button').nth(0).getAttribute('aria-pressed'),'true');
    await hit(p,w,g,'voice',2);
    assert.equal(await pick(p,'voices').locator('button').nth(2).getAttribute('aria-pressed'),'true');
    await hit(p,w,g,'voice',2);
    const a=await audio(p,g,0,[0,1],null,'before');
    await hit(p,w,g,'seat',2);
    const right=await audio(p,g,2,[0,1],null,'before');
    assert.deepEqual(a.a.map(x=>x[0]),right.a.map(x=>x[0]));if(a.pans.length)assert.notDeepEqual(a.pans,right.pans);
    assert.equal(await draft(p,1,-24,'gap'),'false');assert.ok(await pick(p,'transfer').isDisabled());assert.equal(await pick(p,'measure').locator('tr').count(),0);
    assert.equal(await draft(p,0,24,'withdraw'),'false');assert.ok(await pick(p,'transfer').isDisabled());assert.equal(await pick(p,'measure').locator('tr').count(),0);
    assert.equal(await draft(p,0,24,'gap'),'true');assert.match(await pick(p,'proof').textContent(),/5\.40 Hz.*0\.00 Hz/);
    const b=await audio(p,g,2,[0,1],{voice:0,cents:24},'after');
    assert.equal(b.a[0][0],b.a[3][0]);assert.equal(b.a[3][0],right.a[3][0]);
    await pick(p,'transfer').press('Enter');assert.match(await pick(p,'title').textContent(),/八度/);
    assert.equal(await pick(p,'proof').textContent(),'');assert.equal(await pick(p,'target').inputValue(),'');
    await hit(p,w,t,'seat',0);await hit(p,w,t,'voice',2);
    const c=await audio(p,t,0,[0,1],null,'before');
    assert.notEqual(c.a[0][0],c.a[4][0]);
    assert.equal(await draft(p,0,27,'gap'),'false');
    assert.equal(await draft(p,1,-27,'gap'),'true');assert.match(await pick(p,'proof').textContent(),/第 2 分音.*4\.89 Hz.*0\.00 Hz/);
    const d=await audio(p,t,0,[0,1],{voice:1,cents:-27},'after');assert.equal(d.a[0][0],d.a[4][0]);
    assert.ok(Math.abs(d.a[3][0]*2-d.a[0][0])<.0002);
    await pick(p,'before').click();await p.waitForFunction(()=>document.querySelector('#ct-status').textContent.startsWith('正在听'));
    await p.getByRole('link',{name:'← Overtone 音乐学院'}).click();
    assert.ok(['/','/index.html'].includes(new URL(p.url()).pathname));
    all.push({w,noIncidentalAudio:true,projectedSeatsAndVoices:true,wrongReferenceAndQuietLureRejected:true,guideAndTransfer:true,stopFocusPreserved:true});
   }finally{await p.close();}
  }
  const fallback=await open(320,true);
  try{
   await pick(fallback,'fallback').waitFor({state:'visible'});
   await pick(fallback,'muted').check();
   await pick(fallback,'seats').locator('button').first().press('Enter');
   await pick(fallback,'before').press('Enter');
   assert.match(await pick(fallback,'status').textContent(),/没有启动音频/);
   for(const [voice,cents] of [[0,22],[1,-26]]){
    assert.equal(await draft(fallback,voice,cents,'gap'),'true');
    if(!voice)await pick(fallback,'transfer').press('Enter');
   }
   assert.equal(await fallback.evaluate(()=>loft.starts),0);
  }finally{await fallback.close();}
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(JSON.stringify({browser:browserType,scenes:all,noCanvasNoAudioKeyboard:true,limits:'synthetic playback, no vocal or household headphone calibration'}));
 }finally{await browser?.close();host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
