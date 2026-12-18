// Optional isolated entry boot: KEYBOARD_STATIC_QA=1 before registry wiring.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4291),base='http://127.0.0.1:'+port,url=base+'/keyboard-voicelab.html';
const server=process.env.KEYBOARD_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}assert.ok(ready,'keyboard lab route missing');
  const {SCORES,stemPlan,HZ,KEYS}=await import(pathToFileURL(resolve(root,'src/keyboard-voicelab-model.js')));
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:959},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await p.addInitScript(()=>{
   window.kvMidiRequests=[];window.kvPort=new EventTarget();Object.assign(kvPort,{id:'test-port',name:'Fake local input only',state:'connected'});
   window.kvMeter=[];window.kvMic=0;window.kvOutbound=0;
   const access=new EventTarget();access.inputs=new Map([[kvPort.id,kvPort]]);
   Object.defineProperty(access,'outputs',{get(){kvOutbound++;throw new Error('no output use');}});
   Object.defineProperty(navigator,'requestMIDIAccess',{value:async o=>{kvMidiRequests.push(o);return access;}});
   if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{kvMic++;return Promise.reject(new Error('unexpected mic'));};
   window.kvInject=(bytes,at)=>{const e=new Event('midimessage');Object.defineProperty(e,'data',{value:Uint8Array.from(bytes)});if(at!==undefined)Object.defineProperty(e,'timeStamp',{value:at});kvPort.dispatchEvent(e);};
   const AC=window.AudioContext;window.AudioContext=class extends AC{constructor(){super();window.kvContext=this;}};
   const hz=new WeakMap(),rows=new WeakMap(),set=AudioParam.prototype.setValueAtTime,start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
   AudioParam.prototype.setValueAtTime=function(v,t){hz.set(this,v);return set.call(this,v,t);};
   OscillatorNode.prototype.start=function(t){
    const x={t,hz:hz.get(this.frequency),s:this.type,wall:performance.now()+(t-kvContext.currentTime)*1000};rows.set(this,x);kvMeter.push(x);
    return start.call(this,t);
   };
   OscillatorNode.prototype.stop=function(t){const x=rows.get(this);if(x&&x.end===undefined)x.end=t;return stop.call(this,t);};
  });
  if(process.env.KEYBOARD_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="keyboard-voicelab.html"]').first().click();}
  const el=(page,id)=>page.locator('#kv-'+id),canvas=p.locator('#kv-canvas[data-kv-renderer=perspective]');await canvas.waitFor();
  assert.equal(await p.evaluate(()=>kvMidiRequests.length),0);assert.equal(await el(p,'transfer').isDisabled(),true);
  assert.equal(await p.locator('.kv-notation').count(),2);assert.ok(await p.locator('#kv-score-data li').count()>16);
  const widths=[];
  for(const w of [1440,950,720,390,320]){await p.setViewportSize({width:w,height:959});await p.waitForTimeout(40);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);}
  await p.setViewportSize({width:1440,height:959});await canvas.scrollIntoViewIfNeeded();await p.waitForTimeout(60);
  const pt=await p.evaluate(async()=>{
   const {keyboardProject,keyboardPoint}=await import('./src/keyboard-voicelab-scene.js'),q=document.querySelector('#kv-canvas').getBoundingClientRect(),P=keyboardProject(Math.round(q.width),Math.round(q.height));
   const [x,y]=keyboardPoint(P,'inner',0);return{x:q.x+x,y:q.y+y};
  });
  await p.mouse.move(pt.x,pt.y);await p.mouse.down();assert.equal(await p.locator('[data-pitch="52"]').getAttribute('data-down'),'true');
  await p.mouse.up();assert.equal(await p.locator('[data-pitch="52"]').getAttribute('data-down'),'false');
  await p.keyboard.down('j');await p.keyboard.down('d');
  for(const pitch of [60,52])assert.equal(await p.locator('[data-pitch="'+pitch+'"]').getAttribute('data-down'),'true');
  await p.keyboard.up('d');assert.equal(await p.locator('[data-pitch="60"]').getAttribute('data-down'),'true');await p.keyboard.up('j');
  await p.keyboard.down('j');await p.keyboard.down('Control');await p.keyboard.up('j');await p.keyboard.up('Control');
  assert.equal(await p.locator('[data-pitch="60"]').getAttribute('data-down'),'false');
  if(process.env.KEYBOARD_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-keyboard-desktop.png',fullPage:true});
  async function demo(voice){
   const q=stemPlan(SCORES.guide,voice);await el(p,'stem').selectOption(voice);await p.evaluate(()=>kvMeter=[]);await el(p,'demo').click();
   await p.waitForFunction(n=>kvMeter.length===n,q.events.length);
   const actual=await p.evaluate(()=>kvMeter),ref=actual[0].t-q.events[0].seconds;
   for(const [i,e]of q.events.entries()){near(actual[i].hz,HZ(e.pitch));near(actual[i].t-ref,e.seconds);near(actual[i].end-actual[i].t,e.duration);}
   await el(p,'stop').click();return actual.length;
  }
  const stem=[await demo('bass'),await demo('inner'),await demo('high')];
  await p.locator('.kv-midi summary').click();await el(p,'connect').click();
  assert.deepEqual(await p.evaluate(()=>kvMidiRequests),[{sysex:false,software:false}]);assert.equal(await el(p,'port').inputValue(),'');
  await p.evaluate(()=>kvInject([0x90,55,90]));assert.equal(await p.locator('[data-pitch="55"]').getAttribute('data-down'),'false');
  await el(p,'port').selectOption('test-port');await p.evaluate(()=>kvInject([0x90,55,90]));assert.equal(await p.locator('[data-pitch="55"]').getAttribute('data-down'),'true');
  await p.evaluate(()=>{kvInject([0xb0,64,127]);kvInject([0x90,55,0]);});assert.equal(await p.locator('[data-pitch="55"]').getAttribute('data-down'),'false');
  async function take(k,technique,badHold=false){
   const s=SCORES[k],q=60/s.bpm,list=stemPlan(s).events;
   await p.evaluate(()=>kvMeter=[]);await el(p,'start').click();await p.waitForFunction(()=>kvMeter.length>=10);
   const strikes=await p.evaluate(()=>kvMeter.slice(0,10));
   for(const [i,n]of strikes.entries()){near(n.t-strikes[0].t,i*q);assert.ok([540,770,990].includes(n.hz));}
   await p.evaluate(({events,q,technique,keys,badHold})=>{
    const zero=kvMeter[2].wall,n=[];
    for(const [i,e]of events.entries()){
     n.push({p:e.pitch,key:keys[e.pitch],t:e.at,down:true});
     n.push({p:e.pitch,key:keys[e.pitch],t:e.at+(badHold&&e.voice==='high'&&e.len===2?.48:e.len),down:false});
    }
    n.sort((a,b)=>a.t-b.t||(a.down?1:0)-(b.down?1:0));
    for(const d of n)setTimeout(()=>{
     const at=zero+d.t*q*1000+(d.down?12:0);
     if(technique==='midi')kvInject([d.down?0x92:0x82,d.p,d.down?90:0],at);
     else {const e=new KeyboardEvent(d.down?'keydown':'keyup',{key:d.key,bubbles:true});Object.defineProperty(e,'timeStamp',{value:at});window.dispatchEvent(e);}
    },Math.max(0,zero+d.t*q*1000-performance.now()+(d.down?12:0)));
   },{events:list,q,technique,keys:Object.fromEntries(Object.entries(KEYS).map(([k,v])=>[v,k])),badHold});
   await p.waitForFunction(()=>!!document.querySelector('#kv-verdict').dataset.state,{},{timeout:12500});
   await p.waitForFunction(()=>document.querySelector('#kv-start').disabled===false,{},{timeout:12500});
   const got=await el(p,'verdict').getAttribute('data-state');
   assert.equal(got,badHold?'retry':'pass',(await el(p,'results').textContent())+' / '+k+' '+badHold);
   if(badHold){
    const high=p.locator('[data-part=high]');assert.match(await high.textContent(),/起音 6\/6 · 时值 4\/6/);assert.match(await high.textContent(),/短按 2/);
    assert.equal(await p.locator('[data-part=inner]').getAttribute('data-state'),'pass');
   }
  }
  await take('guide','midi');
  await el(p,'disconnect').click();assert.equal(await p.evaluate(()=>kvOutbound+kvMic),0);
  await el(p,'transfer').click();
  await take('transfer','keys',true);
  await take('transfer','keys');
  const f=await b.newPage({viewport:{width:390,height:858},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined});});
  await f.goto(url);assert.ok(await el(f,'fallback').isVisible());
  const high=f.locator('[data-pitch="64"]'),inner=f.locator('[data-pitch="52"]');
  await high.focus();await f.keyboard.down('Space');assert.equal(await high.getAttribute('data-down'),'true');await f.keyboard.up('Space');
  await inner.scrollIntoViewIfNeeded();const bounds=await inner.boundingBox(),cdp=await f.context().newCDPSession(f);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2}]});
  assert.equal(await inner.getAttribute('data-down'),'true');await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await inner.getAttribute('data-down'),'false');
  if(process.env.KEYBOARD_SCREENSHOTS)await f.screenshot({path:'/tmp/musicgame-keyboard-fallback.png',fullPage:true});
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,projectedKey:true,simultaneousNativeKeys:true,modifiedKeyReleaseClearsHeld:true,actualAudibleStems:stem,syntheticMidiHeldGuide:true,transferCorrectOnsetsShortHoldsRejected:true,transferPassedWithDurations:true,oneExplicitReadOnlyMIDIRequest:true,hardwareClaim:false,nativeButtonTouchNoCanvas:true,micOrOutputAttempts:0,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
