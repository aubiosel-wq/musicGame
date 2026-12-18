import { STATIONS, SEATS, example, groupingFromHits, reconstruct, referenceMarks, repeatedPlan } from './rhythm-crossroads-model.js';
import { mountCrossroads } from './rhythm-crossroads-scene.js';

const $ = (id) => document.getElementById('roads-' + id);
const canvas = $('canvas');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let station = 'son', phase = 'guide', version = 0, cursor = 0, seat = -1;
let pattern = [], guide = false, sampled = false, submitted = false, step = -1, flashes = [];
let ctx, active, generation = 0, frame = 0, scene, noise;
let gridStation = '', seatsStation = '';
const progress = { son: { guided: false, transfer: new Set() }, bulgarian: { guided: false, transfer: new Set() } };
const lesson = () => STATIONS[station];
const sample = () => example(station, version);
const coached = () => phase === 'guide';
const locked = () => !coached() && submitted;
const next = () => [1, 2].find((i) => !progress[station].transfer.has(i));
const title = (n) => station === 'son' ? '第 ' + (Math.floor(n / 8) + 1) + ' 小节，第 ' +
  (Math.floor(n % 8 / 2) + 1) + ' 拍' + (n % 2 ? '后半' : '') : '第 ' + (n + 1) + ' 个八分音符';
const context = {
  son: 'Son clave 是古巴 Son 的两小节结构线索。3–2 与 2–3 指这一对小节的击点顺序，不是两组同时演奏的三对二复节奏；木棒也不一定总是实际敲响。',
  bulgarian: '保加利亚 Răcenica na Horo 的这份舞谱把 7 个等长细分组为短、短、长。本关用合成鼓标组首，并不模拟该录音、舞步或所有地区的做法。',
};
const roles = {
  son: [
    '木棒：清晰的击点给两小节定方向，不是常规拍点。',
    '拨弦低音：这是原创练习声部。留出间隙，听它与木棒的位置怎样错开。',
    '合成摇奏：提供连续的等距参照，不是 clave 击点。',
  ],
  bulgarian: [
    '合成鼓：每个大拍组的开头有一击，相邻击点的距离并不相等。',
    '合成簧声：原创旋律陪练，不是对传统乐器或舞谱乐曲的复刻。',
    '等距细分：使长短组可以用等长度的八分音符来数。',
  ],
};
try { $('mute').checked = JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted === true; }
catch { /* The page also works without stored preferences. */ }

const status = (text) => { $('status').textContent = text; };
const audioStatus = (text) => { $('audio-status').textContent = text; };

function mount() {
  try { scene = mountCrossroads(canvas); } catch { scene = undefined; }
  canvas.hidden = !scene?.available;
  $('fallback').hidden = !!scene?.available;
}
mount();

function expectedVisible() {
  return referenceMarks({ coached: coached(), reveal: guide, submitted }, sample().ticks);
}
function paint() {
  scene?.render({
    size: lesson().size, mark: pattern, guide: expectedVisible(), cursor, seat,
    active: step, flashes, reduced: reduce.matches,
  });
}
const stationButtons = [...document.querySelectorAll('[data-station]')];

function render() {
  const course = lesson();
  const mark = expectedVisible();
  for (const button of stationButtons) button.setAttribute('aria-pressed', String(button.dataset.station === station));
  $('metric').textContent = station === 'son' ? '两小节 4/4 · 八分格' : '一小节 7/8 · 八分格';
  $('task').textContent = '标出' + course.transcribe;
  $('context').textContent = context[station];
  // The named historical grouping is not shown in an independent example.
  if (station === 'bulgarian' && !coached()) $('context').textContent =
    '比较保加利亚舞谱里的加法拍子和一条原创教学对照。用耳朵分辨组首，不把每个不规则拍组都称为 Răcenica。';
  $('instruction').textContent = coached() ?
    '先到 Ⅰ 号座单听，再回全奏比较。点击或按回车写入。金色参考点可以在指导模式打开。' :
    '先完整听一轮带目标声部的示例，可坐到 Ⅰ 号分离目标。只显示你的标记，提交以后才打开核对。';
  $('role').textContent = seat < 0 ? '全奏：对照三种角色，不仅数击点。点座位可单听。' : roles[station][seat];
  if (seatsStation !== station) {
    seatsStation = station;
    $('seats').replaceChildren(...['全奏', ...course.labels].map((label, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.seat = i - 1;
      b.textContent = (i > 0 ? ['Ⅰ ', 'Ⅱ ', 'Ⅲ '][i - 1] : '') + label;
      b.addEventListener('click', () => chooseSeat(i - 1));
      return b;
    }));
  }
  for (const b of $('seats').children) b.setAttribute('aria-pressed', String(Number(b.dataset.seat) === seat));
  $('grid-title').textContent = '时间轴 · ' + course.transcribe;
  if (gridStation !== station) {
    gridStation = station;
    $('pattern').dataset.size = course.size;
    $('pattern').replaceChildren(...Array.from({ length: course.size }, (_, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.step = i;
      if (station === 'son' && i === 7) b.dataset.barEnd = '';
      const n = document.createElement('span'), tag = document.createElement('small');
      n.textContent = station === 'son' ? (i % 2 ? '＋' : String(Math.floor(i % 8 / 2) + 1)) : i + 1;
      b.append(n, tag);
      b.addEventListener('click', () => toggle(i));
      return b;
    }));
  }
  for (const [i, b] of [...$('pattern').children].entries()) {
    const own = pattern.includes(i), ref = mark.includes(i);
    b.disabled = locked();
    b.tabIndex = i === cursor ? 0 : -1;
    b.dataset.guide = String(ref);
    b.setAttribute('aria-label', title(i) + (ref ? '，参考击点' : ''));
    b.setAttribute('aria-pressed', String(own));
    b.lastElementChild.textContent = ref ? '参考' : own ? '已写' : '·';
  }
  $('guide').setAttribute('aria-pressed', String(coached()));
  $('transfer').setAttribute('aria-pressed', String(!coached()));
  $('transfer').disabled = !progress[station].guided || (coached() && !next());
  $('next').hidden = !locked() || !next();
  $('reveal').hidden = !coached();
  $('reveal').setAttribute('aria-pressed', String(guide));
  $('reveal').textContent = guide ? '隐藏指导参考' : '显示指导参考';
  $('hear').textContent = active?.type === 'reference' ? '停止示例' : '听本轮示例';
  $('preview').textContent = active?.type === 'draft' ? '停止试听' : '试听我的版本';
  $('preview').disabled = !pattern.length;
  $('clear').disabled = locked() || !pattern.length;
  $('submit').disabled = locked() || !pattern.length || !(sampled || (coached() && guide));
  paint();
}

function change(nextStation, nextPhase, ix = 0) {
  if (nextPhase === 'transfer' && (!progress[nextStation].guided || !ix || progress[nextStation].transfer.has(ix))) return;
  if (station === nextStation && phase === nextPhase && version === ix) return;
  stop();
  station = nextStation; phase = nextPhase; version = ix; cursor = 0; seat = -1;
  pattern = []; guide = sampled = submitted = false;
  $('feedback').hidden = true;
  status(''); audioStatus('选择座位，听声部怎样衔接。');
  render();
}
function chooseSeat(i) {
  if (i === seat) return;
  stop();
  seat = i;
  audioStatus(i < 0 ? '下次播放为全奏。' : '下次播放只听选中的座位。');
  render();
}
function invalidate() {
  if (submitted) { submitted = false; $('feedback').hidden = true; }
}
function toggle(i) {
  if (locked()) return;
  if (active?.type === 'draft') stop('版本已修改，试听停止。');
  cursor = i;
  const selected = pattern.includes(i);
  pattern = selected ? pattern.filter((v) => v !== i) : [...pattern, i].sort((a, b) => a - b);
  invalidate();
  status((selected ? '已取消 ' : '已写入 ') + title(i) + ' 的击点。');
  render();
}
function submit() {
  if ($('submit').disabled) return;
  stop();
  submitted = true;
  const graded = reconstruct(sample().ticks, pattern);
  if (coached() && graded.passed) progress[station].guided = true;
  if (!coached()) progress[station].transfer.add(version);
  const group = station === 'bulgarian' ? groupingFromHits(lesson().size, pattern) : [];
  $('result-title').textContent = graded.passed ? '节奏重建正确' : '逐格核对';
  $('summary').textContent = sample().label + '。命中 ' + graded.hits.length + '/' + sample().ticks.length +
    '，漏标 ' + graded.missed.length + '，多标 ' + graded.extra.length + '。' +
    (group.length ? '你标出的组长为 ' + group.join('+') + '。' : '') +
    (graded.missed.length ? '漏标：' + graded.missed.map(title).join('、') + '。' : '') +
    (graded.extra.length ? '多标：' + graded.extra.map(title).join('、') + '。' : '') +
    (coached() && graded.passed ? '独立重建已解锁。' : !coached() && !next() ? '本站的两组独立听例已完成。' : '');
  $('feedback').hidden = false;
  status(locked() ? '本轮已提交。可重听核对，但不再改写。' : '指导版本可继续订正。');
  render();
  $('result-title').focus();
}

function clock() {
  const stamp = ctx.getOutputTimestamp?.(), now = performance.now();
  return stamp?.contextTime > 0 && stamp.performanceTime > 0 && Math.abs(now - stamp.performanceTime) < 1000 ?
    stamp.contextTime + (now - stamp.performanceTime) / 1000 : ctx.currentTime;
}
function voice(run, to, when, freq, type, duration, level, bend = 0) {
  const o = ctx.createOscillator(), a = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, when);
  if (bend) o.frequency.exponentialRampToValueAtTime(bend, when + Math.min(duration, .075));
  a.gain.setValueAtTime(.0001, when);
  a.gain.exponentialRampToValueAtTime(level, when + .006);
  a.gain.exponentialRampToValueAtTime(.0001, when + duration);
  o.connect(a).connect(to);
  o.start(when); o.stop(when + duration + .012);
  o.addEventListener('ended', () => { o.disconnect(); a.disconnect(); }, { once: true });
  run.sources.push(o);
}
function shake(run, to, when, accent) {
  if (!noise) {
    noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * .09), ctx.sampleRate);
    const samples = noise.getChannelData(0);
    let seed = 8673;
    for (let i = 0; i < samples.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; samples[i] = seed / 2147483648; }
  }
  const source = ctx.createBufferSource(), highpass = ctx.createBiquadFilter(), gain = ctx.createGain();
  source.buffer = noise;
  highpass.type = 'highpass'; highpass.frequency.value = 2250;
  gain.gain.setValueAtTime(accent ? .085 : .05, when); gain.gain.exponentialRampToValueAtTime(.0001, when + .062);
  source.connect(highpass).connect(gain).connect(to);
  source.start(when); source.stop(when + .073);
  source.addEventListener('ended', () => { source.disconnect(); highpass.disconnect(); gain.disconnect(); }, { once: true });
  run.sources.push(source);
}
function sound(run, event) {
  const when = run.start + event.when, to = run.buses[event.seat];
  const hz = 440 * 2 ** ((event.note - 69) / 12);
  if (station === 'son') {
    if (event.seat === 'target') {
      voice(run, to, when, 1580, 'sine', .085, .30, 1290);
      voice(run, to, when, 2350, 'sine', .039, .11);
    } else if (event.seat === 'bass') {
      voice(run, to, when, hz, 'triangle', .35, .22);
      voice(run, to, when, hz * 2, 'sine', .14, .095);
    } else shake(run, to, when, event.note === 0);
  } else if (event.seat === 'target') {
    voice(run, to, when, 290, 'triangle', .17, .32, 74);
    voice(run, to, when, 500, 'sine', .059, .135);
  } else if (event.seat === 'bass') {
    voice(run, to, when, hz, 'triangle', .19, .11);
    voice(run, to, when, hz * 3, 'sine', .11, .043);
  } else voice(run, to, when, 720, 'sine', .04, .065);
}
function stop(message) {
  generation++;
  cancelAnimationFrame(frame);
  if (active) {
    const { master, sources } = active;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0, ctx.currentTime, .008);
    for (const source of sources) try { source.stop(ctx.currentTime + .035); } catch { /* ended */ }
    setTimeout(() => master.disconnect(), 75);
  }
  active = undefined; step = -1; flashes = [];
  if (message) audioStatus(message);
  render();
}

async function play(type) {
  if (active?.type === type) { stop('已停止播放。'); return; }
  if ($('mute').checked) { audioStatus('排练台已静音。取消静音后再听。'); $('mute').focus(); return; }
  stop();
  const pending = ++generation;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio unavailable');
    ctx ??= new Audio({ latencyHint:'interactive' });
    if (ctx.state !== 'running') await ctx.resume();
    if (pending !== generation || $('mute').checked || document.hidden) return;
    if (ctx.state !== 'running') throw new Error('AudioContext not active');
    const master = ctx.createGain();
    master.gain.value = .58; master.connect(ctx.destination);
    const buses = Object.fromEntries(SEATS.map((id, i) => {
      if (typeof ctx.createStereoPanner !== 'function') return [id, master];
      const bus = ctx.createStereoPanner(); bus.pan.value = [-.32, 0, .32][i]; bus.connect(master);
      return [id, bus];
    }));
    const selectedSeats = seat < 0 ? SEATS : [SEATS[seat]];
    const plan = repeatedPlan(station, sample(), { draft: type === 'draft' ? pattern : null, seats: selectedSeats, cycles: 2 });
    const run = { type, start: ctx.currentTime + .16, master, buses, sources: [], plan, selectedSeats };
    active = run;
    for (const event of plan.events) sound(run, event);
    audioStatus(type === 'reference' ? '正在播放两轮示例。' : '正在试听你写入的版本。');
    render();
    function runFrame() {
      if (run !== active || pending !== generation) return;
      const elapsed = clock() - run.start;
      if (elapsed >= plan.duration) {
        if (type === 'reference' && selectedSeats.includes('target')) sampled = true;
        stop(type === 'reference' && !selectedSeats.includes('target') ? '已听到陪练声部。请切到全奏或 Ⅰ 号座，完整听目标声部后再核对。' : '播放完成。');
        return;
      }
      // Independent reference playback is neutral: no audio-derived playhead,
      // seat flash, pose, or target pulse until scoring. User preview is their own input.
      if (elapsed >= 0 && !reduce.matches && (coached() || type === 'draft')) {
        step = Math.floor(elapsed / sample().step) % lesson().size;
        flashes = [...new Set(plan.events.filter(({ when }) => elapsed >= when && elapsed - when < .095)
          .map(({ seat: name }) => SEATS.indexOf(name)))];
        paint();
      }
      frame = requestAnimationFrame(runFrame);
    }
    frame = requestAnimationFrame(runFrame);
  } catch {
    stop('未能播放声音。指导可查看参考点；独立重建须听完带目标声部的示例。');
  }
}

for (const b of stationButtons) b.addEventListener('click', () => change(b.dataset.station, 'guide'));
$('guide').addEventListener('click', () => change(station, 'guide'));
$('transfer').addEventListener('click', () => { if (coached()) change(station, 'transfer', next()); });
$('next').addEventListener('click', () => { if (locked()) change(station, 'transfer', next()); });
$('reveal').addEventListener('click', () => { if (coached()) { guide = !guide; render(); } });
$('hear').addEventListener('click', () => play('reference'));
$('preview').addEventListener('click', () => play('draft'));
$('clear').addEventListener('click', () => {
  if (locked()) return;
  if (active?.type === 'draft') stop();
  pattern = []; invalidate(); status('本轮击点已清空。'); render();
});
$('submit').addEventListener('click', submit);
$('mute').addEventListener('change', () => stop($('mute').checked ? '排练台已静音。' : '排练台声音已开启。'));
canvas.addEventListener('pointerup', (e) => {
  if (e.button !== 0) return;
  const hit = scene?.pick(e.clientX,e.clientY);
  if (hit?.seat != null) chooseSeat(hit.seat);
  else if (hit?.step != null) toggle(hit.step);
});
function gridKeys(e, onCanvas) {
  if (locked() || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    cursor = (cursor + (e.key === 'ArrowLeft' ? lesson().size - 1 : 1)) % lesson().size;
    render();
    if (!onCanvas) $('pattern').children[cursor].focus();
  } else if (onCanvas && (e.key === 'Enter' || e.key === ' ')) toggle(cursor);
  else return;
  e.preventDefault();
}
canvas.addEventListener('keydown', (e) => gridKeys(e,true));
$('pattern').addEventListener('keydown', (e) => gridKeys(e,false));
document.addEventListener('visibilitychange', () => { if (document.hidden && active) stop('离开页面后已停止播放。'); });
window.addEventListener('pagehide', () => { stop(); scene?.dispose(); });
window.addEventListener('pageshow', (e) => { if(e.persisted) { mount(); render(); } });
reduce.addEventListener?.('change', () => { if (reduce.matches) { flashes = []; step = -1; } paint(); });
if ($('mute').checked) audioStatus('排练台已沿用学院静音设置。可在此开启声音。');
render();
