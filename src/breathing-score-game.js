import {CASES,TOTAL,beats,measureBeat,noteName,candidates,patchScore,assess,ruleText,audible} from './breathing-score-model.js';
import {scoreMarkup} from './breathing-score-notation.js';
import {mountBreathing} from './breathing-score-scene.js';
const $=id=>document.getElementById('bs-'+id);
const el=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e;};
let index=0,where='',patch=null,score=null,passed=false,unlocked=false;
let ac,master,token=0,frame=0,active=[];
const current=()=>CASES[index],report=s=>{$('audio').textContent=s;};
const scene=mountBreathing($('canvas'),$('fallback'),i=>{
  where=String(i);$('location').value=where;$('location').focus({preventScroll:true});clearReview();draw();
});
function settingsMute(){
  try{return JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{return false;}
}
$('mute').checked=settingsMute();
function stop(text){
  token++;cancelAnimationFrame(frame);frame=0;
  for(const node of active){
    try{node.osc.stop(ac?.currentTime||0);}catch{/* already finished */}
    try{node.osc.disconnect();node.gain.disconnect();}catch{/* partial setup */}
  }
  active=[];$('stop').disabled=true;if(text)report(text);
}
async function ready(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw Error('Web Audio unavailable');
  if(!ac||ac.state==='closed'){
    ac=new Audio();master=ac.createGain();master.gain.value=.83;master.connect(ac.destination);
  }
  if(ac.state!=='running')await ac.resume();
  if(ac.state!=='running')throw Error('resume failed');
}
function enqueue(event,at){
  const c=current(),osc=ac.createOscillator(),gain=ac.createGain(),length=event.dur;
  const peak=event.layer==='support' ? .035 : event.accent ? .165 : .094;
  osc.type=event.layer==='support'?'sine':c.kind==='bow'?'sawtooth':'triangle';
  osc.frequency.value=event.hz;
  gain.gain.setValueAtTime(.0001,at);gain.gain.linearRampToValueAtTime(peak,at+.016);
  gain.gain.linearRampToValueAtTime(peak*.62,at+length*.51);
  gain.gain.exponentialRampToValueAtTime(.0001,at+length);
  osc.connect(gain);gain.connect(master);active.push({osc,gain});
  osc.start(at);osc.stop(at+length+.003);
}
async function listen(side){
  stop();
  if($('mute').checked){report('本场已静音；关闭静音后可试听，核对与编辑仍可用。');return;}
  const id=token;
  try{await ready();}catch{if(id===token)report('浏览器无法启动音频，仍可以编辑与核对谱面。');return;}
  if(id!==token)return;
  const c=current(),duration=c.beat*8,space=.55,offset=duration+space,solo=$('solo').checked,t0=ac.currentTime+.079;
  const a=side!=='B'?audible(c,null,solo):[],b=side!=='A'?audible(c,patch,solo).map(e=>({...e,at:e.at+(side==='both'?offset:0)})):[];
  try{for(const e of [...a,...b])enqueue(e,t0+e.at);}catch{stop('合成音暂时无法播放。');return;}
  const end=side==='both'?offset+duration:duration;let bStatus=side==='B';
  report(bStatus?'B · 正在播放你的当前稿。':'A · 正在播放原稿。'+(side==='both'?'稍后接 B。':''));
  $('stop').disabled=false;
  function tick(){
    if(id!==token)return;
    const now=ac.currentTime-t0;
    if(side==='both'&&!bStatus&&now>=offset){report('B · 正在播放你的当前稿。');bStatus=true;}
    if(now>=end+.06){stop('播放完成。');return;}
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
}
function clearReview(){
  score=null;passed=false;$('feedback').hidden=true;$('next').hidden=true;
}
function editText(c,p){
  if(!p)return '还没有应用改动。B 目前与原稿相同。';
  if(p.kind==='none')return '已明确保留原稿。';
  if(p.kind==='bow')return '已在 '+measureBeat(p.at)+' 加换弓标记。';
  const n=c.notes.find(x=>x.id===p.noteId);
  return '已把 '+measureBeat(n.at)+' 的 '+noteName(n.midi)+' 从 '+beats(n.len)+' 缩到 '+beats(p.len)+'，起音不动。';
}
function draw(){
  const c=current(),p=patchScore(c,patch);
  $('rule-copy').textContent=ruleText(c)+(index===0?' 试从入口向前倒数半拍，检查原稿的音有没有盖住这格。试听之后再核对。':'');
  $('score-a').innerHTML=scoreMarkup(c,c.notes,c.bows,score?.before[0]);
  $('score-b').innerHTML=scoreMarkup(c,p.notes,p.bows,score?.after[0]);
  $('readable').replaceChildren(...c.notes.map((n,i)=>{
    const original=noteName(n.midi)+' · '+measureBeat(n.at)+' · '+beats(n.len);
    const working=p.notes[i],bow=p.bows.includes(n.at);
    return el('li',original+'；B：'+beats(working.len)+(bow?'，换弓记号':'')+'。');
  }));
  $('working').textContent=editText(c,patch);
  $('submit').disabled=!where||!patch;
  $('progress').textContent=(where?(where==='none'?'定位选为无冲突。':'已记录你的第一个冲突位置。'):'尚未选择冲突位置。')+
    (patch?' 已应用改动决定。':' 请应用一项改动或明确保留原稿。');
  scene.paint({original:c.notes,current:p.notes,bows:p.bows,chosen:where,wanted:score?.before[0]});
}
function enter(i){
  stop('若只听被检查声部，较容易听到缩短后留下的空隙。');
  index=i;where='';patch=null;clearReview();
  const c=current(),editChoices=candidates(c);
  $('case').textContent=(i===0?'指导演练':'独立查谱 '+i+'/'+(CASES.length-1))+' · '+c.title;
  $('location').replaceChildren(new Option('请选择',''),new Option('无冲突','none'),
    ...Array.from({length:TOTAL},(_,i)=>new Option(measureBeat(i),String(i))));
  $('edit').replaceChildren(new Option('明确保留原稿','none'),...editChoices.map(p=>new Option(
    p.kind==='bow'?'加换弓：'+measureBeat(p.at):'标记音时值改为 '+beats(p.len),p.id)));
  $('coach').setAttribute('aria-pressed',String(i===0));$('transfer').setAttribute('aria-pressed',String(i>0));
  $('transfer').disabled=!unlocked;
  draw();
}
$('location').addEventListener('change',()=>{where=$('location').value;clearReview();draw();});
$('apply').addEventListener('click',()=>{
  stop();
  const id=$('edit').value;patch=id==='none'?{kind:'none'}:candidates(current()).find(p=>p.id===id);
  clearReview();draw();
});
$('a').addEventListener('click',()=>listen('A'));$('b').addEventListener('click',()=>listen('B'));$('compare').addEventListener('click',()=>listen('both'));
$('stop').addEventListener('click',()=>stop('已停止。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'本场已静音。':'已取消本站静音。'));
$('solo').addEventListener('change',()=>stop($('solo').checked?'只听被检查声部。':'沿用相同的低声部脉冲。'));
$('coach').addEventListener('click',()=>{if(index>0)enter(0);});
$('transfer').addEventListener('click',()=>{if(index===0&&unlocked)enter(1);});
$('reset').addEventListener('click',()=>enter(index));
$('next').addEventListener('click',()=>{if(passed&&index<CASES.length-1){enter(index+1);$('case').focus({preventScroll:true});}});
$('submit').addEventListener('click',()=>{
  if($('submit').disabled)return;
  const c=current();score=assess(c,where,patch);passed=score.passed;
  if(passed&&index===0){unlocked=true;$('transfer').disabled=false;}
  $('next').hidden=!(passed&&index>0&&index<CASES.length-1);
  $('result').textContent=passed?'定位与修订都正确':'分别检查定位和修订';
  const trueSpot=score.before.length?measureBeat(score.before[0]):'无冲突';
  const still=score.after.length?'修改后仍有冲突：'+score.after.map(measureBeat).join('、')+'。':'当前稿已没有冲突。';
  const reason=!score.remedy&&score.before.length===0?'原稿已满足规则，应该明确保留。':still;
  $('results').replaceChildren(
    el('li','定位：'+(score.location?'正确。':'不正确。')+'原稿的判定为：'+trueSpot+'。'),
    el('li','修订：'+(score.remedy?'正确。':'不通过。')+reason),
    el('li',c.kind==='bow'?'比较 A/B：音符不挪动，换弓标记让合成示范在该处作较清楚的重新起音。':'比较 A/B：保持同样的起音与音高，注意时值结束后留出的空间。'),
  );
  $('feedback').hidden=false;draw();$('result').focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>stop());
enter(0);
