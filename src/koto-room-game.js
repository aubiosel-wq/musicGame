import {STRINGS,TOLERANCE,COACH,TRANSFERS,frequency,name,offset,pitch,cents,grade,makePlan,visibleTarget} from './koto-room-model.js';
import {mountKoto} from './koto-room-scene.js';
const $=(part)=>document.getElementById('koto-'+part);
const canvas=$('canvas'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
let study=COACH,mode='coach',trial=0,selected=0,values=Array(13).fill(0),checked=false,passed=false,heard=new Set();
const reviewed=new Set();
let scene,audio,job,generation=0,frame=0,playing=[],drag;
const coached=()=>mode==='coach';
const locked=()=>!coached()&&checked;
const next=()=>TRANSFERS.findIndex(({id})=>!reviewed.has(id));
const adjustable=(i=selected)=>study.adjustable.includes(i);
const deltaLabel=(v)=>(v>0?'+':'')+v+' 音分';
const status=(s)=>{$('status').textContent=s;};
const audioStatus=(s)=>{$('audio').textContent=s;};
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* optional */}
function mount(){
  try{scene=mountKoto(canvas);}catch{scene=undefined;}
  canvas.hidden=!scene?.available;
  $('fallback').hidden=!!scene?.available;
}
mount();
for(const [index,label] of STRINGS.entries()){
  const b=document.createElement('button');b.type='button';b.dataset.string=index;
  b.textContent=label;b.addEventListener('click',()=>choose(index));$('strings').append(b);
}
const buttons={play:['拨当前弦','停止拨弦'],reference:['听目标音','停止目标音'],compare:['A / B 比对','停止 A / B'],phrase:['听我的练习句','停止练习句']};
function paint(){scene?.render({study,values,selected,playing,reduced:reduce.matches});}
function render(){
  const isLocked=locked(),can=adjustable()&&!isLocked,actual=pitch(study,selected,values[selected]);
  const expected=visibleTarget(study,selected,coached(),checked);
  $('title').textContent=study.name;
  $('instruction').textContent=coached()?
    '用 D3–A5 这一例。第一弦取第五弦的低八度；屏幕给出参考音和误差，可以先练耳再看读数。':
    '保留相对音程并改变整套基准。需要调整的四根弦要分别听目标或 A / B 比对；提交前不显示每弦目标与音准误差。';
  $('coach').setAttribute('aria-pressed',String(coached()));
  $('transfer').setAttribute('aria-pressed',String(!coached()));
  $('transfer').disabled=!passed||(coached()&&next()<0);
  $('next').hidden=!isLocked||next()<0;
  for(const [i,b] of [...$('strings').children].entries()){
    const isAdjust=adjustable(i),target=visibleTarget(study,i,coached(),checked);
    b.dataset.adjust=String(isAdjust);
    b.setAttribute('aria-pressed',String(i===selected));
    b.textContent=STRINGS[i]+(isAdjust?' ·':'');
    b.setAttribute('aria-label',STRINGS[i]+'弦'+(isAdjust?'，需调整':'，已预置')+(target===null?'':'，目标 '+name(target)));
  }
  $('selected').textContent=STRINGS[selected]+'弦 · '+(adjustable()?'可调整':'预置保留');
  $('offset').value=values[selected];
  $('offset').setAttribute('aria-valuetext',deltaLabel(values[selected]));
  $('delta').textContent=deltaLabel(values[selected]);
  $('reading').textContent=expected===null?
    '目标音高和误差已隐藏。'+(heard.has(selected)?'此弦已听过参考。':'听 A / B 后再微调。'):
    '目标 '+name(expected)+' · '+frequency(expected).toFixed(2)+' Hz；当前 '+frequency(actual).toFixed(2)+' Hz，偏差 '+deltaLabel(cents(actual,expected))+'。';
  $('offset').disabled=!can;$('lower').disabled=!can||values[selected]<=-150;
  $('raise').disabled=!can||values[selected]>=150;$('reset').disabled=!can||values[selected]===0;
  $('submit').disabled=isLocked||(!coached()&&!study.adjustable.every((i)=>heard.has(i)));
  for(const [kind,text] of Object.entries(buttons))$(kind).textContent=text[job?.kind===kind?1:0];
  paint();
}
function choose(i){
  selected=(i+STRINGS.length)%STRINGS.length;
  render();
}
function invalidate(){if(checked){checked=false;$('feedback').hidden=true;}}
function setValue(value,quiet=false){
  if(locked()||!adjustable())return;
  const nextValue=offset(value);
  if(values[selected]===nextValue)return;
  if(job&&job.kind!=='reference')stop('柱位已改变，试听已停止。');
  values[selected]=nextValue;invalidate();
  if(!quiet)status(STRINGS[selected]+'弦柱位已改变。');
  render();
}
function reset(nextMode,index=0){
  if(nextMode===mode&&(coached()||index===trial))return;
  if(nextMode==='transfer'&&(!passed||!TRANSFERS[index]||reviewed.has(TRANSFERS[index].id)))return;
  stop();mode=nextMode;trial=index;study=coached()?COACH:TRANSFERS[index];
  values=Array(13).fill(0);selected=study.adjustable[0];heard=new Set();checked=false;
  $('feedback').hidden=true;
  status('');audioStatus('A 是目标，B 是你当前的弦。听音高，不判断乐器的真实音色。');render();
}
function review(){
  if($('submit').disabled)return;
  stop();checked=true;
  if(!coached())reviewed.add(study.id);
  const result=grade(study,values);
  if(coached()&&result.passed)passed=true;
  $('result-title').textContent=result.passed?'需调整的弦全部进入容差':'比较每根弦的剩余偏差';
  $('result').replaceChildren(...result.rows.map(({index,actual,wanted,error,passed})=>{
    const li=document.createElement('li');li.dataset.pass=String(passed);
    li.textContent=STRINGS[index]+'弦：目标 '+name(wanted)+' '+frequency(wanted).toFixed(2)+' Hz，你的 '+frequency(actual).toFixed(2)+' Hz；'+
      deltaLabel(error)+(passed?'（在容差内）':'（超出 ±'+TOLERANCE+' 音分）')+'。';
    return li;
  }));
  $('feedback').hidden=false;
  status(coached()?(result.passed?'已解锁独立听辨。':'指导仍可微调。'):
    next()<0?'本轮已锁定。两组移调都有可复听的结果。':'本轮已锁定。可重听或进入下一设置。');
  render();$('result-title').focus();
}
function clock(){
  const s=audio.getOutputTimestamp?.(),n=performance.now();
  return s?.contextTime>0&&s.performanceTime>0&&Math.abs(n-s.performanceTime)<1000?
    s.contextTime+(n-s.performanceTime)/1000:audio.currentTime;
}
function pluck(run,event){
  // Procedural decaying harmonics, with no sample or claim of reproduction.
  const when=run.start+event.when;
  for(const [n,peak,release,type] of [[1,.25,.74,'triangle'],[2,.085,.51,'sine'],[3,.11,.34,'sine'],[5,.054,.215,'sine'],[7,.022,.11,'sine']]){
    const oscillator=audio.createOscillator(),g=audio.createGain();
    oscillator.type=type;oscillator.frequency.value=event.frequency*n;
    g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(peak,when+.009);
    g.gain.exponentialRampToValueAtTime(.0001,when+release);
    oscillator.connect(g).connect(run.master);
    oscillator.start(when);oscillator.stop(when+release+.016);
    oscillator.addEventListener('ended',()=>{oscillator.disconnect();g.disconnect();},{once:true});
    run.sources.push(oscillator);
  }
}
function stop(message){
  generation++;cancelAnimationFrame(frame);
  if(job){
    const {master,sources}=job;
    master.gain.cancelScheduledValues(audio.currentTime);master.gain.setTargetAtTime(0,audio.currentTime,.009);
    for(const o of sources)try{o.stop(audio.currentTime+.037);}catch{/* ended */}
    setTimeout(()=>master.disconnect(),75);
  }
  job=undefined;playing=[];
  if(message)audioStatus(message);render();
}
async function play(kind){
  if(job?.kind===kind&&job.index===selected){stop('已停止播放。');return;}
  if($('mute').checked){audioStatus('筝室已静音。可取消静音再听。');$('mute').focus();return;}
  const index=selected;
  stop();const token=++generation;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio unavailable');
    audio??=new Audio({latencyHint:'interactive'});
    if(audio.state!=='running')await audio.resume();
    if(token!==generation||$('mute').checked||document.hidden)return;
    if(audio.state!=='running')throw new Error('audio suspended');
    const master=audio.createGain();master.gain.value=.65;master.connect(audio.destination);
    const plan=makePlan(study,values,index,kind),run={index,kind,master,sources:[],start:audio.currentTime+.14};job=run;
    for(const event of plan.events)pluck(run,event);
    audioStatus(kind==='compare'?'A：目标音。':kind==='reference'?'正在听目标音。':kind==='phrase'?'正在听你当前调弦的原创短句。':'正在拨 '+STRINGS[index]+'弦。');
    render();
    let switched=false;
    function loop(){
      if(job!==run||token!==generation)return;
      const elapsed=clock()-run.start;
      if(elapsed>=plan.duration){
        if(kind==='reference'||kind==='compare')heard.add(index);
        stop(kind==='compare'||kind==='reference'?'目标已听完。':'播放完成。');return;
      }
      if(kind==='compare'&&!switched&&elapsed>=plan.events[1].when){switched=true;audioStatus('B：当前柱位的音。');}
      if(!reduce.matches){
        // Glow identifies which string is being heard, never a target bridge position.
        playing=[...new Set(plan.events.filter((e)=>elapsed>=e.when&&elapsed-e.when<.22).map((e)=>e.index))];paint();
      }
      frame=requestAnimationFrame(loop);
    }
    frame=requestAnimationFrame(loop);
  }catch{stop('未能播放声音。可继续指导读数；独立关卡须比较实际声音。');}
}
$('coach').addEventListener('click',()=>reset('coach'));
$('transfer').addEventListener('click',()=>{if(coached())reset('transfer',next());});
$('next').addEventListener('click',()=>{if(locked()&&next()>=0)reset('transfer',next());});
$('offset').addEventListener('input',(e)=>setValue(e.target.value));
$('lower').addEventListener('click',()=>setValue(values[selected]-5));
$('raise').addEventListener('click',()=>setValue(values[selected]+5));
$('reset').addEventListener('click',()=>setValue(0));
$('submit').addEventListener('click',review);
for(const kind of Object.keys(buttons))$(kind).addEventListener('click',()=>play(kind));
$('mute').addEventListener('change',()=>stop($('mute').checked?'筝室已静音。':'筝室声音已开启。'));
canvas.addEventListener('pointerdown',(e)=>{
  if(e.button!==0)return;
  const hit=scene?.pick(e.clientX,e.clientY);if(!hit)return;
  choose(hit.index);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,index:hit.index,bridge:hit.bridge&&adjustable()&&!locked()};
  if(drag.bridge)canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove',(e)=>{
  if(!drag?.bridge||drag.id!==e.pointerId||selected!==drag.index)return;
  if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<3)return;
  drag.moved=true;
  const value=scene?.dragValue(drag.index,e.clientX,e.clientY);
  if(value!=null)setValue(value,true);
});
canvas.addEventListener('pointerup',(e)=>{
  if(drag?.id!==e.pointerId)return;
  const moved=drag.moved;drag=undefined;
  if(moved)status(STRINGS[selected]+'弦柱位已改变，拨弦听听。');
  else play('play');
});
canvas.addEventListener('pointercancel',()=>{drag=undefined;});
canvas.addEventListener('keydown',(e)=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')choose(selected+(e.key==='ArrowRight'?1:-1));
  else if(e.key==='ArrowUp'||e.key==='ArrowDown')setValue(values[selected]+(e.key==='ArrowUp'?5:-5));
  else if(e.key==='Enter'||e.key===' ')play('play');
  else return;
  e.preventDefault();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&job)stop('离开页面后已停止播放。');});
window.addEventListener('pagehide',()=>{stop();scene?.dispose();});
window.addEventListener('pageshow',(event)=>{if(event.persisted){mount();render();}});
reduce.addEventListener?.('change',()=>{if(reduce.matches)playing=[];paint();});
if($('mute').checked)audioStatus('筝室沿用学院静音设置，可在此单独开启。');
render();
