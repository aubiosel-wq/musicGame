'use strict';
// Independent guide recording and authored practice proof in a native browser.
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path'),{readFileSync}=require('node:fs');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6531),root=process.env.QA_TREE||resolve(__dirname,'..');
const origin='http://127.0.0.1:'+port,route='/aria-prosody-studio.html',q=p=>id=>p.locator('#aps-'+id);
async function open(b,{width=1440,deny=false,corrupt=false}={}){
 const p=await b.newPage({viewport:{width,height:width===320?570:850},hasTouch:width<550,reducedMotion:'reduce',forcedColors:deny?'active':'none'});
 p.setDefaultTimeout(10000);
 const outside=[],errors=[],assets=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  const u=r.request().url();if(!u.startsWith(origin+'/')){outside.push(u);return r.abort();}
  if(u.endsWith('/aria-prosody-oneill-reference.mp3')){
   assets.push(u);
   if(corrupt){const body=readFileSync(resolve(root,'assets/aria-prosody-oneill-reference.mp3'));body[body.length-13]^=1;return r.fulfill({status:200,contentType:'audio/mpeg',body});}
  }
  return r.continue();
 });
 await p.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const d=window.__aps={contexts:0,buf:[],osc:[],touches:0};
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#aps-canvas'))d.touches++;},true);
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  class Probe extends C{
   constructor(...a){super(...a);d.contexts++;}
   createOscillator(){
    const o=super.createOscillator(),n={freq:[],stops:[]},st=o.start.bind(o),end=o.stop.bind(o),hz=o.frequency.setValueAtTime.bind(o.frequency);
    o.frequency.setValueAtTime=(f,t)=>{n.freq.push({f,t});return hz(f,t);};
    o.start=(t,...a)=>{n.at=t;d.osc.push(n);return st(t,...a);};
    o.stop=(t,...a)=>{n.stops.push(t??null);return end(t,...a);};return o;
   }
   createBufferSource(){
    const x=super.createBufferSource(),n={stops:[]},start=x.start.bind(x),stop=x.stop.bind(x);
    x.start=(t,...a)=>{n.at=t;n.span=x.buffer?.duration;n.channels=x.buffer?.numberOfChannels;n.playback=x.playbackRate.value;n.detune=x.detune.value;n.args=a;d.buf.push(n);return start(t,...a);};
    x.stop=(t,...a)=>{n.stops.push(t??null);return stop(t,...a);};return x;
   }
  }
  if(window.AudioContext)window.AudioContext=Probe;if(window.webkitAudioContext)window.webkitAudioContext=Probe;
 },deny);
 await p.goto(origin+route);await q(p)('guide').waitFor();
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 A.equal(await p.evaluate(()=>window.__aps.contexts),0);A.deepEqual(assets,[]);
 return {p,outside,errors,assets};
}
const tally=()=>({s:window.__aps.buf.length,o:window.__aps.osc.length});
async function listen(p,scope,finish=true){
 const r=q(p),n=await p.evaluate(tally),isReal=scope==='recording';
 await r('play-'+scope).press('Enter');
 await p.waitForFunction(n=>window.__aps.buf.length+window.__aps.osc.length>n.s+n.o,n,{polling:20,timeout:7000});
 const seen=await p.evaluate(n=>({buf:window.__aps.buf.slice(n.s),osc:window.__aps.osc.slice(n.o)}),n);
 if(finish)await p.waitForFunction(k=>document.querySelector('#aps-'+k).dataset.active==='false',isReal?'recording-status':'audio',{polling:20,timeout:14000});
 return seen;
}
async function set(p,field,value){
 const r=q(p);await r('field').selectOption(field);
 await r('value').selectOption(String(value));await r('commit').press('Enter');
}
const cases={
 guide:{fields:{'stress-syllable':'cre','stress-note':'n5','join-note':'n7',first:'mi',second:'al',mode:'continuous',split:60},
  join:[3450,3600],split:60,nextMidi:66},
 transfer:{fields:{'stress-syllable':'can','stress-note':'x1','join-note':'x2',first:'ta',second:'o',mode:'continuous',split:100},
  join:[210,525],split:100,nextMidi:64}
};
async function write(p,key){
 for(const [field,value]of Object.entries(cases[key].fields))await set(p,field,value);
}
async function expect(p,e){
 const r=q(p);await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),e,await r('result').innerText());
}
function voiceScope(x,key,duplicate){
 const c=cases[key],origin=Math.min(...x.osc.map(o=>o.at)),f=m=>440*Math.pow(2,(m-69)/12);
 A.equal(x.buf.length,0);
 const start=o=>(o.at-origin)*1000,fq=(o,m)=>Math.abs(o.freq[0].f-f(m))<.01,near=(a,b)=>Math.abs(a-b)<1.1;
 const primary=x.osc.filter(o=>near(start(o),c.join[0]));
 const reply=x.osc.filter(o=>near(start(o),c.join[0]+c.split));
 A.ok(primary.some(o=>fq(o,67)),'same written join note');
 A.equal(reply.length,duplicate?6:0,'real extra attack only for the signed foil');
 if(duplicate)A.ok(reply.some(o=>fq(o,67)),'false reattack remains same pitch, not a second note');
 A.ok(x.osc.some(o=>near(start(o),c.join[1])&&fq(o,c.nextMidi)),'subsequent fixed note never moves');
}
function rawRecording(x){
 A.equal(x.osc.length,0);A.equal(x.buf.length,1);
 const a=x.buf[0];A.ok(a.span>=8.47&&a.span<=8.66&&a.channels===2);
 A.equal(a.playback,1);A.equal(a.detune,0);A.ok(!a.args.length||a.args[0]===0);return a.span;
}
async function compare(p,scope){
 const r=q(p);
 await r('reference-contour').selectOption('same-relative-contour');
 await r('reference-scope').selectOption(scope);await r('write-reference').press('Enter');
}
async function conduct(b,opts){
 const {p,outside,errors,assets}=await open(b,opts),r=q(p);
 try{
  if(opts.deny)A.equal(await r('canvas').isVisible(),false);
  const report=[];
  for(const key of opts.deny?['guide']:['guide','transfer']){
   if(key==='transfer'){
    await r('transfer').press('Enter');
    A.equal(await r('recording').isVisible(),false,'this live sample does not voice the transfer text');
   }
   await write(p,key);await expect(p,'false');
   if(key==='guide'){
    if(!opts.deny){
     rawRecording(await listen(p,'recording',false));await r('recording-stop').press('Enter');
     A.equal(await r('recording-status').getAttribute('data-complete'),'false');
    }
    const x=await listen(p,'recording');rawRecording(x);
    A.equal(await r('recording-status').getAttribute('data-complete'),'true');
    A.equal(await r('play-proof').getAttribute('data-draft-complete'),'false','real performance is separate evidence');
    await compare(p,'not-vowel-boundaries');await expect(p,'false');
    A.equal(await r('result').getAttribute('data-reference'),'true');
    A.equal(await r('result').getAttribute('data-rehearsal'),'false');
   }
   if(!opts.deny){
    await set(p,'mode','reattack');
    voiceScope(await listen(p,'draft'),key,true);
    await expect(p,'false');
    await set(p,'mode','continuous');
    await expect(p,'false');
   }
   voiceScope(await listen(p,'draft'),key,false);
   if(key==='guide'&&!opts.deny){
    await compare(p,'confirms-mi-al');await expect(p,'false');
    A.equal(await r('result').getAttribute('data-reference'),'false');
    A.equal(await r('result').getAttribute('data-rehearsal'),'true');
    await compare(p,'not-vowel-boundaries');
    A.equal(await r('play-proof').getAttribute('data-draft-complete'),'true','reference answer edit does not change practice audio');
   }
   await expect(p,'true');
   report.push({key,voiceShapesSameClock:true,nativeFallback:!!opts.deny,standaloneRealReference:key==='guide'});
  }
  A.deepEqual(outside,[]);A.deepEqual(errors,[]);A.ok(assets.length>0);
  return report;
 }finally{await p.close();}
}
async function corrupt(b){
 const {p,errors,assets}=await open(b,{width:390,corrupt:true}),r=q(p);
 try{
  await r('play-recording').press('Enter');
  await p.waitForFunction(()=>document.querySelector('#aps-recording-status').textContent.includes('无法')||document.querySelector('#aps-recording-status').textContent.includes('失败'),null,{polling:20,timeout:8000});
  A.ok(assets.length>0);A.equal(await p.evaluate(()=>window.__aps.buf.length),0);
  A.equal(await r('recording-status').getAttribute('data-complete'),'false');
  A.deepEqual(errors,[]);
 }finally{await p.close();}
}
async function spatial(b){
 const {p,outside,errors,assets}=await open(b,{width:390}),r=q(p),c=r('canvas');
 try{
  await r('field').selectOption('join-note');
  await c.scrollIntoViewIfNeeded();
  const locate=()=>c.evaluate(async canvas=>{
   const {getStudy}=await import('/src/aria-prosody-studio-model.js');
   const {projectAriaProsodyStudio}=await import('/src/aria-prosody-studio-scene.js');
   const s=getStudy('guide'),v={study:s,noteBank:Number(document.querySelector('#aps-note-bank').value)};
   const t=projectAriaProsodyStudio(canvas.clientWidth,canvas.clientHeight,v).targets.find(a=>a.kind==='note'&&a.value==='n3');
   const a=canvas.getBoundingClientRect(),x=a.left+canvas.clientLeft+t.x,y=a.top+canvas.clientTop+t.y;
   return {x,y,w:t.w,h:t.h,visible:document.elementFromPoint(x,y)===canvas};
  });
  let x=await locate();if(!x.visible){await p.evaluate(y=>scrollBy(0,y-innerHeight*.59),x.y);x=await locate();}
  A.ok(x.visible&&x.w>=44&&x.h>=44,JSON.stringify(x));await p.touchscreen.tap(x.x,x.y);
  A.equal(await r('note').inputValue(),'n3');A.equal(await r('value').inputValue(),'n3');
  await c.press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'aps-commit');
  await r('commit').press('Enter');A.equal(await p.locator('#aps-draft [data-field="join-note"]').getAttribute('data-value'),'n3');
  A.equal(await p.evaluate(()=>window.__aps.touches),1);A.equal(await p.evaluate(()=>window.__aps.contexts),0);
  A.deepEqual(outside,[]);A.deepEqual(assets,[]);A.deepEqual(errors,[]);
 }finally{await p.close();}
}
async function run(){
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let b;
 try{
  A.ok(await Promise.race([once(s.stdout,'data').then(([x])=>String(x).includes(origin)),once(s,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  await spatial(b);
  const [main,fallback]=[await conduct(b,{width:1440}),await conduct(b,{width:320,deny:true})];await corrupt(b);
  console.log(JSON.stringify({engine,version:b.version(),main,fallback,trustedTouch:true,corruptSameLengthBlocked:true,physicalDeviceAcceptance:false}));
 }finally{if(b)await b.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
