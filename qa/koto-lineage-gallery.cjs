'use strict';
// Actual trusted stage actions and native audible role markers, not archive playback.
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6491),root=process.env.QA_TREE||resolve(__dirname,'..');
const origin='http://127.0.0.1:'+port,route='/koto-lineage-gallery.html',q=p=>id=>p.locator('#klg-'+id);
async function open(browser,{width=1440,deny=false}={}){
 const p=await browser.newPage({viewport:{width,height:width===320?570:850},hasTouch:width<550,reducedMotion:'reduce',forcedColors:deny?'active':'none'});
 p.setDefaultTimeout(10000);const external=[],errors=[],assetAudio=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  const u=r.request().url();if(!u.startsWith(origin+'/')){external.push(u);return r.abort();}
  if(/\.(mp3|ogg|flac|wav)(?:\?|$)/i.test(u))assetAudio.push(u);
  return r.continue();
 });
 await p.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const t=window.__kotoLineage={contexts:0,buffer:[],osc:[],touches:0};
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#klg-canvas'))t.touches++;},true);
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  function signed(n,list){
   const st=n.start.bind(n),off=n.stop.bind(n),s={starts:[],stops:[]};
   n.start=(time,...args)=>{
    s.starts.push(time);s.hz=n.frequency?.value??null;
    if(n.buffer){
     s.duration=n.buffer.duration;const data=n.buffer.getChannelData(0);
     s.points=Array.from({length:16},(_,i)=>data[Math.min(data.length-1,Math.floor((i+3)*n.buffer.sampleRate*.00231))]);
    }
    list.push(s);return st(time,...args);
   };
   n.stop=(time,...args)=>{s.stops.push(time??null);return off(time,...args);};return n;
  }
  class Probe extends C{
   constructor(...a){super(...a);t.contexts++;}
   createBufferSource(){return signed(super.createBufferSource(),t.buffer);}
   createOscillator(){return signed(super.createOscillator(),t.osc);}
  }
  if(window.AudioContext)window.AudioContext=Probe;if(window.webkitAudioContext)window.webkitAudioContext=Probe;
 },deny);
 await p.goto(origin+route);await q(p)('guide').waitFor({state:'visible'});
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 A.equal(await p.evaluate(()=>window.__kotoLineage.contexts),0);
 return {p,external,errors,assetAudio};
}
const counts=()=>({buf:window.__kotoLineage.buffer.length,osc:window.__kotoLineage.osc.length});
async function play(p,board,wait=true){
 const r=q(p),n=await p.evaluate(counts);await r('play-'+board).press('Enter');
 await p.waitForFunction(n=>window.__kotoLineage.buffer.length+window.__kotoLineage.osc.length>n.buf+n.osc,n,{polling:20,timeout:6000});
 const graph=await p.evaluate(n=>({buffer:window.__kotoLineage.buffer.slice(n.buf),osc:window.__kotoLineage.osc.slice(n.osc)}),n);
 if(wait)await p.waitForFunction(()=>document.querySelector('#klg-audio').dataset.active==='false',null,{polling:20,timeout:8000});
 return graph;
}
const fields=['item','zone','workCredit','kotoCredit','partnerCredit','editorCredit','instrument','publication','coverage'];
const solved={
 guide:{a:['g-1319027','record','miyagi-composer','miyagi','yoshida','none','shakuhachi','1930-12','side-one'],
  b:['g-1333952','record','miyagi-composer','miyagi','chemet','chemet','violin','1932','side-two'],
  c:['1929','credited-composer','not-established','catalogued-items-only']},
 transfer:{a:['t-000000543481','score','yatsuhashi-tune','none','none','wakahara','none','1913','one-edition'],
  b:['t-024395963','record','yatsuhashi-catalogue-composer','miyagi','none','none','none','19--','one-disc'],
  c:['unknown','attributed-unresolved','not-established','catalogued-items-only']}
};
async function set(p,board,field,value){
 const r=q(p);await r('board').selectOption(board);
 if(field==='item'){await r('item').selectOption(value);await r('write-item').press('Enter');}
 else {await r('role').selectOption(field);await r('actor').selectOption(value);await r('commit').press('Enter');}
}
async function setup(p,key,{swapped=false}={}){
 const x=solved[key];for(const b of ['a','b'])for(const [i,f] of fields.entries()){
  const v=swapped&&f==='item'?x[b==='a'?'b':'a'][i]:x[b][i];await set(p,b,f,v);
 }
}
async function claim(p,values){
 const r=q(p);for(const [i,kind] of ['workDate','origin','session','scope'].entries())await r(kind).selectOption(values[i]);
 await r('write-claim').press('Enter');
}
async function expect(p,e){
 const r=q(p);await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),e,await r('result').innerText());
}
function attacks(graph,key){
 const times=key==='guide'?[0,160,320,480,640,800,960,1120]:[0,320,640,960,1280,1600];
 A.equal(graph.osc.length,0);
 A.equal(graph.buffer.length,times.length);
 const ordered=graph.buffer.slice().sort((x,y)=>x.starts[0]-y.starts[0]),zero=ordered[0].starts[0];
 ordered.forEach((n,i)=>A.ok(Math.abs(1000*(n.starts[0]-zero)-times[i])<1.2,JSON.stringify(ordered.map(x=>x.starts[0]-zero))));
 return ordered.map(n=>n.points);
}
async function conduct(browser,opts){
 const {p,errors,external,assetAudio}=await open(browser,opts),r=q(p);
 try{
  if(opts.deny)A.equal(await r('canvas').isVisible(),false);
  const report=[];
  for(const key of opts.deny?['guide']:['guide','transfer']){
   if(key==='transfer')await r('transfer').press('Enter');
   const x=solved[key],swapped=opts.deny!==true;
   await setup(p,key,{swapped});await claim(p,x.c);
   await expect(p,'false');
   const g0=attacks(await play(p,'a'),key),g1=attacks(await play(p,'b'),key);
   if(swapped){
    await expect(p,'false');
    A.match(await r('feedback').innerText(),/档号对应用途/);
    await set(p,'a','item',x.a[0]);await set(p,'b','item',x.b[0]);
    A.equal(await r('play-proof').getAttribute('data-a-complete'),'false');
    A.equal(await r('play-proof').getAttribute('data-b-complete'),'false');
    if(key==='guide'){
     const active=await play(p,'a',false);A.equal(active.buffer.length,8);
     await r('guide').press('Enter');A.equal(await r('audio').getAttribute('data-active'),'true');
     await r('stop').press('Enter');
     A.equal(await r('play-proof').getAttribute('data-a-complete'),'false');
    }
    const afterA=attacks(await play(p,'a'),key),afterB=attacks(await play(p,'b'),key);
    A.deepEqual(afterA,g0,'wrong exact catalog identity is not distinguishable by playing the same role surface');
    A.deepEqual(afterB,g1);
   }
   if(key==='guide'){
    A.deepEqual(g0.filter((_,i)=>i%2===0),g1.filter((_,i)=>i%2===0),'four koto buffers same across exhibits');
    A.notDeepEqual(g0.filter((_,i)=>i%2===1),g1.filter((_,i)=>i%2===1),'real companion sound changes');
   }else{
    A.notDeepEqual(g0,g1,'neutral six-cue shelf and claimed koto role differ');
    await claim(p,['1913','attributed-unresolved','not-established','catalogued-items-only']);await expect(p,'false');
    await claim(p,['unknown','attributed-unresolved','not-established','all-traditions']);await expect(p,'false');
    await claim(p,x.c);
   }
   await expect(p,'true');
   report.push({key,matchedSource:true,modelOnly:true,realBufferSourceCount:[g0.length,g1.length],nativeFallback:!!opts.deny});
  }
  A.deepEqual(assetAudio,[]);A.deepEqual(external,[]);A.deepEqual(errors,[]);
  return report;
 }finally{await p.close();}
}
async function spatial(browser){
 const {p,errors,external}=await open(browser,{width:390}),r=q(p),c=r('canvas');
 async function tap(kind,value){
  await c.scrollIntoViewIfNeeded();
  const locate=()=>c.evaluate(async(canvas,{kind,value})=>{
   const {getStudy}=await import('/src/koto-lineage-gallery-model.js');
   const {projectKotoLineageGallery}=await import('/src/koto-lineage-gallery-scene.js');
   const view=projectKotoLineageGallery(canvas.clientWidth,canvas.clientHeight,{study:getStudy('guide'),seatBank:Number(document.querySelector('#klg-seat-bank').value)});
   const t=view.targets.find(t=>t.kind===kind&&t.value===value),a=canvas.getBoundingClientRect();
   if(!t)throw Error('missing target '+kind+':'+value);
   const x=a.left+canvas.clientLeft+t.x,y=a.top+canvas.clientTop+t.y;return {x,y,w:t.w,h:t.h,visible:document.elementFromPoint(x,y)===canvas};
  },{kind,value});
  let box=await locate();if(!box.visible){await p.evaluate(y=>window.scrollBy(0,y-innerHeight*.60),box.y);box=await locate();}
  A.ok(box.visible&&box.w>=44&&box.h>=44,JSON.stringify(box));await p.touchscreen.tap(box.x,box.y);
 }
 try{
  await tap('board','b');A.equal(await r('board').inputValue(),'b');
  await tap('item','g-1333952');A.equal(await r('item').inputValue(),'g-1333952');
  await c.press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'klg-write-item');
  await r('write-item').press('Enter');
  const desk=p.locator('#klg-drafts [data-board="b"]');
  A.equal(await desk.getAttribute('data-item'),'g-1333952');
  await r('seat-bank').selectOption('1');
  await tap('field','instrument');A.equal(await r('role').inputValue(),'instrument');
  await c.press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'klg-actor','a focused label seat returns to its own native value input');
  await r('actor').selectOption('violin');await c.press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'klg-commit','an authored choice focuses the matching commit');
  await r('commit').press('Enter');
  A.equal(await desk.getAttribute('data-instrument'),'violin');
  A.equal(await p.evaluate(()=>window.__kotoLineage.touches),3);
  A.equal(await p.evaluate(()=>window.__kotoLineage.contexts),0);
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
 }finally{await p.close();}
}
async function run(){
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let b;
 try{
  A.ok(await Promise.race([once(s.stdout,'data').then(([x])=>String(x).includes(origin)),once(s,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  await spatial(b);
  const [main,fallback]=[await conduct(b,{width:1440}),await conduct(b,{width:320,deny:true})];
  console.log(JSON.stringify({engine,version:b.version(),main,fallback,trustedProjectedInputs:3,thirdPartyAudio:false,physicalDeviceAcceptance:false}));
 }finally{if(b)await b.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
