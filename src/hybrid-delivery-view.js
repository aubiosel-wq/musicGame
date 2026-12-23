import {
  emptyHybridDeliveryDraft, inspectHybridDelivery, gradeHybridDelivery, createHybridDeliveryArchive,
} from './hybrid-delivery-model.js';

const STATIONS = [
  {
    id:'midiEnd', key:'midi', number:'01', badge:'EOT', title:'MIDI 终点刻印',
    task:'决定底轨 MIDI 的文件终止点。两种写法都保留全部音符，区别在最后一音之后。',
    options:[
      {value:'session-end', label:'保留会话终点', detail:'随共同时间窗写到会话结束'},
      {value:'last-note', label:'在末音后结束', detail:'把文件终点设在最后一音结束处'},
    ],
  },
  {
    id:'audioOrigin', key:'audio', number:'02', badge:'WAV', title:'叠录零点对齐',
    task:'决定 WAV 从原会话哪一帧起收录。裁去首事件前的静默后，再把文件放到共同零点，就会改变叠录相对底轨的位置。',
    options:[
      {value:'session-zero', label:'从会话零点开始', detail:'保留共用原点与完整采样长度'},
      {value:'trim-leading', label:'从首事件开始', detail:'裁去叠录首事件之前的静默'},
    ],
  },
];
const numbers=new Intl.NumberFormat('en-US');
const fmt=n=>numbers.format(n);
const range=(start,end)=>`[${fmt(start)}, ${fmt(end)})`;
const stationMarkup=STATIONS.map(({id,key,number,badge,title})=>
  `<button type="button" class="hbd-station" data-hbd-field="${id}" aria-pressed="false" aria-controls="hbd-edit-${key}">
     <span class="hbd-slot-label" aria-hidden="true">${number} · <span class="hbd-slot-state">待写</span></span>
     <span class="hbd-plinth" aria-hidden="true"><span>${badge}</span></span>
     <span class="hbd-slot-title">${title}</span>
   </button>`).join('');
const editorMarkup=STATIONS.map(({id,key,title,task,options})=>
  `<section id="hbd-edit-${key}" class="hbd-editor" aria-labelledby="hbd-edit-title-${key}" hidden>
       <h5 id="hbd-edit-title-${key}">${title}</h5>
       <p>${task}</p>
       <div class="hbd-options" role="group" aria-label="${title}候选">
         ${options.map(({value,label,detail})=>
           `<button type="button" class="hbd-option" data-hbd-field="${id}" data-hbd-value="${value}" aria-pressed="false">
                <strong>${label}</strong><span>${detail}</span>
             </button>`).join('')}
       </div>
       <button type="button" class="hbd-write hbd-action" data-hbd-field="${id}" data-hbd-value="" disabled>写入${title}</button>
   </section>`).join('');
const readingMarkup=STATIONS.map(({id,title})=>
  `<div class="hbd-reading-cell"><dt>${title}
       <span class="hbd-current" data-hbd-field="${id}" data-hbd-value="">未写入</span></dt>
       <dd data-hbd-metric="${id}"></dd></div>`).join('');

export function mountHybridDelivery(panel,{proof,clockDraft,isCurrent,onClose}) {
  const initial=emptyHybridDeliveryDraft();
  const source=inspectHybridDelivery(proof,clockDraft,initial);
  if (!source || typeof isCurrent!=='function' || !isCurrent() || typeof onClose!=='function') {
    throw new TypeError('A current reviewed dual-clock handoff is required.');
  }
  const doc=panel.ownerDocument,win=doc.defaultView;
  const listeners=new win.AbortController();
  const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:listeners.signal});
  const force=win.matchMedia('(forced-colors: active)');
  const flat=()=>force.matches || panel.closest('[data-odc-layout]')?.dataset.odcLayout==='flat';
  let disposed=false, draft=initial, field=STATIONS[0].id, candidate=null;
  let acceptedDraft=null, ticket=null;

  panel.innerHTML=`
    <header class="hbd-top">
      <div><p class="hbd-cap">CWP / SHARED WINDOW · S06</p>
        <h4 id="hbd-title" tabindex="-1">同源 MIDI＋PCM 交班台</h4></div>
      <button type="button" class="hbd-close">返回双时钟复核</button>
      <p class="hbd-origin"></p>
    </header>
    <p class="hbd-brief">同一份 R2 短作将分成可编辑的 MIDI 底轨与叠录 WAV。先决定两个文件如何保留这段会话的时间边界，再核对封包。</p>
    <div class="hbd-bay">
      <section class="hbd-card" aria-labelledby="hbd-stations-title">
        <p class="hbd-cap">A / SET THE BOUNDARIES</p>
        <h5 id="hbd-stations-title">两座封包工位</h5>
        <p>先选候选看读数，再按「写入」。候选本身不会修改已写草稿。</p>
        <div class="hbd-stage" role="group" aria-label="MIDI 终点刻印与叠录零点对齐">${stationMarkup}</div>
        <p class="hbd-flat-note" hidden>平面模式 · 两座工位与完整事件读数仍可使用。</p>
        <div class="hbd-editors">${editorMarkup}</div>
      </section>
      <section class="hbd-card" aria-labelledby="hbd-rails-title">
        <p class="hbd-cap">B / COMPARE WITH THE SESSION</p>
        <h5 id="hbd-rails-title">共同零点与会话终点</h5>
        <p class="hbd-baseline"></p>
        <p>底轨 MIDI 的 EOT 是文件终止标记，不是新的发声事件。WAV 文件窗口采用样本帧，终点不计入区间。</p>
        <div class="hbd-timeline" aria-hidden="true">
          <div class="hbd-axis"><span>会话 0 帧</span><span class="hbd-axis-end"></span></div>
          <div class="hbd-lanes">
            <div class="hbd-lane"><span>MIDI · 参照</span><div class="hbd-track" data-hbd-rail="midi-source"></div></div>
            <div class="hbd-lane"><span>MIDI · 对照</span><div class="hbd-track" data-hbd-rail="midi-draft"></div></div>
            <div class="hbd-lane"><span>WAV · 参照</span><div class="hbd-track" data-hbd-rail="audio-source"></div></div>
            <div class="hbd-lane"><span>WAV · 对照</span><div class="hbd-track" data-hbd-rail="audio-draft"></div></div>
          </div>
          <p class="hbd-rail-mode"></p>
        </div>
        <p class="hbd-preview" hidden></p>
        <dl class="hbd-reading" aria-label="已写入的封包边界">${readingMarkup}</dl>
      </section>
    </div>
    <section class="hbd-card hbd-handoff" aria-labelledby="hbd-review-title">
      <p class="hbd-cap">C / CHECK &amp; PACKAGE</p>
      <h5 id="hbd-review-title">核对封包草稿</h5>
      <p>通过后可另按按钮请求本地 ZIP 下载，包含 MIDI 底轨、R2 叠录 WAV 和交班清单。这里未向外部服务上传文件，也未检验 DAW 导入。</p>
      <div class="hbd-controls">
        <button type="button" class="hbd-check hbd-action" disabled>核对封包草稿</button>
        <button type="button" class="hbd-download hbd-action" disabled hidden>下载本地 ZIP</button>
      </div>
      <section class="hbd-result" tabindex="-1" aria-label="本地封包核对结果" hidden>
        <h6 class="hbd-outcome"></h6><ul class="hbd-scores"></ul>
        <button type="button" id="hbd-hybrid-receiving-open" class="hbd-action" aria-controls="hbd-hybrid-receiving-panel" aria-expanded="false" hidden disabled>接续：同源交班包收件核验</button>
      </section>
      <section id="hbd-hybrid-receiving-panel" aria-label="同源交班包收件核验" hidden></section>
      <p class="hbd-status" role="status" aria-atomic="true"></p>
    </section>`;

  const q=s=>panel.querySelector(s);
  const stations=new Map(),editors=new Map(),writes=new Map(),options=new Map();
  const check=q('.hbd-check'), download=q('.hbd-download'), result=q('.hbd-result');
  const announce=s=>{q('.hbd-status').textContent=s;};
  const live=()=>!disposed && !doc.hidden && !panel.hidden && panel.isConnected && isCurrent();
  const trusted=e=>e.isTrusted===true && live();
  const frameOfTick=tick=>tick*source.tempo*source.rate/(source.ppq*1000000);
  const midiReading=value=>value?.midiEndTick===null || !value ? '尚未写入 MIDI 的文件终点。'
    : `EOT 在 ${fmt(value.midiEndTick)} tick（${fmt(value.midiEndFrame)} 帧），末音结束后保留 ${fmt(value.midiEndFrame-frameOfTick(value.lastNoteTick))} 帧。`;
  const wavReading=value=>value?.audioOriginFrame===null || !value ? '尚未写入 WAV 的文件原点。'
    : `原会话取样窗 ${range(value.audioOriginFrame,value.frames)}，文件共 ${fmt(value.audioFrames)} 帧。若从共同零点放入，首事件落在 ${fmt(value.firstTakeFrame-value.audioOriginFrame)} 帧。`;
  const readingFor=(id,value)=>id==='midiEnd' ? midiReading(value) : wavReading(value);
  q('.hbd-origin').textContent=`${source.caseId==='guide'?'潮灯':'雨线'} · 当前 R2 · ${fmt(source.ppq)} PPQ · ${fmt(source.rate)} Hz`;
  q('.hbd-baseline').textContent=`会话范围 ${range(0,source.frames)} 帧；MIDI 末音止于 ${fmt(source.lastNoteTick)} tick（${fmt(frameOfTick(source.lastNoteTick))} 帧），会话止于 ${fmt(source.sessionEndTick)} tick；R2 首事件原在 ${fmt(source.firstTakeFrame)} 帧。`;
  q('.hbd-axis-end').textContent=`${fmt(source.frames)} 帧`;
  panel.dataset.hbdCase=source.caseId;
  panel.dataset.hbdPpq=String(source.ppq);
  function updateLayout() {
    panel.dataset.hbdLayout=flat() ? 'flat' : 'spatial';
    q('.hbd-flat-note').hidden=!flat();
  }
  function rail(key,end,materialStart,materialEnd) {
    const track=q(`[data-hbd-rail="${key}"]`);
    track.replaceChildren();
    if (end===null || !Number.isFinite(end)) return;
    const percent=x=>Math.max(0,Math.min(100,100*x/source.frames))+'%';
    const box=doc.createElement('span');
    box.className='hbd-window';
    box.style.width=percent(end);
    const active=doc.createElement('span');
    active.className='hbd-extent';
    active.style.left=percent(materialStart);
    active.style.width=percent(materialEnd-materialStart);
    track.append(box,active);
  }
  function draw() {
    const written=inspectHybridDelivery(proof,clockDraft,draft);
    const preview=candidate===null ? null : inspectHybridDelivery(proof,clockDraft,{...draft,[field]:candidate.value});
    const plotted=preview ?? written;
    rail('midi-source',source.frames,0,frameOfTick(source.lastNoteTick));
    rail('audio-source',source.frames,source.firstTakeFrame,source.takeEndFrame);
    rail('midi-draft',plotted?.midiEndFrame ?? null,0,frameOfTick(source.lastNoteTick));
    const shift=plotted?.audioOriginFrame ?? 0;
    rail('audio-draft',plotted?.audioFrames ?? null,source.firstTakeFrame-shift,source.takeEndFrame-shift);
    q('.hbd-rail-mode').textContent=preview ? '对照展示候选，尚未写入。图条表示范围，不是波形。' : '对照展示已写草稿。图条表示范围，不是波形。';
    q('.hbd-preview').hidden=!preview;
    q('.hbd-preview').textContent=preview ? `候选 · 尚未写入：${readingFor(field,preview)}` : '';
    for (const {id,options:choices} of STATIONS) {
      const value=draft[id], current=q(`.hbd-current[data-hbd-field="${id}"]`);
      current.dataset.hbdValue=value ?? '';
      current.textContent=choices.find(choice=>choice.value===value)?.label ?? '未写入';
      const station=stations.get(id);
      station.dataset.hbdWritten=String(value!==null);
      station.querySelector('.hbd-slot-state').textContent=value===null?'待写':'已写';
      const node=q(`[data-hbd-metric="${id}"]`);
      node.textContent=readingFor(id,written);
      if (id==='midiEnd') {
        node.dataset.hbdTick=written?.midiEndTick ?? '';
        node.dataset.hbdFrame=written?.midiEndFrame ?? '';
      } else {
        node.dataset.hbdOrigin=written?.audioOriginFrame ?? '';
        node.dataset.hbdFrames=written?.audioFrames ?? '';
      }
    }
    check.disabled=!written || written.midiEndTick===null || written.audioOriginFrame===null;
  }
  function paintEditor() {
    for (const {id} of STATIONS) {
      const active=id===field;
      stations.get(id).setAttribute('aria-pressed',String(active));
      editors.get(id).hidden=!active;
      const write=writes.get(id);
      write.disabled=!active || !candidate;
      write.dataset.hbdValue=active ? candidate?.value ?? '' : '';
      for (const {el,choice} of options.get(id)) {
        el.setAttribute('aria-pressed',String(active && candidate===choice));
      }
    }
  }
  function refreshDownload() {
    const approved=acceptedDraft!==null && acceptedDraft===draft;
    download.hidden=!approved;
    download.disabled=!approved || ticket!==null;
  }
  function release(pending=ticket) {
    if (!pending || ticket!==pending) return;
    ticket=null;
    win.clearTimeout(pending.timer);
    win.URL.revokeObjectURL(pending.url);
    if (!disposed) refreshDownload();
  }
  // A trusted current packaging result leases this optional receiving drill.
  // Rechecking identical values invalidates both async module and byte work.
  let receivingEpoch=0,receivingMount=null,receivingModule=null;
  const receivingGate=q('#hbd-hybrid-receiving-open'),receivingPanel=q('#hbd-hybrid-receiving-panel');
  function currentReceivingDraft() {
    return live()&&acceptedDraft===draft ? acceptedDraft : null;
  }
  function refreshReceiving() {
    receivingGate.hidden=receivingGate.disabled=!currentReceivingDraft();
  }
  function closeReceiving({focus=false}={}) {
    receivingEpoch++;
    const mounted=receivingMount;receivingMount=null;mounted?.dispose();
    receivingPanel.hidden=true;receivingPanel.removeAttribute('aria-busy');receivingPanel.replaceChildren();
    receivingGate.setAttribute('aria-expanded','false');refreshReceiving();
    if(focus&&!receivingGate.hidden)receivingGate.focus();
  }
  function loadReceiving() {
    if(receivingModule)return receivingModule;
    const css=doc.createElement('link');
    css.rel='stylesheet';css.href=new URL('./hybrid-receiving-view.css',import.meta.url).href;
    const styled=new Promise((resolve,reject)=>{
      css.addEventListener('load',resolve,{once:true});css.addEventListener('error',reject,{once:true});
    });
    doc.head.append(css);
    receivingModule=Promise.all([styled,import('./hybrid-receiving-model.js'),import('./hybrid-receiving-view.js')])
      .then(([,model,view])=>({model,view})).catch(error=>{css.remove();receivingModule=null;throw error;});
    return receivingModule;
  }
  async function openReceiving(event) {
    if(!trusted(event))return;
    const approved=currentReceivingDraft();
    if(!approved||!receivingPanel.hidden)return;
    const opened=++receivingEpoch;
    const valid=()=>receivingEpoch===opened&&currentReceivingDraft()===approved&&!receivingPanel.hidden&&receivingPanel.isConnected;
    const title=doc.createElement('h5');title.tabIndex=-1;title.textContent='正在准备收件核验台…';
    receivingPanel.hidden=false;receivingPanel.setAttribute('aria-busy','true');receivingPanel.replaceChildren(title);
    receivingGate.setAttribute('aria-expanded','true');title.focus();
    try {
      const {model,view}=await loadReceiving();
      if(!valid())return;
      const prepared=await model.prepareHybridReceiving(proof,clockDraft,approved);
      if(!valid())return;
      if(!prepared)throw new Error('Source package unavailable');
      receivingPanel.removeAttribute('aria-busy');
      receivingMount=view.mountHybridReceiving(receivingPanel,{prepared,isCurrent:valid,
        onClose:()=>{if(valid())closeReceiving({focus:true});}});
    } catch {
      if(!valid())return;
      closeReceiving({focus:true});
      announce('收件核验暂未加载，当前封包结果未改变，可重试。');
    }
  }
  function invalidate() {
    acceptedDraft=null;
    closeReceiving();
    release();
    result.hidden=true;
    delete result.dataset.hbdOutcome;
    q('.hbd-outcome').textContent='';
    q('.hbd-scores').replaceChildren();
    refreshDownload();
  }
  for (const stage of STATIONS) {
    const {id,key}=stage;
    const station=q(`.hbd-station[data-hbd-field="${id}"]`),editor=q(`#hbd-edit-${key}`);
    const write=editor.querySelector('.hbd-write');
    const choices=stage.options.map(choice=>({choice,el:editor.querySelector(`.hbd-option[data-hbd-value="${choice.value}"]`)}));
    stations.set(id,station); editors.set(id,editor); writes.set(id,write); options.set(id,choices);
    listen(station,'click',event=>{
      if (!trusted(event)) return;
      field=id; candidate=null;
      paintEditor(); draw();
      choices[0].el.focus();
      announce(stage.task);
    });
    for (const {el,choice} of choices) listen(el,'click',event=>{
      if (!trusted(event) || field!==id) return;
      candidate=choice;
      paintEditor(); draw();
      announce(`候选：${choice.label}。尚未写入。`);
    });
    listen(write,'click',event=>{
      if (!trusted(event) || field!==id || !stage.options.includes(candidate)) return;
      const {value,label}=candidate;
      invalidate();
      draft={...draft,[id]:value};
      candidate=null;
      paintEditor(); draw();
      const next=STATIONS.find(s=>draft[s.id]===null);
      if (next) stations.get(next.id).focus();
      else check.focus();
      announce(`已写入：${label}。`);
    });
  }
  listen(check,'click',event=>{
    if (!trusted(event)) return;
    const grade=gradeHybridDelivery(proof,clockDraft,draft);
    if (!grade.complete) return;
    invalidate();
    candidate=null; paintEditor(); draw();
    const scores=STATIONS.map(({id,title})=>{
      const pass=grade.checks[id]===true;
      const item=doc.createElement('li');
      item.className='hbd-score';
      item.dataset.hbdField=id; item.dataset.hbdCorrect=String(pass);
      item.textContent=`${title} · ${pass?'通过':'待改'}：${grade.feedback[id]}`;
      return item;
    });
    if (grade.passed) acceptedDraft=draft;
    q('.hbd-scores').replaceChildren(...scores);
    q('.hbd-outcome').textContent=grade.passed ? '两个文件保留了共同时间窗' : '还需修正封包边界';
    result.dataset.hbdOutcome=grade.passed?'pass':'retry';
    result.hidden=false;
    refreshDownload();
    refreshReceiving();
    result.focus();
    announce(grade.passed ? '核对通过。下载仍需手动请求。' : '核对未通过，尚不能下载。');
  });
  listen(receivingGate,'click',event=>{void openReceiving(event);});
  listen(download,'click',event=>{
    if (!trusted(event) || acceptedDraft===null || acceptedDraft!==draft || ticket!==null) return;
    let anchor=null;
    try {
      const archive=createHybridDeliveryArchive(proof,clockDraft,acceptedDraft);
      if (!archive?.blob || typeof archive.filename!=='string' || !live()) return;
      const pending={url:win.URL.createObjectURL(archive.blob),timer:0};
      ticket=pending;
      pending.timer=win.setTimeout(()=>release(pending),4000);
      anchor=doc.createElement('a');
      anchor.href=pending.url;
      anchor.download=archive.filename;
      anchor.hidden=true;
      doc.body.append(anchor);
      anchor.click();
      announce(`已请求本地下载 ${archive.filename}。未上传文件。`);
      refreshDownload();
    } catch {
      release();
      announce('未能请求本地下载。该草稿未改变，可以重试。');
    } finally { anchor?.remove(); }
  });
  listen(q('.hbd-close'),'click',event=>{
    if (!trusted(event)) return;
    invalidate(); onClose();
  });
  listen(force,'change',updateLayout);
  listen(doc,'visibilitychange',()=>{ if (doc.hidden) invalidate(); });
  listen(win,'pagehide',invalidate);
  updateLayout(); paintEditor(); draw(); refreshDownload();
  q('#hbd-title').focus();

  return {dispose(){
    if (disposed) return;
    disposed=true; listeners.abort(); invalidate();
    panel.replaceChildren();
    delete panel.dataset.hbdLayout; delete panel.dataset.hbdCase; delete panel.dataset.hbdPpq;
  }};
}
