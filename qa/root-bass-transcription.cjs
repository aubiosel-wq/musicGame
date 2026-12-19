'use strict';
// Product evidence: actual trusted browser button and canvas actions, not just a model pass.
const assert=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
const pw=require('playwright'),tree=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const engine=process.env.QA_BROWSER||'chromium',binary=process.env.BROWSER_EXECUTABLE||undefined;
const port=Number(process.env.QA_PORT||5208),base='http://127.0.0.1:'+port;
const q=p=>k=>p.locator('#rbt-'+k);
const figures={
 guide:{a:[[55,55,57,48],[60,67,65,53]],b:[[43,43,45,60],[48,55,53,65]],spell:[['G','G','A','C'],['C','G','F','F']]},
 transfer:{a:[[50,46,57,57],[55,67,62,57]],b:[[62,58,45,45],[67,55,50,69]],spell:[['D','B♭','A','A'],['G','G','D','A']]}
};
const NAV='qa-m207-scoped-cancel-receipt';
async function boot(p,fallback){
 await p.addInitScript(({fallback,NAV})=>{
  if(fallback)HTMLCanvasElement.prototype.getContext=()=>null;
  const C=window.AudioContext||window.webkitAudioContext;
  const logged={contexts:0,nativeStarts:0,cancels:0,trusted:{},nativeAvailable:!!C};
  Object.defineProperty(window,'testM207AudioLifecycle',{value:logged});
  if(C){
   const Actual=class extends C{
    constructor(...args){super(...args);logged.contexts++;}
    createOscillator(){
     const o=super.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o);
     o.start=(...args)=>{logged.nativeStarts++;return start(...args);};
     o.stop=(...args)=>{
      if(!args.length){
       logged.cancels++;
       const n=Number(sessionStorage.getItem(NAV)||0);
       sessionStorage.setItem(NAV,String(n+1));
      }
      return stop(...args);
     };return o;
    }
   };
   if(window.AudioContext)window.AudioContext=Actual;else window.webkitAudioContext=Actual;
  }
  for(const type of ['click','pointerdown'])document.addEventListener(type,e=>{
   const key=e.target.closest?.('button,canvas,a')?.id;
   if(key&&e.isTrusted)logged.trusted[key]=(logged.trusted[key]||0)+1;
  },true);
 },{fallback,NAV});
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 assert.equal((await p.goto(base+'/root-bass-transcription.html')).status(),200);
 await q(p)('slot').locator('option').nth(3).waitFor({state:'attached'});
 return ()=>{assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);};
}
async function pin(p,slot,role,midi,spelling){
 const r=q(p);
 await r('tool').selectOption('pins');await r('role').selectOption(role);await r('slot').selectOption(String(slot));
 await r('pitch').selectOption(String(midi));await r('spelling').selectOption(spelling);
 await r('commit').press('Enter');
}
async function relation(p,pair,role,value){
 const r=q(p);
 await r('tool').selectOption('relations');await r('role').selectOption(role);await r('pair').selectOption(String(pair));
 await r('relation').selectOption(value);await r('commit').press('Enter');
}
async function write(p,group,take){
 const {spell,[take]:[bass,root]}=figures[group];
 for(const [i,midi] of bass.entries())await pin(p,i,'bass',midi,spell[0][i]);
 for(const [i,midi] of root.entries())await pin(p,i,'root',midi,spell[1][i]);
 for(const k of ['bass','root']){
  const held=(group==='guide')===(k==='bass');
  await relation(p,0,k,held?'same':'moves');await relation(p,1,k,held?'moves':'same');
 }
}
async function check(p,expected){
 const r=q(p);
 await r('check').press('Enter');const lines=await r('errors').innerText();
 assert.equal(await r('result').getAttribute('data-pass'),String(expected),lines);
 return (await r('result').innerText())+' '+lines;
}
async function evidenceBlocked(p){
 assert.match(await check(p,false),/核对前请完整播放/);
 assert.equal(await q(p)('errors').textContent(),'','no per-answer leak before evidence');
}
async function measure(p){return p.evaluate(()=>structuredClone(window.testM207AudioLifecycle));}
async function play(p,b,expectedNativeStarts,end=true){
 const r=q(p),before=await measure(p);
 await r('play-'+b).press('Enter');
 await p.waitForFunction(()=>document.getElementById('rbt-audio').textContent.includes('正在试听'),{},{timeout:4500});
 const active=await measure(p);
 assert.equal(active.nativeStarts-before.nativeStarts,expectedNativeStarts,'trusted play produced the expected actual oscillator graph');
 assert.ok(active.trusted['rbt-play-'+b]>0,'audio came from trusted activation');
 if(end)await p.waitForFunction(()=>document.getElementById('rbt-audio').textContent.includes('播放结束'),{},{timeout:8500});
 return active;
}
async function projectedPair(p){
 const r=q(p),cv=r('canvas');
 await r('tool').selectOption('relations');await cv.scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.getElementById('rbt-canvas').width>250);
 const project=target=>p.evaluate(async ({area,kind,value})=>{
  const cv=document.getElementById('rbt-canvas'),box=cv.getBoundingClientRect();
  const {publicMeta,newDraft}=await import('/src/root-bass-transcription-model.js');
  const {projectRootBass}=await import('/src/root-bass-transcription-scene.js');
  const cfg={meta:publicMeta('guide'),draft:newDraft('guide','a'),tool:'relations',
   selection:{slot:0,role:'bass',pair:Number(document.getElementById('rbt-pair').value)}};
  const projection=projectRootBass(cv.clientWidth,cv.clientHeight,cfg,{area,page:0});
  const x=projection.controls.find(v=>v.kind===kind&&(kind==='area'?v.area:kind==='pair'?v.pair:v.relation)===value);
  return x&&{x:box.x+cv.clientLeft+x.x,y:box.y+cv.clientTop+x.y};
 },target);
 for(const t of [{area:'context',kind:'pair',value:1},{area:'context',kind:'area',value:'choice'},{area:'choice',kind:'relation',value:'moves'}]){
  let pt=await project(t);assert.ok(pt,JSON.stringify(t));
  if(!await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id==='rbt-canvas',pt)){
   await p.evaluate(({y})=>window.scrollBy(0,y-innerHeight*.72),pt);pt=await project(t);
  }
  assert.ok(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id==='rbt-canvas',pt),JSON.stringify(pt));
  await p.mouse.click(pt.x,pt.y);
 }
 assert.equal(await r('pair').inputValue(),'1');assert.equal(await r('relation').inputValue(),'moves');
 assert.match(await r('rows').locator('[data-pair="1"]').innerText(),/低音 未选/);
 assert.match(await r('selection').innerText(),/未写入/);
 assert.ok((await measure(p)).trusted['rbt-canvas']>=3,'projected actions were trusted pointer events');
 await r('tool').selectOption('pins');
}
async function run(p,fallback){
 const r=q(p),clean=await boot(p,fallback);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.equal(await r('fallback').isVisible(),fallback);assert.equal(await r('canvas').isVisible(),!fallback);
 assert.equal(await r('score').locator('svg').count(),1);
 assert.ok(await r('transfer').isDisabled());assert.ok(await r('notation-panel').isHidden());assert.equal(await r('notation-data').textContent(),'');
 const initial=await measure(p);assert.equal(initial.contexts,0);assert.equal(initial.nativeStarts,0);
 if(!fallback)await projectedPair(p);
 await r('pitch').selectOption('55');await r('spelling').selectOption('G');
 assert.match(await r('selection').innerText(),/未写入/);assert.equal(await r('rows').locator('[data-bass]').count(),0);
 await r('commit').press('Enter');assert.equal(await r('rows').locator('[data-bass]').count(),1);
 await write(p,'guide','a');await evidenceBlocked(p);
 const wrote=await measure(p);assert.equal(wrote.contexts,0);assert.equal(wrote.nativeStarts,0,'no canvas/write/check autoplay');
 if(fallback){
  await r('muted').check();await r('notation-toggle').press('Enter');
  assert.ok(await r('notation-panel').isVisible());
  assert.match(await r('notation-data').textContent(),/G3 \/ C4 \/ E4/);
  assert.doesNotMatch(await r('notation-data').textContent(),/根音|转位|不变|变化/);
  await r('notation-toggle').press('Enter');assert.equal(await r('notation-data').textContent(),'');
  assert.match(await check(p,true),/记谱路径/);
 }else{
  await r('tool').selectOption('pins');await r('audition-scope').selectOption('slot');await r('slot').selectOption('0');
  await play(p,'source',9);assert.match(await r('audio').innerText(),/第 1 个位置/);await evidenceBlocked(p);
  await r('tool').selectOption('relations');assert.equal(await r('audition-scope').inputValue(),'all');
  await play(p,'tone',3);assert.match(await r('audio').innerText(),/C4/);
  const started=await play(p,'source',36,false);await r('stop').press('Enter');
  assert.ok(await r('stop').isDisabled());assert.ok((await measure(p)).cancels>started.cancels,'stop cancelled actual scheduled voices');
  await r('part').selectOption('all');await play(p,'draft',24);
  await evidenceBlocked(p); // a canceled original is not evidence, even with complete own draft.
  await play(p,'source',36);
  // An audible edit invalidates the former full draft evidence.
  await pin(p,0,'root',48,'C');
  await r('part').selectOption('bass');await play(p,'draft',12);await evidenceBlocked(p);
  await r('part').selectOption('all');await play(p,'draft',24);assert.match(await check(p,true),/都已播放/);
  assert.equal(await r('notation-data').textContent(),'');
 }
 await r('take').selectOption('b');assert.ok(await r('transfer').isDisabled());
 assert.equal(await r('rows').locator('[data-bass]').count(),0);assert.equal(await r('notation-data').textContent(),'');
 await write(p,'guide','b');await evidenceBlocked(p);
 await r('notation-toggle').press('Enter');await check(p,true);
 assert.ok(await r('transfer').isEnabled(),'both guides required for transfer');
 await r('transfer').press('Enter');assert.match(await r('brief').innerText(),/D4/);
 assert.equal(await r('notation-data').textContent(),'');
 await write(p,'transfer','a');await evidenceBlocked(p);await r('notation-toggle').press('Enter');
 assert.match(await r('notation-data').textContent(),/B♭3/);assert.match(await r('notation-data').textContent(),/C♯4/);
 await pin(p,1,'bass',46,'A♯');let msg=await check(p,false);assert.match(msg,/书写名称需/);
 await pin(p,1,'bass',58,'B♭');msg=await check(p,false);assert.match(msg,/音级符合，八度需/);
 await pin(p,1,'bass',46,'B♭');await pin(p,0,'root',50,'D');
 msg=await check(p,false);assert.match(msg,/第 1 个位置 · 低音音高符合 · 根音音级需核对/);
 await pin(p,0,'root',55,'G');await check(p,true);
 await r('take').selectOption('b');assert.equal(await r('rows').locator('[data-bass]').count(),0);
 assert.equal(await r('notation-data').textContent(),'');
 if(!fallback){
  const started=await play(p,'source',36,false);await r('take').selectOption('a');
  assert.ok(await r('stop').isDisabled());assert.match(await r('audio').innerText(),/不自动播放/);
  const after=await measure(p);assert.ok(after.cancels>started.cancels);assert.equal(after.nativeStarts,started.nativeStarts);
  await play(p,'source',36,false);
  const beforeNav=await p.evaluate(NAV=>Number(sessionStorage.getItem(NAV)||0),NAV);
  await p.locator('a[href="./index.html"]').first().click();await p.waitForURL(/index.html/);
  const duringNav=await p.evaluate(NAV=>Number(sessionStorage.getItem(NAV)||0),NAV);
  assert.ok(duringNav>beforeNav,'real Home navigation stopped the actual outgoing oscillator graph');
  await p.goBack();await p.waitForURL(/root-bass-transcription.html/);assert.ok(await r('stop').isDisabled());
  assert.doesNotMatch(await r('audio').innerText(),/正在试听/);
  assert.equal(await p.evaluate(NAV=>Number(sessionStorage.getItem(NAV)||0),NAV),duringNav,'Back does not launch and cancel another graph');
 }
 const final=await measure(p);
 assert.ok(final.trusted['rbt-check']>0&&final.trusted['rbt-commit']>0||!fallback,'native fixture explicitly activated Check and Commit');
 if(fallback){assert.equal(final.contexts,0);assert.equal(final.nativeStarts,0);}
 clean();
 return {fallback,projectedPair:!fallback,gateBeforeFeedback:true,scopedClipInsufficient:!fallback,canceledFullOriginalInsufficient:!fallback,
  monoDraftInsufficient:!fallback,bothGuidesRequired:true,copiedBassRootRejected:true,wrongOctaveRejected:true,notationOnlyFoil:true,realHomeStopsGraph:!fallback};
}
(async()=>{
 assert.ok(['chromium','webkit'].includes(engine));
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});
 let b;
 try{
  const readiness=await Promise.race([once(srv.stdout,'data').then(([s])=>String(s)),once(srv,'exit').then(([c])=>{throw Error('fixture server exited '+c);})]);
  assert.match(readiness,new RegExp(':'+port+'\\b'));
  b=await pw[engine].launch({...(binary?{executablePath:binary}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
  const normal=await b.newPage({viewport:{width:320,height:820}}),first=await run(normal,false);await normal.close();
  const native=await b.newPage({viewport:{width:320,height:820}}),second=await run(native,true);await native.close();
  console.log(JSON.stringify({engine,version:b.version(),first,second}));
 }finally{await b?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
