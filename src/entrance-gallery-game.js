import {CASES,IDS,PARTS,meter,slots,beatAt,diagnose,sounding,textPart} from './entrance-gallery-model.js';
import {printedScore} from './entrance-gallery-notation.js';
import {mountEntrance} from './entrance-gallery-scene.js';
const $=id=>document.getElementById('eg-'+id);
const make=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e;};
let index=0,part='',tick=null,graded=null,unlocked=false,reviewed=false,passed=false;
let audio,master,cycle=0,frame=0,sources=[];
const c=()=>CASES[index];
const gallery=mountEntrance($('canvas'),$('fallback'),(staff,time)=>{
  part=staff;tick=time;$('part').value=staff;$('tick').value=String(time);
  clearMark();render();$('submit').focus({preventScroll:true});
});
function academyMute(){
  try{return JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{return false;}
}
$('mute').checked=academyMute();
const status=t=>{$('audio').textContent=t;};
function stop(text){
  cycle++;cancelAnimationFrame(frame);frame=0;
  for(const n of sources){
    try{n.osc.stop(audio?.currentTime||0);}catch{/* already finished */}
    try{n.osc.disconnect();n.gain.disconnect();}catch{/* partial scheduling */}
  }
  sources=[];$('stop').disabled=true;
  if(text)status(text);
}
async function activate(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw Error('not supported');
  if(!audio||audio.state==='closed'){
    audio=new Audio();master=audio.createGain();master.gain.value=.81;master.connect(audio.destination);
  }
  if(audio.state!=='running')await audio.resume();
  if(audio.state!=='running')throw Error('resume failed');
}
function tune(n,t){
  const source=PARTS[n.part];
  source.partials.forEach((v,i)=>{
    const osc=audio.createOscillator(),gain=audio.createGain(),peak=.086*v;
    osc.type='sine';osc.frequency.value=n.hz*(i+1);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.linearRampToValueAtTime(peak,t+(n.part==='cello' ? .038 : .021));
    gain.gain.exponentialRampToValueAtTime(peak*.73,t+n.dur*.84);
    gain.gain.exponentialRampToValueAtTime(.0001,t+n.dur);
    osc.connect(gain);gain.connect(master);sources.push({osc,gain});
    osc.start(t);osc.stop(t+n.dur+.012);
  });
}
async function play(focus){
  stop();
  if($('mute').checked){status('本厅已静音。解除静音后可听；总谱与核对仍可用。');return;}
  const id=cycle;
  try{await activate();}catch{if(cycle===id)status('无法播放合成音，仍可继续读谱与标记。');return;}
  if(id!==cycle)return;
  const t=c(),t0=audio.currentTime+.083,end=t.step*slots(t);
  try{for(const n of sounding(t,focus))tune(n,t0+n.at);}
  catch{stop('暂时无法播放；标记和核对不受影响。');return;}
  $('stop').disabled=false;
  status(focus==='all'?'正在从头听三声部；金色定位线不会移动。':'正在从头听'+PARTS[focus].name+'。延音线处没有第二次起音。');
  function tick(){
    if(id!==cycle)return;
    if(audio.currentTime>=t0+end+.06){stop('播放完成。');return;}
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
}
function clearMark(){
  graded=null;passed=false;$('feedback').hidden=true;$('next').hidden=true;
}
function render(){
  const t=c(),mark=part!=null&&part!==''&&tick!=null?{part,tick}:null;
  $('score').innerHTML=printedScore(t,mark,graded?.target);
  gallery.paint({c:t,mark,review:graded?.target});
  $('submit').disabled=!mark;
  $('solo').disabled=index>0&&!reviewed;
  $('audio-note').textContent=index>0&&!reviewed?'独立段只可先听三声部，无法从单轨试听直接看出指定入口。提交后可复听单轨。':
    '可单听指定声部核查延音。声音为原创合成示范，不模拟真实器材或呼吸。';
  $('progress').textContent=mark?'已标记 '+PARTS[part].name+' · '+beatAt(t,tick)+'。':'先选一个声部与其上方的半拍/八分位置。';
}
function reset(i){
  stop('试听没有倒数、光标移动或入口提示。');
  index=i;part='';tick=null;reviewed=false;clearMark();
  const t=c(),m=meter(t);
  $('meter').textContent=m.label+' · '+(m.sub===3?'每大拍三格':'每拍两格');
  $('case').textContent=(i===0?'指导跟谱':'独立定位 '+i+'/'+(CASES.length-1))+' · '+t.name;
  $('target').textContent=PARTS[t.target].name;$('marker').textContent=beatAt(t,t.cursor);
  $('instruction').textContent=(m.sub===3?'按两个附点四分大拍数，每个大拍分成三个八分。':'先对齐小节线和每拍的两个八分。')+
    (i===0?' 指着长笛一行往右：有音符头但与前音相连的那枚，不是下一次提示。':' 对准给定定位线，只查看指定谱架的新起音。');
  $('part').replaceChildren(new Option('选择谱架',''),...IDS.map(p=>new Option(PARTS[p].name,p)));
  $('tick').replaceChildren(new Option('选择位置',''),...Array.from({length:slots(t)},(_,n)=>new Option(beatAt(t,n),String(n))));
  $('text').replaceChildren(...IDS.map(p=>{
    const d=make('section'),title=make('h3',PARTS[p].name),list=make('ul');
    list.replaceChildren(...textPart(t,p).map(n=>make('li',n)));d.append(title,list);return d;
  }));
  $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));
  $('transfer').disabled=!unlocked;render();
}
for(const name of ['part','tick'])$(name).addEventListener('change',()=>{
  part=$('part').value;const v=$('tick').value;tick=v===''?null:Number(v);clearMark();render();
});
$('mix').addEventListener('click',()=>play('all'));
$('solo').addEventListener('click',()=>{if(!$('solo').disabled)play(c().target);});
$('stop').addEventListener('click',()=>stop('已停止。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已取消本厅静音。'));
$('reset').addEventListener('click',()=>{part='';tick=null;$('part').value=$('tick').value='';clearMark();render();});
$('coach').addEventListener('click',()=>{if(index)reset(0);});
$('transfer').addEventListener('click',()=>{if(!index&&unlocked)reset(1);});
$('next').addEventListener('click',()=>{if(passed&&index<CASES.length-1){reset(index+1);$('case').focus({preventScroll:true});}});
const REASONS={
  'not-after':'该位置在定位线处或更早，已不计入。',
  'other-attack':'这里确实有新起音，但发声的是你所选的另一件乐器，不是被指定的乐器。',
  'other-staff':'选的是另一件乐器的谱架。还要回到被指定的声部。',
  'tie':'这枚符头由延音线连入，音高还在响，但不重新起音。',
  'sustain':'上一枚音在此继续保持，没有新的音头或起音。',
  'rest':'指定声部这格休止；别的声部即使有声也不能替代指定入口。',
  'too-late':'这是指定乐器的一次起音，但不是定位线后的第一枚。',
  'first-attack':'这是指定声部在线后的第一个新起音。',
};
$('submit').addEventListener('click',()=>{
  if($('submit').disabled)return;
  const t=c();graded=diagnose(t,part,tick);reviewed=true;passed=graded.pass;
  if(passed&&index===0){unlocked=true;$('transfer').disabled=false;}
  $('result').textContent=passed?'入口标记正确':'再对照休止、延音和其他谱表';
  $('diagnosis').textContent=REASONS[graded.reason]+' 正确标记：'+PARTS[graded.target.part].name+' · '+beatAt(t,graded.target.tick)+'。';
  $('feedback').hidden=false;$('next').hidden=!(passed&&index>0&&index<CASES.length-1);
  render();$('result').focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
reset(0);
