import {
  ANTICIPATION_CASES, blankAnticipationDraft, referenceAnticipationDraft,
  anticipationPlan, gradeAnticipation,
} from './functional-keyboard-anticipation-model.js';
import {anticipationAudio} from './functional-keyboard-anticipation-audio.js';
import {mountAnticipationStage} from './functional-keyboard-anticipation-scene.js';

const $=id=>document.getElementById('fka-'+id);
const el=Object.fromEntries(['exercise','open','title','close','stage','canvas','fallback','prior','next','piece','clock','brief',
  'entry-field','entry-beats','entry-note','pitches','written','demos','status','submit','reset','result','checks','stop'].map(key=>[key,$(key)]));
const cases=[...el.exercise.querySelectorAll('[data-fka-case]')];
const joins=[...el.exercise.querySelectorAll('[data-fka-join]')];
const slots=[...el.exercise.querySelectorAll('[data-fka-slot]')];
const players=[...el.exercise.querySelectorAll('[data-fka-play],[data-fka-demo]')];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const joinName={rearticulate:'提前后重弹',hold:'提前后持续',late:'只在换和弦时起音'};
const draftByCase={guided:blankAnticipationDraft(),transfer:blankAnticipationDraft()};
const legStop=document.getElementById('fk-stop'),legacyEditor=document.getElementById('fk-editor');
const stage=mountAnticipationStage(el.canvas,{onSlot:pickSlot,onPitch:writePitch});
const audio=anticipationAudio(()=>quiet('音频时钟暂停，未把这一轮当作试听完成。'));
const pitchLetters=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const baseResult='等待核对。练习判定基于写入的音与拍点，不判定你是否听见。';
const beatLabels={3:'第 4 拍',3.25:'第 4 拍后 ¼',3.5:'第 4 拍后 ½',3.75:'第 4 拍后 ¾',4:'下一小节第 1 拍'};
let mode='guided',active='entry',session=null,version=0,raf=0,lastTick=-1;

const exercise=()=>ANTICIPATION_CASES[mode];
const draft=()=>draftByCase[mode];
const spell=midi=>exercise().pitchNames[midi]??(Number.isInteger(midi)?pitchLetters[midi%12]+(Math.floor(midi/12)-1):'未写');
const yes=(element,value)=>element.setAttribute('aria-pressed',String(value));
const canSlot=(id)=>id==='entry'?draft().join!=='late':draft().join!=='hold';
function labelChord(chord){
  return chord.symbol+' · '+chord.notes.map(spell).join(' ');
}
function clearGrade(){
  delete el.result.dataset.passed;el.result.textContent=baseResult;el.checks.replaceChildren();
}
function refreshControls(){
  const d=draft();
  for(const node of joins)yes(node,d.join===node.dataset.fkaJoin);
  for(const node of slots){
    const id=node.dataset.fkaSlot,possible=canSlot(id);
    node.disabled=!possible;
    node.querySelector('span').textContent=possible?spell(d[id+'Midi']):'不写';
    yes(node,possible&&active===id);
  }
  el['entry-field'].disabled=d.join==='late';
  for(const node of el['entry-beats'].querySelectorAll('button'))yes(node,Number(node.dataset.fkaEntryBeat)===d.entryBeat&&d.join!=='late');
  for(const node of el.pitches.querySelectorAll('button'))yes(node,Number(node.dataset.fkaPitch)===d[active+'Midi']);
  const left=d.join==='late'?'未提前':(d.entryBeat===null?'未选时间':beatLabels[d.entryBeat])+' · '+spell(d.entryMidi);
  const right=d.join==='hold'?'不另起奏':spell(d.landingMidi);
  el.written.textContent='草稿｜'+(joinName[d.join]||'未选连法')+'｜早键：'+left+'｜边界键：'+right;
  el.submit.disabled=!gradeAnticipation(exercise(),d).ready;
}
function paint(beat=null){
  const snapshot=session?.viewDraft??draft(),plan=session?.plan??anticipationPlan(exercise(),snapshot,'line');
  stage.render({exercise:exercise(),draft:snapshot,plan,active,beat});
}
function quiet(message){
  version++;audio.stop();if(raf)cancelAnimationFrame(raf);raf=0;session=null;lastTick=-1;
  for(const button of players)yes(button,false);
  if(message!==undefined)el.status.textContent=message;
  el.clock.textContent='待试听';paint();
}
function changed(message){
  quiet(message);clearGrade();refreshControls();paint();
}
function pickSlot(id){
  if(!canSlot(id))return;
  if(session)quiet('已停播并选择'+(id==='entry'?'早键。':'边界键。'));
  active=id;refreshControls();paint();
}
function writePitch(midi){
  if(!exercise().choices.includes(midi)||!canSlot(active))return;
  draft()[active+'Midi']=midi;
  changed((active==='entry'?'早键':'边界键')+'写入 '+spell(midi)+'。试听会使用实际草稿。');
}
function selectJoin(join){
  draft().join=join;
  if(!canSlot(active))active=join==='late'?'landing':'entry';
  changed('已选'+joinName[join]+'。当前使用的谱格可独立改写。');
}
function selectTiming(beat){
  if(!canSlot('entry')||!exercise().entryOptions.includes(beat))return;
  draft().entryBeat=beat;
  changed('已把早键写在'+beatLabels[beat]+'。');
}
function selectCase(next){
  if(!Object.hasOwn(ANTICIPATION_CASES,next))return;
  quiet();mode=next;active=draft().join==='late'?'landing':'entry';
  const work=exercise(),lead=work.boundaryBeat-work.entryBeat;
  el.piece.textContent=work.name+' · '+work.tonic+' · ♩ '+work.tempo;
  el.prior.textContent=labelChord(work.initial);el.next.textContent=labelChord(work.next);
  el.brief.textContent='在和弦交界前 '+(lead===.5?'半拍':'¾ 拍')+'，写入一个原和弦没有、下一和弦才有的音；到下一小节第 1 拍，同音再起一次。';
  el['entry-note'].textContent='第 4 拍位于原小节；下一小节第 1 拍才换和弦。';
  el.demos.hidden=next!=='guided';
  for(const node of cases)yes(node,mode===node.dataset.fkaCase);
  el['entry-beats'].replaceChildren(...work.entryOptions.map(beat=>{
    const node=document.createElement('button');node.type='button';node.dataset.fkaEntryBeat=String(beat);
    node.textContent=beatLabels[beat];node.addEventListener('click',()=>selectTiming(beat));return node;
  }));
  el.pitches.replaceChildren(...work.choices.map(midi=>{
    const node=document.createElement('button');node.type='button';node.dataset.fkaPitch=String(midi);
    node.dataset.dark=String(Number([1,3,6,8,10].includes(midi%12)));
    node.textContent=spell(midi);node.setAttribute('aria-label','写入 '+spell(midi));
    node.addEventListener('click',()=>writePitch(midi));return node;
  }));
  clearGrade();refreshControls();paint();
  el.status.textContent=mode==='guided'?'可先听三种对照，再写自己的谱格。':'独立换例不提供示范或答案提示。';
}
function step(){
  if(!session)return;
  const elapsed=audio.time()-session.start;
  if(elapsed>=session.plan.duration+.035){quiet('本段试听结束。');return;}
  const beat=elapsed/session.plan.beatSeconds,stamp=Math.max(0,Math.floor(beat/(reduced.matches ? .50 : .042)));
  if(stamp!==lastTick){
    lastTick=stamp;
    el.clock.textContent=beat<0?'等候起奏':beat>=exercise().boundaryBeat?'下一和弦 · 试听中':'原和弦 · 试听中';
    paint(reduced.matches?null:beat);
  }
  raf=requestAnimationFrame(step);
}
async function listen(button){
  const preview=button.dataset.fkaDemo;
  if(preview&&mode!=='guided'||el.exercise.hidden)return;
  if(session?.button===button){quiet('试听已停止。');return;}
  legStop.click();quiet();
  const own=version;
  const viewDraft=preview?referenceAnticipationDraft(exercise(),preview):{...draft()};
  const scope=({draft:'together',line:'line',harmony:'harmony'})[button.dataset.fkaPlay]??'together';
  const plan=anticipationPlan(exercise(),viewDraft,scope);
  el.status.textContent='准备本次试听……';
  try{
    const running=await audio.play(plan);
    if(!running||own!==version||el.exercise.hidden)return;
    session={...running,button,plan,viewDraft};
    yes(button,true);
    el.status.textContent=preview?'导练的'+joinName[preview]+'示例正在播放，不改你的草稿。':
      scope==='harmony'?'只试听和声，旋律轨不播放。':scope==='line'?'试听实际草稿的旋律轨，保留固定的前导音。':'试听实际草稿和和声，不补写缺少的音。';
    step();
  }catch{
    if(own===version)quiet('浏览器音频未开启。仍可查看并核对谱格，不记作已听。');
  }
}
function check(){
  const verdict=gradeAnticipation(exercise(),draft());
  if(!verdict.ready)return;
  el.result.dataset.passed=String(verdict.passed);
  el.result.textContent=verdict.passed?'通过 · 这张预现音工单成立。':'继续调整 · 查看和声、拍点和交界动作的核对结果。';
  el.checks.replaceChildren(...verdict.checks.map(({id,pass,label,detail})=>{
    const node=document.createElement('li');node.dataset.check=id;node.dataset.pass=String(pass);
    node.textContent=(pass?'通过：':'待调整：')+label+(!pass&&detail?'。'+detail:'');return node;
  }));
}
function open(){
  legStop.click();el.exercise.hidden=false;el.open.setAttribute('aria-expanded','true');
  el.title.focus();paint();
}
function close(){
  quiet();el.exercise.hidden=true;el.open.setAttribute('aria-expanded','false');el.open.focus();
}
el.open.addEventListener('click',()=>{if(el.exercise.hidden)open();else close();});
el.close.addEventListener('click',close);
el.stop.addEventListener('click',()=>quiet('试听已停止。'));
el.submit.addEventListener('click',check);
el.reset.addEventListener('click',()=>{draftByCase[mode]=blankAnticipationDraft();active='entry';changed('本轮草稿已清空。');});
for(const node of cases)node.addEventListener('click',()=>selectCase(node.dataset.fkaCase));
for(const node of joins)node.addEventListener('click',()=>selectJoin(node.dataset.fkaJoin));
for(const node of slots)node.addEventListener('click',()=>pickSlot(node.dataset.fkaSlot));
for(const node of players)node.addEventListener('click',()=>listen(node));
document.addEventListener('click',event=>{
  if(!el.exercise.hidden&&event.target.closest?.('[data-play], #fk-keys button, #fk-canvas'))
    quiet('已回到原有琴台；进阶试听已停止。');
},true);
document.addEventListener('keydown',event=>{
  if(!el.exercise.hidden&&legacyEditor.contains(document.activeElement)&&
     ['a','w','s','e','d','f','t','g','y','h','u','j'].includes(event.key))quiet('已回到原有琴台；进阶试听已停止。');
},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!el.exercise.hidden)quiet('页面已离开，试听已停止。');});
window.addEventListener('pagehide',()=>{if(!el.exercise.hidden)quiet();});
reduced.addEventListener('change',()=>{lastTick=-1;paint();});
if(el.canvas.dataset.fkaRenderer==='unavailable'){el.canvas.hidden=true;el.fallback.hidden=false;}
selectCase('guided');
