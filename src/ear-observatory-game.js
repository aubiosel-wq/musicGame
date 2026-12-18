import {
  GRID, COACHED, TRANSFER, pitchName, parsePitch, slotName, placeNote, gradeDictation, visualReference, audioPlan,
} from './ear-observatory-model.js';
import { mountObservatory } from './ear-observatory-scene.js';

const $ = (id) => document.getElementById('obs-' + id);
const canvas = $('canvas');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let scene;
let audio;
let current;
let generation = 0;
let frame = 0;
let mode = 'coached';
let variant = 0;
let phrase = COACHED;
let cursor = 0;
let notes = [];
let coachedShown = -1;
let sampled = false;
let submitted = false;
let coachedPassed = false;
let playhead;
const reviewedTransfers = new Set();
const nextTransfer = () => TRANSFER.findIndex(({ id }) => !reviewedTransfers.has(id));

const timbreNames = { felt: '毡槌', reed: '簧片', glass: '玻璃', bow: '弦乐' };
const voices = {
  felt: [[1, .73, 'sine'], [2, .14, 'triangle'], [3, .05, 'sine']],
  reed: [[1, .60, 'sine'], [3, .27, 'sine'], [5, .07, 'sine']],
  glass: [[1, .60, 'sine'], [2, .27, 'sine'], [4, .10, 'sine']],
  bow: [[1, .72, 'triangle'], [2, .19, 'sine'], [3, .065, 'sine']],
};

// Existing Academy preference is read once. This room's override changes no storage.
try { $('mute').checked = !!JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted; } catch { /* optional storage */ }

function setStatus(text) { $('status').textContent = text; }
function playbackStatus(text) { $('play-state').textContent = text; }

function mount() {
  try { scene = mountObservatory(canvas); } catch { scene = undefined; }
  canvas.hidden = !scene?.available;
  $('fallback').hidden = !!scene?.available;
}
mount();

const timeline = Array.from({ length: GRID.length }, (_, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.at = index;
  if (index % 8 === 7) button.dataset.barEnd = '';
  const position = document.createElement('span');
  position.textContent = index % 2 ? '·' : index % 8 === 0 ? (index / 8 + 1) + '·1' : String((index / 2) % 4 + 1);
  const label = document.createElement('small');
  button.append(position, label);
  button.addEventListener('click', () => choose(index, null, true));
  $('timeline').append(button);
  return { button, label };
});

function isLocked() { return mode === 'transfer' && submitted; }
function pitch() { return parsePitch($('pitch').value); }

function showScene() {
  const midi = pitch();
  scene?.render({
    notes,
    reference: visualReference({ coached: mode === 'coached', shown: coachedShown, submitted }, phrase.notes),
    cursor: !isLocked() && midi !== null ? { at: cursor, pitch: midi } : null,
    playhead,
    reducedMotion: reduce.matches,
  });
}

function render() {
  const locked = isLocked();
  for (const [at, { button, label }] of timeline.entries()) {
    const note = notes.find((candidate) => candidate.at === at);
    const held = !note && notes.find((candidate) => candidate.at < at && at < candidate.at + candidate.length);
    label.textContent = note ? pitchName(note.pitch) : held ? '延' : '·';
    button.dataset.note = note ? 'start' : held ? 'sustain' : 'blank';
    button.setAttribute('aria-label', slotName(at) + (note ? '，' + pitchName(note.pitch) + '，' + note.length + ' 格' : held ? '，延续前一音' : '，空白'));
    button.setAttribute('aria-pressed', String(at === cursor));
  }
  $('coached').setAttribute('aria-pressed', String(mode === 'coached'));
  $('transfer').setAttribute('aria-pressed', String(mode === 'transfer'));
  $('transfer').disabled = !coachedPassed || (mode === 'coached' && nextTransfer() < 0);
  $('mode-text').textContent = mode === 'coached' ? '指导练习 · 第 1 段' : '独立听写 · 第 ' + (variant + 1) + ' 段';
  $('instruction').textContent = mode === 'coached' ?
    '两次听辨分工：先数八分格找起音和休止，再辨音高、补时值。指导播放会投影已经听过的音。' :
    '只给四拍预备和参考音。播放时不显示原句的起音、音高或节奏。把听到的音写下来，提交后对照。';
  $('pitch').readOnly = locked;
  $('duration').disabled = locked;
  $('place').disabled = locked;
  $('remove').disabled = locked || !notes.some(({ at }) => at === cursor);
  $('clear').disabled = locked || !notes.length;
  $('submit').disabled = locked || !notes.length || (!sampled && !(mode === 'coached' && coachedShown >= GRID.length));
  $('next').hidden = !locked || nextTransfer() < 0;
  $('coach-show').hidden = mode !== 'coached';
  $('anchor').textContent = current?.type === 'anchor' ? '停止参考音' : '参考音 A4';
  $('target').textContent = current?.type === 'target' ? '停止原句' : '听原句';
  $('mine').textContent = current?.type === 'mine' ? '停止试听' : '试听我的答案';
  $('mine').disabled = !notes.length;
  $('note').textContent = current?.type === 'note' ? '停止音高' : '试听音高';
  $('note').disabled = pitch() === null;
  showScene();
}

function choose(index, midi, load = false) {
  cursor = Math.max(0, Math.min(GRID.length - 1, index));
  if (!isLocked()) {
    const existing = load ? notes.find(({ at }) => at === cursor) : null;
    if (midi !== null) $('pitch').value = pitchName(midi);
    else if (existing) $('pitch').value = pitchName(existing.pitch);
    if (existing) $('duration').value = String(existing.length);
  }
  render();
}

function invalidate() {
  if (!submitted) return;
  submitted = false;
  $('feedback').hidden = true;
}

function write() {
  if (isLocked()) return;
  const result = placeNote(notes, { at: cursor, pitch: pitch(), length: Number($('duration').value) });
  if (result.error) { setStatus(result.error); return; }
  if (current?.type === 'mine') stop('答案已修改，试听已停止。');
  notes = result.notes;
  invalidate();
  setStatus('已写入 ' + slotName(cursor) + '，' + pitchName(pitch()) + '。');
  render();
}

function remove() {
  if (isLocked() || $('remove').disabled) return;
  if (current?.type === 'mine') stop('答案已修改，试听已停止。');
  notes = notes.filter(({ at }) => at !== cursor);
  invalidate();
  setStatus('已移除 ' + slotName(cursor) + ' 的音符。');
  render();
}

function changeMode(next, index = 0) {
  if (next === 'transfer' && (!coachedPassed || !TRANSFER[index] || reviewedTransfers.has(TRANSFER[index].id))) return;
  if (next === mode && (mode === 'coached' || index === variant)) return;
  stop();
  mode = next;
  variant = index;
  phrase = next === 'coached' ? COACHED : TRANSFER[index];
  notes = [];
  cursor = 0;
  sampled = submitted = false;
  coachedShown = -1;
  $('pitch').value = 'C4';
  $('duration').value = '2';
  $('feedback').hidden = true;
  setStatus('');
  playbackStatus('请先听一轮原句。四拍预备后进入两小节。');
  render();
}

function review() {
  if ($('submit').disabled) return;
  stop();
  const result = gradeDictation(phrase.notes, notes);
  submitted = true;
  if (mode === 'coached' && result.passed) coachedPassed = true;
  if (mode === 'transfer') reviewedTransfers.add(phrase.id);
  const { counts, sequence } = result;
  $('result-title').textContent = result.passed ? '全部对齐' : '逐项对照';
  $('result-summary').textContent = '起音 ' + counts.onset + '/' + counts.total + '，音高顺序 ' + sequence.pitch + '/' + counts.total +
    '，时值顺序 ' + sequence.duration + '/' + counts.total + '；非目标起点 ' + counts.extra + ' 个。' +
    (sequence.mode==='ordinal'?'音数相同，顺序按每一音核对。':'音数不同，分别核对保序匹配。')+
    '起点和该点上的音高、时值都须对齐才算通过。原句：' +
    phrase.key + ' · ' + timbreNames[phrase.timbre] + '音色。' +
    (mode === 'coached' && result.passed ? '独立听写已解锁。' :
      mode === 'transfer' && nextTransfer() < 0 ? '本套三段已全部作答。' : '');
  $('result-list').replaceChildren(...result.rows.map(({ at, wanted, played, onset, pitch: matchedPitch, duration }) => {
    const li = document.createElement('li');
    li.dataset.pass = String(onset && matchedPitch && duration);
    const describe = (event) => pitchName(event.pitch) + ' · ' + event.length + ' 格';
    li.textContent = slotName(at) + '：' + (!played ? '漏写，应为 ' + describe(wanted) :
      !wanted ? '这里不是原句起点：' + describe(played) :
      matchedPitch && duration ? describe(played) + '，正确' :
      '写了 ' + describe(played) + '；应为 ' + describe(wanted) + '。' +
      (!matchedPitch ? ' 音高有误。' : '') + (!duration ? ' 时值有误。' : ''));
    return li;
  }));
  $('feedback').hidden = false;
  setStatus(mode === 'transfer' ? '已提交，本段作答已锁定。' : '已提交，可继续订正。');
  render();
  $('result-title').focus();
}

function audioTime() {
  const clock = audio.getOutputTimestamp?.();
  const now = performance.now();
  return clock?.contextTime > 0 && clock.performanceTime > 0 && Math.abs(now - clock.performanceTime) < 1000 ?
    clock.contextTime + (now - clock.performanceTime) / 1000 : audio.currentTime;
}

function tone(job, when, pitchNumber, duration, timbre, click = false) {
  const hz = click ? (pitchNumber === 84 ? 720 : 560) : 440 * 2 ** ((pitchNumber - 69) / 12);
  const spectrum = click ? [[1, .3, 'sine']] : voices[timbre] ?? voices.felt;
  for (const [multiple, strength, type] of spectrum) {
    const oscillator = audio.createOscillator();
    const amp = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = hz * multiple;
    amp.gain.setValueAtTime(.0001, when);
    amp.gain.linearRampToValueAtTime(strength * .25, when + .019);
    amp.gain.linearRampToValueAtTime(strength * .16, when + duration);
    amp.gain.exponentialRampToValueAtTime(.0001, when + duration + .045);
    oscillator.connect(amp).connect(job.master);
    oscillator.start(when);
    oscillator.stop(when + duration + .055);
    oscillator.addEventListener('ended', () => { oscillator.disconnect(); amp.disconnect(); }, { once: true });
    job.sources.push(oscillator);
  }
}

function stop(message) {
  generation++;
  cancelAnimationFrame(frame);
  if (current) {
    const { master, sources } = current;
    master.gain.cancelScheduledValues(audio.currentTime);
    master.gain.setTargetAtTime(0, audio.currentTime, .009);
    for (const source of sources) {
      try { source.stop(audio.currentTime + .035); } catch { /* already ended */ }
    }
    setTimeout(() => master.disconnect(), 75);
    current = undefined;
  }
  playhead = undefined;
  if (message) playbackStatus(message);
  render();
}

async function play(type) {
  if (current?.type === type) { stop('已停止播放。'); return; }
  if ($('mute').checked) { playbackStatus('观测台已静音。取消静音后再听。'); $('mute').focus(); return; }
  if (type === 'note' && pitch() === null) { setStatus('请输入 A3 到 E5 之间的音名。'); return; }
  stop();
  const version = ++generation;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('requires Web Audio');
    audio ??= new Audio({ latencyHint: 'interactive' });
    if (audio.state !== 'running') await audio.resume();
    if (version !== generation || $('mute').checked || document.hidden) return;
    if (audio.state !== 'running') throw new Error('could not resume');
    const master = audio.createGain();
    master.gain.value = .58;
    master.connect(audio.destination);
    const job = { type, master, sources: [], start: audio.currentTime + .19 };
    current = job;
    const plan = type === 'target' ? audioPlan(phrase) :
      type === 'mine' ? audioPlan({ ...phrase, notes }, false) : null;
    if (plan) {
      plan.pickup.forEach((offset, i) => tone(job, job.start + offset, i ? 82 : 84, .055, 'felt', true));
      for (const event of plan.events) {
        tone(job, job.start + event.offset, event.pitch, event.time, type === 'mine' ? 'felt' : phrase.timbre);
      }
    } else tone(job, job.start, type === 'anchor' ? 69 : pitch(), .50, 'felt');
    playbackStatus(type === 'target' ? '原句播放中：先听四拍预备。' :
      type === 'mine' ? '正在试听你的答案。' : '正在播放参考音。');
    const duration = plan?.duration ?? .64;
    if (type === 'target' && mode === 'coached') coachedShown = -1;
    render();
    function tick() {
      if (current !== job || version !== generation) return;
      const elapsed = audioTime() - job.start;
      if (elapsed >= duration) {
        if (type === 'target') {
          sampled = true;
          if (mode === 'coached') coachedShown = GRID.length;
        }
        stop(type === 'target' ? '原句已播放完。可以开始写入或重听。' : '试听结束。');
        return;
      }
      // Never drive any visual from the transfer target, including the pickup,
      // note onsets, playhead, and release. Current response preview is independent.
      if (plan && (type === 'mine' || mode === 'coached')) {
        const at = (elapsed - plan.phraseStart) / plan.step;
        playhead = at >= 0 ? Math.min(GRID.length, at) : undefined;
        if (type === 'target') coachedShown = at;
        if (!reduce.matches || type === 'target') showScene();
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  } catch {
    stop('浏览器音频未开启或不可用。可先查看无声指导；独立听写须完成一次有声原句。');
  }
}

$('coached').addEventListener('click', () => changeMode('coached'));
$('transfer').addEventListener('click', () => { if (mode !== 'transfer') changeMode('transfer', nextTransfer()); });
$('next').addEventListener('click', () => {
  // After the last original phrase, do not dress a previously seen answer as a fresh one.
  if (isLocked() && nextTransfer() >= 0) changeMode('transfer', nextTransfer());
});
$('place').addEventListener('click', write);
$('remove').addEventListener('click', remove);
$('pitch').addEventListener('input', render);
$('clear').addEventListener('click', () => {
  if (isLocked()) return;
  if (current?.type === 'mine') stop('答案已清空，试听已停止。');
  notes = [];
  invalidate();
  setStatus('本段答案已清空。');
  render();
});
$('submit').addEventListener('click', review);
for (const type of ['anchor', 'target', 'mine', 'note']) $(type).addEventListener('click', () => play(type));
$('coach-show').addEventListener('click', () => {
  if (mode !== 'coached') return;
  stop('谱架已显示无声参考。独立听写需要听原句。');
  coachedShown = GRID.length;
  render();
});
$('mute').addEventListener('change', () => stop($('mute').checked ? '观测台已静音。' : '观测台声音已开启。'));
canvas.addEventListener('pointerup', (event) => {
  if (isLocked() || event.button !== 0) return;
  const found = scene?.pick(event.clientX, event.clientY);
  if (found) choose(found.at, found.pitch);
});
canvas.addEventListener('keydown', (event) => {
  if (isLocked() || event.altKey || event.ctrlKey || event.metaKey) return;
  const k = event.key;
  if (k === 'ArrowLeft' || k === 'ArrowRight') choose(cursor + (k === 'ArrowLeft' ? -1 : 1), null, true);
  else if (k === 'ArrowDown' || k === 'ArrowUp') {
    choose(cursor, Math.min(GRID.max, Math.max(GRID.min, (pitch() ?? 60) + (k === 'ArrowDown' ? -1 : 1))));
  } else if (k === 'Enter') write();
  else if (k === 'Backspace' || k === 'Delete') remove();
  else return;
  event.preventDefault();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && current) stop('离开页面时已停止播放。'); });
window.addEventListener('pagehide', () => { stop(); scene?.dispose(); });
window.addEventListener('pageshow', (event) => { if (event.persisted) { mount(); render(); } });
reduce.addEventListener?.('change', showScene);
if ($('mute').checked) playbackStatus('观测台已沿用学院静音设置。可在此开启声音。');
render();
