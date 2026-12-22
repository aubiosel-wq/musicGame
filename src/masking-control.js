import {
  MASKING_CASES, MASKING_SAMPLE_RATE, createMaskingDraft, gradeMaskingDraft, buildMaskingPlan, renderMaskingPcm,
} from './masking-control-model.js';

const $ = id => document.getElementById('mc-' + id);
const canvas = $('canvas'), stage = $('stage'), forced = matchMedia('(forced-colors: active)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const caseButtons = [...document.querySelectorAll('[data-mc-case]')];
const stationButtons = [...document.querySelectorAll('[data-mc-station]')];
const stations = ['target', 'reference', 'candidate'];
const labels = { target: '探测音单独舱', reference: 'A 参照舱', candidate: 'B 调试舱' };
const stationCodes = ['01 / PROBE', '02 / REF A', '03 / LAB B'];
const fields = { band: 'band', maskerLevel: 'masker-level', targetLevel: 'target-level', claim: 'claim' };
const buildFields = Object.keys(fields).filter(key => key !== 'claim');
const validChoices = {
  band: ['near', 'far', 'off'], maskerLevel: ['reference', 'lower'],
  targetLevel: ['reference', 'raise'], claim: ['design', 'erased', 'threshold'],
};
const gradeCopy = {
  band: ['干扰带已移离探测音，且没有移除干扰声。', '把干扰带移远。干扰带还在原位或被关掉，都不是本案要比较的条件。'],
  maskerLevel: ['干扰带使用与 A 相同的数字电平。', '干扰带的电平旋钮不在 A 档。降低干扰电平会引入第二个变量。'],
  targetLevel: ['探测音与 A 同频率、同峰值。', '探测音被调响了。即使这样更容易察觉，也不能归因于频带间距。'],
  claim: ['这份记录核对了输入条件，不是试听结果或个人听阈。', '没听清不等于音频里没有。一次试听也不是个人听阈测量。'],
};
const state = {
  study: null, station: 'target', draft: null, receipts: new Map(), run: null, context: null,
  draw: null, frame: null, boxes: [], pointer: null, activation: null,
};

const say = (id, value) => { $(id).textContent = value; };
const node = (tag, copy) => { const el = document.createElement(tag); el.textContent = copy; return el; };
const mode = () => $('visual').checked ? 'visual' : 'audio';
const baseline = () => ['target', 'reference'].every(id => state.receipts.has(id));
const built = () => buildFields.every(key => validChoices[key].includes(state.draft[key]));
const reviewed = () => baseline() && state.receipts.has('candidate') && !state.run;
const planAt = station => station === 'target' ? buildMaskingPlan(state.study.id, 'target-only')
  : station === 'reference' ? buildMaskingPlan(state.study.id, 'reference')
    : buildMaskingPlan(state.study.id, 'candidate', state.draft);

function clearReview() {
  const result = $('result');
  result.hidden = true;
  delete result.dataset.passed;
  result.replaceChildren();
}

function renderEvidence() {
  const rows = [];
  for (const id of stations) {
    const record = state.receipts.get(id);
    if (!record) continue;
    const { plan } = record;
    const row = document.createElement('tr');
    row.dataset.mcEvidence = id;
    row.dataset.targetHz = String(plan.targetHz);
    row.dataset.targetPeak = String(plan.targetPeak);
    row.dataset.maskerCenterHz = String(plan.maskerCenterHz ?? '');
    row.dataset.maskerMeanSquare = String(plan.maskerMeanSquare);
    const heading = node('th', labels[id]);
    heading.scope = 'row';
    const component = node('td', plan.targetHz + ' Hz / ' + plan.targetPeak.toFixed(3));
    const masker = node('td', plan.maskerCenterHz == null ? '无 / 0'
      : plan.maskerCenterHz + ' Hz / ' + Math.sqrt(plan.maskerMeanSquare).toFixed(5) + ' RMS');
    row.append(heading, component, masker);
    rows.push(row);
  }
  $('evidence-rows').replaceChildren(...rows);
  $('evidence').hidden = !rows.length;
  $('evidence-empty').hidden = Boolean(rows.length);
}

function sync() {
  stage.dataset.station = state.station;
  stage.dataset.case = state.study.id;
  stage.dataset.playing = state.run?.station ?? '';
  say('stage-label', labels[state.station]);
  for (const b of caseButtons) b.setAttribute('aria-pressed', String(b.dataset.mcCase === state.study.id));
  for (const b of stationButtons) b.setAttribute('aria-pressed', String(b.dataset.mcStation === state.station));
  $('play').disabled = state.station === 'candidate' && !(baseline() && built());
  $('play').setAttribute('aria-disabled', String($('play').disabled || !!state.run));
  $('stop').disabled = !state.run;
  say('play', '呈现' + labels[state.station]);
  const unlocked = baseline() && state.station === 'candidate' && !state.run;
  for (const key of buildFields) $(fields[key]).disabled = !unlocked;
  $('claim').disabled = !reviewed();
  $('check').disabled = !reviewed() || !validChoices.claim.includes(state.draft.claim);
  for (const [key, id] of Object.entries(fields)) $(id).value = state.draft[key] ?? '';
  $('receipts').replaceChildren(...stations.map(id => {
    const record = state.receipts.get(id);
    const item = node('li', labels[id] + (record?.mode === 'audio' ? ' · 音频已播完' :
      record?.mode === 'visual' ? ' · 已呈现模型数据，未播放声音' : ' · 尚未完成呈现'));
    item.dataset.mcReceipt = id;
    item.dataset.completed = String(!!record);
    if (record) item.dataset.mode = record.mode;
    return item;
  }));
  renderEvidence();
  paint();
}

// Visual geometry is independent of grading. Routes respond only to a completed input activation,
// not hover or animation; the DOM controls remain the keyboard and screen reader source of truth.
function polygon(ctx, points, fill, stroke) {
  ctx.beginPath();
  for (const [i, [x,y]] of points.entries()) i ? ctx.lineTo(x,y) : ctx.moveTo(x,y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}
function line(ctx, points, color, width = 1) {
  ctx.beginPath();
  for (const [i,[x,y]] of points.entries()) i ? ctx.lineTo(x,y) : ctx.moveTo(x,y);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); ctx.lineWidth = 1;
}
function paint() {
  const ctx = state.draw;
  if (!ctx || canvas.hidden || !state.study) return;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (w < 70 || h < 80) { state.boxes = []; return; }
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.round(w * ratio), ph = Math.round(h * ratio);
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  ctx.setTransform(pw / w, 0, 0, ph / h, 0, 0);
  const wall = ctx.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#26394f'); wall.addColorStop(.55, '#142a39'); wall.addColorStop(1, '#081523');
  ctx.fillStyle = wall; ctx.fillRect(0,0,w,h);
  const vp = [w * .5, h * .22];
  const ridge = [w * .27, w * .73];
  polygon(ctx, [[0,h*.93],[ridge[0],h*.28],[ridge[1],h*.28],[w,h*.93],[w,h],[0,h]], '#162c3a', '#4c6171');
  for (let i=0;i<=10;i++) line(ctx, [vp,[w*(i/10),h]], i%2 === 0 ? '#3a5a67' : '#2c4955');
  for (const y of [.38,.46,.59,.73,.92]) {
    const edge = w * Math.max(0, (.94-y) * .27);
    line(ctx, [[edge,y*h],[w-edge,y*h]], '#2e4c5b');
  }
  for (const side of [0,1]) {
    const x = side * w, r = ridge[side], sign = side ? -1 : 1;
    polygon(ctx, [[x,0],[r,h*.21],[r,h*.28],[x,h*.92]], side ? '#1e3046' : '#202f44', '#49657a');
    for (const k of [.15,.31,.48]) {
      line(ctx, [[x,h*k],[r,h*(.214+k*.085)]], '#4a6d7e');
      line(ctx, [[x+14*sign,h*k],[r,h*(.214+k*.085)]], '#2b465a', 2);
    }
  }
  ctx.fillStyle = '#dcebf6'; ctx.font = '700 11px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SPECTRAL CONTROL / SIMULTANEOUS', w*.5, h*.113);
  const inside = Math.min(16,w*.035), gap = w < 350 ? 6 : 12;
  const bw = (w - 2*inside - 2*gap)/3;
  const top = h*.46, bh = h*.26;
  state.boxes = stations.map((id,i) => ({ id, x:inside+i*(bw+gap), y:top, w:bw, h:bh }));
  state.boxes.forEach((box,index) => {
    const {id,x,y,w:bw,h:bh} = box, center = x + bw / 2;
    const selected = state.station === id, accent=selected ? '#a3eed9' : '#81a4b8';
    const record = state.receipts.get(id), live = state.run?.station === id;
    const plan = live ? state.run.plan : record?.plan;
    const pull = (w/2-center)*.10, rise = Math.min(27,h*.067);
    polygon(ctx, [[x-2,y+bh],[x+bw+4,y+bh],[x+bw+9,y+bh+11],[x-6,y+bh+11]], '#091825');
    polygon(ctx, [[x,y],[x+pull+3,y-rise],[x+bw+pull-3,y-rise],[x+bw,y]], '#304b61', accent);
    polygon(ctx, [[x+bw+pull-3,y-rise],[x+bw,y],[x+bw,y+bh],[x+bw+pull-3,y+bh-rise]], '#172838', accent);
    const body = ctx.createLinearGradient(0,y,0,y+bh);
    body.addColorStop(0,selected ? '#305e62' : '#274257'); body.addColorStop(1,'#102432');
    ctx.fillStyle=body; ctx.fillRect(x,y,bw,bh); ctx.strokeStyle=accent; ctx.strokeRect(x+.5,y+.5,bw-1,bh-1);
    if (selected) { ctx.fillStyle=accent; ctx.fillRect(x+1,y+1,bw-2,3); }
    ctx.fillStyle='#d8e8ee'; ctx.font='700 9px ui-monospace,monospace'; ctx.fillText(stationCodes[index],center,y+13);
    const x0=x+9, x1=x+bw-9, axisY=y+bh*.47;
    line(ctx, [[x0,axisY],[x1,axisY]], '#84a2ae');
    for (let j=0;j<=5;j++) line(ctx, [[x0+(x1-x0)*j/5,axisY],[x0+(x1-x0)*j/5,axisY+3]], '#84a2ae');
    if (plan) {
      const scale = hz => x0 + (x1-x0) * Math.max(0,Math.min(1,(hz-550)/1150));
      if (plan.maskerCenterHz != null) {
        const left = scale(plan.maskerCenterHz-44), right=scale(plan.maskerCenterHz+44);
        ctx.fillStyle='#ffd99a'; ctx.fillRect(left-2,axisY-8,Math.max(4,right-left+4),5);
      }
      ctx.strokeStyle='#a3eed9'; ctx.lineWidth=1.5; ctx.beginPath();
      ctx.arc(scale(plan.targetHz),axisY,3.1,0,2*Math.PI); ctx.stroke(); ctx.lineWidth=1;
    }
    ctx.fillStyle='#eef9fd'; ctx.font='700 ' + (bw < 90 ? 11 : 13) + 'px system-ui,sans-serif';
    ctx.fillText(labels[id],center,y+bh-13,bw-6);
    const ribbonY=y+bh+16;
    line(ctx, [[x,ribbonY],[x+bw,ribbonY]], '#526d7d', 2);
    if (live && state.run.context) {
      const elapsed = Math.max(0, state.run.context.currentTime - state.run.origin);
      line(ctx, [[x,ribbonY],[x+bw*(reduced.matches ? 1 : Math.min(1,elapsed/(plan.durationFrames/plan.sampleRate))),ribbonY]], '#ffd99a', 3);
    } else if (record) {
      line(ctx, [[x,ribbonY],[x+bw,ribbonY]], '#a3eed9', 3);
    }
  });
  ctx.font='700 10px ui-monospace,monospace'; ctx.fillStyle='#bdcddc';
  ctx.fillText('LOWER FREQ.  ←   →  HIGHER FREQ.',w*.5,h*.915, w-14);
}

function setRenderer() {
  let ctx = null;
  if (!forced.matches) try { ctx = canvas.getContext('2d'); } catch { /* native path */ }
  state.draw = ctx;
  stage.dataset.renderer = ctx ? 'canvas' : 'native';
  $('fallback').hidden = !!ctx;
  canvas.hidden = !ctx;
  if (!ctx) state.boxes = [];
  state.pointer = null;
  state.activation = null;
  stage.dataset.ready = 'true';
  paint();
}

function forgetRun() {
  const run = state.run;
  if (!run) return null;
  state.run = null;
  clearTimeout(run.timer);
  if (state.frame != null) cancelAnimationFrame(state.frame);
  state.frame = null;
  if (run.source) {
    run.source.removeEventListener('ended', run.onEnd);
    if (!run.ended) try { run.source.stop(); } catch { /* not started or already stopped */ }
    run.source.disconnect();
  }
  return run;
}
function cancel(message) {
  if (!forgetRun()) return;
  say('media', message);
  say('status','');
  sync();
}
function complete(station, plan, kind) {
  state.receipts.set(station, { plan, mode:kind });
  say('media', kind === 'audio' ? labels[station] + '音频已播完。不是一次听力测试。'
    : labels[station] + '模型数据已呈现，没有发声。');
  say('status', station === 'candidate' ? 'B 已完成呈现。现在可以选择结论并核对。'
    : baseline() ? '两项参照齐备。进入 B 设置实验参数。' : '');
  sync();
}
function animate(run) {
  if (state.run !== run || reduced.matches || canvas.hidden) { state.frame = null; return; }
  paint();
  state.frame = requestAnimationFrame(() => animate(run));
}

async function present() {
  if (state.run || $('play').disabled || document.hidden) return;
  const station = state.station, id = state.study.id, kind = mode();
  let plan;
  try { plan = planAt(station); } catch { say('media', '样本未准备好。请检查参数。'); return; }
  clearReview();
  if (kind === 'visual') { complete(station,plan,kind); return; }
  state.receipts.delete(station);
  const run = state.run = { station, id, plan, source:null, timer:null, ended:false };
  say('media','正在准备' + labels[station] + '。');
  say('status','播放期间暂停核对。');
  sync();
  try {
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (typeof Audio !== 'function') throw new Error('Web Audio unavailable');
    if (!state.context || state.context.state === 'closed') {
      const context = state.context = new Audio({ latencyHint:'interactive' });
      context.addEventListener('statechange', () => {
        if (state.run?.context === context && context.state !== 'running') {
          cancel('音频被中断；未记录本次呈现。');
        }
      });
    }
    const context = state.context;
    run.timer = setTimeout(() => {
      if (state.run === run) cancel('声音没有启动；可改用仅看模型数据。');
    }, 3500);
    if (context.state !== 'running') await context.resume();
    clearTimeout(run.timer);
    if (state.run !== run) return;
    if (context.state !== 'running' || document.hidden) throw new Error('Playback unavailable');
    const pcm = renderMaskingPcm(plan);
    const buffer = context.createBuffer(1,pcm.length,MASKING_SAMPLE_RATE);
    buffer.getChannelData(0).set(pcm);
    const source = run.source = context.createBufferSource();
    source.buffer = buffer; source.connect(context.destination);
    run.context = context;
    run.origin = context.currentTime + .05;
    run.onEnd = () => {
      if (state.run !== run) return;
      run.ended = true;
      if (document.hidden || context.state !== 'running' || mode() !== 'audio' ||
          state.study.id !== id || state.station !== station) {
        cancel('音频被中断；未记录本次呈现。');
        return;
      }
      forgetRun();
      complete(station,plan,'audio');
    };
    source.addEventListener('ended',run.onEnd,{ once:true });
    source.start(run.origin);
    say('media','正在呈现' + labels[station] + '。');
    animate(run);
  } catch {
    if (state.run === run) cancel('未能播放；可以切换到仅看模型数据。');
  }
}

function selectStation(id, fromCanvas = false) {
  if (!stations.includes(id)) return;
  if (state.station !== id) {
    const wasPlaying = !!state.run;
    if (wasPlaying) cancel('已换舱；本次播放未完成。');
    state.station = id;
    if (!wasPlaying) say('media','已选择' + labels[id] + '，不会自动呈现。');
    sync();
  }
  if (fromCanvas) stationButtons.find(b=>b.dataset.mcStation===id)?.focus({preventScroll:true});
}
function clearEvidence(message) {
  forgetRun();
  state.receipts.clear();
  state.draft = createMaskingDraft();
  clearReview();
  say('media',message);
  say('status','');
}
function reset(id) {
  const study = MASKING_CASES.find(x=>x.id===id);
  if (!study) return;
  clearEvidence('尚未呈现。');
  state.station = 'target';
  state.study = study;
  say('brief', '探测音固定在 ' + study.targetHz + ' Hz，A 的干扰带中心为 ' + study.nearHz +
    (id === 'guide' ? ' Hz。把 B 的干扰带移远，并让两路电平都和 A 一样。' :
      ' Hz。为这个新探测频率搭出一个能单独检验干扰带位置的对照。'));
  $('band').options[1].textContent = '靠近探测音 · ' + study.nearHz + ' Hz';
  $('band').options[2].textContent = '远离探测音 · ' + study.farHz + ' Hz';
  sync();
}
function edit(key, value) {
  const field = $(fields[key]);
  if (field.disabled || state.run || (value && !validChoices[key].includes(value))) return;
  const next = value || null;
  if (state.draft[key] === next) return;
  state.draft = { ...state.draft,[key]:next };
  clearReview();
  if (key !== 'claim') {
    state.receipts.delete('candidate');
    state.draft.claim = null;
    say('status','B 的参数已变更，请重新呈现 B。');
  } else {
    say('status','已选择结论，尚未核对。');
  }
  sync();
}
function checkDesign() {
  if ($('check').disabled || !reviewed()) return;
  const verdict = gradeMaskingDraft(state.study.id,state.draft);
  const result = $('result'), list = document.createElement('ul');
  for (const [axis, [yes, no]] of Object.entries(gradeCopy)) {
    const passed = !!verdict[axis];
    const item = node('li',passed ? (axis === 'maskerLevel' && state.draft.band === 'off' ?
      '干扰电平旋钮保留在 A 档，但频带关闭后实际没有干扰声。' : yes) : no);
    item.dataset.mcAxis = axis; item.dataset.passed = String(passed);
    list.append(item);
  }
  result.dataset.passed = String(verdict.passed);
  result.replaceChildren(node('h4',verdict.passed ? '控制变量核对通过' : '还需要调整'),list);
  result.hidden = false;
  say('status',verdict.passed ? '实验设计通过；没有评估你是否听到了探测音。' : '核对完成，可以修改 B 或结论。');
}
function hit(event) {
  const rect = canvas.getBoundingClientRect(), x = event.clientX - rect.left, y = event.clientY - rect.top;
  return state.boxes.find(b=>x>=b.x && x<=b.x+b.w && y>=b.y && y<=b.y+b.h)?.id;
}

for (const b of caseButtons) b.addEventListener('click',()=>{ if (state.study.id!==b.dataset.mcCase) reset(b.dataset.mcCase); });
for (const b of stationButtons) b.addEventListener('click',()=>selectStation(b.dataset.mcStation));
for (const [key,id] of Object.entries(fields)) $(id).addEventListener('change',e=>edit(key,e.target.value));
$('play').addEventListener('click',present);
$('stop').addEventListener('click',()=>{ cancel('已停止；未记录本次呈现。'); $('play').focus({preventScroll:true}); });
$('check').addEventListener('click',checkDesign);
$('reset').addEventListener('click',()=>reset(state.study.id));
$('visual').addEventListener('change',()=>{
  clearEvidence(mode()==='visual' ? '已切换到文字模式；请重新呈现参照。' : '已切换到音频模式；请重新呈现参照。');
  state.station = 'target';
  sync();
});
canvas.addEventListener('pointerdown',event=>{
  state.activation = null;
  if (event.isPrimary && event.button===0) state.pointer = { id:event.pointerId, station:hit(event) };
});
canvas.addEventListener('pointerup',event=>{
  const down = state.pointer; state.pointer = null;
  const up = hit(event);
  state.activation = up && down?.id===event.pointerId && down.station===up ? up : null;
});
canvas.addEventListener('click',event=>{
  // Apply focus on the activation, after the touch's compatibility mouse-down,
  // so that browser focus defaults cannot undo the DOM handoff.
  const id = state.activation; state.activation = null;
  if (id && id === hit(event)) selectStation(id,true);
});
canvas.addEventListener('pointercancel',()=>{ state.pointer = null; state.activation = null; });
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) cancel('页面离开前台；未记录本次呈现。');
});
window.addEventListener('pagehide',()=>{
  cancel('页面已离开；未记录本次呈现。');
  const prior = state.context; state.context = null;
  if (prior && prior.state !== 'closed') prior.close().catch(()=>{});
});
forced.addEventListener('change',setRenderer);
reduced.addEventListener('change',paint);
if (typeof ResizeObserver === 'function') new ResizeObserver(paint).observe(stage);
else window.addEventListener('resize',paint);

reset('guide');
setRenderer();
