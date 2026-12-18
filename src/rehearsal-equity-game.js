import {LABS,FORMS,FORM_NAMES,KIND_NAMES,NOTE_RANGE,blank,audible,grade,beatLabel,pitchName,normalizeCell} from './rehearsal-equity-model.js';
import {mountCourt} from './rehearsal-equity-scene.js';

const get=id=>document.getElementById('eq-'+id);
const el=Object.fromEntries(['guide','transfer','title','meter','brief','canvas','nocanvas','seats','need','format','slot','resources',
  'play-ref','play-text','play-board','stop','audio-state','original','text','board','grid','position','kind','pitch','save','grade','status','feedback','result-title','result-rows'].map(id=>[id,get(id)]));
const symbol={rest:'·',attack:'●',hold:'▬'};
const selected=(element,value)=>element.setAttribute('aria-pressed',String(value));
let lab=LABS.guide, plan=blank(lab), form='text', tick=0, seat=0, unlocked=false, grid=[], seatButtons=[];
let audio, active, sequence=0;
const court=mountCourt(el.canvas,index=>setSeat(index,'已选 '+lab.groups[index].name+'。下方材料与轮次对应本席。'));
el.canvas.hidden=!court.available;el.nocanvas.hidden=court.available;

const noteName=x=>x.kind==='rest'?KIND_NAMES.rest:pitchName(x.pitch)+' · '+KIND_NAMES[x.kind];
function node(tag,value,className){
  const x=document.createElement(tag);if(value!==undefined)x.textContent=value;if(className)x.className=className;return x;
}
for(let pitch=NOTE_RANGE.min;pitch<=NOTE_RANGE.max;pitch++){
  const option=node('option',pitchName(pitch));option.value=String(pitch);el.pitch.append(option);
}
function updateOriginal(){
  el.original.replaceChildren(...lab.score.map((x,i)=>node('li',beatLabel(lab,i)+'：'+noteName(x)+(x.kind==='hold'&&i===lab.beats*2?'（跨小节保持）':''))));
}
function chooseTick(index){
  tick=index;refreshEditor(true);
}
function setSeat(index,message){
  if(!lab.groups[index])return;
  seat=index;refreshSeat();
  if(message)el.status.textContent=message;
}
function createGrid(){
  grid=lab.score.map((_,i)=>{
    const b=node('button');b.type='button';b.dataset.tick=String(i);
    b.addEventListener('click',()=>chooseTick(i));return b;
  });
  el.grid.replaceChildren(...grid);
}
function createSeats(){
  seatButtons=lab.groups.map((g,i)=>{
    const b=node('button',g.name);b.type='button';b.dataset.seat=g.id;
    b.addEventListener('click',()=>setSeat(i));return b;
  });
  el.seats.replaceChildren(...seatButtons);
}
function refreshEditor(syncInputs=false){
  el.grid.dataset.format=form;
  for(const [i,b] of grid.entries()){
    const cell=plan.drafts[form][i];
    selected(b,i===tick);b.dataset.kind=cell.kind;
    const bar=node('small',beatLabel(lab,i));const glyph=node('b',symbol[cell.kind]);
    glyph.setAttribute('aria-hidden','true');
    b.replaceChildren(bar,glyph,node('span',noteName(cell)));
    b.setAttribute('aria-label',beatLabel(lab,i)+'：'+noteName(cell));
  }
  const item=plan.drafts[form][tick];
  el.position.textContent=FORM_NAMES[form]+' / '+beatLabel(lab,tick)+' · '+noteName(item);
  if(syncInputs){
    el.kind.value=item.kind;
    el.pitch.value=String(item.pitch??60);
    el.pitch.disabled=item.kind==='rest';
  }
  for(const key of FORMS)selected(el[key],form===key);
  court.draw(lab,plan,seat);
}
function refreshSeat(){
  for(const [i,b] of seatButtons.entries())selected(b,i===seat);
  const g=lab.groups[seat],a=plan.assignments[g.id];
  el.need.textContent=g.name+'：'+g.need;
  el.format.value=a.form;el.slot.value=String(a.slot);
  const {use}=grade(lab,plan);
  el.resources.textContent='上半轮：文字 '+use[1].text+'/2、图形 '+use[1].board+'/1　 下半轮：文字 '+use[2].text+'/2、图形 '+use[2].board+'/1';
  court.draw(lab,plan,seat);
}
function resetCheck(){
  if(!el.feedback.hidden){el.feedback.hidden=true;el.status.textContent='草案已更改，需要重新检查。';}
}
function switchLab(id){
  if(!LABS[id]||id===lab.id||(id==='transfer'&&!unlocked))return;
  stopAudio('换入新委托。可比对三份材料。');
  lab=LABS[id];plan=blank(lab);seat=0;form='text';tick=0;
  startLab();
  el.status.textContent='新委托已打开。原稿不同，席位与可用轮次也不同。';
}
function startLab(){
  el.feedback.hidden=true;
  el.title.textContent=lab.title;el.meter.textContent=lab.caption+' · '+lab.bpm+' BPM';
  el.brief.textContent=lab.id==='guide'?'两篇草稿都有故意的传抄偏差。先分辨跨小节保持和同音重奏，再分配两轮席位。':'用这一份新原稿核对两篇草稿。未确认偏好的席位要留真实可提供的备选，不把未知当作已知。';
  selected(el.guide,lab.id==='guide');selected(el.transfer,lab.id==='transfer');
  createSeats();createGrid();updateOriginal();refreshSeat();refreshEditor(true);
}
for(const f of FORMS)el[f].addEventListener('click',()=>{form=f;refreshEditor(true);});
el.guide.addEventListener('click',()=>switchLab('guide'));el.transfer.addEventListener('click',()=>switchLab('transfer'));
el.kind.addEventListener('change',()=>{el.pitch.disabled=el.kind.value==='rest';});
el.save.addEventListener('click',()=>{
  const next=normalizeCell({kind:el.kind.value,pitch:Number(el.pitch.value)});
  if(!next)return;
  resetCheck();
  plan.drafts[form][tick]={...next};refreshEditor(true);
  el.status.textContent='已写入 '+FORM_NAMES[form]+'：'+beatLabel(lab,tick)+'，'+noteName(next)+'。另一稿未更改。';
});
function saveAssignment(){
  resetCheck();
  plan.assignments[lab.groups[seat].id]={form:el.format.value,slot:Number(el.slot.value)};
  refreshSeat();
  el.status.textContent='已记录 '+lab.groups[seat].name+' 的材料与轮次，不代表确认了实际偏好。';
}
el.format.addEventListener('change',saveAssignment);el.slot.addEventListener('change',saveAssignment);
el.grade.addEventListener('click',()=>{
  const r=grade(lab,plan);el.feedback.hidden=false;
  const rows=[];
  for(const f of FORMS){
    const g=r.forms[f],e=g.errors;
    rows.push(node('li',FORM_NAMES[f]+'：'+(g.pass?'精确等价。':
      '发声/休止 '+e.rest.length+' 格、音高 '+e.pitch.length+' 格、起音/保持 '+e.entry.length+
      ' 格、未接续保持 '+e.link.length+' 格'+(e.invalid.length||g.badLength?'；有无效格或格数':'')+'。')));
  }
  for(const [i,g] of r.groups.entries()){
    const issues=[!g.form&&'材料不满足已知条件或未预留两套',!g.slot&&'轮次不匹配',!g.capacity&&'未分配或资源超额',!g.evidence&&'本席收到的谱稿证据不全'].filter(Boolean);
    rows.push(node('li',lab.groups[i].name+'：'+(g.pass?(g.pending?'两套等价材料已预留，偏好仍待确认。':'本席的材料与轮次有效。'):issues.join('；')+'。')));
  }
  el['result-rows'].replaceChildren(...rows);
  el['result-title'].textContent=r.pass?'两稿等价 · 各席有案':'还有条件未满足';
  if(r.pass&&lab.id==='guide'){unlocked=true;el.transfer.disabled=false;}
  el.status.textContent=r.pass?'检查完成。只核对谱稿与计划，不推断哪位学习者已掌握。':'检查完成。可分别修谱与调度，结果不会替你指出正确格。';
  el['result-title'].focus();
});
function stopAudio(message){
  sequence++;
  if(active){
    clearTimeout(active.timer);
    const now=audio.currentTime;active.master.gain.setTargetAtTime(0,now,.008);
    for(const osc of active.sources){try {osc.stop(now+.025);} catch {}}
    const last=active.master;
    setTimeout(()=>{try{last.disconnect();}catch{}},55);
    active=null;
  }
  el.stop.disabled=true;
  if(message)el['audio-state'].textContent=message;
}
async function listen(which){
  stopAudio();const serial=sequence;
  const source=which==='ref'?lab.score:plan.drafts[which];
  const name=which==='ref'?'原稿':FORM_NAMES[which];
  try {
    const Ctor=window.AudioContext||window.webkitAudioContext;if(!Ctor)throw new Error('audio not available');
    audio??=new Ctor();
    if(audio.state!=='running')await audio.resume();
    if(serial!==sequence)return;
    if(audio.state!=='running')throw new Error('audio not ready');
    const a=audible(lab,source),start=audio.currentTime+.055,master=audio.createGain(),sources=[];
    master.gain.value=.58;master.connect(audio.destination);
    for(const e of a.events){
      const at=start+e.time,tail=at+e.length,o=audio.createOscillator(),g=audio.createGain();
      o.type='triangle';o.frequency.value=e.hz;
      g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(.22,at+Math.min(.012,e.length*.18));
      g.gain.setValueAtTime(.22,tail-Math.min(.025,e.length*.22));g.gain.linearRampToValueAtTime(0,tail);
      o.connect(g);g.connect(master);o.start(at);o.stop(tail);sources.push(o);
    }
    const timer=setTimeout(()=>{
      if(sequence!==serial)return;
      master.disconnect();active=null;el.stop.disabled=true;el['audio-state'].textContent=name+'试听结束。';
    },(a.duration+.08)*1000);
    active={timer,master,sources};el.stop.disabled=false;
    el['audio-state'].textContent='正在试听'+name+'。'+(a.orphans.length?'未接续的保持仍是静音。':'相邻同音的起音会重新发声。');
  }catch{if(sequence===serial)el['audio-state'].textContent='声音不可用。可用原稿事件表和两份材料逐格比对。';}
}
for(const key of ['ref',...FORMS])el['play-'+key].addEventListener('click',()=>listen(key));
el.stop.addEventListener('click',()=>stopAudio('已停止试听。'));
window.addEventListener('pagehide',()=>stopAudio());
startLab();
