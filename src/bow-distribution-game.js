import {
  BOW_DISTRIBUTION_CASES, emptyBowDistributionDraft, gradeBowDistribution,
} from './bow-distribution-model.js';

const durationSum = durations => durations.reduce((total, d) => total + d, 0);
const jointLabels = { first: '第一交接点', second: '第二交接点' };
const directions = { 'toward-tip': '由弓根往弓尖', 'toward-frog': '由弓尖往弓根' };

function railLayout(width, railMax) {
  const gap = 5;
  const columns = Math.min(railMax + 1, Math.max(1, Math.floor((width - 16 + gap) / (44 + gap))));
  const rows = Math.ceil((railMax + 1) / columns);
  const hitWidth = Math.min(62, (width - 16 - (columns - 1) * gap) / columns);
  return { gap, columns, rows, hitWidth };
}

// Shared projection for display and hit testing. The spatial deck uses bow
// position along x and score time receding in z, not loudness or pressure.
export function projectBowDistribution(width, height, railMax = 24) {
  const { gap, columns, rows, hitWidth } = railLayout(width, railMax);
  const left = (width - columns * hitWidth - (columns - 1) * gap) / 2;
  const top = height - 10 - rows * 44 - (rows - 1) * gap;
  const marks = Array.from({ length: railMax + 1 }, (_, position) => {
    const x0 = left + (position % columns) * (hitWidth + gap);
    const y0 = top + Math.floor(position / columns) * (44 + gap);
    return { position, left: x0, top: y0, width: hitWidth, height: 44, x: x0 + hitWidth / 2, y: y0 + 22 };
  });
  return { marks, floor: top - 27 };
}

function polygon(ctx, vertices, color) {
  ctx.beginPath();
  vertices.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, a, b, color, weight = 1) {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.stroke();
}

function label(ctx, value, x, y, color, size = 12, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `650 ${size}px system-ui,sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

function renderDeck(ctx, width, height, model, draft, active, grade) {
  const geometry = projectBowDistribution(width, height, model.railMax);
  const floor = geometry.floor;
  const point = (position, depth, lift = 0) => {
    const scale = 1 / (1 + .66 * depth);
    return [
      width / 2 + (position / model.railMax - .5) * (width - 38) * scale,
      40 + (floor - 40) * scale - 56 * depth - lift * scale,
    ];
  };
  const light = ctx.createLinearGradient(0, 0, 0, height);
  light.addColorStop(0, '#26344c');
  light.addColorStop(.53, '#1c2b41');
  light.addColorStop(1, '#232737');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);
  label(ctx, width < 270 ? '弓位 × 时间' : '弓位 × 时间 / BOW TRACK', 12, 16, '#fff1d7');
  label(ctx, '静音 · 规划', width - 12, 16, '#bfcede', 11, 'right');

  const strip = (lo, hi, color) =>
    polygon(ctx, [point(lo, 0), point(hi, 0), point(hi, 1), point(lo, 1)], color);
  strip(0, model.railMax, '#3f5069');
  const towardTip = model.direction === 'toward-tip';
  strip(towardTip ? model.end : 0, towardTip ? model.railMax : model.end, '#5b4255');

  for (let position = 0; position <= model.railMax; position += 4) {
    line(ctx, point(position, 0), point(position, 1), '#7d91a8');
  }
  const times = [0, model.durations[0], model.durations[0] + model.durations[1], durationSum(model.durations)];
  const depths = times.map(t => 1 - t / times.at(-1));
  for (let i = 0; i < depths.length; i++) {
    const depth = depths[i];
    const selected = (i === 1 && active === 'first') || (i === 2 && active === 'second');
    line(ctx, point(0, depth), point(model.railMax, depth), selected ? '#ffe1ab' : '#a2b0bf', selected ? 1.8 : 1);
    if (i !== 0 && i !== depths.length - 1) {
      const [x, y] = point(0, depth);
      label(ctx, i === 1 ? '①' : '②', x - 6, y, selected ? '#ffe1ab' : '#d1dce7', 11, 'right');
    }
  }

  // A reference through both endpoints would disclose the ideal solution.
  // Draw only the segments the player has actually specified.
  const positions = [model.start, draft.first, draft.second, model.end];
  const colors = ['#9fe1d2', '#fad497', '#edb6bb'];
  for (let i = 0; i < positions.length - 1; i++) {
    if (positions[i] === null || positions[i + 1] === null) continue;
    line(ctx, point(positions[i], depths[i], 9), point(positions[i + 1], depths[i + 1], 9),
      grade && !grade.checks.order ? '#f6a89e' : colors[i], 3);
  }

  const markerTexts = ['起', '1', '2', '止'];
  for (const [i, position] of positions.entries()) {
    if (position === null) continue;
    const vertex = point(position, depths[i]);
    const [x, y] = point(position, depths[i], 24);
    const color = i === 1 ? colors[0] : i === 2 ? colors[1] : '#f0e6cf';
    line(ctx, vertex, [x, y], color, 1.7);
    polygon(ctx, [[x, y], [x + 20, y - 2], [x + 20, y + 11], [x, y + 10]], color);
    label(ctx, markerTexts[i], x + 10, y + 4, '#203044', 10, 'center');
  }
  label(ctx, '弓根 0', 12, floor + 14, '#dce6ef', 11);
  label(ctx, '弓尖 ' + model.railMax, width - 12, floor + 14, '#dce6ef', 11, 'right');
  for (const mark of geometry.marks) {
    const picked = draft[active] === mark.position;
    const other = draft[active === 'first' ? 'second' : 'first'] === mark.position;
    ctx.fillStyle = picked ? '#ffe1b2' : other ? '#47566c' : '#33445b';
    ctx.fillRect(mark.left, mark.top, mark.width, mark.height);
    ctx.lineWidth = picked ? 2 : 1;
    ctx.strokeStyle = picked ? '#fff4dc' : '#879fb7';
    ctx.strokeRect(mark.left + .5, mark.top + .5, mark.width - 1, mark.height - 1);
    label(ctx, String(mark.position), mark.x, mark.y, picked ? '#25364b' : '#eaf1f9', 13, 'center');
  }
  return geometry;
}

function setup(root, host) {
  host.innerHTML = `
    <p class="bd-kicker">弓段轨台 · 走距与时值</p>
    <h2 id="bd-title">同样长的弓路，为什么分得不一样？</h2>
    <p class="bd-intro">三个音写在同一连续弓段内。起止弓位已定，请把两枚交接旗放在线上，让每一段的弓位走距与它的时值成比例。短音不必拿走和长音同样多的弓。</p>
    <p class="bd-scope">这是原创、静音的匀速模型。0 到 24 是示意刻度，不是厘米。真实演奏不必匀速；这里不评估手臂动作、压力、音色或演奏技巧。</p>
    <div class="bd-actions" role="group" aria-label="选择分弓工单">
      <button id="bd-case-guide" type="button">01 · 导练</button>
      <button id="bd-case-transfer" type="button">02 · 独立换谱</button>
    </div>
    <div class="bd-workspace">
      <section class="bd-panel" aria-labelledby="bd-deck-title">
        <h3 id="bd-deck-title">分弓轨面</h3>
        <p id="bd-brief"></p>
        <ol id="bd-notes" class="bd-notes" aria-label="三音时值"></ol>
        <figure class="bd-figure">
          <canvas id="bd-canvas" aria-hidden="true"></canvas>
          <figcaption id="bd-fallback" hidden>画布不可用。仍可依据时值、起止弓位和原生刻度完成全部练习。</figcaption>
        </figure>
        <p class="bd-legend">远处是起音，向前走至止音。横向是弓位，深色端区是本次计划留下的余弓。点击画布下方刻度或原生刻度，可落下当前旗。</p>
      </section>
      <section class="bd-panel" aria-labelledby="bd-controls-title">
        <h3 id="bd-controls-title">将两枚旗插到弓路</h3>
        <div class="bd-actions" role="group" aria-label="选择交接旗">
          <button id="bd-joint-one" type="button" aria-pressed="true">1 · 第一交接点</button>
          <button id="bd-joint-two" type="button" aria-pressed="false">2 · 第二交接点</button>
        </div>
        <div class="bd-rail" id="bd-rail" role="group" aria-label="弓位刻度；方向键移动，回车或空格落旗"></div>
        <p id="bd-draft" class="bd-draft" role="status"></p>
        <div class="bd-actions">
          <button id="bd-check" class="bd-primary" type="button" disabled>核对弓路</button>
          <button id="bd-reset" type="button">清除本卷</button>
        </div>
        <section id="bd-feedback" role="status" class="bd-feedback" hidden></section>
      </section>
    </div>`;
  const node = id => host.querySelector('#bd-' + id);
  const canvas = node('canvas'), rail = node('rail');
  const cases = Object.fromEntries(BOW_DISTRIBUTION_CASES.map(model => [
    model.id, { model, draft: emptyBowDistributionDraft(), grade: null, roving: model.start },
  ]));
  let caseId = 'guide', station = 'first', geometry = null, ctx = null;
  let positioned = [];
  try { ctx = canvas.getContext('2d'); } catch { /* actual unsupported platform */ }
  canvas.dataset.renderer = ctx ? 'canvas' : 'native';
  canvas.hidden = !ctx;
  node('fallback').hidden = !!ctx;

  function paint() {
    if (!ctx || !root.open) { geometry = null; return; }
    const { model, draft, grade } = cases[caseId];
    const { width } = canvas.getBoundingClientRect();
    if (!width) { geometry = null; return; }
    const height = Math.max(310, 174 + railLayout(width, model.railMax).rows * 49);
    if (canvas.style.height !== height + 'px') canvas.style.height = height + 'px';
    const measured = canvas.getBoundingClientRect();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(measured.width * ratio), h = Math.round(measured.height * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(w / measured.width, 0, 0, h / measured.height, 0, 0);
    geometry = renderDeck(ctx, measured.width, measured.height, model, draft, station, grade);
  }

  function choose(position) {
    const task = cases[caseId];
    if (!root.open || !Number.isInteger(position) || position < 0 || position > task.model.railMax) return;
    if (task.draft[station] !== position) {
      task.draft[station] = position;
      task.grade = null;
    }
    task.roving = position;
    render();
  }

  function buildRail() {
    const task = cases[caseId];
    positioned = Array.from({ length: task.model.railMax + 1 }, (_, position) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.bdPosition = String(position);
      b.textContent = String(position);
      b.setAttribute('aria-label', '弓位 ' + position);
      b.addEventListener('click', () => choose(position));
      b.addEventListener('keydown', e => {
        const steps = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? task.model.railMax
          : (e.key in steps ? Math.min(task.model.railMax, Math.max(0, position + steps[e.key])) : null);
        if (next === null) return;
        e.preventDefault();
        task.roving = next;
        renderRail();
        positioned[next].focus();
      });
      return b;
    });
    rail.replaceChildren(...positioned);
  }

  function renderRail() {
    const { draft, roving } = cases[caseId];
    for (const [position, element] of positioned.entries()) {
      element.tabIndex = position === roving ? 0 : -1;
      element.setAttribute('aria-pressed', String(draft[station] === position));
    }
  }

  function render() {
    const { model, draft, grade } = cases[caseId];
    for (const id of Object.keys(cases)) node('case-' + id).setAttribute('aria-pressed', String(caseId === id));
    node('joint-one').setAttribute('aria-pressed', String(station === 'first'));
    node('joint-two').setAttribute('aria-pressed', String(station === 'second'));
    Object.assign(node('brief').dataset, { start: model.start, end: model.end, reserve: model.reserve, minimumReserve: model.minimumReserve });
    node('brief').textContent = `${directions[model.direction]}，弓位 ${model.start} → ${model.end}。总走距 ${Math.abs(model.end - model.start)} 格，时值总长 ${durationSum(model.durations)} 单位。止点之后还预留 ${model.reserve} 格（本卷至少 ${model.minimumReserve} 格）；固定端点不参与判分。`;
    const draftText = node('draft');
    draftText.dataset.first = draft.first === null ? '' : String(draft.first);
    draftText.dataset.second = draft.second === null ? '' : String(draft.second);
    draftText.textContent = `正编辑${jointLabels[station]}。第一旗：${draft.first ?? '未放'}；第二旗：${draft.second ?? '未放'}。`;
    renderRail();
    node('check').disabled = draft.first === null || draft.second === null;
    const feedback = node('feedback');
    feedback.hidden = !grade;
    delete feedback.dataset.passed;
    feedback.replaceChildren();
    if (grade) {
      feedback.dataset.passed = String(grade.passed);
      const strong = document.createElement('strong');
      strong.textContent = grade.passed ? '三段沿同一速度比例行进' : '总走距不变，请重新检查分配';
      const checks = [
        ['order', '各段都沿同一弓向前行。', '先检查两旗和止点的次序；不能倒走或把某一段压成零。'],
        ['proportional', '各段走距与各自时值对应。', '比较每段走距 ÷ 时值。总走距相同，三段可以走得有快有慢。'],
      ];
      const list = document.createElement('ul');
      for (const [axis, yes, no] of checks) {
        const li = document.createElement('li'), pass = grade.checks[axis];
        li.dataset.axis = axis;
        li.dataset.pass = String(pass);
        li.textContent = pass ? yes : no;
        list.append(li);
      }
      feedback.append(strong, list);
      if (grade.allocations) {
        const p = document.createElement('p');
        p.append('本次三段的走距 / 时值：');
        for (const [i, distance] of grade.allocations.entries()) {
          if (i) p.append('；');
          const value = document.createElement('span');
          Object.assign(value.dataset, { bdAllocation: i, duration: model.durations[i], distance });
          value.textContent = distance + ' / ' + model.durations[i];
          p.append(value);
        }
        p.append('。');
        feedback.append(p);
      }
    }
    paint();
  }

  function showCase(id) {
    caseId = id;
    station = 'first';
    const { model } = cases[id];
    node('notes').replaceChildren(...model.durations.map((d, i) => {
      const li = document.createElement('li');
      li.dataset.duration = String(d);
      li.textContent = `音 ${i + 1} · ${d} 单位`;
      return li;
    }));
    buildRail();
    render();
  }
  for (const id of Object.keys(cases)) node('case-' + id).addEventListener('click', () => showCase(id));
  for (const [control, key] of [['joint-one', 'first'], ['joint-two', 'second']]) {
    node(control).addEventListener('click', () => {
      const task = cases[caseId];
      station = key;
      task.roving = task.draft[key] ?? task.roving;
      render();
    });
  }
  node('reset').addEventListener('click', () => {
    const task = cases[caseId];
    task.draft = emptyBowDistributionDraft();
    task.grade = null;
    task.roving = task.model.start;
    station = 'first';
    render();
  });
  node('check').addEventListener('click', () => {
    const task = cases[caseId];
    if (task.draft.first === null || task.draft.second === null) return;
    task.grade = gradeBowDistribution(caseId, task.draft);
    render();
  });
  canvas.addEventListener('click', e => {
    if (!geometry) return;
    const box = canvas.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    const hit = geometry.marks.find(mark => x >= mark.left && x < mark.left + mark.width && y >= mark.top && y < mark.top + mark.height);
    if (hit) choose(hit.position);
  });
  root.addEventListener('toggle', paint);
  if (window.ResizeObserver) new ResizeObserver(paint).observe(canvas);
  else window.addEventListener('resize', paint);
  showCase(caseId);
}

const room = globalThis.document?.querySelector('#m416');
const host = room?.querySelector('#bd-host');
if (host) setup(room, host);
