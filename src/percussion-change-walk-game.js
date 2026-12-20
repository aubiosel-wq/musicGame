import { getStudy, emptyDraft, update, grade, walkAt, auditionPlan } from './percussion-change-walk-model.js';
import { projectPercussionChangeWalk, hitPercussionChangeWalk, drawPercussionChangeWalk } from './percussion-change-walk-scene.js';
import { makePercussionWalkTransport } from './percussion-change-walk-audio.js';

const option=(val,text)=>Object.assign(document.createElement('option'),{value:String(val??''),textContent:text});
const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const kind={score:'固定乐段',draft:'当前换位',sources:'固定声部提示'};
const phases={home:'钹位',walking:'在路上',setup:'到了，还在准备',ready:'已架好下一个乐器',blocked:'离开动作未执行'};
const convert=k=>k===''?null:Number(k);
export function mountPercussionChangeWalk(root,{back}={}){
 const $=id=>root.querySelector('#pcw-'+id);
 const modes=[...root.querySelectorAll('[data-pcw-study]')],canvas=$('canvas');
 const forced=matchMedia('(forced-colors: active)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const transport=makePercussionWalkTransport();
 let ctx=null,shape=null,study,draft,showing=false,version=0,raf=0,current=null,display=null,received=new Set();
 const text=(k,s)=>{const x=$(k);if(x&&x.textContent!==s)x.textContent=s;};
 const status=s=>text('status',s);
 const tick=t=>'第 '+t+' 格';
 const qname=id=>study.cueCandidates.find(n=>n.id===id)?.label??'未写';
 function clear(){
  $('result').hidden=true;$('result').replaceChildren();delete $('result').dataset.pass;
 }
 function fallback(){
  const owned=document.activeElement===canvas;
  canvas.hidden=$('stage-keys').hidden=true;
  $('fallback').hidden=false;shape=null;
  if(owned&&!document.hidden)$('pad').focus({preventScroll:true});
 }
 function paint(){
  if(!showing||root.hidden)return;
  if(forced.matches){fallback();return;}
  canvas.hidden=false;
  try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
  if(!ctx){fallback();return;}
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const view={pad:$('pad').value||null,draft,play:display,reducedMotion:reduce.matches};
  shape=projectPercussionChangeWalk(w,h,study,view);
  if(!shape||shape.available===false||!shape.targets?.length){fallback();return;}
  $('stage-keys').hidden=false;$('fallback').hidden=true;
  const d=Math.min(2,devicePixelRatio||1);
  const x=Math.round(w*d),y=Math.round(h*d);
  if(canvas.width!==x)canvas.width=x;if(canvas.height!==y)canvas.height=y;
  ctx.setTransform(x/w,0,0,y/h,0,0);
  drawPercussionChangeWalk(ctx,shape,study,view);
 }
 function cancel(message=''){
  version++;transport.stop();
  if(raf)cancelAnimationFrame(raf);
  raf=0;current=display=null;$('stop').disabled=true;
  text('playhead','时间轴未启动。');text('path-note','没有正在进行的换位。');
  if(message)status(message);
  paint();
 }
 function reflect(){
  $('write-pad').disabled=($('pad').value||null)===draft.pad;
  $('write-departure').disabled=convert($('departure').value)===draft.departureTick;
  $('write-cue').disabled=($('cue').value||null)===draft.cueId;
  $('check').disabled=draft.pad===null||draft.departureTick===null||draft.cueId===null;
  text('draft','台位：'+(study.stage.routes[draft.pad]?.label??'未写')+'；离开：'+
   (draft.departureTick===null?'未写':tick(draft.departureTick))+'；提示来源：'+qname(draft.cueId)+'。');
  text('proof','实际音频完整呈现：'+(received.size?[...received].map(k=>kind[k]).join('、'):'尚无')+'。不等于真实听辨。');
  paint();
 }
 function selections(){
  $('pad').value=draft.pad??'';$('departure').value=String(draft.departureTick??'');$('cue').value=draft.cueId??'';
 }
 function readStudy(id='guide'){
  cancel();study=getStudy(id);draft=emptyDraft(id);received=new Set();clear();
  for(const t of modes)t.setAttribute('aria-pressed',String(t.dataset.pcwStudy===id));
  $('pad').replaceChildren(option(null,'未写'),...Object.values(study.stage.routes).map(r=>option(r.id,r.label)));
  $('departure').replaceChildren(option(null,'未写'),...study.departures.map(n=>option(n,tick(n)+' · '+(n*study.tickMs)+' 毫秒')));
  $('cue').replaceChildren(option(null,'未写'),...study.cueCandidates.map(n=>option(n.id,n.label+' · '+tick(n.atTick))));
  text('brief',study.title+' · '+study.meter+'，每格 250 毫秒。钹的主动演奏从第 8 格到第 '+study.hand.endTick+
   ' 格开始前，合成余声可到第 '+study.cymbalEndsAt+' 格。本谱指定从第 '+study.cueWindowStart+' 格起找实际提示声；小军鼓固定第 '+study.reentry.atTick+' 格单击。');
  const rows=$('source-text');
  if(rows)rows.replaceChildren(...study.cueCandidates.map(n=>make('li',n.label+' · '+tick(n.atTick)+
    '，对应到第 '+n.endTick+' 格。')));
  selections();status('选台位、动身时点和一条实际提示，分别写入。');reflect();
 }
 function change(k){
  const types={pad:'pad',departure:'depart',cue:'cue'};
  const value=k==='departure'?convert($(k).value):$(k).value||null;
  const next=update(study.id,draft,{type:types[k],value});
  if(!next||next===draft)return;
  cancel();draft=next;received.delete('draft');clear();
  selections();status('已写入。需要听对照时，请主动使用试听。');reflect();
 }
 function assess(){
  if($('check').disabled)return;
  const s=grade(study.id,draft),box=$('result');
  const diagnoses={
   'hands-occupied':'出发太早：此时仍在主动演奏；不会让换位动作抹去原来的声音。',
   'late-for-entry':'就位超过固定入拍，下一件乐器不发声，也不会补一个晚到的音。',
   'cue-not-live-in-window':'提示来源不属于指定的真实声部时窗；小字提示不能增加声音，早到的另一声部也不是本题提示。',
   'late-for-cue':'就位晚于所选提示的起点；下一件乐器可能依然准时发声，但不能反推你在场听到了提示。',
  };
  const bullets=[['stage','台位已写入'],['holdReleased','动身时主动演奏已结束'],['source','指定时窗与真实提示声部'],['reentry','按谱固定入拍']];
  box.replaceChildren(make('h3',s.passed?'换位条件符合本谱':'这项安排还需要核对'),
   ...bullets.map(([k,t])=>make('p',t+'：'+(s[k]?'符合':'需核对')+'。')));
  if(s.readyTick!==null)box.append(make('p','该走法在'+tick(s.arrivalTick)+'到台位；'+tick(s.readyTick)+'完成准备。'));
  if(s.source)box.append(make('p','所选提示起音前已准备：'+(s.readyForCue?'是':'否')+'。'));
  if(s.missedReason)box.append(make('p',diagnoses[s.missedReason]??'请先写齐三项。'));
  box.append(make('p','这是原创谱例与软件时钟，不评价真实合奏、乐器控制或场地速度。'));
  box.dataset.pass=String(s.passed);box.hidden=false;box.focus();
 }
 const touches=(on,t)=>on.startMs<=t&&t<on.endMs;
 async function play(scope){
  if(!showing||root.hidden)return;
  const plan=auditionPlan(study.id,scope==='draft'?draft:null,scope);
  if(!plan)return;
  cancel();
  const key=version,quiet=$('visual-only').checked;
  const actualDraft=draft;
  $('stop').disabled=false;
  status(quiet?'仅看走位与谱面，不产生实际声音。':'等待本地音频时钟。');
  const clock=()=>{
   if(version!==key||!current)return;
   const ms=current.elapsed();
   if(ms===null){cancel('呈现中断，不计本轮。');return;}
   if(quiet&&ms>=plan.durationMs){cancel('静默预演结束，不记试听。');return;}
   if(ms>=0&&ms<plan.durationMs){
    const t=ms/study.tickMs, poseMs=reduce.matches?Math.floor(t*2)*study.tickMs/2:ms;
    const pose=scope==='draft'?walkAt(study.id,actualDraft,poseMs):null;
    const active=plan.events.filter(e=>touches(e,ms));
    const handBusy=scope!=='sources'&&t>=study.hand.atTick&&t<study.hand.endTick;
    const cymbalRinging=active.some(e=>e.role==='cymbal');
    const cues=active.filter(e=>e.role==='source').map(e=>e.id);
    const reentry=active.some(e=>e.role==='snare');
    display={scope,elapsedMs:ms,pose,visual:quiet,handBusy,cymbalRinging,cueActive:cues.length>0,reentryActive:reentry};
    text('playhead',kind[scope]+' · '+tick(Math.floor(t))+(quiet?' · 静默预演':''));
    text('path-note',(pose?phases[pose.phase]+'。':'')+(handBusy?'原谱正在主动演奏钹。':'')+
     (cymbalRinging?(quiet?'谱上还有钹的余振。':'当前合成钹仍在发声。'):'')+
     (cues.length?'声部：'+cues.map(qname).join('、')+'。':'')+
     (reentry?(quiet?'原谱固定小军鼓时点。':'实际合成小军鼓起音。'):''));
    paint();
   }
   raf=requestAnimationFrame(clock);
  };
  if(quiet){
   const a=performance.now();current={elapsed:()=>performance.now()-a};raf=requestAnimationFrame(clock);
   return;
  }
  try{
   const next=await transport.start(plan,done=>{
    if(version!==key)return;
    if(done&&(scope!=='draft'||Object.values(actualDraft).every(x=>x!==null)))received.add(scope);
    cancel(done?'实际呈现完整结束。':'声音中断，没有新回执。');reflect();
   });
   if(version!==key)return;
   if(!next){cancel('没有开始音频。');return;}
   current=next;status('正在呈现'+kind[scope]+'。');raf=requestAnimationFrame(clock);
  }catch{if(version===key)cancel('本地无法合成声音；可改用静默预演和文字核对。');}
 }
 for(const x of modes)x.addEventListener('click',()=>{if(study.id!==x.dataset.pcwStudy)readStudy(x.dataset.pcwStudy);});
 for(const k of ['pad','departure','cue']){
  $(k).addEventListener('change',reflect);$('write-'+k).addEventListener('click',()=>change(k));
 }
 $('back').addEventListener('click',()=>back?.());
 $('check').addEventListener('click',assess);
 $('reset').addEventListener('click',()=>readStudy(study.id));
 $('play-draft').addEventListener('click',()=>void play('draft'));
 $('play-score').addEventListener('click',()=>void play('score'));
 $('play-sources')?.addEventListener('click',()=>void play('sources'));
 $('stop').addEventListener('click',()=>cancel('已停止，本轮不计为试听。'));
 $('visual-only').addEventListener('change',()=>cancel('已切换呈现方式。'));
 function choosePad(value){
  if(!study.stage.routes[value])return;
  $('pad').value=value;reflect();status('预选'+study.stage.routes[value].label+'，未写。');
 }
 canvas.addEventListener('click',e=>{
  if(!e.isTrusted||e.button!==0||current||!shape)return;
  const b=canvas.getBoundingClientRect(),hit=hitPercussionChangeWalk(shape,e.clientX-b.left-canvas.clientLeft,e.clientY-b.top-canvas.clientTop);
  if(hit?.kind==='pad')choosePad(hit.value);
 });
 canvas.addEventListener('keydown',e=>{
  if(current||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
  const pad=e.key==='ArrowLeft'?'west':e.key==='ArrowRight'?'east':null;
  if(pad){e.preventDefault();choosePad(pad);}
 });
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('stop').disabled){e.preventDefault();cancel('已停止。');}});
 document.addEventListener('visibilitychange',()=>{if(showing&&document.hidden)cancel('离开可见页面，已停止。');});
 forced.addEventListener?.('change',paint);reduce.addEventListener?.('change',paint);
 if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
 else window.addEventListener('resize',paint);
 readStudy();
 return {
  show({visualOnly=false}={}){showing=true;root.hidden=false;if(visualOnly)$('visual-only').checked=true;reflect();$('transport').focus();},
  hide(){showing=false;cancel();root.hidden=true;},
  resetVisit(){readStudy();$('visual-only').checked=false;},
 };
}
