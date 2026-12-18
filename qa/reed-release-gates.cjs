'use strict';
// Optional release QA: build first. QA_BUILT=<dist>; QA_BROWSER=chromium|webkit;
// BROWSER_EXECUTABLE for Chromium; QA_PYTHON if needed; headless software only.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium,webkit}=require('playwright');
const root=resolve(process.env.QA_BUILT||resolve(__dirname,'../dist'));
const port=Number(process.env.QA_PORT||5018),base='http://127.0.0.1:'+port;
const route='/reed-breath-bridge.html',night=[[3,14,32],[1,12,34]],guide=[[6,23],[9,26]];
const step=msg=>{if(process.env.QA_VERBOSE)console.error(msg);};
const el=(p,s)=>p.locator('#rb-'+s),pause=ms=>new Promise(r=>setTimeout(r,ms));
const equal=(a,b,msg)=>assert.deepEqual(a,b,msg&&JSON.stringify(msg));
function instrument(){
 const s=window.reedRelease={pointer:[],clicks:[],paint:0,labels:[],raf:0,contexts:[],starts:[],edges:0,visibility:[],held:[],hold:false};
 for(const name of ['pointerdown','pointermove','pointerup','pointercancel','click']) document.addEventListener(name,e=>{
  if(e.target.id==='rb-canvas')s.pointer.push([name,e.isTrusted,e.pointerType||null,e.clientX,e.clientY]);
  if(name==='click'&&e.target.id.startsWith('rb-'))s.clicks.push([e.target.id,e.isTrusted]);
 },true);
 const draw=CanvasRenderingContext2D.prototype.fillText;
 CanvasRenderingContext2D.prototype.fillText=function(t,x,y){
  if(this.canvas.id==='rb-canvas'){
   if(t==='甲'||t==='乙')s.labels.push({t,x,y,font:this.font,w:this.canvas.getBoundingClientRect().width});
   if(t.startsWith('BRIDGE LANTERNS'))s.paint++;
  }
  return draw.apply(this,arguments);
 };
 const pending=new Set(),raf=window.requestAnimationFrame,cancel=window.cancelAnimationFrame;
 window.requestAnimationFrame=function(cb){
  if(!location.pathname.endsWith('/reed-breath-bridge.html')||!['draw','tick'].includes(cb.name))return raf.call(window,cb);
  const id=raf.call(window,t=>{pending.delete(id);s.raf=pending.size;cb(t);});
  pending.add(id);s.raf=pending.size;return id;
 };
 window.cancelAnimationFrame=function(id){pending.delete(id);s.raf=pending.size;return cancel.call(window,id);};
 document.addEventListener('visibilitychange',e=>s.visibility.push([e.isTrusted,document.visibilityState]));
 const C=window.AudioContext||window.webkitAudioContext;
 const create=C.prototype.createOscillator,starts=OscillatorNode.prototype.start,stops=OscillatorNode.prototype.stop;
 const notes=new WeakMap(),contexts=new WeakSet(),edges=new WeakMap();
 function seen(c){if(!contexts.has(c)){contexts.add(c);s.contexts.push(c);}}
 C.prototype.createOscillator=function(){seen(this);return create.apply(this,arguments);};
 OscillatorNode.prototype.start=function(when){
  const res=starts.apply(this,arguments),o={when,frequency:this.frequency.value,stops:[]};
  notes.set(this,o);s.starts.push(o);return res;
 };
 OscillatorNode.prototype.stop=function(when){
  const res=stops.apply(this,arguments);
  if(notes.has(this))notes.get(this).stops.push([when,this.context.currentTime]);return res;
 };
 const connect=AudioNode.prototype.connect,disconnect=AudioNode.prototype.disconnect;
 AudioNode.prototype.connect=function(){
  const res=connect.apply(this,arguments);
  if(this.context instanceof C&&location.pathname.endsWith('/reed-breath-bridge.html')){
   seen(this.context);edges.set(this,(edges.get(this)||0)+1);s.edges++;
  }
  return res;
 };
 AudioNode.prototype.disconnect=function(){
  const res=disconnect.apply(this,arguments);
  if(arguments.length===0&&edges.has(this)){s.edges-=edges.get(this);edges.set(this,0);}
  return res;
 };
 const resume=C.prototype.resume;
 C.prototype.resume=function(){
  seen(this);
  const native=resume.apply(this,arguments);
  if(!s.hold)return native;
  const i=s.held.length;s.hold=false;
  return new Promise((resolve,reject)=>{
   s.held.push({i,ready:false,release:()=>resolve(),reject:()=>reject(Error('QA-only held native resume receipt'))});
   native.then(()=>s.held[i].ready=true,reject);
  });
 };
}
async function layout(p){
 return p.evaluate(()=>{
  const cv=document.getElementById('rb-canvas'),b=cv.getBoundingClientRect();
  const care=[...document.querySelectorAll('button:not(:disabled),select,.rb-mute')];
  const c=cv.getContext('2d');
  const channel=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  const rgb=s=>[...s.matchAll(/\d+/g)].slice(0,3).map(x=>+x[0]);
  const lum=a=>a.reduce((sum,v,i)=>sum+channel(v)*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const [lo,hi]=[lum(a),lum(b)].sort((a,b)=>a-b);return (hi+.05)/(lo+.05);};
  const controls=care.map(e=>{
   const st=getComputedStyle(e),b=e.getBoundingClientRect();
   return {id:e.id||e.textContent.trim(),w:b.width,h:b.height,contrast:st.backgroundColor==='rgba(0, 0, 0, 0)'?null:contrast(rgb(st.color),rgb(st.backgroundColor))};
  }).filter(x=>x.w&&x.h);
  const labels=window.reedRelease.labels.slice(-2).map(q=>{c.save();c.font=q.font;const glyph=c.measureText(q.t).width;c.restore();return {...q,glyph};});
  const visibleWidth=document.documentElement.clientWidth;
  return {visibleWidth,scrollWidth:document.documentElement.scrollWidth,w:b.width,h:b.height,controls,labels,
   colors:{rearPad:contrast([43,35,56],[239,211,166]),frontPad:contrast([43,35,56],[182,221,206]),
    rest:contrast([241,219,204],[52,56,72]),breath:contrast([241,219,204],[41,38,60]),
    selectedBorderAgainstRearPad:contrast([255,246,183],[239,211,166]),
    selectedBorderAgainstFrontPad:contrast([255,246,183],[182,221,206])}};
 });
}
(async()=>{
 const engine=process.env.QA_BROWSER==='webkit'?'webkit':'chromium';
 const G=await import(pathToFileURL(resolve(root,'src/reed-breath-bridge-scene.js')).href);
 const M=await import(pathToFileURL(resolve(root,'src/reed-breath-bridge-model.js')).href);
 const server=spawn(process.env.QA_PYTHON||'python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
 let browser;
 try{
  let ok=false;for(let i=0;i<100&&!ok;i++){try{ok=(await fetch(base+route)).ok;}catch{}if(!ok)await pause(40);}
  assert.ok(ok,'local static server did not start');
  browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']}));
  async function setup(width,motion='reduce',fallback=false,forced='none'){
   const ctx=await browser.newContext({viewport:{width,height:width<=390?655:860},hasTouch:width<=390,isMobile:width<=390&&engine==='chromium',reducedMotion:motion,forcedColors:forced});
   const p=await ctx.newPage();
   const observed={err:[],foreign:[],media:[]};
   p.on('pageerror',x=>observed.err.push(x.message));
   p.on('request',q=>{if(/\.(wav|mp3|flac|ogg)(\?|$)/i.test(q.url()))observed.media.push(q.url());});
   await p.route(/^https?:\/\//,async r=>{
    if(!r.request().url().startsWith(base+'/')){observed.foreign.push(r.request().url());await r.abort();}
    else await r.continue();
   });
   await p.addInitScript(instrument);
   if(fallback)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
   await p.goto(base+route);await p.waitForFunction(()=>document.querySelector('#rb-tick')?.options.length===34);
   return {p,observed};
  }
  const selection=p=>p.evaluate(()=>[+document.querySelector('#rb-part').value,+document.querySelector('#rb-tick').value,document.querySelector('#rb-draft').textContent]);
  async function editor(p,groups){
   for(const [i,ticks] of groups.entries())for(const t of ticks){
    await el(p,'part').selectOption(String(i));await el(p,'tick').selectOption(String(t));await el(p,'place').press('Enter');
   }
  }
  async function drawQuiescent(p){
   // Node pauses do not introduce page RAF. Require a paint to exist, then
   // require the actual room to leave its own native queue at zero at idle.
   for(let i=0;i<8;i++){
    const a=await p.evaluate(()=>[reedRelease.paint,reedRelease.raf]);
    await pause(160);
    const b=await p.evaluate(()=>[reedRelease.paint,reedRelease.raf]);
    if(a[0]>0&&a[1]===0&&b[1]===0&&a[0]===b[0])return a[0];
   }
   assert.fail('no stable no-RAF interval: '+await p.evaluate(()=>[reedRelease.paint,reedRelease.raf]));
  }
  const runs=[];
  for(const width of (process.env.QA_SKIP_LAYOUT?[]:[320,390,1440])){
   step(engine+' layout '+width);
   const {p,observed}=await setup(width),cv=el(p,'canvas'),rounds=[];
   assert.equal(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
   const initial=await drawQuiescent(p),measures=await layout(p);
   assert.equal(measures.visibleWidth,width);
   assert.equal(measures.scrollWidth,width);
   if(!process.env.QA_ALLOW_OLD_LABEL)assert.ok(measures.labels.length===2&&measures.labels.every(q=>q.x-q.glyph/2>0&&q.x+q.glyph/2<q.w&&q.y>8&&q.y<measures.h-8),JSON.stringify(measures.labels));
   assert.ok(measures.controls.every(c=>c.h>=44));
   assert.ok(measures.controls.every(c=>c.contrast===null||c.contrast>=4.5));
   for(const [mode,draft] of [['guide',guide],['transfer',night]]){
    step(engine+' '+width+' '+mode);
    if(mode==='transfer')await el(p,'transfer').press('Enter');
    const seen={count:0,minDim:Infinity,minEdge:Infinity,maxHitClip:0,pressedOnlyOnRelease:false,invalidTailInert:false,idle:true};
    const empty=(await selection(p))[2],round=M.ROUNDS[mode];
    for(let page=0;page<Math.ceil(round.end/G.PAGE_SIZE);page++){
     if(page)await el(p,'next').press('Enter');
     await cv.scrollIntoViewIfNeeded();
     const b=await cv.boundingBox(),size=await p.evaluate(()=>[innerWidth,innerHeight]);
     const choices=page===0?[0,1,2,3,4,5,6,7]:[0,Math.min(7,round.end-page*8-1)];
     for(const row of [1,0])for(const k of new Set(choices)){
      const [x,y]=G.markAt(b.width,b.height,row,k),other=G.markAt(b.width,b.height,row,k===7?6:k+1);
      const radius=Math.min(20,Math.abs(other[0]-x)*.48),edge=Math.min(x,b.width-x,y,b.height-y);
      assert.ok(edge>0&&radius-edge<1.2&&b.x+x>=0&&b.x+x<size[0]&&b.y+y>=0&&b.y+y<size[1],JSON.stringify({width,mode,page,row,k,x,y,b,size,edge,radius}));
      seen.maxHitClip=Math.max(seen.maxHitClip,radius-edge);
      seen.minDim=Math.min(radius*2,seen.minDim);seen.minEdge=Math.min(edge,seen.minEdge);
      if(width<=390)await p.touchscreen.tap(b.x+x,b.y+y);else await p.mouse.click(b.x+x,b.y+y);
      const ptr=await p.evaluate(()=>reedRelease.pointer.filter(p=>p[0]==='pointerup').at(-1));
      equal(ptr?.slice(0,3),['pointerup',true,width<=390?'touch':'mouse'],[width,mode,page,row,k,ptr]);
      equal(await selection(p),[row,page*8+k,empty],[width,mode,page,row,k,await selection(p)]);
      seen.count++;
     }
     if(page===Math.ceil(round.end/8)-1&&round.end%8){
      const before=await selection(p),[x,y]=G.markAt(b.width,b.height,1,7);
      await p.mouse.click(b.x+x,b.y+y);equal(await selection(p),before);
      seen.invalidTailInert=true;
     }
    }
    await el(p,'prev').press('Enter');await cv.scrollIntoViewIfNeeded();
    const b=await cv.boundingBox(),[x,y]=G.markAt(b.width,b.height,1,2);
    const actualX=Math.round(b.x+x),actualY=Math.round(b.y+y),prior=await selection(p);
    await p.mouse.move(actualX,actualY);await p.mouse.down();equal(await selection(p),prior);
    await p.mouse.up();assert.equal((await selection(p))[0],1);equal((await selection(p))[2],empty);
    assert.notDeepEqual(await selection(p),prior);seen.pressedOnlyOnRelease=true;
    await drawQuiescent(p);
    await editor(p,draft);await el(p,'grade').press('Enter');
    assert.equal(await el(p,'result').getAttribute('data-pass'),'true');
    rounds.push({mode,...seen});
   }
   // Real wheel and drag test on both engines; real Chromium native touch
   // gesture below starts on a mark, not an unrelated portion of the canvas.
   await cv.scrollIntoViewIfNeeded();
   const b=await cv.boundingBox(),[x,y]=G.markAt(b.width,b.height,0,2);
   const X=Math.round(b.x+x),Y=Math.round(b.y+y),before=await selection(p);
   await p.mouse.move(X,Y);await p.mouse.down();equal(await selection(p),before);
   await p.mouse.move(X,Y+18,{steps:4});await p.mouse.move(X,Y,{steps:4});await p.mouse.up();
   equal(await selection(p),before);
   step(engine+' '+width+' gesture');
   const ys=await p.evaluate(()=>window.scrollY);
   await p.mouse.wheel(0,170);await p.waitForFunction(y=>Math.abs(scrollY-y)>15,ys,{timeout:4000});
   equal(await selection(p),before);
   let swipe='native multistep touch unavailable';
   if(engine==='chromium'&&width<=390){
    await cv.scrollIntoViewIfNeeded();const c=await cv.boundingBox(),[u,v]=G.markAt(c.width,c.height,0,2);
    const d=await p.context().newCDPSession(p),start=[Math.round(c.x+u),Math.round(c.y+v)],at=await selection(p);
    const idx=await p.evaluate(()=>reedRelease.pointer.length),y0=await p.evaluate(()=>window.scrollY);
    const send=(type,x,y)=>d.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
    await send('touchStart',...start);equal(await selection(p),at);
    for(let k=1;k<=9;k++){await send('touchMove',start[0],start[1]-k*13);await pause(15);}
    await send('touchEnd');
    await p.waitForFunction(y=>Math.abs(scrollY-y)>25,y0,{timeout:4000});equal(await selection(p),at);
    swipe=await p.evaluate(({idx,y0})=>({dy:scrollY-y0,events:reedRelease.pointer.slice(idx).map(e=>e.slice(0,3))}),{idx,y0});
    assert.ok(swipe.events.some(e=>e[0]==='pointercancel'&&e[1]&&e[2]==='touch'));
    await d.detach();
   }
   assert.equal(await p.evaluate(()=>reedRelease.starts.length),0);
   equal(observed,{err:[],foreign:[],media:[]});
   runs.push({width,initial,measures,rounds,nativeMouseDragAndWheelInert:true,swipe});
   await p.context().close();
  }
  step(engine+' fallback');
  const fb=await setup(320,'reduce',true);
  assert.ok(await el(fb.p,'fallback').isVisible());
  await editor(fb.p,guide);await el(fb.p,'grade').press('Enter');
  assert.equal(await el(fb.p,'result').getAttribute('data-pass'),'true');await fb.p.context().close();
  const forced=await setup(320,'reduce',false,'active');
  const fc=await forced.p.evaluate(()=>({matches:matchMedia('(forced-colors: active)').matches,canvas:getComputedStyle(document.querySelector('#rb-canvas')).display}));
  if(fc.matches){assert.equal(fc.canvas,'none');await editor(forced.p,guide);await el(forced.p,'grade').press('Enter');assert.equal(await el(forced.p,'result').getAttribute('data-pass'),'true');}
  await forced.p.context().close();

  if(process.env.QA_SKIP_AUDIO){console.log(JSON.stringify({engine,version:browser.version(),runs,fc},null,2));return;}
  const lifecycle=[];
  for(const motion of ['reduce','no-preference']){
   step(engine+' lifecycle '+motion);
   const {p,observed}=await setup(390,motion);
   const audio=()=>p.evaluate(()=>({starts:reedRelease.starts,contexts:reedRelease.contexts.length,edges:reedRelease.edges,paint:reedRelease.paint,raf:reedRelease.raf,status:document.querySelector('#rb-status').textContent}));
   const press=key=>el(p,key).press('Enter');
   const expect=async key=>{
    const idle=await audio();await press(key);
    await p.waitForFunction(()=>document.querySelector('#rb-status').textContent.startsWith('正在试听'));
    const a=await audio(),count=a.starts.length-idle.starts.length;
    assert.ok(a.edges>0);
    return {from:idle.starts.length,count};
   };
   function exact(native,start,plan){
    const notes=native.starts.slice(start.from,start.from+start.count),want=plan.segments;
    equal(notes.length,want.length*5);
    const t0=notes[0].when-want[0].when;
    for(const [i,s] of want.entries())for(const [j,h] of [1,2,3,5,7].entries()){
     const a=notes[i*5+j];
     assert.ok(Math.abs(a.frequency-440*2**((s.midi-69)/12)*h)<.0016);
     assert.ok(Math.abs(a.when-t0-s.when)<1e-8&&Math.abs(a.stops[0][0]-t0-s.stop)<1e-8);
    }
   }
   await editor(p,guide);await press('save-a');
   const plan=M.schedule(M.ROUNDS.guide,guide);
   const first=await expect('play');
   exact(await audio(),first,plan);
   await press('stop');equal((await audio()).edges,0);
   assert.equal(await p.evaluate(()=>document.activeElement.id),'rb-play');
   const second=await expect('play-a');exact(await audio(),second,plan);
   const playing=await audio();
   assert.equal(playing.contexts,1);
   const stop=await p.evaluate(()=>{document.querySelector('#rb-stop').focus();return reedRelease.raf;});
   if(motion==='reduce'){await drawQuiescent(p);equal(stop,0);}
   else assert.ok(stop>=1);
   await p.keyboard.press('Escape');
   const pauseAt=await audio();equal(pauseAt.edges,0);
   await drawQuiescent(p);assert.equal(await p.evaluate(()=>document.activeElement.id),'rb-play-a');
   assert.equal(pauseAt.starts.slice(first.from,first.from+first.count).every(n=>n.stops.length===2&&n.stops[1][0]===n.stops[1][1]),true);
   assert.equal(pauseAt.starts.slice(second.from).every(n=>n.stops.length===2&&n.stops[1][0]===n.stops[1][1]),true);
   const races=[];
   // Deliberately hold only the receipt of the *real* native resume; normal
   // resume, trusted button clicks and running restart all remain in the engine.
   for(const tail of ['release','reject']){
    step(engine+' lifecycle '+motion+' '+tail);
    const n=(await audio()).starts.length;
    const index=await p.evaluate(async()=>{const s=reedRelease;await s.contexts[0].suspend();s.hold=true;return s.held.length;});
    await press('play');
    await p.waitForFunction(i=>reedRelease.held[i]?.ready,index);
    equal((await audio()).starts.length,n);
    assert.equal(await el(p,'stop').isEnabled(),true);
    await press('stop');
    const running=await expect('play-a');
    await p.evaluate(({index,tail})=>reedRelease.held[index][tail](),{index,tail});
    await pause(55);
    const x=await audio();equal(x.starts.length,n+plan.segments.length*5);
    exact(x,running,plan);assert.match(x.status,/正在试听 保留的 A/);
    await press('stop');equal((await audio()).edges,0);
    races.push(tail);
   }
   await p.evaluate(()=>{
    addEventListener('pagehide',e=>sessionStorage.setItem('reed-release-qa-exit',JSON.stringify({
     trusted:e.isTrusted,persisted:e.persisted,edges:reedRelease.edges,raf:reedRelease.raf,
     starts:reedRelease.starts.length,retired:reedRelease.starts.every(n=>n.stops.length===2)
    })));
   });
   const beforeExit=await expect('play'),pre=(await audio()).starts.length,other=await p.context().newPage();
   await other.goto('about:blank');await other.bringToFront();await pause(230);await p.bringToFront();await other.close();
   const visibility=await p.evaluate(()=>reedRelease.visibility);
   const hidden=visibility.some(v=>v[0]&&v[1]==='hidden');
   if(hidden){
    equal((await audio()).edges,0);await drawQuiescent(p);
    await expect('play');
   }else assert.ok((await audio()).edges>0);
   await p.locator('.rb-top>a').click();
   await p.waitForURL(base+'/index.html');await pause(120);
   const exit=await p.evaluate(()=>{const k='reed-release-qa-exit',v=sessionStorage.getItem(k);sessionStorage.removeItem(k);return JSON.parse(v);});
   assert.ok(exit,'no true pagehide delivered before Academy loaded');
   equal([exit.trusted,exit.edges,exit.raf,exit.retired],[true,0,0,true]);
   assert.equal(exit.starts,pre+(hidden?beforeExit.count:0));
   await p.goBack();await p.waitForURL(base+route);
   await p.waitForFunction(()=>document.querySelector('#rb-tick').options.length>0);
   const fresh=await audio();equal(fresh.edges,0);await drawQuiescent(p);
   if(!exit.persisted){equal(fresh.contexts,0);equal(fresh.starts.length,0);await editor(p,guide);}
   const freshPlay=await expect('play');exact(await audio(),freshPlay,plan);
   await press('stop');equal((await audio()).edges,0);
   const trusted=await p.evaluate(()=>reedRelease.clicks.filter(c=>c[0]==='rb-play').every(c=>c[1]));
   assert.equal(trusted,true);
   equal(observed,{err:[],foreign:[],media:[]});
   lifecycle.push({motion,scoreOscillators:first.count,races,visibility,hiddenOnlyObserved:hidden,exit,freshBackNoOldAudio:true});
   await p.context().close();
  }
  console.log(JSON.stringify({engine,version:browser.version(),runs,fc,lifecycle},null,2));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
