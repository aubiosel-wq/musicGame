import {
  PARTS,PART_IDS,TOTAL,LOW,HIGH,COACH,TRANSFERS,pitchName,parsePitch,putNote,
  sounding,hz,gradeScore,audioScore,guidance,position,
} from './transposition-theatre-model.js';
import { mountTheatre } from './transposition-theatre-scene.js';

const $=(name)=>document.getElementById('trans-'+name);
const canvas=$('canvas');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const partButtons=[...document.querySelectorAll('[data-part]')];
let work=COACH,mode='coach',trial=0,part='clarinet',at=0;
let tracks={clarinet:[],horn:[]},guide=false,submitted=false,coachedPass=false;
const reviewed=new Set();
let scene,audio,run,generation=0,frame=0,playhead,activeParts=[];
let targetSignature=null;
const coached=()=>mode==='coach';
const locked=()=>!coached()&&submitted;
const next=()=>TRANSFERS.findIndex(({name})=>!reviewed.has(name));
const read=()=>parsePitch($('pitch').value);
const status=(text)=>{$('status').textContent=text;};
const audioStatus=(text)=>{$('audio').textContent=text;};
try{$('mute').checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* optional */}
function mount(){
  try{scene=mountTheatre(canvas);}catch{scene=undefined;}
  canvas.hidden=!scene?.available;$('fallback').hidden=!!scene?.available;
}
mount();
for(let i=0;i<TOTAL;i++){
  const b=document.createElement('button');b.type='button';b.dataset.at=i;
  if(i%8===7)b.dataset.barEnd='';
  const tick=document.createElement('span'),v=document.createElement('small');
  tick.textContent=i%2?'＋':i%8===0?(i/8+1)+'·1':String(Math.floor(i%8/2)+1);
  b.append(tick,v);b.addEventListener('click',()=>choose(i,null,true));$('grid').append(b);
}
function sceneState(){
  const parsed=read();
  scene?.render({
    part,notes:tracks[part],
    guide:guidance(work,part,{coached:coached(),shown:guide,submitted}),
    cursor:parsed&&!locked()?{at,pitch:parsed.pitch}:null,
    playing:playhead,active:activeParts,reduced:reduce.matches,
  });
}
function renderScore(){
  if(targetSignature===work)return;
  targetSignature=work;
  $('concert').replaceChildren(...PART_IDS.map((id)=>{
    const section=document.createElement('section'),heading=document.createElement('strong'),list=document.createElement('ul');
    section.className='trans-part-score';list.className='trans-note-list';
    heading.textContent=PARTS[id].name+' 的目标实际音';
    for(const {at,pitch,length} of work.parts[id]){
      const item=document.createElement('li');
      const pos='小节 '+(Math.floor(at/8)+1)+' · '+(Math.floor(at%8/2)+1)+(at%2?'＋':'');
      item.textContent=pos+'：'+pitchName(pitch)+' ×'+length;
      item.setAttribute('aria-label',position(at)+'，实际音 '+pitchName(pitch)+'，持续 '+length+' 个八分音符');
      list.append(item);
    }
    section.append(heading,list);return section;
  }));
}
function render(){
  renderScore();
  const frozen=locked(), notes=tracks[part];
  for(const button of partButtons)button.setAttribute('aria-pressed',String(part===button.dataset.part));
  $('stage-label').textContent=PARTS[part].name+' · 记谱轨';
  $('task').textContent='两小节 · '+work.key;
  $('instruction').textContent=coached()?
    '单簧管记谱应比想听见的音高大二度，圆号应高纯五度。两个声部的长度与起音保持指挥总谱。':
    '写出左右两位乐手应读的分谱。目标音在指挥总谱；独立模式不会显示应写的音，提交后才能比对。';
  $('coach').setAttribute('aria-pressed',String(coached()));$('transfer').setAttribute('aria-pressed',String(!coached()));
  $('transfer').disabled=!coachedPass||(coached()&&next()<0);
  $('next').hidden=!frozen||next()<0;
  $('guide').hidden=!coached();$('guide').setAttribute('aria-pressed',String(guide));
  $('guide').textContent=guide?'隐藏指导记谱':'显示指导记谱';
  $('editor-title').textContent='写 '+PARTS[part].name+' 分谱';
  for(const [i,b] of [...$('grid').children].entries()){
    const note=notes.find((e)=>e.at===i);
    const held=!note&&notes.some((e)=>e.at<i&&i<e.at+e.length);
    b.dataset.note=note?'start':held?'sustain':'blank';
    b.setAttribute('aria-pressed',String(i===at));
    b.setAttribute('aria-label',position(i)+(note?'，记谱 '+note.spelling+'，'+note.length+' 格':held?'，延长前音':'，空白'));
    b.lastElementChild.textContent=note?note.spelling:held?'延':'·';
  }
  $('pitch').readOnly=frozen;$('duration').disabled=frozen;$('put').disabled=frozen;
  $('remove').disabled=frozen||!notes.some((e)=>e.at===at);
  $('clear').disabled=frozen||!notes.length;
  $('submit').disabled=frozen||!PART_IDS.every((id)=>tracks[id].length);
  const focus=$('focus').value;
  const hasTake=PART_IDS.some((id)=>(focus==='both'||id===focus)&&tracks[id].length);
  $('preview').disabled=!hasTake;$('compare').disabled=!hasTake;
  $('note').disabled=!read();
  $('reference').textContent=run?.kind==='reference'?'停止目标试听':'听指挥目标';
  $('preview').textContent=run?.kind==='preview'?'停止分谱试听':'听我的分谱';
  $('compare').textContent=run?.kind==='compare'?'停止 A / B':'A / B 比较';
  sceneState();
}
function choose(index,pitch=null,load=false){
  at=Math.max(0,Math.min(TOTAL-1,index));
  if(!locked()){
    const note=load?tracks[part].find((e)=>e.at===at):null;
    if(pitch!==null)$('pitch').value=pitchName(pitch);
    else if(note)$('pitch').value=note.spelling;
    if(note)$('duration').value=String(note.length);
  }
  render();
}
function choosePart(id){
  if(id===part)return;
  part=id;
  choose(at,null,true);
  status('正在查看 '+PARTS[id].name+' 的分谱。');
}
function invalidate(){
  if(submitted){submitted=false;$('feedback').hidden=true;}
}
function put(){
  if(locked())return;
  const note=read();
  if(!note){status('请输入 G3–C6 的音高，例如 F#4。');return;}
  const result=putNote(tracks[part],{...note,at,length:Number($('duration').value)});
  if(result.error){status(result.error);return;}
  if(run?.kind==='preview'||run?.kind==='compare')stop('分谱已更改，正在试听的版本已停止。');
  tracks[part]=result.notes;invalidate();
  status('写入 '+PARTS[part].name+'：'+position(at)+'，'+note.spelling+'。');
  render();
}
function remove(){
  if($('remove').disabled)return;
  if(run?.kind==='preview'||run?.kind==='compare')stop('分谱已更改，正在试听的版本已停止。');
  tracks[part]=tracks[part].filter((e)=>e.at!==at);invalidate();status('已移除本声部的起音。');render();
}
function change(nextMode,index=0){
  if(nextMode===mode&&(coached()||index===trial))return;
  if(nextMode==='transfer'&&(!coachedPass||!TRANSFERS[index]||reviewed.has(TRANSFERS[index].name)))return;
  stop();
  mode=nextMode;trial=index;work=coached()?COACH:TRANSFERS[index];part='clarinet';at=0;
  tracks={clarinet:[],horn:[]};
  guide=submitted=false;
  $('pitch').value='C4';$('duration').value='2';$('feedback').hidden=true;
  status('');audioStatus('选合奏或独奏，核对实际发声。');render();
}
function review(){
  if($('submit').disabled)return;
  stop();
  const grade=gradeScore(work,tracks);
  submitted=true;
  if(coached()&&grade.passed)coachedPass=true;
  if(!coached())reviewed.add(work.name);
  $('result-title').textContent=grade.passed?'两份分谱全部匹配':'逐声部核对';
  const rows=PART_IDS.map((id)=>{
    const {onset,pitch,rhythm,total,extra,rows,passed}=grade.parts[id];
    const section=document.createElement('section'),summary=document.createElement('p'),list=document.createElement('ul');
    summary.dataset.pass=String(passed);
    summary.textContent=PARTS[id].name+'：起音 '+onset+'/'+total+'，实际音高 '+pitch+'/'+total+
      '，时值 '+rhythm+'/'+total+'，多写 '+extra+'。';
    for(const {at,target,player,pitch:correctPitch,rhythm:correctTime} of rows){
      if(correctPitch&&correctTime)continue;
      const li=document.createElement('li');
      const played=player?player.spelling+' 实响 '+pitchName(sounding(id,player.pitch))+' ×'+player.length:'漏写';
      const wanted=target?pitchName(target.pitch)+' ×'+target.length:'此处应休止';
      li.textContent=position(at)+'：'+played+'；实响目标 '+wanted+'。';
      list.append(li);
    }
    section.append(summary,list);return section;
  });
  $('result').replaceChildren(...rows);
  $('feedback').hidden=false;
  status(coached()?(grade.passed?'已解锁独立移调。':'指导分谱可以继续订正。'):
    next()<0?'三组独立移调都已提交。':'已提交，本轮分谱已锁定。');
  render();$('result-title').focus();
}
function now(){
  const stamp=audio.getOutputTimestamp?.(),t=performance.now();
  return stamp?.contextTime>0&&stamp.performanceTime>0&&Math.abs(t-stamp.performanceTime)<1000?
    stamp.contextTime+(t-stamp.performanceTime)/1000:audio.currentTime;
}
function note(job,voice,when,frequency,length){
  const timbre=voice==='clarinet'?[[1,.18,'sine'],[3,.075,'sine'],[5,.016,'sine']]:
    [[1,.16,'triangle'],[2,.092,'sine'],[3,.037,'sine']];
  for(const [harmonic,level,wave] of timbre){
    const o=audio.createOscillator(),a=audio.createGain();
    o.type=wave;o.frequency.value=frequency*harmonic;
    a.gain.setValueAtTime(.0001,when);
    a.gain.linearRampToValueAtTime(level,when+.034);
    a.gain.linearRampToValueAtTime(level*.69,when+length);
    a.gain.exponentialRampToValueAtTime(.0001,when+length+.042);
    o.connect(a).connect(job.buses[voice]);o.start(when);o.stop(when+length+.055);
    o.addEventListener('ended',()=>{o.disconnect();a.disconnect();},{once:true});job.sources.push(o);
  }
}
function stop(message){
  generation++;cancelAnimationFrame(frame);
  if(run){
    const {master,sources}=run;
    master.gain.cancelScheduledValues(audio.currentTime);master.gain.setTargetAtTime(0,audio.currentTime,.008);
    for(const o of sources)try{o.stop(audio.currentTime+.037);}catch{/* ended */}
    setTimeout(()=>master.disconnect(),75);
  }
  run=undefined;playhead=undefined;activeParts=[];
  if(message)audioStatus(message);
  render();
}
async function play(kind){
  if(run?.kind===kind){stop('已停止试听。');return;}
  if($('mute').checked){audioStatus('剧场已静音。取消静音后再听。');$('mute').focus();return;}
  if(kind==='note'&&!read())return;
  stop();
  const pending=++generation;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio unavailable');
    audio??=new Audio({latencyHint:'interactive'});
    if(audio.state!=='running')await audio.resume();
    if(pending!==generation||$('mute').checked||document.hidden)return;
    if(audio.state!=='running')throw new Error('Web Audio not active');
    const master=audio.createGain();master.gain.value=.65;master.connect(audio.destination);
    const buses=Object.fromEntries(PART_IDS.map((id,i)=>{
      if(typeof audio.createStereoPanner!=='function')return [id,master];
      const panner=audio.createStereoPanner();panner.pan.value=[-.30,.30][i];panner.connect(master);return [id,panner];
    }));
    const job={kind,master,buses,start:audio.currentTime+.19,sources:[]};
    run=job;
    const focus=$('focus').value;
    const template=audioScore(work,null,focus),take=audioScore(work,tracks,focus),gap=.44;
    let scenes=[],duration;
    if(kind==='note'){
      note(job,part,job.start,hz(sounding(part,read().pitch)),.56);
      duration=.68;
    }else if(kind==='compare'){
      scenes=[{when:0,data:template,source:'ref'},{when:template.duration+gap,data:take,source:'mine'}];
      duration=template.duration+gap+take.duration;
    }else{
      const data=kind==='reference'?template:take;
      scenes=[{when:0,data,source:kind==='reference'?'ref':'mine'}];duration=data.duration;
    }
    for(const seq of scenes)for(const e of seq.data.events){
      note(job,e.part,job.start+seq.when+e.when,e.frequency,e.lengthSec);
    }
    audioStatus(({note:'正在播放这个记谱音的实际发声。',reference:'正在试听指挥的实际音高。',preview:'正在试听你写的分谱。',compare:'正在比较 A（指挥）与 B（你的分谱）。'})[kind]);
    render();
    let lastSource='';
    function animate(){
      if(run!==job||pending!==generation)return;
      const elapsed=now()-job.start;
      if(elapsed>=duration){stop('试听完成。');return;}
      const s=scenes.find(({when,data})=>elapsed>=when&&elapsed-when<data.duration);
      if(s&&kind==='compare'&&s.source!==lastSource){
        lastSource=s.source;
        audioStatus(s.source==='ref'?'A：正在听指挥目标。':'B：正在听你写的分谱。');
      }
      // In transfer, target playback never paints a transposed note or a sounding
      // instrument cue. Editing and preview remain based only on player entries.
      if(s&&(!reduce.matches)&&(coached()||s.source==='mine')){
        const offset=elapsed-s.when;
        playhead=Math.min(TOTAL,offset/s.data.pulse);
        activeParts=[...new Set(s.data.events.filter((e)=>offset>=e.when&&offset-e.when<e.lengthSec).map((e)=>e.part))];
        sceneState();
      }else if(Number.isFinite(playhead)||activeParts.length){
        playhead=undefined;activeParts=[];sceneState();
      }
      frame=requestAnimationFrame(animate);
    }
    frame=requestAnimationFrame(animate);
  }catch{
    stop('未能播放声音。可用给定谱面和文字反馈继续练习。');
  }
}
for(const b of partButtons)b.addEventListener('click',()=>choosePart(b.dataset.part));
$('coach').addEventListener('click',()=>change('coach'));
$('transfer').addEventListener('click',()=>{if(coached())change('transfer',next());});
$('next').addEventListener('click',()=>{if(locked())change('transfer',next());});
$('guide').addEventListener('click',()=>{if(coached()){guide=!guide;render();}});
$('pitch').addEventListener('input',render);
$('put').addEventListener('click',put);$('remove').addEventListener('click',remove);
$('clear').addEventListener('click',()=>{
  if(locked())return;
  if(run?.kind==='preview'||run?.kind==='compare')stop();
  tracks[part]=[];invalidate();status('已清空 '+PARTS[part].name+' 的分谱。');render();
});
$('submit').addEventListener('click',review);
for(const kind of ['reference','preview','compare','note'])$(kind).addEventListener('click',()=>play(kind));
$('focus').addEventListener('change',()=>stop('试听声部已切换。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'剧场已静音。':'剧场声音已开启。'));
canvas.addEventListener('pointerup',(e)=>{
  if(e.button!==0)return;
  const hit=scene?.pick(e.clientX,e.clientY);
  if(hit?.part)choosePart(hit.part);
  else if(hit&& !locked())choose(hit.at,hit.pitch);
});
canvas.addEventListener('keydown',(e)=>{
  if(locked()||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')choose(at+(e.key==='ArrowRight'?1:-1),null,true);
  else if(e.key==='ArrowUp'||e.key==='ArrowDown')choose(at,Math.max(LOW,Math.min(HIGH,(read()?.pitch??60)+(e.key==='ArrowUp'?1:-1))));
  else if(e.key==='Enter')put();
  else if(e.key==='Delete'||e.key==='Backspace')remove();
  else return;
  e.preventDefault();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&run)stop('离开页面后已停止播放。');});
window.addEventListener('pagehide',()=>{stop();scene?.dispose();});
window.addEventListener('pageshow',(event)=>{if(event.persisted){mount();render();}});
reduce.addEventListener?.('change',sceneState);
if($('mute').checked)audioStatus('剧场已沿用学院静音设置，可在这里单独开启。');
render();
