import { getStudy, projectToSource, emptyDraft, update, grade, auditionPlan } from './picture-recut-alignment-model.js';
import { createPictureRecutTransport } from './picture-recut-alignment-audio.js';
import { projectPictureRecutAlignment, drawPictureRecutAlignment, hitPictureRecutAlignment } from './picture-recut-alignment-scene.js';

const $ = id => document.getElementById('pra-' + id);
const stationNames = { picture: '看片台', align: '对位台', review: '回看席' };
const cutNames = { original: '旧版', revised: '改剪' };
const panels = Object.keys(stationNames);
const caseButtons = [...document.querySelectorAll('button[data-pra-case]')];
const canvas = $('canvas'), stage = $('stage-shell');
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const forcedColors = matchMedia('(forced-colors: active)');
const listen = (media, handler) => {
  if (media.addEventListener) media.addEventListener('change', handler);
  else media.addListener?.(handler);
};
const opt = (value, title) => new Option(title, value);
const numericOptions = (min, max) => Array.from({ length: max - min + 1 }, (_, i) => opt(String(min + i), String(min + i) + ' 帧'));
const create = (tag, text = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const text = (name, value) => { const el = $(name); if (el) el.textContent = value; };
const status = message => text('status', message);
const audioStatus = message => text('audio-status', message);
const blank = title => opt('', title);
const displayAssignment = value => value === null ? '未写入' : value === 'drop' ? '已明确撤下' : value + ' 帧';
const valueString = value => value === null ? '' : String(value);
function parseFrame(value) {
  if (value === '' || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
}

let study, draft, station, destination, opened, cut, frame, cueId, revision;
let proof, play, lastPresentation, raf = null, epoch = 0;
let ctx = null, projection = null, camera = 'side', hovered = null;
const transport = createPictureRecutTransport(() => interrupt('声音播放被中断；本次未计入完整呈现。'));
const visualOnly = () => $('visual-only').checked;
const modality = () => visualOnly() ? 'visual' : 'audio';
const allowed = () => opened ? panels : ['picture'];
const active = name => station === name && opened;
const fullDraft = () => [...Object.values(draft.cues), draft.bedStart, draft.bedEnd, draft.bedJoin].every(value => value !== null);

function validProof(which) {
  const saved = proof[which];
  return saved?.modality === modality() && (which === 'original' || saved.revision === revision);
}
function showProof() {
  const wording = which => validProof(which) ? '已呈现' : '未完整呈现';
  text('proof', '旧版混合：' + wording('original') + '；当前改剪草稿混合：' + wording('revised') + '。');
  $('check').disabled = !active('review') || !!play || !fullDraft() || !validProof('original') || !validProof('revised');
}
function removeResult() {
  const result = $('result');
  result.hidden = true;
  delete result.dataset.passed;
  const list = $('result-items');
  if (list) list.replaceChildren(); else result.replaceChildren();
}
function showDraft() {
  const list = create('ul');
  for (const c of study.cues) list.append(create('li', c.label + '：' + displayAssignment(draft.cues[c.id])));
  const join = study.joinOptions.find(x => x.id === draft.bedJoin)?.label ?? '未写入';
  list.append(create('li', '底声起点：' + displayAssignment(draft.bedStart) + '；末点（不含）：' + displayAssignment(draft.bedEnd) + '；接缝：' + join));
  $('draft').replaceChildren(list);
  showProof();
}
function showStory() {
  const area = $('storyboard');
  area.replaceChildren();
  if (!opened) return;
  for (const key of ['original','revised']) {
    const heading = create('h3', cutNames[key] + '镜头 · ' + study.fps + ' fps');
    const list = create('ol');
    for (const row of study[key].shots) {
      const entry = create('li', row.label + '：序列帧 [' + row.atFrame + '，' + row.endFrame + ')；源帧 [' + row.sourceFrom + '，' + row.sourceTo + ')');
      Object.assign(entry.dataset, {cut:key,shot:row.id,sourceFrom:String(row.sourceFrom),sourceTo:String(row.sourceTo),atFrame:String(row.atFrame),endFrame:String(row.endFrame)});
      list.append(entry);
    }
    area.append(heading,list);
  }
  const shotName = id => study.original.shots.find(row => row.id === id)?.label ?? id;
  const anchors = create('ul');
  for (const c of study.cues) anchors.append(create('li', c.label + '：' + shotName(c.shot) + ' 源帧 ' + c.sourceFrame));
  const {start,end} = study.bed;
  anchors.append(create('li', '底声从 ' + shotName(start.shot) + ' 源帧 ' + start.sourceFrame + ' 到 ' + shotName(end.shot) + ' 源帧 ' + end.sourceFrame + '（不含），原剪辑只有一次起音。'));
  area.append(create('h3','旧版对位用到的源帧'),anchors);
}
function updateFrame() {
  const control = $('frame');
  control.disabled = !opened || !!play;
  control.max = String(study[cut].totalFrames - 1);
  control.value = String(frame);
  const coordinate = opened ? projectToSource(study.id, cut, frame) : null;
  const name = coordinate ? study[cut].shots.find(row => row.id === coordinate.shot)?.label : null;
  const description = coordinate
    ? cutNames[cut] + '序列第 ' + frame + ' 帧 · 镜头 ' + name + ' 的源帧 ' + coordinate.sourceFrame + '。'
    : '先打开源片，才可读取成片帧与源帧。';
  text('frame-state', description);
  control.setAttribute('aria-valuetext', description);
}
function selectFrame(value) {
  if (!opened || play || !Number.isSafeInteger(value)) return;
  frame = Math.min(study[cut].totalFrames - 1, Math.max(0, value));
  updateFrame();
  paint();
}
function selectCut(value) {
  if (!opened || play || !Object.hasOwn(cutNames, value)) return;
  cut = value;
  $('cut').value = cut;
  frame = Math.min(frame, study[cut].totalFrames - 1);
  showStory();
  updateFrame();
  paint();
}
function showCueSelection() {
  $('cue').value = cueId;
  $('cue-frame').value = valueString(draft.cues[cueId]);
}
function showBedSelection() {
  $('bed-start').value = valueString(draft.bedStart);
  $('bed-end').value = valueString(draft.bedEnd);
  $('bed-join').value = valueString(draft.bedJoin);
}
function configureInputs() {
  const end = study.revised.totalFrames;
  $('station').replaceChildren(blank('未选'), ...panels.map(key => opt(key,stationNames[key])));
  $('station').value = destination;
  $('cue').replaceChildren(...study.cues.map(c => opt(c.id, c.label)));
  $('cue-frame').replaceChildren(blank('未写入'), ...numericOptions(0, end - 1), opt('drop', '明确撤下'));
  $('bed-start').replaceChildren(blank('选择起帧'), ...numericOptions(0, end - 1));
  $('bed-end').replaceChildren(blank('选择末帧（不含）'), ...numericOptions(1, end));
  $('bed-join').replaceChildren(blank('选择接缝'), ...study.joinOptions.map(o => opt(o.id, o.label)));
  showCueSelection();
  showBedSelection();
}
function showStation({focus = false} = {}) {
  for (const key of panels) {
    $(key + '-panel').hidden = key !== station;
  }
  text('arrival', stationNames[station]);
  $('read').disabled = !(station === 'picture' && !opened);
  $('cut').disabled = !opened || !!play;
  $('go').disabled = !allowed().includes(destination);
  for (const item of $('station').options) item.disabled = !allowed().includes(item.value);
  for (const name of ['play-original', 'play-draft']) $(name).disabled = !active('review') || !!play;
  $('stop').disabled = !active('review') || !play;
  showProof();
  showStory();
  updateFrame();
  paint();
  if (focus) $('arrival').focus();
}
function chooseDestination(value) {
  if (value !== '' && !allowed().includes(value)) {
    $('station').value = destination;
    return;
  }
  destination = value;
  $('station').value = destination;
  $('go').disabled = !allowed().includes(destination);
  paint();
}
function go() {
  if (!allowed().includes(destination)) return;
  if (station !== destination) {
    if (play) interrupt('离开了回看席；本次未计入完整呈现。');
    station = destination;
    status('已到达' + stationNames[station] + '。');
  }
  showStation({focus:true});
}
function openReel() {
  if (station !== 'picture' || opened) return;
  opened = true;
  status('已打开源片；现在可逐帧查看并前往其他工作台。');
  showStation();
}
function selectCue(value) {
  if (!active('align') || !Object.hasOwn(draft.cues, value)) return;
  cueId = value;
  showCueSelection();
  paint();
}
function applyDraft(next) {
  if (!next) return false;
  if (next.bedStart === draft.bedStart && next.bedEnd === draft.bedEnd && next.bedJoin === draft.bedJoin &&
      Object.keys(draft.cues).every(key => next.cues[key] === draft.cues[key])) return false;
  if (play) interrupt('草稿已变更；本次未计入完整呈现。');
  draft = next;
  revision++;
  proof.revised = null;
  if (lastPresentation?.plan.cut === 'revised') clearTimeline();
  removeResult();
  showDraft();
  paint();
  return true;
}
function saveCue(clear = false) {
  if (!active('align')) return;
  const selected = $('cue-frame').value;
  const value = clear ? null : selected === 'drop' ? 'drop' : parseFrame(selected);
  if (!clear && value === null) return status('请先选择成片帧，或明确撤下，再写入。');
  const changed = applyDraft(update(study.id, draft, {type:'cue', cue:cueId, value}));
  showCueSelection();
  status(changed ? (clear ? '已清除此项草稿。' : '已写入此响点。') : '此响点没有变更。');
}
function saveBed() {
  if (!active('align')) return;
  const start = parseFrame($('bed-start').value), end = parseFrame($('bed-end').value), join = $('bed-join').value;
  if (start === null || end === null || !join || end <= start) {
    status('请填写起帧、其后的不含末帧和接缝。底声草稿尚未改变。');
    return;
  }
  const values = {bedStart:start,bedEnd:end,bedJoin:join};
  let next = draft;
  for (const [type,value] of Object.entries(values)) {
    next = update(study.id, next, {type,value});
    if (!next) break;
  }
  status(applyDraft(next) ? '已一并写入底声起点、末点和接缝。' : '底声草稿没有变更。');
}
function clearTimeline() {
  lastPresentation = null;
  const list = $('event-timeline');
  list.hidden = true;
  list.replaceChildren();
  text('playhead', '播放头尚未运行。');
}
function showTimeline(run) {
  const list = $('event-timeline');
  list.replaceChildren();
  const events = create('ol');
  for (const e of run.plan.events) {
    const name = study.cues.find(c => c.id === e.id)?.label ?? (e.id === 'bed-b' ? '底声 · 第二起音' : '底声');
    const li = create('li', name + '：成片 [' + e.startFrame + '，' + e.endFrame + ')');
    Object.assign(li.dataset, {
      id:e.id,voice:e.voice,startFrame:String(e.startFrame),endFrame:String(e.endFrame),
      startSample:String(e.startSample),endSample:String(e.endSample)
    });
    events.append(li);
  }
  list.append(events);
  if (!run.plan.events.length) list.append(create('p','当前范围内没有已写入的声音事件。'));
  list.hidden = false;
}
function cancelActive() {
  const old = play;
  play = null;
  epoch++;
  if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
  transport.stop();
  return old;
}
function interrupt(message = '已停止；本次未计入完整呈现。') {
  if (!play) return;
  cancelActive();
  clearTimeline();
  audioStatus(message);
  showStation();
}
function notePlayback(run, elapsed) {
  const next = Math.min(run.plan.totalFrames - 1, Math.max(0, Math.floor(elapsed * run.plan.fps / 1000)));
  if (next !== run.clockFrame) {
    run.clockFrame = next;
    text('playhead', cutNames[run.plan.cut] + '序列第 ' + next + ' 帧（' + run.plan.fps + ' fps）');
    paint();
  }
}
function finish(run) {
  const { plan } = run;
  const fullyCovered = run.bins.size === run.binCount && run.seen.size === plan.events.length;
  const qualified = fullyCovered && plan.scope === 'mix' && run.modality === modality() &&
    (plan.cut === 'original' || run.revision === revision);
  if (qualified) proof[plan.cut] = { modality:run.modality, revision:run.revision };
  cancelActive();
  lastPresentation = run;
  audioStatus(qualified ? '混合已完整呈现。' : !fullyCovered ? '呈现已结束，但未观察到完整时间范围。本次不计入完整呈现。' : '单独声部呈现结束；送验仍须完整呈现混合。');
  showStation();
}
function reviewFrame(stamp, token) {
  raf = null;
  const run = play;
  if (!run || token !== epoch) return;
  if (document.hidden || !active('review')) {
    interrupt('画面离开前台；本次未计入完整呈现。');
    return;
  }
  const elapsed = run.modality === 'visual' ? stamp - run.startStamp : run.sound?.elapsedMs?.();
  if (typeof elapsed !== 'number' || !Number.isFinite(elapsed)) {
    interrupt('播放时钟不可用；本次未计入完整呈现。');
    return;
  }
  if (elapsed >= 0) {
    if (elapsed < run.plan.durationMs) {
      run.bins.add(Math.floor(elapsed / 160));
      for (const e of run.plan.events) if (elapsed >= e.startMs && elapsed < e.endMs) run.seen.add(e.id);
    }
    notePlayback(run, elapsed);
  }
  if (elapsed >= run.plan.durationMs) { finish(run); return; }
  raf = requestAnimationFrame(t => reviewFrame(t, token));
}
async function beginReview(which) {
  if (!active('review') || play || document.hidden) return;
  const plan = auditionPlan(study.id, draft, which, $('mode').value);
  if (!plan) return;
  const token = ++epoch;
  const run = play = { plan, modality:modality(), revision, startStamp:performance.now(), clockFrame:null,
    binCount:Math.ceil(plan.durationMs / 160), bins:new Set(), seen:new Set(), sound:null };
  clearTimeline();
  audioStatus(run.modality === 'visual' ? '正在呈现事件，不播放声音。' : '正在准备声音。');
  showStation();
  if (run.modality === 'audio') {
    try { run.sound = await transport.start(plan); }
    catch { if (play === run && epoch === token) interrupt('无法启动声音。可改用仅看事件，再重新呈现。'); return; }
    if (play !== run || token !== epoch) return;
    if (!run.sound) { interrupt('声音未启动。可改用仅看事件，再重新呈现。'); return; }
    audioStatus('正在呈现声音。');
  }
  showTimeline(run);
  paint();
  raf = requestAnimationFrame(t => reviewFrame(t, token));
}
function changeModality() {
  if (play) interrupt('呈现方式改变；请用同一种方式重新完整回看。');
  proof = {original:null,revised:null};
  clearTimeline();
  removeResult();
  showStation();
}
function changeScope() {
  if (play) interrupt('声音范围改变；本次未计入完整呈现。');
  clearTimeline();
  showStation();
}
function check() {
  if (!active('review') || play || !fullDraft() || !validProof('original') || !validProof('revised')) return;
  const judgment = grade(study.id,draft);
  if (!judgment?.complete) return;
  const rows = [
    ['cuePositions','保留响点的帧位'], ['removed','移除响点的处置'],
    ['bedPlacement','底声起止位置'], ['bedContinuity','底声接缝的连续性']
  ];
  const result = $('result');
  const list = $('result-items') ?? create('ul');
  let heading = $('result-heading');
  if (!heading) {
    heading = create('h3','本次校验结果');
    heading.id = 'pra-result-heading';
    heading.tabIndex = -1;
    list.id = 'pra-result-items';
    result.replaceChildren(heading,list);
  }
  list.replaceChildren(...rows.map(([key,title]) => {
    const row = create('li', title + (judgment[key] ? '：符合' : '：需调整'));
    row.dataset.check = key;
    return row;
  }));
  result.dataset.passed = String(judgment.passed);
  result.hidden = false;
  heading.focus();
}
function reset(caseId) {
  const next = getStudy(caseId);
  if (!next) return;
  cancelActive();
  study = next; draft = emptyDraft(study.id); revision = 0;
  station = 'picture'; destination = ''; opened = false; cut = 'original'; frame = 0; cueId = study.cues[0].id;
  proof = {original:null,revised:null}; hovered = null;
  for (const b of caseButtons) b.setAttribute('aria-pressed', String(b.dataset.praCase === study.id));
  $('cut').value = cut; $('mode').value = 'mix'; $('visual-only').checked = false;
  text('brief', study.brief);
  configureInputs();
  clearTimeline();
  removeResult();
  showDraft();
  audioStatus('尚未呈现。');
  status('请先打开源片。');
  showStation();
}
function paint() {
  if (!ctx || !study || canvas.hidden) return;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;
  const dpr = Math.min(1.5, globalThis.devicePixelRatio || 1);
  const pw = Math.max(1, Math.round(w*dpr)), ph = Math.max(1, Math.round(h*dpr));
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  const shown = play ?? lastPresentation;
  const view = { station,destination,allowedStations:allowed(),opened,cut,frame,cueId,draft,
    plan:shown?.plan ?? null,playCut:shown?.plan.cut ?? null,clockFrame:shown?.clockFrame ?? null,
    camera,focus:hovered,reducedMotion:prefersReducedMotion.matches };
  projection = projectPictureRecutAlignment(w,h,study,view);
  if (!projection) return;
  ctx.setTransform(pw/w,0,0,ph/h,0,0);
  drawPictureRecutAlignment(ctx,projection,study,view);
}
function setupRenderer() {
  const wasFocused = document.activeElement === canvas;
  try { ctx = forcedColors.matches ? null : canvas.getContext('2d'); }
  catch { ctx = null; }
  canvas.hidden = !ctx;
  $('fallback').hidden = !!ctx;
  $('stage-keys').hidden = !ctx;
  stage.dataset.renderer = ctx ? 'canvas' : 'native';
  stage.dataset.ready = 'true';
  stage.setAttribute('aria-busy','false');
  $('camera').disabled = !ctx;
  text('visual-status', ctx ? '片场已就绪，原生工作台同样可用。' : '使用原生工作台完成全部操作。');
  if (!ctx) {
    projection = null;
    if (wasFocused) $('stage-title').focus();
  }
  paint();
}
function hitAt(e) {
  if (!projection || canvas.hidden) return null;
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * canvas.clientWidth / r.width;
  const y = (e.clientY - r.top) * canvas.clientHeight / r.height;
  return hitPictureRecutAlignment(projection,x,y);
}
canvas.addEventListener('click', e => {
  const hit = hitAt(e);
  if (!hit) return;
  if (hit.kind === 'station') chooseDestination(hit.value);
  else if (hit.kind === 'cut') selectCut(hit.value);
  else if (hit.kind === 'step') selectFrame(frame + (hit.value === 'prev' ? -1 : 1));
  else if (hit.kind === 'shot' && opened && !play) {
    const row = study[cut].shots.find(x => x.id === hit.value);
    if (row) selectFrame(row.atFrame);
  } else if (hit.kind === 'cue') selectCue(hit.value);
});
canvas.addEventListener('pointermove', e => {
  const hit = hitAt(e);
  if (hit?.kind !== hovered?.kind || hit?.value !== hovered?.value) {
    hovered = hit;
    canvas.style.cursor = hit ? 'pointer' : '';
    paint();
  }
});
canvas.addEventListener('pointerleave', () => { hovered = null; canvas.style.cursor = ''; paint(); });
for (const b of caseButtons) b.addEventListener('click', () => { if (b.dataset.praCase !== study.id) reset(b.dataset.praCase); });
$('station').addEventListener('change', e => chooseDestination(e.target.value));
$('go').addEventListener('click',go);
$('read').addEventListener('click',openReel);
$('cut').addEventListener('change',e => selectCut(e.target.value));
$('frame').addEventListener('input',e => selectFrame(parseFrame(e.target.value)));
$('cue').addEventListener('change',e => selectCue(e.target.value));
$('write-cue').addEventListener('click',() => saveCue());
$('clear-cue').addEventListener('click',() => saveCue(true));
$('write-bed').addEventListener('click',saveBed);
$('camera').addEventListener('change',e => { camera = e.target.value; hovered = null; paint(); });
$('play-original').addEventListener('click',() => void beginReview('original'));
$('play-draft').addEventListener('click',() => void beginReview('revised'));
$('stop').addEventListener('click',() => interrupt());
$('mode').addEventListener('change',changeScope);
$('visual-only').addEventListener('change',changeModality);
$('check').addEventListener('click',check);
$('reset').addEventListener('click',() => reset(study.id));
listen(prefersReducedMotion,paint);
listen(forcedColors,setupRenderer);
window.addEventListener('resize',paint);
if (typeof ResizeObserver === 'function') new ResizeObserver(paint).observe(canvas);
document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt('画面离开前台；本次未计入完整呈现。'); });
window.addEventListener('pagehide', () => interrupt('页面已离开；本次未计入完整呈现。'));
reset('guide');
setupRenderer();
