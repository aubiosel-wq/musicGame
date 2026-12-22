import { INTERLUDE_CASES, INTERLUDE_SOURCES, INTERLUDE_TAIL_OPTIONS, gradeInterludeCue, interludeCell } from './jiuta-interlude-cue-model.js';

const stations = [
  { id: 'onset', key: 'lastOnset', label: '1 · 歌入点', short: '歌入', description: '为最后一段歌线标出起点。声音的位置和持续到哪里是两件事。', color: '#84e0d0' },
  { id: 'end', key: 'vocalEnd', label: '2 · 歌收点', short: '歌收', description: '移到最后一段歌线的右边界。右边界本身已不占用下一格。', color: '#fbdd9f' },
  { id: 'instrument', key: 'instrumentOnly', label: '3 · 器乐接场', short: '器乐', description: '找到收声后实际已有器乐活动的第一格。不要把之前的重叠或仍空着的格子当成接场。', color: '#ffc0a6' },
];

const tailText = {
  unknown: '未见后续，不能裁定',
  continues: '能确定器乐仍在继续',
  'vocal-return': '能确定歌在截段之后回来',
};
const empty = () => ({ lastOnset: null, vocalEnd: null, instrumentOnly: null, tail: '' });

export function projectJiutaCue(width, height, size) {
  const gap = 5;
  const columns = Math.min(size + 1, Math.max(1, Math.floor((width - 16 + gap) / (44 + gap))));
  const rows = Math.ceil((size + 1) / columns);
  const markWidth = Math.min(62, (width - 16 - (columns - 1) * gap) / columns);
  const x0 = (width - columns * markWidth - (columns - 1) * gap) / 2;
  const y0 = height - 10 - rows * 44 - (rows - 1) * gap;
  const marks = Array.from({ length: size + 1 }, (_, tick) => {
    const left = x0 + (tick % columns) * (markWidth + gap);
    const top = y0 + Math.floor(tick / columns) * (44 + gap);
    return { tick, left, top, width: markWidth, height: 44, x: left + markWidth / 2, y: top + 22 };
  });
  return { marks, stageFloor: y0 - 28 };
}

function stroke(ctx, a, b, color, weight = 1) {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.stroke();
}
function polygon(ctx, points, fill) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function label(ctx, value, x, y, color, size = 12, align = 'left') {
  ctx.font = `600 ${size}px system-ui,sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}
function block(ctx, point, start, end, depth, palette) {
  const frontA = point(start, depth - .085), frontB = point(end, depth - .085);
  const rearA = point(start, depth + .085), rearB = point(end, depth + .085);
  const lift = ([x, y]) => [x, y - (depth > .6 ? 8 : 12)];
  polygon(ctx, [frontA, frontB, lift(frontB), lift(frontA)], palette[0]);
  polygon(ctx, [frontB, rearB, lift(rearB), lift(frontB)], palette[1]);
  polygon(ctx, [lift(frontA), lift(frontB), lift(rearB), lift(rearA)], palette[2]);
}

function draw(ctx, width, height, model, draft, station) {
  const geometry = projectJiutaCue(width, height, model.size);
  const floor = geometry.stageFloor;
  const point = (tick, depth) => {
    const scale = 1 / (1 + depth * .45);
    return [width / 2 + (tick / model.size - .5) * (width - 42) * scale,
      38 + (floor - 38) * scale - 24 * depth];
  };
  const bed = ctx.createLinearGradient(0, 0, 0, height);
  bed.addColorStop(0, '#192945');
  bed.addColorStop(.58, '#0f2032');
  bed.addColorStop(1, '#101926');
  ctx.fillStyle = bed;
  ctx.fillRect(0, 0, width, height);
  label(ctx, width < 272 ? '接场桥' : '接场桥 / CUE BRIDGE', 14, 17, '#e8effc');
  label(ctx, '排练网格 · 非史料', width - 14, 17, '#b7c5d8', 11, 'right');

  polygon(ctx, [point(0, 0), point(model.size, 0), point(model.size, 1), point(0, 1)], '#273954');
  polygon(ctx, [point(model.cutoff, 0), point(model.size, 0), point(model.size, 1), point(model.cutoff, 1)], '#3d3244');
  for (let i = 0; i <= model.size; i++) {
    stroke(ctx, point(i, 0), point(i, 1), i === model.cutoff ? '#ffd3ae' : '#7690a8', i === model.cutoff ? 2 : 1);
  }
  for (let k = model.cutoff + .24; k < model.size; k += .32) {
    stroke(ctx, point(k, 0), point(Math.min(k + .55, model.size), 1), '#a38eac');
  }
  for (const depth of [0, .22, .69, 1]) {
    stroke(ctx, point(0, depth), point(model.size, depth), '#9bb5ce');
  }
  for (const note of model.instrument) block(ctx, point, note.start, note.end, .69, ['#7a6245', '#a07951', '#e2bc7f']);
  for (const note of model.voice) block(ctx, point, note.start, note.end, .22, ['#296462', '#3d8c83', '#86dac9']);
  const crop = point(model.cutoff, 1);
  label(ctx, '截段线', crop[0], crop[1] - 22, '#ffd3ae', 11, 'center');
  const cutoff = point(model.cutoff, 0);
  ctx.beginPath();
  ctx.arc(cutoff[0], cutoff[1], 4, 0, 2 * Math.PI);
  ctx.fillStyle = '#ffd3ae';
  ctx.fill();
  label(ctx, '近轨：歌线', 14, floor + 12, '#9ae5d4', 11);
  label(ctx, '远轨：器乐', width - 14, floor + 12, '#f7d7a5', 11, 'right');

  for (const [i, descriptor] of stations.entries()) {
    const tick = draft[descriptor.key];
    if (tick === null) continue;
    const [x, y] = point(tick, 0);
    const baseX = x + (i - 1) * 8;
    const baseY = y - 21 - i * 12;
    stroke(ctx, [x, y], [baseX, baseY], descriptor.color, 2);
    polygon(ctx, [[baseX, baseY], [baseX + 22, baseY - 3], [baseX + 22, baseY + 7], [baseX, baseY + 11]], descriptor.color);
    label(ctx, String(i + 1), baseX + 10, baseY + 5, '#18202a', 11, 'center');
  }
  for (const mark of geometry.marks) {
    const active = draft[station.key] === mark.tick;
    ctx.fillStyle = active ? station.color : mark.tick >= model.cutoff ? '#3d3244' : '#243a53';
    ctx.fillRect(mark.left, mark.top, mark.width, mark.height);
    ctx.strokeStyle = active ? '#faffff' : '#849fba';
    ctx.lineWidth = 1;
    ctx.strokeRect(mark.left + .5, mark.top + .5, mark.width - 1, mark.height - 1);
    label(ctx, String(mark.tick), mark.x, mark.y, active ? '#101927' : '#f8fbfd', 15, 'center');
  }
  return geometry;
}

function button(labelText, data) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = labelText;
  Object.assign(element.dataset, data);
  return element;
}

function spanSummary(spans) {
  return spans.map(span => `[${span.start}，${span.end})`).join('、');
}

function init(host, root) {
  host.innerHTML = `
    <h2 id="jiuta-cue-title">接场桥：最后一次开口，不是最后一格发声</h2>
    <p>把三面标旗挂到排练网格。先找歌线的入点和右边界，再找收声后器乐实际接场的位置。截段线后的斜纹不是休止，而是没有进一步材料。</p>
    <p class="jiuta-cue-scope">这是两道原创、静音的结构练习，不是《<span lang="ja">笹の露</span>》的乐谱、录音或段长。这里不判断实际唱法、听辨熟练度或传统演出的接法。</p>
    <div id="jiuta-cue-cases" class="jiuta-cue-row" role="group" aria-label="接场练习卷"></div>
    <div class="jiuta-cue-board">
      <div>
        <h3>舞台轨道</h3>
        <canvas id="jiuta-cue-canvas" aria-hidden="true"></canvas>
        <p id="jiuta-cue-fallback" hidden>立体预览不可用。下方来源网格和原生刻度可以完成同样的标记。</p>
        <p>近轨是歌线，远轨是器乐。点击场景下方的刻度，或按原生刻度按钮，可在选择的轨道工位放旗。</p>
        <dl id="jiuta-cue-score" class="jiuta-cue-score">
          <dt>歌线占格</dt><dd id="jiuta-cue-voice"></dd>
          <dt>器乐占格</dt><dd id="jiuta-cue-instrument"></dd>
          <dt>已见范围</dt><dd id="jiuta-cue-observed"></dd>
        </dl>
        <p>刻度从零起；<strong>[1，3)</strong> 只是记法示例，表示占 1、2 两格，在边界 3 处收束。</p>
      </div>
      <div class="jiuta-cue-desk">
        <h3>走到哪个工位放旗？</h3>
        <div id="jiuta-cue-stations" class="jiuta-cue-row" role="group" aria-label="排练工位"></div>
        <p id="jiuta-cue-station-note"></p>
        <div id="jiuta-cue-ticks" class="jiuta-cue-ticks" role="group" aria-label="选择放旗下的刻度"></div>
        <label for="jiuta-cue-tail">4 · 截段之后的档案裁定</label>
        <select id="jiuta-cue-tail"><option value="">选择证据能支持的范围</option></select>
        <p id="jiuta-cue-draft" role="status"></p>
        <div class="jiuta-cue-row">
          <button id="jiuta-cue-check" type="button" disabled>核对三面旗和裁定</button>
          <button id="jiuta-cue-reset" type="button">清空本卷</button>
        </div>
        <div id="jiuta-cue-feedback" role="status" hidden></div>
      </div>
    </div>
    <p class="jiuta-cue-sources" id="jiuta-cue-sources">查看机构对手事及《酒》节选的介绍（原站）：</p>`;
  const q = id => host.querySelector('#jiuta-cue-' + id);
  const canvas = q('canvas'), fallback = q('fallback'), ctx = canvas.getContext('2d');
  const caseButtons = q('cases'), stationButtons = q('stations'), tickButtons = q('ticks');
  const draftText = q('draft'), feedback = q('feedback'), tail = q('tail'), check = q('check');
  let active = INTERLUDE_CASES[0], station = stations[0], geometry = null;
  const states = new Map(INTERLUDE_CASES.map(model => [model.id, { draft: empty(), grade: null }]));
  const state = () => states.get(active.id);

  if (!ctx) {
    canvas.hidden = true;
    fallback.hidden = false;
  }
  for (const item of INTERLUDE_SOURCES) {
    if (q('sources').querySelector('a')) q('sources').append(' · ');
    const link = document.createElement('a');
    link.textContent = item.label;
    link.href = item.href;
    link.referrerPolicy = 'no-referrer';
    q('sources').append(link);
  }
  for (const value of INTERLUDE_TAIL_OPTIONS) tail.add(new Option(tailText[value], value));

  function paint() {
    if (!ctx || !root.open) return;
    const { width } = canvas.getBoundingClientRect();
    if (!width) return;
    const cols = Math.min(active.size + 1, Math.max(1, Math.floor((width - 11) / 49)));
    const height = 260 + (Math.ceil((active.size + 1) / cols) - 1) * 49;
    if (canvas.style.height !== height + 'px') canvas.style.height = height + 'px';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    geometry = draw(ctx, width, height, active, state().draft, station);
    canvas.dataset.state = active.id;
  }
  function redraw() {
    const { draft, grade } = state();
    for (const e of caseButtons.children) e.setAttribute('aria-pressed', String(e.dataset.jiutaCase === active.id));
    for (const e of stationButtons.children) e.setAttribute('aria-pressed', String(e.dataset.jiutaStation === station.id));
    for (const e of tickButtons.children) e.setAttribute('aria-pressed', String(Number(e.dataset.tick) === draft[station.key]));
    for (const key of Object.keys(draft)) draftText.dataset[key] = draft[key] ?? '';
    draftText.textContent = `本卷标旗：歌入 ${draft.lastOnset ?? '未标'}；歌收 ${draft.vocalEnd ?? '未标'}；器乐接场 ${draft.instrumentOnly ?? '未标'}。裁定：${tailText[draft.tail] ?? '未选择'}。`;
    q('station-note').textContent = station.description;
    if (tail.value !== draft.tail) tail.value = draft.tail;
    check.disabled = stations.some(({ key }) => draft[key] === null) || !draft.tail;
    delete feedback.dataset.passed;
    feedback.hidden = !grade;
    if (grade) {
      feedback.dataset.passed = String(grade.passed);
      const results = [
        [grade.checks.lastOnset, '歌线入点与最后一段歌线相合。', '歌线入点要重新看最后一段的左边界。'],
        [grade.checks.vocalEnd, '歌收落在最后一段的右边界。', '歌收不是最后一次开口，也不是最后一个仍有声的格子的左边线。'],
        [grade.checks.instrumentOnly, '接场落在歌收之后有器乐活动的第一格。', '从歌收右边界往后逐格看，跳过空格和之前的歌器重叠。'],
        [grade.checks.tail, '裁定没有越过截段线。', '截段没有证明之后一定继续或一定回歌。'],
      ];
      const list = document.createElement('ul');
      for (const [correct, yes, no] of results) {
        const li = document.createElement('li');
        li.textContent = (correct ? '相合：' : '复核：') + (correct ? yes : no);
        list.append(li);
      }
      const title = document.createElement('strong');
      title.textContent = grade.passed ? '这次接场对齐了' : '标旗留在原处，可逐项重排';
      feedback.replaceChildren(title, list);
    } else feedback.replaceChildren();
    paint();
  }
  function writeTick(tick) {
    if (!root.open || !Number.isInteger(tick) || tick < 0 || tick > active.size) return;
    state().draft[station.key] = tick;
    state().grade = null;
    redraw();
  }
  function rebuildTicks() {
    const marks = Array.from({ length: active.size + 1 }, (_, tick) => {
      const cell = tick < active.size ? interludeCell(active.id, tick) : { observed: false };
      const after = !cell.observed ? '右侧未见记载' : cell.voice && cell.instrument ? '右侧有歌和器乐'
        : cell.voice ? '右侧有歌' : cell.instrument ? '右侧有器乐' : '右侧格在本例无声';
      const e = button(String(tick), { tick });
      e.setAttribute('aria-label', `刻度 ${tick}，${after}`);
      e.addEventListener('click', () => writeTick(tick));
      return e;
    });
    tickButtons.replaceChildren(...marks);
    q('voice').textContent = spanSummary(active.voice);
    q('instrument').textContent = spanSummary(active.instrument);
    q('observed').textContent = `[0，${active.cutoff}) 已有题面证据；后续到刻度 ${active.size} 为未见，不能判作休止。`;
  }
  for (const model of INTERLUDE_CASES) {
    const e = button(model.label, { jiutaCase: model.id });
    e.addEventListener('click', () => {
      if (model === active) return;
      active = model;
      station = stations[0];
      rebuildTicks();
      redraw();
    });
    caseButtons.append(e);
  }
  for (const descriptor of stations) {
    const e = button(descriptor.label, { jiutaStation: descriptor.id });
    e.addEventListener('click', () => { station = descriptor; redraw(); });
    stationButtons.append(e);
  }
  tail.addEventListener('change', () => { state().draft.tail = tail.value; state().grade = null; redraw(); });
  q('reset').addEventListener('click', () => {
    state().draft = empty();
    state().grade = null;
    station = stations[0];
    redraw();
  });
  check.addEventListener('click', () => { state().grade = gradeInterludeCue(active.id, state().draft); redraw(); });
  canvas.addEventListener('click', event => {
    if (!geometry) return;
    const box = canvas.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
    const mark = geometry.marks.find(r => x >= r.left && x < r.left + r.width && y >= r.top && y < r.top + r.height);
    if (mark) writeTick(mark.tick);
  });
  root.addEventListener('toggle', () => root.open ? paint() : (geometry = null));
  if (globalThis.ResizeObserver) new ResizeObserver(() => paint()).observe(canvas);
  else window.addEventListener('resize', paint);

  rebuildTicks();
  redraw();
}

const room = globalThis.document?.querySelector('#m414');
const host = room?.querySelector('#jiuta-cue-host');
if (host) init(host, room);
