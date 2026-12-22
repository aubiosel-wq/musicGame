import { MEDIA_CASES, createMediaDraft, gradeMediaIdentity, renderMediaPreview } from './media-identity-model.js';
import { prepareSceneHitRegions } from './scene-hit-regions.js';

const $ = id => document.getElementById('mi-' + id);
const cases = ['guide', 'transfer'];
const axes = ['work', 'media', 'identity'];
const options = {
  work: [
    ['link-work', '关联已核作品', '关联作品', 'LINK', 'work'],
    ['hold', '作品待核', '作品待核', 'HOLD', 'hold'],
  ],
  media: [
    ['audio', '音频录音', '音频录音', 'AUDIO', 'media'],
    ['video', '音乐录像', '音乐录像', 'VIDEO', 'media'],
    ['hold', '媒体待核', '媒体待核', 'HOLD', 'hold'],
  ],
  identity: [
    ['use-a', '沿用档案 A', '档案 A', 'A', 'identity'],
    ['use-v', '取用档案 V', '档案 V', 'V', 'identity'],
    ['hold', '身份待核', '身份待核', 'HOLD', 'hold'],
  ],
};
const captions = Object.fromEntries(axes.map(axis => [axis, Object.fromEntries(options[axis].map(([id, full]) => [id, full]))]));
const sets = Object.fromEntries(cases.map(id => [id, {
  packet: MEDIA_CASES[id].items[0].id, draft: createMediaDraft(id), result: null, first: null,
}]));
let caseId = 'guide';
const active = () => sets[caseId];
const scenario = () => MEDIA_CASES[caseId];
const selected = () => scenario().items.find(item => item.id === active().packet);
const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
const press = (node, value) => node.setAttribute('aria-pressed', String(value));
const marker = result => result === null ? 'idle' : result.passed ? 'pass' : 'retry';
const verdict = value => value ? 'pass' : 'fail';
const ordinal = i => String(i + 1).padStart(2, '0');

let context = null, source = null, generation = 0;
const buffers = new Map();
function audioView(state, text, memory = null) {
  const output = $('audio');
  output.dataset.state = state;
  output.dataset.case = memory?.caseId ?? '';
  output.dataset.packet = memory?.packet ?? '';
  $('stop').disabled = state !== 'playing' && state !== 'loading';
  setText(output, text);
}
function stopAudio(text = '已停止；预览不影响草稿或判分。') {
  generation++;
  const old = source;
  source = null;
  if (old) {
    old.onended = null;
    try { old.stop(); } catch { /* playback may already have ended */ }
    old.disconnect();
  }
  audioView('idle', text);
}
async function preview() {
  stopAudio('正在准备公共合成声轨…');
  const ticket = generation;
  const memory = {caseId, packet: active().packet};
  audioView('loading', '正在准备公共合成声轨…', memory);
  let node = null;
  try {
    if (!context || context.state === 'closed') {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) throw new Error('Web Audio missing');
      context = new Audio();
      buffers.clear();
    }
    if (context.state !== 'running') await context.resume();
    if (ticket !== generation || document.hidden) return;
    let buffer = buffers.get(memory.caseId);
    if (!buffer) {
      const pcm = renderMediaPreview(memory.caseId, memory.packet, 48000);
      if (!(pcm instanceof Float32Array) || !pcm.length) throw new Error('Synthetic preview missing');
      buffer = context.createBuffer(1, pcm.length, 48000);
      buffer.getChannelData(0).set(pcm);
      buffers.set(memory.caseId, buffer);
    }
    node = context.createBufferSource();
    node.buffer = buffer;
    node.connect(context.destination);
    source = node;
    node.onended = () => {
      if (source !== node || ticket !== generation) return;
      source = null;
      node.disconnect();
      audioView('ended', '同一工单的预览使用同一合成声源；仍需查阅来件凭据。', memory);
    };
    node.start(0);
    audioView('playing', '正在播放公共合成声轨；仅作示意。', memory);
  } catch {
    if (node) {
      node.onended = null;
      node.disconnect();
      if (source === node) source = null;
    }
    if (ticket === generation) audioView('unavailable', '此浏览器无法试听，仍可按凭据完成练习。');
  }
}
$('play').addEventListener('click', preview);
$('stop').addEventListener('click', () => stopAudio());
for (const event of ['pagehide']) globalThis.addEventListener(event, () => stopAudio());
document.addEventListener('visibilitychange', () => { if (document.hidden) stopAudio(); });

function button(id, label, perform) {
  const key = document.createElement('button');
  key.type = 'button';
  key.id = 'mi-' + id;
  setText(key, label);
  press(key, false);
  key.addEventListener('click', perform);
  return key;
}
let packetButtons = new Map(), ledger = new Map();
const keyButtons = new Map();
for (const axis of axes) for (const [id, full] of options[axis]) {
  const key = button(axis + '-' + id, full, () => write(axis, id));
  $(axis + '-options').append(key);
  keyButtons.set(axis + '-' + id, key);
}
function rebuild() {
  packetButtons = new Map();
  ledger = new Map();
  const buttons = [], rows = [];
  for (const [i, item] of scenario().items.entries()) {
    const label = ordinal(i) + ' · ' + item.file;
    const key = button('packet-' + item.id, label, () => choose(item.id));
    packetButtons.set(item.id, key);
    buttons.push(key);
    const row = document.createElement('tr'), head = document.createElement('th');
    head.scope = 'row';
    setText(head, label);
    row.dataset.packet = item.id;
    row.append(head);
    const line = {row};
    for (const axis of axes) {
      line[axis] = document.createElement('td');
      row.append(line[axis]);
    }
    rows.push(row);
    ledger.set(item.id, line);
  }
  $('packets').replaceChildren(...buttons);
  $('drafts').tBodies[0].replaceChildren(...rows);
}
function complete() {
  return scenario().items.every(({id}) => axes.every(axis => active().draft[id][axis] !== null));
}
function review() {
  const {result, first} = active();
  const receipt = $('receipt');
  receipt.dataset.state = marker(result);
  receipt.dataset.first = first ? marker(first) : '';
  for (const axis of axes) receipt.dataset[axis] = result ? verdict(result[axis]) : '';
  setText($('feedback'), !result
    ? '每份来件都要独立写入三栏，缺证时可明确选择「待核」。'
    : result.passed
      ? '三轨编目核对通过。标为待核的项目仍未确认。'
      : '请再核对标出的轨道。不把某一类资料当作另一轨的证据。');
  $('first').hidden = !first;
  setText($('first'), !first ? '' : '首次核对：' + (first.passed ? '通过。' : '需调整。') + '之后修改不会覆盖这次记录。');
  $('explanation').hidden = !result;
  $('explanation').replaceChildren(...(result?.items ?? []).map((row, i) => {
    const li = document.createElement('li');
    const labels = [['作品', 'work'], ['媒体', 'media'], ['档案', 'identity']];
    setText(li, ordinal(i) + ' · ' + scenario().items.find(item => item.id === row.id).file + '：' +
      labels.map(([label, axis]) => label + ' ' + (row[axis] ? '符合' : '再查证据')).join('，') + '。');
    return li;
  }));
}
function update() {
  const state = active(), item = selected();
  $('main').dataset.case = caseId;
  $('main').dataset.packet = item.id;
  for (const id of cases) press($(id), id === caseId);
  setText($('case-title'), scenario().title);
  setText($('case-brief'), scenario().brief);
  $('help').hidden = caseId !== 'guide';
  setText($('packet-title'), '来件 ' + ordinal(scenario().items.indexOf(item)) + ' · ' + item.title);
  setText($('packet-file'), '来件名：' + item.file);
  for (const axis of axes) {
    setText($(axis + '-evidence'), item[axis + 'Evidence']);
    for (const [id] of options[axis]) press(keyButtons.get(axis + '-' + id), state.draft[item.id][axis] === id);
  }
  for (const [id, key] of packetButtons) press(key, id === item.id);
  for (const [id, line] of ledger) {
    line.row.dataset.selected = String(id === item.id);
    for (const axis of axes) {
      const value = state.draft[id][axis];
      line.row.dataset[axis] = value ?? '';
      setText(line[axis], value === null ? '未写' : captions[axis][value]);
    }
  }
  $('submit').disabled = !complete();
  review();
  draw();
}
function choose(id) {
  const state = active();
  if (id === state.packet || !scenario().items.some(item => item.id === id)) return;
  stopAudio('已切换来件；预览不会自动播放。');
  state.packet = id;
  update();
}
function write(axis, value) {
  const state = active(), row = state.draft[state.packet];
  if (!options[axis]?.some(([id]) => id === value) || row[axis] === value) return;
  row[axis] = value;
  state.result = null;
  update();
}
for (const id of cases) $(id).addEventListener('click', () => {
  if (id === caseId) return;
  stopAudio('已切换工单；预览不会自动播放。');
  caseId = id;
  $('help').open = false;
  rebuild();
  update();
});
$('submit').addEventListener('click', () => {
  if (!complete()) return;
  const state = active();
  state.result = gradeMediaIdentity(caseId, state.draft);
  state.first ??= state.result;
  review();
});
$('reset').addEventListener('click', () => {
  const state = active();
  state.draft = createMediaDraft(caseId);
  state.result = null;
  update();
});

const scene = $('stage');
const forced = matchMedia('(forced-colors: active)');
let painter = null, hitLayout = null, frame = 0;
try { painter = scene.getContext('2d'); } catch { /* native equivalent remains available */ }
const palette = {
  packet: ['#b6d9e2', '#60868f', '#294450', '#193039'],
  work: ['#9cf1d1', '#528e77', '#255547', '#173c38'],
  media: ['#ffd5a7', '#a57952', '#664e3d', '#47352d'],
  identity: ['#deccff', '#8b73b7', '#514466', '#302744'],
  hold: ['#dfd6b5', '#9d906a', '#5a5343', '#37302b'],
};
function poly(g, points, fill, stroke) {
  g.beginPath();
  for (const [i, [x, y]] of points.entries()) i ? g.lineTo(x, y) : g.moveTo(x, y);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.stroke(); }
}
function line(g, points, color, width = 1) {
  g.beginPath();
  for (const [i, [x, y]] of points.entries()) i ? g.lineTo(x, y) : g.moveTo(x, y);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
  g.lineWidth = 1;
}
function label(g, text, x, y, color, font, align = 'left', limit = Infinity) {
  g.fillStyle = color; g.font = font; g.textAlign = align; g.textBaseline = 'middle';
  if (g.measureText(text).width > limit) {
    const chars = Array.from(text);
    while (chars.length && g.measureText(chars.join('') + '…').width > limit) chars.pop();
    text = chars.length ? chars.join('') + '…' : '';
  }
  g.fillText(text, x, y);
}
function geometry(w, h) {
  const state = active(), tasks = [];
  const add = (arr, y, shape) => {
    const pad = 14, gap = 8, width = (w - 2 * pad - gap * (arr.length - 1)) / arr.length;
    arr.forEach((item, i) => tasks.push({x: pad + width / 2 + i * (width + gap), y, w: width, h: 48, ...shape(item, i)}));
  };
  add(scenario().items, 67, (item, i) => ({
    id: 'packet-' + item.id, name: '来件 ' + ordinal(i), cap: item.file,
    color: 'packet', pressed: state.packet === item.id, act: () => choose(item.id),
  }));
  for (const [i, axis] of axes.entries()) add(options[axis], 150 + i * 82, ([id, , name, cap, color]) => ({
    id: axis + '-' + id, name, cap, color, pressed: state.draft[state.packet][axis] === id, act: () => write(axis, id),
  }));
  if (h < 364 || tasks.some(tile => tile.w < 44)) return null;
  const publicTargets = tasks.map(({id, x, y, w, h}) => ({id, x, y, w, h}));
  const regions = prepareSceneHitRegions(publicTargets, {width: w, height: h, origin: 'center'});
  return !regions || regions.overlaps.length ? null
    : {w, h, tasks, publicTargets, regions, actions: new Map(tasks.map(t => [t.id, t.act]))};
}
function tile(g, t) {
  const {x, y, w, h, name, cap, pressed, color} = t;
  const [edge, light, face, dark] = palette[color];
  const l = x - w / 2 + 2, r = x + w / 2 - 6, top = y - h / 2 + 5, feet = y + h / 2 - 4, d = 4;
  poly(g, [[l, top], [l + d, top - d], [r + d, top - d], [r, top]], light, edge);
  poly(g, [[r, top], [r + d, top - d], [r + d, feet - d], [r, feet]], dark, edge);
  const colorWash = g.createLinearGradient(0, top, 0, feet);
  colorWash.addColorStop(0, pressed ? light : face);
  colorWash.addColorStop(1, dark);
  poly(g, [[l, top], [r, top], [r, feet], [l, feet]], colorWash, pressed ? '#fff1ca' : edge);
  g.fillStyle = pressed ? '#fff1ca' : edge; g.fillRect(l + 4, top + 4, 3, 3);
  line(g, [[l + 4, feet - 4], [r - 4, feet - 4]], pressed ? '#fff1ca' : edge, pressed ? 2.3 : 1);
  const center = (l + r) / 2, width = r - l - 6;
  label(g, name, center, y - 5, '#fff', '740 12px system-ui', 'center', width);
  label(g, cap, center, y + 10, pressed ? '#fff0c3' : '#d6e8ec', '700 8px system-ui', 'center', width);
}
function paint(g, layout) {
  const {w, h, tasks} = layout;
  const scale = Math.min(devicePixelRatio || 1, 2.5), bw = Math.round(w * scale), bh = Math.round(h * scale);
  if (scene.width !== bw) scene.width = bw;
  if (scene.height !== bh) scene.height = bh;
  g.setTransform(bw / w, 0, 0, bh / h, 0, 0);
  const glow = g.createLinearGradient(0, 0, w, h);
  glow.addColorStop(0, '#213943'); glow.addColorStop(0.56, '#152b33'); glow.addColorStop(1, '#101d26');
  g.fillStyle = glow; g.fillRect(0, 0, w, h);
  const vanish = [w * 0.61, 8];
  for (let i = 0; i <= 10; i++) line(g, [vanish, [i * w / 10, h]], '#36515a');
  for (const [name, y, fill] of [
    ['01 / 收件层 · INTAKE', 28, '#304b57'],
    ['02 / 作品轨 · WORK', 111, '#294a44'],
    ['03 / 媒体岔线 · MEDIA', 193, '#4a4238'],
    ['04 / 录音档案 · RECORD', 275, '#3e3853'],
  ]) {
    poly(g, [[9, y + 10], [w - 18, y + 10], [w - 6, y + 63], [18, y + 63]], fill, '#6a8b90');
    line(g, [[18, y + 63], [w - 6, y + 63], [w - 10, y + 66], [20, y + 66]], '#8da9a8');
    label(g, name, 14, y - 4, '#efeee1', '700 11px system-ui', 'left', w - 33);
  }
  const intake = tasks.find(t => t.id === 'packet-' + active().packet);
  for (const [i, axis] of axes.entries()) {
    const target = tasks.find(t => t.id === axis + '-' + active().draft[active().packet][axis]);
    if (!target) continue;
    const sx = intake.x - 8 + 8 * i, sy = 94 + 5 * i, trunk = w - 16 + 4 * i, bend = target.y - 27;
    const path = [[sx, 89], [sx, sy], [trunk, sy], [trunk, bend], [target.x, bend], [target.x, target.y - 21]];
    line(g, path, '#101923', 4.4);
    line(g, path, palette[target.color][0], 1.6);
  }
  tasks.forEach(t => tile(g, t));
  label(g, '线路只显示草稿 / ROUTES ARE YOUR CHOICES', 14, h - 22, '#d0dfdf', '700 9px system-ui', 'left', w - 29);
}
function fallback() {
  scene.dataset.targets = '[]';
  scene.hidden = true;
  $('fallback').hidden = false;
}
function draw() {
  hitLayout = null;
  if (!painter || forced.matches) { fallback(); return; }
  scene.hidden = false;
  const {width, height} = scene.getBoundingClientRect();
  const layout = geometry(width, height);
  if (!layout) { fallback(); return; }
  $('fallback').hidden = true;
  paint(painter, layout);
  scene.dataset.targets = JSON.stringify(layout.publicTargets);
  hitLayout = layout;
}
scene.addEventListener('click', event => {
  if (!hitLayout || scene.hidden || forced.matches) return;
  const r = scene.getBoundingClientRect();
  if (r.width !== hitLayout.w || r.height !== hitLayout.h) return;
  hitLayout.actions.get(hitLayout.regions.pick(event.clientX - r.left, event.clientY - r.top))?.();
});
function queueDraw() {
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); });
}
if (globalThis.ResizeObserver) {
  const observer = new ResizeObserver(queueDraw);
  observer.observe(scene.parentElement);
  observer.observe(scene);
} else globalThis.addEventListener('resize', queueDraw);
forced.addEventListener?.('change', draw);
rebuild();
update();
