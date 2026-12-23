import {
  emptyDualClockDraft, inspectDualClock, gradeDualClock, dualClockPlan,
} from './dual-clock-model.js';
import {renderOverdubSamples} from './overdub-handoff-audio.js';

const STATIONS = [
  {id:'tempo', number:'01', badge:'BPM', title:'节拍钟', task:'选速度，锁定四分音符所占的时间。',
    options:[
      {value:500000, label:'120 BPM', detail:'每四分音符 500,000 µs'},
      {value:600000, label:'100 BPM', detail:'每四分音符 600,000 µs'},
    ]},
  {id:'division', number:'02', badge:'PPQ', title:'MIDI 刻度台', task:'选网格分辨率，同时决定音符 tick 坐标怎样写。',
    options:[
      {value:'480', label:'480 PPQ · 原刻度', detail:'起点与时值的 tick 数不变'},
      {value:'960-scaled', label:'960 PPQ · 重写坐标', detail:'起点与时值的 tick 数都乘 2'},
      {value:'960-header-only', label:'960 PPQ · 只改设置', detail:'保留旧起点与时值的 tick 数'},
    ]},
  {id:'take', number:'03', badge:'48k', title:'采样闸', task:'决定已就位的 R2 叠录如何进入交班稿。只改起点的选项不会改变片段长度。',
    options:[
      {value:'preserve', label:'保留样本帧', detail:'就用批准后的位置，不再移轨'},
      {value:'snap', label:'贴最近八分音符线', detail:'逐个挪动起点，片段长度不变'},
    ]},
];
const pitches = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch = n => pitches[n % 12] + (Math.floor(n / 12) - 1);
const numbers = new Intl.NumberFormat('en-US');
const fmt = n => numbers.format(n);
const signed = n => n > 0 ? '+' + fmt(n) : n < 0 ? '−' + fmt(-n) : '0';
const stationMarkup = STATIONS.map(({id,number,badge,title}) =>
  `<button type="button" class="odc-station" data-odc-field="${id}"
        aria-pressed="false" aria-controls="odc-edit-${id}">
      <span class="odc-station-index" aria-hidden="true">${number} · <span class="odc-station-state">待写</span></span>
      <span class="odc-plinth" aria-hidden="true"><span>${badge}</span></span>
      <span class="odc-station-title">${title}</span>
    </button>`).join('');
const editorMarkup = STATIONS.map(({id,title,number,task,options}) =>
  `<section id="odc-edit-${id}" class="odc-editor" aria-labelledby="odc-editor-title-${id}" hidden>
      <p class="odc-cap">${number} / WRITE</p>
      <h4 id="odc-editor-title-${id}">${title}</h4>
      <p class="odc-tip">${task}</p>
      <div class="odc-options" role="group" aria-label="${title}候选">
        ${options.map(({value,label,detail})=>
          `<button type="button" class="odc-option" data-odc-field="${id}" data-odc-value="${value}" aria-pressed="false">
              <strong>${label}</strong><span>${detail}</span>
            </button>`).join('')}
      </div>
      <button type="button" class="odc-write odc-action" data-odc-field="${id}" disabled>写入${title}</button>
    </section>`).join('');

export function mountDualClock(root,{proof,isCurrent,onClose}) {
  // A read-only known enum combination validates the receipt shape. The
  // authorization is the host's live lease, not the result of this probe.
  const seed = inspectDualClock(proof,{tempo:500000,division:'480',take:'preserve'});
  if (!seed || !isCurrent()) throw new TypeError('A current overdub handoff is required.');
  const doc = root.ownerDocument, win = doc.defaultView;
  const make = (tag,content) => {
    const node = doc.createElement(tag);
    if (content !== undefined) node.textContent=content;
    return node;
  };
  const force = win.matchMedia('(forced-colors: active)');
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)');
  const Audio = win.AudioContext || win.webkitAudioContext;
  let canvasAvailable = false;
  try { canvasAvailable=!!doc.createElement('canvas').getContext('2d'); } catch {}
  const flat = () => !canvasAvailable || force.matches;
  let reading = flat() || !Audio;
  let field = 'tempo', candidate = null, disposed = false;
  let draft = emptyDualClockDraft(), comparison = null, plan = null, playing = null, cursorFrame = 0;
  const listeners = new win.AbortController();
  const listen = (element,event,handler) => element.addEventListener(event,handler,{signal:listeners.signal});

  root.innerHTML = `
    <header class="odc-top">
      <div><p class="odc-cap">CWP / GRID + SAMPLE · S06</p>
        <h3 id="odc-title" tabindex="-1">MIDI 与采样双时钟台</h3></div>
      <button type="button" class="odc-close">返回加录交班单</button>
      <p class="odc-origin"></p>
    </header>
    <div class="odc-bay">
      <section class="odc-card odc-brief" aria-labelledby="odc-brief-title">
        <p class="odc-cap">A / TARGET · 48 kHz</p>
        <h4 id="odc-brief-title">同一段音乐，两把时间尺</h4>
        <p>把可编辑底轨写成 MIDI tick，同时保留原样本位置。R2 叠录的整体对齐已经做完，交班应保留各片段原本的抢拍、拖拍和长度。</p>
        <dl class="odc-target">
          <div><dt>第二组底轨双音</dt><dd class="odc-bed-target"></dd></div>
          <div><dt>已对齐的 R2 起点</dt><dd class="odc-take-target"></dd></div>
        </dl>
        <p class="odc-tip">PPQ 是每四分音符的 tick 数，不是速度。480 PPQ 下半拍为 240 tick。把四分音符时长乘上「tick ÷ PPQ」可算出墙钟时间，再以每秒 48,000 帧换算。</p>
      </section>
      <section class="odc-card" aria-labelledby="odc-stations-title">
        <p class="odc-cap">B / ALIGNMENT DECK</p>
        <h4 id="odc-stations-title">走过三个工作台</h4>
        <p class="odc-tip">先选候选，再按「写入」。灯亮表示已填，不表示通过。打开或选候选都不会播放。</p>
        <div class="odc-stage" role="group" aria-label="节拍钟、MIDI 刻度台、采样闸">${stationMarkup}</div>
        <p class="odc-flat-note" hidden>当前为平面操作。三座工作台与下方事件读数仍可使用。</p>
        <div class="odc-editors">${editorMarkup}</div>
        <p class="odc-status" role="status" aria-atomic="true"></p>
      </section>
    </div>
    <section class="odc-card odc-monitor" aria-labelledby="odc-monitor-title">
      <p class="odc-cap">C / INSPECT · SHARED ZERO</p>
      <h4 id="odc-monitor-title">用共同采样尺对照</h4>
      <p class="odc-tip">方块表示事件跨度，不是波形。两条底轨写法可能听起来完全相同；用网格和采样读数核对，而不是用听感猜设置。</p>
      <dl class="odc-draft">
        ${STATIONS.map(({id,title})=>
          `<div><dt>${title}</dt><dd class="odc-current" data-odc-field="${id}" data-odc-value="">未写入</dd></div>`).join('')}
      </dl>
      <div class="odc-timeline" aria-hidden="true">
        <div class="odc-axis"><span>0 · 样本帧</span><span class="odc-frames"></span></div>
        <div class="odc-lanes">
          <div class="odc-lane"><span>参考 · MIDI</span><div class="odc-bars" data-odc-lane="source-bed"></div></div>
          <div class="odc-lane"><span>草稿 · MIDI</span><div class="odc-bars" data-odc-lane="draft-bed"></div></div>
          <div class="odc-lane"><span>参考 · R2</span><div class="odc-bars" data-odc-lane="source-take"></div></div>
          <div class="odc-lane"><span>草稿 · R2</span><div class="odc-bars" data-odc-lane="draft-take"></div></div>
          <div class="odc-cursor" hidden></div>
        </div>
      </div>
      <div class="odc-reading" role="region" aria-label="草稿事件读数">
        <p class="odc-reading-state">写齐三项后，读出草稿的 tick 与样本帧。</p>
        <div class="odc-tables" hidden>
          <table><caption>MIDI 底轨 · 半开区间 [起点, 终点)</caption>
            <thead><tr><th scope="col">音高</th><th scope="col">tick</th><th scope="col">样本帧</th></tr></thead>
            <tbody class="odc-bed-rows"></tbody></table>
          <table><caption>R2 叠录 · 样本帧 [起点, 终点)</caption>
            <thead><tr><th scope="col">音高</th><th scope="col">参考</th><th scope="col">草稿</th></tr></thead>
            <tbody class="odc-take-rows"></tbody></table>
        </div>
      </div>
      <div class="odc-controls" role="group" aria-label="草稿试听控制">
        <button type="button" class="odc-reading-mode" aria-pressed="false">只读事件</button>
        <button type="button" class="odc-audition" disabled>试听当前草稿</button>
        <button type="button" class="odc-stop" disabled>停止试听</button>
      </div>
      <p class="odc-audio-status" data-odc-playback="idle" role="status" aria-atomic="true"></p>
    </section>
    <section class="odc-card odc-handoff" aria-labelledby="odc-review-title">
      <p class="odc-cap">D / HANDOFF CHECK</p>
      <h4 id="odc-review-title">复核两把时间尺</h4>
      <p class="odc-tip">分别核对速度、PPQ 写法和 R2 的帧位置；不需要播放就能提交。</p>
      <button type="button" class="odc-check odc-action" disabled>核对双时钟草稿</button>
      <section class="odc-receipt" tabindex="-1" aria-label="本地复核结果" hidden>
        <h5 class="odc-outcome"></h5><ul class="odc-scores"></ul>
        <button type="button" id="odc-hybrid-delivery-open" class="odc-action" aria-controls="odc-hybrid-delivery-panel" aria-expanded="false" hidden disabled>接续：MIDI＋PCM 同源交班包</button>
      </section>
      <section id="odc-hybrid-delivery-panel" aria-label="MIDI 与 PCM 同源交班包" hidden></section>
      <p class="odc-foot">课程背景：<a href="https://college.berklee.edu/courses/cw-261" target="_blank" rel="noopener noreferrer">Berklee CW-261</a> 的 MIDI／音频混合制作与律动量化。本台仅复核两份原创模拟材料的编辑策略；核对通过后可另开交班封装，手动下载本地文件。不接入 DAW，也不修改原交班单。</p>
    </section>`;
  const q = selector => root.querySelector(selector), all = selector => [...root.querySelectorAll(selector)];
  const stations = all('.odc-station'), options = all('.odc-option'), writes = all('.odc-write'), editors = all('.odc-editor');
  const currents = all('.odc-current'), check = q('.odc-check'), audition = q('.odc-audition'), stop = q('.odc-stop');
  const readMode = q('.odc-reading-mode'), status = q('.odc-status'), audioStatus = q('.odc-audio-status');
  const receipt = q('.odc-receipt'), scores = q('.odc-scores'), caption = q('.odc-outcome'), cursor = q('.odc-cursor');
  const caseName = seed.caseId === 'guide' ? '潮灯' : '雨线';
  q('.odc-origin').textContent = `${caseName} · 当前 R2 · 整轨已移 ${signed(proof.placement)} 帧 · ${fmt(seed.frames)} 帧`;
  const secondBed = proof.bed.find(event => event.at > 0);
  q('.odc-bed-target').textContent = `距零点的第一条八分音符线（240 / 480 tick）落在第 ${fmt(secondBed.at)} 帧；片段长 ${fmt(secondBed.length)} 帧。`;
  q('.odc-take-target').textContent = proof.take.map(event=>fmt(event.at)).join(' ／ ') + ' 帧';
  q('.odc-frames').textContent = fmt(seed.frames);
  root.dataset.odcCase = seed.caseId;
  const live = () => !disposed && !doc.hidden && !root.hidden && root.isConnected && isCurrent();
  const trusted = event => event.isTrusted === true && live();
  const stationOf = key => STATIONS.find(entry=>entry.id===key);
  const optionOf = (key,value) => stationOf(key).options.find(entry=>entry.value===value);
  const optionButtons = key => options.filter(button=>button.dataset.odcField===key);
  function announce(message) { status.textContent=message; }
  function audioMessage(state,message) {
    audioStatus.dataset.odcPlayback=state; audioStatus.textContent=message;
  }
  function layout() {
    root.dataset.odcLayout = flat() ? 'flat' : 'spatial';
    q('.odc-flat-note').hidden = !flat();
  }
  function drawRail(lane,events) {
    const strip = q(`[data-odc-lane="${lane}"]`);
    const bars = events.map(({at,length,midi},i)=>{
      const block=make('span');
      block.className='odc-span';
      block.style.setProperty('--odc-start',100*at/seed.frames+'%');
      block.style.setProperty('--odc-duration',100*length/seed.frames+'%');
      if (lane.endsWith('bed')) block.classList.add(i%2 ? 'odc-secondary' : 'odc-primary');
      block.title = `${pitch(midi)} [${fmt(at)}, ${fmt(at+length)})`;
      return block;
    });
    strip.replaceChildren(...bars);
  }
  drawRail('source-bed',proof.bed);
  drawRail('source-take',proof.take);
  function eventsRow(event,tick,original) {
    const {track,at,length,midi}=event;
    const row = make('tr');
    Object.assign(row.dataset,{odcTrack:track,odcAt:String(at),odcLength:String(length),odcMidi:String(midi)});
    if (tick) Object.assign(row.dataset,{odcTick:String(tick.tick),odcTickLength:String(tick.length)});
    const heading = make('th',pitch(midi)); heading.scope='row'; row.append(heading);
    row.append(make('td',tick ? `${fmt(tick.tick)}–${fmt(tick.tick+tick.length)}` : `${fmt(original.at)}–${fmt(original.at+original.length)}`),
      make('td',`${fmt(at)}–${fmt(at+length)}`));
    return row;
  }
  function redraw() {
    comparison=inspectDualClock(proof,draft);
    plan=comparison ? dualClockPlan(proof,draft) : null;
    const state = q('.odc-reading-state');
    q('.odc-tables').hidden = !comparison;
    q('.odc-bed-rows').replaceChildren(...(comparison?.bed.map((event,i)=>eventsRow(event,comparison.bedTicks[i]))??[]));
    q('.odc-take-rows').replaceChildren(...(comparison?.take.map((event,i)=>eventsRow(event,null,proof.take[i]))??[]));
    drawRail('draft-bed', comparison?.bed ?? []);
    drawRail('draft-take', comparison?.take ?? []);
    state.textContent = comparison
      ? `${comparison.ppq} PPQ · 每四分音符 ${fmt(comparison.tempo)} µs。起点计入区间，终点不计入。`
      : '写齐三项后，读出草稿的 tick 与样本帧。';
    for (const node of currents) {
      const id=node.dataset.odcField, value=draft[id];
      node.dataset.odcValue=value === null ? '' : String(value);
      node.textContent=optionOf(id,value)?.label??'未写入';
    }
    for (const button of stations) {
      const id=button.dataset.odcField;
      button.dataset.odcWritten=String(draft[id]!==null);
      button.querySelector('.odc-station-state').textContent=draft[id]===null?'待写':'已写';
    }
    check.disabled = !comparison;
    updateTransport();
  }
  function paintEditor(key) {
    for (const button of stations) button.setAttribute('aria-pressed',String(button.dataset.odcField===key));
    for (const section of editors) section.hidden=section.id!==`odc-edit-${key}`;
    for (const button of options) button.setAttribute('aria-pressed',
      String(button.dataset.odcField===key && button.dataset.odcValue===String(candidate)));
    for (const button of writes) button.disabled=button.dataset.odcField!==key || candidate===null;
  }
  function enterStation(key,focus) {
    field=key;
    candidate=null;
    paintEditor(key);
    if (focus) optionButtons(key)[0].focus();
  }
  // A current trusted successful check, not displayed result text, leases
  // packaging. Rechecking the same object also revokes an async child mount.
  let acceptedClockDraft=null,deliveryMount=null,deliveryModule=null,deliveryEpoch=0;
  const deliveryGate=q('#odc-hybrid-delivery-open'),deliveryPanel=q('#odc-hybrid-delivery-panel');
  function currentClockDraft() {
    return live() && acceptedClockDraft===draft ? acceptedClockDraft : null;
  }
  function closeDelivery({revoke=true,focus=false}={}) {
    deliveryEpoch+=1;
    if(revoke)acceptedClockDraft=null;
    const child=deliveryMount;deliveryMount=null;child?.dispose();
    deliveryPanel.hidden=true;deliveryPanel.removeAttribute('aria-busy');deliveryPanel.replaceChildren();
    deliveryGate.setAttribute('aria-expanded','false');
    deliveryGate.hidden=deliveryGate.disabled=!currentClockDraft();
    if(focus&&!deliveryGate.hidden)deliveryGate.focus();
  }
  function loadDelivery() {
    if(deliveryModule)return deliveryModule;
    const css=doc.createElement('link');
    css.rel='stylesheet';css.href=new URL('./hybrid-delivery-view.css',import.meta.url).href;
    const styled=new Promise((resolve,reject)=>{
      css.addEventListener('load',resolve,{once:true});css.addEventListener('error',reject,{once:true});
    });
    doc.head.append(css);
    deliveryModule=Promise.all([styled,import('./hybrid-delivery-view.js')])
      .then(([,mod])=>mod).catch(error=>{css.remove();deliveryModule=null;throw error;});
    return deliveryModule;
  }
  async function openDelivery(event) {
    if(!trusted(event))return;
    const approved=currentClockDraft();
    if(!approved||!deliveryPanel.hidden)return;
    cancelAudio('进入交班封装，已停止双时钟试听。');
    const opened=++deliveryEpoch;
    const valid=()=>deliveryEpoch===opened&&currentClockDraft()===approved&&!deliveryPanel.hidden&&deliveryPanel.isConnected;
    const title=make('h4','正在打开同源交班包…');title.tabIndex=-1;
    deliveryPanel.hidden=false;deliveryPanel.setAttribute('aria-busy','true');deliveryPanel.replaceChildren(title);
    deliveryGate.setAttribute('aria-expanded','true');title.focus();
    try {
      const mod=await loadDelivery();
      if(!valid())return;
      deliveryPanel.removeAttribute('aria-busy');
      deliveryMount=mod.mountHybridDelivery(deliveryPanel,{proof,clockDraft:approved,isCurrent:valid,
        onClose:()=>{if(valid())closeDelivery({revoke:false,focus:true});}});
    } catch {
      if(!valid())return;
      closeDelivery({revoke:false,focus:true});
      announce('交班封装暂未加载，双时钟核对结果未改变，可重试。');
    }
  }
  function clearResult() {
    closeDelivery();
    receipt.hidden=true; delete receipt.dataset.odcOutcome; scores.replaceChildren(); caption.textContent='';
  }
  function updateTransport() {
    root.dataset.odcMode=reading ? 'event-reading' : 'audio';
    readMode.setAttribute('aria-pressed',String(reading)); readMode.disabled=!Audio;
    audition.disabled=reading || !Audio || !!playing || !plan;
    stop.disabled=!playing;
  }
  function unlink(session,{stopSource=true}={}) {
    if (session.stateChange) session.context?.removeEventListener('statechange',session.stateChange);
    if (session.source) {
      if (session.ended) session.source.removeEventListener('ended',session.ended);
      if (stopSource) { try { session.source.stop(); } catch {} }
      try { session.source.disconnect(); } catch {}
    }
    try {
      if (session.context && session.context.state!=='closed') void session.context.close().catch(()=>{});
    } catch {}
  }
  function hideCursor() {
    if (cursorFrame) win.cancelAnimationFrame(cursorFrame);
    cursorFrame=0; cursor.hidden=true;
  }
  function cancelAudio(reason='已停止试听。') {
    const session=playing;
    playing=null; hideCursor();
    if (session) {
      unlink(session);
      audioMessage('stopped',reason);
    }
    if (!disposed) updateTransport();
  }
  function drawCursor(session) {
    if (playing!==session || reduced.matches || flat() || !live()) { hideCursor(); return; }
    const progress=(session.context.currentTime-session.at)*session.rate/session.frames;
    cursor.style.setProperty('--odc-cursor',Math.max(0,Math.min(1,progress))*100+'%');
    cursor.hidden=false;
    cursorFrame=win.requestAnimationFrame(()=>drawCursor(session));
  }
  async function play() {
    if (!live() || playing || reading || !Audio || !plan || !comparison) return;
    if(!deliveryPanel.hidden)closeDelivery({revoke:false});
    const session={plan, rate:comparison.rate, frames:comparison.frames, context:null,source:null,ended:null,stateChange:null,at:0};
    playing=session;
    audioMessage('pending','正在准备试听…'); updateTransport();
    try {
      const context=session.context=new Audio({sampleRate:session.rate,latencyHint:'interactive'});
      if (context.state!=='running') await context.resume();
      if (playing!==session) return;
      if (!live()) { cancelAudio(); return; }
      if (context.state!=='running') throw new Error('Audio context unavailable');
      const native=context.createBuffer(1,session.frames,session.rate);
      native.copyToChannel(renderOverdubSamples(session.plan),0);
      const source=session.source=context.createBufferSource();
      source.buffer=native; source.connect(context.destination);
      session.ended = event => {
        if (!event.isTrusted || playing!==session) return;
        if (!live() || context.state!=='running') { cancelAudio(); return; }
        playing=null; hideCursor(); unlink(session,{stopSource:false});
        audioMessage('ended','试听自然结束；未改动草稿或复核记录。'); updateTransport();
      };
      source.addEventListener('ended',session.ended);
      session.stateChange=()=>{
        if (playing===session && context.state!=='running') cancelAudio('音频已中断；事件读数仍可使用。');
      };
      context.addEventListener('statechange',session.stateChange);
      session.at=context.currentTime+.03;
      source.start(session.at);
      audioMessage('playing','正在试听当前 MIDI 底轨与 R2 叠录。');
      drawCursor(session);
    } catch {
      if (playing!==session) return;
      playing=null; hideCursor(); unlink(session);
      audioMessage('unavailable','此处未能开始试听；事件读数和书面复核仍可使用。');
      updateTransport();
    }
  }

  for (const button of stations) listen(button,'click',event=>{
    if (!trusted(event)) return;
    enterStation(button.dataset.odcField,true);
    announce(stationOf(field).task);
  });
  for (const button of options) listen(button,'click',event=>{
    if (!trusted(event) || button.dataset.odcField!==field) return;
    const value=stationOf(field).options.find(entry=>String(entry.value)===button.dataset.odcValue);
    if (!value) return;
    candidate=value.value;
    paintEditor(field);
    announce(`候选：${value.label}。尚未写入。`);
  });
  for (const button of writes) listen(button,'click',event=>{
    if (!trusted(event) || button.dataset.odcField!==field || !optionOf(field,candidate)) return;
    cancelAudio('写入变更，已停止旧草稿试听。');
    clearResult();
    const label=optionOf(field,candidate).label;
    draft={...draft,[field]:candidate};
    const next=STATIONS[STATIONS.findIndex(station=>station.id===field)+1]?.id;
    enterStation(field,false);
    redraw();
    if (next) stations.find(station=>station.dataset.odcField===next).focus();
    else if (!check.disabled) check.focus();
    else stations.find(station=>draft[station.dataset.odcField]===null)?.focus();
    announce(`已写入：${label}。`);
  });
  listen(check,'click',event=>{
    if (!trusted(event) || !comparison) return;
    const grade=gradeDualClock(proof,draft);
    if (!grade.complete) return;
    clearResult();
    scores.replaceChildren(...STATIONS.map(({id,title})=>{
      const pass=grade.checks[id]===true;
      const line=make('li',`${title} · ${pass?'通过':'待改'}：${grade.feedback[id]}`);
      line.className='odc-score'; line.dataset.odcField=id; line.dataset.odcCorrect=String(pass);
      return line;
    }));
    caption.textContent=grade.passed ? '两把时间尺都对齐了' : '还有一项或多项需要改写';
    receipt.dataset.odcOutcome=grade.passed?'pass':'retry';
    receipt.hidden=false;
    if(grade.passed){acceptedClockDraft=draft;deliveryGate.hidden=deliveryGate.disabled=false;}
    receipt.focus();
  });
  listen(deliveryGate,'click',event=>{void openDelivery(event);});
  listen(audition,'click',event=>{ if (trusted(event)) void play(); });
  listen(stop,'click',event=>{ if (trusted(event)) { cancelAudio(); audition.focus(); } });
  listen(readMode,'click',event=>{
    if (!trusted(event) || !Audio) return;
    reading=!reading;
    if (reading) cancelAudio('已切换为静默读事件。');
    audioMessage('idle',reading ? '当前只读事件。' : '试听须手动开始。');
    updateTransport();
  });
  listen(q('.odc-close'),'click',event=>{
    if (!trusted(event)) return;
    cancelAudio(); onClose();
  });
  listen(force,'change',()=>{
    if (disposed) return;
    layout();
    if (force.matches) {
      reading=true; cancelAudio('已切换到高对比度的静默读数。');
      audioMessage('idle','当前只读事件。'); updateTransport();
    }
  });
  listen(reduced,'change',()=>{
    if (reduced.matches) hideCursor();
    else if (playing?.source) drawCursor(playing);
  });
  listen(doc,'visibilitychange',()=>{ if (doc.hidden){closeDelivery();cancelAudio('页面不可见，已停止试听。');} });
  listen(win,'blur',()=>cancelAudio('窗口失去焦点，已停止试听。'));
  listen(win,'pagehide',()=>{closeDelivery();cancelAudio();});
  layout();
  enterStation(field,false);
  redraw();
  audioMessage('idle',reading ? '当前只读事件。' : '试听须手动开始。');
  q('#odc-title').focus();

  return {dispose(){
    if (disposed) return;
    disposed=true; listeners.abort(); cancelAudio(); clearResult();
    root.replaceChildren();
    delete root.dataset.odcCase; delete root.dataset.odcLayout; delete root.dataset.odcMode;
  }};
}
