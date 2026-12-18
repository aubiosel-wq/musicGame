import {makeRehearsal,tempoAudioPlan,gradeEntries} from './tempo-trajectory-model.js';
import {tempoTransport} from './tempo-trajectory-audio.js';
import {mountTempoScene} from './tempo-trajectory-scene.js';

const $=(id)=>document.getElementById('tempo-'+id);
const stage=$('canvas'),enter=$('entrance'),launch=$('start'),cancelButton=$('stop'),scene=mountTempoScene(stage,register);
if(stage.dataset.renderer==='unavailable'){$('fallback').hidden=false;stage.hidden=true;}
const sound=tempoTransport(),motion=matchMedia('(prefers-reduced-motion: reduce)');
let rehearsal=makeRehearsal('guided'),active=null,preview=null,token=0,raf,entries=[],sources=new Set(),
  flashUntil=-Infinity,frameKey='';
const isGuide=()=>rehearsal.scenario.id==='guided';
const report=$('overview'),phrases=$('phrases'),extra=$('extra'),status=$('audio');
const fmt=(n)=>(n>0?'+':'')+n+' ms';

function resetReport(message='完整跑完一轮后，这里会分别列出提前、拖后、漏入与多入。'){
  report.textContent=message;delete report.dataset.passed;phrases.replaceChildren();extra.textContent='';
}
function paint(beat=null,flash=false){
  const drawBeat=Number.isFinite(beat)?motion.matches?Math.floor(beat+1e-7):beat:null;
  const visual=isGuide(),key=[visual,Boolean(active),flash,visual?drawBeat:null].join('/');
  if(frameKey===key)return;
  frameKey=key;enter.dataset.engaged=String(flash);
  if(visual){
    $('progress').value=drawBeat??0;
    const label=drawBeat===null?'等待首拍':'第 '+Math.min(18,Math.floor(drawBeat)+1)+' 脉冲 · 约 '+Math.round(rehearsal.map.bpmAt(drawBeat))+' BPM';
    if($('pulse').textContent!==label)$('pulse').textContent=label;
  }
  scene.render({guided:visual,beat:visual?drawBeat:null,targets:visual?rehearsal.targetTimes:[],armed:Boolean(active),played:flash});
}
function stop(announce=null){
  token++;cancelAnimationFrame(raf);sound.stop();
  active=preview=null;flashUntil=-Infinity;
  enter.setAttribute('aria-disabled','true');launch.disabled=false;cancelButton.disabled=true;
  $('demo').disabled=false;
  if(announce)status.textContent=announce;
  paint();
}
function select(mode){
  if(rehearsal.scenario.id===mode)return;
  stop();rehearsal=makeRehearsal(mode);resetReport();configure();frameKey='';paint();
  status.textContent='已切换排练。准备好后开始。';
}
function configure(){
  const guided=isGuide();
  $('scenario').textContent=rehearsal.scenario.title;
  $('guide').hidden=!guided;
  $('guided').setAttribute('aria-pressed',String(guided));$('transfer').setAttribute('aria-pressed',String(!guided));
  $('scene-caption').textContent=guided?'光点跟随听到的速度，三道铜门标示练习入场。前两个脉冲是预备拍。':'本轮不显示速度、拍点、入场位置或移动光点。舞台按钮与下方原生按钮发出同样的入场指令。';
  $('brief').textContent=guided?'先渐快，再略回落。跟着光点和低鼓核对三次入场；试听能单独听清双音提示。':'速度走向和三次入场位置都换了。两声高提示一过，等下一个低鼓声入场；不是听到高音就按。';
  $('cues').textContent=guided?'铜门：第 '+rehearsal.targetTimes.map(({beat})=>beat+1).join('、')+' 脉冲。':'';
  $('count').textContent='';
}
function display(outcome){
  report.textContent=(outcome.passed?'本轮通过。':'本轮结束。')+' 到位 '+outcome.onTime+' / '+outcome.phrases.length+' · 提前 '+outcome.early+
    ' · 拖后 '+outcome.late+' · 漏入 '+outcome.missed+' · 多入 '+outcome.extras.length;
  report.dataset.passed=String(outcome.passed);
  const names={'on-time':'到位',early:'提前',late:'拖后',missed:'漏入'};
  for(const {title,beat,state,offsetMs} of outcome.phrases){
    const line=document.createElement('li');line.dataset.state=state;
    line.textContent=title+' · 第 '+(beat+1)+' 脉冲：'+names[state]+(offsetMs===null?'':'（'+fmt(offsetMs)+'）');
    phrases.append(line);
  }
  const duplicates=outcome.extras.filter((item)=>item.reason==='duplicate').length;
  const clock=[...sources].sort().join('/');
  const source=clock==='output'?'浏览器输出时间戳':clock==='fallback'?'浏览器音频时钟（回退）':sources.size?'混合浏览器时钟':'无入场采样';
  extra.textContent='多入：同一次入场重复 '+duplicates+'，窗口外 '+(outcome.extras.length-duplicates)+'。计时参考：'+source+'（非设备校准）。';
}
function update(){
  if(preview){
    if(sound.time().seconds>=preview.start+preview.duration){stop('提示音结束。双音以后，下一次低鼓声才是入场。');return;}
    raf=requestAnimationFrame(update);return;
  }
  if(!active)return;
  const now=sound.time().seconds,elapsed=now-active.start;
  if(elapsed>=active.duration){
    const final=gradeEntries(rehearsal,entries);
    stop('本轮结束，已生成乐句回看。');display(final);return;
  }
  paint(elapsed<0?null:rehearsal.map.beatAt(elapsed),now<flashUntil);
  raf=requestAnimationFrame(update);
}
async function start(){
  stop();const call=token;
  launch.disabled=$('demo').disabled=true;cancelButton.disabled=false;
  resetReport();entries=[];sources=new Set();$('count').textContent='已记录 0 次入场';
  status.textContent='准备音频中。';
  try{
    const session=await sound.play(tempoAudioPlan(rehearsal));
    if(call!==token||!session)return;
    active=session;enter.setAttribute('aria-disabled','false');
    status.textContent='排练进行中。先听两拍，再跟随双音提示入场。';
    enter.focus({preventScroll:true});
    update();
  }catch{if(call===token){stop('音频不可用。这轮需要实际伴奏，未计分。');$('count').textContent='';}}
}
async function demo(){
  stop();const call=token;
  launch.disabled=$('demo').disabled=true;cancelButton.disabled=false;
  const reference=makeRehearsal('guided'),target=reference.targetTimes[0];
  const from=target.beat-1,to=target.beat+.1,base=reference.map.timeAt(from);
  const events=tempoAudioPlan(reference).events.filter(({beat,kind})=>beat>=from&&beat<=to&&['cue','pulse','downbeat'].includes(kind))
    .map(event=>({...event,at:event.at-base}));
  try{
    const session=await sound.play({events,duration:target.seconds-base+.18});
    if(call!==token||!session)return;
    preview=session;status.textContent='示范：听两声较高短音，等下一声低鼓。示范不计分。';update();
  }catch{if(call===token)stop('此浏览器当前无法播放示范音。');}
}
function register(event){
  if(!active)return;
  const point=sound.time(event),elapsed=point.seconds-active.start;
  if(elapsed>active.duration||elapsed<-.23||entries.length>=120)return;
  entries.push(elapsed);sources.add(point.source);flashUntil=point.seconds+.14;
  sound.entry();
  $('count').textContent='已记录 '+entries.length+' 次入场';
}
enter.addEventListener('pointerdown',(event)=>{
  if(event.button!==0||event.isPrimary===false||!active)return;
  event.preventDefault();enter.focus({preventScroll:true});register(event);
});
enter.addEventListener('keydown',(event)=>{
  if(event.key!==' '&&event.key!=='Enter')return;
  event.preventDefault();
  if(!event.repeat)register(event);
});
enter.addEventListener('click',(event)=>{if(event.detail===0)register(event);});
$('guided').addEventListener('click',()=>select('guided'));
$('transfer').addEventListener('click',()=>select('transfer'));
launch.addEventListener('click',start);
$('demo').addEventListener('click',demo);
cancelButton.addEventListener('click',()=>stop('已停止。未将未完成的轮次计分。'));
function pauseForExit(){
  if(cancelButton.disabled)return;
  stop('离开页面时排练已停止，本轮未计分。');$('count').textContent='';
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)pauseForExit();
  else frameKey='';
});
window.addEventListener('pagehide',pauseForExit);
configure();paint();
