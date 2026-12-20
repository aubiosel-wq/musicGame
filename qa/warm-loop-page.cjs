'use strict';
// Everything sampled in page is fixed fixture state or relative time, never learner data.
const routes=Object.freeze({
 hall:Object.freeze({path:'/concert-hall.html',canvas:'.hall-canvas',nominalMs:7440}),
 phase:Object.freeze({path:'/phase-walk-studio.html',canvas:'#pws-canvas',nominalMs:8640}),
});
const pause=(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
class Failure extends Error { constructor(reason){super(reason);this.reason=reason;} }
const need=(ok,reason)=>{if(!ok)throw new Failure(reason);};
const visible=(p,selector)=>p.locator(selector).isVisible();
const enabled=(p,selector)=>p.locator(selector).isEnabled();

function installProbe({canvas,track,forceNoCanvas}) {
 const get=(s)=>document.querySelector(s);
 const now=()=>performance.now();
 const show=(el)=>!!el&&!!el.getClientRects().length&&!el.closest('[hidden]')&&getComputedStyle(el).visibility!=='hidden';
 const field=(out)=>typeof out==='number'&&Number.isFinite(out)?out:null;
 function snapshot(selector){
  const e=get(selector),r=e?.getBoundingClientRect();
  if(!r)return {visible:false,contained:false,centerHit:false,focused:false,w:0,h:0};
  const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
  const inView=x>=0&&y>=0&&x<innerWidth&&y<innerHeight;
  const hit=inView?document.elementFromPoint(x,y):null;
  return {visible:show(e)&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth,
   contained:show(e)&&r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,
   centerHit:!!hit&&e.contains(hit),focused:document.activeElement===e,w:r.width,h:r.height};
 }
 function matches(spec){
  if(!spec)return false;const e=get(spec.selector);
  switch(spec.kind){
   case 'visible':return show(e);
   case 'hidden':return !show(e);
   case 'active-focus':return document.activeElement===e;
   case 'enabled':return !!e&&!e.disabled;
   case 'disabled':return !!e&&e.disabled===true;
   case 'attribute':return e?.getAttribute(spec.name)===spec.value;
   case 'text':return e?.textContent===spec.value;
   case 'phase-clock-ready':return e?.textContent==='等待原定起音。'||/^固定轨：.*移动轨：/.test(e?.textContent??'');
   default:return false;
  }
 }
 let pending=null,settled=null,passive=null,frame=null,surfaceContext=null,padReceipt=null;
 function clearTimer(item){if(item){clearTimeout(item.timer);item.observer?.disconnect();}}
 function finish(kind,reason=null){
  const item=kind==='input'?pending:passive;
  if(!item)return;
  clearTimer(item);const end=now();
  const result={state:reason?'missing':'seen',reason,ms:item.start===null||item.sameCheckpoint?null:end-item.start,sameDomDelivery:!!item.sameCheckpoint,
   eventToCaptureMs:item.stampedStart===null||item.start===null?null:item.start-item.stampedStart,
   // An event receipt never exposes target text, choices, keys or pointer positions.
   trusted:kind==='input'&&item.start!==null,focus:item.focus?snapshot(item.focus):null};
  if(kind==='input'){settled=result;pending=null;}else{item.result=result;passive=item;}
 }
 function visit(kind){
  const item=kind==='input'?pending:passive;
  if(!item||item.result)return;
  if(document.hidden){finish(kind,'document-became-hidden');return;}
  if(kind==='passive'&&item.start===null&&matches(item.signal)){
   item.start=now();
   if(matches(item.condition))item.sameCheckpoint=true;
  }
  if(item.start!==null&&matches(item.condition))finish(kind);
 }
 function observe(item,kind){
  item.observer=new MutationObserver(()=>visit(kind));
  item.observer.observe(document,{subtree:true,childList:true,attributes:true,characterData:true});
  item.timer=setTimeout(()=>finish(kind,kind==='input'&&item.start===null?'trusted-input-not-seen':'semantic-witness-not-seen'),item.timeoutMs);
 }
 for(const type of ['keydown','pointerdown'])document.addEventListener(type,(evt)=>{
  if(!padReceipt||!evt.isTrusted||!evt.target?.closest?.('[data-pad]'))return;
  const v=type==='keydown'?(evt.code==='KeyF'?'a':evt.code==='KeyJ'?'b':null):
   evt.pointerType==='touch'?evt.target.closest('[data-pad]').dataset.pad:null;
  if(v==='a'||v==='b')padReceipt[v]++;
 },true);
 document.addEventListener('click',(evt)=>{
  const item=pending;
  if(!item||item.start!==null||!evt.isTrusted||!evt.target?.closest?.(item.target))return;
  const current=now();if(item.keyboard&&evt.detail!==0){finish('input','unexpected-input-kind');return;}
  if(matches(item.condition)){finish('input','witness-already-existed');return;}
  item.start=current;
  const stamp=field(evt.timeStamp);
  item.stampedStart=stamp!==null&&stamp>=0&&stamp<=current&&current-stamp<500?stamp:null;
 },true);
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(frame)frame.issue='document-became-hidden';finish('input','document-became-hidden');finish('passive','document-became-hidden');}
 });
 if(forceNoCanvas||track==='render'){
  const proto=HTMLCanvasElement.prototype,native=proto.getContext;
  proto.getContext=function(kind,...args){
   if(forceNoCanvas&&this.matches(canvas))return null;
   const ctx=native.call(this,kind,...args);
   if(!ctx||kind!=='2d'||surfaceContext||!this.matches(canvas))return ctx;
   surfaceContext=ctx;
   // One known paint marker per synchronous task, not a physical present.
   // Phase's stage ends at the tail caption. Hall can paint its backplate via
   // a blit or a direct full-surface fill; the latter makes >1 such fill.
   const phase=this.id==='pws-canvas',control=this.id==='control-canvas';
   let drawnThisTask=false;
   function recorded(){
    const trial=frame;if(!trial||drawnThisTask)return;
    const delta=now()-trial.origin;if(delta<0||delta>trial.durationMs)return;
    drawnThisTask=true;queueMicrotask(()=>{drawnThisTask=false;});
    trial.drawCount++;trial.firstDraw??=delta;trial.lastDraw=delta;trial.drawTimesMs.push(delta);
   }
   function mark(method,witness){
    const original=ctx[method].bind(ctx);
    ctx[method]=(...data)=>{const result=original(...data);if(witness(data))recorded();return result;};
   }
   if(phase)mark('fillText',(data)=>typeof data[0]==='string'&&data[0].startsWith('尾段'));
   else{
    mark('drawImage',()=>true);
    if(!control)mark('fillRect',(data)=>data[0]===0&&data[1]===0&&data[2]>120&&data[3]>120);
   }
   return ctx;
  };
 }
 function backing(){
  const c=get(canvas);if(!c||!surfaceContext||c.width<2||c.height<2)return null;
  try{
   const w=Math.min(96,c.width),h=Math.min(64,c.height),copy=document.createElement('canvas');copy.width=w;copy.height=h;
   const x=copy.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0,w,h);
   const pixels=x.getImageData(0,0,w,h).data;
   // Fingerprint deliberately stays in this page; only a different/same flag is returned.
   let hash=2166136261;
   for(const n of pixels){hash^=n;hash=Math.imul(hash,16777619);}
   return hash>>>0;
  }catch{return null;}
 }
 function dimensions(){
  const c=get(canvas),r=c?.getBoundingClientRect();if(!r||!show(c))return null;
  const visibleWidth=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0));
  const visibleHeight=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));
  return {cssWidth:Math.round(r.width),cssHeight:Math.round(r.height),pixelWidth:c.width,pixelHeight:c.height,
   visible:!document.hidden&&visibleWidth>=88&&visibleHeight>=70};
 }
 window.__warmRoomProbe={
  focus:snapshot,
  arm(config){
   if(pending||matches(config.condition))return false;
   settled=null;pending={...config,start:null,stampedStart:null};observe(pending,'input');return true;
  },
  read(){return settled;},
  armPads(){padReceipt={a:0,b:0};},
  readPads(){const seen=padReceipt;padReceipt=null;return seen;},
  passive(config){
   clearTimer(passive);
   if(matches(config.signal)||matches(config.condition))return false;
   passive={...config,start:null,stampedStart:null,result:null};observe(passive,'passive');return true;
  },
  passiveResult(){return passive?.result??null;},
  visibleNow:dimensions,
  controlGeometry(width,height,pixelWidth,pixelHeight){
   const c=get(canvas);if(c&&!document.hidden){
    c.style.width=width+'px';c.style.height=height+'px';c.dataset.fixturePixelWidth=String(pixelWidth);c.dataset.fixturePixelHeight=String(pixelHeight);
    window.dispatchEvent(new Event('resize'));return true;
   }
   return false;
  },
  watchFrame(durationMs,activitySelector){
   if(frame)throw Error('another frame interval active');
   const before=dimensions();
   if(!before?.visible||!surfaceContext)return Promise.resolve({durationMs,observedMs:0,callbacksMs:[],drawTimesMs:[],drawCount:0,firstDraw:null,lastDraw:null,changed:null,issue:'stage-not-visible',geometry:before});
   const first=backing(),origin=now(),callbacksMs=[];
   const o={durationMs,origin,drawTimesMs:[],drawCount:0,firstDraw:null,lastDraw:null,issue:null};frame=o;
   let raf;
   const tick=()=>{const t=now()-origin;callbacksMs.push(t);if(t<durationMs&&callbacksMs.length<512)raf=requestAnimationFrame(tick);};
   raf=requestAnimationFrame(tick);
   return new Promise(resolve=>{
    function end(){
     const observedMs=now()-origin;
     if(observedMs<durationMs){setTimeout(end,Math.ceil(durationMs-observedMs));return;}
     frame=null;cancelAnimationFrame(raf);
     const after=dimensions();const last=backing();
     resolve({durationMs,observedMs,callbacksMs,drawTimesMs:o.drawTimesMs,drawCount:o.drawCount,firstDraw:o.firstDraw,lastDraw:o.lastDraw,geometry:before,
      changed:first===null||last===null?null:first!==last,
      issue:o.issue||(!after?.visible?'stage-visibility-changed':
       ['cssWidth','cssHeight','pixelWidth','pixelHeight'].some((k)=>before[k]!==after[k])?'stage-size-changed':
       activitySelector&&!show(get(activitySelector))?'application-became-inactive':null)});
    }
    setTimeout(end,durationMs);
   });
  },
 };
}

const nap=pause;
const condition=(selector,kind,value,name)=>({selector,kind,value,name});
const waitState=async(p,selector,kind,timeout=13000)=>{
 try{await p.locator(selector).waitFor({state:kind,timeout});}catch{throw new Failure('expected-public-state-not-seen');}
};
const waitOn=async(p,source,arg=null,timeout=3500)=>{
 try{await p.waitForFunction(source,arg,{timeout,polling:35});}catch{throw new Failure('expected-public-state-not-seen');}
};
const action=async(p,selector,input)=>{
 if(input==='touch')await p.locator(selector).tap({timeout:3500});
 else await p.locator(selector).press('Enter',{timeout:3500});
};
const metric=async(p,target,expected,input,focus=null)=>{
 const armed=await p.evaluate(conf=>window.__warmRoomProbe.arm(conf),{
  target,keyboard:input==='keyboard',condition:expected,timeoutMs:3500,focus
 });
 need(armed,'witness-already-existed');
 await action(p,target,input);
 await waitOn(p,()=>window.__warmRoomProbe.read()!==null);
 const r=await p.evaluate(()=>window.__warmRoomProbe.read());
 need(r.state==='seen'&&r.trusted,r.reason??'trusted-input-not-seen');
 return r;
};
const getFocus=(p,s)=>p.evaluate(x=>window.__warmRoomProbe.focus(x),s);
const noHorizontal=async(p)=>need(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal-overflow');

async function hallMode(p,input){await action(p,'[data-mode="poly-guided"]',input);await waitState(p,'#hall-poly-controls','visible');}

async function hallCycle(p,input,turn){
 const start='#hall-poly-start',padA='[data-pad="a"]',padB='[data-pad="b"]',results='#hall-feedback',title='#hall-results-title',cta='#hall-poly-recovery-action';
 const startReceipt=await metric(p,start,condition(start,'text','停止演奏'),input);
 await waitOn(p,()=>document.getElementById('hall-phase')?.textContent==='演奏周期 1 / 2'&&
  ['a','b'].every(k=>document.querySelector('[data-pad="'+k+'"]')?.disabled===false),null,9500);
 await p.evaluate(()=>window.__warmRoomProbe.armPads());
 if(input==='keyboard'){
  await p.locator(padA).focus();await p.keyboard.press('f');await p.keyboard.press('j');
 }else{await p.locator(padA).tap({timeout:3000});await p.locator(padB).tap({timeout:3000});}
 const heardInputs=await p.evaluate(()=>window.__warmRoomProbe.readPads());
 need(heardInputs?.a===1&&heardInputs.b===1,'hall-trusted-pad-pair-not-observed');
 // For touch, preserve the browser's own focus behavior.
 const owned=await p.evaluate(()=>!!document.querySelector('#hall-poly-controls')?.contains(document.activeElement));
 need(await p.evaluate(({a,b,c,owned})=>window.__warmRoomProbe.passive({
  signal:{selector:a,kind:'disabled'},condition:owned?{selector:c,kind:'active-focus'}:{selector:b,kind:'visible'},
  focus:c,timeoutMs:9500,
 }),{a:padA,b:results,c:title,owned}),'natural-finish-already-complete');
 await waitOn(p,()=>window.__warmRoomProbe.passiveResult()!==null,null,10000);
 const outcome=await p.evaluate(()=>window.__warmRoomProbe.passiveResult());
 need(outcome.state==='seen',outcome.reason??'completed-result-missing');
 await waitState(p,cta,'visible');
 need((await p.locator(cta).getAttribute('data-action'))==='practice-both','sparse-attempt-unexpected-action');
 const accepted=await p.locator('#hall-summary').evaluate(e=>{
  const t=e.textContent, rows=[...t.matchAll(/[AB] 命中 (\d+)\/\d+，多击 (\d+) 次/g)];
  return rows.length===2&&rows.every(m=>Number(m[1])+Number(m[2])===1);
 });
 need(accepted,'hall-pair-did-not-reach-scorer-exactly-once');
 need(await p.locator('[data-mode="poly-transfer"]').isDisabled(),'guide-failure-unexpected-unlock');
 if(owned){
  const r=await getFocus(p,title);need(r.focused&&r.contained,'completion-focus-offscreen');
  if(input==='keyboard'){
   await p.keyboard.press('Tab');
   const focus=await getFocus(p,cta);need(focus.focused&&focus.centerHit&&focus.w>=44&&focus.h>=44,'recovery-tab-target-not-reachable');
  }
 }
 const done=await metric(p,cta,condition(results,'hidden'),input,start);
 need(done.focus?.focused&&done.focus.centerHit,'recovery-did-not-focus-usable-start');
 need(await p.locator(start).textContent()==='开始演奏','recovery-activated-a-round');
 need(await p.locator(padA).isDisabled(),'pads-stayed-armed-after-recovery');
 await noHorizontal(p);
 return {metrics:{startMs:startReceipt.ms,resultMs:outcome.ms,recoveryMs:done.ms},
  focus:{ownedAtFinish:owned,visibleAtFinish:owned?outcome.focus?.contained??false:null,recoveryStart:done.focus},
  bothTrustedPadStrikesAccepted:true,naturalResultSameDomDelivery:outcome.sameDomDelivery,
  round:turn};
}

async function phaseSet(p,input,index,value,{timed=true}={}){
 const expected=condition('#pws-draft [data-checkpoint="'+index+'"]','attribute',String(value),'data-lead');
 if(await p.locator(expected.selector).getAttribute(expected.name)===expected.value)return null;
 await p.locator('#pws-checkpoint').selectOption(String(index));
 await p.locator('#pws-lead').selectOption(String(value));
 const out=timed?await metric(p,'#pws-commit',expected,input):null;
 if(!timed)await action(p,'#pws-commit',input);
 need(await p.locator(expected.selector).getAttribute(expected.name)===expected.value,'literal-draft-not-written');
 return out;
}
async function phasePrepare(p,input){
 await waitOn(p,()=>document.querySelectorAll('#pws-draft [data-checkpoint]').length===4);
 await phaseSet(p,input,3,4,{timed:false});
 await p.locator('#pws-finish').selectOption('lock');
 if(await enabled(p,'#pws-commit-finish'))await action(p,'#pws-commit-finish',input);
}
async function phaseStart(p,input){
 return metric(p,'#pws-play-both',condition('#pws-playhead','phase-clock-ready'),input);
}
async function phaseNaturallyComplete(p){
 await waitOn(p,()=>document.querySelector('#pws-stop')?.disabled===true,null,11000);
 need(await enabled(p,'#pws-check'),'complete-dual-scope-not-qualified');
}
// An overall failure alone cannot establish the same-landing / wrong-process foil.
function phaseReviewRowsMatch(rows,passed){
 const axes=['提前方向','连续的等量移动','最终相位','着陆后回到原速度','两轨时序可完整呈现'];
 if(typeof passed!=='boolean'||!Array.isArray(rows)||rows.length!==axes.length)return false;
 const actual=new Set(rows);
 return axes.every((axis)=>actual.has(axis+'：'+(!passed&&axis==='连续的等量移动'?'需调整':'符合')));
}
async function phaseReview(p,input,correct,modality){
 const r=await metric(p,'#pws-check',condition('#pws-result','attribute',String(correct),'data-passed'),input,'#pws-result h3');
 need(r.focus?.focused&&r.focus.contained,'review-focus-not-visible');
 need((await p.locator('#pws-result').getAttribute('data-modality'))===modality,'incorrect-listening-evidence-kind');
 const rows=await p.locator('#pws-result > ul > li').allTextContents();
 need(phaseReviewRowsMatch(rows,correct),correct?'phase-repaired-axes-mismatch':'phase-same-landing-foil-axes-mismatch');
 return r;
}
async function phaseProjectedPreselect(p,input){
 const canvas=p.locator('#pws-canvas');
 await canvas.scrollIntoViewIfNeeded({timeout:3500});
 const before=await p.locator('#pws-draft [data-checkpoint]').evaluateAll(els=>els.map(e=>e.dataset.lead??null));
 if(input==='touch'){
  const point=await p.evaluate(async()=>{
   const {projectPhaseWalkStudio}=await import('/src/phase-walk-studio-scene.js');
   const {getStudy,startingDraft}=await import('/src/phase-walk-studio-model.js');
   const el=document.querySelector('#pws-canvas'),r=el.getBoundingClientRect();
   const layout=projectPhaseWalkStudio(Math.round(r.width),Math.round(r.height),getStudy('guide'),{draft:startingDraft('guide'),selectedCheckpoint:0});
   const hit=layout.targets.find(t=>t.value===2);
   if(!hit||hit.w<44||hit.h<44)return null;
   const x=r.left+hit.x,y=r.top+hit.y;
   if(document.elementFromPoint(x,y)!==el)return null;
   return {x,y};
  });
  need(point,'phase-projected-target-not-hittable');
  await p.touchscreen.tap(point.x,point.y);
 }else{
  await canvas.press('Home');await canvas.press('ArrowRight');await canvas.press('ArrowRight');
 }
 need(await p.locator('#pws-checkpoint').inputValue()==='2','phase-projected-preselect-not-observed');
 const after=await p.locator('#pws-draft [data-checkpoint]').evaluateAll(els=>els.map(e=>e.dataset.lead??null));
 need(before.every((x,i)=>x===after[i])&&before.length===after.length,'phase-preselect-mutated-draft');
}
async function phaseLoop(p,input,fallback){
 await waitOn(p,()=>document.querySelectorAll('#pws-draft [data-checkpoint]').length===4);
 if(!fallback)await phaseProjectedPreselect(p,input);
 await phasePrepare(p,input);const modality=fallback?'visual':'audio';
 if(fallback&&!await p.locator('#pws-visual-only').isChecked()){
  if(input==='touch')await p.locator('#pws-visual-only').tap();
  else await p.locator('#pws-visual-only').press('Space');
  need(await p.locator('#pws-visual-only').isChecked(),'visual-alternative-not-selected');
 }
 await phaseStart(p,input);await phaseNaturallyComplete(p);
 await phaseReview(p,input,false,modality);
 const edited=await phaseSet(p,input,2,2);
 need(!await visible(p,'#pws-result')&&!await enabled(p,'#pws-check'),'edit-kept-stale-evidence');
 await phaseStart(p,input);await nap(245);
 const stopped=await metric(p,'#pws-stop',condition('#pws-stop','disabled'),input);
 need(!await visible(p,'#pws-result')&&!await enabled(p,'#pws-check'),'aborted-run-qualified');
 const started=await phaseStart(p,input);await phaseNaturallyComplete(p);
 const review=await phaseReview(p,input,true,modality);
 await noHorizontal(p);
 return {metrics:{commitMs:edited?.ms??null,startMs:started.ms,resultMs:review.ms,stopMs:stopped.ms},focus:{review:review.focus},phaseReviewAxes:{sameLandingOnlyUniformFailed:true,repairedAllPass:true},round:3};
}

async function envelope(p,{room,input,fallback}){
 if(room==='hall'){
  await hallMode(p,input);
  const repeated=[];
  for(let i=0;i<3;i++)repeated.push(await hallCycle(p,input,i+1));
  return {...repeated.at(-1),completedWarmTurns:repeated.length};
 }
 return {...await phaseLoop(p,input,fallback),completedWarmTurns:2,abortedWarmTurns:1};
}

async function renderStage(p,{room,input,windowMs}){
 if(room==='hall'){
  await hallMode(p,input);await metric(p,'#hall-poly-start',condition('#hall-poly-start','text','停止演奏'),input);
  await action(p,'#hall-poly-start',input);
  need(await p.locator('#hall-poly-start').textContent()==='开始演奏','first-stage-warm-stop-not-verified');
  await metric(p,'#hall-poly-start',condition('#hall-poly-start','text','停止演奏'),input);
 }else{
  await phasePrepare(p,input);await phaseStart(p,input);await action(p,'#pws-stop',input);
  need(!await enabled(p,'#pws-check'),'first-stage-warm-run-created-proof');
  await phaseStart(p,input);
 }
 const css=routes[room].canvas;
 await p.locator(css).scrollIntoViewIfNeeded({timeout:3000});
 await waitOn(p,which=>which==='hall'
  ?document.getElementById('hall-phase')?.textContent==='示范周期 1 / 2'
  :document.getElementById('pws-playhead')?.textContent.startsWith('固定轨：第 1 遍'),room,4200);
 const capture=await p.evaluate(w=>window.__warmRoomProbe.watchFrame(w),windowMs);
 if(room==='hall'&&(await p.locator('#hall-poly-start').textContent())==='停止演奏'){
  await action(p,'#hall-poly-start',input);
  need((await p.locator('#hall-poly-start').textContent())==='开始演奏','stage-stop-not-confirmed');
  need(!await visible(p,'#hall-feedback'),'stage-cancel-created-result');
 }else if(room==='phase'&&await enabled(p,'#pws-stop')){
  await action(p,'#pws-stop',input);
  need(!await enabled(p,'#pws-check'),'stage-cancel-created-proof');
 }else capture.issue??='stage-ceased-during-window';
 return capture;
}

async function renderControl(p,input,windowMs,geometry){
 if(!geometry?.visible)return null;
 await waitState(p,'#control-button','visible');
 await p.evaluate(({cssWidth,cssHeight,pixelWidth,pixelHeight})=>window.__warmRoomProbe.controlGeometry(cssWidth,cssHeight,pixelWidth,pixelHeight),geometry);
 await action(p,'#control-button',input);
 await p.locator('#control-canvas').scrollIntoViewIfNeeded();
 const out=await p.evaluate(w=>window.__warmRoomProbe.watchFrame(w),windowMs);
 return out;
}

module.exports={routes,Failure,installProbe,envelope,renderStage,renderControl,phaseReviewRowsMatch};
