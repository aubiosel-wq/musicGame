import {
  THRESHOLD_ROUTE_CASES, THRESHOLD_ROUTE_LEVELS, THRESHOLD_ROUTE_STATES,
  gradeThresholdRoute, runThresholdRoute,
} from './adaptive-threshold-route-model.js';

const labels = { calm: '平静', tense: '紧张' };
const defaultDraft = () => ({ exitLow: null, enterHigh: null, first: '', second: '' });

// Coordinates are in CSS pixels; painting and pointer hits share the same map.
export function projectThresholdRoute(width, height, stepCount) {
  const gap = 5;
  const columns = Math.min(stepCount, Math.max(1, Math.floor((width - 16 + gap) / (44 + gap))));
  const rows = Math.ceil(stepCount / columns);
  const hitWidth = Math.min(62, (width - 16 - (columns - 1) * gap) / columns);
  const left = (width - columns * hitWidth - (columns - 1) * gap) / 2;
  const top = height - 10 - rows * 44 - (rows - 1) * gap;
  const marks = Array.from({length:stepCount}, (_, step) => {
    const x0 = left + (step % columns) * (hitWidth + gap);
    const y0 = top + Math.floor(step / columns) * (44 + gap);
    return {step, left:x0, top:y0, width:hitWidth, height:44, x:x0 + hitWidth / 2, y:y0 + 22};
  });
  return {marks, floor:top - 26};
}

function paintRoad(ctx, width, height, task, draft, receipt) {
  const { model, step } = task;
  const geometry = projectThresholdRoute(width, height, model.risk.length);
  const floor = geometry.floor;
  // Risk reads left to right; depth is the traveler’s recent sequence, fading
  // away toward the horizon. Height belongs to the gate, not to the risk data.
  const point = (risk, depth, lift = 0) => {
    const spread = 1 / (1 + .73 * depth);
    return [
      width / 2 + ((risk - 50) / 61) * (width - 43) * spread,
      42 + (floor - 42) * spread - 20 * depth - lift * spread,
    ];
  };
  const poly = (vertices, color) => {
    ctx.beginPath();
    vertices.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  const line = (a, b, color, size = 1) => {
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b);
    ctx.strokeStyle = color; ctx.lineWidth = size; ctx.stroke();
  };
  const text = (value, x, y, color, size = 12, align = 'left') => {
    ctx.fillStyle = color; ctx.font = `650 ${size}px system-ui, sans-serif`;
    ctx.textBaseline = 'middle'; ctx.textAlign = align; ctx.fillText(value, x, y);
  };
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#12243d'); gradient.addColorStop(.52, '#203855');
  gradient.addColorStop(1, '#142536'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  text(width >= 330 ? '山谷阈值巡线 / RISK PASS' : '山谷阈值巡线', 11, 15, '#edf4ff', 12);
  text('静音 · 规则模拟', width - 11, 15, '#c4d5eb', 11, 'right');
  const strip = (low, high, color) => poly([point(low, 0), point(high, 0), point(high, 1), point(low, 1)], color);
  strip(19, 81, '#354958');
  if (draft.exitLow !== null && draft.enterHigh !== null && draft.exitLow < draft.enterHigh) {
    strip(draft.exitLow, draft.enterHigh, '#47566a');
  }
  for (const risk of [20,30,40,50,60,70,80]) {
    line(point(risk, 0), point(risk, 1), '#8ba4b9');
  }
  for (const depth of [0,.25,.50,.75,1]) line(point(19, depth), point(81, depth), '#8ba4b9');
  // Dashed line is the original comparison threshold; the two high/low gates
  // encircle the memory band without exposing the band's held-out result.
  ctx.setLineDash([4,4]);
  line(point(model.single, 0), point(model.single, 1), '#b4c3cf', 1.5);
  ctx.setLineDash([]);
  function gate(value, color, fb, depth, title) {
    if (value === null) return;
    const front = point(value, 0);
    const back = point(value, 1);
    const lintelFront = point(value, 0, 22);
    const lintelBack = point(value, 1, 22);
    poly([front, back, lintelBack, lintelFront], fb);
    line(front, lintelFront, color, 2); line(lintelFront, lintelBack, color, 2);
    line(lintelBack, back, color, 2); line(front, back, color, 2);
    const [x,y] = point(value, depth, 30);
    text(title, x, y, color, 11, 'center');
  }
  gate(draft.exitLow, '#aedecf', '#a8ecd235', .31, '退');
  gate(draft.enterHigh, '#ffd18f', '#ffae693b', .87, '入');

  const recent = [];
  for (let index = Math.max(0,step - 4); index <= step; index++) {
    recent.push(point(model.risk[index], (step - index) * .23));
  }
  for (let i = 1; i < recent.length; i++) line(recent[i-1], recent[i], '#daecff', 2);
  for (const [x,y] of recent.slice(0,-1)) {
    ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#e7f3ff'; ctx.fill();
  }
  const [x,y] = recent.at(-1);
  const band = receipt?.run.band?.[step];
  poly([[x - 9,y], [x - 5,y - 6], [x + 7,y - 6], [x + 11,y], [x + 7,y + 4], [x - 7,y + 4]], '#112638');
  poly([[x,y - 15], [x + 7,y - 7], [x,y], [x - 7,y - 7]],
    band === 'tense' ? '#ffc586' : band === 'calm' ? '#a4e4d2' : '#e7f4ff');
  line([x,y - 14], [x,y], '#30445b');
  text('低风险', 11, floor + 14, '#cfe1f0', 11);
  text('高风险', width - 11, floor + 14, '#cfe1f0', 11, 'right');

  for (const mark of geometry.marks) {
    const active = step === mark.step;
    const probe = model.probes.indexOf(mark.step);
    ctx.fillStyle = active ? '#e1e7bd' : probe >= 0 ? '#3d586b' : '#31475d';
    ctx.fillRect(mark.left, mark.top, mark.width, mark.height);
    ctx.lineWidth = active ? 2 : 1;
    ctx.strokeStyle = active ? '#f3f5d7' : '#8fa6bb';
    ctx.strokeRect(mark.left + .5, mark.top + .5, mark.width - 1, mark.height - 1);
    const stamp = probe < 0 ? String(mark.step + 1) : (probe === 0 ? 'A · ' : 'B · ') + (mark.step + 1);
    text(stamp, mark.x, mark.y, active ? '#172538' : '#eef5ff', 12, 'center');
  }
  return geometry;
}

function init(root, host) {
  host.innerHTML = `
    <p class="ath-kicker">旅途配乐台 · 状态控制排练</p>
    <h2 id="ath-title">穿过两道门，而不是在一条线上折返</h2>
    <p class="ath-intro">单门：读数达到线就紧张，跌回线下就平静。双门：从平静出发，达到或超过入门线才进入紧张；紧张时降到或低于退门线才退出。两门之间保持已有状态。</p>
    <p class="ath-scope">这是原创、静音的控制轨练习。只模拟状态选择，不启动、修改或替代上面的真实配乐。</p>
    <div class="ath-actions" role="group" aria-label="选择巡线">
      <button id="ath-case-guide" class="as-button" type="button">01 · 导练</button>
      <button id="ath-case-transfer" class="as-button" type="button">02 · 独立巡线</button>
    </div>
    <div class="ath-workspace">
      <section class="ath-panel" aria-labelledby="ath-route-title">
        <h3 id="ath-route-title">旅人巡线</h3>
        <p id="ath-brief"></p>
        <figure class="ath-map">
          <canvas id="ath-canvas" aria-hidden="true"></canvas>
          <figcaption id="ath-fallback" hidden>画布不可用。仍可用下方逐步按钮和文字读数完成同一题。</figcaption>
        </figure>
        <p id="ath-current" class="ath-current" aria-live="polite" aria-atomic="true"></p>
        <div class="ath-actions" role="group" aria-label="依步骤移动">
          <button id="ath-step-prev" type="button" class="as-button">上一步</button>
          <button id="ath-step-next" type="button" class="as-button">下一步</button>
        </div>
        <div id="ath-steps" class="ath-step-grid" role="group" aria-label="跳至任一步"></div>
      </section>
      <section class="ath-panel" aria-labelledby="ath-console-title">
        <h3 id="ath-console-title">在坡道上布门</h3>
        <div class="ath-fields">
          <label for="ath-exit">退门线（≤ 时回平静）<select id="ath-exit"></select></label>
          <label for="ath-enter">入门线（≥ 时进紧张）<select id="ath-enter"></select></label>
        </div>
        <p id="ath-draft" class="ath-draft"></p>
        <div class="ath-fields ath-predictions">
          <label for="ath-predict-a"><span id="ath-question-a"></span><select id="ath-predict-a"></select></label>
          <label for="ath-predict-b"><span id="ath-question-b"></span><select id="ath-predict-b"></select></label>
        </div>
        <div class="ath-actions ath-submit">
          <button id="ath-check" type="button" class="as-button as-primary">核对双门与预测</button>
          <button id="ath-reset" type="button" class="as-button">重置本线</button>
        </div>
        <section id="ath-feedback" class="ath-feedback" aria-live="polite" aria-label="对照反馈" hidden></section>
        <section id="ath-result-trace" class="ath-trace" aria-labelledby="ath-trace-title" hidden>
          <h4 id="ath-trace-title">实际对照 · 完成核对后可见</h4>
          <p id="ath-route-totals"></p>
          <ol id="ath-route-results"></ol>
        </section>
      </section>
    </div>`;
  const node = id => host.querySelector('#ath-' + id);
  const canvas = node('canvas');
  let ctx;
  try { ctx = canvas.getContext('2d'); } catch { ctx = null; }
  canvas.dataset.renderer = ctx ? 'canvas' : 'native';
  canvas.hidden = !ctx;
  node('fallback').hidden = !!ctx;
  let activeIndex = 0;
  let geometry = null;
  const perCase = THRESHOLD_ROUTE_CASES.map(model => ({
    model, draft:defaultDraft(), step:0, receipt:null,
  }));
  const active = () => perCase[activeIndex];
  const selects = [
    ['exit', 'exitLow'], ['enter', 'enterHigh'],
    ['predict-a', 'first'], ['predict-b', 'second'],
  ];
  function options(control, data, toText) {
    const placeholder = document.createElement('option');
    placeholder.value = ''; placeholder.textContent = '请选择';
    control.append(placeholder);
    for (const value of data) {
      const option = document.createElement('option');
      option.value = String(value); option.textContent = toText(value); control.append(option);
    }
  }
  options(node('exit'), THRESHOLD_ROUTE_LEVELS, String);
  options(node('enter'), THRESHOLD_ROUTE_LEVELS, String);
  options(node('predict-a'), THRESHOLD_ROUTE_STATES, value => labels[value]);
  options(node('predict-b'), THRESHOLD_ROUTE_STATES, value => labels[value]);

  function paint() {
    if (!ctx || !root.open) { geometry = null; return; }
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    const task = active();
    geometry = paintRoad(ctx, width, height, task, task.draft, task.receipt);
  }
  const button = (value, dataset) => {
    const target = document.createElement('button');
    target.type = 'button'; target.className = 'as-button'; target.textContent = value;
    Object.assign(target.dataset, dataset);
    return target;
  };
  function rebuildSteps() {
    const { model } = active();
    const buttons = model.risk.map((risk, step) => {
      const p = model.probes.indexOf(step);
      const stamp = p < 0 ? String(step + 1) : (p === 0 ? 'A · ' : 'B · ') + (step + 1);
      const target = button(stamp, {athStep:String(step)});
      target.setAttribute('aria-label', `第 ${step + 1} 步，风险 ${risk}${p < 0 ? '' : p === 0 ? '，预测点 A' : '，预测点 B'}`);
      target.addEventListener('click', () => move(step));
      return target;
    });
    node('steps').replaceChildren(...buttons);
    const [a,b] = model.probes;
    const transitions = model.requiredTransitions.map(value => value + 1).join('、');
    node('brief').textContent = `${model.label}：单门对照线 ${model.single}；要求只在第 ${transitions} 步改变双门状态。初始平静。`;
    node('question-a').textContent = `A · 第 ${a + 1} 步，风险 ${model.risk[a]}：`;
    node('question-b').textContent = `B · 第 ${b + 1} 步，风险 ${model.risk[b]}：`;
  }
  function move(step) {
    const task = active();
    if (!Number.isInteger(step) || step < 0 || step >= task.model.risk.length) return;
    task.step = step;
    renderTravel();
  }
  function renderTravel() {
    const { model, step, receipt } = active();
    const risk = model.risk[step];
    const single = risk >= model.single ? 'tense' : 'calm';
    const band = receipt?.run.band?.[step];
    const out = node('current');
    Object.assign(out.dataset, {step:String(step), risk:String(risk), single});
    if (band) out.dataset.band = band;
    else delete out.dataset.band;
    const p = model.probes.indexOf(step);
    const name = p < 0 ? '' : p === 0 ? ' · 预测点 A' : ' · 预测点 B';
    out.textContent = `第 ${step + 1}／${model.risk.length} 步${name} · 风险 ${risk} · 单门${labels[single]}${band ? ' · 双门' + labels[band] : ''}`;
    node('step-prev').disabled = step === 0;
    node('step-next').disabled = step + 1 === model.risk.length;
    for (const b of node('steps').children) b.setAttribute('aria-pressed', String(Number(b.dataset.athStep) === step));
    paint();
  }
  function results() {
    const { model, receipt } = active();
    const feedback = node('feedback'), trace = node('result-trace');
    feedback.hidden = !receipt;
    trace.hidden = !receipt?.run.band;
    delete feedback.dataset.passed;
    if (!receipt) feedback.replaceChildren();
    else {
      const { grade } = receipt;
      feedback.dataset.passed = String(grade.passed);
      const headline = document.createElement('strong');
      headline.textContent = grade.passed ? '巡线条件满足' : '巡线仍需调整';
      const messages = [
        ['thresholds', '转场只出现在指定步。', '双门必须退低入高，并只在指定步转场。'],
        ['first', 'A 的双门状态符合目标。', 'A 要沿着前一步的状态判断，不只看这个读数。'],
        ['second', 'B 的双门状态符合目标。', 'B 要沿着另一段来路判断，不只看这个读数。'],
      ];
      const axes = document.createElement('ul');
      for (const [key, success, failure] of messages) {
        const li = document.createElement('li');
        const pass = grade.checks[key];
        li.dataset.axis = key; li.dataset.pass = String(pass);
        li.textContent = (pass ? '符合：' : '复核：') + (pass ? success : failure);
        axes.append(li);
      }
      feedback.replaceChildren(headline, axes);
    }
    const list = node('route-results');
    if (!receipt?.run.band) {
      list.replaceChildren();
      node('route-totals').textContent = '';
      return;
    }
    const { band, single, bandTransitions, singleTransitions } = receipt.run;
    node('route-totals').textContent = `单门改变 ${singleTransitions.length} 次；当前双门改变 ${bandTransitions.length} 次。`;
    const rows = model.risk.map((risk, step) => {
      const li = document.createElement('li');
      Object.assign(li.dataset, {athResultStep:String(step), band:band[step], single:single[step]});
      li.textContent = `读数 ${risk} · 单门${labels[single[step]]} · 双门${labels[band[step]]}`;
      return li;
    });
    list.replaceChildren(...rows);
  }
  function render() {
    const { model, draft } = active();
    node('case-guide').setAttribute('aria-pressed', String(model.id === 'guide'));
    node('case-transfer').setAttribute('aria-pressed', String(model.id === 'transfer'));
    for (const [id,key] of selects) node(id).value = String(draft[key] ?? '');
    Object.assign(node('draft').dataset, Object.fromEntries(selects.map(([,key]) => [key, String(draft[key] ?? '')])));
    node('draft').textContent = `退门 ${draft.exitLow ?? '未定'} · 入门 ${draft.enterHigh ?? '未定'}。先定两门，再预测 A 和 B。`;
    node('check').disabled = draft.exitLow === null || draft.enterHigh === null || !draft.first || !draft.second;
    results();
    renderTravel();
  }
  for (const [index,model] of THRESHOLD_ROUTE_CASES.entries()) {
    node('case-' + model.id).addEventListener('click', () => {
      if (activeIndex === index) return;
      activeIndex = index; rebuildSteps(); render();
    });
  }
  for (const [id,key] of selects) {
    const control = node(id);
    control.addEventListener('change', () => {
      const task = active();
      task.draft[key] = key === 'exitLow' || key === 'enterHigh' ? (control.value === '' ? null : +control.value) : control.value;
      task.receipt = null;
      render();
    });
  }
  node('step-prev').addEventListener('click', () => move(active().step - 1));
  node('step-next').addEventListener('click', () => move(active().step + 1));
  node('check').addEventListener('click', () => {
    const task = active();
    task.receipt = {
      grade:gradeThresholdRoute(task.model.id, task.draft),
      run:runThresholdRoute(task.model.id, task.draft),
    };
    render();
  });
  node('reset').addEventListener('click', () => {
    const task = active();
    task.draft = defaultDraft(); task.receipt = null; task.step = 0; render();
  });
  canvas.addEventListener('click', event => {
    if (!geometry) return;
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    const mark = geometry.marks.find(hit =>
      x >= hit.left && x < hit.left + hit.width && y >= hit.top && y < hit.top + hit.height);
    if (mark) move(mark.step);
  });
  root.addEventListener('toggle', paint);
  if (ctx && globalThis.ResizeObserver) new ResizeObserver(paint).observe(canvas);
  else if (ctx) window.addEventListener('resize', paint);
  rebuildSteps(); render();
}

const root = globalThis.document?.querySelector('#m415');
const host = root?.querySelector('#ath-host');
if (host) init(root, host);
