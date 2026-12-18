import {mountRoomReceipt} from './practice-receipt-ui.js';
import {CASES,publicMeta,newDraft,put,grade,numericEvidence,auditionPlan} from './vowel-resonance-bridge-model.js';
import {mountResonanceBridge,printedResonancePhrase} from './vowel-resonance-bridge-scene.js';
import {resonanceBridgeAudio} from './vowel-resonance-bridge-audio.js';

const $=id=>document.getElementById('vrb-'+id),make=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e;};
const txt=(key,t)=>{const e=$(key);if(e.textContent!==t)e.textContent=t;};
const forced=matchMedia('(forced-colors: active)'),audio=resonanceBridgeAudio();
const modes={anchor:'基准音色',reference:'只听目标',draft:'我的接法'};
const levels={soft:'较轻',normal:'标准',clear:'较高音量'};
const bands={f1:'较低的共振带 F1',f2:'较高的共振带 F2'};
const receipt=mountRoomReceipt({room:'vowel-resonance-bridge',button:$('receipt-save'),status:$('receipt-status')});
const numericExposure=new Set();
try{for(const k of ['guide','transfer'])if(sessionStorage.getItem('vrb-numeric:'+k)==='yes')numericExposure.add(k);}catch{/* trial memory stays in this page */}
let scene=null,score,meta,draft,id='guide',level='normal',numericShown=false,unlocked=false,
 played=new Set(),working=false,owner=null,rev=0,away=false,raf=0;
const option=(value,label)=>{const e=make('option',label);e.value=value;return e;};

function present(){
 const native=scene?.available===false||forced.matches;
 $('canvas').hidden=native;$('fallback').hidden=!native;
 if(native)scene?.suspend?.();else if(!away)scene?.resume?.();
}
function reflect(){
 $('guide').setAttribute('aria-pressed',String(id==='guide'));
 $('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 $('axis').value=draft.axis??'';
 for(const key of ['f1','f2'])$(key).value=String(draft[key]);
 $('level').value=level;
 $('numeric-toggle').setAttribute('aria-expanded',String(numericShown));
 $('numeric-panel').hidden=!numericShown;
 const issue=numericExposure.has(id)?'本例已打开过数字证据，结果按数字路线标注。':'选择改变的一段，再只改那段；音高、时点与音量基准不会跟着走。';
 txt('selection',(draft.axis?'判定 '+bands[draft.axis]+' 变化。':'尚未声明哪一段发生变化。')+' F1 '+draft.f1+' Hz · F2 '+draft.f2+' Hz。 '+issue);
 if(!away)scene?.render({meta,draft,level});
}
function clearGrade(){receipt.reset();txt('result','');delete $('result').dataset.pass;$('errors').replaceChildren();}
function stop(message='',focus=false){
 rev++;audio.stop();working=false;
 if(focus&&document.activeElement===$('stop')&&owner?.isConnected&&!owner.disabled)owner.focus({preventScroll:true});
 owner=null;$('stop').disabled=true;if(message)txt('audio',message);
}
function setup(){
 score=CASES[id];meta=publicMeta(score);draft=newDraft(score);numericShown=false;played.clear();
 txt('title',meta.title);txt('brief',id==='guide'?'先对比基准和目标，再用两条通道复现变化。不要通过抬高音符来改变音色。':'换到另一段不同音区和时值的短句。不要照搬上一题的频带。');
 const phrase=printedResonancePhrase(meta);
 $('score').replaceChildren(phrase.svg);
 $('score-text').replaceChildren(...phrase.description.map(t=>make('li',t)));
 for(const b of meta.bands)$(b.id).replaceChildren(...b.values.map(hz=>option(String(hz),hz+' Hz')));
 $('numeric-evidence').replaceChildren();
 clearGrade();reflect();
}
function update(action){
 const next=put(score,draft,action);
 if(next===draft)return;
 if(working)stop('已改变接法，旧试听停止。');
 draft=next;played.delete('draft');clearGrade();reflect();
}
for(const mode of ['guide','transfer'])$(mode).addEventListener('click',()=>{
 if(mode===id||mode==='transfer'&&!unlocked)return;
 stop('换了乐句，不自动试听。');id=mode;setup();
});
$('axis').addEventListener('change',e=>update({kind:'axis',axis:e.currentTarget.value||null}));
for(const b of ['f1','f2'])$(b).addEventListener('change',e=>update({kind:'band',band:b,hz:Number(e.currentTarget.value)}));
$('level').addEventListener('change',e=>{
 if(!Object.hasOwn(levels,e.currentTarget.value))return;
 if(working)stop('已改变共同监听级，不自动试听。');
 level=e.currentTarget.value;played.clear();clearGrade();reflect();
});
$('reset').addEventListener('click',()=>{stop('清空了接法，不自动试听。');draft=newDraft(score);played.delete('draft');clearGrade();reflect();});
async function listen(mode,button){
 stop();
 if($('muted').checked){txt('audio','当前静音。可明确开启数字对照，但不记为完整试听。');return;}
 let p;
 try{p=auditionPlan(score,draft,{mode,level});}catch{/* invalid draft */}
 if(!p?.events.length){txt('audio','没有可安全试听的短句。');return;}
 const token=rev,label=modes[mode]+' · '+levels[level];working=true;owner=button;$('stop').disabled=false;
 txt('audio','正在启动：'+label+'。');
 try{
  if(await audio.play(p,({completed})=>{
   if(token!==rev)return;
   if(completed)played.add(mode);
   stop(completed?label+'播放完毕。':'声音中断，未记为完整试听。',true);
  })&&token===rev)txt('audio','正在试听：'+label+'。');
 }catch{if(token===rev)stop('无法启动本地试听。可以选择数字对照。',true);}
}
for(const mode of Object.keys(modes))$('play-'+mode).addEventListener('click',e=>listen(mode,e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止。',true));
$('muted').addEventListener('change',()=>{if(working)stop('已停止。');});
$('numeric-toggle').addEventListener('click',()=>{
 numericShown=!numericShown;
 if(numericShown){
  const e=numericEvidence(score);
  const anchor=(name,stage)=>name+'：F1 '+stage.f1+' Hz · F2 '+stage.f2+' Hz。';
  const changes=e.rows.map(r=>make('li','基频 '+r.hz.toFixed(1)+' Hz：在 '+e.band.join('–')+
   ' Hz 区段的归一化能量由 '+r.beforePower.toFixed(3)+' 变到 '+r.afterPower.toFixed(3)+'。'));
  $('numeric-evidence').replaceChildren(make('li',anchor('本题基准',e.anchor)),make('li',anchor('本题数字目标',e.target)),
   make('li','中心位置课堂容差 ±'+e.allowHz+' Hz。数值来自合成模型，不验证听力、发声或具体元音。'),...changes);
  numericExposure.add(id);try{sessionStorage.setItem('vrb-numeric:'+id,'yes');}catch{/* page memory still records exposure */}
  clearGrade();
 }else $('numeric-evidence').replaceChildren();
 reflect();
});
const explain={integrity:'输入记录完整',axis:'变化的是哪一段',untouched:'保留没有变化的一段',direction:'变化方向',placement:'选定的中心位置',profile:'多音区下实际频谱的匹配'};
$('check').addEventListener('click',()=>{
 const numericRoute=numericExposure.has(id);
 if(!numericRoute&&!['anchor','reference','draft'].every(key=>played.has(key))){
  receipt.reset();
  txt('result','先分别主动试听基准、目标和草稿，或选择数字对照。不会把没有声响的操作记作听辨。');return;
 }
 const report=grade(score,draft,{evidence:numericRoute?'numeric-comparison':'audio-comparison'});
 receipt.offer(id,report,draft.axis!==null);
 $('result').dataset.pass=String(report.pass);
 txt('result',(report.pass?'本题接法匹配。':'这套接法还未满足本题要求。')+(numericRoute?' 本轮使用数字对照。':' 本轮三段已播放完毕，但不验证你是否听出差别。'));
 $('errors').replaceChildren(...Object.entries(report.checks).map(([k,v])=>make('li',(explain[k]??k)+'：'+(v?'符合':'请再核对'))));
 if(report.pass&&id==='guide'){unlocked=true;reflect();}
});
scene=mountResonanceBridge($('canvas'),{onPick:action=>update(action)});
function leave(){receipt.reset();if(raf)cancelAnimationFrame(raf);raf=0;if(away)return;away=true;scene?.suspend?.();stop('离开后试听结束，不会自动重启。');}
function shown(){away=false;present();if(raf)cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{raf=0;if(!away&&!document.hidden)reflect();});}
addEventListener('pagehide',leave);addEventListener('pageshow',shown);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else shown();});
forced.addEventListener?.('change',present);
addEventListener('keydown',e=>{if(e.key==='Escape'&&working){e.preventDefault();stop('已停止。',true);}});
try{if(JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true)$('muted').checked=true;}catch{/* preference unavailable */}
present();setup();
