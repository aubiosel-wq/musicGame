'use strict';
// Native source and pressed-tone lifecycle (M196). Numeric JSON to stdout; no recording or file writes.
// Requires existing Playwright. QA_TREE sets alternate source/build root; QA_BROWSER and BROWSER_EXECUTABLE are optional.
const a=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),PW=require('playwright');
const {createServer}=require('node:http'),{once}=require('node:events'),{createHash}=require('node:crypto');
const E=process.env.QA_BROWSER||'chromium',root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..')),route='/release-keys.html';
a(['chromium','webkit'].includes(E),'Select QA_BROWSER=chromium or webkit.');
const limits=[652,652,956,526,526,526,956,526,526,526], H=[130.8127826502993,261.6255653005986];
const files=[route,...['model.js','audio.js','game.js','scene.js'].map(x=>'/src/release-keys-'+x),'/src/release-keys.css','/src/timing-calibration-model.js'];
function hook(){
 const Native=window.AudioContext;
 if(location.pathname!=='/release-keys.html'){
  window.otherContexts=0;
  if(Native)window.AudioContext=new Proxy(Native,{construct(K,b,T){window.otherContexts++;return Reflect.construct(K,b,T);}});
  return;
 }
 const Q=window.rkNative={contexts:[],osc:[],gates:[],keys:[],clicks:[],writes:[],trustedVis:[],edges:0,paints:0,latePaint:0,arm:false,away:false};
 let meter;
 const og=new WeakMap(),eg=new WeakMap(),gf=new WeakMap(),tf=new Set(),af=new Set();
 window.AudioContext=new Proxy(Native,{construct(K,b,T){const x=Reflect.construct(K,b,T);Q.contexts.push(x);return x;}});
 const b=BaseAudioContext.prototype,osc=b.createOscillator,gain=b.createGain,cn=AudioNode.prototype.connect,dn=AudioNode.prototype.disconnect;
 b.createOscillator=function(){
  const n=osc.apply(this,arguments);
  if(this instanceof Native){
   const data={start:null,during:null,kind:null,freq:[],stop:[],ended:false,gain:[],created:this.currentTime};
   og.set(n,data);
   const f=n.frequency.setValueAtTime.bind(n.frequency);
   n.frequency.setValueAtTime=(val,t)=>{data.freq.push([val,t]);return f(val,t);};
   n.addEventListener('ended',()=>data.ended=true,{once:true});
  }
  return n;
 };
 b.createGain=function(){
  const n=gain.apply(this,arguments);
  if(this instanceof Native){
   const trace=[];
   for(const key of ['setValueAtTime','linearRampToValueAtTime','cancelAndHoldAtTime','cancelScheduledValues']){
    if(typeof n.gain[key]!=='function')continue;const call=n.gain[key].bind(n.gain);
    n.gain[key]=(...values)=>{trace.push([key,...values]);return call(...values);};
   }
   gf.set(n,trace);
  }
  return n;
 };
 AudioNode.prototype.connect=function(target){
  const x=cn.apply(this,arguments);
  if(this.context instanceof Native){
   eg.set(this,(eg.get(this)||0)+1);Q.edges++;
   const data=og.get(this);if(data)data.gain=gf.get(target)||[];
   if(target===this.context.destination){
    // Passive parallel analyser. Original native destination is untouched and no sampled audio is written.
    meter=this.context.createAnalyser();meter.fftSize=2048;cn.call(this,meter);
   }
  }
  return x;
 };
 AudioNode.prototype.disconnect=function(...args){
  const x=dn.apply(this,args);if(!args.length&&eg.has(this)){Q.edges-=eg.get(this);eg.set(this,0);}return x;
 };
 const st=OscillatorNode.prototype.start,sp=OscillatorNode.prototype.stop;
 OscillatorNode.prototype.start=function(t){
  const r=st.apply(this,arguments),z=og.get(this);if(z){z.start=t;z.during=this.context.currentTime;z.kind=this.type;Q.osc.push(z);} return r;
 };
 OscillatorNode.prototype.stop=function(t){
  const r=sp.apply(this,arguments),z=og.get(this);if(z)z.stop.push({at:arguments.length?t:null,now:this.context.currentTime});return r;
 };
 const re=Native.prototype.resume;
 Native.prototype.resume=function(){
  const native=re.apply(this,arguments);if(!Q.arm)return native;
  return new Promise((y,n)=>{
   const gate={native,state:'waiting',deliver(){this.state='delivered';native.then(y,n);}};Q.gates.push(gate);
   native.then(()=>gate.state='native-ready',()=>gate.state='native-denied');
  });
 };
 const wait=window.setTimeout, clear=window.clearTimeout, raf=window.requestAnimationFrame,caf=window.cancelAnimationFrame;
 window.setTimeout=function(f,t,...b){if(typeof f!=='function')return wait(f,t,...b);const id=wait(function(){tf.delete(id);return f.apply(this,arguments);},t,...b);tf.add(id);return id;};
 window.clearTimeout=function(id){tf.delete(id);return clear(id);};
 window.requestAnimationFrame=function(f){const id=raf(t=>{af.delete(id);f(t);});af.add(id);return id;};
 window.cancelAnimationFrame=function(id){af.delete(id);return caf(id);};
 const dr=CanvasRenderingContext2D.prototype.setTransform;
 CanvasRenderingContext2D.prototype.setTransform=function(...args){if(this.canvas.id==='rk-canvas'){Q.paints++;Q.latePaint+=+(Q.away||document.hidden||this.canvas.hidden);}return dr.apply(this,args);};
 const ls=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){Q.writes.push(k);return ls.call(this,k,v);};
 const fields=id=>document.querySelector('#rk-'+id);
 Q.state=()=>({contexts:Q.contexts.length,edges:Q.edges,osc:Q.osc.length,live:Q.osc.filter(x=>!x.ended&&!x.stop.some(r=>r.at===null)).length,
  canceled:Q.osc.filter(x=>x.stop.some(r=>r.at===null)).length,t:Q.contexts[0]?.currentTime??0,fs:Q.contexts[0]?.sampleRate??null,
  raf:af.size,timers:tf.size,paints:Q.paints,latePaint:Q.latePaint,left:fields('lower-held')?.textContent,right:fields('upper-held')?.textContent,
  phase:fields('phase')?.textContent,outcome:fields('result')?.dataset.state??null,notice:fields('state')?.textContent,beat:fields('beat')?.textContent,
  startDisabled:fields('start')?.disabled,stopDisabled:fields('stop')?.disabled,gates:Q.gates.map(g=>g.state),keys:Q.keys,writes:Q.writes,
  mode:fields('key-mode')?.value,vis:[...Q.trustedVis]});
 Q.band=frequencies=>{
  if(!meter)return null;const x=new Float32Array(meter.fftSize),rate=Q.contexts[0].sampleRate;
  meter.getFloatTimeDomainData(x);
  return frequencies.map(f=>{let re=0,im=0,w=0;
   for(let j=0;j<x.length;j++){const gain=.5-.5*Math.cos(2*Math.PI*j/x.length), p=2*Math.PI*f*j/rate;w+=gain;re+=gain*x[j]*Math.cos(p);im+=gain*x[j]*Math.sin(p);}
   return 2*Math.hypot(re,im)/w;
  });
 };
 addEventListener('blur',e=>{if(e.isTrusted&&!Q.loss)Q.loss=Q.state();},true);
 document.addEventListener('visibilitychange',e=>{
  if(!e.isTrusted)return;Q.trustedVis.push(document.visibilityState);
  if(document.hidden){Q.loss??=Q.state();Q.away=true;}else Q.away=false;
 },true);
 addEventListener('pagehide',e=>{if(e.isTrusted){Q.loss??=Q.state();Q.away=true;}},true);
 addEventListener('pageshow',e=>{if(e.isTrusted){Q.away=false;Q.loss=null;}},true);
 for(const type of ['keydown','keyup'])document.addEventListener(type,e=>{if(['KeyA','KeyH'].includes(e.code))Q.keys.push([type,e.code,e.isTrusted]);},true);
}
(async()=>{
 const source=new Map(await Promise.all(files.map(async f=>[f,await fs.readFile(path.join(root,f))]))),receipts=[];
 const music={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.json':'application/json'};
 const s=createServer(async(q,r)=>{
  const u=new URL(q.url,'http://127.0.0.1').pathname,f=path.resolve(root,'.'+u);
  if(q.method==='POST'&&u==='/__m196_exit'){let x='';for await(const y of q)x+=y;if(x.length<24000)receipts.push(JSON.parse(x));return r.writeHead(204).end();}
  if(q.method!=='GET'||!f.startsWith(root+'/')||!music[path.extname(f)])return r.writeHead(404).end();
  try{const b=source.get(u)||await fs.readFile(f);return r.writeHead(200,{'content-type':music[path.extname(f)]}).end(b);}catch{return r.writeHead(404).end();}
 });
 s.listen(0,'127.0.0.1');await once(s,'listening');const host='http://127.0.0.1:'+s.address().port;let browser;
 try{
  const executablePath=process.env.BROWSER_EXECUTABLE||undefined;
  browser=await PW[E].launch(E==='chromium'?{executablePath,args:['--disable-dev-shm-usage'],ignoreDefaultArgs:['--disable-back-forward-cache']}:{executablePath});
  const audits=[];
  for(const mode of ['active','pending']){
   const c=await browser.newContext({viewport:{width:320,height:650},isMobile:E==='chromium',hasTouch:true,reducedMotion:'reduce'}),p=await c.newPage();
   const events={media:[],errors:[],offsite:[]};p.on('pageerror',e=>events.errors.push(e.message));p.on('request',r=>{if(/\.(wav|mp3|flac|ogg)(?:[?#]|$)/.test(r.url()))events.media.push(r.url());});
   p.setDefaultTimeout(10500);
   await p.route(/^https?:\/\//,r=>r.request().url().startsWith(host+'/')?r.continue():(events.offsite.push(r.request().url()),r.abort()));
   await p.addInitScript(hook);await p.goto(host+route);
   const rk=id=>p.locator('#rk-'+id), doKey=id=>rk(id).press('Enter'), snapshot=()=>p.evaluate(()=>rkNative.state()), tones=(from=0)=>p.evaluate(from=>rkNative.osc.slice(from),from);
   const quiet=()=>p.waitForFunction(()=>rkNative.state().raf===0&&!document.querySelector('#rk-start').disabled,null,{polling:26});
   const when=async (offset,t)=>p.waitForFunction(([offset,t])=>{
    const a=rkNative;return a.contexts[0]?.currentTime>a.osc[offset]?.start+t;
   },[offset,t],{polling:24});
   await quiet();const cold=await snapshot();a.equal(cold.contexts,0);a.equal(cold.edges,0);a.equal(cold.outcome,null);a.equal(cold.mode,'held');
   await doKey('start');await p.waitForFunction(()=>rkNative.osc.length===10,null,{polling:20});
   const first=await tones(), cutoff=first[0].start;
   for(const [i,t] of first.entries()){
    a.deepEqual(t.freq,[[limits[i],t.start]],'Start must schedule only neutral pulse frequencies, never teacher notes');
    a.equal(t.kind,'sine');a(Math.abs((t.start-cutoff)-i*.8)<1e-8);a(Math.abs(t.stop[0].at-t.start-.071)<1e-8);
    a.equal(t.gain.length,4);a(Math.abs(t.gain.at(-1)[2]-t.start-.067)<1e-8);
   }
   const lead={creation:cutoff-first[0].created,call:cutoff-first[0].during};
   // Live Web Audio can advance while JS constructs its first node; measure remaining lead, not arm computation time.
   a(lead.creation>.060&&lead.creation<.210,'first pulse must be queued in advance: '+JSON.stringify(lead));
   a(lead.call>.06&&lead.call<.21,'actual remaining time at native scheduling: '+JSON.stringify(lead));
   const neutral={...(await p.evaluate(()=>rkNative.state())),lead};
   a.equal(neutral.contexts,1);
   // A neutral pulse may finish before Playwright snapshots; assert exactly the actual live graph, including one reusable bus.
   a(neutral.live>=7&&neutral.live<=10,'unexpected native neutral score capacity at initial snapshot');
   a.equal(neutral.edges,1+2*neutral.live);a.equal(neutral.timers,1);a.equal(neutral.outcome,null);
   let handEvidence=null;
   if(mode==='active'){
    // Two genuine keydowns in the same turn from browser keyboard, after live count-in (not simulated app edges).
    await when(0,1.74);
    await p.keyboard.down('a');await p.keyboard.down('h');
    await p.waitForFunction(()=>rkNative.osc.length===12,null,{polling:19});
    const real=await tones(10);
    a.deepEqual(real.map(x=>x.kind),['sine','triangle']);
    real.forEach((x,i)=>a(Math.abs(x.freq[0][0]-H[i])<1e-8&&x.stop.length===0));
    a(real[1].start-real[0].start<.13);
    const bothHeld=await snapshot();a.match(bothHeld.left,/C3/);a.match(bothHeld.right,/C4/);a.equal(bothHeld.outcome,null);
    await when(11,.082);
    const mixed=await p.evaluate(H=>rkNative.band(H),H);a(mixed[0]>.025&&mixed[1]>.019,'both actual key frequencies simultaneously reach passive native monitor');
    await p.keyboard.up('h');
    const justReleased=await snapshot();a.match(justReleased.left,/C3/);a.match(justReleased.right,/没有按键/);
    const follows=await tones(10),L=follows[0],R=follows[1];a.equal(L.stop.length,0,'left waveform must not release with right');
    a.equal(R.stop.length,1);a(Math.abs(R.stop[0].at-R.stop[0].now-.04)<1e-8,'right release schedules bounded 40 ms stop');
    await p.waitForFunction(()=>rkNative.osc[11].ended&&rkNative.contexts[0].currentTime>rkNative.osc[11].stop[0].at+.065,null,{polling:24});
    const sustained=await p.evaluate(H=>rkNative.band(H),H);a(sustained[0]>.025&&sustained[1]<.002,'right loses audible energy while left stays held and audible');
    handEvidence={refCountIn:limits.slice(0,2),teacherNotesBeforeInputs:0,mixed,sustained,rightTail:R.stop[0].at-R.stop[0].now,leftContinues:!L.ended};
    await doKey('stop');await quiet();const manual=await snapshot();
    a.equal(manual.edges,1,'only reusable master bus connection can remain');a.equal(manual.live,0);a.equal(manual.timers,0);
    a.match(manual.left,/没有按键/);a.equal(manual.outcome,'unscored');a.match(manual.notice,/已停止/);
    await p.keyboard.up('a');a.equal((await snapshot()).osc,12,'a stale release does not enqueue any note');
    await doKey('start');await p.waitForFunction(()=>rkNative.osc.length===22,null,{polling:24});await when(12,.13);
    const second=await snapshot();a(second.live>0&&second.edges>1&&second.timers===1);a.equal(second.contexts,1);
   }else{
    await doKey('stop');await quiet();a.equal((await snapshot()).edges,1);
    await p.evaluate(async()=>{await rkNative.contexts[0].suspend();rkNative.arm=true;});
    await doKey('start');await p.waitForFunction(()=>rkNative.gates[0]?.state==='native-ready',null,{polling:24});
    const waiting=await snapshot();a.equal(waiting.osc,10);a.equal(waiting.edges,1);a.equal(waiting.timers,0);a.equal(waiting.raf,0);
   }
   const beforeAway=await snapshot();
   await p.evaluate(mode=>addEventListener('pagehide',e=>{
    if(!e.isTrusted)return;
    const q=rkNative, immediate=q.state(),send=extra=>navigator.sendBeacon('/__m196_exit',JSON.stringify({mode,actual:e.isTrusted,persisted:e.persisted,before:q.loss,immediate,after:q.state(),extra}));
    if(mode==='pending'){
     const g=q.gates[0];g.deliver();g.native.then(()=>queueMicrotask(()=>queueMicrotask(()=>send('actual-resume-settled-after-pagehide'))),()=>send('native-rejected'));
    }else send(null);
   },{once:true}),mode);
   await p.locator('.rk-bar a').first().click();await p.waitForURL('**/index.html');
   for(let i=0;i<140&&!receipts.some(x=>x.mode===mode);i++)await new Promise(r=>setTimeout(r,25));
   const exit=receipts.find(x=>x.mode===mode);a.ok(exit?.actual,'real pagehide not observed');
   a.equal(exit.after.edges,1,'inert reusable bus only; every actual player and click voice torn down');
   for(const z of ['live','timers','raf','latePaint'])a.equal(exit.after[z],0,z);
   a.equal(exit.after.outcome,'unscored');a.match(exit.after.left,/没有按键/);a.match(exit.after.right,/没有按键/);
   a.deepEqual(exit.after.writes,[]);a(exit.after.keys.every(x=>x[2]));
   if(mode==='active')a(exit.after.canceled>beforeAway.canceled&&beforeAway.edges>1);
   else{a.equal(exit.extra,'actual-resume-settled-after-pagehide');a.equal(exit.after.osc,beforeAway.osc);}
   a.equal(await p.evaluate(()=>otherContexts),0);
   await p.goBack();await p.waitForURL('**'+route);await quiet();await p.waitForTimeout(110);const back=await snapshot();
   a.equal(back.live,0);a.equal(back.timers,0);a.equal(back.raf,0);a.equal(back.stopDisabled,true);
   if(!exit.persisted){
    a.equal(back.contexts,0);a.equal(back.edges,0);a.equal(back.osc,0);a.equal(back.mode,'held');a.equal(back.outcome,null);
   }else await p.evaluate(()=>{rkNative.arm=false;});
   // A second explicit quiet start on the true returned page must not synthesize teacher, player, or metronome audio.
   await rk('muted').check();await doKey('start');
   await p.waitForFunction(()=>document.querySelector('#rk-phase').textContent==='预备',null,{polling:25});
   const silent=await snapshot();a.equal(silent.osc,back.osc);a.equal(silent.edges,back.edges);a.equal(silent.contexts,back.contexts);
   await doKey('stop');await quiet();a.equal((await snapshot()).timers,0);
   a.deepEqual(events,{media:[],errors:[],offsite:[]});audits.push({mode,cold,neutral,handEvidence,beforeAway,exit,back,silent,events});await c.close();
  }
  console.log(JSON.stringify({engine:E,version:browser.version(),viewport:[320,650],sha:Object.fromEntries([...source].map(([f,b])=>[f,createHash('sha256').update(b).digest('hex')])),audits},null,2));
 }finally{if(browser)await browser.close();s.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
