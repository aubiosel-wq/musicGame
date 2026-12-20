import {CASES,publicMeta,newDraft,put,clear,reductionScore,auditionPlan,grade} from './foreground-reduction-desk-model.js';
import {mountForegroundDesk,printedForegroundScore} from './foreground-reduction-desk-scene.js';
import {foregroundAudio} from './foreground-reduction-desk-audio.js';
const $=id=>document.getElementById('frd-'+id);
const make=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e;};
const set=(id,t)=>{if($(id).textContent!==t)$(id).textContent=t;};
const forced=matchMedia('(forced-colors: active)'),audio=foregroundAudio(),voiceLabel={upper:'上声部',inner:'内声部',bass:'低音'};
let id='guide',unlocked=false,scoreCase,meta,draft,frame,lane='upper',sourceId='',route='all',stage,away=false,raf=0,
 seq=0,working=false,owner=null,openedAudio=false,lastDrawnDraft=null,lastMetaId=null;
const source=k=>meta.events.find(n=>n.id===k);
const windowAt=k=>meta.frames.find(n=>n.id===k);
const row=(f,l)=>draft.rows.find(n=>n.frame===f&&n.lane===l);
const token=e=>voiceLabel[e.voice]+' '+e.note+' · 第 '+e.bar+' 小节第 '+e.beat+' 拍';
const labeled=(el,value,label)=>{const opt=make('option',label);opt.value=value;el.append(opt);};

function reflect(){
 $('guide').setAttribute('aria-pressed',String(id==='guide'));
 $('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 $('frame').value=frame;$('lane').value=lane;$('source-event').value=sourceId;$('stem').value=route;
 const w=windowAt(frame),e=source(sourceId);
 set('selection',e?'原谱 '+e.id+' · '+voiceLabel[e.voice]+' '+e.note+' · 第 '+e.bar+' 小节第 '+e.beat+' 拍':'尚未选择原谱事件；固定键不会自行写入。');
 $('commit').disabled=!e||!w;$('remove').disabled=!row(frame,lane);
 if(lastDrawnDraft!==draft){
  const cage=$('reduction'),before=cage.querySelector('.frd-tray');
  const previous=lastMetaId===meta.id?(before?.scrollLeft??0):0;
  const display=printedForegroundScore(meta,reductionScore(scoreCase,draft));
  cage.replaceChildren(display.reduction);
  const tray=cage.querySelector('.frd-tray');
  if(tray&&previous>0)tray.scrollLeft=previous;
  $('reduction-text').replaceChildren(...display.reductionText.map(x=>make('li',x)));
  lastDrawnDraft=draft;lastMetaId=meta.id;
 }
 if(!away)stage?.render({meta,draft,frame,lane,sourceId});
}
function clearResult(){set('result','');delete $('result').dataset.pass;$('errors').replaceChildren();}
function stop(message='',returnFocus=false){
 seq++;audio.stop();working=false;
 if(returnFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(message)set('audio',message);
}
function rebuild(){
 scoreCase=CASES[id];meta=publicMeta(scoreCase);draft=newDraft(scoreCase);
 frame=meta.frames[0]?.id??'';lane='upper';route='all';sourceId='';openedAudio=false;
 const display=printedForegroundScore(meta,reductionScore(scoreCase,draft));
 $('score').replaceChildren(display.svg);
 $('score-text').replaceChildren(...display.description.map(x=>make('li',x)));
 $('frame').replaceChildren();
 for(const w of meta.frames)labeled($('frame'),w.id,w.label);
 const options=$('source-event');options.replaceChildren();labeled(options,'','选择原谱中的事件');
 for(const v of ['upper','inner','bass']){
  const g=make('optgroup');g.label=voiceLabel[v];
  for(const e of meta.events.filter(n=>n.voice===v))labeled(g,e.id,token(e));
  options.append(g);
 }
 set('title',meta.title);
 set('brief',id==='guide'?'先找出两个外声部在分解和弦中的真实支撑音。窗口不是重写节奏的网格：你只能选择原谱里确实发生的事件。':'原谱换到新调与拍号。判定按本题的乐句、调性支撑和实际声部，不用上一轮的音高照搬。');
 clearResult();reflect();
}
function target(f,l){
 if(working)stop('改变了当前窗口，不自动播放。');
 frame=f;lane=l;sourceId=row(f,l)?.sourceId??'';reflect();
}
$('frame').addEventListener('change',e=>target(e.currentTarget.value,lane));
$('lane').addEventListener('change',e=>target(frame,e.currentTarget.value));
$('source-event').addEventListener('change',e=>{sourceId=e.currentTarget.value;reflect();});
$('stem').addEventListener('change',e=>{if(working)stop('改变试听声部，不自动播放。');route=e.currentTarget.value;reflect();});
$('commit').addEventListener('click',()=>{
 const updated=put(scoreCase,draft,{frame,lane,sourceId});
 if(updated===draft){set('state','这个事件无法写入当前窗口。');return;}
 if(working)stop('已修改草稿并停止旧试听。');
 draft=updated;clearResult();set('state','已引用真实原谱事件。其音高、进入时点和声部不被重新编码。');reflect();
});
$('remove').addEventListener('click',()=>{
 if(!row(frame,lane))return;
 if(working)stop('已移除草稿事件，旧试听停止。');
 draft=clear(scoreCase,draft,frame,lane);sourceId='';clearResult();reflect();
});
$('reset').addEventListener('click',()=>{stop('已清空草稿，不自动播放。');rebuild();set('state','原谱保留，草稿已清空。');});
for(const k of ['guide','transfer'])$(k).addEventListener('click',()=>{
 if(id===k||(k==='transfer'&&!unlocked))return;
 stop('已换新谱，不自动播放。');id=k;set('state','');rebuild();
});
async function listen(mode,button){
 stop();
 if($('muted').checked){set('audio','静音：没有播放；仍可根据原谱和事件检查。');return;}
 const plan=auditionPlan(scoreCase,draft,{mode,voice:route});
 if(!plan?.events.length){set('audio','这版选定声部没有可播的事件。');return;}
 const label=(mode==='source'?'完整原谱':'我的还原')+' · '+(route==='all'?'全部声部':voiceLabel[route]);
 const guard=seq;working=true;owner=button;$('stop').disabled=false;set('audio','正在启动：'+label+'。');
 try{
  if(await audio.play(plan,()=>{if(guard===seq)stop(label+'播放结束。',true);})&&guard===seq){
   openedAudio=true;set('audio','正在试听：'+label+'。');
  }
 }catch{if(guard===seq)stop('无法启动本地合成音。',true);}
}
$('play-source').addEventListener('click',e=>listen('source',e.currentTarget));
$('play-draft').addEventListener('click',e=>listen('draft',e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(working)stop('静音设置改变，已停止。');});
const causes={'missing-cell':'未放入原谱事件','foreign-voice':'实际声部不对；更改标签不会改变原声部',
 'missed-cue-onset':'原谱的实际进入太早或太晚，不是本窗口要保留的支撑位置',
 'wrong-harmonic-tone':'未形成要求的外声支撑','duplicate-source':'同一原谱事件不可重复当作两个结构音',
 'outside-window':'实际原谱时点不在此窗口','no-leading-tone-to-tonic':'终结前的导音没有在上声部真实解决到主音',
 'closure-not-grounded':'终结时上声部与真正低音未同时到达','invalid-row':'有无效的引用记录',
 'duplicate-cell':'同一格有重复的引用记录','invalid-draft':'这份草稿不属于当前原谱'};
$('check').addEventListener('click',()=>{
 const result=grade(scoreCase,draft,{evidence:openedAudio?'audition-assisted':'notated'});
 $('result').dataset.pass=String(result.pass);
 set('result',(result.pass?'这是一份符合本题窗口和外声条件的还原；还可以尝试其他可成立的版本。':'有些引用不能构成本题需要的外声支撑。')+
  (openedAudio?' 本轮已主动启动过试听，不推断实际听辨。':' 本轮按谱面与来源核对，没有试听记录。'));
 $('errors').replaceChildren(...result.issues.map(i=>{
  const w=windowAt(i.frame);
  return make('li',(w?w.label+' · ':'')+(voiceLabel[i.lane]??'')+'：'+(causes[i.code]??'请核对真实声部和原谱时点。'));
 }));
 if(result.pass&&id==='guide'){unlocked=true;reflect();}
});
stage=mountForegroundDesk($('canvas'),{onPick:event=>{
 if(event.kind==='window')target(event.frame,event.lane??lane);
 else if(event.kind==='source'&&source(event.sourceId)){sourceId=event.sourceId;reflect();}
}});
function presentation(){
 const native=forced.matches||stage?.available===false;
 $('canvas').hidden=native;$('fallback').hidden=!native;
 if(native||document.querySelector('#frd-base')?.hidden)stage?.suspend?.();else if(!away)stage?.resume?.();
}
function park(){
 if(raf)cancelAnimationFrame(raf);raf=0;
 if(away)return;away=true;stage?.suspend?.();stop('已离开，不自动播放。');
}
function returnRoom(){
 away=false;presentation();if(raf)cancelAnimationFrame(raf);
 raf=requestAnimationFrame(()=>{raf=0;if(!away&&!document.hidden)reflect();});
}
addEventListener('pagehide',park);addEventListener('pageshow',returnRoom);
document.addEventListener('visibilitychange',()=>{if(document.hidden)park();else returnRoom();});
addEventListener('keydown',e=>{if(e.key==='Escape'&&working){e.preventDefault();stop('已停止。',true);}});
forced.addEventListener?.('change',presentation);
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)$('muted').checked=true;}catch{/* preference unavailable */}
presentation();rebuild();

const nestedEntry=document.querySelector('#nvl-open'), nestedRoot=document.querySelector('#nvl-root');
const oldReduction=document.querySelector('#frd-base'), oldReductionSkip=document.querySelector('.frd-skip');
let nestedBench=null, nestedOpening=false, nestedVisit=0;
function closeNestedBench(restoreFocus=false){
 nestedVisit++;
 if(!nestedBench||nestedRoot.hidden)return;
 nestedBench.hide();oldReduction.hidden=false;
 nestedEntry.setAttribute('aria-expanded','false');
 oldReductionSkip.href='#frd-stage';oldReductionSkip.textContent='跳到原谱轨台';
 presentation();reflect();
 if(restoreFocus)nestedEntry.focus();
}
nestedEntry.addEventListener('click',async()=>{
 if(nestedOpening||!nestedRoot.hidden)return;
 nestedOpening=true;const ticket=++nestedVisit;
 stop('已经停下旧练习的试听。');
 try{
  if(!nestedBench){
   const {mountNestedVoiceLinks}=await import('./nested-voice-links-game.js');
   nestedBench=mountNestedVoiceLinks(nestedRoot,{back:()=>closeNestedBench(true)});
  }
  if(ticket!==nestedVisit||document.hidden)return;
  oldReduction.hidden=true;stage?.suspend?.();
  nestedEntry.setAttribute('aria-expanded','true');
  oldReductionSkip.href='#nvl-transport';oldReductionSkip.textContent='跳到声部层级试听与编辑';
  nestedBench.show({visualOnly:$('muted').checked});
 }catch{
  if(ticket!==nestedVisit||document.hidden)return;
  closeNestedBench(false);oldReduction.hidden=false;nestedEntry.focus();
  set('audio','暂时不能打开声部层级台；原还原练习仍可继续。');
 }finally{nestedOpening=false;}
});
function coldNestedBench(){closeNestedBench();nestedBench?.resetVisit();}
addEventListener('pagehide',coldNestedBench);
addEventListener('pageshow',e=>{if(e.persisted)coldNestedBench();});
