import { PARTS, LESSONS, frequency, noteName, checkCadence } from './harmony-forge-model.js';
import { mountHarmonyForge } from './harmony-forge-scene.js';

const byId = (id) => document.getElementById('forge-' + id);
const el = {
  key: byId('key'), title: byId('exercise'), task: byId('task'), hint: byId('hint'),
  parts: byId('parts'), mute: byId('mute'), submit: byId('submit'), reset: byId('reset'),
  status: byId('status'), feedback: byId('feedback'), result: byId('result'), checks: byId('checks'),
  audio: byId('audio'), reference: byId('reference'),
};
const tabs = Array.from(document.querySelectorAll('[data-lesson]'));
const audioButtons = Array.from(el.audio.querySelectorAll('[data-play]'));
let mode = 'guided';
let unlocked = false;
let lesson = LESSONS.guided;
let draft = [...lesson.source];
let active = 0;
let played = '';
let context;
let current;
let generation = 0;
try {
  el.mute.checked = JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted === true;
} catch { /* a blocked store does not affect playback */ }

const scene = mountHarmonyForge(document.querySelector('.forge-canvas'), (i, note) => choose(i, note));
const announce = (text) => { el.status.textContent = text; };
const render = () => scene.render({ source: lesson.source, choices: lesson.choices, draft, active, played });

const changeText = (from, to) => {
  const step = to - from;
  return noteName(from) + ' → ' + noteName(to) + (step === 0 ? '（保留）' :
    '（' + (step > 0 ? '上' : '下') + '行 ' + Math.abs(step) + ' 半音）');
};

function buildControls() {
  el.parts.replaceChildren(...PARTS.map(({ label, short, color }, index) => {
    const field = document.createElement('fieldset');
    field.className = 'forge-voice';
    field.style.setProperty('--voice', color);
    const legend = document.createElement('legend');
    legend.textContent = short + ' · ' + label;
    const changes = document.createElement('span');
    changes.dataset.move = String(index);
    changes.textContent = changeText(lesson.source[index], draft[index]);
    legend.append(changes);
    field.append(legend);
    const choices = document.createElement('div');
    choices.className = 'forge-choices';
    for (const note of lesson.choices[index]) {
      const control = document.createElement('label');
      control.className = 'forge-choice';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'forge-part-' + index;
      input.value = String(note);
      input.dataset.part = String(index);
      input.checked = note === draft[index];
      const name = document.createElement('span');
      name.textContent = noteName(note);
      control.append(input, name);
      choices.append(control);
    }
    field.append(choices);
    return field;
  }));
}

function clearFeedback() {
  el.feedback.hidden = true;
  el.checks.replaceChildren();
}

function setAudioButtons(action) {
  for (const button of audioButtons) button.setAttribute('aria-pressed', String(button.dataset.play === action));
}

function stop({ repaint = true } = {}) {
  generation++;
  const old = current;
  current = null;
  if (old) {
    old.timers.forEach((timer) => clearTimeout(timer));
    const now = context.currentTime;
    old.master.gain.cancelScheduledValues(now);
    old.master.gain.setTargetAtTime(0, now, .013);
    for (const oscillator of old.sources) {
      try { oscillator.stop(now + .06); } catch { /* already ended */ }
    }
    setTimeout(() => old.master.disconnect(), 105);
  }
  played = '';
  setAudioButtons(null);
  if (repaint) render();
}

function choose(i, note) {
  if (!lesson.choices[i]?.includes(note)) return;
  active = i;
  if (draft[i] === note) { render(); return; }
  stop({ repaint: false });
  draft[i] = note;
  el.parts.querySelector(`input[data-part="${i}"][value="${note}"]`).checked = true;
  el.parts.querySelector(`[data-move="${i}"]`).textContent = changeText(lesson.source[i], note);
  clearFeedback();
  render();
  announce(PARTS[i].label + ' · ' + changeText(lesson.source[i], note) + '。');
}

function selectLesson(name) {
  if (!(name in LESSONS) || (name === 'transfer' && !unlocked)) return;
  stop({ repaint: false });
  mode = name;
  lesson = LESSONS[name];
  draft = [...lesson.source];
  active = 0;
  for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.lesson === name));
  el.key.textContent = lesson.label;
  el.title.textContent = lesson.title;
  el.task.textContent = lesson.task;
  el.hint.textContent = lesson.hint ?? '';
  el.hint.hidden = !lesson.hint;
  el.reference.hidden = !lesson.sample;
  buildControls();
  clearFeedback();
  render();
  announce('可先试听，再为每个声部选音。');
}

function scheduleChord(packet, notes, at, duration) {
  notes.forEach((note, index) => {
    const pan = context.createStereoPanner?.();
    const voice = context.createGain();
    if (pan) {
      pan.pan.value = [-.38, -.13, .13, .38][index];
      voice.connect(pan).connect(packet.master);
    } else voice.connect(packet.master);
    voice.gain.setValueAtTime(.0001, at);
    voice.gain.exponentialRampToValueAtTime(index ? .102 : .13, at + .057);
    voice.gain.exponentialRampToValueAtTime(.072, at + .22);
    voice.gain.setValueAtTime(.072, at + duration - .18);
    voice.gain.exponentialRampToValueAtTime(.0001, at + duration + .10);
    let left = 0;
    for (const [partial, mix] of [[1, .82], [2, .12], [3, .06]]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency(note) * partial;
      const level = context.createGain();
      level.gain.value = mix;
      oscillator.connect(level).connect(voice);
      oscillator.start(at);
      oscillator.stop(at + duration + .13);
      packet.sources.push(oscillator);
      left++;
      oscillator.addEventListener('ended', () => {
        oscillator.disconnect();
        level.disconnect();
        left--;
        if (!left) { voice.disconnect(); pan?.disconnect(); }
      }, { once: true });
    }
  });
}

async function audition(action) {
  if (current?.action === action) { stop(); announce('试听已停止。'); return; }
  stop();
  if (el.mute.checked) { announce('工坊已静音。请先取消静音。'); return; }
  const version = generation;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio unavailable');
    context ??= new Audio({ latencyHint: 'interactive' });
    if (context.state !== 'running') await context.resume();
    if (generation !== version) return;
    if (context.state !== 'running') throw new Error('Audio not started');
    const master = context.createGain();
    master.gain.value = .60;
    master.connect(context.destination);
    const packet = current = { action, master, sources: [], timers: [] };
    const start = context.currentTime + .055;
    const duration = 1;
    const pair = action === 'cadence' || action === 'example';
    if (action === 'source' || pair) scheduleChord(packet, lesson.source, start, duration);
    if (action === 'draft' || pair) scheduleChord(packet, action === 'example' ? lesson.sample : draft,
      pair ? start + 1.03 : start, duration);
    played = action === 'draft' ? 'draft' : 'source';
    setAudioButtons(action);
    render();
    announce(pair ? '正在播放源和弦与' + (action === 'example' ? '示范' : '草稿') + '。' :
      (action === 'draft' ? '正在播放草稿。' : '正在播放源和弦。'));
    if (action === 'cadence') packet.timers.push(setTimeout(() => { played = 'draft'; render(); }, 1085));
    if (action === 'example') packet.timers.push(setTimeout(() => { played = ''; render(); }, 1085));
    packet.timers.push(setTimeout(() => {
      if (current === packet) { stop(); announce('试听结束。'); }
    }, pair ? 2240 : 1220));
  } catch {
    if (generation === version) {
      stop();
      announce('无法启动浏览器音频。声部编辑和评分仍可用。');
    }
  }
}

function grade() {
  stop();
  const result = checkCadence(lesson, draft);
  el.feedback.hidden = false;
  el.result.textContent = result.passed ? '通过 · 终止闭合' : '继续调整 · 终止尚未闭合';
  el.checks.replaceChildren(...result.checks.map(({ pass, label, detail }) => {
    const item = document.createElement('li');
    item.dataset.pass = String(pass);
    item.textContent = (pass ? '通过：' : '待调整：') + label + (!pass && detail ? '。' + detail : '');
    return item;
  }));
  if (result.passed && mode === 'guided' && !unlocked) {
    unlocked = true;
    tabs.find(({ dataset }) => dataset.lesson === 'transfer').disabled = false;
    announce('引导练习通过，换调挑战已解锁。');
  } else announce(result.passed ? '本次配置通过。' : '评分已更新。');
  el.result.focus();
}

el.parts.addEventListener('change', (event) => {
  const input = event.target;
  if (input.matches('input[data-part]') && input.checked) choose(Number(input.dataset.part), Number(input.value));
});
el.parts.addEventListener('focusin', (event) => {
  if (event.target.matches('input[data-part]')) { active = Number(event.target.dataset.part); render(); }
});
for (const tab of tabs) tab.addEventListener('click', () => selectLesson(tab.dataset.lesson));
for (const button of audioButtons) button.addEventListener('click', () => audition(button.dataset.play));
el.mute.addEventListener('change', () => {
  stop();
  announce(el.mute.checked ? '已静音。' : '已取消静音。');
});
el.submit.addEventListener('click', grade);
el.reset.addEventListener('click', () => selectLesson(mode));
window.addEventListener('pagehide', () => stop({ repaint: false }));
selectLesson('guided');
