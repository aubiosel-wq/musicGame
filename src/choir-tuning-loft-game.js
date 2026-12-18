import {ROUNDS,SEAT_NAMES,NAMES,pitch,study,plan} from './choir-tuning-loft-model.js';
import {mountLoft} from './choir-tuning-loft-scene.js';
import {loftAudio} from './choir-tuning-loft-audio.js';

const $=n=>document.getElementById('ct-'+n);
const mk=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const sound=loftAudio();
let round=ROUNDS.guide,seat=1,voices=[0,1],playing=false,token=0,opener=null,readNumbers=false;
const stage=mountLoft($('canvas'),(kind,i)=>kind==='seat'?setSeat(i):setVoice(i));
if(!stage){$('canvas').hidden=true;$('fallback').hidden=false;}
const pitchName=m=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][m%12]+(Math.floor(m/12)-1);
const hz=n=>Math.abs(n).toFixed(2);
const cents=$('cents'),target=$('target');
const seats=[],parts=[];
let preferredMute=false;
try{preferredMute=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional */}
$('muted').checked=preferredMute;
function focusBack(){
 if(document.activeElement===$('stop')&&opener?.isConnected&&!opener.disabled)opener.focus({preventScroll:true});
 opener=null;
}
function stop(message='',focus=false){
 ++token;sound.stop();playing=false;
 if(focus)focusBack();else opener=null;
 $('stop').disabled=true;
 if(message)$('status').textContent=message;
 redraw();
}
function redraw(){
 seats.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===seat)));
 parts.forEach((b,i)=>b.setAttribute('aria-pressed',String(voices.includes(i))));
 $('before').disabled=$('after').disabled=!voices.length;
 stage?.render({round,seat,voices,playing});
}
function setSeat(i){
 if(i===seat)return;
 if(playing)stop('试听已停止；可在新座位重听两次。');
 seat=i;redraw();
}
function setVoice(i){
 if(playing)stop('试听已停止；可重听当前组合。');
 voices=voices.includes(i)?voices.filter(j=>j!==i):[...voices,i].sort();
 redraw();
}
function group(items,dom,hooks){
 return items.map(([name,i])=>{
  const b=mk('button',name);b.type='button';b.dataset.index=String(i);
  b.addEventListener('click',()=>hooks(i));
  dom.append(b);return b;
 });
}
seats.push(...group(SEAT_NAMES.map((n,i)=>[(i+1)+' · '+n,i]),$('seats'),setSeat));
parts.push(...group(NAMES.map((n,i)=>['声部 '+n,i]),$('voices'),setVoice));
target.replaceChildren(new Option('先选择声部',''),...NAMES.map((n,i)=>new Option('声部 '+n,String(i))));
function showNumbers(){
 const measure=$('measure');measure.replaceChildren(...round.register.map((n,i)=>{
  const row=mk('tr',''),name=mk('th',NAMES[i]);name.scope='row';
  const nominal=pitch(round.tonic+n),heard=pitch(round.tonic+n,round.drift[i]);
  row.append(name,mk('td',nominal.toFixed(3)),mk('td',heard.toFixed(3)));return row;
 }));
}
$('numeric').addEventListener('toggle',()=>{
 if($('numeric').open){readNumbers=true;showNumbers();resetGrade();}
 else $('measure').replaceChildren();
});
function resetGrade(){
 $('result').textContent='';delete $('result').dataset.pass;delete $('result').dataset.mode;
 $('proof').textContent='';
}
function resetDraft(){
 target.value='';cents.value='0';
 for(const b of document.querySelectorAll('[name=reason]'))b.checked=false;
 resetGrade();
}
function changeRound(id){
 if(round.id===id||$('transfer').disabled&&id==='transfer')return;
 stop('已换场。试听须重新明确开始。');
 round=ROUNDS[id];seat=1;voices=id==='guide'?[0,1]:[0,1,2];
 $('numeric').open=false;readNumbers=false;resetDraft();screen();
}
function screen(){
 $('title').textContent=round.title;
 for(const id of Object.keys(ROUNDS))$(id).setAttribute('aria-pressed',String(id===round.id));
 const ref=NAMES[round.fixed],test=(round.id==='guide'?'同度':'八度');
 $('info').textContent='本场比较 '+test+'。声部 '+ref+' 是固定的参考，不接受整体升降。试换监听位置，再找出哪一条声部离开原谱。';
 $('score').replaceChildren(...round.register.map((n,i)=>mk('li','声部 '+NAMES[i]+'：'+pitchName(round.tonic+n)+(i===round.fixed?'（固定参考）':''))));
 $('coach').textContent=round.id==='guide'?'导练：先让甲、乙同时发声。然后单独听一位，再让两位合在一起；单听不再起伏，并不表示另一位也对齐。':'独立换场：换了声部、音高和舞台布局。低声部的第二分音可能与高声部的基音相遇；先看原谱选择两位并分别听原样与补偿。第三声部加入时可能仍会听到其他起伏，不用追求全场没有任何波动。';
 redraw();
}
function draft(){
 return {voice:target.value===''?null:Number(target.value),cents:cents.valueAsNumber};
}
async function listen(which,button){
 if(!voices.length)return;
 stop();
 if($('muted').checked){$('status').textContent='已静音：没有启动音频。展开下方数值练习，可依据原始频率填写校正。';return;}
 const ticket=token,version=which?'当前补偿':'原始排练';
 const play=plan(round,{seat,voices},draft(),which);
 if(which&&!study(round,draft()).validDraft){$('status').textContent='先选声部并填好音分，再试听当前补偿。';return;}
 opener=button;playing=true;$('stop').disabled=false;
 $('status').textContent='正在启动 '+version+'，'+SEAT_NAMES[seat]+'。';redraw();
 try{
  const started=await sound.play(play,()=>{
   if(ticket===token)stop('已播完：'+version+'。这不是评分。',true);
  });
  if(started&&ticket===token)$('status').textContent='正在听 '+version+'，'+SEAT_NAMES[seat]+'，声部 '+voices.map(i=>NAMES[i]).join('、')+'。';
 }catch{if(ticket===token)stop('浏览器无法启动音频。可重试，或展开下方数值练习。',true);}
}
$('guide').addEventListener('click',()=>changeRound('guide'));
$('transfer').addEventListener('click',()=>changeRound('transfer'));
$('before').addEventListener('click',e=>listen(false,e.currentTarget));
$('after').addEventListener('click',e=>listen(true,e.currentTarget));
$('stop').addEventListener('click',()=>stop('已停止试听。',true));
$('muted').addEventListener('change',()=>{if(playing)stop('已停止试听。');});
for(const e of [target,cents])e.addEventListener('input',()=>{
 if(playing)stop('试听已停止；可重听修改后的校正。');
 resetGrade();
});
for(const b of document.querySelectorAll('[name=reason]'))b.addEventListener('change',resetGrade);
$('reset').addEventListener('click',()=>{if(playing)stop('试听已停止。');resetDraft();target.focus();});
$('grade').addEventListener('click',()=>{
 resetGrade();
 const r=study(round,draft()),reason=document.querySelector('[name=reason]:checked')?.value;
 if(!r.validDraft||!reason){$('result').textContent='请选择一条声部，填写 −40 至 +40 的整数，并提交一个解释。';return;}
 const pass=r.pass&&reason==='gap';$('result').dataset.pass=String(pass);$('result').dataset.mode=readNumbers?'numeric':'draft';
 $('result').textContent=pass?(readNumbers?'数值校正通过。':'校正条通过。')+'固定参考没有移动；具体频差见下。':'先区分固定参考、出错的声部与音量；只让一个人发声不算修好。';
 if(pass){
  $('proof').textContent='声部 '+NAMES[r.voice]+' 的第 '+r.partial+' 分音，与参考声部 '+NAMES[r.fixed]+' 的第 '+r.referencePartial+' 分音：频差从 '+hz(r.before)+' Hz 变成 '+hz(r.after)+' Hz。在这组声部中，接近的频率叠加时，响度起伏的频率约为二者之差。软件只核对校正决策，不判断你是否听到了。';
  if(round.id==='guide')$('transfer').disabled=false;
 }else $('proof').textContent=reason!=='gap'?'座位只影响接收到的响度和左右位置。重听原始双声部再解释起伏。':'再核对这次修改有没有改变固定参考，或在正确声部留下超过 2 音分的偏差。';
});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&playing){e.preventDefault();stop('已停止试听。',true);}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop('已停止试听。');stage?.cancel();}else stage?.restore();});
window.addEventListener('pagehide',()=>{stop('已停止试听。');stage?.cancel();});
window.addEventListener('pageshow',()=>stage?.restore());
screen();
