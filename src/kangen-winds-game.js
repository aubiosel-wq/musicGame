import {SCOPE,SOURCES,ROUNDS,blindMeta,candidateTicks,emptyDraft,grade,referencePlan,comparisonPlan,textEvidence,reviewEvidence} from './kangen-winds-model.js';
import {mountKangen} from './kangen-winds-scene.js';
import {kangenAudio} from './kangen-winds-audio.js';
const $=id=>document.getElementById('kw-'+id);
const text=(tag,t)=>Object.assign(document.createElement(tag),{textContent:t});
const stations=['A','B','C'],roles=[['opening','opening'],['reed','joining'],['support','sustaining']],ticksNotes=[['entry','entryTick'],['breath','breathTick']];
const forced=matchMedia('(forced-colors: active)'),audio=kangenAudio(),canvas=$('canvas');
const state=Object.fromEntries(['guide','transfer'].map(id=>[id,{hearing:{draft:emptyDraft(),referenceCompleted:false},text:{draft:emptyDraft()}}]));
const admit={hearing:false,text:false};
let mode='guide',path='hearing',position='B',marker='entry',busy=false,playType=null,revision=0,owner=null,outOfView=document.hidden;
const r=()=>ROUNDS[mode],round=()=>blindMeta(r()),q=()=>state[mode][path],draft=()=>q().draft;
const copy={
 'station-roles':'三种功能的声道对应尚未齐全。听开头、稍后加入的第二条线，以及旁边持续发声的多音层。',
 'entry-window':'加入位置还不对。后加入声道第一次进入，不等于整段里最响的一刻。',
 'interior-reed-gap':'这个位置不是加入之后、只有第二条旋律线出现中断的窗内。区别开始之前和正式加入之后的停顿。',
};
const scope=document.createElement('details'),citations=text('p','官方教学资料：');
scope.append(text('summary','读历史语境与合成演示边界'),text('ul',''),citations);
scope.querySelector('ul').append(...SCOPE.map(x=>text('li',x)));
for(const [key,label] of [
 ['kangen','日本艺术文化振兴会 · 管絃'],['hichiriki','篳篥'],['sho','笙'],['shogaContext','唱歌与声部'],['forms','宫内厅 · 雅乐形式'],['university','东京艺术大学 · 邦乐']]){
 const a=text('a',label);a.href=SOURCES[key];citations.append(a,'　');
}
$('brief').after(scope);
const stage=mountKangen(canvas,{
 onPick(a){if(a.kind==='station')move(a.station);else if(a.kind==='tick')mark(marker==='entry'?'entryTick':'breathTick',a.tick);},
 onStep(delta){const candidate=stations[stations.indexOf(position)+delta];if(candidate)move(candidate);},
});
function draw(){
 if(!stage||outOfView||canvas.hidden)return;
 stage.render({station:position,ticks:round().ticks,selectedTick:marker==='entry'?draft().entryTick:draft().breathTick,marker});
}
function presentation(){
 const shown=!!stage&&!forced.matches;canvas.hidden=!shown;$('fallback').hidden=shown;
 if(!shown||outOfView)stage?.suspend();
 draw();if(shown&&!outOfView)stage.resume();
}
forced.addEventListener?.('change',presentation);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional preference */}
function line(t){return t.toFixed(t%1===0?0:1);}
function clearGrade(){
 $('result').textContent='';delete $('result').dataset.pass;delete $('result').dataset.route;
 $('errors').replaceChildren();
}
function settings(){
 const d=draft(),was=$('text-mode').getAttribute('aria-pressed')==='true',shown=path==='text';
 $('title').textContent=(mode==='guide'?'导练':'独立换例')+' · '+(shown?'文字读证':'听音布阵');
 $('brief').textContent='这是原创合成演示，时长 '+round().seconds.toFixed(2)+' 秒。三条声道用 A、B、C 表示，不是传统座位或真实音色。'+
  (shown?'按独立文字证据判断，不计作听辨。':'先完整试听原片，随后选择先奏、加入与持续三种功能，再填写加入和局部停声两个位置。');
 $('text-mode').setAttribute('aria-pressed',String(shown));$('text-evidence').hidden=!shown;
 if(was!==shown||shown){
  $('text-evidence').replaceChildren();
  if(shown){
   const report=textEvidence(r());
   for(const row of report.stations){
    const summary=row.intervals.map(n=>'第 '+line(n.at)+' 至 '+line(n.to)+' 格，'+(n.pitches===1?'单音':n.pitches+' 个并发音')).join('；');
    $('text-evidence').append(text('p',row.station+' 声道：'+summary+'。'));
   }
  }
 }
 for(const id of ['guide','transfer'])$(id).setAttribute('aria-pressed',String(id===mode));
 $('transfer').disabled=!admit[path];
 for(const [id,k] of roles){
  $(id).replaceChildren(new Option('请选择声道',''),...stations.map(s=>new Option(s,s)));
  $(id).value=d[k]??'';
 }
 for(const [id,k] of ticksNotes){
  $(id).replaceChildren(new Option('请选择位置',''),...candidateTicks(r()).map(t=>new Option('第 '+line(t)+' 格',t)));
  $(id).value=d[k]??'';
 }
 update();
}
function update(){
 const d=draft(),plan=d.entryTick===null?null:comparisonPlan(r(),d);
 $('location').textContent='当前听位 '+position+'。'+(d.entryTick===null?'尚未标加入。':'加入候选：第 '+line(d.entryTick)+' 格。')+
  (d.breathTick===null?' 尚未标局部停声。':' 局部停声候选：第 '+line(d.breathTick)+' 格。');
 for(const s of stations)$('station-'+s.toLowerCase()).setAttribute('aria-pressed',String(s===position));
 for(const [id,k] of ticksNotes)$(id).value=d[k]??'';
 for(const id of ['entry','breath'])$('marker-'+id)?.setAttribute('aria-pressed',String(id===marker));
 for(const id of ['reference','draft','lens','solo'])$(id).disabled=path==='text'||(id==='draft'&&!plan);
 draw();
}
function move(candidate){
 if(!stations.includes(candidate)||candidate===position)return;
 position=candidate;
 if(playType==='lens')audio.focus(candidate);
 if(playType==='lens'&&busy)$('audio').textContent='正在现场试听；听位 '+position+' 的近听强调已切换，原时间轴继续。';
 else if(playType==='solo'&&busy)$('audio').textContent='当前听位已改变；原独听仍按启动时的声道继续。';
 update();
}
function mark(kind,value){
 if(!['entryTick','breathTick'].includes(kind))return;
 if(value!==null&&(!Number.isFinite(value)||value<0||value>=round().ticks||!Number.isInteger(value*2)))return;
 draft()[kind]=value;
 if(kind==='entryTick'&&playType==='draft')stop('加入位置已更改，旧对照已停止。');
 clearGrade();
 $('state').textContent=value===null?'已清除此标记。':(kind==='entryTick'?'加入候选':'局部停声候选')+'：第 '+line(value)+' 格。';
 if(kind==='entryTick'&&value!==null&&!comparisonPlan(r(),draft()))$('state').textContent+=' 这个位置会截断原声部，不能作为试听对照，仍可检查。';
 update();
}
function stop(notice='',returnFocus=false){
 ++revision;audio.stop();busy=false;playType=null;
 if(returnFocus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(notice)$('audio').textContent=notice;
}
async function listen(kind,button){
 stop();if(path!=='hearing'||$('muted').checked){$('audio').textContent='未启动声音。你仍可进入独立文字读证路线。';return;}
 const signed=r(),assessment=q(),plan=kind==='draft'?comparisonPlan(signed,draft()):referencePlan(signed,kind==='solo'?{stations:[position]}:{});
 if(!plan?.events.length){$('audio').textContent='这个候选不能在完整范围内试听。';return;}
 const place=position,word={reference:'中立参照',draft:'我的加入位置（其余声部固定）',lens:'现场听位',solo:place+' 声道独听'}[kind];
 const rev=revision;busy=true;playType=kind;owner=button;$('stop').disabled=false;$('audio').textContent='正在启动：'+word+'。';
 try{
  const valid=await audio.play(plan,()=>{
   if(rev!==revision)return;
   if(kind==='reference'&&r()===signed&&q()===assessment)assessment.referenceCompleted=true;
   stop(word+'播放结束。',true);
  },kind==='lens'?place:null);
  if(valid&&rev===revision){
   if(kind==='lens')audio.focus(position);
   $('audio').textContent='正在试听：'+word+'。';
  }
 }catch{if(rev===revision)stop('无法启动音频。文字读证是独立路线。',true);}
}
for(const id of ['guide','transfer'])$(id).addEventListener('click',()=>{
 if(id===mode||id==='transfer'&&!admit[path])return;
 stop('已换例，不自动播放。');mode=id;position='B';marker='entry';clearGrade();$('state').textContent='';settings();
});
for(const s of stations)$('station-'+s.toLowerCase()).addEventListener('click',()=>move(s));
for(const id of ['entry','breath'])$('marker-'+id)?.addEventListener('click',()=>{marker=id;update();});
for(const [id,k] of roles)$(id).addEventListener('change',e=>{draft()[k]=e.currentTarget.value||null;clearGrade();});
for(const [id,k] of ticksNotes)$(id).addEventListener('change',e=>mark(k,e.currentTarget.value===''?null:Number(e.currentTarget.value)));
$('text-mode').addEventListener('click',()=>{
 stop('已换评估路线，不自动播放。');path=path==='hearing'?'text':'hearing';
 if(mode==='transfer'&&!admit[path])mode='guide';
 clearGrade();$('state').textContent='';settings();
});
$('reset').addEventListener('click',()=>{stop('已清空本路线的草稿。');q().draft=emptyDraft();clearGrade();$('state').textContent='未更改源材料或另一条路线。';settings();});
for(const id of ['reference','draft','lens','solo'])$(id).addEventListener('click',e=>listen(id,e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(busy)stop('已停止。');});
$('check').addEventListener('click',()=>{
 clearGrade();
 if(path==='hearing'&&!q().referenceCompleted){
  $('result').textContent='先完整播放一次中立参照；提前停止不算完成播放。不能听音时，可独立用文字读证。';return;
 }
 const outcome=grade(r(),draft());
 $('result').dataset.route=path;$('result').dataset.pass=String(outcome.pass);
 if(!outcome.pass){
  $('result').textContent='尚未对齐这套例子的声部和时间。';
  $('errors').replaceChildren(...outcome.issues.map(reason=>text('li',copy[reason])));return;
 }
 const e=reviewEvidence(r());
 $('result').textContent=(path==='text'?'文字读证':'听辨操作')+'通过：'+e.roles.opening+' 声道先奏，'+e.roles.joining+' 于第 '+line(e.entryTick)+' 格加入，'+
   e.roles.sustaining+' 是持续多音层。第二条旋律线在第 '+line(e.breath[0])+' 至 '+line(e.breath[1])+' 格单独停声。';
 if(mode==='guide'){admit[path]=true;$('transfer').disabled=false;}
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){e.preventDefault();stop('已停止。',true);}});
const leave=()=>{if(outOfView)return;const notice=busy?'离开画面，试听已停止。':'尚未试听。';outOfView=true;stage?.suspend();stop(notice);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{outOfView=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{outOfView=false;presentation();});
presentation();settings();
