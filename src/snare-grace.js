import {
  SNARE_GRACE_CASES, SNARE_GRACE_VALUES, createSnareGraceDraft, evaluateSnareGrace, snareGracePlan,
} from './snare-grace-model.js';
import { playSnareGrace } from './snare-grace-audio.js';
import { createSnareGraceScene } from './snare-grace-scene.js';

const el = id => document.getElementById('sg-' + id);
const set = (node, value) => { if (node.textContent !== value) node.textContent = value; };
const pressed = (node, on) => node.setAttribute('aria-pressed', String(on));
const main = document.querySelector('[data-snare-grace]');
const cases = new Map(SNARE_GRACE_CASES.map(item=>[item.id,item]));
const lines = ['flam', 'drag'];
const slots = ['early', 'late', 'main'];
const hands = ['L', 'R'];
const role = {flam:'Flam · 单倚击',drag:'Drag · 双倚击'};
const slotName = {early:'早倚击格',late:'近拍前格',main:'固定正拍'};
const handName = {L:'左手',R:'右手'};
const valueName = {'':'空（不击）','soft-L':'左手轻击','soft-R':'右手轻击',
  'accent-L':'左手重击','accent-R':'右手重击'};
const fresh = () => ({
  draft:createSnareGraceDraft(),
  line:'flam', selection:{flam:{slot:'late',hand:'L'},drag:{slot:'late',hand:'L'}},
  result:null, first:null, heard:0,
});
const drafts = new Map([...cases.keys()].map(id=>[id,fresh()]));
let caseId = 'guide', audio = null, playing = null, nonce = 0, audioState = 'idle';
const current = () => drafts.get(caseId);
const scenario = () => cases.get(caseId);
const lineInfo = () => scenario().lines.find(item => item.id === current().line);
const selected = () => current().selection[current().line];
const hasAudioWork = () => audioState === 'starting' || audioState === 'playing';
const intro = '主动试听才播放，试听不计分。';

const nativeCells = new Map();
slots.forEach(slot => hands.forEach(hand => {
  const key = slot+'-'+hand;
  const button = document.createElement('button');
  button.type = 'button'; button.id = 'sg-cell-' + key; button.dataset.cell = key;
  set(button,slotName[slot]+' · '+handName[hand]);
  pressed(button,false);
  button.addEventListener('click',()=>choose(slot,hand));
  el('cells').append(button);
  nativeCells.set(key, button);
}));
const scene = createSnareGraceScene(el('stage'), {
  choose,
  onMode: visible => { el('fallback').hidden=visible; },
});
for (const slot of slots) {
  for (const value of SNARE_GRACE_VALUES) {
    const option=document.createElement('option');
    option.value=value; option.textContent=valueName[value];
    el(slot).append(option);
  }
  el(slot).addEventListener('change',()=>{
    const value=el(slot).value, hand=value.split('-')[1] || selected().hand;
    current().selection[current().line]={slot,hand};
    write(value);
  });
}
for (const id of cases.keys()) el(id).addEventListener('click',()=>switchCase(id));
for (const id of lines) el(id).addEventListener('click',()=>{
  if (current().line===id) return;
  current().line=id; redraw();
});
el('soft').addEventListener('click',()=>write('soft-'+selected().hand));
el('accent').addEventListener('click',()=>write('accent-'+selected().hand));
el('clear').addEventListener('click',()=>write(''));
el('assess').addEventListener('click',()=>{
  const state=current(), result=evaluateSnareGrace(caseId,state.draft);
  state.result=result; state.first??=result;
  updateReceipt();
});
el('reset').addEventListener('click',()=>{
  interrupt('已重置工单，试听停止。');
  drafts.set(caseId,fresh());
  transport('idle',intro);
  redraw();
});
el('preview').addEventListener('click',preview);
el('stop').addEventListener('click',()=>interrupt('试听已停止，未记为完成。'));
addEventListener('pagehide',()=>interrupt('已离开试听，未记为完成。'));
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) interrupt('页面已隐藏，试听中止。');
});

function switchCase(id) {
  if (caseId===id) return;
  interrupt('换例已停止先前的试听。');
  caseId=id;
  if (id!=='guide') el('hints').open=false;
  transport('idle',intro);
  redraw();
}

function choose(slot,hand) {
  if (!slots.includes(slot) || !hands.includes(hand)) return;
  const last=selected();
  if (last.slot===slot && last.hand===hand) return;
  current().selection[current().line]={slot,hand};
  updateScene();
}

function write(value) {
  if (!SNARE_GRACE_VALUES.includes(value)) return;
  const state=current(), row=state.draft[state.line], n=slots.indexOf(selected().slot);
  if (row[n]!==value) {
    interrupt('草稿已改变，旧试听停止。');
    row[n]=value; state.result=null;
  }
  redraw();
}

function transport(state, message) {
  audioState=state;
  const status=el('audio'), stop=el('stop'), preview=el('preview');
  Object.assign(status.dataset,{state,heard:String(current().heard)});
  set(status,message);
  pressed(preview,hasAudioWork());
  if (!hasAudioWork() && document.activeElement===stop) preview.focus({preventScroll:true});
  stop.disabled=!hasAudioWork();
}

function stopCurrent() {
  const last=playing; playing=null;
  if (last) {
    last.source.removeEventListener('ended',last.finish);
    try { last.stop(); } catch { /* transport is already invalidated */ }
  }
}
function interrupt(message) {
  ++nonce;
  const busy=hasAudioWork();
  stopCurrent();
  if (busy) transport('stopped',message);
}

async function preview() {
  const id=caseId, plan=snareGracePlan(id,current().draft);
  if(!plan.events.length) {
    if (hasAudioWork()) interrupt('已停止旧试听。');
    transport('idle','先写入至少一记，再试听。空草稿不播放。');
    return;
  }
  const ticket=++nonce;
  stopCurrent();
  transport('starting','准备监听两行草稿……');
  try {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw new Error('Audio context unavailable');
    if (!audio || audio.state==='closed') {
      const ctx=new Context();
      audio=ctx;
      ctx.addEventListener('statechange',()=>{
        if (ctx===audio && audioState==='playing' && ctx.state!=='running')
          interrupt('音频时钟暂停，未记为完成试听。');
      });
    }
    const active=audio;
    if (active.state!=='running') await active.resume();
    if (ticket!==nonce || id!==caseId) return;
    if (active.state!=='running') throw new Error('Audio context not running');
    const handle=playSnareGrace(active,plan,{gain:0.74});
    const finish=()=>{
      if (ticket!==nonce || playing?.source!==handle.source || id!==caseId) return;
      if (active.state!=='running' || document.hidden) {
        interrupt('试听被中断，未记为完成。');
        return;
      }
      playing=null; current().heard+=1;
      transport('ended','草稿已自然播完。试听不计分。');
    };
    playing={...handle,finish};
    handle.source.addEventListener('ended',finish,{once:true});
    transport('playing','正在试听草稿：先 Flam，后 Drag。');
  } catch {
    if (ticket!==nonce) return;
    stopCurrent();
    transport('unavailable','音频不可用。仍可按手位和时点编排、核对。');
  }
}

function updateScene() {
  const state=current(), {slot,hand}=selected(), v=state.draft[state.line][slots.indexOf(slot)];
  Object.assign(el('selected').dataset,{slot,hand});
  set(el('selected'),'已定位：'+slotName[slot]+' · '+handName[hand]+'。该时点当前为'+valueName[v]+'。');
  for (const [key,button] of nativeCells) pressed(button,key===slot+'-'+hand);
  scene.render({line:state.line, times:lineInfo().slotsMs, values:state.draft[state.line], slot, hand});
}
function redraw() {
  const state=current(), info=lineInfo(), item=scenario(), values=state.draft[state.line];
  Object.assign(main.dataset,{case:caseId,line:state.line});
  for (const id of cases.keys()) pressed(el(id),caseId===id);
  for (const line of item.lines) {
    pressed(el(line.id),line.id===state.line);
    set(el('cue-'+line.id),handName[line.mainHand]+'主击 · 第 '+(line.id==='flam'?'1':'2')+' 拍');
    set(el('draft-'+line.id),role[line.id]+'：'+state.draft[line.id].map(token=>valueName[token]).join(' → '));
  }
  set(el('summary'),item.tempoBpm+' BPM · 先看指定主击手。');
  el('hints').hidden=caseId!=='guide';
  set(el('editor-label'),role[state.line]+' / '+handName[info.mainHand]+'主击');
  Object.assign(el('draft').dataset,Object.fromEntries(slots.map((slot,i)=>[slot,values[i]])));
  set(el('draft'),'依次记录：早倚击格 → 近拍前格 → 固定正拍。');
  for (const [i,slot] of slots.entries()) {
    el(slot).value=values[i];
    const delta=info.slotsMs[i]-info.slotsMs[2];
    set(el('time-'+slot),slotName[slot]+' · '+(delta<0?'−'+(-delta):'0')+' ms');
  }
  updateScene();
  updateReceipt();
}

function updateReceipt() {
  const {result,first}=current(), box=el('receipt');
  box.dataset.state=result?(result.passed?'pass':'retry'):'idle';
  box.dataset.first=first?(first.passed?'pass':'retry'):'';
  el('grade-list').hidden=!result;
  for (const id of lines) {
    const row=result?.rows.find(item=>item.id===id), node=el('grade-'+id);
    Object.assign(node.dataset,{
      position:row?(row.position?'1':'0'):'',hand:row?(row.hand?'1':'0'):'',
      dynamic:row?(row.dynamic?'1':'0'):'',pass:row?(row.passed?'1':'0'):'',
    });
    set(node,row ? role[id]+'：时点与数量'+(row.position?'符合':'需调整')+
      '；用手'+(row.hand?'符合':'需调整')+'；轻重'+(row.dynamic?'符合':'需调整')+'。':'');
  }
  el('first').hidden=!first;
  set(el('first'),first?'本工单首次核对：'+(first.passed?'通过':'需调整')+'。再次编排不会改写首次记录。':'');
  set(el('feedback'),!result?'填写两行后主动核对。时点与数量、用手、轻重各算一项。':
    result.passed?'排练通过：两行的主击都在正拍，倚击时点、用手和轻重均符合这张谱牌。':
      '还需调整。请分别核对正拍与门前的击点、主击手和倚击手，以及主击与倚击的轻重。');
}

redraw();
