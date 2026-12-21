import {
  CASES, PATHS, makeDraft, setPath, setLowerHz, setUpperHz, gradeDraft, makePreview,
} from './ring-sideband-model.js';
import { createRingSidebandTransport } from './ring-sideband-audio.js';
import { ringSidebandHit, ringSidebandLayout, paintRingSideband } from './ring-sideband-scene.js';

const $=id=>document.getElementById('rsb-'+id);
const canvas=$('canvas');
const caseButtons=[...document.querySelectorAll('[data-rsb-case]')];
const paths=[...document.querySelectorAll('[data-rsb-path]')];
const monitorButtons={'dry-a':$('dry-a'),'dry-b':$('dry-b'),reference:$('reference'),draft:$('preview')};
const monitorLabels={'dry-a':'原始 A','dry-b':'原始 B',reference:'参考输出',draft:'已接草稿'};
const pathLabel={add:'波形相加',multiply:'波形相乘'};
const unit=(value)=>value==null?'未安放':value+' Hz';
const put=(el,copy)=>{if(el.textContent!==copy)el.textContent=copy;};
const press=(el,on)=>el.setAttribute('aria-pressed',String(on));
const forced=matchMedia('(forced-colors: active)');
const records=Object.fromEntries(Object.keys(CASES).map(id=>[id,{
  draft:makeDraft(id),receipt:null,first:null,
}]));
const quiet='只在主动按下试听时播放声音。';
let currentId='guide';
let currentRailId=null;
let scene=null;
let audioState='idle', audioKind='', generation=0, monitorOwner=null;
let ctx=null;
try { ctx=canvas.getContext('2d'); } catch { /* native panel remains usable */ }

const current=()=>records[currentId];
const playing=()=>audioState==='loading'||audioState==='playing';
const transport=createRingSidebandTransport(()=>stop('音频时钟中断，未自然播完。',true));

function monitorUi() {
  for(const [kind,b] of Object.entries(monitorButtons))press(b,playing()&&kind===audioKind);
  $('preview').disabled=!current().draft.path;
  $('stop').disabled=!playing();
}
function audioStatus(state,kind,copy) {
  audioState=state;audioKind=kind;
  Object.assign($('audio').dataset,{state,kind});
  put($('audio'),copy);
  monitorUi();
}
function returnMonitorFocus() {
  if(document.activeElement===$('stop') && monitorOwner?.isConnected && !monitorOwner.disabled)
    monitorOwner.focus({preventScroll:true});
}
function stop(copy,focus=false) {
  const wasPlaying=playing();
  ++generation;
  transport.stop();
  if(focus)returnMonitorFocus();
  monitorOwner=null;
  if(wasPlaying)audioStatus('stopped',audioKind,copy);
  return wasPlaying;
}
async function play(kind,button) {
  const plan=makePreview(currentId,current().draft,{kind:kind==='reference'?'multiply':kind});
  if(!plan)return;
  const version=++generation;
  transport.stop();
  monitorOwner=button;
  audioStatus('loading',kind,'正在准备'+monitorLabels[kind]+'。');
  try {
    const result=await transport.play(plan,()=>{
      if(generation!==version||!playing())return;
      returnMonitorFocus();monitorOwner=null;
      audioStatus('complete',kind,monitorLabels[kind]+'已自然播完。工单尚需单独核对。');
    });
    if(generation!==version||!result||audioState!=='loading')return;
    audioStatus('playing',kind,'正在试听'+monitorLabels[kind]+'。');
  } catch {
    if(generation!==version)return;
    transport.stop();
    returnMonitorFocus();monitorOwner=null;
    audioStatus('unavailable',kind,'声音未能启动。可用频率与波形关系核对，不记为试听完成。');
  }
}

function draw() {
  const bounds=$('fallback').parentElement;
  const measurable=Boolean(ctx)&&!forced.matches&&bounds.clientWidth>=244;
  if(!measurable){
    scene=null;canvas.hidden=true;$('fallback').hidden=false;return;
  }
  canvas.hidden=false;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(width<1||height<1)return;
  const item=CASES[currentId];
  scene=ringSidebandLayout(width,height,item);
  if(scene.targets.some(t=>t.w<44||t.h<44)){
    scene=null;canvas.hidden=true;$('fallback').hidden=false;return;
  }
  $('fallback').hidden=true;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.round(width*dpr),h=Math.round(height*dpr);
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  try {
    ctx.setTransform(dpr,0,0,dpr,0,0);
    scene=paintRingSideband(ctx,width,height,{item,draft:current().draft});
  } catch {
    ctx=null;scene=null;canvas.hidden=true;$('fallback').hidden=false;
  }
}
function setAxis(axis,value) {
  const setters={path:setPath,lower:setLowerHz,upper:setUpperHz};
  if(!Object.hasOwn(setters,axis))return;
  const r=current(),next=setters[axis](r.draft,value);
  if(!next||next===r.draft)return;
  const wasPlaying=stop('草稿已改变，先前试听已停止。');
  r.draft=next;r.receipt=null;
  if(!wasPlaying)audioStatus('idle','',quiet);
  render();
}
function renderRails(item,draft) {
  // Retain native button identity during edits so keyboard focus does not disappear.
  if(currentRailId!==item.id) {
    for(const [axis,names] of [['lower',item.lowerChoices],['upper',item.upperChoices]]) {
      const choices=names.map(hz=>{
        const button=document.createElement('button');
        button.type='button';
        button.dataset[axis==='lower'?'rsbLower':'rsbUpper']=String(hz);
        button.textContent=unit(hz);
        button.addEventListener('click',()=>setAxis(axis,hz));
        return button;
      });
      $(axis).replaceChildren(...choices);
    }
    currentRailId=item.id;
  }
  for(const b of $('lower').children)press(b,Number(b.dataset.rsbLower)===draft.lowerHz);
  for(const b of $('upper').children)press(b,Number(b.dataset.rsbUpper)===draft.upperHz);
}
function evidence(item,draft) {
  const difference=Math.abs(item.aHz-item.bHz),sum=item.aHz+item.bHz;
  const reference=`参考输出的低边带为 |${item.aHz} − ${item.bHz}| = ${difference} Hz，高边带为 ${item.aHz} + ${item.bHz} = ${sum} Hz。`;
  const own=draft.path==='add'
    ? `当前接线是波形相加，保留输入 ${item.aHz} Hz 和 ${item.bHz} Hz，没有生成参考边带。`
    : `当前接线是波形相乘，输出只有这两条边带；输入的 ${item.aHz} Hz 和 ${item.bHz} Hz 不在该输出中。`;
  return reference+own;
}
function gradingSummary(r) {
  return `接法：${r.path?'符合工单':'需要重试'}。低边带：${r.lower?'正确':'需要重试'}。高边带：${r.upper?'正确':'需要重试'}。`;
}
function render() {
  const {draft,receipt,first}=current(),item=CASES[currentId];
  Object.assign($('main').dataset,{case:currentId,path:draft.path??'',lower:draft.lowerHz??'',upper:draft.upperHz??''});
  for(const b of caseButtons)press(b,b.dataset.rsbCase===currentId);
  for(const b of paths)press(b,b.dataset.rsbPath===draft.path);
  renderRails(item,draft);
  put($('case-summary'),`两条原创纯正弦信号：A 为 ${item.aHz} Hz，B 为 ${item.bHz} Hz。`);
  const hint=$('guide-help');
  hint.hidden=currentId!=='guide';if(hint.hidden)hint.open=false;
  put($('draft'),`接法：${pathLabel[draft.path]??'未接'}；低探头：${unit(draft.lowerHz)}；高探头：${unit(draft.upperHz)}。`);
  $('check').disabled=!(draft.path&&draft.lowerHz!==null&&draft.upperHz!==null);
  const receiptEl=$('receipt');
  Object.assign(receiptEl.dataset,{
    state:receipt?(receipt.passed?'passed':'retry'):'unsubmitted',
    path:receipt?(receipt.path?'pass':'fail'):'',
    lower:receipt?(receipt.lower?'pass':'fail'):'',
    upper:receipt?(receipt.upper?'pass':'fail'):'',
  });
  put($('feedback'),receipt?gradingSummary(receipt)+(receipt.passed?'工单通过。':''):first?'草稿已修改，请重新核对。':'填写接法和两支探头后再核对。');
  $('explanation').hidden=!receipt;put($('explanation'),receipt?evidence(item,draft):'');
  $('first').hidden=!first;put($('first'),first?'本题首答 · '+gradingSummary(first):'');
  monitorUi();draw();
}
for(const b of caseButtons)b.addEventListener('click',()=>{
  const id=b.dataset.rsbCase;
  if(!Object.hasOwn(CASES,id)||id===currentId)return;
  const wasPlaying=stop('已换工单，旧试听已停止。');
  currentId=id;
  if(!wasPlaying)audioStatus('idle','',quiet);
  render();
});
for(const b of paths)b.addEventListener('click',()=>setAxis('path',b.dataset.rsbPath));
$('check').addEventListener('click',()=>{
  const r=current();
  if(!PATHS.includes(r.draft.path)||r.draft.lowerHz==null||r.draft.upperHz==null)return;
  r.receipt=gradeDraft(currentId,r.draft);
  if(!r.first)r.first=r.receipt;
  render();
});
for(const [kind,b] of Object.entries(monitorButtons))b.addEventListener('click',()=>play(kind,b));
$('stop').addEventListener('click',()=>stop('已停止试听，未自然播完。',true));
document.querySelector('.rsb-skip').addEventListener('click',()=>$('controls').focus());
canvas.addEventListener('click',event=>{
  if(!scene||canvas.hidden)return;
  const r=canvas.getBoundingClientRect();
  const hit=ringSidebandHit(scene,event.clientX-r.left-canvas.clientLeft,event.clientY-r.top-canvas.clientTop);
  if(hit)setAxis(hit.axis,hit.value);
});
// Observe the containing panel. When a narrow canvas is hidden this still fires
// on the next size change, unlike observing the now-display:none element alone.
if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas.parentElement);
window.addEventListener('resize',draw);
forced.addEventListener?.('change',draw);
window.addEventListener('blur',()=>stop('窗口离开焦点，试听已停止。',true));
window.addEventListener('pagehide',()=>stop('页面已离开，试听已停止。'));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)stop('页面已隐藏，试听已停止。',true);
});
render();
