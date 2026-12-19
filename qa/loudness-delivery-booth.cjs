// Loopback actual browser acceptance; input is the programme buffer, never microphone or device sound.
'use strict';
const A=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events'),PW=require('playwright');
const tree=path.resolve(process.env.QA_TREE||path.join(__dirname,'..')),engine=process.env.QA_BROWSER||'chromium';
const port=+(process.env.QA_PORT||5581),origin='http://127.0.0.1:'+port;
const room='loudness-delivery-booth',q=p=>k=>p.locator('#ldb-'+k);
const stopKey='fixture-ldb-buffer-cuts',startKey='fixture-ldb-buffer-starts';
const committed=(p,k)=>q(p)('rows').locator('[data-track="'+k+'"]');
const closeEnough=(a,b,t)=>A.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,`${a} vs ${b}`);

// Filled from independently audited FFmpeg receipts before freeze. No runtime app grade is the oracle.
const signed={
 guide:{a:{raw:-11.9,peak:-6,blocks:77,gain:-11.5,decision:'deliver'},
        b:{raw:-21.5,peak:-6,blocks:61,gain:-1.5,decision:'deliver'}},
 transfer:{a:{raw:-17.6,peak:-9,blocks:77,gain:-1.5,decision:'deliver'},
           b:{raw:-26.1,peak:-8,blocks:77,gain:7,decision:'rework'}},
};

async function boot(b,{w=1440,h=900,touch=false,deny=false,forced=false,viaAcademy=false}={}){
 const p=await b.newPage({viewport:{width:w,height:h},hasTouch:touch,forcedColors:forced?'active':'none',reducedMotion:'reduce',serviceWorkers:'block'});
 p.setDefaultTimeout(12000);
 const errors=[],remote=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.url().startsWith(origin+'/')&&r.status()>=400)errors.push('HTTP '+r.status());});
 await p.route('**/*',route=>{
  if(route.request().url().startsWith(origin+'/')&&route.request().method()==='GET')return route.continue();
  remote.push(route.request().method());return route.abort();
 });
 await p.addInitScript(({deny,stopKey,startKey})=>{
  const a=window.__ldbQA={contexts:0,starts:[],trusted:{touch:0,mouse:0,commit:0},mic:0,speech:0};
  const add=key=>sessionStorage.setItem(key,String(Number(sessionStorage.getItem(key)||0)+1));
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const C=window.AudioContext||window.webkitAudioContext;
  if(C){
   const Probe=class extends C{
    constructor(...x){super(...x);a.contexts++;}
    createBufferSource(){
     const node=super.createBufferSource(),start=node.start.bind(node),stop=node.stop.bind(node);
     node.start=(...x)=>{
      const y=node.buffer;
      if(!y)throw new Error('No actual AudioBuffer attached');
      a.starts.push({sampleRate:y.sampleRate,channels:y.numberOfChannels,length:y.length,
       offset:x[1]??0,span:x[2]??y.duration,pcm:[...Array(y.numberOfChannels)].map((_,n)=>Float32Array.from(y.getChannelData(n)))});
      add(startKey);return start(...x);
     };
     node.stop=(...x)=>{if(!x.length||x[0]==null||x[0]===0)add(stopKey);return stop(...x);};
     return node;
    }
   };
   if(window.AudioContext)window.AudioContext=Probe;else window.webkitAudioContext=Probe;
  }
  if(navigator.mediaDevices?.getUserMedia)navigator.mediaDevices.getUserMedia=()=>{
   a.mic++;return Promise.reject(new DOMException('Fixture forbids media capture','NotAllowedError'));
  };
  if(window.speechSynthesis?.speak)window.speechSynthesis.speak=()=>{a.speech++;};
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.target.id==='ldb-canvas'&&e.pointerType in a.trusted)a.trusted[e.pointerType]++;},true);
  document.addEventListener('click',e=>{if(e.isTrusted&&e.target.id==='ldb-commit')a.trusted.commit++;},true);
 },{deny,stopKey,startKey});
 if(viaAcademy){
  A.equal((await p.goto(origin+'/')).status(),200);
  await p.locator('.study-group a[href="./'+room+'.html"]').click();
  await p.waitForURL('**/'+room+'.html');
 }else A.equal((await p.goto(origin+'/'+room+'.html')).status(),200);
 const r=q(p);
 await r('rows').locator('[data-track]').last().waitFor({timeout:8500});
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
 A.ok(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
 A.equal(await r('canvas').isVisible(),!deny&&!forced);
 if(forced)A.ok(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches));
 return {p,r,finish(){A.deepEqual(errors,[]);A.deepEqual(remote,[]);}};
}
const minfo=p=>p.evaluate(()=>({contexts:window.__ldbQA.contexts,n:window.__ldbQA.starts.length,
  trusted:window.__ldbQA.trusted,mic:window.__ldbQA.mic,speech:window.__ldbQA.speech}));
const sess=(p,key)=>p.evaluate(key=>Number(sessionStorage.getItem(key)||0),key);
const maybeNum=(v)=>v==null||v===''?null:Number(v);
async function meters(p,name){
 const r=q(p)(name+'-meter');
 return {lufs:maybeNum(await r.getAttribute('data-lufs')),peak:maybeNum(await r.getAttribute('data-sample-peak')),
  gated:maybeNum(await r.getAttribute('data-gated'))};
}
async function edit(p,track,tool,value){
 const r=q(p);await r('track').selectOption(track);await r('tool').selectOption(tool);await r('value').selectOption(String(value));
}
async function commit(p,track,tool,value){
 await edit(p,track,tool,value);await q(p)('commit').press('Enter');
}
async function check(p,wanted){
 const r=q(p);await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),String(wanted));
}
async function start(p,control,{offset=0,span=8}={}){
 const before=(await minfo(p)).n;
 await q(p)(control).press('Enter');
 await p.waitForFunction(n=>window.__ldbQA.starts.length===n,before+1,{polling:25,timeout:6000});
 const captured=await p.evaluate(i=>{const {sampleRate,channels,length,offset,span}=window.__ldbQA.starts[i];return {sampleRate,channels,length,offset,span};},before);
 A.deepEqual(captured,{sampleRate:48000,channels:2,length:384000,offset,span});
 return before;
}
async function samePCM(p,i,j,db){
 const result=await p.evaluate(({i,j,db})=>{
  const a=window.__ldbQA.starts[i],b=window.__ldbQA.starts[j],k=10**(db/20);
  let e=0,min=1,max=0,activity=0,signature=null;
  for(let c=0;c<2;c++)for(let n=0;n<a.length;n++){
   const v=a.pcm[c][n],w=b.pcm[c][n];if(!Number.isFinite(v)||!Number.isFinite(w))throw Error('Nonfinite sample');
   const abs=Math.abs(v);min=Math.min(min,abs);max=Math.max(max,abs);
   if(abs>1e-5)activity++;
   const d=Math.abs(Math.fround(v*k)-w);if(d>e){e=d;signature={channel:c,frame:n};}
  }
  return {maxError:e,min,max,activity,signature};
 },{i,j,db});
 A.ok(result.activity>1000&&result.max>0&&result.min>=0,JSON.stringify(result));
 A.ok(result.maxError<=1.25e-7,JSON.stringify(result));
 return result;
}
async function compareDifferent(p,i,j){
 const v=await p.evaluate(({i,j})=>{
  const a=window.__ldbQA.starts[i],b=window.__ldbQA.starts[j];
  let ea=0,eb=0,pa=0,pb=0,d=0;
  for(let c=0;c<2;c++)for(let k=0;k<a.length;k++){
   const x=a.pcm[c][k],y=b.pcm[c][k];ea+=x*x;eb+=y*y;pa=Math.max(pa,Math.abs(x));pb=Math.max(pb,Math.abs(y));d=Math.max(d,Math.abs(x-y));
  }
  return {ea,eb,pa,pb,d};
 },{i,j});
 closeEnough(20*Math.log10(v.pa),20*Math.log10(v.pb),.03);
 A.ok(v.ea>0&&v.eb>0&&Math.abs(10*Math.log10(v.ea/v.eb))>1&&v.d>.1,JSON.stringify(v));
 return v;
}

async function assertSourceMeter(p,id,track){
 const r=q(p);await r('track').selectOption(track);
 const m=await meters(p,'source'),x=signed[id][track];
 closeEnough(m.lufs,x.raw,.08);closeEnough(m.peak,x.peak,.01);A.equal(m.gated,x.blocks);
 return m;
}
async function feedback(p,track,{target,headroom,decision}){
 const f=q(p)('feedback').locator('[data-track="'+track+'"]');
 A.equal(await f.getAttribute('data-target'),String(target));
 A.equal(await f.getAttribute('data-headroom'),String(headroom));
 A.equal(await f.getAttribute('data-decision-pass'),String(decision));
}
async function gradeGuide(p){
 for(const track of ['a','b']){
  await commit(p,track,'gain',-.5);await commit(p,track,'decision','deliver');
 }
 await check(p,false);
 for(const track of ['a','b'])await feedback(p,track,{target:false,headroom:true,decision:true});
 for(const track of ['a','b']){
  const x=signed.guide[track];await commit(p,track,'gain',x.gain);await commit(p,track,'decision',x.decision);
  const m=await meters(p,'draft');closeEnough(m.lufs,x.raw+x.gain,.09);closeEnough(m.peak,x.peak+x.gain,.01);
 }
 await check(p,true);
 A.ok(await q(p)('transfer').isEnabled());
}
async function exerciseTransfer(p,{sound=false}={}){
 const r=q(p);await r('transfer').press('Enter');
 A.ok((await r('brief').textContent()).includes('-19.00'));
 A.equal(await committed(p,'a').getAttribute('data-gain'),null);A.equal(await committed(p,'b').getAttribute('data-gain'),null);
 await assertSourceMeter(p,'transfer','a');await assertSourceMeter(p,'transfer','b');
 await commit(p,'a','gain',signed.transfer.a.gain);await commit(p,'a','decision','deliver');
 await commit(p,'b','decision','rework');await check(p,false); // accurate guess with no signed measurement is not evidence.
 await feedback(p,'b',{target:false,headroom:false,decision:true});
 await commit(p,'b','gain',4);await check(p,false); // sample-cap-safe but misses integrated target.
 await feedback(p,'b',{target:false,headroom:true,decision:true});
 await commit(p,'b','gain',signed.transfer.b.gain);await commit(p,'b','decision','deliver');await check(p,false);
 await feedback(p,'b',{target:true,headroom:false,decision:false});
 await commit(p,'b','decision','rework');await check(p,true);
 await feedback(p,'b',{target:true,headroom:false,decision:true});
 const accepted=await meters(p,'draft');closeEnough(accepted.lufs,-19.1,.08);closeEnough(accepted.peak,-1,.01);
 await edit(p,'b','gain',8);
 A.equal(await committed(p,'b').getAttribute('data-gain'),'7');
 A.deepEqual(await meters(p,'draft'),accepted);
 A.ok(await r('play-preview').isDisabled(),'digital veto of an unsafe pending preview');
 A.ok(await r('play-draft').isEnabled(),'unwritten value cannot block the separately safe committed programme');
 A.equal(await r('preview-meter').getAttribute('data-safe-to-play'),'false');
 closeEnough((await meters(p,'preview')).peak,0,.01);
 await check(p,true); // unsafe pending value cannot alter a committed result.
 await r('commit').press('Enter');
 A.ok(await r('play-draft').isDisabled()&&await r('play-preview').isDisabled());
 A.ok(await r('play-source').isEnabled(),'source remains independent');
 A.equal(await r('draft-meter').getAttribute('data-safe-to-play'),'false');
 closeEnough((await meters(p,'draft')).peak,0,.01);
 await check(p,false);await feedback(p,'b',{target:false,headroom:false,decision:true});
 await commit(p,'b','gain',7);await check(p,true);
 A.match(await r('result').textContent(),/不认证真峰、听感、平台或广播交付/);
 if(sound){
  // Short GUI proof used complete source PCM above; here exercise exact time-window interrupt on real Home.
  await r('window').selectOption('all');
  const input=await start(p,'play-draft'),before=await sess(p,stopKey),beforeStarts=await sess(p,startKey);
  A.ok(input>=0&&await r('stop').isEnabled());
  await p.locator('header.ldb-nav a[href="./index.html"]').click();
  await p.waitForURL(u=>u.pathname==='/index.html'||u.pathname==='/');
  A.ok(await sess(p,stopKey)>before,'the code must stop an actual native source when leaving the room');
  await p.goBack();await r('rows').locator('[data-track]').last().waitFor();
  A.equal(await sess(p,startKey),beforeStarts,'no automatic playback after Home/Back');
 }
 const m=await minfo(p);A.equal(m.mic,0);A.equal(m.speech,0);
 return {reworkRequiresInfeasibleTargetAndPeakEvidence:true,unsafeVetoDoesNotHideMetrics:true,previewNotSubmission:true,
  homeCutAndQuietBack:sound};
}

async function painted(p){
 const cv=q(p)('canvas');await cv.scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>{
  const c=document.getElementById('ldb-canvas'),r=c.getBoundingClientRect(),dpr=Math.min(devicePixelRatio,2);
  return !c.hidden&&r.bottom>0&&r.top<innerHeight&&c.width===Math.round(c.clientWidth*dpr)&&
   c.height===Math.round(c.clientHeight*dpr)&&c.getContext('2d')?.getImageData(0,0,1,1).data[3]===255;
 },null,{polling:25,timeout:8000});
}
async function realTouch(p,kind,value,{page=0,window='all'}={}){
 const position=()=>p.evaluate(async({kind,value,page,window})=>{
  const c=document.getElementById('ldb-canvas'),b=c.getBoundingClientRect();
  const [{getStudy,envelope},{projectLoudnessBooth}]=await Promise.all([
   import('/src/loudness-delivery-booth-model.js'),import('/src/loudness-delivery-booth-scene.js')]);
  const view={meta:getStudy('guide'),index:0,tool:'gain',pending:null,window,gain:null,sourceEnergy:envelope('guide',0),draftEnergy:[],
   metrics:{lufs:null,samplePeakDbfs:null}};
  const hit=projectLoudnessBooth(c.clientWidth,c.clientHeight,view,{page}).controls.find(x=>x.kind===kind&&x.value===value&&!x.rail);
  if(!hit)return null;
  const x=b.left+c.clientLeft+hit.x,y=b.top+c.clientTop+hit.y;
  return {x,y,w:hit.w,h:hit.h,hit:document.elementFromPoint(x,y)===c};
 },{kind,value,page,window});
 let point=await position();
 if(point&&!point.hit){await p.evaluate(y=>scrollBy(0,y-innerHeight*.72),point.y);point=await position();}
 A.ok(point?.hit&&point.w>=44&&point.h>=44,JSON.stringify(point));
 await p.touchscreen.tap(point.x,point.y);
}
async function desktop(b){
 const {p,r,finish}=await boot(b,{viaAcademy:true});
 try{
  A.equal((await minfo(p)).contexts,0);
  A.equal(await r('transfer').isDisabled(),true);
  A.equal(await r('play-draft').isDisabled(),true);
  const a=await assertSourceMeter(p,'guide','a');
  await painted(p);
  await r('canvas').focus();await r('canvas').press('1');await r('canvas').press('ArrowRight');await r('canvas').press('Enter');
  A.equal(await r('window').inputValue(),'2');
  A.deepEqual(await meters(p,'source'),a); // 2-second audio range does not recalculate an integrated meter.
  A.equal(await committed(p,'a').getAttribute('data-gain'),null);
  const ai=await start(p,'play-source',{offset:2,span:2});await r('stop').press('Enter');
  await r('window').selectOption('all');const af=await start(p,'play-source');await r('stop').press('Enter');
  await samePCM(p,ai,af,0);
  const bMeter=await assertSourceMeter(p,'guide','b');
  closeEnough(a.peak,bMeter.peak,.03);A.ok(a.lufs-bMeter.lufs>9);
  const bf=await start(p,'play-source');await r('stop').press('Enter');
  await compareDifferent(p,af,bf);
  await r('muted').check();
  const beforeMute=await sess(p,startKey);await r('play-source').press('Enter');
  A.equal(await sess(p,startKey),beforeMute);A.match(await r('audio').textContent(),/静音/);
  await r('muted').uncheck();
  await edit(p,'a','gain',signed.guide.a.gain);
  A.equal(await committed(p,'a').getAttribute('data-gain'),null);
  A.equal((await meters(p,'draft')).lufs,null);
  closeEnough((await meters(p,'preview')).lufs,-23.4,.1);
  A.deepEqual(await meters(p,'source'),a);
  await r('window').selectOption('6');const pre=await start(p,'play-preview',{offset:6,span:2});await r('stop').press('Enter');
  await samePCM(p,af,pre,signed.guide.a.gain);
  A.equal(await committed(p,'a').getAttribute('data-gain'),null);
  await r('commit').press('Enter');A.equal(await committed(p,'a').getAttribute('data-gain'),'-11.5');
  await r('window').selectOption('all');const saved=await start(p,'play-draft');await r('stop').press('Enter');
  await samePCM(p,pre,saved,0);
  const src=await start(p,'play-source');await r('stop').press('Enter');await samePCM(p,af,src,0);
  // A changed pending branch invalidates only a currently-playing preview,
  // never any separately playing unchanged source or the committed meter.
  const committedBefore=await meters(p,'draft');
  await edit(p,'a','gain',-11);
  const stale=await start(p,'play-preview');
  await samePCM(p,af,stale,-11);
  const previewCut=await sess(p,stopKey),previewCount=await sess(p,startKey);
  await r('value').selectOption('-10.5'); // only pending value changes; keep track/tool/window intact.
  A.ok(await sess(p,stopKey)>previewCut,'changing the pending gain must cancel the actual old preview');
  A.ok(await r('stop').isDisabled());A.equal(await sess(p,startKey),previewCount,'preview edit must not auto-play');
  A.deepEqual(await meters(p,'draft'),committedBefore);
  A.equal(await committed(p,'a').getAttribute('data-gain'),'-11.5');
  const stillOriginal=await start(p,'play-source');
  await samePCM(p,af,stillOriginal,0);
  const sourceCut=await sess(p,stopKey),sourceCount=await sess(p,startKey);
  await r('value').selectOption('-12');
  A.equal(await sess(p,stopKey),sourceCut,'pending edit must not cut a separately playing unchanged source');
  A.equal(await sess(p,startKey),sourceCount);A.ok(await r('stop').isEnabled());
  A.deepEqual(await meters(p,'draft'),committedBefore);
  await r('stop').press('Enter');
  await gradeGuide(p);
  const independent=await exerciseTransfer(p,{sound:true});
  finish();
  return {viaActualAcademy:true,realProjectedKeyboardWindow:true,originalBufferUnchanged:true,heldVsSparseActualBuffer:true,
   native48kStereoBuffer:true,truePeakNotMeasured:true,noAutoplay:true,mutedNoBuffer:true,stalePreviewCutsButSourceKeepsPlaying:true,
   ...independent};
 }finally{await p.close();}
}
async function compact(b){
 const {p,r,finish}=await boot(b,{w:320,h:568,touch:true});
 try{
  await painted(p);
  await realTouch(p,'window','6');A.equal(await r('window').inputValue(),'6');
  await r('canvas').focus();
  for(let i=0;i<3;i++)await r('canvas').press('PageDown');
  await realTouch(p,'value',-11.5,{page:3,window:'6'});
  A.equal(await r('value').inputValue(),'-11.5');
  A.equal(await committed(p,'a').getAttribute('data-gain'),null);
  A.match(await r('selection').textContent(),/未经写入/);
  await r('return-controls').tap();A.equal(await p.evaluate(()=>document.activeElement?.id),'ldb-controls');
  await p.keyboard.press('Tab');A.equal(await p.evaluate(()=>document.activeElement?.id),'ldb-track');
  await r('commit').scrollIntoViewIfNeeded();
  const hit=await r('commit').evaluate(e=>{const b=e.getBoundingClientRect();return [b.width,b.height,document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===e];});
  A.ok(hit[0]>=44&&hit[1]>=44&&hit[2]);await r('commit').tap();
  A.equal(await committed(p,'a').getAttribute('data-gain'),'-11.5');
  A.ok((await minfo(p)).trusted.touch>=2);A.ok((await minfo(p)).trusted.commit>=1);
  await gradeGuide(p);await exerciseTransfer(p);A.equal((await minfo(p)).contexts,0);
  finish();return {width:320,height:568,projectedTrustedTouch:true,returnFocusAndTab:true,writtenIndependentTransfer:true};
 }finally{await p.close();}
}
async function fallback(b,{forced=false}={}){
 const {p,r,finish}=await boot(b,{w:390,h:480,deny:!forced,forced});
 try{
  A.ok(await r('fallback').isVisible());A.ok(await r('canvas').isHidden());
  const m=await assertSourceMeter(p,'guide','a');
  await r('window').selectOption('4');A.deepEqual(await meters(p,'source'),m);
  await gradeGuide(p);await exerciseTransfer(p);
  A.equal((await minfo(p)).contexts,0);
  finish();return {width:390,height:480,nativeFallback:true,forced,writtenIndependentTransfer:true};
 }finally{await p.close();}
}
(async()=>{
 A.ok(['chromium','webkit'].includes(engine));
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});
 let browser;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('local server exited');})]);
  browser=await PW[engine].launch(engine==='chromium'&&process.env.BROWSER_EXECUTABLE?
   {executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}: {});
  const results=[await desktop(browser),await compact(browser),await fallback(browser)];
  if(engine==='chromium')results.push(await fallback(browser,{forced:true}));
  console.log(JSON.stringify({engine,version:browser.version(),results,physicalDeviceAcceptance:false,truePeakMeasured:false}));
 }finally{await browser?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
