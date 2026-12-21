import { CASES, STRING_BANK, POSITIONS, makeDraft, setPedal, setString, readString, gradeDraft, makePreview } from './harp-pedal-banks-model.js';
import { createHarpTransport } from './harp-pedal-banks-audio.js';
import { harpHit, paintHarp } from './harp-pedal-banks-scene.js';

const $ = id => document.getElementById('hpb-' + id);
const make = (tag, value = '') => {
  const el = document.createElement(tag);
  el.textContent = value;
  return el;
};
const btn = label => (Object.assign(make('button', label), { type: 'button' }));
const cases = Object.keys(CASES);
const drafts = Object.fromEntries(cases.map(id => [id, makeDraft(id)]));
const submitted = Object.fromEntries(cases.map(id => [id, null]));
const SLOTS = [
  { slot:'lower', octave:4, label:'低层 / 八度 4' },
  { slot:'upper', octave:5, label:'上层 / 八度 5' },
];
const PEDAL = { '-1':'♭ 降', 0:'♮ 还原', 1:'♯ 升' };
const canvas = $('canvas');
const forced = matchMedia('(forced-colors: active)');
const toggleChecked = (node, value) => node.setAttribute('aria-pressed', String(value));
const place = (id, text) => {
  const el = $(id);
  if (el.textContent !== text) el.textContent = text;
};

let caseId = 'guide', ctx = null, actionEpoch = 0, viewKey = null;
let audioState = 'idle', audioKind = '', audioLetter = '', currentButton = null;
let pedalNodes = new Map(), stringNodes = new Map();
const here = () => CASES[caseId];
const draft = () => drafts[caseId];
const score = () => gradeDraft(caseId, draft());
const mayPlay = () => audioState === 'loading' || audioState === 'playing';
const quiet = '主动按下试听才播放声音。';
try { ctx = canvas.getContext('2d'); } catch {}
const transport = createHarpTransport(() => stopAudio('音频时钟中断。未记为自然播完。', true));

function draw() {
  if (!ctx || canvas.hidden) return;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (width < 1 || height < 1) return;
  const scale = Math.max(1, Math.min(devicePixelRatio || 1, 2));
  const backingWidth = Math.round(width * scale), backingHeight = Math.round(height * scale);
  if (canvas.width !== backingWidth) canvas.width = backingWidth;
  if (canvas.height !== backingHeight) canvas.height = backingHeight;
  ctx.setTransform(backingWidth / width, 0, 0, backingHeight / height, 0, 0);
  const live = draft();
  paintHarp(ctx, width, height, { editable: here().editable, positions: live.pedals,
    strings: Object.fromEntries(STRING_BANK.map(({ id }) => [id, readString(caseId, live, id)])),
    lower: live.lower, upper: live.upper });
}

function refreshCanvas() {
  canvas.hidden = !ctx || forced.matches;
  $('fallback').hidden = !canvas.hidden;
  draw();
}

function syncAudioControls() {
  const active = mayPlay();
  toggleChecked($('reference'), active && audioKind === 'target');
  toggleChecked($('foil'), active && audioKind === 'foil');
  toggleChecked($('preview'), active && audioKind === 'draft');
  $('preview').disabled = !score().ready;
  $('stop').disabled = !active;
  for (const [letter, { isolate }] of pedalNodes) {
    toggleChecked(isolate, active && audioKind === 'pedal' && letter === audioLetter);
    isolate.disabled = draft().pedals[letter] === null;
  }
}

function markAudio(state, kind, message, letter = audioLetter) {
  audioState = state;
  audioKind = kind;
  audioLetter = letter;
  $('audio').dataset.state = state;
  $('audio').dataset.kind = kind;
  $('audio').dataset.letter = letter;
  place('audio', message);
  syncAudioControls();
}
function stopAudio(message = '已停止试听，未记为自然播完。', returnFocus = false) {
  const previous = currentButton;
  const active = mayPlay();
  ++actionEpoch;
  transport.stop();
  currentButton = null;
  if (returnFocus && document.activeElement === $('stop') && previous?.isConnected && !previous.disabled) {
    previous.focus({ preventScroll:true });
  }
  if (active) markAudio('stopped', audioKind, message);
}
function cancelForEdit() {
  const active = mayPlay();
  stopAudio('配置已更改，上一段试听已停止。');
  if (!active) markAudio('idle', '', quiet, '');
}
const audioLabel = (kind, letter) => ({
  target:'目标双音', foil:'同字母升档反例', draft:'当前草稿', pedal:letter+' 踏板的两层琴弦',
})[kind];

async function listen(kind, button, letter = '') {
  const plan = makePreview(caseId, draft(), { kind, letter });
  if (!plan) return;
  const token = ++actionEpoch;
  const label = audioLabel(kind, letter);
  transport.stop();
  currentButton = button;
  markAudio('loading', kind, '正在准备'+label+'…', letter);
  try {
    const receipt = await transport.play(plan, () => {
      if (token !== actionEpoch) return;
      if (document.activeElement === $('stop') && button.isConnected && !button.disabled) button.focus({ preventScroll:true });
      currentButton = null;
      markAudio('complete', kind, label+'已自然播完。试听不计作提交。', letter);
    });
    if (token !== actionEpoch || !receipt) return;
    markAudio('playing', kind, '正在试听'+label+'。', letter);
  } catch {
    if (token !== actionEpoch) return;
    transport.stop();
    currentButton = null;
    markAudio('unavailable', kind, '此设备未能启动声音。仍可用实音表核对，不视为完成试听。', letter);
  }
}

function edit(next) {
  if (!next || next === draft()) return;
  cancelForEdit();
  drafts[caseId] = next;
  submitted[caseId] = null;
  render();
}
function chooseString(id) {
  const active = stringNodes.get(id);
  if (active) edit(setString(caseId, draft(), active.slot, id));
}

function mountControls() {
  pedalNodes = new Map();
  stringNodes = new Map();
  $('pedals').replaceChildren(...here().editable.map(letter => {
    const rows = make('div');
    rows.className = 'hpb-position-tools';
    const positions = new Map();
    for (const pos of POSITIONS) {
      const el = btn(PEDAL[pos]);
      el.dataset.hpbPedal = letter;
      el.dataset.position = String(pos);
      el.setAttribute('aria-label', letter+' 踏板 · '+PEDAL[pos]);
      el.addEventListener('click', () => edit(setPedal(caseId, draft(), letter, pos)));
      positions.set(pos, el);
      rows.append(el);
    }
    const isolate = btn('听 '+letter+' 踏板的低、上两层');
    isolate.id = 'hpb-isolate-'+letter;
    isolate.dataset.hpbIsolate = letter;
    isolate.className = 'hpb-isolate';
    isolate.addEventListener('click', () => listen('pedal', isolate, letter));
    const group = make('fieldset');
    group.append(make('legend', letter+' 踏板 · 两层联动'), rows, isolate);
    pedalNodes.set(letter, { positions, isolate });
    return group;
  }));
  $('strings').replaceChildren(...SLOTS.map(({ slot, octave, label }) => {
    const row = make('div');
    row.className = 'hpb-string-tools';
    for (const item of STRING_BANK.filter(x => x.octave === octave)) {
      const el = btn('');
      el.dataset.hpbString = item.id;
      const name = make('span', item.id), actual = make('span');
      actual.className = 'hpb-note';
      el.append(name, actual);
      el.addEventListener('click', () => chooseString(item.id));
      row.append(el);
      stringNodes.set(item.id, { el, actual, slot });
    }
    const group = make('fieldset');
    group.append(make('legend', label+'：选一根琴弦'), row);
    return group;
  }));
}

const notice = value => value ? value.id+' → '+(value.spelling ?? '踏板未定') : '未选';
function renderResult() {
  const grade = submitted[caseId];
  let state = 'unsubmitted', text = '把两个踏板与两根弦写入草稿后再核对。';
  if (grade) {
    state = !grade.ready ? 'incomplete' : grade.pass ? 'match' : 'retry';
    const row = (value, match) => notice(value)+(match ? '（正确）' : '（未到目标）');
    text = !grade.ready ? '工单未完整：两个踏板都要写明，每层还要各选一根弦。'
      : grade.pass ? '配弦通过。低层 '+row(grade.lower, true)+'；上层 '+row(grade.upper, true)+'。'
      : '请再核对。低层 '+row(grade.lower, grade.lowerMatch)+'；上层 '+row(grade.upper, grade.upperMatch)+'。';
  }
  $('result').dataset.state = state;
  place('result', text);
}
function render() {
  if (viewKey !== caseId) { viewKey = caseId; mountControls(); }
  for (const el of document.querySelectorAll('[data-hpb-case]')) toggleChecked(el, el.dataset.hpbCase === caseId);
  $('guide-help').hidden = caseId !== 'guide';
  place('target', here().targetNames.join(' ＋ '));
  place('brief', here().brief);
  for (const [letter, { positions }] of pedalNodes) {
    for (const [pos, el] of positions) toggleChecked(el, pos === draft().pedals[letter]);
  }
  for (const [id, { el, actual, slot }] of stringNodes) {
    const voice = readString(caseId, draft(), id);
    const selected = draft()[slot] === id;
    toggleChecked(el, selected);
    el.dataset.midi = voice.midi ?? '';
    el.dataset.position = voice.position ?? '';
    el.setAttribute('aria-label', '琴弦 '+id+' · 实音 '+(voice.spelling ?? '未定'));
    actual.textContent = voice.spelling ?? '未定';
  }
  const current = score();
  place('selection', '当前配弦：低层 '+notice(current.lower)+'；上层 '+notice(current.upper)+'。');
  renderResult();
  syncAudioControls();
  refreshCanvas();
}

for (const button of document.querySelectorAll('[data-hpb-case]')) button.addEventListener('click', () => {
  const next = button.dataset.hpbCase;
  if (!cases.includes(next) || caseId === next) return;
  cancelForEdit();
  caseId = next;
  render();
});
for (const [id, kind] of [['reference','target'], ['foil','foil'], ['preview','draft']]) {
  const button = $(id);
  button.addEventListener('click', () => listen(kind, button));
}
$('stop').addEventListener('click', () => stopAudio(undefined, true));
$('check').addEventListener('click', () => { submitted[caseId] = score(); renderResult(); });
$('reset').addEventListener('click', () => {
  cancelForEdit();
  submitted[caseId] = null;
  drafts[caseId] = makeDraft(caseId);
  render();
});
canvas.addEventListener('click', event => {
  if (canvas.hidden) return;
  const bounds = canvas.getBoundingClientRect();
  const id = harpHit(event.clientX-bounds.left-canvas.clientLeft, event.clientY-bounds.top-canvas.clientTop,
    canvas.clientWidth, canvas.clientHeight, here().editable);
  if (id) chooseString(id);
});
canvas.addEventListener('contextlost', event => { event.preventDefault(); ctx = null; refreshCanvas(); });
canvas.addEventListener('contextrestored', () => {
  try { ctx = canvas.getContext('2d'); } catch { ctx = null; }
  refreshCanvas();
});
forced.addEventListener('change', refreshCanvas);
if ('ResizeObserver' in globalThis) new ResizeObserver(draw).observe(canvas);
else addEventListener('resize', draw);
addEventListener('pagehide', () => stopAudio());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mayPlay()) stopAudio('页面已切到后台，试听已停止。');
});

render();
