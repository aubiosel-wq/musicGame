import {
  CASES, LETTERS, POSITIONS, STRING_RACK, makeDraft, setPedal, appendString,
  removeLastString, clearRoute, readString, gradeDraft, makePreview,
} from './harp-string-sweep-model.js';
import { createSweepTransport } from './harp-string-sweep-audio.js';
import { sweepStringHit, paintSweepRack } from './harp-string-sweep-scene.js';

const $=id=>document.getElementById('hss-'+id);
const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const button=label=>Object.assign(el('button',label),{type:'button'});
const put=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
const pressed=(node,on)=>node.setAttribute('aria-pressed',String(on));
const labels={'-1':'♭ 降',0:'♮ 还原',1:'♯ 升'};
const positionWords={'-1':'降',0:'还原',1:'升'};
const listenKinds={reference:'target',dedup:'dedup',foil:'wrong-pedal','order-foil':'wrong-order',preview:'draft'};
const listenLabels={target:'目标扫奏',dedup:'四次去重反例','wrong-pedal':'错踏板反例','wrong-order':'错弦序反例',draft:'当前草稿'};
const ids=Object.keys(CASES);
const drafts=Object.fromEntries(ids.map(id=>[id,makeDraft(id)]));
const submitted=Object.fromEntries(ids.map(id=>[id,null]));
const canvas=$('canvas'), forced=matchMedia('(forced-colors: active)'), reduce=matchMedia('(prefers-reduced-motion: reduce)');
let ctx=null,caseId='guide',state='idle',kind='',epoch=0,listeningButton=null,frame=0;
let pedalControls=new Map(), nativeStrings=new Map(), playback=null;
const quiet='没有播放。主动选择试听才会发声。';
const info=()=>CASES[caseId];
const current=()=>drafts[caseId];
const isPlaying=()=>state==='loading'||state==='playing';
const transport=createSweepTransport(()=>silence('试听受到中断，未记为自然播完。',true));
try{ctx=canvas.getContext('2d');}catch{}

function draw() {
  if(!ctx||canvas.hidden)return;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(width<1||height<1)return;
  const scale=Math.min(2,Math.max(1,devicePixelRatio||1));
  const pxWidth=Math.round(width*scale),pxHeight=Math.round(height*scale);
  if(canvas.width!==pxWidth)canvas.width=pxWidth;
  if(canvas.height!==pxHeight)canvas.height=pxHeight;
  ctx.setTransform(pxWidth/width,0,0,pxHeight/height,0,0);
  let live=null,progress=0;
  if(playback?.kind==='draft'&&!reduce.matches&&isPlaying()){
    const elapsed=(transport.time()-playback.start)*1000;
    live=playback.plan.events.find(event=>event.startMs<=elapsed&&elapsed<event.endMs)??null;
    if(live)progress=(elapsed-live.startMs)/(live.endMs-live.startMs);
  }
  paintSweepRack(ctx,width,height,{
    strings:Object.fromEntries(STRING_RACK.map(({id})=>[id,readString(caseId,current(),id)])),
    route:current().route,direction:info().direction,active:live?.stringId??null,progress,reduce:reduce.matches,
  });
}
function refreshCanvas(){
  canvas.hidden=!ctx||forced.matches;
  $('fallback').hidden=!canvas.hidden;
  draw();
}
function nextFrame() {
  if(frame||reduce.matches||canvas.hidden)return;
  frame=requestAnimationFrame(()=>{
    frame=0;draw();
    if(playback?.kind==='draft'&&isPlaying())nextFrame();
  });
}
function clearFrame(){
  if(frame)cancelAnimationFrame(frame);
  frame=0;playback=null;draw();
}
function syncAudio(){
  for(const [id,type] of Object.entries(listenKinds))pressed($(id),isPlaying()&&kind===type);
  $('preview').disabled=!gradeDraft(caseId,current()).ready;
  $('stop').disabled=!isPlaying();
}
function markAudio(audioState,type,message){
  state=audioState;kind=type;
  $('audio').dataset.state=state;
  $('audio').dataset.kind=kind;
  put($('audio'),message);syncAudio();
}
function silence(message='已停止试听，未记为自然播完。',restoreFocus=false) {
  const was=isPlaying(), from=listeningButton;
  epoch++;
  listeningButton=null;transport.stop();
  if(restoreFocus&&document.activeElement===$('stop')&&from?.isConnected&&!from.disabled)
    from.focus({preventScroll:true});
  if(was)markAudio('stopped',kind,message);
  clearFrame();
}
function cancelRevision(){
  const was=isPlaying();
  silence('草稿已改动，上次试听已停止。');
  if(!was)markAudio('idle','',quiet);
}
async function listen(type,from) {
  const plan=makePreview(caseId,current(),{kind:type});
  if(!plan)return;
  const token=++epoch;
  transport.stop();clearFrame();listeningButton=from;
  markAudio('loading',type,'准备试听'+listenLabels[type]+'…');
  try{
    const receipt=await transport.play(plan,()=>{
      if(epoch!==token)return;
      if(document.activeElement===$('stop')&&!from.disabled)from.focus({preventScroll:true});
      listeningButton=null;
      markAudio('complete',type,listenLabels[type]+'已自然播完，不算提交。');
      clearFrame();
    });
    if(epoch!==token||!receipt)return;
    markAudio('playing',type,'正在试听'+listenLabels[type]+'。');
    playback={kind:type,start:receipt.start,plan};
    if(type==='draft')nextFrame();
  }catch{
    if(epoch!==token)return;
    listeningButton=null;transport.stop();clearFrame();
    markAudio('unavailable',type,'暂时无法播放声音，仍可核对弦序和实音。');
  }
}
function setDraft(next){
  if(!next||next===current())return false;
  cancelRevision();
  drafts[caseId]=next;submitted[caseId]=null;
  render();return true;
}
function focusString(id){
  (nativeStrings.get(id)?.button??nativeStrings.values().next().value?.button)?.focus();
}
function strike(id,from){
  // Duplicate choices are allowed deliberately: the physical check catches
  // repeats separately from pitch classes. No automatic sweep gets points.
  const originHadFocus=!!from&&document.activeElement===from;
  if(!setDraft(appendString(caseId,current(),id)))return;
  // The next keyboard action should stay visible even in short viewports.
  if(originHadFocus&&from.disabled)$('check').focus();
}
function mount(){
  $('pedals').replaceChildren(...LETTERS.map(letter=>{
    const group=el('div');
    group.className='hss-pedal';
    group.setAttribute('role','group');group.setAttribute('aria-label',letter+' 踏板');
    const heading=el('b',letter);heading.setAttribute('aria-hidden','true');group.append(heading);
    const choices=new Map();
    for(const pos of POSITIONS){
      const pick=button(labels[pos]);
      pick.dataset.hssPedal=letter;pick.dataset.position=String(pos);
      pick.setAttribute('aria-label',letter+' 踏板 · '+positionWords[pos]);
      pick.addEventListener('click',()=>setDraft(setPedal(caseId,current(),letter,pos)));
      group.append(pick);choices.set(pos,pick);
    }
    pedalControls.set(letter,choices);
    return group;
  }));
  $('strings').replaceChildren(...STRING_RACK.map(({id})=>{
    const pick=button(id), audible=el('span');
    pick.dataset.hssString=id;pick.append(audible);
    pick.addEventListener('click',()=>strike(id,pick));
    nativeStrings.set(id,{button:pick,audible});
    return pick;
  }));
}
function renderGrades(){
  const result=submitted[caseId],panel=$('result'),list=$('grades');
  let state='unsubmitted';
  let headline='先设踏板并写入实体弦，再核对音级、实体弦和弦序。';
  if(result){
    state=!result.ready?'incomplete':result.pass?'match':'retry';
    headline=!result.ready?'工单未完整：七个踏板都要选档，并写入至少一次起音。':
      result.pass?'扫奏通过：音级、实体弦与方向都符合工单。':'这次未通过。分别检查音级集合、实体弦和弦序。';
  }
  panel.dataset.state=state;
  put($('verdict'),headline);
  list.hidden=!result?.ready;
  for(const [id,pass,success,failure] of [
    ['pitch',result?.pitchSetMatch,'音级集合符合目标。','音级集合偏离目标。'],
    ['coverage',result?.exactPhysicalCoverage,'实体弦齐全：七根各击一次。','实体弦不齐：须七根各击一次，等音也不能略过。'],
    ['order',result?.orderMatch,'弦序符合规定方向。','弦序不符合完整的规定方向。'],
  ]){
    const indicator=$('grade-'+id);
    if(!result?.ready){delete indicator.dataset.pass;put(indicator,'');continue;}
    indicator.dataset.pass=String(pass);put(indicator,pass?success:failure);
  }
}
function render(){
  const draft=current(), exercise=info();
  $('main').dataset.case=caseId;
  for(const pick of document.querySelectorAll('[data-hss-case]'))pressed(pick,pick.dataset.hssCase===caseId);
  $('guide-help').hidden=caseId!=='guide';
  put($('target'),exercise.targetNames.join(' · '));
  put($('brief'),exercise.brief);
  put($('direction'),exercise.direction==='down'?'工单方向：从 B 弦向下到 C 弦':'工单方向：从 C 弦向上到 B 弦');
  for(const [letter,choices] of pedalControls)
    for(const [pos,pick] of choices)pressed(pick,draft.pedals[letter]===pos);
  const tuned=Object.values(draft.pedals).filter(n=>n!==null).length;
  put($('pedal-count'),'已明确落档 '+tuned+' / '+LETTERS.length);
  for(const [id,part] of nativeStrings){
    const string=readString(caseId,draft,id);
    const midi=string.midi??'';
    const sound=midi===''?'未定':string.spelling+' · '+midi;
    part.button.dataset.midi=String(midi);part.button.dataset.spelling=string.spelling??'';
    part.button.dataset.selected=String(draft.route.includes(id));
    part.button.disabled=draft.route.length>=STRING_RACK.length;
    part.button.setAttribute('aria-label','写入 '+id+' 弦；实音 '+sound);
    put(part.audible,sound);
  }
  const readout=$('route');
  readout.dataset.route=draft.route.join(',');
  put(readout,draft.route.length?('草稿 · '+draft.route.length+' / 7 次起音：'+draft.route.join(' → ')):'尚未写入起音。');
  $('strikes').replaceChildren(...draft.route.map((id,i)=>{
    const item=el('li',(i+1)+' · '+id+' 弦'), tone=readString(caseId,draft,id);
    item.dataset.stringId=id;
    item.dataset.midi=String(tone.midi??'');
    item.append(el('span',tone.midi==null?'实音未定':tone.spelling+' / '+tone.midi));
    return item;
  }));
  $('undo').disabled=!draft.route.length;
  $('clear').disabled=!draft.route.length;
  renderGrades();syncAudio();refreshCanvas();
}
mount();
for(const pick of document.querySelectorAll('[data-hss-case]'))pick.addEventListener('click',()=>{
  const next=pick.dataset.hssCase;
  if(next===caseId||!ids.includes(next))return;
  cancelRevision();caseId=next;render();
});
$('check').addEventListener('click',()=>{submitted[caseId]=gradeDraft(caseId,current());renderGrades();});
$('undo').addEventListener('click',()=>{
  const previous=current().route.at(-1);
  if(setDraft(removeLastString(caseId,current()))&&$('undo').disabled)focusString(previous);
});
$('clear').addEventListener('click',()=>{
  if(setDraft(clearRoute(caseId,current())))focusString(info().order[0]);
});
$('reset').addEventListener('click',()=>{
  cancelRevision();drafts[caseId]=makeDraft(caseId);submitted[caseId]=null;render();
});
for(const [id,type] of Object.entries(listenKinds)){
  const pick=$(id);pick.addEventListener('click',()=>listen(type,pick));
}
$('stop').addEventListener('click',()=>silence(undefined,true));
canvas.addEventListener('click',event=>{
  if(canvas.hidden)return;
  const r=canvas.getBoundingClientRect();
  const id=sweepStringHit(event.clientX-r.left,event.clientY-r.top,canvas.clientWidth,canvas.clientHeight);
  if(id)strike(id);
});
canvas.addEventListener('contextlost',e=>{e.preventDefault();ctx=null;refreshCanvas();});
canvas.addEventListener('contextrestored',()=>{try{ctx=canvas.getContext('2d');}catch{ctx=null;}refreshCanvas();});
forced.addEventListener('change',refreshCanvas);
reduce.addEventListener('change',()=>{draw();if(playback?.kind==='draft')nextFrame();});
if('ResizeObserver' in globalThis)new ResizeObserver(draw).observe(canvas);else addEventListener('resize',draw);
addEventListener('pagehide',()=>silence());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&isPlaying())silence('页面已切到后台，试听已停止。');});
render();
