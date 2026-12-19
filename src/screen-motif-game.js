import { getStudy, emptyDraft, update, grade, auditionPlan } from './screen-motif-model.js';
import { screenMotifScoreDesk } from './screen-motif-score-desk.js';
import { createScreenMotifHandoff } from './screen-motif-handoff.js';
import { createScreenMotifTransport } from './screen-motif-audio.js';
import { projectScreenMotifScore, hitScreenMotifScore, drawScreenMotifScore,
  projectScreenMotifScene, hitScreenMotifScene, drawScreenMotifScene } from './screen-motif-scene.js';

const get = key => document.getElementById('sma-' + key);
const select = ['shot','marker','field','value','visual-only'].map(get);
const [shotSelect, markerSelect, fieldSelect, valueSelect, visualOnly] = select;
const modeButtons = [...document.querySelectorAll('[data-study]')];
const canvas = get('canvas');
const scoreCanvas = get('score-canvas');
const stations = [...document.querySelectorAll('[data-note-slot]')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const forced = matchMedia('(forced-colors: active)');
let ctx,scoreCtx,scoreProjection;
try { ctx = canvas.getContext('2d'); } catch { /* native controls remain usable */ }
try { scoreCtx = scoreCanvas?.getContext('2d'); } catch { /* native stations remain usable */ }
const text = (key, str) => { const el = get(key); if (el && el.textContent !== str) el.textContent = str; };
const option = (val, label) => { const o = document.createElement('option'); o.value = val; o.textContent = label; return o; };
const opts = (el, data, chosen) => {
  el.replaceChildren(...data.map(([val,label]) => option(val,label)));
  if (chosen !== undefined && data.some(([key]) => String(key) === String(chosen))) el.value = chosen;
};
const names = { reference: '原主题', a: '镜头 A', b: '镜头 B', both: '两镜联放' };
const colors = { wood: '木音', bow: '弓音', felt: '毡槌音', glass: '玻璃音' };
const tone = m => ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][m%12] + (Math.floor(m/12)-1);
const fields = [['start','乐句起点'],['instrument','编配音色'],...[0,1,2,3].map(i => ['n'+i,'第 '+(i+1)+' 个音'])];
const startButtons = { reference: 'play-fixed', a: 'play-a', b: 'play-b', both: 'play-both' };
let id = 'guide', study = getStudy(id), draft = emptyDraft(id), activeShot = 'a', activeMarker = '', field = 'start';
try {
  visualOnly.checked = JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted === true;
} catch { /* a private browser can still use the studio */ }
let version = 0, transportVersion = 0, active, frame = 0, projection, visits = new Set();
const transport = createScreenMotifTransport(() => {
  if (!active) return;
  stop();
  text('status', '声音中断，未记入本次完整试听。声音恢复后请重新播放。');
});

const mainGrade = () => grade(id,draft);
const scene = () => study.scenes.find(s => s.id === activeShot);
function showProof() {
  const have = ['a','b'].filter(key => visits.has(key)).length;
  const progress = visualOnly.checked ? '已完整呈现 ' : '已完整播放 ';
  const prefix = visualOnly.checked ? '仅画面与谱面：' : '';
  text('play-proof', prefix + progress + have + '/2 个镜头。' +
    (have < 2 ? '仅完整播放当前版本才会计入。' : '可以校验当前谱稿。'));
  get('check').disabled = Boolean(active) || !mainGrade().complete || have !== 2;
  get('stop').disabled = !active;
  showHandoff();
  for(const k of ['a','b','both'])text(startButtons[k],visualOnly.checked
    ? (k==='both'?'连看两镜':'看画面 '+k.toUpperCase())
    : (k==='both'?'连播两个镜头':'试听镜头 '+k.toUpperCase()));
  text(startButtons.reference,visualOnly.checked?'读原动机':'听原动机');
}
function showHandoff() {
  const midi=get('export-midi'),cues=get('export-cues'),output=get('handoff-preview');
  if(!midi||!cues||!output)return;
  const complete=Boolean(mainGrade().complete);
  midi.disabled=cues.disabled=!complete||Boolean(active);
  if (!complete) {
    output.textContent='写完两镜的音高、乐句起点和音色后，可预览文件内容。';
    text('handoff-status','当前草稿未写完，不会生成文件。');
    return;
  }
  const review=get('result'),state=review.dataset.modality;
  const proof=state==='audio'?'本版已做声音版软件核对':
    state==='visual'?'本版已做仅谱面与画面软件核对':'本版尚未做软件核对';
  const status=review.dataset.passed==='true'?'（符合本题）':review.dataset.passed==='false'?'（继续修订）':'';
  const title=document.createElement('strong');
  title.textContent='练习草稿 · '+proof+status;
  const plan=auditionPlan(id,draft,'both'), list=document.createElement('ul');
  for (const spot of plan.scenes) {
    const item=document.createElement('li'),notes=plan.events.filter(n=>n.scene===spot.id);
    const cue=spot.anchors.find(a=>a.id===spot.cueAnchorId),cueAt=notes.at(-1).atMs;
    item.textContent=spot.label+'：'+notes.map(n=>tone(n.midi)).join(' / ')+
      '；末音起音：本镜 '+(cueAt-spot.baseMs)+' ms，连播 '+cueAt+' ms。委托动作「'+cue.label+
      '」本镜 '+(cue.startMs-spot.baseMs)+'–'+(cue.endMs-spot.baseMs)+' ms，不含结束时刻。';
    list.append(item);
  }
  output.replaceChildren(title,list);
  text('handoff-status',active?'播放结束或停止后可下载。':'可分别下载当前练习草稿；文件不带听过或外部审阅凭证。');
}
function saveHandoff(kind,event) {
  if(!event.isTrusted||active||!mainGrade().complete)return;
  const bundle=createScreenMotifHandoff(id,draft);
  const file=bundle?.files?.[kind], data=file?.bytes ?? file?.text;
  if(!file||!data){text('handoff-status','这份草稿暂不能生成交付文件。');return;}
  let url,anchor;
  try {
    url=URL.createObjectURL(new Blob([data],{type:file.mime}));
    anchor=document.createElement('a');
    anchor.href=url;anchor.download=file.filename;anchor.hidden=true;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    text('handoff-status','已请求下载 '+file.filename+'。请在浏览器下载列表中查看。');
  } catch {
    text('handoff-status','浏览器未能启动下载，当前草稿未改变。');
  } finally {
    anchor?.remove();
    if(url)setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
}
function clearResult() {
  get('result').hidden = true;
  get('result').replaceChildren();
  delete get('result').dataset.passed;
  delete get('result').dataset.modality;
}
function actualView() {
  const play=active?.picture ?? null;
  return { activeShot:play?.shot ?? activeShot,
    activeMarker:play&&play.shot!==activeShot?'':activeMarker,play,reducedMotion:reduced.matches,
    forcedColors:forced.matches };
}
function redraw() {
  if (!ctx) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  const dpr = Math.max(1, Math.min(1.65, devicePixelRatio || 1, 1440 / rect.width));
  const w = Math.round(rect.width), h = Math.round(rect.height);
  if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
    canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const view = actualView();
  projection = projectScreenMotifScene(w,h,study,view);
  drawScreenMotifScene(ctx,projection,study,view);
}
function scoreTrack() { return screenMotifScoreDesk(id,draft,activeShot); }
function presentDesk() {
  const track=scoreTrack(), container=get('score-text');
  if(!track||!container)return;
  const selectedNote=/^n[0-3]$/.test(field)?Number(field.slice(1)):null;
  const next=document.createElement('ol');
  track.notes.forEach((n,index)=>{
    const item=document.createElement('li');
    let description=n.midi===null?'未写入音高':tone(n.midi);
    if(n.startTick!==null&&n.endTick!==null){
      description+=' · '+(n.midi===null?'预留第 ':'本镜第 ')+n.startTick+' 格起，时长 '+(n.endTick-n.startTick)+' 格';
    } else if(n.midi!==null)description+=' · 未放置到本镜时间尺';
    item.textContent='第 '+(index+1)+' 音：'+description;
    next.append(item);
    if(stations[index]) {
      stations[index].setAttribute('aria-pressed',String(index===selectedNote));
      stations[index].setAttribute('aria-label','编辑第 '+(index+1)+' 音，'+description);
    }
  });
  container.replaceChildren(next);
  redrawScore();
}
function redrawScore() {
  if(!scoreCtx||scoreCanvas.hidden)return;
  const track=scoreTrack(), rect=scoreCanvas.getBoundingClientRect();
  if(!track||rect.width<2||rect.height<2)return;
  const w=Math.round(rect.width),h=Math.round(rect.height);
  const dpr=Math.max(1,Math.min(1.65,devicePixelRatio||1,1440/w));
  if(scoreCanvas.width!==Math.round(w*dpr)||scoreCanvas.height!==Math.round(h*dpr)){
    scoreCanvas.width=Math.round(w*dpr);scoreCanvas.height=Math.round(h*dpr);
  }
  scoreCtx.setTransform(dpr,0,0,dpr,0,0);
  const view={track,selectedNote:/^n[0-3]$/.test(field)?Number(field.slice(1)):null};
  scoreProjection=projectScreenMotifScore(w,h,scene(),view);
  drawScreenMotifScore(scoreCtx,scoreProjection,view);
}
function selectDeskNote(index) {
  if(!Number.isInteger(index)||index<0||index>3)return;
  field='n'+index;
  syncSelect();
}
function stop() {
  transportVersion++;
  cancelAnimationFrame(frame);
  active = null;
  transport.stop();
  text('playhead','时间尺待命。');
  showProof();
  redraw();
}
function newDraft() {
  stop();
  version++;
  visits = new Set();
  clearResult();
  showProof();
}
function syncSelect() {
  const s = scene(), data = draft[activeShot];
  shotSelect.value = activeShot;
  opts(markerSelect,s.anchors.map(a => [a.id, a.label + ' · 第 ' + a.startTick + '–' + (a.endTick-1) + ' 格']),activeMarker);
  activeMarker = markerSelect.value;
  fieldSelect.value = field;
  const unset = ['','未设置'];
  if (field === 'start') opts(valueSelect,[unset,...s.startSlots.map(i=>[i,'起点第 '+i+' 格'])], data.start ?? '');
  else if (field === 'instrument') opts(valueSelect,[unset,...s.palette.map(k => [k,colors[k] ?? k])],data.instrument ?? '');
  else opts(valueSelect,[unset,...Array.from({length:study.midi.max-study.midi.min+1},(_,i)=>{
    const m=i+study.midi.min;return [m,tone(m)];
  })],data.pitches[Number(field.slice(1))] ?? '');
  enableEdits();
  presentDesk();
  const point = s.anchors.find(a=>a.id===activeMarker);
  const publicAnchor = s.anchors.find(a=>a.id===s.cueAnchorId);
  text('status', (point ? '已标记画面动作「'+point.label+'」。' : '请选择画面动作。') +
    '本镜头要求主题末音起音落在「'+publicAnchor.label+'」，不以音尾判定。');
  redraw();
}
function enableEdits() {
  const saved=draft[activeShot], prior=field==='start'?saved.start:
    field==='instrument'?saved.instrument:saved.pitches[Number(field.slice(1))];
  get('commit').disabled=valueSelect.value===''||String(prior)===valueSelect.value;
  get('clear').disabled=prior===null;
}
function writeDraftRows() {
  const rows = study.scenes.map(s=>{
    const entry=draft[s.id], item=document.createElement('li'), title=document.createElement('strong');
    title.textContent=s.label; item.append(title);
    const detail=document.createElement('span');
    detail.textContent='：起点 '+(entry.start ?? '未设置')+' 格 · '+(colors[entry.instrument] ?? '未设置音色')+
      ' · '+entry.pitches.map(p=>p===null?'—':tone(p)).join(' / ')+
      '；范围 '+tone(s.range.min)+'–'+tone(s.range.max)+'；每格 '+s.tickMs+' 毫秒';
    item.append(detail);
    return item;
  });
  get('draft').replaceChildren(...rows);
}
function renderReference() {
  const plan = auditionPlan(id,draft,'reference');
  const origin = plan.events[0]?.startTick ?? 0;
  text('summary', '原主题（音名 @ 相对格）：' +
    plan.events.map(n=>tone(n.midi)+' @ '+(n.startTick-origin)).join(' · ') +
    '。可移调，但要保留相邻三段的方向和准确半音差，以及相对格位置。');
}
function chooseStudy(next) {
  if (!['guide','transfer'].includes(next)) return;
  id = next; study = getStudy(id); draft = emptyDraft(id); activeShot = 'a'; field = 'start'; activeMarker = '';
  newDraft();
  for (const button of modeButtons) button.setAttribute('aria-pressed',String(button.dataset.study===id));
  text('mode-note', id==='guide' ? '引导：选取画面动作，在当地时间轴放置乐句，试听再校验。' :
    '独立迁移：两镜与原主题已更换。此题不沿用引导草稿。');
  opts(shotSelect,study.scenes.map(s=>[s.id,s.label]),activeShot);
  opts(fieldSelect, fields, field);
  syncSelect(); writeDraftRows(); renderReference(); showProof();
}
function pickShot(key, marker) {
  if (!study.scenes.some(s=>s.id===key)) return;
  activeShot=key;activeMarker=marker ?? '';syncSelect();
}
function commit(clear=false) {
  const raw = clear ? '' : valueSelect.value;
  const edit = { scene:activeShot, type:field.startsWith('n')?'pitch':field, value:raw===''?null:
    field==='instrument'?raw:Number(raw) };
  if (edit.type==='pitch') edit.index=Number(field.slice(1));
  const next = update(id,draft,edit);
  if (!next || next===draft) {
    text('status', clear?'没有可清空的设置。':'选择值后再写入谱稿。');return;
  }
  draft = next;
  newDraft();syncSelect();writeDraftRows();
  text('status','已写入当前镜头。旧版试听不用于新版校验。');
  valueSelect.focus({preventScroll:true});
}
function completion(run) {
  if (active!==run || run.revision!==version || document.hidden) return;
  // A reference take never substitutes for either of the player's takes.
  const keys = run.scope==='reference'?[]:run.scope==='both'?['a','b']:[run.scope];
  const missing = keys.filter(key=>!run.shots.has(key));
  if (!missing.length) for (const key of keys) visits.add(key);
  stop();
  text('status',missing.length?'有镜头的画面动作未能呈现，不用这段作证据。请重新播放相应镜头。':
    run.scope==='reference'?'参考主题播放完毕。':
      (run.visual?'已呈现画面与谱稿。':'当前版本播放完毕。'));
}
function progress(run) {
  if (active!==run) return;
  const elapsed = run.elapsedMs();
  if (!Number.isFinite(elapsed) || document.hidden) {
    stop();
    text('status','播放已中断，未记入本次证据。可手动重新播放。');
    return;
  }
  if (elapsed>=run.plan.durationMs) { completion(run);return; }
  const s = run.plan.scenes.find(x=>elapsed>=x.baseMs&&elapsed<x.endMs);
  run.picture = s?.id === 'reference' || !s ? null : { shot:s.id, localMs:elapsed-s.baseMs };
  let cueWitness = null;
  if (run.picture) {
    const local = Math.floor(run.picture.localMs/s.tickMs);
    const anchor = s.anchors.find(a=>local>=a.startTick&&local<a.endTick);
    text('playhead',s.label+' · 第 '+local+' / '+s.tickCount+' 格'+(anchor?' · '+anchor.label:''));
    if(anchor?.id===s.cueAnchorId)cueWitness=s.id;
  } else text('playhead',run.scope==='reference'?'正在播放原主题。':'进入下一个镜头前的间隔。');
  redraw();
  if(cueWitness)run.shots.add(cueWitness);
  frame=requestAnimationFrame(()=>progress(run));
}
async function play(scope) {
  const plan = auditionPlan(id,draft,scope), visual = visualOnly.checked;
  if (!plan || (!visual&&!plan.events.length)) {
    text('status','先给镜头写入起点、音高和音色，或显式选择只看画面与谱稿。');return;
  }
  if (scope==='reference'&&visual) {
    text('status','画面与谱面模式：请查看原主题音名和相对格，不记为已聆听。');
    const summary=get('summary');summary.tabIndex=-1;summary.focus();return;
  }
  if (scope!=='reference' && !mainGrade().complete) {
    text('status','请先完成两镜头的音高、起点与音色，不完整的谱稿不能作为校验证据。');return;
  }
  stop();
  const token=transportVersion, run={scope,revision:version,plan,visual,picture:null,shots:new Set()};
  active=run;showProof();
  text('status',visual ? '开始查看画面与谱稿。' : '正在开启声音…');
  try {
    if (visual) {
      const t=performance.now();run.elapsedMs=()=>performance.now()-t;
    } else {
      const audio = await transport.start(plan);
      if (token!==transportVersion||active!==run) return;
      if (!audio) throw Error('No active output');
      run.elapsedMs=audio.elapsedMs;
    }
    if (token!==transportVersion||active!==run||document.hidden) { if (active===run) stop(); return; }
    text('status', (visual?'查看：':'试听：')+names[scope]+'。');
    progress(run);
  } catch {
    if (active!==run) return;
    stop();text('status','未能开启声音。可重试，或显式选择只看画面与谱稿（不计试听）。');
  }
}
function showResult() {
  if (get('check').disabled) return;
  const score=mainGrade(), result=get('result'), heading=document.createElement('h3');
  heading.textContent=(visualOnly.checked?'画面与谱面校验 · ':'配乐校验 · ')+(score.passed?'符合本题要求':'继续修订');
  const ul=document.createElement('ul');
  function row(label,pass) { const li=document.createElement('li');li.textContent=label+'：'+(pass?'符合':'需修订');ul.append(li); }
  for(const s of study.scenes){
    const outcome=score.scenes[s.id],label=s.label;
    row(label+' · 相邻音程方向和半音数',outcome.identity);
    row(label+' · 最后一音起音与画面动作',outcome.timing);
    row(label+' · 音域与可用音色',outcome.range&&outcome.palette);
  }
  row('两镜确实移到了不同的起始音',score.transpositionContrast);
  row('两镜音色形成对照',score.contrast);
  const note=document.createElement('p');
  note.textContent='本题只核对动机、动作锚点与编配限制，不评导演意图、美感或真实制作水平。';
  result.replaceChildren(heading,ul,note);
  result.dataset.passed=String(score.passed);
  result.dataset.modality=visualOnly.checked?'visual':'audio';
  result.hidden=false;
  showHandoff();
  heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'nearest'});
}
for(const b of modeButtons)b.addEventListener('click',()=>chooseStudy(b.dataset.study));
shotSelect.addEventListener('change',()=>pickShot(shotSelect.value));
markerSelect.addEventListener('change',()=>{activeMarker=markerSelect.value;syncSelect();});
fieldSelect.addEventListener('change',()=>{field=fieldSelect.value;syncSelect();});
valueSelect.addEventListener('change',enableEdits);
visualOnly.addEventListener('change',()=>{newDraft();text('status',visualOnly.checked?'已切换为只看画面与谱稿。':'已返回声音试听模式。');});
get('commit').addEventListener('click',()=>commit());
get('clear').addEventListener('click',()=>commit(true));
get('reset').addEventListener('click',()=>chooseStudy(id));
for(const [scope,key] of Object.entries(startButtons))get(key)?.addEventListener('click',()=>play(scope));
get('stop').addEventListener('click',()=>{stop();text('status','已停止；未完成的这条不计入。');});
get('check').addEventListener('click',showResult);
get('export-midi')?.addEventListener('click',e=>saveHandoff('midi',e));
get('export-cues')?.addEventListener('click',e=>saveHandoff('cues',e));
canvas.addEventListener('click',event=>{
  if (!ctx||!projection||active) return;
  const rect=canvas.getBoundingClientRect();
  const hit=hitScreenMotifScene(projection,event.clientX-rect.left,event.clientY-rect.top);
  if (hit?.kind==='shot') pickShot(hit.value);
  if (hit?.kind==='marker') pickShot(activeShot,hit.value);
});
canvas.addEventListener('keydown',event=>{
  if (active||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
    pickShot(activeShot==='a'?'b':'a');return;
  }
  const anchors=scene().anchors, at=anchors.findIndex(a=>a.id===activeMarker);
  const i=(at+anchors.length+(event.key==='ArrowDown'?1:-1))%anchors.length;
  pickShot(activeShot,anchors[i].id);
});
for(const button of stations)button.addEventListener('click',()=>selectDeskNote(Number(button.dataset.noteSlot)));
scoreCanvas?.addEventListener('click',event=>{
  if(!scoreProjection||scoreCanvas.hidden)return;
  const rect=scoreCanvas.getBoundingClientRect();
  const t=hitScreenMotifScore(scoreProjection,event.clientX-rect.left,event.clientY-rect.top);
  if(t?.kind==='note')selectDeskNote(t.index);
});
scoreCanvas?.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();
  const index=/^n[0-3]$/.test(field)?Number(field.slice(1)):null;
  selectDeskNote(event.key==='Home'?0:event.key==='End'?3:index===null?0:
    (index+(event.key==='ArrowLeft'?3:1))%4);
});
const lifecycle = () => { if(active){stop();text('status','已离开本页，播放已停止；可手动重来。');} };
window.addEventListener('pagehide',lifecycle);
document.addEventListener('visibilitychange',()=>{if(document.hidden)lifecycle();});
function updateRenderingPreference() {
  const nativeOnly = !ctx || forced.matches;
  canvas.hidden=nativeOnly;
  get('fallback').hidden=!nativeOnly;
  const hints=get('stage-keys');
  if(hints)hints.hidden=nativeOnly;
  if(!nativeOnly)redraw();
  if(scoreCanvas){
    const nativeScore=!scoreCtx||forced.matches;
    scoreCanvas.hidden=nativeScore;
    get('score-fallback').hidden=!nativeScore;
    get('score-key').hidden=nativeScore;
    if(!nativeScore)redrawScore();
  }
}
reduced.addEventListener('change',redraw);forced.addEventListener('change',updateRenderingPreference);
if(ctx && typeof ResizeObserver==='function')new ResizeObserver(redraw).observe(canvas);
else window.addEventListener('resize',redraw);
if(scoreCtx&&typeof ResizeObserver==='function')new ResizeObserver(redrawScore).observe(scoreCanvas);
else window.addEventListener('resize',redrawScore);
updateRenderingPreference();
chooseStudy('guide');
