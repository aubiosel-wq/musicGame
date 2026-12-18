import { END_TICK, SYMBOLS, GUIDE, ARCHIVES, beats, boundaryTick, buildSections, gradeArchive, referenceSections, sliceAudio } from './form-archive-model.js';
import { mountArchive } from './form-archive-scene.js';

const $ = (part) => document.getElementById('form-' + part);
const canvas = $('canvas');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let scene, audio, job, frame = 0, generation = 0, playhead;
let mode = 'guide', variant = 0, work = GUIDE, cursor = 1, boundaries = [], labels = Object.create(null);
let visible = false, checked = false, heard = false, guidePassed = false;
let segmentKey = '', compared = '';
const reviewed = new Set();
const next = () => ARCHIVES.findIndex((item) => !reviewed.has(item.title));
const isGuide = () => mode === 'guide';
const locked = () => !isGuide() && checked;
const sections = () => buildSections(boundaries, labels);
const status = (s) => { $('status').textContent = s; };
const audioStatus = (s) => { $('audio-status').textContent = s; };
const positionText = (tick) => '距开始 ' + beats(tick) + ' 拍';
try { $('mute').checked = JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted === true; } catch { /* optional */ }

function mount() {
  try { scene = mountArchive(canvas); } catch { scene = undefined; }
  canvas.hidden = !scene?.available;
  $('fallback').hidden = !!scene?.available;
}
mount();

function showScene() {
  scene?.render({
    cursor, sections: sections(), reference: referenceSections(work, isGuide(), visible, checked),
    playhead, reduced: reduce.matches,
  });
}

function option(value, label) {
  return new Option(label, value);
}

function selectedPair() {
  const a = $('evidence-a').value;
  const b = $('evidence-b').value;
  if (!a || !b || a === b) return null;
  const current = sections();
  const first = current.find(({ at }) => at === Number(a));
  const second = current.find(({ at }) => at === Number(b));
  return first && second ? [first, second] : null;
}

function pairKey(pair) {
  return pair?.map(({ at, end }) => at + ':' + end).join('|') ?? '';
}

function render() {
  const current = sections();
  const lockedNow = locked();
  $('source').textContent = isGuide() ? '指导档案' : '独立档案 · ' + (variant + 1);
  $('guide').setAttribute('aria-pressed', String(isGuide()));
  $('transfer').setAttribute('aria-pressed', String(!isGuide()));
  $('transfer').disabled = !guidePassed || (isGuide() && next() < 0);
  $('next').hidden = !lockedNow || next() < 0;
  $('instruction').textContent = isGuide() ?
    '先听旋律轮廓与节奏的变化。可显示示范隔墙。相同主题用同一个字母标记。' :
    '先听完整录音。这里只显示普通拍尺以及你自己的分段。遇到材料回归时，给它贴上之前用过的标记。';
  $('reveal').hidden = !isGuide();
  $('reveal').setAttribute('aria-pressed', String(visible));
  $('reveal').textContent = visible ? '隐藏指导隔墙' : '显示指导隔墙';
  $('cursor').textContent = positionText(cursor);
  $('tick').value = cursor;
  $('tick').setAttribute('aria-valuetext', positionText(cursor));
  $('add').disabled = lockedNow || boundaries.includes(cursor) || boundaries.length >= 9;
  $('remove').disabled = lockedNow || !boundaries.includes(cursor);
  $('clear').disabled = lockedNow || (!boundaries.length && !labels[0]);
  $('play').textContent = job?.type === 'full' ? '停止全曲' : '播放全曲';
  $('mark-live').disabled = job?.type !== 'full' || lockedNow;
  $('submit').disabled = lockedNow || current.some(({ label }) => !label) || (!heard && !(isGuide() && visible));
  const key = current.map(({ at, end, label }) => [at, end, label].join(':')).join('|') + ':' + lockedNow;
  if (key !== segmentKey) {
    segmentKey = key;
    const focusKey = document.activeElement?.dataset.sectionLabel;
    $('segments').replaceChildren(...current.map(({ at, end, label }, i) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'form-segment';
      const name = document.createElement('span');
      name.textContent = '片段 ' + (i + 1) + ' · ' + beats(at) + '–' + beats(end) + ' 拍';
      const mark = document.createElement('select');
      mark.dataset.sectionLabel = at;
      mark.setAttribute('aria-label', '片段 ' + (i + 1) + ' 的主题标记');
      mark.append(option('', '待标记'), ...SYMBOLS.map((symbol) => option(symbol, symbol)));
      mark.value = label;
      mark.disabled = lockedNow;
      mark.addEventListener('change', () => { labels[at] = mark.value; invalidate(); render(); });
      const listen = document.createElement('button');
      listen.type = 'button';
      listen.textContent = '试听';
      listen.setAttribute('aria-label', '试听片段 ' + (i + 1));
      listen.addEventListener('click', () => play('clip:' + at, [{ at, end }]));
      wrapper.append(name, mark, listen);
      return wrapper;
    }));
    for (const select of [$('evidence-a'), $('evidence-b')]) {
      const old = select.value;
      select.replaceChildren(option('', '请选择'), ...current.map(({ at, end }, i) => option(String(at), '片段 ' + (i + 1) + '（' + beats(at) + '–' + beats(end) + ' 拍）')));
      select.value = [...select.options].some(({ value }) => value === old) ? old : '';
    }
    if (focusKey != null && !lockedNow) $('segments').querySelector('[data-section-label="' + focusKey + '"]')?.focus();
  }
  for (const part of ['evidence-a', 'evidence-b', 'relation', 'basis']) $(part).disabled = lockedNow;
  $('compare').disabled = !selectedPair();
  $('compare').textContent = job?.type === 'compare' ? '停止对照' : '连续试听两段';
  showScene();
}

function invalidate() {
  if (!checked) return;
  checked = false;
  $('feedback').hidden = true;
}

function choose(at) {
  cursor = Math.max(1, Math.min(END_TICK - 1, boundaryTick(at)));
  render();
}

function add(at = cursor) {
  if (locked() || at <= 0 || at >= END_TICK || boundaries.length >= 9 || boundaries.includes(at)) return;
  boundaries = [...boundaries, at].sort((a, b) => a - b);
  compared = '';
  invalidate();
  status('已在' + positionText(at) + '处添加界线。');
  choose(at);
}

function remove() {
  if (locked() || !boundaries.includes(cursor)) return;
  boundaries = boundaries.filter((at) => at !== cursor);
  delete labels[cursor];
  compared = '';
  invalidate();
  status('已删除' + positionText(cursor) + '处的界线。');
  render();
}

function change(nextMode, pick = 0) {
  if (nextMode === mode && (nextMode === 'guide' || pick === variant)) return;
  if (nextMode === 'transfer' && (!guidePassed || !ARCHIVES[pick] || reviewed.has(ARCHIVES[pick].title))) return;
  stop();
  mode = nextMode; variant = pick; work = isGuide() ? GUIDE : ARCHIVES[pick];
  cursor = 1; boundaries = []; labels = Object.create(null);
  visible = checked = heard = false;
  compared = '';
  for (const part of ['evidence-a', 'evidence-b', 'relation', 'basis']) $(part).value = '';
  $('feedback').hidden = true;
  audioStatus('选择播放后，从零拍开始听。');
  status('');
  render();
}

function review() {
  if ($('submit').disabled) return;
  stop();
  const pair = selectedPair();
  const relation = $('relation').value;
  const basis = $('basis').value;
  const evidence = pair && pairKey(pair) === compared && relation && basis ?
    { first: pair[0].at, second: pair[1].at, relation } : null;
  const score = gradeArchive(work, sections(), evidence);
  checked = true;
  if (isGuide() && score.passed) guidePassed = true;
  if (!isGuide()) reviewed.add(work.title);
  $('result-title').textContent = score.passed ? '结构匹配' : '分段核对';
  $('summary').textContent = work.title + ' · ' + work.form + '。界线命中 ' +
    score.cuts.filter(({ accepted }) => accepted !== null).length + '/' + score.cuts.length +
    '，多标 ' + score.extras.length + '；主题关系 ' + score.relations.filter(({ correct }) => correct).length + '/' +
    score.relations.length + '。' +
    (isGuide() && score.passed ? '独立归档已解锁。' : !isGuide() && next() < 0 ? '三份独立档案已全部提交。' : '');
  const row = (text, pass) => {
    const li = document.createElement('li');
    li.dataset.pass = String(pass);
    li.textContent = text;
    return li;
  };
  $('result-list').replaceChildren(
    ...score.cuts.map(({ at, accepted }) => row('材料入口在 ' + beats(at) + ' 拍附近（接受前后各半拍）' +
      (accepted === null ? '：未命中。' : '：你的 ' + beats(accepted) + ' 拍界线在窗口内。'), accepted !== null)),
    ...score.extras.map((at) => row('多出的界线：' + beats(at) + ' 拍。', false)),
    ...score.relations.filter(({ correct }) => !correct).map(({ i, j, same }) =>
      row('第 ' + (i + 1) + ' 与第 ' + (j + 1) + ' 段：' + (same ? '是同一主题的回归。' : '材料形成对比。'), false)),
    ...(score.evidence ? [row(!score.evidence.aligned ? '证据：片段尚未与参考段落对齐，先修正分段。' :
      score.evidence.correct ? '证据：试听的片段关系与参考一致；所选听辨维度已保留，不自动判断解读深度。' :
        '证据：试听的片段关系与参考不同。再比较它们的轮廓或节奏。', score.evidence.correct)] :
      pair ? [row('证据尚未同时具备两段试听、关系和辨认依据，不计入自动核对。', false)] : []),
  );
  $('feedback').hidden = false;
  status(isGuide() ? '指导归档可继续订正。' : '已提交，本档案的标记已锁定。');
  render();
  $('result-title').focus();
}

function time() {
  const t = audio.getOutputTimestamp?.();
  const now = performance.now();
  return t?.contextTime > 0 && t.performanceTime > 0 && Math.abs(now - t.performanceTime) < 1000 ?
    t.contextTime + (now - t.performanceTime) / 1000 : audio.currentTime;
}

function stop(message) {
  generation++;
  cancelAnimationFrame(frame);
  if (job) {
    const { master, sources } = job;
    master.gain.cancelScheduledValues(audio.currentTime);
    master.gain.setTargetAtTime(0, audio.currentTime, .008);
    for (const source of sources) try { source.stop(audio.currentTime + .035); } catch { /* ended */ }
    setTimeout(() => master.disconnect(), 75);
  }
  job = undefined; playhead = undefined;
  if (message) audioStatus(message);
  render();
}

function note(run, when, length, pitch, bass) {
  const frequencies = bass ? [1] : [1, 2, 3];
  const intensities = bass ? [.13] : [.23, .078, .022];
  for (let i = 0; i < frequencies.length; i++) {
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    oscillator.type = !bass && i === 0 ? 'triangle' : 'sine';
    oscillator.frequency.value = 440 * 2 ** ((pitch - 69) / 12) * frequencies[i];
    const peak = intensities[i];
    gain.gain.setValueAtTime(.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + .022);
    gain.gain.linearRampToValueAtTime(peak * .68, when + length);
    gain.gain.exponentialRampToValueAtTime(.0001, when + length + .042);
    oscillator.connect(gain).connect(run.master);
    oscillator.start(when); oscillator.stop(when + length + .055);
    oscillator.addEventListener('ended', () => { oscillator.disconnect(); gain.disconnect(); }, { once: true });
    run.sources.push(oscillator);
  }
}

async function play(type, clips = [{ at: 0, end: END_TICK }]) {
  if (job?.type === type) { stop('已停止播放。'); return; }
  if ($('mute').checked) { audioStatus('档案馆已静音。取消静音后再听。'); $('mute').focus(); return; }
  stop();
  const version = ++generation;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio unavailable');
    audio ??= new Audio({ latencyHint: 'interactive' });
    if (audio.state !== 'running') await audio.resume();
    if (version !== generation || $('mute').checked || document.hidden) return;
    if (audio.state !== 'running') throw new Error('AudioContext not running');
    const master = audio.createGain();
    master.gain.value = .6;
    master.connect(audio.destination);
    const run = { type, master, sources: [], start: audio.currentTime + .215,
      compareKey: type === 'compare' ? pairKey(clips) : '' };
    job = run;
    let duration = 0;
    const windows = [];
    for (const { at, end } of clips) {
      const plan = sliceAudio(work, at, end);
      windows.push({ from: duration, to: duration + plan.duration, at, step: plan.step });
      for (const event of plan.events) {
        note(run, run.start + duration + event.offset, event.duration, event.pitch, event.bass);
      }
      duration += plan.duration + .31;
    }
    duration -= .17;
    audioStatus(type === 'full' ? '全曲播放中。听见转折时可以即时添加界线。' :
      type === 'compare' ? '对照播放中：第一段、短停顿、第二段。' : '正在试听你标记的片段。');
    render();
    function tick() {
      if (run !== job || version !== generation) return;
      const elapsed = time() - run.start;
      if (elapsed >= duration) {
        if (type === 'full') heard = true;
        if (type === 'compare') compared = run.compareKey;
        stop(type === 'full' ? '全曲播放完毕。可重听或核对你的标记。' :
          type === 'compare' ? '已完成两段对照。可记录关系和辨认依据。' : '片段播放完毕。');
        return;
      }
      const segment = windows.find(({ from, to }) => elapsed >= from && elapsed <= to);
      // The playhead is a linear clock, independent of theme, source boundaries, note and amplitude.
      playhead = segment ? segment.at + (elapsed - segment.from) / segment.step : undefined;
      if (!reduce.matches) showScene();
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  } catch {
    stop('未能播放声音。可尝试指导隔墙；独立归档须完成一次有声全曲。');
  }
}

$('guide').addEventListener('click', () => change('guide'));
$('transfer').addEventListener('click', () => { if (isGuide()) change('transfer', next()); });
$('next').addEventListener('click', () => { if (locked() && next() >= 0) change('transfer', next()); });
$('reveal').addEventListener('click', () => { if (isGuide()) { visible = !visible; render(); } });
$('play').addEventListener('click', () => play('full'));
$('mark-live').addEventListener('click', () => {
  if (job?.type === 'full' && Number.isFinite(playhead)) add(boundaryTick(playhead));
});
$('tick').addEventListener('input', (e) => choose(e.target.value));
$('add').addEventListener('click', () => add());
$('remove').addEventListener('click', remove);
$('clear').addEventListener('click', () => {
  if (locked()) return;
  boundaries = []; labels = Object.create(null); compared = '';
  for (const part of ['evidence-a', 'evidence-b', 'relation', 'basis']) $(part).value = '';
  invalidate(); status('已清除自己的分段和标记。'); render();
});
$('submit').addEventListener('click', review);
for (const part of ['evidence-a', 'evidence-b']) $(part).addEventListener('change', render);
$('compare').addEventListener('click', () => { const pair = selectedPair(); if (pair) play('compare', pair); });
$('mute').addEventListener('change', () => stop($('mute').checked ? '档案馆已静音。' : '档案馆声音已开启。'));
canvas.addEventListener('pointerup', (e) => { if (e.button === 0) { const found = scene?.pick(e.clientX, e.clientY); if (found !== null && found !== undefined) choose(found); } });
canvas.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') choose(cursor + (e.key === 'ArrowRight' ? 1 : -1));
  else if (e.key === 'Enter') add();
  else if (e.key === 'Backspace' || e.key === 'Delete') remove();
  else return;
  e.preventDefault();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && job) stop('离开页面后已停止播放。'); });
window.addEventListener('pagehide', () => { stop(); scene?.dispose(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) { mount(); render(); } });
reduce.addEventListener?.('change', showScene);
if ($('mute').checked) audioStatus('档案馆已沿用学院静音设置。可在此开启声音。');
render();
