import { getStudy, emptyDraft, update, grade, auditionPlan } from './french-weak-e-model.js';
import { projectFrenchWeakE, hitFrenchWeakE, drawFrenchWeakE } from './french-weak-e-scene.js';
import { createFrenchWeakEAudio } from './french-weak-e-audio.js';

const make = (name, text) => Object.assign(document.createElement(name), { textContent: text });
const option = (value, text) => Object.assign(make('option', text), { value });
const targets = ['brume', 'ending'];
const value = flag => flag === null ? '' : flag ? 'yes' : 'no';
const flag = k => !k ? null : k === 'yes';
const count = f => f === null ? '未写' : f ? '计入' : '不计';
const duration = (a, b) => a + '–' + b + ' 毫秒';

export function mountFrenchWeakE(root, { back } = {}) {
  const $ = id => root.querySelector('#fwe-' + id), set = (id, text) => { $(id).textContent = text; };
  const modes = [...root.querySelectorAll('[data-fwe-study]')];
  const canvas = $('canvas'), score = $('score-text');
  const forced = matchMedia('(forced-colors: active)');
  let ctx = null, shape = null, study, draft, piano, target, open = false, active = false, clock = 0, serial = 0;
  let receipt = { bare: false, draft: false }, audio = createFrenchWeakEAudio(), keyIndex = -1;
  const status = str => set('status', str);
  const word = k => study.targets.find(t => t.id === k)?.word || '';
  const anchorName = k => {
    if (k === 'none') return '明确没有独立起音';
    const n = study.notes.find(t => t.id === k);
    return n ? '音 ' + n.id.slice(1) + ' · ' + n.atTick * study.tickMs + ' 毫秒' : '未写';
  };
  const useFallback = () => {
    const hadFocus = document.activeElement === canvas;
    shape = null;
    canvas.hidden = $('stage-keys').hidden = true;
    $('fallback').hidden = false;
    if (hadFocus) $('target').focus({ preventScroll: true });
  };
  const clearResult = () => {
    const r = $('result');
    r.hidden = true;
    r.replaceChildren();
    delete r.dataset.pass;
  };
  function stop(message = '') {
    serial++;
    active = false;
    if (clock) cancelAnimationFrame(clock);
    clock = 0;
    audio.stop();
    $('stop').disabled = true;
    set('clock', '时间轴未启动。');
    if (message) status(message);
  }
  function optionsForStudy() {
    $('target').replaceChildren(...study.targets.map(t => option(t.id, t.word)));
    $('anchor').replaceChildren(option('', '未写'), ...study.notes.map(n => option(n.id, anchorName(n.id))), option('none', '明确没有独立起音'));
    set('brief', study.title + ' · ' + study.meter + ' · 每格 ' + study.tickMs + ' 毫秒');
    set('text', study.text);
    score.replaceChildren(
      ...study.notes.map(n => make('li', anchorName(n.id) + ' · «' + n.lyric + '» · MIDI ' + n.midi + ' · ' +
         duration(n.atTick * study.tickMs, n.endTick * study.tickMs) + ' · ' +
         (n.syllabic === 'continue' ? '同音节换音高，不另起' : '谱上音节起点'))),
      ...piano.map(n => make('li', '钢琴 MIDI ' + n.midi + ' · ' + duration(n.startMs, n.endMs))),
    );
    for (const b of modes) b.setAttribute('aria-pressed', String(b.dataset.fweStudy === study.id));
  }
  function syncSelections() {
    $('target').value = target;
    $('verse').value = value(draft.verse[target]);
    $('anchor').value = draft.anchors[target] ?? '';
  }
  function paint() {
    if (!open || root.hidden) return;
    if (forced.matches) { useFallback(); return; }
    canvas.hidden = false;
    try { ctx ??= canvas.getContext('2d'); } catch { ctx = null; }
    if (!ctx) { useFallback(); return; }
    const w = canvas.clientWidth, h = canvas.clientHeight;
    shape = projectFrenchWeakE(w, h, study, { target });
    if (!shape?.available) { useFallback(); return; }
    $('fallback').hidden = true;
    $('stage-keys').hidden = false;
    canvas.tabIndex = 0;
    const scale = Math.min(2, devicePixelRatio || 1);
    const width = Math.round(w * scale), height = Math.round(h * scale);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    drawFrenchWeakE(ctx, shape, study, {
      draft, pendingAnchor: $('anchor').value, piano,
      markers: auditionPlan(study.id, draft, { scope: 'marks' }).events,
    });
  }
  function reflect() {
    $('write-verse').disabled = $('verse').value === value(draft.verse[target]);
    $('write-anchor').disabled = $('anchor').value === (draft.anchors[target] ?? '');
    $('revert').disabled = $('write-verse').disabled && $('write-anchor').disabled;
    const complete = targets.every(k => draft.verse[k] !== null && draft.anchors[k] !== null);
    $('check').disabled = !complete;
    $('written').replaceChildren(...targets.map(k => make('p',
      word(k) + '：诗律 ' + count(draft.verse[k]) + '；谱面 ' + anchorName(draft.anchors[k]) + '。')));
    set('receipts', '实际完整呈现：固定原谱 ' + (receipt.bare ? '已完成' : '未完成') + '；当前稿 ' +
      (receipt.draft ? '已完成' : '未完成') + '。呈现完成不代表实际听辨。');
    paint();
  }
  function load(id = 'guide') {
    stop();
    study = getStudy(id);
    draft = emptyDraft(id);
    piano = auditionPlan(id, draft, { scope: 'piano' }).events;
    target = targets[0];
    keyIndex = -1;
    receipt = { bare: false, draft: false };
    clearResult();
    optionsForStudy();
    syncSelections();
    status('请先读诗行，再核对谱面。');
    reflect();
  }
  function select(t) {
    if (!targets.includes(t) || target === t) return;
    target = t;
    syncSelections();
    status('编辑 ' + word(target) + '。');
    reflect();
  }
  function write(type) {
    const k = type === 'verse' ? 'verse' : 'anchor';
    if ($('write-' + k).disabled) return;
    const next = update(study.id, draft, { type, target, value: type === 'verse' ? flag($(k).value) : $(k).value || null });
    if (!next) return;
    stop();
    draft = next;
    if (type === 'anchor') receipt.draft = false;
    clearResult();
    status('已写入 ' + word(target) + ' 的' + (type === 'verse' ? '诗律判断。' : '谱面判断。'));
    reflect();
  }
  function showResult() {
    if ($('check').disabled) return;
    const r = grade(study.id, draft), box = $('result');
    const bit = k => r[k] ? '符合本例' : '请复核';
    box.replaceChildren(make('h4', r.passed ? '两项判断均符合本例' : '两个维度单独核对'),
      make('p', '诗律计数：' + bit('verse') + '。谱面起点：' + bit('score') + '。'),
      make('p', !r.verse ? '先看词尾处在句内还是诗行末，并检查后面是不是元音。' :
        !r.score ? '用文字读谱或单独播放固定音核；同音节换音高并不另起音节。' :
        '诗律不计入，不代表谱上一定没有单独写音。'));
    box.append(make('p', '这是书面与谱面的核对，不给出真实听辨或发音成绩。'));
    box.dataset.pass = String(r.passed);
    box.hidden = false;
    box.focus();
  }
  async function play(kind) {
    if (!open || root.hidden) return;
    const requested = $('scope').value;
    const scope = requested === 'mix' ? (kind === 'bare' ? 'score' : 'mix') : requested;
    const p = auditionPlan(study.id, kind === 'bare' ? emptyDraft(study.id) : draft, { scope });
    if (!p) return;
    stop();
    const k = serial;
    if ($('quiet').checked) {
      active = true;
      $('stop').disabled = false;
      set('clock', '0 毫秒 · 静音时序');
      status('仅看时序，不获得实际完整呈现凭据。');
      const start = performance.now();
      const tick = now => {
        if (serial !== k || !active) return;
        const elapsed = Math.max(0, now - start);
        if (elapsed >= p.durationMs) { stop('静音时序结束，不记试听。'); return; }
        const step = Math.floor(elapsed / study.tickMs) * study.tickMs;
        const label = step + ' 毫秒 · 静音时序';
        if ($('clock').textContent !== label) set('clock', label);
        clock = requestAnimationFrame(tick);
      };
      clock = requestAnimationFrame(tick);
      return;
    }
    if (!p.events.length) { status('这个范围没有可播放的事件，不记试听。'); return; }
    active = true;
    $('stop').disabled = false;
    set('clock', '使用实际音频时钟。');
    status('正在请求本地合成声。');
    try {
      const began = await audio.play(p, ({ completed }) => {
        if (serial !== k || !active) return;
        if (completed && requested === 'mix') receipt[kind] = true;
        stop(completed ? '完整呈现结束。' : '呈现中断，不记本轮试听。');
        reflect();
      });
      if (k !== serial) return;
      if (!began) { stop('没有开始呈现。'); return; }
      status('正在声响呈现。');
    } catch { if (k === serial) stop('本地音频不可用；仍可用文字与静音时序复核。'); }
  }
  $('target').addEventListener('change', e => select(e.target.value));
  for (const name of ['verse', 'anchor']) {
    $(name).addEventListener('change', reflect);
    $('write-' + name).addEventListener('click', () => write(name));
  }
  for (const b of modes) b.addEventListener('click', () => {
    if (study.id !== b.dataset.fweStudy) load(b.dataset.fweStudy);
  });
  $('revert').addEventListener('click', () => { syncSelections(); reflect(); status('未写入的选择已撤回。'); });
  $('check').addEventListener('click', showResult);
  $('back').addEventListener('click', () => back?.());
  $('play-bare').addEventListener('click', () => void play('bare'));
  $('play-draft').addEventListener('click', () => void play('draft'));
  $('stop').addEventListener('click', () => stop('已停止，不记本轮试听。'));
  $('scope').addEventListener('change', () => stop('呈现范围已更换。'));
  $('quiet').addEventListener('change', () => stop($('quiet').checked ? '仅看时序。' : '声音可主动开启。'));
  const pick = hit => {
    if (!hit) return;
    if (hit.kind === 'target') select(hit.value);
    else if (hit.kind === 'anchor') {
      $('anchor').value = hit.value;
      status('预选 ' + anchorName(hit.value) + '，未写入。');
      reflect();
    }
  };
  canvas.addEventListener('click', event => {
    if (!open || !shape?.available) return;
    const r = canvas.getBoundingClientRect();
    pick(hitFrenchWeakE(shape, (event.clientX - r.left) * shape.w / r.width, (event.clientY - r.top) * shape.h / r.height));
  });
  canvas.addEventListener('keydown', e => {
    const options = shape?.targets || [];
    if (!options.length || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    const d = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 })[e.key];
    if (d) {
      e.preventDefault();
      keyIndex = keyIndex < 0 ? (d > 0 ? 0 : options.length - 1) : (keyIndex + d + options.length) % options.length;
      const h = options[keyIndex];
      status('键盘候选 ' + (h.kind === 'target' ? word(h.value) : anchorName(h.value)) + '，回车仅预选。');
    } else if (e.key === 'Enter' && keyIndex >= 0) {
      e.preventDefault();
      pick(options[keyIndex]);
    }
  });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && active) { e.preventDefault(); stop('已停止。'); } });
  const stillVisible = () => { if (document.hidden && open) stop('离开可见页面期间已停止。'); };
  document.addEventListener('visibilitychange', stillVisible);
  forced.addEventListener?.('change', paint);
  if (typeof ResizeObserver === 'function') new ResizeObserver(paint).observe(canvas.parentElement);
  else window.addEventListener('resize', paint);
  load();
  return {
    show({ inheritQuiet = false } = {}) { root.hidden = false; open = true; if (inheritQuiet) $('quiet').checked = true; reflect(); $('transport').focus(); },
    hide() { open = false; stop(); root.hidden = true; },
    resetVisit() { load(); $('quiet').checked = false; $('scope').value = 'mix'; },
  };
}
