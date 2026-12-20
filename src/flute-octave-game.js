import { getStudy, emptyDraft, update, grade, auditionPlan } from './flute-octave-model.js';
import { createFluteOctaveTransport } from './flute-octave-audio.js';
import { projectFluteOctave, drawFluteOctave, hitFluteOctave } from './flute-octave-scene.js';

const $ = id => document.getElementById('fo-' + id);
const stage = $('stage'), canvas = $('canvas');
const caseButtons = [...document.querySelectorAll('[data-fo-case]')];
const stationButtons = [...document.querySelectorAll('[data-fo-station]')];
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const forced = window.matchMedia('(forced-colors: active)');
const labels = { reference: '低音参照', a: '候选 A', b: '候选 B' };
const stations = Object.keys(labels), multiples = [1, 2, 4];
const state = {
  study: null, station: 'reference', pending: null, draft: null, reviewed: null,
  observed: new Map(), run: null, frame: null, context: null, projection: null, hover: null,
};
const currentMode = () => $('visual').checked ? 'visual' : 'audio';
const allObserved = () => stations.every(id => state.observed.get(id) === currentMode());
const isFullDraft = row => row?.mode != null && row?.reason != null;
const equalDraft = (a, b) => a?.caseId === b?.caseId && a?.mode === b?.mode && a?.reason === b?.reason;
const text = (id, value) => { $(id).textContent = value; };
const transport = createFluteOctaveTransport(() => cancel('声音系统已中断；本次没有完成呈现。'));
const newEl = (tag, value) => {
  const el = document.createElement(tag);
  if (value != null) el.textContent = value;
  return el;
};

function binsFor(station) {
  if (state.observed.get(station) !== currentMode()) return null;
  const plan = auditionPlan(state.study.id, station);
  const bins = Object.fromEntries(multiples.map(n => [n, 0]));
  for (const event of plan.events) bins[event.multiple] = event.gain;
  return bins;
}
function paint() {
  if (canvas.hidden || !state.context || !state.study) return;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;
  const pixelRatio = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const pw = Math.round(w * pixelRatio), ph = Math.round(h * pixelRatio);
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  state.context.setTransform(pw / w, 0, 0, ph / h, 0, 0);
  state.projection = projectFluteOctave(w, h, {
    station: state.station, hover: state.hover, observed: state.observed.keys(),
    bins: binsFor(state.station), label: state.study.low.name + ' / ' + state.study.high.name + ' · 共用指位',
    running: Boolean(state.run), progress: state.run?.progress ?? 0, allowMotion: !reduced.matches,
  });
  if (state.projection) drawFluteOctave(state.context, state.projection);
}
function renderMode() {
  let context = null;
  if (!forced.matches) try { context = canvas.getContext('2d'); } catch { /* native equivalent */ }
  state.context = context;
  canvas.hidden = !context;
  if (!context) state.projection = null;
  $('fallback').hidden = Boolean(context);
  stage.dataset.renderer = context ? 'canvas' : 'native';
  stage.dataset.ready = 'true';
  paint();
}
function renderSpectrum() {
  const bins = binsFor(state.station);
  $('spectrum').hidden = !bins;
  $('spectrum-empty').hidden = Boolean(bins);
  const target = $('spectrum-rows');
  target.replaceChildren();
  if (!bins) return;
  text('spectrum-caption', labels[state.station] + ' · 模型成分');
  for (const multiple of multiples) {
    const row = newEl('tr');
    row.dataset.foBin = String(multiple);
    row.dataset.amplitude = String(bins[multiple]);
    const position = newEl('th', multiple === 1 ? 'f' : multiple + 'f');
    position.scope = 'row';
    row.append(position, newEl('td', (state.study.low.hz * multiple).toFixed(2)),
      newEl('td', bins[multiple].toFixed(3)));
    target.append(row);
  }
}
function renderReceipts() {
  $('receipts').replaceChildren(...stations.map(id => {
    const mode = state.observed.get(id);
    const row = newEl('li', labels[id] + (mode === 'audio' ? ' · 完成模型音频播放' :
      mode === 'visual' ? ' · 已呈现模型成分，无声音' : ' · 尚未完成呈现'));
    row.dataset.foReceipt = id;
    row.dataset.completed = String(Boolean(mode));
    if (mode) row.dataset.mode = mode;
    return row;
  }));
}
function renderWritten() {
  const target = $('draft');
  if (isFullDraft(state.draft)) {
    target.dataset.mode = state.draft.mode;
    target.dataset.reason = state.draft.reason;
    const basis = state.study.reasons.find(x => x.id === state.draft.reason);
    target.textContent = '已写入 ' + labels[state.draft.mode] + '。 ' + basis.label +
      (equalDraft(state.pending, state.draft) ? '' : '（当前选择尚未写入。）');
  } else {
    delete target.dataset.mode;
    delete target.dataset.reason;
    target.textContent = isFullDraft(state.pending) ? '选择齐了，尚未写入。' : '尚未写入。';
  }
}
function clearReview() {
  state.reviewed = null;
  const pane = $('result');
  delete pane.dataset.passed;
  pane.hidden = true;
  pane.replaceChildren();
}
function sync() {
  stage.dataset.station = state.station;
  stage.dataset.playing = state.run?.source ?? '';
  for (const b of stationButtons) b.setAttribute('aria-pressed', String(b.dataset.foStation === state.station));
  const enabled = allObserved() && !state.run;
  $('play').disabled = Boolean(state.run);
  $('stop').disabled = !state.run;
  text('play', '呈现' + labels[state.station]);
  $('candidate').disabled = !enabled;
  $('basis').disabled = !enabled;
  $('candidate').value = state.pending.mode ?? '';
  $('basis').value = state.pending.reason ?? '';
  $('write').disabled = !enabled || !isFullDraft(state.pending) || equalDraft(state.pending, state.draft);
  $('check').disabled = !enabled || !isFullDraft(state.draft) || !equalDraft(state.pending, state.draft);
  renderReceipts();
  renderSpectrum();
  renderWritten();
  paint();
}
function stopRun() {
  state.run = null;
  if (state.frame != null) {
    cancelAnimationFrame(state.frame);
    state.frame = null;
  }
  transport.stop();
}
function cancel(message = '已停止；本次没有完成呈现。') {
  if (!state.run) return;
  stopRun();
  text('media', message);
  sync();
}
function finish(run) {
  if (state.run !== run || run.source !== state.station || run.caseId !== state.study.id ||
      currentMode() !== run.mode) return;
  state.observed.set(run.source, run.mode);
  stopRun();
  text('media', labels[run.source] + (run.mode === 'audio'
    ? ' · 模型音频播放完成，已显示本次合成声成分。'
    : ' · 已显示本次合成声成分，没有播放声音。'));
  if (allObserved()) text('status', '三个样本都已完成呈现。可以写入候选和证据。');
  sync();
}
function watch(now, run) {
  state.frame = null;
  if (state.run !== run) return;
  if (document.hidden) { cancel('页面离开前台；本次没有完成呈现。'); return; }
  const elapsed = run.mode === 'audio' ? run.audio?.elapsedMs() : now - run.started;
  if (!Number.isFinite(elapsed)) { cancel('呈现时钟中断；本次没有完成呈现。'); return; }
  if (elapsed >= run.plan.durationMs && (run.mode === 'visual' || run.audio.completed())) {
    finish(run);
    return;
  }
  if (!reduced.matches) {
    run.progress = Math.min(1, Math.max(0, elapsed / run.plan.durationMs));
    paint();
  }
  state.frame = requestAnimationFrame(now => watch(now, run));
}
async function present() {
  if (state.run || document.hidden) return;
  const plan = auditionPlan(state.study.id, state.station);
  if (!plan) return;
  const run = state.run = {
    caseId: state.study.id, source: state.station, mode: currentMode(), plan,
    audio: null, started: null, progress: 0,
  };
  state.observed.delete(run.source);
  clearReview();
  text('status', '呈现期间不能写入或核对。');
  text('media', '正在准备' + labels[run.source] + '。');
  sync();
  if (run.mode === 'audio') {
    try { run.audio = await transport.start(plan); }
    catch {
      if (state.run === run) cancel('未能启动声音。可以选用只看成分。');
      return;
    }
    if (state.run !== run) return;
    if (!run.audio) { cancel('声音未启动；没有完成呈现。'); return; }
  }
  run.started = performance.now();
  text('media', '正在呈现' + labels[run.source] + '。');
  state.frame = requestAnimationFrame(now => watch(now, run));
}
function selectStation(id, fromCanvas = false) {
  if (!stations.includes(id)) return;
  const changed = state.station !== id;
  if (changed) {
    const wasRunning = Boolean(state.run);
    if (wasRunning) cancel('已切换观测站；刚才的呈现没有完成。');
    state.station = id;
    if (!wasRunning) text('media', '已选择' + labels[id] + '，不会自动呈现。');
    sync();
  }
  if (fromCanvas) stationButtons.find(b => b.dataset.foStation === id)?.focus({ preventScroll: true });
}
function edit(type, value) {
  if (state.run || !allObserved()) return;
  const next = update(state.study.id, state.pending, { type, value: value || null });
  if (!next || equalDraft(next,state.pending)) return;
  state.pending = next;
  clearReview();
  text('status', '当前选择不会自动写入。');
  sync();
}
function writeDraft() {
  if ($('write').disabled || state.run || !allObserved() || !isFullDraft(state.pending)) return;
  state.draft = state.pending;
  clearReview();
  text('status', '已写入记录；尚未核对。');
  sync();
}
function checkDraft() {
  if ($('check').disabled || state.run || !allObserved() || !equalDraft(state.pending, state.draft)) return;
  const result = grade(state.study.id, state.draft);
  if (!result?.complete) return;
  state.reviewed = result;
  const panel = $('result');
  panel.dataset.passed = String(result.passed);
  const list = newEl('ul');
  list.append(
    newEl('li', result.mode ? '所选样本符合本案的模型八度目标。' :
      '所选样本没有达到本案的模型八度目标。对照三个站的频率位置。'),
    newEl('li', result.reason ? '依据与模型显示的成分一致。' :
      '这条依据还不能判定最低非零频率是否改变。'),
  );
  panel.replaceChildren(newEl('h4', result.passed ? '本案核对通过' : '还可以再核对'), list);
  panel.hidden = false;
  text('status', result.passed ? '模型推理记录通过。' : '核对完成；可以修改再试。');
}
function refillChoices() {
  const options = rows => [new Option('尚未选择',''), ...rows.map(r => new Option(r.label,r.id))];
  $('candidate').replaceChildren(...options(state.study.modes));
  $('basis').replaceChildren(...options(state.study.reasons));
}
function resetCase(id) {
  const study = getStudy(id);
  if (!study) return;
  stopRun();
  state.study = study;
  state.station = 'reference';
  state.hover = null;
  state.pending = emptyDraft(id);
  state.draft = emptyDraft(id);
  state.observed.clear();
  clearReview();
  $('visual').checked = false;
  stage.dataset.case = id;
  stage.dataset.fingering = study.fingering.id;
  for (const b of caseButtons) b.setAttribute('aria-pressed', String(b.dataset.foCase === id));
  text('fingering', study.fingering.label + ' · 锁定');
  text('brief', study.brief);
  $('source').href = study.source.url;
  text('source', study.source.title);
  text('source-note', study.source.note);
  text('media', '尚未呈现。');
  text('status', '请先比较低音参照和两个候选。');
  refillChoices();
  sync();
}
function pick(e) {
  const r = canvas.getBoundingClientRect();
  if (!state.projection || canvas.hidden || !r.width || !r.height) return null;
  return hitFluteOctave(state.projection, (e.clientX-r.left)*canvas.clientWidth/r.width,
    (e.clientY-r.top)*canvas.clientHeight/r.height);
}

for (const b of caseButtons) b.addEventListener('click', () => {
  if (b.dataset.foCase !== state.study.id) resetCase(b.dataset.foCase);
});
for (const b of stationButtons) b.addEventListener('click', () => selectStation(b.dataset.foStation));
$('play').addEventListener('click', () => void present());
$('stop').addEventListener('click', () => cancel());
$('visual').addEventListener('change', () => {
  stopRun();
  state.observed.clear();
  state.pending = emptyDraft(state.study.id);
  state.draft = emptyDraft(state.study.id);
  clearReview();
  text('media', '已切换呈现方式；请重新比较三个样本。');
  text('status', '不同呈现方式的记录不会混合。');
  sync();
});
$('candidate').addEventListener('change', () => edit('mode',$('candidate').value));
$('basis').addEventListener('change', () => edit('reason',$('basis').value));
$('write').addEventListener('click', writeDraft);
$('check').addEventListener('click', checkDraft);
$('reset').addEventListener('click', () => resetCase(state.study.id));
canvas.addEventListener('click', e => {
  const gate = pick(e);
  if (gate) selectStation(gate.id,true);
});
canvas.addEventListener('pointermove', e => {
  const next = pick(e)?.id ?? null;
  if (next === state.hover) return;
  state.hover = next;
  canvas.style.cursor = next ? 'pointer' : '';
  paint();
});
canvas.addEventListener('pointerleave', () => {
  state.hover = null;
  canvas.style.cursor = '';
  paint();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) cancel('页面离开前台；本次没有完成呈现。'); });
window.addEventListener('pagehide', () => cancel());
window.addEventListener('resize', paint);
if (typeof ResizeObserver === 'function') new ResizeObserver(paint).observe(canvas);
forced.addEventListener?.('change', renderMode);
reduced.addEventListener?.('change', paint);
resetCase('guide');
renderMode();
