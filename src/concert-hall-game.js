import { CONDUCTING, POLYRHYTHM, roundPlan, scoreRound, sampleConductingTransfer, conductingVisualBeat } from './concert-hall-model.js';
import { POLY_PULSES, POLY_DEMO_CYCLES, POLY_PLAY_CYCLES, polyPlan, polyBeat, polyVisualBeat, scorePoly } from './concert-hall-poly.js';
import { mountConcertHall } from './concert-hall-scene.js';
import { auditionMixAt, freshAuditionMix, transitionAuditionMix } from './concert-hall-audition-mix.js';
import { polyRecovery } from './concert-hall-recovery.js';
import { conductingRecovery } from './concert-hall-conduct-recovery.js';
import { createAudioEventClock, correctedTaps } from './timing-calibration-model.js';
import { mountTimingCalibration } from './timing-calibration.js';

const $ = (id) => document.getElementById(id);
const el = {
  phases: $('hall-phase'), title: $('hall-exercise-title'), instructions: $('hall-instructions'),
  status: $('hall-status'), listenControls: $('hall-listen-controls'), conductControls: $('hall-conduct-controls'),
  listen: $('hall-listen'), preparePoly: $('hall-prepare-poly'), auditionScope: $('hall-audition-scope'), start: $('hall-start'), tap: $('hall-tap'),
  feedback: $('hall-feedback'), resultsTitle: $('hall-results-title'),
  summary: $('hall-summary'), results: $('hall-results'), mute: $('hall-mute'),
  polyControls: $('hall-poly-controls'), polyStart: $('hall-poly-start'),
  polyFocus: $('hall-poly-focus'), polyFocusLabel: $('hall-poly-focus-label'),
  recovery: $('hall-poly-recovery'), recoveryNote: $('hall-poly-recovery-note'),
  recoveryAction: $('hall-poly-recovery-action'), polyContinuation: $('hall-poly-continuation'),
  conductRecovery: $('hall-conduct-recovery'), conductRecoveryNote: $('hall-conduct-recovery-note'),
  conductRecoveryAction: $('hall-conduct-recovery-action'),
};
const auditionRadios = Array.from(el.auditionScope.querySelectorAll('input[type=radio]'));
const modeButtons = Array.from(document.querySelectorAll('[data-mode]'));
const polyPads = Array.from(document.querySelectorAll('[data-pad]'));
const polyMode = (value) => value === 'poly-guided' || value === 'poly-transfer';
const testMode = (value) => value === 'transfer' || value === 'poly-transfer';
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
    '木音把六个等时脉冲分成三份，金属音分成两份。同一轮里切换合听和独听，找出两个声部重新相遇的位置。'],
  'poly-guided': ['双声部排练：三对二',
    '跟木音敲 A（每两格一次），跟金属音敲 B（每三格一次）。可以先练一个声部，再用双声部演奏解锁迁移。'],
  'poly-transfer': ['复节奏迁移：提示撤除',
    '速度和两个声部进入的时刻都可能改变。先听两轮示范，声部灯不提示答案；再按记住的周期演奏。演奏时只留等距节拍，舞台只回应你的击打。'],
  guided: ['指挥练习：7/8 · 2 + 2 + 3',
    '先听一个预备小节。随后两小节，在每个分组的第一格击拍：第 1、3、5 格。也可以按空格。'],
  transfer: ['迁移测验：听辨分组',
    '每轮从三个分组和两种速度中抽取，也可能重复。先听一个预备小节，再按听见的分组击拍。随后两个小节只剩等距脉冲，舞台不提示重音。'],
};
const auditionNames = { mix: '合听 A + B', a: '只听 A · 木音', b: '只听 B · 金属音' };
const patternName = { listen: '复节奏排练', 'poly-guided': '双声部排练', 'poly-transfer': '复节奏迁移',
  guided: '指挥练习', transfer: '指挥迁移' };
const formatError = (value) => value === null ? '漏拍' : value === 0 ? '正拍 · 0 毫秒' :
  (value < 0 ? '提前 ' : '迟到 ') + Math.abs(value) + ' 毫秒';

let mode = 'listen';
let context;
const audioClock = createAudioEventClock(() => context);
const calibration = mountTimingCalibration($('hall-calibration'), {
  clock: audioClock,
  ensureAudio: () => {
    const version = generation;
    return audioContext(() => version === generation && !document.hidden && calibration.busy());
  },
  isMuted: () => el.mute.checked,
  onStart: () => { stop(); el.feedback.hidden = true; status('跟拍测量中，排练已暂停。'); },
});
let active;
let pendingStart = false;
let generation = 0;
let frame = 0;
let transferOpen = false;
let polyTransferOpen = false;
// A Space press on the focused conducting button is already handled on
// keydown. Own its matching release so native activation cannot add a tap.
let conductingSpaceOwner = null;
let polyAttempts = 0;
let recovery;
let conductNext;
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

function renderStage(state = idle, stageMode = mode) {
  const viewpoint = stageMode === 'poly-guided' ? 'podium' : 'audience';
  scene?.render({ ...state, reducedMotion: reducedMotion.matches, viewpoint });
}

function reflectAudition(round) {
  const scope = round?.auditionMix.scope ?? 'mix';
  el.auditionScope.disabled = !round;
  el.auditionScope.dataset.active = String(Boolean(round));
  el.auditionScope.dataset.scope = scope;
  for (const radio of auditionRadios) radio.checked = radio.value === scope;
  if (!round) return;
  const label = el.mute.checked ? '试听 · 已静音' : '试听 · ' + auditionNames[scope];
  status(label + '。切换声部不会重播。');
}

function showRecovery(action) {
  recovery = action;
  el.recovery.hidden = !action;
  el.polyContinuation.hidden = action?.id !== 'retry-transfer';
  el.recoveryNote.textContent = action?.note ?? '';
  el.recoveryAction.textContent = action?.label ?? '';
  if (action) el.recoveryAction.dataset.action = action.id;
  else delete el.recoveryAction.dataset.action;
}

function focusPolyStart(fromAudience = false) {
  el.polyStart.focus({ preventScroll: true });
  el.polyStart.scrollIntoView(fromAudience ? { block: 'center', behavior: 'instant' } : { block: 'nearest' });
}

function preparePolyFromAudience() {
  if (mode !== 'listen' || document.hidden) return;
  select('poly-guided');
  focusPolyStart(true);
}

function prepareRecovery() {
  if (!recovery || el.feedback.hidden || el.recovery.hidden || active || pendingStart || document.hidden) return;
  const action = recovery;
  if (action.mode === 'poly-transfer' && !polyTransferOpen) return;
  select(action.mode);
  if (action.focus) el.polyFocus.value = action.focus;
  focusPolyStart();
}

function showConductingRecovery(action) {
  conductNext = action;
  el.conductRecovery.hidden = !action;
  el.conductRecoveryNote.textContent = action?.note ?? '';
  el.conductRecoveryAction.textContent = action?.label ?? '';
  if (action) el.conductRecoveryAction.dataset.action = action.id;
  else delete el.conductRecoveryAction.dataset.action;
}

function prepareConductingRecovery() {
  if (!conductNext || el.feedback.hidden || el.conductRecovery.hidden || active || pendingStart ||
      document.hidden || (mode !== 'guided' && mode !== 'transfer')) return;
  const { mode: destination } = conductNext;
  if (destination === 'transfer' && !transferOpen) return;
  select(destination);
  el.start.focus({ preventScroll: true });
  el.start.scrollIntoView({ block: 'nearest' });
}

function resetButtons() {
  el.listen.textContent = '播放排练';
  reflectAudition();
  el.start.textContent = '开始指挥';
  el.tap.disabled = true;
  el.polyStart.textContent = '开始演奏';
  el.polyFocus.disabled = false;
  for (const pad of polyPads) {
    pad.disabled = true;
    delete pad.dataset.state;
  }
}

function stop({ finished = false, hard = false, stageMode = mode } = {}) {
  conductingSpaceOwner = null;
  const round = active;
  const disconnectNow = round && (hard || context?.state !== 'running');
  // A suspended round must not reach the result path, even when suspension
  // is observed one check after the frame first read its scoring clock.
  if (finished && disconnectNow) {
    interruptRound(round);
    return false;
  }
  const returnAuditionFocus = finished && round?.auditionMix && el.auditionScope.contains(document.activeElement);
  generation++;
  pendingStart = false;
  cancelAnimationFrame(frame);
  active = undefined;
  if (round) {
    const { master, sources } = round;
    if (disconnectNow) {
      // A stopped audio clock cannot complete a fade. Break the output path
      // first so resuming the context cannot revive any scheduled source.
      try { master.disconnect(); } catch { /* already disconnected */ }
      for (const source of sources) {
        try { source.stop(); } catch { /* already ended */ }
      }
    } else {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0, context.currentTime, .008);
      for (const source of sources) {
        try { source.stop(context.currentTime + .04); } catch { /* already ended */ }
      }
      setTimeout(() => { master.disconnect(); }, 90);
    }
  }
  phase(finished ? '排练结束' : '待命');
  resetButtons();
  showRecovery();
  showConductingRecovery();
  if (returnAuditionFocus && !document.hidden) el.listen.focus({ preventScroll: true });
  renderStage({ ...idle, finish: finished }, stageMode);
  return true;
}

function interruptRound(round) {
  if (!round || active !== round) return;
  const focused = document.activeElement;
  const retry = round.auditionMix && auditionRadios.includes(focused) ? el.listen :
    round.poly && polyPads.includes(focused) && !focused.disabled ? el.polyStart :
      round.plan && focused === el.tap && !el.tap.disabled ? el.start : null;
  stop({ hard: true });
  el.feedback.hidden = true;
  status(round.auditionMix ? '声音中断，试听已停止；可重新播放。' :
    '声音中断，本轮未记分。声音恢复后请重新开始。');
  if (retry && !document.hidden) retry.focus({ preventScroll: true });
}

function roundIsRunning(round) {
  if (!round || active !== round) return false;
  if (context?.state === 'running') return true;
  interruptRound(round);
  return false;
}

function select(next) {
  calibration.cancel('测量停止。');
  if (!Object.hasOwn(copy, next) || (next === 'transfer' && !transferOpen) ||
    (next === 'poly-transfer' && !polyTransferOpen)) return;
  stop({ stageMode: next });
  mode = next;
  for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === next));
  [el.title.textContent, el.instructions.textContent] = copy[next];
  el.listenControls.hidden = next !== 'listen';
  el.conductControls.hidden = next === 'listen' || polyMode(next);
  el.polyControls.hidden = !polyMode(next);
  el.polyFocusLabel.hidden = next !== 'poly-guided';
  el.feedback.hidden = true;
  status(el.mute.checked ? '排练厅已静音。可取消静音以听到声音。' :
    next === 'listen' ? '准备就绪。排练需要开启声音。' :
      polyMode(next) ? '准备就绪。点「开始演奏」听两轮示范。' : '准备就绪。点「开始指挥」听预备拍。');
}

async function audioContext(ownsResume = () => true) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) throw new Error('Web Audio unavailable');
  if (!context || context.state === 'closed') {
    context = new Audio({ latencyHint: 'interactive' });
    const observed = context;
    observed.addEventListener('statechange', () => {
      if (context === observed && observed.state !== 'running') interruptRound(active);
    });
  }
  const requested = context;
  if (requested.state !== 'running') {
    await requested.resume();
    if (context === requested && ownsResume()) audioClock.markResume(requested);
  }
  if (requested.state !== 'running') throw new Error('Web Audio not started');
  return requested;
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

function mix(event) {
  const round = active;
  const radio = event.target;
  if (!round?.auditionMix || el.auditionScope.disabled || !auditionRadios.includes(radio) || !radio.checked ||
      !roundIsRunning(round)) return;
  const next = transitionAuditionMix(round.auditionMix, radio.value, context.currentTime);
  if (!next || next === round.auditionMix) { reflectAudition(round); return; }
  try {
    for (const voice of ['a', 'b']) {
      const gain = round[voice].gain;
      // Pin the value of the interrupted ramp on the same AudioContext clock
      // before scheduling the new endpoint; do not change source phase/transport.
      gain.cancelScheduledValues(next.start);
      gain.setValueAtTime(next.from[voice], next.start);
      gain.linearRampToValueAtTime(next.to[voice], next.end);
    }
    round.auditionMix = next;
    reflectAudition(round);
  } catch {
    stop();
    status('无法切换声部，试听已停止；可重新播放。');
  }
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

function schedulePoly(round) {
  const { poly } = round;
  for (let i = 0; i < POLY_PULSES * (POLY_DEMO_CYCLES + POLY_PLAY_CYCLES); i++) {
    const beat = polyBeat(poly, i);
    const when = round.start + i * poly.step;
    addVoice(round, round.master, when, tick, .65);
    if (beat.a) addVoice(round, round.a, when, wood, beat.demo || !poly.voices.includes('a') ? 1 : .38);
    if (beat.b) addVoice(round, round.b, when, bell, beat.demo || !poly.voices.includes('b') ? 1 : .38);
  }
}

// Calibration changes judged input only, not score windows or visual playheads.
const calibrationAllowed = (round) => Boolean(round.calibrationProfile && !round.clockChanged);
const insideTimingWindow = (value, start, end) => value >= start && value < end;
const judgedTimes = (round, raw, start, end) =>
  correctedTaps(raw, round.calibrationProfile, calibrationAllowed(round))
    .filter((value) => insideTimingWindow(value, start, end));
function readInput(round, event) {
  const sample = audioClock.read(event);
  const raw = sample.seconds - round.start;
  const compatible = sample.source === round.calibrationProfile?.source;
  return { raw, compatible, input: raw - (compatible ? round.calibrationProfile.offsetMs / 1000 : 0) };
}
function timingNote(round) {
  if (!round.calibrationProfile) return '';
  if (round.clockChanged) return ' 本轮计时来源变化，全部使用未修正击拍。';
  return ' 本轮应用跟拍偏移 ' +
    (round.calibrationProfile.offsetMs > 0 ? '+' : '') + round.calibrationProfile.offsetMs + ' ms。';
}

function flash(phaseWithinStep, on) {
  return on ? Math.max(0, 1 - (phaseWithinStep / .7)) ** 2 : 0;
}

function showFeedback(round, focusConductResult) {
  const score = scoreRound(round.plan.targets,
    judgedTimes(round, round.taps, round.plan.barSeconds - .13, round.plan.duration));
  const { hits, extras, meanError, matched, passed } = score;
  if (passed && round.mode === 'guided' && !transferOpen) {
    transferOpen = true;
    modeButtons.find((button) => button.dataset.mode === 'transfer').disabled = false;
  }
  const outcome = passed ? '已通过' : '继续练习';
  const grouping = round.mode === 'transfer' ? ' · 本轮分组 ' + round.plan.label : '';
  el.resultsTitle.textContent = '击拍回放 · ' + outcome;
  el.summary.textContent = '命中 ' + matched + '/' + hits.length + '；多击 ' + extras + ' 次；平均绝对误差 ' +
    (meanError === null ? '—' : meanError + ' 毫秒') + grouping +
    (passed && round.mode === 'guided' ? '。已解锁迁移测验。' : '。') + timingNote(round);
  el.results.replaceChildren(...hits.map((error, i) => {
    const item = document.createElement('li');
    item.dataset.result = error === null ? 'miss' : 'hit';
    item.textContent = '第 ' + (1 + Math.floor(i / 3)) + ' 小节 / 第 ' + (1 + i % 3) + ' 击：' + formatError(error);
    return item;
  }));
  showConductingRecovery(conductingRecovery({ mode: round.mode, score, transferOpen }));
  el.feedback.hidden = false;
  status('排练结束：' + outcome + '。');
  if (focusConductResult && !document.hidden) {
    el.resultsTitle.focus({ preventScroll: true });
    el.resultsTitle.scrollIntoView({ block: 'center' });
  }
}

function showPolyFeedback(round, focusResult) {
  const { poly, polyTaps } = round;
  const corrected = Object.fromEntries(['a', 'b'].map((voice) => [voice,
    judgedTimes(round, polyTaps[voice], poly.start - poly.tolerance, poly.duration)]));
  const score = scorePoly(poly, corrected);
  const unlock = score.passed && round.mode === 'poly-guided' && poly.voices.length === 2 && !polyTransferOpen;
  if (unlock) {
    polyTransferOpen = true;
    modeButtons.find((button) => button.dataset.mode === 'poly-transfer').disabled = false;
  }
  const outcome = score.passed ? '已通过' : '继续练习';
  el.resultsTitle.textContent = '双声部演奏回放 · ' + outcome;
  const statistics = poly.voices.map((voice) => {
    const { hits, matched, extras, meanError } = score.byVoice[voice];
    return voice.toUpperCase() + ' 命中 ' + matched + '/' + hits.length + '，多击 ' + extras + ' 次' +
      (meanError === null ? '' : '，平均误差 ' + meanError + ' 毫秒');
  });
  if (score.entrances.length) statistics.push('合拍 ' + score.together + '/' + score.entrances.length + '（两声部相差不超过 80 毫秒）');
  el.summary.textContent = statistics.join('；') + '。' +
    (unlock ? '已解锁复节奏迁移。' : poly.voices.length === 1 ? '选双声部练习后可解锁迁移。' : '') + timingNote(round);
  const item = (text, pass) => {
    const li = document.createElement('li');
    li.dataset.result = pass ? 'hit' : 'miss';
    li.textContent = text;
    return li;
  };
  const notes = poly.voices.flatMap((voice) => score.byVoice[voice].hits.map((error, i) => {
    const index = poly.indexTargets[voice][i];
    const cycle = Math.floor(index / POLY_PULSES) - POLY_DEMO_CYCLES + 1;
    return item(voice.toUpperCase() + ' · 周期 ' + cycle + ' / 第 ' + (index % POLY_PULSES + 1) + ' 格：' +
      formatError(error), error !== null);
  }));
  for (const { index, delta } of score.entrances) {
    const cycle = Math.floor(index / POLY_PULSES) - POLY_DEMO_CYCLES + 1;
    notes.push(item('同击 · 周期 ' + cycle + ' / 第 ' + (index % POLY_PULSES + 1) + ' 格：' +
      (delta === null ? '有声部漏拍' : '相差 ' + delta + ' 毫秒'), delta !== null && delta <= 80));
  }
  el.results.replaceChildren(...notes);
  const recommendation = polyRecovery({ mode: round.mode, voices: poly.voices, score, transferOpen: polyTransferOpen });
  showRecovery(recommendation);
  el.feedback.hidden = false;
  status('演奏结束：' + outcome + '。');
  if (focusResult && !document.hidden) {
    el.resultsTitle.focus({ preventScroll: true });
    // Keep both next actions in view on short phones without stealing external focus.
    const firstFold = recommendation?.id === 'retry-transfer' && matchMedia('(max-width: 580px)').matches;
    el.resultsTitle.scrollIntoView(firstFold ? { block: 'start', behavior: 'instant' } : { block: 'center' });
  }
}

function animatePoly(round, elapsed) {
  const { poly } = round;
  const position = elapsed / poly.step;
  const index = Math.floor(position);
  const period = Math.floor(index / POLY_PULSES);
  const beat = polyVisualBeat(poly, index);
  if (round.displayBar !== period) {
    round.displayBar = period;
    if (beat.demo) status('示范周期 ' + (period + 1) + ' / ' + POLY_DEMO_CYCLES + '：先听，准备跟拍。');
    else if (period === POLY_DEMO_CYCLES) status('进入演奏阶段，请按听到的周期击打。');
    phase(beat.demo ? '示范周期 ' + (period + 1) + ' / ' + POLY_DEMO_CYCLES :
      poly.guided ? '演奏周期 ' + (period - POLY_DEMO_CYCLES + 1) + ' / ' + POLY_PLAY_CYCLES : '独立演奏');
  }
  const self = (voice) => Math.max(0, 1 - (elapsed - (round.polyTaps[voice].at(-1) ?? -100)) / .18);
  const playedA = Math.min(1, self('a'));
  const playedB = Math.min(1, self('b'));
  const stageA = Math.max(playedA, flash(position % 1, beat.a));
  const stageB = Math.max(playedB, flash(position % 1, beat.b));
  for (const pad of polyPads) {
    const down = pad.dataset.pad === 'both' ? playedA > .1 && playedB > .1 :
      (pad.dataset.pad === 'a' ? playedA : playedB) > .1;
    const cue = poly.guided && !beat.demo && (pad.dataset.pad === 'both' ? beat.a && beat.b :
      (pad.dataset.pad === 'a' ? beat.a : beat.b)) && position % 1 < .58;
    const state = !pad.disabled && (down || cue) ? 'active' : '';
    if ((pad.dataset.state ?? '') !== state) pad.dataset.state = state;
  }
  renderStage({
    pulse: beat.clock ? (position % POLY_PULSES) / POLY_PULSES : 0,
    groupA: stageA, groupB: stageB, running: beat.clock, finish: false,
  });
}

function animate(round) {
  if (!roundIsRunning(round)) return;
  const elapsed = audioClock.read().seconds - round.start;
  if (!roundIsRunning(round)) return;
  if (elapsed >= round.duration) {
    // Capture ownership while the performance controls still hold focus.
    // Resetting their disabled state can otherwise move focus to the body.
    const focusResult = round.poly && el.polyControls.contains(document.activeElement);
    const focusConductResult = round.plan && el.conductControls.contains(document.activeElement);
    if (!stop({ finished: true })) return;
    if (round.poly) showPolyFeedback(round, focusResult);
    else if (round.plan) showFeedback(round, focusConductResult);
    else status('排练片段结束。可重播比较声部，或进入双声部排练。');
    return;
  }
  if (elapsed >= 0 && round.mode === 'listen') {
    const position = elapsed / POLYRHYTHM.step;
    const step = Math.floor(position) % 6;
    const silent = el.mute.checked;
    const gains = auditionMixAt(round.auditionMix, context.currentTime);
    phase(silent ? '复节奏 · 已静音' : '复节奏 · ' + auditionNames[round.auditionMix.scope]);
    renderStage({
      pulse: (position % 6) / 6,
      groupA: silent ? 0 : gains.a * flash(position % 1, POLYRHYTHM.groupsA.includes(step)),
      groupB: silent ? 0 : gains.b * flash(position % 1, POLYRHYTHM.groupsB.includes(step)),
      running: true, finish: false,
    });
  } else if (elapsed >= 0 && round.poly) {
    animatePoly(round, elapsed);
  } else if (elapsed >= 0 && round.plan) {
    const beat = conductingVisualBeat(round.plan, elapsed);
    const position = elapsed / round.plan.step;
    const unguided = round.mode === 'transfer' && beat.bar > 0;
    phase(beat.bar === 0 ? '预备小节' : unguided ? '独立击拍' : '击拍小节 ' + beat.bar + ' / 2');
    if (round.displayBar !== beat.bar) {
      round.displayBar = beat.bar;
      if (beat.bar === 0) status('预备小节：先听，准备击拍。');
      else if (beat.bar === 1 || !unguided) status(unguided ? '独立击拍开始。' : '第 ' + beat.bar + ' 小节：开始击拍。');
    }
    renderStage({
      pulse: unguided ? 0 : (position % round.plan.subdivisions) / round.plan.subdivisions,
      groupA: flash(position % 1, beat.a),
      groupB: flash(position % 1, beat.b),
      running: !unguided, finish: false,
    });
  }
  frame = requestAnimationFrame(() => animate(round));
}

async function start() {
  calibration.cancel('测量停止。');
  if (active || pendingStart) {
    if (active && !roundIsRunning(active)) return;
    stop();
    status(patternName[mode] + '已停止。可随时重来。');
    return;
  }
  if (testMode(mode) && el.mute.checked) {
    status('迁移测验需要听见预备拍，请先取消静音。');
    el.mute.focus();
    return;
  }
  const version = ++generation;
  const current = mode;
  const transport = current === 'listen' ? el.listen : polyMode(current) ? el.polyStart : el.start;
  pendingStart = true;
  transport.textContent = '取消开启声音';
  el.feedback.hidden = true;
  showRecovery();
  showConductingRecovery();
  status('正在开启声音…');
  try {
    const audio = await audioContext(() => version === generation && current === mode && !document.hidden);
    if (version !== generation || current !== mode) return;
    if (document.hidden) { stop(); return; }
    if (audio.state !== 'running') {
      stop();
      status('声音中断，本轮未开始。声音恢复后请重新开始。');
      return;
    }
    pendingStart = false;
    if (testMode(current) && el.mute.checked) {
      stop();
      status('迁移测验需要听见预备拍，请先取消静音。');
      return;
    }
    // Draw only after the user explicitly starts an audible transfer. The
    // visit history, attempt number, comparison tempo and guide do not seed it.
    const pattern = current === 'transfer' ? sampleConductingTransfer() : CONDUCTING.guided;
    if (!pattern) throw Error('No conducting transfer sample');
    const plan = current === 'listen' || polyMode(current) ? undefined : roundPlan({ ...pattern, coached: current === 'guided' });
    const poly = polyMode(current) ? polyPlan(current, polyAttempts, el.polyFocus.value) : undefined;
    const master = audio.createGain();
    master.gain.value = el.mute.checked ? 0 : rehearsalGain;
    master.connect(audio.destination);
    const a = audio.createGain();
    const b = audio.createGain();
    // Keep the clock centered. Only the two physical stage sections are
    // panned; contrasting timbres still distinguish them in mono.
    if ((poly || current === 'listen') && typeof audio.createStereoPanner === 'function') {
      for (const [bus, position] of [[a, -.3], [b, .3]]) {
        const stereo = audio.createStereoPanner();
        stereo.pan.value = position;
        bus.connect(stereo).connect(master);
      }
    } else {
      a.connect(master);
      b.connect(master);
    }
    const round = {
      mode: current, plan, poly, master, a, b, sources: [], taps: [], polyTaps: { a: [], b: [] },
      calibrationProfile: calibration.profile(), clockChanged: false,
      start: audio.currentTime + .16, duration: poly?.duration ?? plan?.duration ?? POLYRHYTHM.step * 36,
    };
    active = round;
    if (poly) {
      el.polyStart.textContent = '停止演奏';
      el.polyFocus.disabled = true;
      for (const pad of polyPads) {
        pad.disabled = pad.dataset.pad === 'both' ? poly.voices.length !== 2 : !poly.voices.includes(pad.dataset.pad);
      }
      polyPads.find((pad) => !pad.disabled)?.focus({ preventScroll: true });
      schedulePoly(round);
      if (current === 'poly-transfer') polyAttempts++;
    } else if (plan) {
      el.start.textContent = '停止指挥';
      el.tap.disabled = false;
      el.tap.focus({ preventScroll: true });
      scheduleConducting(round);
    } else {
      round.auditionMix = freshAuditionMix(audio.currentTime);
      audition(round);
      el.listen.textContent = '停止排练';
      reflectAudition(round);
    }
    if (roundIsRunning(round)) frame = requestAnimationFrame(() => animate(round));
  } catch {
    if (version !== generation || current !== mode) return;
    stop();
    status('未能播放声音。请检查浏览器音频权限后重试。');
  }
}

function tap(event) {
  const round = active;
  if (!round?.plan || !roundIsRunning(round)) return;
  const { raw, input, compatible } = readInput(round, event);
  if (!roundIsRunning(round)) return;
  const start = round.plan.barSeconds - .13, end = round.plan.duration;
  if ((insideTimingWindow(input, start, end) || insideTimingWindow(raw, start, end)) && round.taps.length < 60) {
    if (round.calibrationProfile && !compatible) round.clockChanged = true;
    round.taps.push(raw);
  }
}

function playPolyPad(event, pad) {
  const round = active;
  if (!round?.poly || !roundIsRunning(round)) return;
  const { poly, polyTaps } = round;
  const { raw, input, compatible } = readInput(round, event);
  if (!roundIsRunning(round)) return;
  if (!insideTimingWindow(input, poly.start - poly.tolerance, poly.duration) &&
      !insideTimingWindow(raw, poly.start - poly.tolerance, poly.duration)) return;
  const voices = pad === 'both' ? ['a', 'b'] : [pad];
  if (voices.some((voice) => !poly.voices.includes(voice) || polyTaps[voice].length >= 60)) return;
  if (round.calibrationProfile && !compatible) round.clockChanged = true;
  const when = context.currentTime + .007;
  for (const voice of voices) {
    polyTaps[voice].push(raw);
    addVoice(round, round[voice], when, voice === 'a' ? wood : bell, .82);
  }
}

for (const pad of polyPads) {
  pad.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch' || event.button === 0) playPolyPad(event, pad.dataset.pad);
  });
  pad.addEventListener('click', (event) => {
    if (event.detail === 0) playPolyPad(event, pad.dataset.pad);
  });
}

for (const button of modeButtons) button.addEventListener('click', () => select(button.dataset.mode));
el.listen.addEventListener('click', start);
el.preparePoly?.addEventListener('click', preparePolyFromAudience);
el.start.addEventListener('click', start);
el.polyStart.addEventListener('click', start);
el.recoveryAction.addEventListener('click', prepareRecovery);
el.conductRecoveryAction.addEventListener('click', prepareConductingRecovery);
el.auditionScope.addEventListener('change', mix);
el.mute.addEventListener('change', () => {
  if (el.mute.checked) calibration.cancel('测量因静音停止。');
  if (active && !roundIsRunning(active)) return;
  if (el.mute.checked && (testMode(active?.mode) || (pendingStart && testMode(mode)))) {
    const wasPlaying = Boolean(active);
    stop();
    status(wasPlaying ? '迁移测验已暂停。取消静音后可以重来。' : '迁移测验需要听见预备拍，请先取消静音。');
    return;
  }
  if (active) active.master.gain.setTargetAtTime(el.mute.checked ? 0 : rehearsalGain, context.currentTime, .013);
  if (active?.auditionMix) reflectAudition(active);
  else status(el.mute.checked ? '排练厅已静音。' : '排练厅声音已开启。');
});
el.tap.addEventListener('pointerdown', (event) => {
  if (event.isPrimary !== false && event.button === 0) tap(event);
});
el.tap.addEventListener('click', (event) => { if (event.detail === 0) tap(event); });
document.addEventListener('keydown', (event) => {
  if (active?.poly && !event.altKey && !event.ctrlKey && !event.metaKey &&
    (event.target === document.body || polyPads.includes(event.target))) {
    const key = { KeyF: 'a', KeyJ: 'b', Space: 'both' }[event.code];
    if (key) {
      if (key === 'both' && active.poly.voices.length < 2) return;
      event.preventDefault();
      if (!event.repeat) playPolyPad(event, key);
      return;
    }
  }
  if (event.code !== 'Space' || !active?.plan || (event.target !== document.body && event.target !== el.tap)) return;
  event.preventDefault();
  if (!event.repeat) {
    if (event.target === el.tap) conductingSpaceOwner = active;
    tap(event);
  }
});
document.addEventListener('keyup', (event) => {
  if (event.code !== 'Space' || !conductingSpaceOwner) return;
  const owner = conductingSpaceOwner;
  conductingSpaceOwner = null;
  if (owner === active && event.target === el.tap) event.preventDefault();
});
window.addEventListener('blur', () => { conductingSpaceOwner = null; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) calibration.cancel('测量因离开页面停止。');
  if (document.hidden && (active || pendingStart)) {
    stop();
    status('离开页面时已停止排练。返回后可重来。');
  }
});
window.addEventListener('pagehide', () => {
  calibration.cancel();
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
reflectAudition();
renderStage();
