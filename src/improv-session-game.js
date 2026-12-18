import {LOW,HIGH,FROM,END,COACH,TRANSFERS,noteName,parseNote,hz,motif,position,insert,evaluateResponse,exampleResponse,musicPlan} from './improv-session-model.js';
import { mountImprov } from './improv-session-scene.js';
const $=(part)=>document.getElementById('improv-'+part);
const canvas=$('canvas'), reduce=matchMedia('(prefers-reduced-motion: reduce)');
let piece=COACH,mode='coach',trial=0,guide=false,passedGuide=false,submitted=false,heardCall=false,at=FROM,response=[];
const reviewed=new Set();
let scene,audio,job,pending=0,frame=0,pulse,lights=[];
const coached=()=>mode==='coach';
const locked=()=>!coached()&&submitted;
const next=()=>TRANSFERS.findIndex((p)=>!reviewed.has(p.key));
const pitch=()=>parseNote($('pitch').value);
const status=(t)=>{$('status').textContent=t;};
const audioStatus=(t)=>{$('audio').textContent=t;};
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* optional */}
function mount(){
  try{scene=mountImprov(canvas);}catch{scene=undefined;}
  canvas.hidden=!scene?.available;$('fallback').hidden=!!scene?.available;
}
mount();
for(let i=FROM;i<END;i++){
  const b=document.createElement('button'),tick=document.createElement('span'),mark=document.createElement('small');
  b.type='button';b.dataset.at=i;
  if(i%8===7)b.dataset.barEnd='';
  tick.textContent=i%2?'＋':i%8===0?(i/8)+'·1':String(Math.floor(i%8/2)+1);
  b.append(tick,mark);b.addEventListener('click',()=>choose(i,null,true));$('grid').append(b);
}
function paint(){
  const midi=pitch();
  scene?.render({
    notes:response,cursor:!locked()&&midi!==null?{at,pitch:midi}:null,
    example:coached()&&guide?exampleResponse(piece):[],
    step:pulse,active:lights,reduced:reduce.matches,
  });
}
const playbackNames={
  backing:['只听伴奏','停止伴奏'],
  call:['听问句','停止问句'],
  solo:['独奏回应','停止独奏'],
  join:['问答合奏','停止合奏'],
  compare:['A / B 比较','停止 A / B'],
  note:['试听音高','停止音高'],
};
function render(){
  const closed=locked();
  const [a,b]=motif(piece);
  $('task').textContent=piece.key+' · 问答练习';
  $('chords').textContent=piece.chords.join(' → ')+' · ii7 → V7 → Imaj7';
  $('motif').textContent=coached()?'指导：在回应第 1 小节第 1 拍入场；问句前两个起音间隔为 '+a+'、'+b+' 个八分格。金色条只是一种写法。':
    '本轮指定在回应第 1 小节第 1 拍入场。请从问句听出前两个起音间隔；不展示固定回应。';
  $('coach').setAttribute('aria-pressed',String(coached()));$('transfer').setAttribute('aria-pressed',String(!coached()));
  $('transfer').disabled=!passedGuide||(coached()&&next()<0);
  $('next').hidden=!closed||next()<0;
  $('guide').hidden=!coached();$('guide').setAttribute('aria-pressed',String(guide));
  $('guide').textContent=guide?'隐藏示例':'显示一条示例';
  for(const b of $('grid').children){
    const i=Number(b.dataset.at),e=response.find((n)=>n.at===i);
    const sustain=!e&&response.some((n)=>n.at<i&&i<n.at+n.length);
    b.dataset.note=e?'start':sustain?'sustain':'blank';
    b.lastElementChild.textContent=e?noteName(e.pitch):sustain?'延':'·';
    b.setAttribute('aria-pressed',String(at===i));
    b.setAttribute('aria-label',position(i)+(e?'，'+noteName(e.pitch)+'，'+e.length+' 格':sustain?'，延长前音':'，空白'));
  }
  $('pitch').readOnly=closed;$('duration').disabled=closed;$('put').disabled=closed;
  $('remove').disabled=closed||!response.some((e)=>e.at===at);
  $('submit').disabled=closed||!response.length||(!coached()&&!heardCall);$('clear').disabled=closed||!response.length;
  for(const [kind,names] of Object.entries(playbackNames))$(kind).textContent=job?.kind===kind?names[1]:names[0];
  for(const kind of ['solo','join','compare'])$(kind).disabled=!response.length;
  $('note').disabled=pitch()===null;
  paint();
}
function choose(index,midi=null,load=false){
  at=Math.max(FROM,Math.min(END-1,index));
  if(!locked()){
    const item=load?response.find((e)=>e.at===at):null;
    if(midi!==null)$('pitch').value=noteName(midi);
    else if(item)$('pitch').value=noteName(item.pitch);
    if(item)$('duration').value=item.length;
  }
  render();
}
function invalidate(){if(submitted){submitted=false;$('feedback').hidden=true;}}
function edit(){
  if(locked())return;
  const result=insert(response,{at,pitch:pitch(),length:Number($('duration').value)});
  if(result.error){status(result.error);return;}
  if(['solo','join','compare'].includes(job?.kind))stop('回应已改变，试听已停止。');
  response=result.notes;invalidate();
  status('写入'+position(at)+'，'+noteName(pitch())+'。');render();
}
function erase(){
  if($('remove').disabled)return;
  if(['solo','join','compare'].includes(job?.kind))stop('回应已改变，试听已停止。');
  response=response.filter((n)=>n.at!==at);invalidate();status('已移除该起音。');render();
}
function change(nextMode,index=0){
  if(nextMode===mode&&(coached()||index===trial))return;
  if(nextMode==='transfer'&&(!passedGuide||!TRANSFERS[index]||reviewed.has(TRANSFERS[index].key)))return;
  stop();
  mode=nextMode;trial=index;piece=coached()?COACH:TRANSFERS[index];
  guide=submitted=heardCall=false;at=FROM;response=[];
  $('pitch').value='C4';$('duration').value=1;$('feedback').hidden=true;
  status('');audioStatus('先听第 1 小节问句，再写第 2、3 小节回应。');render();
}
function review(){
  if($('submit').disabled)return;
  stop();
  const grade=evaluateResponse(piece,response);
  submitted=true;
  if(coached()&&grade.passed)passedGuide=true;
  if(!coached())reviewed.add(piece.key);
  const [a,b]=motif(piece);
  $('result-title').textContent=grade.passed?'回应满足练习条件':'按三项练习条件核对';
  $('result').replaceChildren(...[
    [grade.rhythm,'动机节奏：问句前两段间隔为 '+a+'、'+b+' 个八分格。'],
    [grade.onTime,'入场：'+(grade.motifEntry?'起始动机在回应第 1 拍。':'起始动机没有踩回应第 1 拍。')+
      (grade.cadenceOnTime?' 属段贴小节线进入主段。':' 属段末音应贴住小节线，主段首音要踩第 1 拍。')],
    [!!grade.resolve,'导向音：'+(grade.resolve==='leading'?'属三音向上半音解决到主音。':grade.resolve==='seventh'?
      '属七音向下半音解决到主和弦三音。':'尝试用属三音上行半音，或属七音下行半音。')],
  ].map(([ok,text])=>{const li=document.createElement('li');li.dataset.pass=String(ok);li.textContent=(ok?'通过 · ':'再听 · ')+text;return li;}));
  $('feedback').hidden=false;
  status(coached()?(grade.passed?'新调回应已解锁。可继续练不同写法。':'可以继续修改。'):
    next()<0?'三组新调回应都已提交。':'已提交。本轮可试听，不能再改写。');
  render();$('result-title').focus();
}
function currentTime(){
  const s=audio.getOutputTimestamp?.(),n=performance.now();
  return s?.contextTime>0&&s.performanceTime>0&&Math.abs(n-s.performanceTime)<1000?s.contextTime+(n-s.performanceTime)/1000:audio.currentTime;
}
function tone(run,when,length,frequency,volume,wave,bus,bend=0){
  const o=audio.createOscillator(),g=audio.createGain();
  o.type=wave;o.frequency.setValueAtTime(frequency,when);
  if(bend)o.frequency.exponentialRampToValueAtTime(bend,when+Math.min(length,.075));
  g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(volume,when+.009);
  g.gain.exponentialRampToValueAtTime(Math.max(.00011,volume*.52),when+length);
  g.gain.exponentialRampToValueAtTime(.0001,when+length+.047);
  o.connect(g).connect(bus);o.start(when);o.stop(when+length+.057);
  o.addEventListener('ended',()=>{o.disconnect();g.disconnect();},{once:true});run.sources.push(o);
}
const instrument=(seat)=>['hat','snare','kick'].includes(seat)?'drums':seat==='call'||seat==='lead'?'lead':seat;
function sound(run,when,event){
  const {seat,duration,pitch}=event, bus=run.buses[instrument(seat)],f=hz(pitch);
  if(seat==='bass'){
    tone(run,when,duration,f,.18,'triangle',bus);
    tone(run,when,duration*.55,f*2,.06,'sine',bus);
  }else if(seat==='keys'){
    tone(run,when,duration,f,.075,'triangle',bus);
    tone(run,when,duration*.60,f*3,.022,'sine',bus);
  }else if(seat==='hat')tone(run,when,duration,3260,pitch ? .025 : .044,'triangle',bus);
  else if(seat==='kick')tone(run,when,duration,122,.24,'sine',bus,47);
  else if(seat==='snare'){
    tone(run,when,duration,303,.17,'triangle',bus,175);
    tone(run,when,duration*.73,1700,.063,'triangle',bus);
  }else{
    tone(run,when,duration,f,seat==='call' ? .21 : .23,'triangle',bus);
    tone(run,when,duration*.95,f*2,.08,'sine',bus);
  }
}
function stop(message){
  pending++;cancelAnimationFrame(frame);
  if(job){
    const {master,sources}=job;
    master.gain.cancelScheduledValues(audio.currentTime);master.gain.setTargetAtTime(0,audio.currentTime,.008);
    for(const o of sources)try{o.stop(audio.currentTime+.036);}catch{/* ended */}
    setTimeout(()=>master.disconnect(),75);
  }
  job=undefined;pulse=undefined;lights=[];
  if(message)audioStatus(message);render();
}
async function play(kind){
  if(job?.kind===kind){stop('已停止播放。');return;}
  if($('mute').checked){audioStatus('舞台已静音。请取消静音后播放。');$('mute').focus();return;}
  if(kind==='note'&&pitch()===null)return;
  stop();const token=++pending;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio unavailable');
    audio??=new Audio({latencyHint:'interactive'});
    if(audio.state!=='running')await audio.resume();
    if(token!==pending||$('mute').checked||document.hidden)return;
    if(audio.state!=='running')throw new Error('Web Audio not active');
    const master=audio.createGain();master.gain.value=.52;master.connect(audio.destination);
    const buses=Object.fromEntries(['bass','keys','drums','lead'].map((id,i)=>{
      if(typeof audio.createStereoPanner!=='function')return [id,master];
      const p=audio.createStereoPanner();p.pan.value=[-.32,0,.32,-.03][i];p.connect(master);return[id,p];
    }));
    const run={kind,master,buses,start:audio.currentTime+.19,sources:[]};job=run;
    const plan=kind==='note'?null:musicPlan(piece,response,kind==='compare'?'call':kind);
    let clips=plan?[{starts:0,plan}]:[];
    if(kind==='compare')clips.push({starts:plan.duration+.40,plan:musicPlan(piece,response,'join')});
    if(kind==='note')sound(run,run.start,{seat:'lead',duration:.51,pitch:pitch()});
    for(const clip of clips)for(const item of clip.plan.events)sound(run,run.start+clip.starts+item.when,item);
    const end=kind==='note'?.64:clips.at(-1).starts+clips.at(-1).plan.duration;
    audioStatus(({backing:'仅伴奏播放中。',call:'问句在第 1 小节，后两小节留给回应。',solo:'正在独奏回应。',join:'正在听问答合奏。',compare:'A：问句与伴奏。',note:'正在听单音。'})[kind]);
    render();
    let switched=false;
    function animate(){
      if(job!==run||token!==pending)return;
      const elapsed=currentTime()-run.start;
      if(elapsed>=end){
        if(['call','join','compare'].includes(kind))heardCall=true;
        stop('播放完成。');return;
      }
      const clip=clips.find((c)=>elapsed>=c.starts&&elapsed-c.starts<c.plan.duration);
      if(kind==='compare'&&!switched&&clip===clips[1]){switched=true;audioStatus('B：问句、你的回应与伴奏。');}
      if(clip&&!reduce.matches){
        const t=elapsed-clip.starts;
        const place=(kind==='solo'?FROM:0)+t/clip.plan.step;
        pulse=place>=FROM?Math.min(END,place):undefined;
        lights=[...new Set(clip.plan.events.filter((e)=>t>=e.when&&t-e.when<Math.min(e.duration,.14)).map((e)=>instrument(e.seat)))];
        paint();
      }else if(Number.isFinite(pulse)||lights.length){pulse=undefined;lights=[];paint();}
      frame=requestAnimationFrame(animate);
    }
    frame=requestAnimationFrame(animate);
  }catch{stop('未能播放声音。可查看指导动机并使用谱面编辑；真实听辨需开启声音。');}
}
$('coach').addEventListener('click',()=>change('coach'));
$('transfer').addEventListener('click',()=>{if(coached())change('transfer',next());});
$('next').addEventListener('click',()=>{if(locked())change('transfer',next());});
$('guide').addEventListener('click',()=>{if(coached()){guide=!guide;render();}});
$('pitch').addEventListener('input',render);
$('put').addEventListener('click',edit);$('remove').addEventListener('click',erase);
$('clear').addEventListener('click',()=>{
  if(locked())return;
  if(['solo','join','compare'].includes(job?.kind))stop();
  response=[];invalidate();status('本段回应已清空。');render();
});
$('submit').addEventListener('click',review);
for(const kind of Object.keys(playbackNames))$(kind).addEventListener('click',()=>play(kind));
$('mute').addEventListener('change',()=>stop($('mute').checked?'舞台已静音。':'舞台声音已开启。'));
canvas.addEventListener('pointerup',(event)=>{
  if(locked()||event.button!==0)return;
  const found=scene?.pick(event.clientX,event.clientY);if(found)choose(found.at,found.pitch);
});
canvas.addEventListener('keydown',(event)=>{
  if(locked()||event.altKey||event.ctrlKey||event.metaKey)return;
  if(event.key==='ArrowLeft'||event.key==='ArrowRight')choose(at+(event.key==='ArrowRight'?1:-1),null,true);
  else if(event.key==='ArrowUp'||event.key==='ArrowDown')
    choose(at,Math.max(LOW,Math.min(HIGH,(pitch()??LOW)+(event.key==='ArrowUp'?1:-1))));
  else if(event.key==='Enter')edit();
  else if(event.key==='Delete'||event.key==='Backspace')erase();
  else return;
  event.preventDefault();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&job)stop('离开页面后已停止播放。');});
window.addEventListener('pagehide',()=>{stop();scene?.dispose();});
window.addEventListener('pageshow',(e)=>{if(e.persisted){mount();render();}});
reduce.addEventListener?.('change',()=>{if(reduce.matches){pulse=undefined;lights=[];}paint();});
if($('mute').checked)audioStatus('舞台沿用学院静音设置，可在此单独开启。');
render();
