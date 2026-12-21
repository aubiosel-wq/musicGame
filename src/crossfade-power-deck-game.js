import {
  CASES, makeDraft, setCurve, setPrediction, gradeDraft, makePreview,
} from './crossfade-power-deck-model.js';
import { createCrossfadeTransport } from './crossfade-power-deck-audio.js';
import { crossfadeLayout, crossfadeHit, paintCrossfade } from './crossfade-power-deck-scene.js';

const $=name=>document.getElementById('cfp-'+name);
const pickButtons=[...document.querySelectorAll('[data-cfp-curve]')];
const predictButtons=[...document.querySelectorAll('[data-cfp-prediction]')];
const caseButtons=[...document.querySelectorAll('[data-cfp-case]')];
const audioButtons={
  'dry-a':$('dry-a'),
  'dry-b':$('dry-b'),
  'equal-power':$('reference'),
  'draft':$('preview'),
};
const curveLabel={linear:'线性淡化','equal-power':'等功率淡化'};
const audioLabel={'dry-a':'原始 A','dry-b':'原始 B','equal-power':'等功率参考桥','draft':'当前草稿'};
const deltaLabel={dip:'功率下降',level:'保持原功率',bump:'功率上升'};
const records=Object.fromEntries(Object.keys(CASES).map(id=>[
  id,{draft:makeDraft(id),picked:null,receipt:null,first:null},
]));
const canvas=$('canvas');
const forced=matchMedia('(forced-colors: active)');
let caseId='guide';
let audioState='idle', audioKind='', token=0, monitorButton=null;
let drawing=null;
try { drawing=canvas.getContext('2d'); } catch { /* the native controls remain equivalent */ }

const current=()=>records[caseId];
const isPlaying=()=>audioState==='loading'||audioState==='playing';
const quiet='只在主动按下试听时播放声音。';
const put=(node,content)=>{if(node.textContent!==content)node.textContent=content;};
const press=(button,on)=>button.setAttribute('aria-pressed',String(on));
const transport=createCrossfadeTransport(()=>stopAudio('声音时钟中断，未自然播完。',true));

function syncAudioButtons() {
  for(const [kind,b] of Object.entries(audioButtons))press(b,isPlaying()&&audioKind===kind);
  $('preview').disabled=!current().draft.curve;
  $('stop').disabled=!isPlaying();
}
function audioStatus(state,kind,text) {
  audioState=state; audioKind=kind;
  $('audio').dataset.state=state;
  $('audio').dataset.kind=kind;
  put($('audio'),text);
  syncAudioButtons();
}
function focusMonitor() {
  if(document.activeElement===$('stop')&&monitorButton?.isConnected&&!monitorButton.disabled)
    monitorButton.focus({preventScroll:true});
}
function stopAudio(message,returnFocus=false) {
  const wasActive=isPlaying();
  token++;
  transport.stop();
  if(returnFocus)focusMonitor();
  monitorButton=null;
  if(wasActive)audioStatus('stopped',audioKind,message);
  return wasActive;
}
async function listen(kind,button) {
  const plan=makePreview(caseId,current().draft,{kind});
  if(!plan)return;
  token++;
  const own=token;
  transport.stop();
  monitorButton=button;
  audioStatus('loading',kind,'正在准备'+audioLabel[kind]+'。');
  try {
    const receipt=await transport.play(plan,()=>{
      if(own!==token||!isPlaying())return;
      focusMonitor();
      monitorButton=null;
      audioStatus('complete',kind,audioLabel[kind]+'已自然播完。工单未因此提交。');
    });
    if(own!==token||!receipt||audioState!=='loading')return;
    audioStatus('playing',kind,'正在试听'+audioLabel[kind]+'。');
  } catch {
    if(own!==token)return;
    transport.stop();
    focusMonitor();
    monitorButton=null;
    audioStatus('unavailable',kind,'声音未能启动。仍可用增益记录核对，不记为试听完成。');
  }
}

function redraw() {
  const usable=Boolean(drawing)&&!forced.matches;
  canvas.hidden=!usable;
  $('fallback').hidden=usable;
  if(!usable)return;
  const width=canvas.clientWidth;
  const height=canvas.clientHeight;
  if(width<1||height<1)return;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.round(width*dpr),h=Math.round(height*dpr);
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  try {
    drawing.setTransform(dpr,0,0,dpr,0,0);
    paintCrossfade(drawing,width,height,{picked:current().picked,curve:current().draft.curve});
  } catch {
    drawing=null;
    canvas.hidden=true;
    $('fallback').hidden=false;
  }
}
function comparisonDetails() {
  const item=CASES[caseId];
  if(item.relation==='in-phase')
    return '同相的相同素材在等功率桥的会合窗相加，振幅成为原来的 √2，功率成为 2 倍。线性桥在本工单使总增益保持 1。';
  return '相差四分之一周期的两路，在这些整周期里交叉项为 0。等功率桥的两个增益平方相加为 1，线性桥会合窗的功率则是原来的一半。';
}
function render() {
  const {draft,picked,receipt,first}=current();
  const item=CASES[caseId];
  Object.assign($('main').dataset,{case:caseId,picked:picked??'',curve:draft.curve??'',prediction:draft.prediction??''});
  for(const b of caseButtons)press(b,b.dataset.cfpCase===caseId);
  for(const b of pickButtons)press(b,b.dataset.cfpCurve===picked);
  for(const b of predictButtons)press(b,b.dataset.cfpPrediction===draft.prediction);
  $('apply').disabled=!picked;
  $('check').disabled=!(draft.curve&&draft.prediction);
  const guide=$('guide-help');
  guide.hidden=caseId!=='guide';
  if(guide.hidden)guide.open=false;
  const relation=item.relation==='in-phase'
    ? '两个波形在同一时刻同向起伏，相位相同。'
    : 'B 比 A 提前四分之一周期。整周期内，它们的乘积平均值为 0。';
  put($('case-summary'),`两路均为 ${item.frequency} Hz 原创正弦信号，单独播放的功率相同。${relation}`);
  const label=draft.curve?curveLabel[draft.curve]:null;
  put($('gains'),label
    ? `已装入 ${label}：会合窗中 A 与 B 的增益各为 ${draft.curve==='linear'?'0.500':'约 0.707'}。`
    : '尚未装桥，增益轨暂不写入草稿。');
  put($('draft'),`候选：${picked?curveLabel[picked]:'未选'}。当前：${label??'未装'}。参考预测：${deltaLabel[draft.prediction]??'未填'}。`);
  Object.assign($('receipt').dataset,{
    state:receipt?(receipt.passed?'passed':'retry'):'unsubmitted',
    curve:receipt?(receipt.curve?'pass':'fail'):'',
    prediction:receipt?(receipt.prediction?'pass':'fail'):'',
  });
  if(!receipt)put($('feedback'),first?'草稿已修改，需要重新核对。':'填写两项后再核对。试听不算提交。');
  else put($('feedback'),`预测：${receipt.prediction?'正确':'需要重试'}。选桥：${receipt.curve?'符合工单':'需要重试'}。${receipt.passed?'工单通过。':''}`);
  $('explanation').hidden=!receipt;
  put($('explanation'),receipt?comparisonDetails():'');
  $('first').hidden=!first;
  put($('first'),first?`本工单首答：预测${first.prediction?'正确':'未通过'}，选桥${first.curve?'符合':'未通过'}。`:'');
  syncAudioButtons();
  redraw();
}
function revise(next) {
  if(!next||next===current().draft)return;
  const wasActive=stopAudio('草稿已修改，先前试听已停止。');
  current().draft=next;
  current().receipt=null;
  if(!wasActive)audioStatus('idle','',quiet);
  render();
}
function select(id) {
  if(!Object.hasOwn(curveLabel,id)||current().picked===id)return;
  current().picked=id;
  render();
}
for(const b of caseButtons)b.addEventListener('click',()=>{
  const id=b.dataset.cfpCase;
  if(!Object.hasOwn(CASES,id)||id===caseId)return;
  const wasActive=stopAudio('已换工单，旧试听已停止。');
  caseId=id;
  if(!wasActive)audioStatus('idle','',quiet);
  render();
});
for(const b of pickButtons)b.addEventListener('click',()=>select(b.dataset.cfpCurve));
for(const b of predictButtons)b.addEventListener('click',()=>revise(setPrediction(current().draft,b.dataset.cfpPrediction)));
$('apply').addEventListener('click',()=>{
  const r=current();
  if(r.picked)revise(setCurve(r.draft,r.picked));
});
$('check').addEventListener('click',()=>{
  const r=current();
  if(!r.draft.curve||!r.draft.prediction)return;
  r.receipt=gradeDraft(caseId,r.draft);
  if(!r.first)r.first=r.receipt;
  render();
});
for(const [kind,b] of Object.entries(audioButtons))b.addEventListener('click',()=>listen(kind,b));
$('stop').addEventListener('click',()=>stopAudio('已停止试听，未自然播完。',true));
document.querySelector('.cfp-skip').addEventListener('click',()=>$('controls').focus());
canvas.addEventListener('click',event=>{
  if(canvas.hidden)return;
  const r=canvas.getBoundingClientRect();
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const hit=crossfadeHit(crossfadeLayout(w,h),event.clientX-r.left-canvas.clientLeft,event.clientY-r.top-canvas.clientTop);
  if(hit)select(hit);
});
if(globalThis.ResizeObserver)new ResizeObserver(redraw).observe(canvas);
window.addEventListener('resize',redraw);
forced.addEventListener?.('change',redraw);
window.addEventListener('blur',()=>stopAudio('窗口离开焦点，试听已停止。'));
window.addEventListener('pagehide',()=>stopAudio('页面已离开，试听已停止。'));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)stopAudio('页面已隐藏，试听已停止。');
});

render();
