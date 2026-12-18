import {ROUNDS,SLOTS,TUNING_START_CENTS,emptyDraft,referencePlan,draftPlan,grade,blindMeta,notationEvidence} from './jins-listening-arc-model.js';
import {arcPlayback} from './jins-listening-arc-audio.js';
import {mountJinsArc} from './jins-listening-arc-scene.js';
const $=id=>document.getElementById('ja-'+id),mk=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const guide=['guideRast','guideBayati'];
const transfer=Math.random()<.5?['transferRast','transferBayati']:['transferBayati','transferRast'];
// Match absolute register across both held examples within a session.
const transferAxis=Math.random()<.5?'F3':'F4';
const labels={rast:'Jins Rast',bayati:'Jins Bayati',span:'局部试听位',full:'整段试听位'};
const sources=[
 ['MaqamWorld：Jins Rast','https://www.maqamworld.com/en/jins/rast.php'],
 ['Jins Bayati','https://www.maqamworld.com/en/jins/bayati.php'],
 ['Sami Abu Shumays：相对音准说明','https://tuning.ableton.com/arabic-maqam/maqam-guide/'],
 ['Berklee PSHR-270 课程背景','https://college.berklee.edu/courses/pshr-270'],
];
$('source-note').append('参考：');
sources.forEach(([label,href],i)=>{
 if(i)$('source-note').append('；');
 const link=mk('a',label);link.href=href;$('source-note').append(link);
});
$('source-note').append('。本课数字是原创比较材料，不是参考资料的调音表。');

const states=Object.fromEntries([...guide,...transfer].map(id=>[id,{
 draft:emptyDraft(),slot:0,returnSlot:0,repair:TUNING_START_CENTS,returnPitch:'',station:'full',spanFrom:0,spanTo:2,
 editor:false,textRevealed:false,referenceFinished:false,
}]));
const chooseMode={guide:0,transfer:0},guidePassed=new Set();
let mode='guide',token=0,audition=false,playingRef=false,owner=null,hidden=document.hidden;
const audio=arcPlayback(),forced=matchMedia('(forced-colors: active)'),canvas=$('canvas');
const id=()=>((mode==='guide'?guide:transfer)[chooseMode[mode]]);
const r=()=>ROUNDS[id()],s=()=>states[id()],activeAxis=()=>mode==='guide'?'C4':transferAxis;
const stage=mountJinsArc(canvas,{
 onPick(action){
  if(playingRef||!s().editor)return;
  if(action.kind==='station')station(action.id);
  else if(action.kind==='slot')select(action.i);
 },
 onStep(delta){if(!playingRef&&s().editor)select(s().slot+delta);},
});
function presentation(){
 const can=Boolean(stage&&!forced.matches);
 canvas.hidden=!can;$('fallback').hidden=can;
 if(!can||hidden)stage?.suspend();
 view();
 if(can&&!hidden)stage.resume();
}
forced.addEventListener?.('change',presentation);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional */}
const slots=()=>Array.from({length:SLOTS},(_,i)=>new Option('格 '+(i+1),String(i)));
$('slot').replaceChildren(...slots());$('return-slot').replaceChildren(...slots());
$('span-first').replaceChildren(...Array.from({length:SLOTS-1},(_,i)=>new Option('从第 '+(i+1)+' 格',String(i))));
$('span-last').replaceChildren(...Array.from({length:SLOTS-1},(_,i)=>new Option('含第 '+(i+2)+' 格',String(i+2))));
$('choice').replaceChildren(new Option('比较后再选名称',''),new Option(labels.rast,'rast'),new Option(labels.bayati,'bayati'));
Object.assign($('repair-cents'),{min:'250',max:'450',step:'1',inputMode:'numeric'});
const pitches=[0,126,204,294,330,356,498,702];
$('return-pitch').replaceChildren(new Option('未选择相对音高',''),...pitches.map(n=>new Option('相对基准 '+n+' 音分',String(n))));
function view(){
 if(hidden||canvas.hidden||!stage)return;
 const q=s(),phase=!q.editor||playingRef?'sealed':'draft';
 if(phase==='sealed')stage.render({phase:'sealed'});
 else stage.render({phase:'draft',station:q.station,selectedSlot:q.slot,repairSlot:q.draft.neutralAt,returnSlot:q.draft.returnAt,spanFrom:q.spanFrom,spanTo:q.spanTo});
}
const n=v=>Number.isInteger(v)&&v>=0&&v<SLOTS;
const val=(i,mark)=>n(i)?'第 '+(i+1)+' 格 · '+mark+' 音分':'尚未写入';
function editState(){
 const q=s();
 $('slot').value=String(q.slot);$('repair-cents').value=String(q.repair);$('return-slot').value=String(q.returnSlot);
 $('return-pitch').value=q.returnPitch;$('choice').value=q.draft.family??'';
 $('edit-open').setAttribute('aria-pressed',String(q.editor&&!playingRef));
 $('station-span').setAttribute('aria-pressed',String(q.station==='span'));
 $('station-full').setAttribute('aria-pressed',String(q.station==='full'));
 $('span-first').value=String(q.spanFrom);$('span-last').value=String(q.spanTo);
 $('position').textContent=playingRef?'原题正在试听，舞台不显示目标事件。':q.editor?'正在看第 '+(q.slot+1)+' 格 · '+labels[q.station]+'。':'目前是封闭的原题画面。开始草稿后才能在舞台放置自己的标记。';
 $('draft-text').textContent='中性音标记：'+val(q.draft.neutralAt,q.draft.neutralCents)+'；归音标记：'+val(q.draft.returnAt,q.draft.centerCents)+'。';
 $('repair-clear').disabled=!n(q.draft.neutralAt);
 $('return-clear').disabled=!n(q.draft.returnAt);
 const can=draftPlan(r(),activeAxis(),q.draft)?.events.some(e=>e.kind==='tone');
 $('draft-audio').disabled=!can;
 const local=draftPlan(r(),activeAxis(),q.draft,{span:[q.spanFrom,q.spanTo]})?.events.some(e=>e.kind==='tone');
 $('span-audio').disabled=!local;
 view();
}
function clear(){
 $('result').textContent='';delete $('result').dataset.pass;delete $('result').dataset.mode;$('errors').replaceChildren();
}
function stop(message='',focus=false){
 ++token;audio.stop();audition=false;playingRef=false;
 if(focus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;
 if(message)$('audio').textContent=message;
 editState();
}
function onEdit(){
 const q=s();q.editor=true;clear();
 if(audition)stop('草稿已更改，之前的试听已停止。');
}
function select(i){
 if(n(i)){s().slot=i;s().editor=true;editState();}
}
function station(which){
 if(!['span','full'].includes(which))return;
 s().station=which;s().editor=true;editState();
}
function setup(){
 const a=r(),q=s(),meta=blindMeta(a);
 $('title').textContent=mode==='guide'?'导练 · '+labels[a.family]:'独立换例 · '+(chooseMode.transfer+1);
 $('info').textContent=(mode==='guide'?'这是给定名称的教学例。':'原题标题不提示是哪一类片段。')+'两次任务：定位中性音并设置相对音高，找出回到中心的时间与音高。每格 '+meta.step+' 秒。';
 $('guide').setAttribute('aria-pressed',String(mode==='guide'));
 $('transfer').disabled=guidePassed.size<guide.length;
 $('transfer').setAttribute('aria-pressed',String(mode==='transfer'));
 $('next').textContent=mode==='guide'?'下一份导练':'换一个独立例';
 $('next').hidden=false;
 $('state').textContent=q.editor?'草稿可继续修订。':'位置与频率没有预填。';
 editState();
}
function change(target,advance=false){
 if(target==='transfer'&&$('transfer').disabled||!advance&&target===mode)return;
 stop('已换例，不会自动发声。');
 $('reveal').open=false;$('evidence').replaceChildren();$('reveal-status').textContent='';
 if(advance)chooseMode[target]=(chooseMode[target]+1)%2;
 mode=target;clear();setup();
}
function evidence(){
 const el=$('evidence');el.replaceChildren();
 if(!$('reveal').open)return;
 const a=r(),q=s(),plan=referencePlan(a,activeAxis(),{countIn:0});
 q.textRevealed=true;clear();
 $('reveal-status').textContent='已转入谱面与相对频率校对；这场不再记作完全未见的试听输入。';
 const exportData=notationEvidence(a,activeAxis());
 const lines=Array.isArray(exportData)?exportData:Array.isArray(exportData?.events)?exportData.events:plan.events;
 const list=mk('ul','');
 for(const m of lines)if((!m.kind||m.kind==='tone')&&Number.isFinite(m.cents)){
  list.append(mk('li','第 '+(m.at+1)+' 格 · 长 '+m.length+' 格 · 基准上 '+m.cents+' 音分'+(Number.isFinite(m.hz)?'（'+m.hz.toFixed(3)+' Hz）':'')));
 }
 el.append(mk('p','以下是当前合成例的音符记录。仍需自己识别片段类别和回到中心的时点。'),list);
}
async function listen(kind,trigger){
 stop();
 if($('muted').checked){$('audio').textContent='静音，未触发音频。可选择校对模式。';return;}
 const a=r(),q=s();
 const whole=kind==='reference',partial=kind==='span';
 const name=whole?'原题':partial?'草稿中选中的时段':'完整的自写草稿';
 const plan=whole?referencePlan(a,activeAxis(),{countIn:2}):draftPlan(a,activeAxis(),q.draft,partial?{span:[q.spanFrom,q.spanTo]}:{});
 if(!plan?.events.some(e=>e.kind==='tone')){$('audio').textContent='这个草稿范围没有可发声的标记。';return;}
 const now=token;owner=trigger;audition=true;playingRef=whole;
 $('stop').disabled=false;$('audio').textContent='正在启动'+name+'。';editState();
 try{
  const started=await audio.play(plan,()=>{
   if(now!==token)return;
   if(whole)q.referenceFinished=true;
   stop(name+'播放结束。',true);
  });
  if(started&&now===token)$('audio').textContent='正在试听'+name+'。';
 }catch{if(now===token)stop('浏览器无法播放这次试听；可重试或进入原生文字校对。',true);}
}
function range(e){
 const q=s();
 const asked=e.currentTarget===$('span-last')?Number(e.currentTarget.value)-2:Number(e.currentTarget.value);
 q.spanFrom=Math.max(0,Math.min(SLOTS-2,asked));q.spanTo=q.spanFrom+2;
 q.station='span';q.editor=true;editState();
}
$('guide').addEventListener('click',()=>change('guide'));$('transfer').addEventListener('click',()=>change('transfer'));
$('next').addEventListener('click',()=>change(mode,true));
$('edit-open').addEventListener('click',()=>{s().editor=!s().editor;editState();if(s().editor)$('slot').focus({preventScroll:true});});
$('station-span').addEventListener('click',()=>station('span'));$('station-full').addEventListener('click',()=>station('full'));
$('slot').addEventListener('change',e=>select(Number(e.currentTarget.value)));
$('return-slot').addEventListener('change',e=>{s().returnSlot=Number(e.currentTarget.value);s().editor=true;editState();});
$('span-first').addEventListener('change',range);$('span-last').addEventListener('change',range);
$('repair-cents').addEventListener('input',e=>{s().repair=e.currentTarget.value;});
$('return-pitch').addEventListener('change',e=>{s().returnPitch=e.currentTarget.value;});
$('choice').addEventListener('change',e=>{onEdit();s().draft.family=e.currentTarget.value||null;editState();});
$('repair-apply').addEventListener('click',()=>{
 const q=s(),pitch=$('repair-cents').valueAsNumber;
 if(!Number.isInteger(pitch)||pitch<250||pitch>450){$('state').textContent='中性音位置请填入 250 至 450 音分的整数（本练习刻度）。';return;}
 onEdit();q.repair=pitch;q.draft.neutralAt=q.slot;q.draft.neutralCents=pitch;
 $('state').textContent='已写入中性音的第 '+(q.slot+1)+' 格。';editState();
});
$('return-apply').addEventListener('click',()=>{
 const q=s();
 if(q.returnPitch===''){$('state').textContent='需选择归音相对于布置基准的音高。';return;}
 if(q.returnSlot>=SLOTS-1){$('state').textContent='归音试奏需要连续两格，请不要从最后一格开始。';return;}
 onEdit();q.draft.returnAt=q.returnSlot;q.draft.centerCents=Number(q.returnPitch);
 $('state').textContent='已写入回到中心的第 '+(q.returnSlot+1)+' 格。';editState();
});
$('repair-clear').addEventListener('click',()=>{
 onEdit();s().draft.neutralAt=null;s().draft.neutralCents=null;$('slot').focus({preventScroll:true});editState();
});
$('return-clear').addEventListener('click',()=>{
 onEdit();s().draft.returnAt=null;s().draft.centerCents=null;$('return-slot').focus({preventScroll:true});editState();
});
$('reset').addEventListener('click',()=>{
 onEdit();const q=s();q.draft=emptyDraft();q.slot=q.returnSlot=0;q.repair=TUNING_START_CENTS;q.returnPitch='';
 $('state').textContent='已清草稿。曾经显示过的文字本场仍记为校对。';editState();
});
$('reference').addEventListener('click',e=>listen('reference',e.currentTarget));
$('draft-audio').addEventListener('click',e=>listen('draft',e.currentTarget));
$('span-audio').addEventListener('click',e=>listen('span',e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(audition)stop('已停止试听。');});
$('reveal').addEventListener('toggle',evidence);
const reasons={family:'片段类别和原题不一致。',neutralTime:'中性音的时间位置不一致。',tuning:'比较中性音相对基准的宽窄；这里不代替真实演奏者的音准。',returnTime:'中心回归的时间不一致。',centerPitch:'中心归音不正确。'};
$('grade').addEventListener('click',()=>{
 clear();const q=s(),g=grade(r(),q.draft);
 const route=q.textRevealed?'notation':q.referenceFinished?'whole-reference-input':'draft-only';
 $('result').dataset.pass=String(g.pass);$('result').dataset.mode=route;
 $('result').textContent=(route==='notation'?'文字证据校对':route==='whole-reference-input'?'完整播放后的作答':'未完整播放的草稿')+(g.pass?'通过。':'仍有证据不合本例。');
 $('errors').replaceChildren(...g.issues.map(k=>mk('li',reasons[k]||'还需要核对标记。')));
 if(g.pass&&mode==='guide'){
  guidePassed.add(id());
  if(guidePassed.size===guide.length)$('transfer').disabled=false;
 }
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&audition){e.preventDefault();stop('已停止。',true);}});
const leave=()=>{hidden=true;stage?.suspend();stop();};
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{hidden=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{hidden=false;presentation();});
presentation();setup();
