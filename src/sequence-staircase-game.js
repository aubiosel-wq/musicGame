import {
  CASES, RULES, makeDraft, setRule, setNote, gradeDraft, makePreview,
} from './sequence-staircase-model.js';
import { createSequenceStaircaseTransport } from './sequence-staircase-audio.js';
import { paintSequenceStaircase, sequenceStaircaseHit, sequenceStaircaseLayout } from './sequence-staircase-scene.js';

const $=name=>document.getElementById('seq-'+name);
const canvas=$('canvas'), forced=matchMedia('(forced-colors: active)');
const caseButtons=[...document.querySelectorAll('[data-seq-case]')];
const rules=[...document.querySelectorAll('[data-seq-rule]')];
const monitor={source:$('source'),draft:$('preview')};
const monitorLabel={source:'原动机',draft:'已安放草稿'};
const ruleLabel={tonal:'调内模进',real:'精确模进'};
const put=(el,copy)=>{if(el.textContent!==copy)el.textContent=copy;};
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
const notes=(array)=>array.map(note=>note.label).join(' · ');
const signed=(n)=>(n>0?'＋':n<0?'−':'')+Math.abs(n);
const quiet='只在主动按下试听时播放。';
const cases={
  guide:{
    key:'C 大调',
    work:'三个音都按本调的音级位置向上搬一个三度。保持第一个音 E4 与节奏，只填写后两音。允许有的半音间隔随调内位置变化。',
  },
  transfer:{
    key:'F 大调',
    work:'保持第一音 D4 与节奏，让原动机各音之间的半音间距原样保留。音名字母按下行三度搬移，再选择相应的升降记号。',
  },
};
const drafts=Object.fromEntries(Object.keys(CASES).map(id=>[id,{
  draft:makeDraft(id),receipt:null,first:null,
}]));
let currentId='guide', choiceId=null, scene=null;
let audioState='idle',kind='',generation=0,monitorOwner=null;
let context2d=null;
try { context2d=canvas.getContext('2d'); } catch { /* Native controls remain available. */ }
const current=()=>drafts[currentId];
const playing=()=>audioState==='loading'||audioState==='playing';
const completeDraft=()=>current().draft.noteIds.every(value=>value!==null);
const transport=createSequenceStaircaseTransport(()=>stop('音频时钟中断，没有记为试听完成。',true));

function presentMonitor() {
  for(const [id,el] of Object.entries(monitor))pressed(el,playing()&&kind===id);
  $('preview').disabled=!completeDraft();
  $('stop').disabled=!playing();
}
function audioStatus(state,active,copy) {
  audioState=state;kind=active;
  Object.assign($('audio').dataset,{state,kind});
  put($('audio'),copy);presentMonitor();
}
function returnMonitorFocus() {
  if(document.activeElement===$('stop') && monitorOwner?.isConnected && !monitorOwner.disabled)
    monitorOwner.focus({preventScroll:true});
}
function stop(copy,restoreFocus=false) {
  const active=playing();
  ++generation;
  transport.stop();
  if(restoreFocus)returnMonitorFocus();
  monitorOwner=null;
  if(active)audioStatus('stopped',kind,copy);
  return active;
}
async function play(active,button) {
  const plan=makePreview(currentId,current().draft,{kind:active});
  if(!plan)return;
  const version=++generation;
  transport.stop();
  monitorOwner=button;
  audioStatus('loading',active,'正在准备'+monitorLabel[active]+'。');
  try {
    const started=await transport.play(plan,()=>{
      if(version!==generation||!playing())return;
      returnMonitorFocus();monitorOwner=null;
      audioStatus('complete',active,monitorLabel[active]+'已自然播完，尚未提交工单。');
    });
    if(version!==generation||!started||audioState!=='loading')return;
    audioStatus('playing',active,'正在试听'+monitorLabel[active]+'。');
  } catch {
    if(version!==generation)return;
    transport.stop();
    returnMonitorFocus();monitorOwner=null;
    audioStatus('unavailable',active,'声音未能启动。可以按音名和半音位置完成工单，不记为试听完成。');
  }
}
function draw() {
  if(!context2d||forced.matches||canvas.parentElement.clientWidth<216) {
    scene=null;canvas.hidden=true;$('fallback').hidden=false;return;
  }
  canvas.hidden=false;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(width<1||height<1)return;
  const item=CASES[currentId];
  scene=sequenceStaircaseLayout(width,height,item);
  if(scene.targets.some(t=>t.w<44||t.h<44)) {
    scene=null;canvas.hidden=true;$('fallback').hidden=false;return;
  }
  $('fallback').hidden=true;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.round(width*dpr),h=Math.round(height*dpr);
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  try {
    context2d.setTransform(dpr,0,0,dpr,0,0);
    scene=paintSequenceStaircase(context2d,width,height,{item,draft:current().draft});
  } catch {
    context2d=null;scene=null;canvas.hidden=true;$('fallback').hidden=false;
  }
}
function edit(axis,value,slot) {
  const r=current();
  const next=axis==='rule'?setRule(r.draft,value):axis==='note'?setNote(r.draft,slot,value):null;
  if(!next||next===r.draft)return;
  if(axis==='note') {
    const stopped=stop('草稿音牌已改变，先前试听已停止。');
    if(!stopped)audioStatus('idle','',quiet);
  }
  r.draft=next;r.receipt=null;
  render();
}
function renderChoices(item,draft) {
  if(choiceId!==item.id) {
    item.choices.forEach((row,slot)=>{
      const options=row.map(note=>{
        const button=document.createElement('button');
        button.type='button';
        button.dataset.seqNote=note.id;
        button.dataset.seqSlot=String(slot);
        button.textContent=note.label;
        button.addEventListener('click',()=>edit('note',note.id,slot));
        return button;
      });
      $('note'+slot).replaceChildren(...options);
    });
    choiceId=item.id;
  }
  item.choices.forEach((_,slot)=>{
    for(const button of $('note'+slot).children)pressed(button,button.dataset.seqNote===draft.noteIds[slot]);
  });
}
function gradeSummary(receipt) {
  const correct=(ok)=>ok?'正确':'需重试';
  return '轨道：'+correct(receipt.rule)+'。'+receipt.notes.map(({pitch,spelling},i)=>
    '第 '+(i+2)+' 音：音高'+correct(pitch)+'，写法'+correct(spelling)+'。').join('');
}
function explain(item) {
  const shifts=(row)=>row.map((note,i)=>signed(note.midi-item.source[i].midi)).join('、');
  return '同一起点 '+item.anchor.label+'：调内模进是 '+notes(item.tonal)+'（各音移动 '+shifts(item.tonal)+
    ' 个半音）；精确模进是 '+notes(item.real)+'（各音移动 '+shifts(item.real)+
    ' 个半音）。同音高的两种记法发声相同，字母位移和升降号仍按本工单核对。';
}
function render() {
  const {draft,receipt,first}=current(),item=CASES[currentId],copy=cases[currentId];
  Object.assign($('main').dataset,{case:currentId,rule:draft.rule??'',note0:draft.noteIds[0]??'',note1:draft.noteIds[1]??''});
  for(const button of caseButtons)pressed(button,button.dataset.seqCase===currentId);
  for(const button of rules)pressed(button,button.dataset.seqRule===draft.rule);
  renderChoices(item,draft);
  const title=copy.key+' · 原动机 '+notes(item.source)+' · 起点固定 '+item.anchor.label+'。';
  put($('case-summary'),title);put($('case-task'),copy.work);
  put($('anchor'),'第 1 音固定在 '+item.anchor.label+'。按顺序放置第 2、3 音。');
  const hint=$('guide-help');hint.hidden=currentId!=='guide';
  if(hint.hidden)hint.open=false;
  const placed=draft.noteIds.map((id,slot)=>item.choices[slot].find(note=>note.id===id)?.label??'未安放');
  put($('draft'),'轨道：'+(ruleLabel[draft.rule]??'未选择')+'；草稿：'+[item.anchor.label,...placed].join(' · ')+'。');
  $('check').disabled=!(draft.rule&&completeDraft());
  const label=(v)=>receipt?(v?'pass':'fail'):'';
  Object.assign($('receipt').dataset,{
    state:receipt?(receipt.passed?'passed':'retry'):'unsubmitted',
    rule:label(receipt?.rule),
    pitch0:label(receipt?.notes[0].pitch),spelling0:label(receipt?.notes[0].spelling),
    pitch1:label(receipt?.notes[1].pitch),spelling1:label(receipt?.notes[1].spelling),
  });
  put($('feedback'),receipt?gradeSummary(receipt)+(receipt.passed?'工单通过。':''):first?'草稿已改变，请重新核对。':'选择轨道和两张音牌后再核对。');
  $('explanation').hidden=!receipt;put($('explanation'),receipt?explain(item):'');
  $('first').hidden=!first;put($('first'),first?'本题首答 · '+gradeSummary(first):'');
  presentMonitor();draw();
}
for(const button of caseButtons)button.addEventListener('click',()=>{
  const id=button.dataset.seqCase;
  if(!Object.hasOwn(CASES,id)||id===currentId)return;
  const stopped=stop('已换工单，旧试听已停止。');
  currentId=id;
  if(!stopped)audioStatus('idle','',quiet);
  render();
});
for(const button of rules)button.addEventListener('click',()=>edit('rule',button.dataset.seqRule));
$('check').addEventListener('click',()=>{
  const r=current();
  if(!RULES.includes(r.draft.rule)||!completeDraft())return;
  r.receipt=gradeDraft(currentId,r.draft);
  if(!r.first)r.first=r.receipt;
  render();
});
for(const [id,button] of Object.entries(monitor))button.addEventListener('click',()=>play(id,button));
$('stop').addEventListener('click',()=>stop('已停止试听，没有记为试听完成。',true));
document.querySelector('.seq-skip').addEventListener('click',()=>$('controls').focus());
canvas.addEventListener('click',event=>{
  if(!scene||canvas.hidden)return;
  const r=canvas.getBoundingClientRect();
  const hit=sequenceStaircaseHit(scene,event.clientX-r.left-canvas.clientLeft,event.clientY-r.top-canvas.clientTop);
  if(hit)edit(hit.axis,hit.value,hit.slot);
});
if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas.parentElement);
window.addEventListener('resize',draw);
forced.addEventListener?.('change',draw);
window.addEventListener('blur',()=>stop('窗口离开焦点，试听已停止。',true));
window.addEventListener('pagehide',()=>stop('页面已离开，试听已停止。'));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)stop('页面已隐藏，试听已停止。',true);
});
render();
