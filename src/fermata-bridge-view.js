import { CASES, gradeFermata, makeFermataPlan, renderFermataPcm } from './fermata-bridge-model.js';

const STATIONS = Object.freeze([
  Object.freeze({ id: 'cut', n: '01', label: '截音台', mark: '截音', icon: '■',
    help: '把旧段释放的位置交给乐团：此格线起，旧音不再持续。' }),
  Object.freeze({ id: 'prep', n: '02', label: '静默预备桥', mark: '无声预备', icon: '◇',
    help: '在静默中向下一段发出手势。画的是预备起点，不加音符、拍击或点击声。' }),
  Object.freeze({ id: 'entry', n: '03', label: '再入台', mark: '新起奏', icon: '▶',
    help: '把下一声的起点写入总谱，留出到它之前的完整静默。' }),
]);
const blankDraft = () => ({ cut: null, prep: null, entry: null });
const pitchNames = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const nameOf = n => pitchNames[n % 12] + (Math.floor(n / 12) - 1);

export function mountFermataBridge(root, { noCanvas = false, beforePreview } = {}) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const forced = win.matchMedia?.('(forced-colors: active)');
  const reduced = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const Audio = win.AudioContext || win.webkitAudioContext;
  const staticStations = STATIONS.map(({ id,n,label,icon }) =>
    `<button type="button" data-fb-station="${id}" aria-pressed="false">
      <span class="fb-cuboid" aria-hidden="true"><span class="fb-object">${icon}</span></span>
      <span class="fb-station-label"><small aria-hidden="true">${n} /</small> ${label}</span>
    </button>`).join('');
  const staticMarks = STATIONS.map(({ id,icon,mark }) =>
    `<div><dt><span aria-hidden="true">${icon}</span> ${mark}</dt><dd><output data-fb-mark="${id}" data-fb-value="">未写入</output></dd></div>`).join('');
  root.innerHTML = `
    <header class="fb-header">
      <div><p class="fb-eyebrow">CONDUCTOR'S PODIUM / RE-ENTRY WORKSHOP</p>
        <h2 data-fb-title>延长号接棒台</h2></div>
      <span class="fb-ticket">两份原创排练工单</span>
      <p class="fb-intro">在两段乐声之间有意留白。走过截音、无声预备和新起奏三座台，把三条线写入自己的排练稿。</p>
      <div class="fb-actions" role="group" aria-label="选择延长号工单">
        <button type="button" data-fb-case="guide">01 短息接棒</button>
        <button type="button" data-fb-case="transfer">02 深息转场</button>
      </div>
    </header>
    <div class="fb-columns">
      <section class="fb-panel fb-plan" aria-labelledby="fb-score-title">
        <p class="fb-eyebrow">01 / BRIEF &amp; STATIONS</p>
        <h3 id="fb-score-title">排练约定</h3>
        <p class="fb-notepitches" data-fb-score></p>
        <p data-fb-brief></p>
        <p class="fb-muted">这两案约定明确的停顿与再入。不是所有延长号都要截音、等同样久或使用同一种手势。</p>
        <div class="fb-gallery" role="group" aria-label="三座指挥工作台">${staticStations}</div>
        <p class="fb-station-help" data-fb-station-help></p>
      </section>
      <section class="fb-panel fb-desk" aria-labelledby="fb-grid-title">
        <p class="fb-eyebrow">02 / STAGE TIMELINE &amp; WRITE</p>
        <h3 id="fb-grid-title">选择格线，再写入</h3>
        <p class="fb-muted">从格线 0 开始。格线 3 指第三格结束的位置。先点工作台、再点一条格线，此时还未写入。</p>
        <div class="fb-boundary" aria-hidden="true"><b>0 · 起点</b><span>时间 →</span><b data-fb-end></b></div>
        <div class="fb-slots" data-fb-slots role="group" aria-label="排练时间格线"></div>
        <div class="fb-actions fb-writing">
          <button type="button" data-fb-write class="fb-accent" disabled>写入选中的格线</button>
          <button type="button" data-fb-reset>清空重写</button>
        </div>
        <p class="fb-write-state" data-fb-candidate role="status"></p>
        <dl class="fb-marks">${staticMarks}</dl>
        <div class="fb-event-reader">
          <h4>草稿事件读谱</h4><p data-fb-events></p>
        </div>
      </section>
    </div>
    <section class="fb-panel fb-review" aria-labelledby="fb-review-title">
      <p class="fb-eyebrow">03 / AUDITION &amp; REVIEW</p>
      <h3 id="fb-review-title">试奏自己的草稿</h3>
      <p class="fb-muted">只在你要求时合成播放。预备手势不会发声，所以相同的听感也可能对应不同的预备格线。复核比较书面安排，不比较演奏或听辨水平。</p>
      <div class="fb-actions" role="group" aria-label="试听与读谱">
        <button type="button" data-fb-reading aria-pressed="false">只读事件</button>
        <button type="button" data-fb-preview disabled>试听草稿</button>
        <button type="button" data-fb-stop disabled>停止试听</button>
      </div>
      <p class="fb-audio-state" data-fb-audio-state data-fb-playback="idle" role="status"></p>
      <div class="fb-verify">
        <button type="button" class="fb-accent" data-fb-submit disabled>复核三条格线</button>
        <div data-fb-result data-fb-state="idle" class="fb-result">
          <p data-fb-summary role="status">还没有提交复核。</p>
          <ul data-fb-checks hidden></ul>
        </div>
      </div>
      <p class="fb-foot">仅模拟停声、静默和新起点；不保存草稿，不录音，不衡量真实指挥技法或设备延迟。</p>
    </section>`;
  const q = selector => root.querySelector(selector);
  const caseButtons = [...root.querySelectorAll('[data-fb-case]')];
  const stationButtons = [...root.querySelectorAll('[data-fb-station]')];
  const slots = q('[data-fb-slots]'), write = q('[data-fb-write]'), submit = q('[data-fb-submit]');
  const audioState = q('[data-fb-audio-state]'), preview = q('[data-fb-preview]'), stop = q('[data-fb-stop]'), reading = q('[data-fb-reading]');
  const result = q('[data-fb-result]'), summary = q('[data-fb-summary]'), checks = q('[data-fb-checks]');
  const markNodes = new Map([...root.querySelectorAll('[data-fb-mark]')].map(node => [node.dataset.fbMark, node]));
  const listeners = new win.AbortController();
  const listen = (target, type, handler) => target.addEventListener(type, handler, {signal: listeners.signal});
  let current, field, candidate, draft, readerOnly = noCanvas || !!forced?.matches || !Audio;
  let active = null, disposed = false, animation = 0, playedSlot = -1, slotButtons = [];
  const trusted = e => e.isTrusted && !disposed && !doc.hidden && root.isConnected && !!root.getClientRects().length;
  const allWritten = () => STATIONS.every(({ id }) => draft[id] !== null);
  const auditionPlan = () => makeFermataPlan(current.id, draft);

  function layout() {
    root.dataset.fbMode = noCanvas || forced?.matches ? 'flat' : 'spatial';
  }
  function updateTransport() {
    root.dataset.fbPlanMode = readerOnly ? 'event-reading' : 'audio';
    reading.setAttribute('aria-pressed', String(readerOnly));
    reading.disabled = !Audio;
    preview.disabled = readerOnly || !Audio || !!active || !auditionPlan();
    stop.disabled = !active;
  }
  function audioMessage(state, message) {
    audioState.dataset.fbPlayback = state;
    audioState.textContent = message;
  }
  function erasePlayhead() {
    if (animation) win.cancelAnimationFrame(animation);
    animation = 0;
    for (const button of slotButtons) delete button.dataset.fbPlayhead;
    playedSlot = -1;
  }
  function releaseSession(session) {
    if (session.source) {
      if (session.onEnded) session.source.removeEventListener('ended', session.onEnded);
      try { session.source.stop(); } catch {}
      try { session.source.disconnect(); } catch {}
    }
    try {
      if (session.context && session.context.state !== 'closed') void session.context.close().catch(() => {});
    } catch {}
  }
  function cancelPreview(message = '已停止试听。') {
    const session = active;
    active = null;
    erasePlayhead();
    if (session) releaseSession(session);
    if (session) audioMessage('stopped', message);
    if (!disposed) updateTransport();
  }
  function clearReview(message = '还没有提交复核。') {
    result.dataset.fbState = 'idle';
    checks.replaceChildren();
    checks.hidden = true;
    summary.textContent = message;
  }
  function paintDraft() {
    const stage = STATIONS.find(station => station.id === field);
    for (const button of stationButtons) button.setAttribute('aria-pressed', String(button.dataset.fbStation === field));
    q('[data-fb-station-help]').textContent = stage.help;
    for (const {id} of STATIONS) {
      const value = draft[id], output = markNodes.get(id);
      output.dataset.fbValue = value === null ? '' : String(value);
      output.textContent = value === null ? '未写入' : `格线 ${value}`;
    }
    const plan = auditionPlan();
    for (const button of slotButtons) {
      const number = Number(button.dataset.fbSlot);
      const on = STATIONS.filter(({ id }) => draft[id] === number);
      const label = on.map(({mark}) => mark).join('、');
      button.setAttribute('aria-pressed', String(candidate === number));
      button.setAttribute('aria-label', `格线 ${number}${label ? '，已写 ' + label : ''}`);
      button.lastElementChild.textContent = on.map(({icon}) => icon).join(' ');
      button.dataset.fbSpan = plan ? number <= draft.cut ? 'hold' : number <= draft.entry ? 'silence' : 'entry' : '';
    }
    write.disabled = candidate === null;
    submit.disabled = !allWritten();
    q('[data-fb-events]').textContent = plan
      ? `从 0 到 ${draft.cut}：旧音 ${nameOf(current.pitches[0])}。从 ${draft.cut} 到 ${draft.entry}：无声，格线 ${draft.prep} 处作预备。格线 ${draft.entry}：${nameOf(current.pitches[1])} 新起奏。`
      : allWritten() ? '三条线不是「截音 → 静默里预备 → 新起奏」的严格次序，不能试听。可以复核草稿或重新写入。'
        : '写齐三条格线后，这里会读出自己的安排。';
    updateTransport();
  }
  function announceCandidate(after = '') {
    const label = STATIONS.find(station => station.id === field).mark;
    q('[data-fb-candidate]').textContent = after || (candidate === null
      ? `当前工作台：${label}。选一条格线。`
      : `候选：${label} · 格线 ${candidate}。尚未写入。`);
  }
  function setupCase(id) {
    cancelPreview('换工单，试听已停止。');
    current = CASES.find(item => item.id === id);
    field = 'cut'; candidate = null; draft = blankDraft();
    caseButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.fbCase === id)));
    q('[data-fb-brief]').textContent = current.brief;
    q('[data-fb-score]').textContent = `${current.label} ｜ ${current.pitches.map(nameOf).join(' → ')}`;
    q('[data-fb-end]').textContent = `${current.end} · 终点`;
    slotButtons = Array.from({length: current.end-1}, (_, i) => {
      const button = doc.createElement('button'), number = i+1;
      button.type = 'button'; button.dataset.fbSlot = String(number);
      const index = doc.createElement('span'), indicators = doc.createElement('span');
      index.textContent = String(number);
      indicators.className = 'fb-slot-icons'; indicators.setAttribute('aria-hidden', 'true');
      button.append(index, indicators);
      return button;
    });
    slots.replaceChildren(...slotButtons);
    clearReview(); paintDraft(); announceCandidate();
    if (audioState.dataset.fbPlayback !== 'stopped') audioMessage('idle', readerOnly ? '当前只读事件，不播放声音。' : '没有声音在播放。');
  }
  function observeFrame(session) {
    if (active !== session || reduced?.matches) return;
    const elapsed = session.context.currentTime - session.when;
    const boundary = Math.max(0, Math.min(current.end - 1, Math.floor(elapsed * session.plan.rate / current.slotFrames)));
    if (playedSlot !== boundary) {
      if (slotButtons[playedSlot - 1]) delete slotButtons[playedSlot - 1].dataset.fbPlayhead;
      if (slotButtons[boundary - 1]) slotButtons[boundary - 1].dataset.fbPlayhead = 'true';
      playedSlot = boundary;
    }
    animation = win.requestAnimationFrame(() => observeFrame(session));
  }
  async function play() {
    const plan = auditionPlan();
    if (active || readerOnly || !Audio || !plan) return;
    const session = { plan, context: null, source: null, when: 0 };
    active = session;
    audioMessage('pending', '正在打开草稿试听…'); updateTransport();
    try {
      if (beforePreview?.() === false) throw Error('transport busy');
      if (active !== session) return;
      const context = session.context = new Audio({sampleRate: plan.rate, latencyHint: 'interactive'});
      if (context.state !== 'running') await context.resume();
      if (active !== session || disposed || doc.hidden || !root.isConnected || !root.getClientRects().length) {
        if (active === session) cancelPreview();
        return;
      }
      if (context.state !== 'running') throw Error('audio unavailable');
      const samples = renderFermataPcm(plan);
      if (!samples || samples.length !== plan.frames) throw Error('invalid audition plan');
      const buffer = context.createBuffer(1, plan.frames, plan.rate);
      buffer.copyToChannel(samples, 0);
      const source = session.source = context.createBufferSource();
      source.buffer = buffer; source.connect(context.destination);
      session.onEnded = e => {
        if (active !== session || !e.isTrusted) return;
        active = null; erasePlayhead(); releaseSession(session);
        audioMessage('ended', '草稿试听结束，没有改变复核状态。');
        updateTransport();
      };
      source.addEventListener('ended', session.onEnded);
      session.when = context.currentTime + 0.04;
      source.start(session.when);
      audioMessage('playing', '正在试听草稿，预备格线保持无声。');
      observeFrame(session);
    } catch {
      if (active !== session) return;
      active = null; erasePlayhead(); releaseSession(session);
      audioMessage('unavailable', '当前无法发声。可检查草稿事件，不影响书面复核。');
      updateTransport();
    }
  }
  for (const button of caseButtons) listen(button, 'click', e => {
    if (trusted(e) && button.dataset.fbCase !== current.id) setupCase(button.dataset.fbCase);
  });
  for (const button of stationButtons) listen(button, 'click', e => {
    if (!trusted(e) || field === button.dataset.fbStation) return;
    field = button.dataset.fbStation; candidate = null; paintDraft(); announceCandidate();
  });
  listen(slots, 'click', e => {
    if (!trusted(e)) return;
    const button = e.target.closest('[data-fb-slot]');
    if (!button || button.parentNode !== slots || !slotButtons.includes(button)) return;
    candidate = Number(button.dataset.fbSlot); paintDraft(); announceCandidate();
  });
  listen(write, 'click', e => {
    if (!trusted(e) || candidate === null) return;
    const changed = draft[field] !== candidate;
    if (changed) {
      cancelPreview('改写草稿，旧试听已停止。');
      draft = {...draft, [field]:candidate};
      clearReview('草稿已改动，请复核新安排。');
    }
    announceCandidate(`已写入${STATIONS.find(station => station.id === field).mark} · 格线 ${candidate}。`);
    candidate = null; paintDraft();
  });
  listen(q('[data-fb-reset]'), 'click', e => {
    if (trusted(e)) setupCase(current.id);
  });
  listen(reading, 'click', e => {
    if (!trusted(e) || !Audio) return;
    readerOnly = !readerOnly;
    cancelPreview();
    audioMessage('idle', readerOnly ? '只读事件：没有声音。' : '可手动试听，不会自动播放。');
    updateTransport();
  });
  listen(preview, 'click', e => { if (trusted(e)) void play(); });
  listen(stop, 'click', e => { if (trusted(e)) cancelPreview(); });
  listen(submit, 'click', e => {
    if (!trusted(e) || !allWritten()) return;
    const graded = gradeFermata(current.id, draft);
    result.dataset.fbState = graded.pass ? 'pass' : 'retry';
    summary.textContent = graded.pass
      ? '复核通过。截音、静默中的预备和新起奏分别吻合。'
      : '复核待修订。试听可能恰好一样，仍需核对每条格线。';
    checks.replaceChildren(...STATIONS.map(({id,mark}) => {
      const row = doc.createElement('li'); row.dataset.fbCheck = id; row.dataset.fbOk = String(graded.checks[id]);
      row.textContent = `${mark}：${graded.checks[id] ? '符合' : '需调整'}`; return row;
    }));
    checks.hidden = false;
  });
  listen(doc, 'visibilitychange', () => { if (doc.hidden) cancelPreview('离开时已停止试听。'); });
  listen(win, 'pagehide', () => cancelPreview('离开时已停止试听。'));
  if (forced?.addEventListener) listen(forced, 'change', () => {
    layout();
    if (forced.matches && !readerOnly) {
      readerOnly = true; cancelPreview(); audioMessage('idle', '强制色彩模式当前只读事件。'); updateTransport();
    }
  });
  if (reduced?.addEventListener) listen(reduced, 'change', () => { if (reduced.matches) erasePlayhead(); });
  layout();
  // The initial markup has no listeners on the legacy conducting room, and no
  // Web Audio context is acquired until a trusted preview of a complete draft.
  current = CASES[0]; draft = blankDraft();
  setupCase(current.id);
  const dispose = () => {
    if (disposed) return;
    disposed = true; cancelPreview(); listeners.abort();
    root.replaceChildren();
    delete root.dataset.fbMode; delete root.dataset.fbPlanMode;
  };
  dispose.stopPreview = () => cancelPreview('切换到原指挥台，试听已停止。');
  return dispose;
}
