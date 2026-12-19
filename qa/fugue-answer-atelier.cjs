'use strict';
const a=require('node:assert/strict'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
const playwright=require('playwright'),tree=path.resolve(process.env.QA_TREE||path.join(__dirname,'..'));
const engine=process.env.QA_BROWSER||'chromium',binary=process.env.BROWSER_EXECUTABLE||undefined,port=+(process.env.QA_PORT||5209);
const base='http://127.0.0.1:'+port,nav='qa-m208-cancel-during-real-navigation',q=p=>k=>p.locator('#faa-'+k);
const known={
 guide:{key:'C 大调',meter:'4/4',at:8,carry:18,fo:74,a:[72,71,72,69,67],q:[55,57,60,59],kind:'tonal',witness:'0',bad:14,good:12,hold:[6,10,60],carryMidi:[60,62,65,64]},
 transfer:{key:'G 大调',meter:'3/4',at:6,carry:13,fo:72,a:[74,78,76,73,74],q:[62,61,66,67],kind:'real',witness:'none',bad:5,good:7,hold:[4,7,67],carryMidi:[67,66,71,72]}
};
async function start(p,options){
 await p.addInitScript(({deny,nav})=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const C=window.AudioContext||window.webkitAudioContext,probe={contexts:0,starts:0,cancels:0,trusted:{}};
  window.testFugueProbe=probe;
  if(C){
   const audit=class extends C{
    constructor(...args){super(...args);probe.contexts++;}
    createOscillator(){
     const n=super.createOscillator(),on=n.start.bind(n),off=n.stop.bind(n);
     n.start=(...args)=>{probe.starts++;return on(...args);};
     n.stop=(...args)=>{
      if(!args.length){probe.cancels++;sessionStorage.setItem(nav,String(Number(sessionStorage.getItem(nav)||0)+1));}
      return off(...args);
     };return n;
    }
   };
   if(window.AudioContext)window.AudioContext=audit;else window.webkitAudioContext=audit;
  }
  for(const e of ['pointerdown','click','keydown'])document.addEventListener(e,event=>{
   const id=event.target?.closest?.('button,canvas,a')?.id;
   if(id&&event.isTrusted)probe.trusted[id]=(probe.trusted[id]||0)+1;
  },true);
 },{deny:!!options.deny,nav});
 const outside=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 a.equal((await p.goto(base+'/fugue-answer-atelier.html')).status(),200);
 await q(p)('pitch').locator('option[value="74"]').waitFor({state:'attached'});
 return ()=>{a.deepEqual(outside,[]);a.deepEqual(errors,[]);};
}
async function setNote(p,tool,slot,midi,at){
 const r=q(p);await r('tool').selectOption(tool);await r('slot').selectOption(String(slot));await r('pitch').selectOption(String(midi));
 if(tool==='answer'&&at!=null)await r('launch').selectOption(String(at));await r('commit').press('Enter');
}
async function carry(p,at,shift=5){
 const r=q(p);await r('tool').selectOption('transfer');await r('launch').selectOption(String(at));await r('register').selectOption(String(shift));await r('commit').press('Enter');
}
async function classify(p,kind,w){
 const r=q(p);await r('tool').selectOption('witness');await r('answer-kind').selectOption(kind);await r('witness').selectOption(w);await r('commit').press('Enter');
}
async function create(p,f,foil){
 for(const [i,m] of f.a.entries())await setNote(p,'answer',i,foil&&i===0?f.fo:m,f.at);
 for(const [i,m] of f.q.entries())await setNote(p,'counter',i,m);
 await carry(p,f.carry);await classify(p,f.kind,f.witness);
}
async function check(p,good){
 const r=q(p);await r('check').press('Enter');const t=await r('errors').innerText();
 a.equal(await r('result').getAttribute('data-pass'),String(good),t);return t;
}
async function meter(p){return p.evaluate(()=>structuredClone(window.testFugueProbe));}
async function play(p,part,num,finish=false){
 const r=q(p);await r('part').selectOption(part);const before=await meter(p);
 await r('play').press('Enter');await p.waitForFunction(()=>document.getElementById('faa-audio').textContent.includes('正在试听'),{},{timeout:4400});
 const begun=await meter(p);a.equal(begun.starts-before.starts,num);a.ok(begun.trusted['faa-play']>0);
 if(finish)await p.waitForFunction(()=>document.getElementById('faa-audio').textContent.includes('播放结束'),{},{timeout:9000});
 return begun;
}
const stem=(p,role)=>q(p)('score').locator('[data-role="'+role+'"]').evaluateAll(list=>
 list.map(x=>[x.dataset.event,x.dataset.sourceId,x.dataset.line,+x.dataset.at,+x.dataset.end,+x.dataset.midi]));
const note=(p,l,s)=>q(p)('rows').locator('[data-lane="'+l+'"][data-slot="'+s+'"]');
async function held(p,f){
 const r=q(p),e=r('score').locator('[data-event="s4"]');a.equal(await e.count(),1);
 const t=await e.evaluate(x=>[+x.dataset.at,+x.dataset.end,+x.dataset.midi,x.dataset.attack]);
 a.deepEqual(t,[...f.hold,'one']);
 const mark=e.locator('[data-continuity-tick]');
 a.equal(await mark.count(),1);a.equal(await mark.getAttribute('data-continuity-tick'),String(f.at));
 a.match(await r('score-text').textContent(),new RegExp('跨格 '+f.at+' 继续，那里没有重新起音'));
 return {source:await stem(p,'subject'),third:await stem(p,'return')};
}
async function projectedAnswer(p){
 const r=q(p),cv=r('canvas');
 await cv.scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.getElementById('faa-canvas').width>250);
 await cv.focus();await cv.press('1');await cv.press('ArrowRight');
 a.match(await r('preview').textContent(),/第 2 音|音 2|第2音/);
 await cv.press('Enter');
 a.equal(await r('slot').inputValue(),'1');a.equal(await note(p,'answer',1).getAttribute('data-midi'),null);
 // The real projected launch zone is a distinct operation from pitch/slot.
 const pos=(area,kind,val)=>p.evaluate(async({area,kind,val})=>{
  const cv=document.getElementById('faa-canvas'),box=cv.getBoundingClientRect(),{publicMeta,newDraft}=await import('/src/fugue-answer-atelier-model.js'),
   {projectFugueAnswer}=await import('/src/fugue-answer-atelier-scene.js');
  const g=projectFugueAnswer(cv.clientWidth,cv.clientHeight,{meta:publicMeta('guide'),draft:newDraft('guide'),tool:'answer',
   selection:{slot:1,midi:null,launch:null}},{area,page:0});
  const h=g.controls.find(x=>x.kind===kind&&(kind==='area'?x.area:x.launch)===val);
  return h&&{x:box.x+cv.clientLeft+h.x,y:box.y+cv.clientTop+h.y};
 },{area,kind,val});
 for(const args of [['slot','area','launch'],['launch','launch',8]]){
  let pt=await pos(...args);a.ok(pt,args.join(','));
  if(!await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id==='faa-canvas',pt)){
   await p.evaluate(p=>window.scrollBy(0,p.y-innerHeight*.72),pt);pt=await pos(...args);
  }
  a.ok(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id==='faa-canvas',pt),JSON.stringify(pt));
  await p.mouse.click(pt.x,pt.y);
 }
 a.equal(await r('launch').inputValue(),'8');
 a.match(await r('selection').innerText(),/未写入/);
 a.equal(await stem(p,'answer').then(z=>z.length),0);
 a.ok((await meter(p)).trusted['faa-canvas']>=4,'trusted spatial selection, no DOM writes used');
}
async function run(p,scenario){
 const r=q(p),verify=await start(p,scenario),fallback=!!(scenario.deny||scenario.forced),guide=known.guide;
 a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 a.equal(await r('canvas').isVisible(),!fallback);a.equal(await r('fallback').isVisible(),fallback);
 a.equal(await r('score').locator('svg').count(),1);a.ok(await r('transfer').isDisabled());
 a.match(await r('brief').innerText(),/C 大调 · 4\/4/);
 const fixed=await held(p,guide);a.equal(fixed.source.length,5);a.equal(fixed.third.length,5);
 a.equal((await meter(p)).contexts,0);
 if(!fallback)await projectedAnswer(p);
 await r('slot').selectOption('0');await r('pitch').selectOption(String(guide.fo));await r('launch').selectOption(String(guide.at));
 a.match(await r('selection').innerText(),/未写入/);a.equal(await note(p,'answer',0).getAttribute('data-midi'),null);
 await r('commit').press('Enter');a.equal(await note(p,'answer',0).getAttribute('data-midi'),String(guide.fo));
 await create(p,guide,true);
 let g=await check(p,false);a.match(g,/14 半音/);a.match(g,/答题与原主题尾音：需核对/);
 a.equal(await r('rows').locator('[data-midi]').count(),9);
 a.deepEqual(await held(p,guide),fixed,'same-count wrong B cannot alter A/C or split held proof');
 a.equal((await meter(p)).starts,0,'no playback by changing scene or grading');
 if(!fallback){
  await play(p,'answer',15,true);
  const started=await play(p,'a',27);await r('part').selectOption('c');
  a.ok(await r('stop').isDisabled());a.match(await r('audio').innerText(),/不自动播放/);
  const stopped=await meter(p);a.ok(stopped.cancels>started.cancels);a.equal(stopped.starts,started.starts);
 }
 await setNote(p,'answer',0,guide.a[0],guide.at);a.match(await check(p,true),/12 半音/);
 const [draft,carryOrig]=await Promise.all([stem(p,'counter'),stem(p,'carry')]);
 a.deepEqual(carryOrig.map(v=>v[5]),guide.carryMidi);a.deepEqual(carryOrig.map(v=>v.slice(1,3)),draft.map(v=>[v[0],'b']));
 await carry(p,guide.carry-1);g=await check(p,false);a.match(g,/对题在 B 的承接时点：需核对/);
 const carryEarly=await stem(p,'carry');a.deepEqual(carryEarly.map(v=>v[3]),carryOrig.map(v=>v[3]-1));
 a.deepEqual(await held(p,guide),fixed);a.deepEqual(await stem(p,'counter'),draft);
 await carry(p,guide.carry,7);g=await check(p,false);a.match(g,/对题在 B 的实际移位：需核对/);
 a.deepEqual((await stem(p,'carry')).map(v=>v[5]),guide.carryMidi.map(m=>m+2));
 await carry(p,guide.carry);await check(p,true);
 await r('transfer').press('Enter');a.match(await r('brief').innerText(),/G 大调 · 3\/4/);
 a.equal(await r('rows').locator('[data-midi]').count(),0);
 const transfer=known.transfer,original=await held(p,transfer);
 await create(p,transfer,true);g=await check(p,false);
 a.match(g,/5 半音/);a.match(g,/答题与原主题尾音：需核对/);a.deepEqual(await held(p,transfer),original);
 await setNote(p,'answer',0,transfer.a[0],transfer.at);
 await classify(p,'real','0');g=await check(p,false);a.match(g,/改变音程的位置：需核对/);
 await classify(p,'real','none');a.match(await check(p,true),/7 半音/);
 a.match(await r('score-text').textContent(),/实答；见证：没有变化音符/);
 a.deepEqual((await stem(p,'carry')).map(v=>v[5]),transfer.carryMidi);
 await r('muted').check();await r('play').press('Enter');a.match(await r('audio').innerText(),/当前静音/);
 if(fallback){a.equal((await meter(p)).contexts,0);a.equal((await meter(p)).starts,0);}
 else{
  await r('muted').uncheck();
  await play(p,'all',69);
  const beforeNav=await p.evaluate(nav=>Number(sessionStorage.getItem(nav)||0),nav);
  await p.locator('a[href="./index.html"]').first().click();await p.waitForURL(/index.html/);
  const afterNav=await p.evaluate(nav=>Number(sessionStorage.getItem(nav)||0),nav);
  a.ok(afterNav>beforeNav,'actual page navigation stopped real native oscillator graph');
  await p.goBack();await p.waitForURL(/fugue-answer-atelier.html/);a.ok(await r('stop').isDisabled());
  a.doesNotMatch(await r('audio').innerText(),/正在试听/);
  a.equal(await p.evaluate(nav=>Number(sessionStorage.getItem(nav)||0),nav),afterNav);
 }
 verify();
 return {scenario,projected:!fallback,guideTonalActual12vs14:true,transferRealActual7vs5:true,
  oneHeldAttackInPaper:true,nineWrittenNotesSameCount:true,
  independentCarryLaunchRegister:true,explicitNoMutation:true,noAutoPlayBeforeExplicitAction:true,realHomeStopsActualGraph:!fallback};
}
(async()=>{
 a.ok(['chromium','webkit'].includes(engine));
 const srv=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});let b;
 try{
  const ready=await Promise.race([once(srv.stdout,'data').then(([s])=>String(s)),once(srv,'exit').then(([x])=>{throw Error('fixture server exited '+x);})]);
  a.match(ready,new RegExp(':'+port+'\\b'));
  b=await playwright[engine].launch({...(binary?{executablePath:binary}:{}),...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}:{} )});
  const receipts=[];
  for(const scenario of [{}, {deny:true}, ...(engine==='chromium'?[{forced:true}]:[])]){
   const p=await b.newPage({viewport:{width:320,height:820},...(scenario.forced?{forcedColors:'active'}:{})});
   receipts.push(await run(p,scenario));await p.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),receipts}));
 }finally{await b?.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
