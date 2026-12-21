import {
  CASES, makeDraft, setPivot, setBpm, gradeDraft, describeDraft, makePreview,
} from './metric-pivot-deck-model.js';
import { createMetricPivotTransport } from './metric-pivot-deck-audio.js';
import { metricPivotHit, metricPivotLayout, paintMetricPivot } from './metric-pivot-deck-scene.js';

const $=name=>document.getElementById('mpd-'+name);
const pickButtons=[...document.querySelectorAll('[data-mpd-pivot]')];
const caseButtons=[...document.querySelectorAll('[data-mpd-case]')];
const audioButtons={source:$('source'),draft:$('preview')};
const audioNames={source:'原工单',draft:'当前草稿'};
const pivotNames={quarter:'四分音符','triplet-quarter':'四分三连音的一音','dotted-quarter':'附点四分音符'};
const records=Object.fromEntries(Object.keys(CASES).map(id=>[id,{draft:makeDraft(id),picked:null,receipt:null,first:null}]));
const selectFrame=(plan,rail)=>plan.events.filter(e=>e.rail===rail).map(e=>e.frame);
const sourcePlans=Object.fromEntries(Object.entries(records).map(([id,{draft}])=>[id,makePreview(id,draft,{kind:'source'})]));
const canvas=$('canvas');
const forced=matchMedia('(forced-colors: active)');
let caseId='guide', tempoCase='', tempoButtons=[];
let audioState='idle',audioKind='',token=0,monitorButton=null;
let drawing=null;
try{drawing=canvas.getContext('2d');}catch{/* native UI remains available */}

const current=()=>records[caseId];
const active=()=>audioState==='loading'||audioState==='playing';
const ready=()=>current().draft.pivot!=null&&current().draft.bpm!=null;
const put=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const press=(node,state)=>node.setAttribute('aria-pressed',String(state));
const quiet='只在主动按下试听时播放声音。';
const transport=createMetricPivotTransport(()=>stopAudio('声音时钟中断，未自然播完。',true));
const ms=frames=>(frames/48).toFixed(1)+' 毫秒';
const stateWord=pass=>pass?'pass':'fail';

function syncAudio() {
  for(const [kind,button] of Object.entries(audioButtons))press(button,active()&&audioKind===kind);
  $('preview').disabled=!ready();
  $('stop').disabled=!active();
}
function status(state,kind,message){
  audioState=state;audioKind=kind;
  $('audio').dataset.state=state;$('audio').dataset.kind=kind;
  put($('audio'),message);syncAudio();
}
function restoreMonitor(){
  if(document.activeElement===$('stop')&&monitorButton?.isConnected&&!monitorButton.disabled)
    monitorButton.focus({preventScroll:true});
}
function stopAudio(message,returnFocus=false) {
  const hadAudio=active();
  token++;transport.stop();
  if(returnFocus)restoreMonitor();
  monitorButton=null;
  if(hadAudio)status('stopped',audioKind,message);
  return hadAudio;
}
async function listen(kind,button) {
  const plan=makePreview(caseId,current().draft,{kind});
  if(!plan)return;
  const id=++token;
  transport.stop();monitorButton=button;
  status('loading',kind,'正在准备'+audioNames[kind]+'。');
  try {
    const receipt=await transport.play(plan,()=>{
      if(id!==token||!active())return;
      restoreMonitor();monitorButton=null;
      status('complete',kind,audioNames[kind]+'已自然播完。试听不提交工单。');
    });
    if(id!==token||!receipt||audioState!=='loading')return;
    status('playing',kind,'正在试听'+audioNames[kind]+'。');
  } catch {
    if(id!==token)return;
    transport.stop();restoreMonitor();monitorButton=null;
    status('unavailable',kind,'声音未能启动。仍可使用时间读数核对，不记为试听完成。');
  }
}
function plotData() {
  const {draft,picked}=current();
  const item=CASES[caseId];
  const source=sourcePlans[caseId];
  const {pivotFrames,quarterFrames}=describeDraft(caseId,draft);
  const preview=ready()?makePreview(caseId,draft,{kind:'draft'}):null;
  const seam=item.seamFrame;
  return {
    seamFrame:seam,totalFrames:item.totalFrames,old:selectFrame(source,'old'),witness:selectFrame(source,'pivot'),
    picked,applied:draft.pivot,
    choice:preview?selectFrame(preview,'pivot'):pivotFrames==null?[]:[seam-Math.round(2*pivotFrames),seam-Math.round(pivotFrames),seam],
    arrival:preview?selectFrame(preview,'new'):quarterFrames==null?[]:[seam,seam+Math.round(quarterFrames),seam+Math.round(2*quarterFrames),seam+Math.round(3*quarterFrames)],
  };
}
function redraw() {
  const usable=Boolean(drawing)&&!forced.matches;
  canvas.hidden=!usable;$('fallback').hidden=usable;
  if(!usable)return;
  const {clientWidth:width,clientHeight:height}=canvas;
  if(width<1||height<1)return;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.round(width*dpr),h=Math.round(height*dpr);
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  try{
    drawing.setTransform(dpr,0,0,dpr,0,0);
    paintMetricPivot(drawing,width,height,plotData());
  }catch{
    drawing=null;canvas.hidden=true;$('fallback').hidden=false;
  }
}
function buildTempoChoices(item){
  if(item.id===tempoCase)return;
  tempoCase=item.id;
  tempoButtons=item.bpms.map(bpm=>{
    const b=document.createElement('button');
    b.type='button';b.dataset.mpdBpm=String(bpm);b.textContent='♩ = '+bpm;
    b.setAttribute('aria-label','新四分拍，每分钟 '+bpm+' 拍');
    b.addEventListener('click',()=>revise(setBpm(current().draft,bpm)));
    return b;
  });
  $('bpm-options').replaceChildren(...tempoButtons);
}
function render(){
  const item=CASES[caseId];
  const {draft,picked,receipt,first}=current();
  const {pivotFrames,quarterFrames}=describeDraft(caseId,draft);
  const oldWitness=selectFrame(sourcePlans[caseId],'pivot');
  const originalInterval=(oldWitness[oldWitness.length-1]-oldWitness[0])/(oldWitness.length-1);
  Object.assign($('main').dataset,{case:caseId,picked:picked??'',pivot:draft.pivot??'',bpm:draft.bpm??''});
  for(const b of caseButtons)press(b,b.dataset.mpdCase===caseId);
  for(const b of pickButtons)press(b,b.dataset.mpdPivot===picked);
  buildTempoChoices(item);
  for(const b of tempoButtons)press(b,Number(b.dataset.mpdBpm)===draft.bpm);
  $('apply').disabled=!picked||picked===draft.pivot;
  $('check').disabled=!ready();
  const guidance=$('guide-help');
  guidance.hidden=caseId!=='guide';
  if(guidance.hidden)guidance.open=false;
  put($('case-summary'),`旧侧四分音符 = ${item.oldBpm}（每分钟 ${item.oldBpm} 个旧四分拍）。从原工单的交接脉冲辨认它在旧谱里的时值，并写出将该时值作为四分音符后的新速度。`);
  put($('source-timing'),`原工单：旧四分拍间隔约 ${ms(48000*60/item.oldBpm)}，实际交接脉冲的相邻间距约 ${ms(originalInterval)}。`);
  put($('draft-timing'),`草稿：选定交接时值 ${pivotFrames==null?'未装入':'约 '+ms(pivotFrames)}；新四分拍间距 ${quarterFrames==null?'未填写':'约 '+ms(quarterFrames)}。`);
  put($('draft'),`候选：${pivotNames[picked]??'未选'}。已装：${pivotNames[draft.pivot]??'未装'}。`);
  Object.assign($('receipt').dataset,{
    state:receipt?(receipt.passed?'passed':'retry'):'unsubmitted',
    pivot:receipt?stateWord(receipt.pivot):'',bpm:receipt?stateWord(receipt.bpm):'',
  });
  if(!receipt)put($('feedback'),first?'草稿已改，需重新核对。':'填两项再核对。试听不提交。');
  else put($('feedback'),`旧时值：${receipt.pivot?'正确':'需重试'}。新速度：${receipt.bpm?'正确':'需重试'}。${receipt.passed?'工单通过。':''}`);
  $('explanation').hidden=!receipt;
  put($('explanation'),receipt?`原工单的交接脉冲间距约 ${ms(originalInterval)}。所选旧时值约 ${ms(pivotFrames)}，所写新四分拍间距约 ${ms(quarterFrames)}。两个间距都要分别与原工单吻合，桥头同响并不足够。`:'');
  const firstNode=$('first');
  firstNode.hidden=!first;
  Object.assign(firstNode.dataset,{pivot:first?stateWord(first.pivot):'',bpm:first?stateWord(first.bpm):''});
  put(firstNode,first?`本工单首答：旧时值${first.pivot?'正确':'未通过'}，新速度${first.bpm?'正确':'未通过'}。`:'');
  syncAudio();redraw();
}
function revise(next) {
  if(!next||next===current().draft)return false;
  const hadAudio=stopAudio('草稿已修改，旧试听已停止。');
  current().draft=next;current().receipt=null;
  if(!hadAudio)status('idle','',quiet);
  render();
  return true;
}
function select(id) {
  if(!Object.hasOwn(pivotNames,id)||current().picked===id)return;
  current().picked=id;render();
}
for(const b of caseButtons)b.addEventListener('click',()=>{
  const id=b.dataset.mpdCase;
  if(!Object.hasOwn(CASES,id)||id===caseId)return;
  const hadAudio=stopAudio('已换工单，旧试听已停止。');
  caseId=id;
  if(!hadAudio)status('idle','',quiet);
  render();
});
for(const b of pickButtons)b.addEventListener('click',()=>select(b.dataset.mpdPivot));
$('apply').addEventListener('click',()=>{
  const r=current();
  // Explicitly keep the keyboard route on a real next action; some engines
  // blur Apply when rendering makes the newly installed choice unrepeatable.
  const moveFocus=document.activeElement===$('apply');
  if(r.picked&&revise(setPivot(r.draft,r.picked))&&moveFocus&&$('apply').disabled)
    (ready()?$('check'):tempoButtons[0])?.focus();
});
$('check').addEventListener('click',()=>{
  if(!ready())return;
  const r=current();
  r.receipt=gradeDraft(caseId,r.draft);
  if(!r.first)r.first=r.receipt;
  render();
});
for(const [kind,button] of Object.entries(audioButtons))button.addEventListener('click',()=>listen(kind,button));
$('stop').addEventListener('click',()=>stopAudio('已停止试听，未自然播完。',true));
document.querySelector('.mpd-skip').addEventListener('click',()=>$('controls').focus());
canvas.addEventListener('click',event=>{
  if(canvas.hidden)return;
  const r=canvas.getBoundingClientRect();
  const hit=metricPivotHit(metricPivotLayout(canvas.clientWidth,canvas.clientHeight),
    event.clientX-r.left-canvas.clientLeft,event.clientY-r.top-canvas.clientTop);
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
