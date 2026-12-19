'use strict';
const A=require('node:assert/strict'),P=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events'),PW=require('playwright');
const {createHash}=require('node:crypto');
const {paintedCadenceFrame,freshCadenceFrame}=require('./cadence-workshop-frame.cjs');
const tree=P.resolve(process.env.QA_TREE||P.join(__dirname,'..')),engine=process.env.QA_BROWSER||'chromium',binary=process.env.BROWSER_EXECUTABLE;
const port=+(process.env.QA_PORT||5292),origin='http://127.0.0.1:'+port,NAV='qa-m209-real-navigation-native-cancel';
const $=p=>id=>p.locator('#cad-'+id);
const taken={
 guide:{a:{promised:16,actual:16,outcome:'deceptive',grouping:'backward',simul:[57,72],hold:[24,32,48]},
        b:{promised:16,actual:24,outcome:'evaded',grouping:'forward',simul:[57,76],hold:[24,32,48]}},
 transfer:{a:{promised:12,actual:18,outcome:'evaded',grouping:'forward',simul:[51,82],hold:[18,24,51]},
           b:{promised:12,actual:12,outcome:'deceptive',grouping:'backward',simul:[48,75],hold:[18,24,51]}}
};
const IDs={bassBefore:'b3',bassAt:'b4',sopranoBefore:'s7',sopranoAt:'s8'};
async function boot(p,opt){
 await p.addInitScript(({deny,NAV})=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const Probe=window.AudioContext||window.webkitAudioContext,log={contexts:0,starts:0,cuts:0,trust:{},pointers:[]};
  Object.defineProperty(window,'__cadenceQA',{value:log});
  if(Probe){
   const Native=class extends Probe{
    constructor(...a){super(...a);log.contexts++;}
    createOscillator(){
     const v=super.createOscillator(),on=v.start.bind(v),off=v.stop.bind(v);
     v.start=(...args)=>{log.starts++;return on(...args);};
     v.stop=(...args)=>{
      if(!args.length){log.cuts++;sessionStorage.setItem(NAV,String(Number(sessionStorage.getItem(NAV)||0)+1));}
      return off(...args);
     };return v;
    }
   };
   if(window.AudioContext)window.AudioContext=Native;else window.webkitAudioContext=Native;
  }
  for(const type of ['click','pointerdown','keydown'])document.addEventListener(type,e=>{
   const x=e.target?.closest?.('button,canvas,a');if(x?.id&&e.isTrusted){
    log.trust[x.id]=(log.trust[x.id]||0)+1;
    if(x.id==='cad-canvas'&&type==='pointerdown')log.pointers.push(e.pointerType);
   }
  },true);
 },{deny:!!opt.deny,NAV});
 const errs=[],outside=[];
 p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 A.equal((await p.goto(origin+'/cadence-workshop.html')).status(),200);
 await $(p)('tick').locator('option[value="16"]').waitFor({state:'attached'});
 return ()=>{A.deepEqual(errs,[]);A.deepEqual(outside,[]);};
}
const probe=p=>p.evaluate(()=>JSON.parse(JSON.stringify(window.__cadenceQA)));
const field=(p,k)=>$(p)('rows').locator('[data-field="'+k+'"]');
async function sealed(p){
 const r=$(p);A.ok(await r('check').isDisabled());A.ok(await r('play-promised').isDisabled());A.ok(await r('play-actual').isDisabled());
 A.equal(await r('result').getAttribute('data-pass'),null);A.equal(await r('result').getAttribute('data-evidence'),null);A.equal(await r('errors').textContent(),'');
 A.ok(await r('notation-panel').isHidden());A.equal(await r('notation-data').textContent(),'');A.equal(await r('score').locator('[data-event],[data-midi],[data-line]').count(),0);
 await r('tool').selectOption('bassAt');
 A.ok(await r('event').isDisabled());A.ok(await r('commit').isDisabled());A.equal(await r('event').locator('option').count(),1);
 await r('tool').selectOption('promised');
}
async function blindFingerprint(p,hasCanvas){
 const r=$(p),frame=hasCanvas?await freshCadenceFrame(p):null;
 const out={paper:await r('score').innerHTML(),description:await r('score-text').textContent()};
 if(frame){out.size=[frame.width,frame.height];out.canvas=frame.png;}
 return out;
}
function assertBlindFingerprint(actual,expected,context){
 const {canvas:now,...actualState}=actual,{canvas:before,...expectedState}=expected;
 A.deepEqual(actualState,expectedState,context+' (DOM or frame geometry)');
 if(now===before)return;
 const digest=x=>createHash('sha256').update(x??'').digest('hex');
 // Equality is against the complete PNG string. Emit only digest diagnostics
 // so a real difference below Node's error-string truncation stays auditable.
 A.fail(context+' (painted PNG SHA-256 '+digest(now)+' != '+digest(before)+')');
}
async function set(p,mode,v){
 const r=$(p);await r('tool').selectOption(mode);
 const id=['promised','actual'].includes(mode)?'tick':['outcome','grouping'].includes(mode)?'choice':'event';
 await r(id).selectOption(String(v));await r('commit').press('Enter');
}
async function write(p,target,extra={}){
 for(const [k,v] of Object.entries({...target,...IDs,...extra}))
  if(['promised','actual','outcome','grouping',...Object.keys(IDs)].includes(k))await set(p,k,v);
}
async function grade(p,pass,route){
 const r=$(p);A.ok(await r('check').isEnabled());
 await r('check').press('Enter');const feedback=await r('errors').innerText();
 A.equal(await r('result').getAttribute('data-pass'),String(pass),feedback);
 A.equal(await r('result').getAttribute('data-evidence'),route,feedback);
 return feedback;
}
async function projected(p,touch){
 const r=$(p),cv=r('canvas');await paintedCadenceFrame(p,{bitmap:false});
 await cv.focus();await cv.press('ArrowRight');
 A.match(await r('preview').textContent(),/第 1 小节第 1 拍/);await cv.press('Enter');
 A.equal(await r('tick').inputValue(),'0');A.equal(await field(p,'promised').getAttribute('data-value'),null);
 A.match(await r('selection').textContent(),/尚未写入/);
 // Tile 16 sits on page 4 (items are null, then 0 through 31). Enter
 // above changed selection but not draft; use actual PageDown and pointer.
 for(let i=0;i<4;i++)await cv.press('PageDown');
 const point=()=>p.evaluate(async()=>{
  const cv=document.getElementById('cad-canvas'),box=cv.getBoundingClientRect();
  const {publicMeta,newDraft}=await import('/src/cadence-workshop-model.js');
  const {projectCadenceWorkshop}=await import('/src/cadence-workshop-scene.js');
  const v=projectCadenceWorkshop(cv.clientWidth,cv.clientHeight,{meta:publicMeta('guide'),draft:newDraft('guide','a'),
   tool:'promised',selection:{tick:0},raw:null},{page:4,area:'choices'});
  const x=v.controls.find(o=>o.kind==='tick'&&o.tick===16);
  return x&&{x:box.x+cv.clientLeft+x.x,y:box.y+cv.clientTop+x.y,w:x.w,h:x.h};
 });
 let pt=await point();
 A.ok(pt&&pt.w>=44&&pt.h>=44,JSON.stringify(pt));
 if(!await p.evaluate(t=>document.elementFromPoint(t.x,t.y)?.id==='cad-canvas',pt)){
  await p.evaluate(t=>window.scrollBy(0,t.y-innerHeight*.72),pt);pt=await point();
 }
 A.ok(await p.evaluate(t=>document.elementFromPoint(t.x,t.y)?.id==='cad-canvas',pt),'the projected 16th grid remains physically tappable '+JSON.stringify(pt));
 if(touch)await p.touchscreen.tap(pt.x,pt.y);else await p.mouse.click(pt.x,pt.y);
 A.equal(await r('tick').inputValue(),'16');A.equal(await field(p,'promised').getAttribute('data-value'),null);
 A.match(await r('selection').textContent(),/尚未写入/);
 const hit=await probe(p);
 A.ok(hit.trust['cad-canvas']>0&&hit.pointers.includes(touch?'touch':'mouse'),'browser dispatched trusted physical projection hit');
 await r('commit').press('Enter');
 A.equal(await field(p,'promised').getAttribute('data-value'),'16');A.ok(await r('play-promised').isDisabled());
}
async function play(p,btn,expectedStarts=null){
 const r=$(p),before=await probe(p);
 await r(btn).press('Enter');
 await p.waitForFunction(()=>document.getElementById('cad-audio').textContent.startsWith('正在试听'),{},{timeout:5000});
 const live=await probe(p);if(expectedStarts!=null)A.equal(live.starts-before.starts,expectedStarts,'actual native graph count');
 else A.ok(live.starts>before.starts,'short audition physically created a native graph');
 A.ok(live.trust['cad-'+btn]>0,'source audition required trusted user action');
 return live;
}
async function natural(p,text){
 await p.waitForFunction(expected=>document.getElementById('cad-audio').textContent.includes(expected),text,{timeout:15000});
 A.ok(await $(p)('stop').isDisabled());
}
async function reveal(p,f){
 const r=$(p);
 await r('notation-toggle').press('Enter');
 A.ok(await r('notation-panel').isVisible());
 const b=await r('score').locator('[data-event="b4"]').evaluate(n=>[+n.dataset.at,+n.dataset.midi]);
 const s=await r('score').locator('[data-event="s8"]').evaluate(n=>[+n.dataset.at,+n.dataset.midi]);
 A.deepEqual([b,s],[[f.promised,f.simul[0]],[f.promised,f.simul[1]]],'raw notation actual simultaneous outer pitches');
 const hold=r('score').locator('[data-event="b7"]');
 A.equal(await hold.count(),1);
 A.deepEqual(await hold.evaluate(n=>[+n.dataset.at,+n.dataset.end,+n.dataset.midi]),f.hold,'one exact original bass hold across interior notes');
 A.equal(await r('score').locator('[data-event]').count(),40,'draw only authored raw events, no solution labels or duplicated holds');
 const rows=r('notation-data').locator('li'),text=await r('notation-data').textContent();
 A.equal(await rows.count(),40);A.match(text,/b4/i);A.match(text,/s8/i);A.doesNotMatch(text,/欺骗终止|终止回避|归入后一/);
}
async function hide(p){
 const r=$(p);await r('notation-toggle').press('Enter');A.ok(await r('notation-panel').isHidden());
 A.equal(await r('notation-data').textContent(),'');A.equal(await r('score').locator('[data-event],[data-midi]').count(),0);
}
async function noAuto(p){
 const v=await probe(p);A.equal(v.contexts,0);A.equal(v.starts,0);
}
async function fullRoute(p,opt){
 const r=$(p),finish=await boot(p,opt);
 const fallback=!!(opt.deny||opt.forced),guide=taken.guide;
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 A.equal(await r('canvas').isVisible(),!fallback);A.equal(await r('fallback').isVisible(),fallback);
 A.ok(await r('transfer').isDisabled());
 await sealed(p);await noAuto(p);
 const fa=await blindFingerprint(p,!fallback);
 await r('take').selectOption('b');await sealed(p);assertBlindFingerprint(await blindFingerprint(p,!fallback),fa,'guide A/B have identical sealed visual detail, despite signed audible differences');
 await r('take').selectOption('a');await noAuto(p);
 if(!fallback){
  const active=await play(p,'play',120);
  A.ok(await r('check').isDisabled());
  assertBlindFingerprint(await blindFingerprint(p,true),fa,'no pitch flashes/time indicators exposing the source while playing');
  A.ok(await r('stop').isEnabled()&&await r('check').isDisabled(),'comparison completed within actual active uncut hearing, not after completion');
  A.match(await r('audio').textContent(),/^正在试听/);
  await r('stop').press('Enter');
  A.ok((await probe(p)).cuts>active.cuts,'stopping an early full original actually cancels current oscillators');
  await sealed(p);
  await projected(p,opt.touch);
  await set(p,'actual',16);A.ok(await r('play-promised').isDisabled());A.ok(await r('play-actual').isDisabled());
  await r('part').selectOption('bass');await play(p,'play',24);await natural(p,'不记作完整全奏');await sealed(p);
  await r('muted').check();const muted=await probe(p);
  await r('play').press('Enter');A.match(await r('audio').textContent(),/当前静音/);A.equal((await probe(p)).starts,muted.starts);
  await sealed(p);await r('muted').uncheck();
  await r('part').selectOption('all');const beforeTake=await play(p,'play',120);
  await r('take').selectOption('b');A.ok((await probe(p)).cuts>beforeTake.cuts);await sealed(p);
  await r('take').selectOption('a');await sealed(p);A.match(await r('audio').textContent(),/不自动播放/);
  await play(p,'play',120);
  A.ok(await r('check').isDisabled(),'during the actual full source there is no reward');
  await natural(p,'完整全奏已播放');A.ok(await r('check').isEnabled());
  A.equal(await r('notation-data').textContent(),'');A.equal(await r('score').locator('[data-event],[data-midi]').count(),0,'legitimate listening grants neutral evidence, never exposes pitch names');
  await r('tool').selectOption('bassBefore');A.ok(await r('event').isEnabled());A.equal(await r('event').locator('option').count(),9);
  A.doesNotMatch(await r('event').textContent(),/A3|G3|C4|欺骗/);
  await write(p,guide.a,{bassAt:'b5'});A.match(await grade(p,false,'full-source-listened'),/低音前后证据：需核对/);
  await set(p,'bassAt','b4');await grade(p,true,'full-source-listened');
  await play(p,'play-promised');await natural(p,'选段播放结束，不记作完整全奏');
  await grade(p,true,'full-source-listened');
 }else{
  await r('muted').check();
  await reveal(p,guide.a);await hide(p);
  await write(p,guide.a);await grade(p,true,'score-assisted');await noAuto(p);
 }
 A.ok(await r('transfer').isDisabled(),'single accepted guide is insufficient to advance');
 await r('take').selectOption('b');await sealed(p);
 await reveal(p,guide.b);await hide(p);
 await r('reset').press('Enter');A.ok(await r('check').isEnabled(),'same take retains its prior explicit notation designation');
 A.equal(await r('notation-data').textContent(),'');
 // The same 16th grid and bass support is not sufficient to carry over A's closure/grouping result.
 await write(p,guide.a);const change=await grade(p,false,'score-assisted');
 A.match(change,/本句实际收束：需核对/);A.match(change,/第一处的归属：需核对/);
 await write(p,guide.b,{grouping:'backward'});A.match(await grade(p,false,'score-assisted'),/第一处的归属：需核对/);
 await set(p,'grouping','forward');await grade(p,true,'score-assisted');A.ok(await r('transfer').isEnabled());
 await r('transfer').press('Enter');A.match(await r('brief').textContent(),/E♭ 大调/);
 await sealed(p);await reveal(p,taken.transfer.a);
 await write(p,taken.transfer.a,{bassBefore:'b7',sopranoAt:'s9'});
 let feedback=await grade(p,false,'score-assisted');A.match(feedback,/低音前后证据：需核对/);A.match(feedback,/高声部前后证据：需核对/);
 await set(p,'bassBefore','b3');await set(p,'sopranoAt','s8');await grade(p,true,'score-assisted');
 await hide(p);await r('take').selectOption('b');await sealed(p);await reveal(p,taken.transfer.b);
 await write(p,taken.transfer.b,{actual:18});A.match(await grade(p,false,'score-assisted'),/本句实际收束：需核对/);
 await set(p,'actual',12);await grade(p,true,'score-assisted');
 if(!fallback){
  await hide(p);
  await play(p,'play-actual');await natural(p,'选段播放结束，不记作完整全奏');
  await grade(p,true,'score-assisted');
  const started=await play(p,'play',120);
  const before=await p.evaluate(NAV=>Number(sessionStorage.getItem(NAV)||0),NAV);
  A.ok(started.starts>0);
  await p.locator('a[href="./index.html"]').first().click();await p.waitForURL(/index.html/);
  const after=await p.evaluate(NAV=>Number(sessionStorage.getItem(NAV)||0),NAV);
  A.ok(after>before,'real Home canceled actual native oscillators before outgoing graph could finish');
  await p.goBack();await p.waitForURL(/cadence-workshop.html/);A.ok(await r('stop').isDisabled());
  A.doesNotMatch(await r('audio').textContent(),/正在试听/);
  A.equal(await p.evaluate(NAV=>Number(sessionStorage.getItem(NAV)||0),NAV),after,'Back does not launch or cancel another source');
 }else await noAuto(p);
 finish();
 return {opt,sealedEquivalentShapes:true,projectedNative:!fallback,firstProgressAfterFullAllUncut:!fallback,soloClipMuteAndEarlyStopNeverArm:!fallback,
  sameTakeNotationNeverLaundered:true,signedSimultaneousEventsAndSingleBassHold:true,
  bothGuidesAndIndependentTransferFixtures:true,rightPitchOrTimingAloneInsufficient:true,actualSourceStopsOnHome:!fallback};
}
(async()=>{
 A.ok(['chromium','webkit'].includes(engine));
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});let b;
 try{
  const ready=await Promise.race([once(s.stdout,'data').then(([v])=>String(v)),once(s,'exit').then(([v])=>{throw Error('server exited '+v);})]);
  A.match(ready,new RegExp(':'+port+'\\b'));
  b=await PW[engine].launch({...(binary?{executablePath:binary}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
  const receipts=[];
  for(const opt of [{touch:engine==='chromium'}, {deny:true},...(engine==='chromium'?[{forced:true}]:[])]){
   const p=await b.newPage({viewport:{width:320,height:568},...(opt.touch?{hasTouch:true}:{}),...(opt.forced?{forcedColors:'active'}:{})});
   receipts.push(await fullRoute(p,opt));await p.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),receipts,scope:'Local 320×568 trusted software exercise paths, not physical-device or human-learning acceptance'}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
