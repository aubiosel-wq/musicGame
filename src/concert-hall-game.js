import { CONDUCTING, POLYRHYTHM, roundPlan, scoreRound, transferPattern, visibleBeat } from './concert-hall-model.js';
import { mountConcertHall } from './concert-hall-scene.js';

const $ = (id) => document.getElementById(id);
const el = {
  phases: $('hall-phase'), title: $('hall-exercise-title'), instructions: $('hall-instructions'),
  status: $('hall-status'), listenControls: $('hall-listen-controls'), conductControls: $('hall-conduct-controls'),
  listen: $('hall-listen'), start: $('hall-start'), tap: $('hall-tap'), voiceA: $('hall-voice-a'),
  voiceB: $('hall-voice-b'), feedback: $('hall-feedback'), resultsTitle: $('hall-results-title'),
  summary: $('hall-summary'), results: $('hall-results'), mute: $('hall-mute'),
};
const modeButtons = Array.from(document.querySelectorAll('[data-mode]'));
const canvas = document.querySelector('.hall-canvas');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let scene;
try {
  scene = mountConcertHall(canvas);
} catch {
  // The stage still has text, audio and controls on browsers without a rendering context.
}

const copy = {
  listen: ['三对二：一同起步，不同分组',
    '木音把六个等时脉冲分成三份，金属音分成两份。先独听，再合听，找出两个声部重新相遇的位置。'],
  guided: ['指挥练习：7/8 · 2 + 2 + 3',
    '先听一个预备小节。随后两小节，在每个分组的第一格击拍：第 1、3、5 格。也可以按空格。'],
  transfer: ['迁移测验：听见新分组',
    '速度和分组都变了。预备小节会演示新分组，之后两小节只剩等距脉冲，不显示重音答案。请根据听见的分组击拍。'],
};
const patternName = { listen: '复节奏排练', guided: '指挥练习', transfer: '迁移测验' };
const formatError = (value) => value === null ? '漏拍' : value === 0 ? '正拍 · 0 毫秒' :
  (value < 0 ? '提前 ' : '迟到 ') + Math.abs(value) + ' 毫秒';

let mode = 'listen';
let context;
let active;
let generation = 0;
let frame = 0;
let transferOpen = false;
let transferAttempts = 0;
let pulseLabel = '';
const idle = { pulse: 0, groupA: 0, groupB: 0, running: false, finish: false };
const rehearsalGain = .52;
try {
  el.mute.checked = JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted === true;
} catch {
  // No access to stored Academy preferences is required to use the hall.
}

function status(message) {
  if (el.status.textContent !== message) el.status.textContent = message;
}

function phase(message) {
  if (pulseLabel !== message) {
    pulseLabel = message;
    el.phases.textContent = message;
  }
}

function renderStage(state = idle) {
  scene?.render({ ...state, reducedMotion: reducedMotion.matches });
}

function resetButtons() {
  el.listen.textContent = '播放排练';
  el.start.textContent = '开始指挥';
  el.tap.disabled = true;
}

function stop({ finished = false } = {}) {
  generation++;
  cancelAnimationFrame(frame);
  if (active) {
    const { master, sources } = active;
    if (context) {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0, context.currentTime, .008);
      for (const source of sources) {
        try { source.stop(context.currentTime + .04); } catch { /* already ended */ }
      }
    }
    setTimeout(() => { master.disconnect(); }, 90);
    active = undefined;
  }
  phase(finished ? '排练结束' : '待命');
  resetButtons();
  renderStage({ ...idle, finish: finished });
}

function select(next) {
  if (!(next in copy) || (next === 'transfer' && !transferOpen)) return;
  stop();
  mode = next;
  for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === next));
  [el.title.textContent, el.instructions.textContent] = copy[next];
  el.listenControls.hidden = next !== 'listen';
  el.conductControls.hidden = next === 'listen';
  el.feedback.hidden = true;
  status(el.mute.checked ? '排练厅已静音。可取消静音以听到声音。' :
    next === 'listen' ? '准备就绪。排练需要开启声音。' : '准备就绪。点「开始指挥」听预备拍。');
}

async function audioContext() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) throw new Error('Web Audio unavailable');
  context ??= new Audio({ latencyHint: 'interactive' });
  if (context.state !== 'running') await context.resume();
  if (context.state !== 'running') throw new Error('Web Audio not started');
  return context;
}

function addVoice(round, out, start, notes, peakScale = 1) {
  for (const [frequency, peak, duration, type] of notes) {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(peak * peakScale, start + .007);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(envelope).connect(out);
    oscillator.start(start);
    oscillator.stop(start + duration + .015);
    round.sources.push(oscillator);
    oscillator.addEventListener('ended', () => {
      oscillator.disconnect();
      envelope.disconnect();
    }, { once: true });
  }
}

const wood = [[155, .25, .18, 'sine'], [433, .07, .07, 'triangle']];
const bell = [[495, .13, .16, 'sine'], [801, .04, .11, 'sine']];
const tick = [[320, .085, .044, 'sine']];
const emphasis = [[495, .16, .12, 'sine'], [801, .045, .062, 'sine']];

function mix() {
  if (!active || active.mode !== 'listen') return;
  const { a, b } = active;
  a.gain.setTargetAtTime(Number(el.voiceA.checked), context.currentTime, .013);
  b.gain.setTargetAtTime(Number(el.voiceB.checked), context.currentTime, .013);
}

function audition(round) {
  const { step, groupsA, groupsB } = POLYRHYTHM;
  for (let cycle = 0; cycle < 6; cycle++) {
    for (const offset of groupsA) addVoice(round, round.a, round.start + (cycle * 6 + offset) * step, wood);
    for (const offset of groupsB) addVoice(round, round.b, round.start + (cycle * 6 + offset) * step, bell);
  }
}

function scheduleConducting(round) {
  const { step, subdivisions, accents, coached } = round.plan;
  for (let bar = 0; bar < 3; bar++) {
    for (let offset = 0; offset < subdivisions; offset++) {
      const start = round.start + (bar * subdivisions + offset) * step;
      if ((coached || bar === 0) && accents.includes(offset)) {
        addVoice(round, round.a, start, bar !== 0 && offset === 0 ? wood : emphasis);
      } else {
        addVoice(round, round.a, start, tick);
      }
    }
  }
}

// Map browser event time to the audio sample currently reaching the output when supported.
function eventAudioTime(event) {
  const clock = context.getOutputTimestamp?.();
  const now = performance.now();
  const eventTime = event?.timeStamp;
  const t = Number.isFinite(eventTime) && Math.abs(eventTime - now) < 1000 ? eventTime : now;
  if (clock && clock.contextTime > 0 && clock.performanceTime > 0 && Math.abs(now - clock.performanceTime) < 1000) {
    return clock.contextTime + (t - clock.performanceTime) / 1000;
  }
  return context.currentTime + (t - now) / 1000;
}

function flash(phaseWithinStep, on) {
  return on ? Math.max(0, 1 - (phaseWithinStep / .7)) ** 2 : 0;
}

function showFeedback(round) {
  const { hits, extras, meanError, matched, passed } = scoreRound(round.plan.targets, round.taps);
  if (passed && round.mode === 'guided' && !transferOpen) {
    transferOpen = true;
    modeButtons.find((button) => button.dataset.mode === 'transfer').disabled = false;
  }
  const outcome = passed ? '已通过' : '继续练习';
  const grouping = round.mode === 'transfer' ? ' · 本轮分组 ' + round.plan.label : '';
  el.resultsTitle.textContent = '击拍回放 · ' + outcome;
  el.summary.textContent = '命中 ' + matched + '/' + hits.length + '；多击 ' + extras + ' 次；平均绝对误差 ' +
    (meanError === null ? '—' : meanError + ' 毫秒') + grouping +
    (passed && round.mode === 'guided' ? '。已解锁迁移测验。' : '。');
  el.results.replaceChildren(...hits.map((error, i) => {
    const item = document.createElement('li');
    item.dataset.result = error === null ? 'miss' : 'hit';
    item.textContent = '第 ' + (1 + Math.floor(i / 3)) + ' 小节 / 第 ' + (1 + i % 3) + ' 击：' + formatError(error);
    return item;
  }));
  el.feedback.hidden = false;
  status('排练结束：' + outcome + '。');
  if (document.activeElement === el.tap || document.activeElement === document.body) {
    el.resultsTitle.focus({ preventScroll: true });
  }
}

function animate(round) {
  if (active !== round) return;
  const elapsed = eventAudioTime() - round.start;
  if (elapsed >= round.duration) {
    stop({ finished: true });
    if (round.plan) showFeedback(round);
    else status('排练片段结束。可以关闭一个声部再比较，或进入指挥练习。');
    return;
  }
  if (elapsed >= 0 && round.mode === 'listen') {
    const position = elapsed / POLYRHYTHM.step;
    const step = Math.floor(position) % 6;
    phase('复节奏 · 双声部');
    renderStage({
      pulse: (position % 6) / 6,
      groupA: flash(position % 1, el.voiceA.checked && POLYRHYTHM.groupsA.includes(step)),
      groupB: flash(position % 1, el.voiceB.checked && POLYRHYTHM.groupsB.includes(step)),
      running: true, finish: false,
    });
  } else if (elapsed >= 0 && round.plan) {
    const beat = visibleBeat(round.plan, elapsed);
    const position = elapsed / round.plan.step;
    const unguided = round.mode === 'transfer' && beat.bar > 0;
    phase(beat.bar === 0 ? '预备小节' : unguided ? '独立击拍' : '击拍小节 ' + beat.bar + ' / 2');
    if (round.displayBar !== beat.bar) {
      round.displayBar = beat.bar;
      if (beat.bar === 0) status('预备小节：先听，不计分。');
      else if (beat.bar === 1 || !unguided) status(unguided ? '独立击拍开始。' : '第 ' + beat.bar + ' 小节：开始击拍。');
    }
    renderStage({
      pulse: unguided ? 0 : (position % round.plan.subdivisions) / round.plan.subdivisions,
      groupA: flash(position % 1, beat.accent),
      groupB: flash(position % 1, beat.coached && !beat.accent),
      running: !unguided, finish: false,
    });
  }
  frame = requestAnimationFrame(() => animate(round));
}

async function start() {
  if (active) {
    stop();
    status(patternName[mode] + '已停止。可随时重来。');
    return;
  }
  if (mode === 'transfer' && el.mute.checked) {
    status('迁移测验需要听见预备拍，请先取消静音。');
    el.mute.focus();
    return;
  }
  const version = ++generation;
  const current = mode;
  el.feedback.hidden = true;
  status('正在开启声音…');
  try {
    const audio = await audioContext();
    if (version !== generation || current !== mode || document.hidden) return;
    if (current === 'transfer' && el.mute.checked) {
      status('迁移测验需要听见预备拍，请先取消静音。');
      return;
    }
    const pattern = current === 'transfer' ? transferPattern(transferAttempts) : CONDUCTING.guided;
    const plan = current === 'listen' ? undefined : roundPlan({ ...pattern, coached: current === 'guided' });
    const master = audio.createGain();
    master.gain.value = el.mute.checked ? 0 : rehearsalGain;
    master.connect(audio.destination);
    const a = audio.createGain();
    const b = audio.createGain();
    a.connect(master);
    b.connect(master);
    const round = {
      mode: current, plan, master, a, b, sources: [], taps: [], start: audio.currentTime + .16,
      duration: plan?.duration ?? POLYRHYTHM.step * 36,
    };
    active = round;
    if (plan) {
      el.start.textContent = '停止指挥';
      el.tap.disabled = false;
      el.tap.focus({ preventScroll: true });
      scheduleConducting(round);
      if (current === 'transfer') transferAttempts++;
    } else {
      mix();
      el.listen.textContent = '停止排练';
      audition(round);
      status('排练播放中。可开关两个声部比较。');
    }
    frame = requestAnimationFrame(() => animate(round));
  } catch {
    stop();
    status('未能播放声音。请检查浏览器音频权限后重试。');
  }
}

function tap(event) {
  const round = active;
  if (!round?.plan) return;
  const time = eventAudioTime(event) - round.start;
  if (time >= round.plan.barSeconds - .13 && time < round.plan.duration && round.taps.length < 60) round.taps.push(time);
}

for (const button of modeButtons) button.addEventListener('click', () => select(button.dataset.mode));
el.listen.addEventListener('click', start);
el.start.addEventListener('click', start);
el.voiceA.addEventListener('change', mix);
el.voiceB.addEventListener('change', mix);
el.mute.addEventListener('change', () => {
  if (el.mute.checked && active?.mode === 'transfer') {
    stop();
    status('迁移测验已暂停。取消静音后可以重来。');
    return;
  }
  if (active) active.master.gain.setTargetAtTime(el.mute.checked ? 0 : rehearsalGain, context.currentTime, .013);
  status(el.mute.checked ? '排练厅已静音。' : '排练厅声音已开启。');
});
el.tap.addEventListener('pointerdown', (event) => {
  if (event.isPrimary !== false && event.button === 0) tap(event);
});
el.tap.addEventListener('click', (event) => { if (event.detail === 0) tap(event); });
document.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || !active?.plan || (event.target !== document.body && event.target !== el.tap)) return;
  event.preventDefault();
  if (!event.repeat) tap(event);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && active) {
    stop();
    status('离开页面时已停止排练。返回后可重来。');
  }
});
window.addEventListener('pagehide', () => {
  stop();
  scene?.dispose?.();
});
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  try { scene = mountConcertHall(canvas); } catch { scene = undefined; }
  renderStage();
});
reducedMotion.addEventListener('change', () => { if (!active) renderStage(); });
if (el.mute.checked) status('排练厅已沿用学院静音设置。可在此开启声音。');
renderStage();
