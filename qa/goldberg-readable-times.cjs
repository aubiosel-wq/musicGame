const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events');
const fs=require('node:fs'),assert=require('node:assert/strict'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const root=resolve(process.env.QA_SOURCE_ROOT||resolve(__dirname,'..'));
assert.ok(process.env.QA_GOLDBERG_BASE,'Provide the exact pre-fix archive via QA_GOLDBERG_BASE.');
const locations={base:resolve(process.env.QA_GOLDBERG_BASE),after:root};
const captures=process.env.CAPTURE_DIR?resolve(process.env.CAPTURE_DIR):null,port=+(process.env.QA_PORT||4910),sha=x=>createHash('sha256').update(x).digest('hex');
if(captures)fs.mkdirSync(captures,{recursive:true});
const media=require(resolve(locations.base,'src/goldberg-return-media.json'));
for(const [key,clip] of Object.entries(media.clips))for(const d of ['base','after']){
 const name=resolve(locations[d],'assets/goldberg-return',key+'.flac'),b=fs.readFileSync(name);assert.equal(sha(b),clip.sha256);assert.equal(b.length,clip.bytes);
}
(async()=>{
 let browser,a,b;
 const boot=async(tag,port)=>{
  const host=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:locations[tag]});
  await once(host.stdout,'data');return {host,origin:'http://127.0.0.1:'+port,tag};
 };
 try{
  [a,b]=await Promise.all([boot('base',port),boot('after',port+1)]);
  const baseModel=resolve(locations.base,'src');
  const S=await import(pathToFileURL(resolve(baseModel,'goldberg-return-scene.js')).href),M=await import(pathToFileURL(resolve(baseModel,'goldberg-return-model.js')).href);
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  async function run({origin,tag},w,h,native=false){
   const p=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:w<700,hasTouch:w<700,reducedMotion:'reduce',forcedColors:native?'active':'none'});
   const assets=[],errors=[],external=[];
   await p.route('**/*',r=>{
    const src=new URL(r.request().url());if(src.origin!==origin){external.push(src.origin);return r.abort();}
    assets.push(src.pathname);return r.continue();
   });
   p.on('pageerror',e=>errors.push(e.message));
   p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
   await p.addInitScript(native=>{
    if(native)HTMLCanvasElement.prototype.getContext=()=>null;
    const s=window.proof={takes:[],stops:0,osc:[],clock:null};
    const clock=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'currentTime');
    Object.defineProperty(BaseAudioContext.prototype,'currentTime',{...clock,get(){return s.clock=clock.get.call(this);}});
    const n=AudioBufferSourceNode.prototype,start=n.start,stop=n.stop;
    n.start=function(at,offset){
     const pcm=this.buffer.getChannelData(0),xy=[.10,.44,1.38,4.82].map(t=>{
      const left=Math.floor(t*this.buffer.sampleRate),part=pcm.slice(left,left+96);return Array.from(part);
     });
     s.takes.push({relative:+(at-s.clock).toFixed(6),offset,duration:this.buffer.duration,frames:pcm.length,rate:this.buffer.sampleRate,xy});
     return start.apply(this,arguments);
    };
    n.stop=function(){s.stops++;return stop.apply(this,arguments);};
    const o=OscillatorNode.prototype,play=o.start;
    o.start=function(at){s.osc.push({at,hz:this.frequency.value,type:this.type});return play.apply(this,arguments);};
   },native);
   const l=(id)=>p.locator('#'+id),c=l('gr-scene'),point=(t,i)=>p.locator('[data-take='+t+'][data-mark="'+i+'"]');
   const key=async loc=>{await loc.focus();await p.keyboard.press('Enter');};
   const action=async loc=>{if(native)await key(loc);else await loc[w<700?'tap':'click']();};
   const snap=async state=>captures?p.screenshot({path:resolve(captures,[tag,w,native?'native-forced':'canvas',state].join('-')+'.png')}):undefined;
   const image=async()=>native?null:sha(await c.evaluate(x=>x.toDataURL()));
   const loaded=()=>assets.filter(x=>x.endsWith('.flac'));
   try{
    await p.goto(origin+'/goldberg-return.html');await point('open',0).waitFor();assert.equal(loaded().length,0);
    const first=await p.evaluate(()=>{
     const r=x=>document.querySelector(x).getBoundingClientRect(),c=r('#gr-scene'),b=r('.gr-bar'),f=r('#gr-no-canvas');
     return {canvas:[c.width,c.height],fallback:f.height,headerEnd:b.bottom,firstInput:r('.gr-track button').top,overflow:document.documentElement.scrollWidth-innerWidth};
    });
    assert.equal(first.overflow,0);
    assert.equal(await l('gr-no-canvas').isVisible(),native);assert.equal(await c.isVisible(),!native||tag==='base');
    await snap('initial');
    let coldResize=null;
    if(w===320){
     const measure=()=>p.evaluate(()=>{const e=document.querySelector('#gr-scene'),r=e.getBoundingClientRect();return {
      css:[r.width,r.height],pixels:[e.width,e.height],mode:e.dataset.renderer??null,dpr:devicePixelRatio};});
     const narrow=await measure();
     if(!native){
      assert.equal(narrow.mode,'perspective');assert.ok(narrow.css[0]>280&&narrow.pixels[0]===Math.round(narrow.css[0]*narrow.dpr));
     }
     await p.setViewportSize({width:1440,height:900});
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const wide=await measure();
     if(!native)assert.ok(wide.mode==='perspective'&&wide.css[0]>narrow.css[0]&&wide.pixels[0]===Math.round(wide.css[0]*wide.dpr));
     else if(tag==='after')assert.deepEqual(wide.css,[0,0]);
     await p.setViewportSize({width:w,height:h});
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const back=await measure();assert.deepEqual(back,narrow);
     coldResize={narrow,wide,back};
    }
    if(native)await key(point('open',0));
    else{
     await c.scrollIntoViewIfNeeded();const sc=await c.boundingBox();
     const x=S.markerPoints(sc.width,sc.height,M.ROUNDS.guide).find(x=>x.take==='open'&&x.i===0);
     await c[w<700?'tap':'click']({position:{x:x.x,y:x.y}});
    }
    assert.equal(await point('open',0).getAttribute('aria-pressed'),'true');const old=await image(),initialAssets=[...new Set(assets)];
    await action(p.locator('[data-seek=open]'));
    await p.waitForFunction(()=>document.querySelector('#gr-play').dataset.state==='playing');
    assert.deepEqual(loaded(),['/assets/goldberg-return/open-guide.flac']);
    if(!native)assert.notEqual(await image(),old,'actual record cursor missing');
    await action(l('gr-stop'));assert.equal(await l('gr-play').getAttribute('data-state'),'stopped');
    if(!native)assert.equal(await image(),old,'stopped cursor remains visible');
    const observation=await p.evaluate(()=>proof.takes[0]);
    assert.equal(observation.relative,.024);assert.equal(observation.offset,.22);
    assert.ok(Math.abs(observation.duration-5.44)<.00005);
    assert.ok(observation.xy.flat().some(v=>Math.abs(v)>.01));
    await action(l('gr-repeat-play'));await p.waitForFunction(()=>proof.osc.length===16);
    if(!native)assert.equal(await image(),old,'original demonstration illuminates a recorded rail');
    assert.match(await l('gr-play').textContent(),/原创对照/);assert.equal(loaded().length,1);
    await action(l('gr-stop'));assert.equal(await l('gr-play').getAttribute('data-state'),'stopped');
    const osc=await p.evaluate(()=>proof.osc.map(({at,hz,type},i,all)=>[+(at-all[0].at).toFixed(6),hz,type]));
    osc.forEach((row,i)=>{assert.equal(row[0],i*.5);assert.equal(row[2],'triangle');});
    async function end(i){await p.locator('input[name=gr-pin][value="'+i+'"]').check();}
    async function place(t,i){await action(point(t,i));}
    async function grade(k){await action(l('gr-check'));assert.equal(await l('gr-result').getAttribute('data-state'),k);}
    await place('return',0);await end(1);await place('open',3);await place('return',4);
    await grade('retry');assert.ok(await l('gr-cadence').isDisabled());await place('open',4);await grade('pass');
    await action(l('gr-cadence'));await grade('retry');assert.ok(await l('gr-verdict').isDisabled());
    const timers=await p.locator('.gr-markers button').evaluateAll(els=>els.map(e=>{
     const r=e.getBoundingClientRect(),q=document.createRange();q.selectNodeContents(e);const b=q.getBoundingClientRect();
     return {label:e.textContent,width:r.width,height:r.height,ink:b.width,clearance:[b.left-r.left,r.right-b.right],lines:q.getClientRects().length};
    }));
    assert.ok(timers.every(c=>c.height>=44&&c.width>=44&&c.lines===1));
    const min=Math.min(...timers.flatMap(x=>x.clearance));
    if(w===320){if(tag==='base')assert.ok(min<0);else assert.ok(min>=3.5);}
    await l('gr-track-controls').scrollIntoViewIfNeeded();await snap('held-out-times');
    await end(0);await place('open',2);await place('return',2);
    await end(1);await place('open',4);await place('return',4);await grade('pass');
    assert.match(await l('gr-summary').textContent(),/4.38.*4.80.*2.42.*2.20/);
    await l('gr-choice').selectOption('global');await action(l('gr-verdict'));assert.equal(await l('gr-verdict-result').getAttribute('data-state'),'retry');
    await l('gr-choice').selectOption('limited');await action(l('gr-verdict'));assert.equal(await l('gr-verdict-result').getAttribute('data-state'),'pass');
    assert.deepEqual(loaded(),['/assets/goldberg-return/open-guide.flac']);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    await point('return',4).focus();await p.keyboard.press('Enter');
    const focus=await point('return',4).evaluate(e=>({active:document.activeElement===e,ring:getComputedStyle(e).outlineStyle,visible:e.matches(':focus-visible')}));
    assert.ok(focus.active&&focus.visible&&focus.ring==='solid');
    return {tag,w,h,native,first,coldResize,min,timers,assets:initialAssets,flac:loaded(),observation:{...observation,xy:sha(JSON.stringify(observation.xy))},osc,stopRepaints:native?'N/A':true,focus};
   }finally{await p.close();}
  }
  const results=[];
  for(const [w,h,native] of [[320,568,false],[320,568,true],[1440,900,false]]){
   const [x,y]=await Promise.all([run(a,w,h,native),run(b,w,h,native)]);
   if(native){
    assert.equal(x.first.canvas[1],215);assert.equal(y.first.canvas[1],0);
    assert.equal(x.first.firstInput-y.first.firstInput,215);assert.ok(y.first.firstInput<h);
   }else assert.deepEqual(x.first,y.first);
   for(const k of ['flac','observation','osc','focus','stopRepaints'])assert.deepEqual(x[k],y[k],k+' changed');
   assert.deepEqual(x.timers.map(({label,width,height,ink,lines})=>[label,width,height,ink,lines]),
    y.timers.map(({label,width,height,ink,lines})=>[label,width,height,ink,lines]));
   if(w>320)assert.deepEqual(x.timers,y.timers);
   if(!native)assert.deepEqual(x.coldResize,y.coldResize);
   results.push({before:x,after:y});
  }
  if(captures)fs.writeFileSync(resolve(captures,'goldberg-times-results.json'),JSON.stringify(results,null,2));
  for(const {before:x,after:y} of results)console.log(JSON.stringify({w:x.w,native:x.native,clearance:[x.min,y.min],canvas:[x.first.canvas,y.first.canvas],firstInput:[x.first.firstInput,y.first.firstInput],record:y.observation,stopRepaints:y.stopRepaints,osc:y.osc.length,flac:y.flac}));
 }finally{await browser?.close();a?.host.kill();b?.host.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
