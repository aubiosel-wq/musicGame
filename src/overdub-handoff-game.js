import {
  OVERDUB_RATE, OVERDUB_CASES, OVERDUB_BUNDLES, OVERDUB_PERMISSIONS,
  emptyOverdubDraft, gradeOverdubDraft, overdubPlan, overdubReceipt,
} from './overdub-handoff-model.js';
import {playOverdub} from './overdub-handoff-audio.js';
import {overdubGeometry, hitOverdubPlacement, drawOverdub, overdubSigned} from './overdub-handoff-view.js';

const fields = [
  ['revision','version','修订身份'],
  ['placement','offset','整轨位移'],
  ['bundle','bundle','交班轨道'],
  ['permission','rights','用途记录'],
];
const phrases = {
  a:'A · 锁定底轨',
  b:'B · 当前叠录＋底轨',
};
const create = (tag, value) => {
  const el = document.createElement(tag);
  if (value !== undefined) el.textContent = value;
  return el;
};
const make = (values) => [new Option('未写入',''),...values.map(([id,label]) => new Option(label,id))];
const freshEvidence = () => ({a:false,b:false});
const AUDIO_UNAVAILABLE = '无法开始这次试听，未记录听审。可再试，或切到独立标记的静默路线。';

export function mountOverdubHandoff(root, host) {
  host.innerHTML = `
    <header class="odh-header">
      <p class="odh-cap">CWP / 48 kHz LOCAL SESSION · S06</p>
      <h2>加录交班台</h2>
      <p>先听锁定的 A 底轨，再把 B 的叠录放到同一条采样时间轴。核对的是试听内容、版本、轨道和本次模拟用途，不是文件名。</p>
    </header>
    <p class="odh-notice">两段声音都是原创合成示例，不采集麦克风或实际演奏。可见数字以 48 kHz 样本帧计，1 帧 ≈ 0.021 ms；这一步靠读数，不要求听出单帧误差。</p>
    <div class="odh-pair">
      <section class="odh-panel odh-desk" aria-labelledby="odh-case-title">
        <p class="odh-cap">01 / WRITE & ALIGN</p><h3 id="odh-case-title">时间轴工作单</h3>
        <label for="odh-case">原创短作</label><select id="odh-case"></select>
        <p id="odh-brief"></p>
        <dl class="odh-datum">
          <div><dt>成品共同目标</dt><dd id="odh-target"></dd></div>
          <div><dt>叠录源标记</dt><dd id="odh-source"></dd></div>
          <div><dt>本次试听区间</dt><dd id="odh-duration"></dd></div>
        </dl>
        <label for="odh-version">写入同名文件的修订号</label><select id="odh-version"></select>
        <p id="odh-version-note" class="odh-hint"></p>
        <label for="odh-offset">整段叠录移动（样本帧）</label><select id="odh-offset"></select>
        <p id="odh-align-label" class="odh-hint"></p>
      </section>
      <section class="odh-panel odh-stage" aria-labelledby="odh-stage-title">
        <p class="odh-cap">MONITOR / SAMPLE FRAME</p><h3 id="odh-stage-title">锁定底轨与移动叠录</h3>
        <canvas id="odh-canvas" aria-hidden="true"></canvas>
        <p id="odh-fallback" class="odh-notice" hidden>立体轨道不可用。用原生位移控件和下方文字读数完成相同核对。</p>
        <p class="odh-hint">点数字轨托等同写入上方位移，不会播放或移动 A。图上方块是事件边界，不是实测波形。</p>
        <p id="odh-projected" data-frame="" data-delta=""></p>
      </section>
    </div>
    <div class="odh-pair odh-review-pair">
      <section class="odh-panel odh-monitor" aria-labelledby="odh-monitor-title">
        <p class="odh-cap">02 / COMPARE</p><h3 id="odh-monitor-title">对照 A / B</h3>
        <div class="odh-controls" role="group" aria-label="选择对照方式">
          <button type="button" id="odh-mode-audio" aria-pressed="true">完整试听</button>
          <button type="button" id="odh-mode-silent" aria-pressed="false">静默读事件</button>
        </div>
        <p class="odh-hint">试听混合不代表两轨都已入包。更换短作、修订、位移、打包或用途，都要对当前草稿重新核对。</p>
        <div id="odh-audio-controls" class="odh-controls" role="group" aria-label="完整试听控制">
          <button type="button" id="odh-play-a">试听 A</button><button type="button" id="odh-play-b">试听 B</button>
          <button type="button" id="odh-stop" disabled>停止试听</button>
        </div>
        <div id="odh-silent-controls" class="odh-controls" role="group" aria-label="只读事件控制" hidden>
          <button type="button" id="odh-read-a">读 A 事件</button><button type="button" id="odh-read-b">读 B 事件</button>
        </div>
        <p id="odh-evidence"></p>
        <section id="odh-reading" class="odh-reading" hidden><h4 id="odh-reading-title"></h4><ol id="odh-events"></ol></section>
      </section>
      <section class="odh-panel odh-mail" aria-labelledby="odh-mail-title">
        <p class="odh-cap">03 / HANDOFF</p><h3 id="odh-mail-title">组装本地交班单</h3>
        <label for="odh-bundle">保留哪些独立轨</label><select id="odh-bundle"></select>
        <p id="odh-bundle-note" class="odh-hint"></p>
        <label for="odh-rights">模拟素材用途记录</label><select id="odh-rights"></select>
        <p id="odh-rights-note" class="odh-hint"></p>
        <div class="odh-controls">
          <button type="button" id="odh-check" class="hf-primary">核对当前草稿</button>
          <button type="button" id="odh-reset">清空本案</button>
        </div>
        <section id="odh-result" aria-label="当前核对结果" tabindex="-1" hidden></section>
        <section id="odh-receipt-box" hidden>
          <label for="odh-receipt">当前本地示例清单 · 可手动复制</label>
          <textarea id="odh-receipt" rows="8" readonly spellcheck="false"></textarea>
          <p class="odh-hint">没有上传、发送或下载动作，不是录音工程，也不授予真实使用权。</p>
        </section>
      </section>
    </div>
    <button type="button" id="odh-send-patch-open" aria-controls="odh-send-patch-host" aria-expanded="false" hidden disabled>接续：推子前后派送台</button>
    <section id="odh-send-patch-host" aria-labelledby="sdp-title" hidden></section>
    <button type="button" id="odh-dual-clock-open" aria-controls="odh-dual-clock-panel" aria-expanded="false" hidden disabled>接续：MIDI 与采样双时钟台</button>
    <section id="odh-dual-clock-panel" aria-label="双时钟交班台" hidden></section>
    <p id="odh-status" role="status" aria-atomic="true"></p>
    <p class="odh-source">教学背景：<a href="https://college.berklee.edu/courses/cw-422" rel="noopener noreferrer" target="_blank">Berklee CW-422</a> 把程序音序与真实乐器加录结合。本关只练习固定音序上的放置、听审和交班核对，不验收棚录、设备、DAW 或真实版权。</p>
  `;

  const $=(id)=>host.querySelector('#odh-'+id);
  const canvas=$('canvas');
  let ctx;
  try { ctx = canvas.getContext('2d'); } catch { ctx = null; }
  const forced=matchMedia('(forced-colors: active)');
  let current=OVERDUB_CASES[0], draft=emptyOverdubDraft(), mode='audio';
  let heard=freshEvidence(), read=freshEvidence(), generation=0;
  let audio=null, job=null, sequence=0, activePlay='none';
  let geometry=null, hover=null, frame=0;
  // Only the private result of a current M441 check can lease this continuation.
  // Receipt textarea contents and DOM state are displays, not trust inputs.
  let patchProof=null, patchMount=null, patchModule=null, patchEpoch=0;

  let clockMount=null, clockModule=null, clockEpoch=0;
  function closeClock({focus=false}={}) {
    clockEpoch+=1;
    const mount=clockMount;clockMount=null;mount?.dispose();
    const gate=$('dual-clock-open'),panel=$('dual-clock-panel');
    panel.hidden=true;panel.removeAttribute('aria-busy');panel.replaceChildren();
    gate.setAttribute('aria-expanded','false');
    gate.hidden=gate.disabled=!currentPatchProof();
    if (focus && !gate.hidden) gate.focus();
  }
  function loadClock() {
    if (clockModule) return clockModule;
    const css=document.createElement('link');
    css.rel='stylesheet';css.href=new URL('./dual-clock-view.css',import.meta.url).href;
    const styled=new Promise((resolve,reject)=>{
      css.addEventListener('load',resolve,{once:true});
      css.addEventListener('error',reject,{once:true});
    });
    document.head.append(css);
    clockModule=Promise.all([styled,import('./dual-clock-view.js')])
      .then(([,mod])=>mod).catch(error=>{css.remove();clockModule=null;throw error;});
    return clockModule;
  }
  async function openClock(event) {
    if (!event.isTrusted) return;
    const proof=currentPatchProof(),gate=$('dual-clock-open'),panel=$('dual-clock-panel');
    if (!proof || !panel.hidden) return;
    closePatch({revoke:false});
    const opened=++clockEpoch;
    const valid=()=>clockEpoch===opened && currentPatchProof()===proof;
    const title=create('h3','正在打开 MIDI 与采样双时钟台…');
    title.tabIndex=-1;
    panel.hidden=false;panel.setAttribute('aria-busy','true');panel.replaceChildren(title);
    gate.setAttribute('aria-expanded','true');title.focus();
    try {
      const mod=await loadClock();
      if (!valid()) return;
      panel.removeAttribute('aria-busy');
      clockMount=mod.mountDualClock(panel,{proof,isCurrent:valid,
        onClose:()=>{if(valid())closeClock({focus:true});}});
    } catch {
      if (!valid()) return;
      closeClock({focus:true});
      message('双时钟台暂未加载。加录交班单未改变，可重试。');
    }
  }

  function currentPatchProof() {
    return root.open && !document.hidden && activePlay==='none' ? patchProof : null;
  }
  function closePatch({revoke=true,focus=false}={}) {
    patchEpoch+=1;
    if (revoke) {patchProof=null;closeClock();}
    const mount=patchMount;patchMount=null;mount?.dispose();
    const gate=$('send-patch-open'),panel=$('send-patch-host');
    panel.hidden=true;panel.removeAttribute('aria-busy');panel.replaceChildren();
    gate.setAttribute('aria-expanded','false');
    gate.hidden=gate.disabled=!currentPatchProof();
    if (focus && !gate.hidden) gate.focus();
  }
  function loadPatch() {
    if (patchModule) return patchModule;
    const css=document.createElement('link');
    css.rel='stylesheet';css.href=new URL('./send-patch-view.css',import.meta.url).href;
    const styled=new Promise((resolve,reject)=>{
      css.addEventListener('load',resolve,{once:true});
      css.addEventListener('error',reject,{once:true});
    });
    document.head.append(css);
    patchModule=Promise.all([styled,import('./send-patch-view.js')])
      .then(([,mod])=>mod).catch(error=>{css.remove();patchModule=null;throw error;});
    return patchModule;
  }
  async function openPatch(event) {
    if (!event.isTrusted) return;
    const proof=currentPatchProof(),gate=$('send-patch-open'),panel=$('send-patch-host');
    if (!proof || !panel.hidden) return;
    closeClock();
    const opened=++patchEpoch;
    const valid=()=>patchEpoch===opened && currentPatchProof()===proof;
    const title=create('h3','正在打开推子前后派送台…');
    title.id='sdp-title';title.tabIndex=-1;
    panel.hidden=false;panel.setAttribute('aria-busy','true');panel.replaceChildren(title);
    gate.setAttribute('aria-expanded','true');title.focus();
    try {
      const mod=await loadPatch();
      if (!valid()) return;
      panel.removeAttribute('aria-busy');
      patchMount=mod.mountSendPatch(panel,{getProof:()=>valid() ? proof : null,
        onClose:()=>{if(valid())closePatch({revoke:false,focus:true});}});
    } catch {
      if (!valid()) return;
      closePatch({revoke:false,focus:true});
      message('派送台暂未加载。加录交班单未改变，可重试。');
    }
  }

  const message=(s)=>{ $('status').textContent=s; };
  const reference=(side)=>overdubPlan(current.id,draft,side==='a'?'bed':'mix');
  const marked=()=>mode==='audio'?heard:read;
  const option=(all,id)=>all.find(x=>x.id===id);
  const selectedRevision=()=>option(current.revisions,draft.revision);

  function showAliases() {
    root.dataset.activePlay=activePlay;
    root.dataset.revision=String(generation);
    root.dataset.heardA=String(heard.a);root.dataset.heardB=String(heard.b);
    root.dataset.readA=String(read.a);root.dataset.readB=String(read.b);
    root.dataset.mode=mode;
  }
  function evidenceLine() {
    const p=mode==='audio'?'自然播完':'已展读';
    $('evidence').textContent=['a','b'].map(side=>phrases[side]+'：'+(marked()[side]?p:'待核对')).join('；');
  }
  function refreshMonitor() {
    showAliases();
    $('mode-audio').setAttribute('aria-pressed',String(mode==='audio'));
    $('mode-silent').setAttribute('aria-pressed',String(mode==='silent'));
    $('audio-controls').hidden=mode!=='audio'; $('silent-controls').hidden=mode!=='silent';
    const canMix=Boolean(reference('b'));
    $('play-b').disabled=!canMix; $('read-b').disabled=!canMix;
    $('stop').disabled=activePlay==='none';
    evidenceLine();
    schedulePaint();
  }
  function clearResult() {
    closePatch();
    const r=$('result');r.hidden=true;r.replaceChildren();
    delete r.dataset.outcome;delete r.dataset.mode;
    $('receipt-box').hidden=true;$('receipt').value='';
  }
  function clearReading() {
    $('reading').hidden=true;
    delete $('reading').dataset.side;
    $('events').replaceChildren();
  }
  function cancel(note) {
    sequence+=1;
    const pending=job, ongoing=activePlay!=='none';
    job=null;activePlay='none';
    try { pending?.stop(); } catch { /* A naturally-ended source is already silent. */ }
    if (note && ongoing) message(note);
    refreshMonitor();
  }
  function invalidate(note) {
    heard=freshEvidence(); read=freshEvidence(); generation+=1;
    clearResult(); clearReading();
    cancel(note);
  }
  function display() {
    $('brief').textContent=current.brief;
    $('target').textContent=current.requiredMarker+' 帧';
    $('source').textContent=current.takeMarker+' 帧';
    $('duration').textContent='[0, '+current.frames+')';
    for (const [field,id] of fields) $(id).value=draft[field]??'';
    const revision=selectedRevision(), hasPosition=Number.isInteger(draft.placement);
    $('version-note').textContent=revision?revision.description:'两个文件名都为 overdub-take.wav；交班凭修订号。';
    $('align-label').textContent=hasPosition?'整段平移 '+overdubSigned(draft.placement)+' 帧，不移动底轨，不改叠录长度。':'选整轨平移量，可直接点立体轨道上的数字。';
    $('bundle-note').textContent=option(OVERDUB_BUNDLES,draft.bundle)?.description??'监听始终可听两轨；交班轨道由这项另行核对。';
    $('rights-note').textContent=option(OVERDUB_PERMISSIONS,draft.permission)?.description??'先查看用途卡的范围，不默认素材可交付。';
    const p=$('projected');
    if (revision && hasPosition) {
      const frame=revision.marker+draft.placement, delta=frame-current.requiredMarker;
      p.dataset.frame=String(frame);p.dataset.delta=String(delta);
      p.textContent='B 实际标记 '+frame+' 帧；相对成品目标 '+overdubSigned(delta)+' 帧。';
    } else {
      p.dataset.frame='';p.dataset.delta='';
      p.textContent='写入修订与位移后，这里会显示 B 的实际标记。';
    }
    refreshMonitor();
  }
  function renderCase() {
    $('version').replaceChildren(...make(current.revisions.map(x=>[x.id,x.id.toUpperCase()+' · '+x.title])));
    $('offset').replaceChildren(...make(current.placementChoices.map(x=>[x,overdubSigned(x)+' 帧'])));
    display();
  }
  function edit(field,value) {
    if (!root.open || draft[field]===value) return;
    draft={...draft,[field]:value};
    invalidate();
    display();
    const label=fields.find(([id])=>id===field)?.[2]??'草稿';
    message('已更新'+label+'。旧对照记录及交班单已清除。');
  }
  function chooseMode(value) {
    if (!root.open || mode===value) return;
    mode=value;
    invalidate();display();
    message(mode==='silent'?'进入静默路线；只读事件，不记录听觉证据。':'进入试听路线；A、B 都需要自然播完。');
  }
  function initialAudio(ctxType) {
    try { return new ctxType({sampleRate:OVERDUB_RATE}); } catch { return new ctxType(); }
  }
  async function start(side) {
    if (!root.open || mode!=='audio') return;
    const plan=reference(side);
    if (!plan) return;
    cancel();
    const request=sequence, revision=generation;
    clearResult();
    const okay=()=>sequence===request && generation===revision && root.open && !document.hidden && mode==='audio';
    activePlay=side;refreshMonitor();message(phrases[side]+'：正在开始试听。');
    try {
      const AC=window.AudioContext||window.webkitAudioContext;
      if (!AC) throw new Error('No audio context');
      if (!audio || audio.state==='closed') {
        audio=initialAudio(AC);
        const output=audio;
        output.addEventListener?.('statechange',()=>{
          if (audio===output && job && output.state!=='running') cancel('浏览器暂停了声音，本次未记为自然播完。');
        });
      }
      const output=audio;
      await output.resume();
      if (!okay()) {
        if (sequence===request) cancel();
        return;
      }
      const at=output.currentTime+.025;
      const playback=playOverdub(output,plan,{at,onEnded:()=>{
        if (sequence!==request || generation!==revision || activePlay!==side) return;
        activePlay='none';job=null;
        const horizon=at+plan.frames/OVERDUB_RATE, tolerance=256/output.sampleRate;
        const complete=okay() && output.state==='running' && output.currentTime+tolerance>=horizon;
        if (complete) heard[side]=true;
        refreshMonitor();
        message(complete?phrases[side]+'：自然播完，已记当前草稿。':'试听已结束，但未核到完整播放时窗，不计为听审。');
      }});
      if (!playback || typeof playback.stop!=='function') throw new Error('No playback');
      job=playback;
      message(phrases[side]+'：试听中。');
    } catch {
      if (sequence!==request) return;
      cancel();message(AUDIO_UNAVAILABLE);
    }
  }
  function readEvents(side) {
    if (!root.open || mode!=='silent') return;
    const plan=reference(side);
    if (!plan) return;
    clearResult();
    const list=plan.events.map((e)=>{
      const line=create('li',(e.track==='bed'?'底轨':'叠录')+' · MIDI '+e.midi+' · ['+e.at+', '+(e.at+e.length)+')');
      line.dataset.track=e.track;line.dataset.at=String(e.at);line.dataset.length=String(e.length);
      return line;
    });
    $('reading-title').textContent=phrases[side]+' · 事件时窗（非试听）';
    $('events').replaceChildren(...list);
    $('reading').dataset.side=side;$('reading').hidden=false;
    read[side]=true;refreshMonitor();
    message(phrases[side]+'：已展开当前事件，未播放声音。');
  }
  function check(event) {
    if (!root.open) return;
    clearResult();
    const result=$('result'), grade=gradeOverdubDraft(current.id,draft);
    const examined=marked().a&&marked().b&&activePlay==='none';
    const label=mode==='audio'?'自然试听':'静默读事件';
    let out='incomplete', title='草稿或对照未完成';
    if (grade.complete&&!grade.passed) { out='revise';title='暂缓交班：请修订'; }
    if (grade.passed&&examined) { out='pass';title='可交班 · 当前本地示例'; }
    const h=create('h4',title), ul=create('ul');
    for(const [field,,fieldLabel] of fields) {
      const li=create('li');
      li.dataset.rule=field;li.dataset.pass=String(grade.checks[field]);
      li.append(create('strong',fieldLabel+'：'),grade.feedback[field]);ul.append(li);
    }
    const evidence=create('p',examined?('对照证据：'+label+'已完成。'):
      mode==='audio'?'A、B 均需在当前草稿自然播完；停止或切换不会计为听审。':'请分别展开 A、B 的事件单。这条路线不记录听审。');
    result.replaceChildren(h,ul,evidence);
    result.dataset.outcome=out; result.dataset.mode=mode;result.hidden=false;
    if (out==='pass') {
      const packet=overdubReceipt(current.id,draft);
      const completed=Object.freeze({...packet,method:mode==='audio'?'native-audio':'event-reading'});
      $('receipt').value=JSON.stringify(completed,null,2);
      $('receipt-box').hidden=false;
      if (event.isTrusted && !document.hidden) {
        patchProof=completed;
        $('send-patch-open').hidden=$('send-patch-open').disabled=false;
        $('dual-clock-open').hidden=$('dual-clock-open').disabled=false;
      }
    }
    result.focus();
  }
  function paint() {
    if (!root.open || !ctx || canvas.hidden) return;
    const {width,height}=canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale=Math.max(1,Math.min(devicePixelRatio||1,2)), x=Math.round(width*scale), y=Math.round(height*scale);
    if (canvas.width!==x) canvas.width=x;
    if (canvas.height!==y) canvas.height=y;
    ctx.setTransform(x/width,0,0,y/height,0,0);
    geometry=overdubGeometry(width,height,current,draft);
    drawOverdub(ctx,geometry,{mix:reference('b'),selected:draft.placement,hover,activePlay});
    canvas.dataset.renderer='perspective';
  }
  function schedulePaint() {
    if(frame) return;
    frame=requestAnimationFrame(()=>{frame=0;paint();});
  }
  function applyCanvas() {
    const fallback=!ctx || forced.matches;
    canvas.hidden=fallback; $('fallback').hidden=!fallback;
    geometry=null;hover=null;
    if(fallback) delete canvas.dataset.renderer;
    schedulePaint();
  }
  function hit(event) {
    if (!root.open || canvas.hidden) return null;
    const rect=canvas.getBoundingClientRect();
    if (!geometry||rect.width!==geometry.width||rect.height!==geometry.height) paint();
    return hitOverdubPlacement(geometry,event.clientX-rect.left,event.clientY-rect.top);
  }

  $('case').replaceChildren(...OVERDUB_CASES.map(x=>new Option(x.title,x.id)));
  $('bundle').replaceChildren(...make(OVERDUB_BUNDLES.map(x=>[x.id,x.label])));
  $('rights').replaceChildren(...make(OVERDUB_PERMISSIONS.map(x=>[x.id,x.label])));
  $('case').addEventListener('change',()=>{
    const next=option(OVERDUB_CASES,$('case').value);
    if(!root.open || !next || next===current) return;
    current=next;draft=emptyOverdubDraft();hover=null;
    invalidate();renderCase();message('已更换短作，旧草稿与证据已清除。');
  });
  for (const [field,id] of fields) $(id).addEventListener('change',()=>{
    const raw=$(id).value;
    edit(field,raw===''?null:field==='placement'?Number(raw):raw);
  });
  $('reset').addEventListener('click',()=>{
    draft=emptyOverdubDraft(); hover=null;
    invalidate();display();message('当前草稿和对照记录已清空。');
  });
  $('check').addEventListener('click',check);
  $('send-patch-open').addEventListener('click',openPatch);
  $('dual-clock-open').addEventListener('click',openClock);
  for (const m of ['audio','silent']) $('mode-'+m).addEventListener('click',()=>chooseMode(m));
  for (const side of ['a','b']) {
    $('play-'+side).addEventListener('click',event=>{if(event.isTrusted)start(side);});
    $('read-'+side).addEventListener('click',event=>{if(event.isTrusted)readEvents(side);});
  }
  $('stop').addEventListener('click',()=>cancel('已停止；这次中断不新增听审记录。'));
  canvas.addEventListener('click',event=>{
    if (!event.isTrusted || event.button!==0) return;
    const selection=hit(event);
    if (selection!==null) edit('placement',selection);
  });
  canvas.addEventListener('pointermove',event=>{
    if (event.pointerType==='touch') return;
    const selection=hit(event);
    if (hover===selection) return;
    hover=selection;canvas.style.cursor=selection===null?'default':'pointer';schedulePaint();
  });
  canvas.addEventListener('pointerleave',()=>{if(hover!==null){hover=null;schedulePaint();}});
  root.addEventListener('toggle',()=>{
    if(root.open) schedulePaint();
    else {closePatch();geometry=null;hover=null;canvas.style.cursor='';cancel('已关舱；试听停止且未新增听审。');}
  });
  new MutationObserver(changes=>{
    if (!root.open || changes.some(change=>change.oldValue!==null)) closePatch();
    if (!root.open && activePlay!=='none') cancel('已关舱；试听停止且未新增听审。');
  }).observe(root,{attributes:true,attributeFilter:['open'],attributeOldValue:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) {
      closePatch();
      cancel('页面离开前台；试听停止且未新增听审。');
    }
  });
  window.addEventListener('pagehide',()=>{
    invalidate();
    const output=audio;audio=null;
    if(output?.state!=='closed') output?.close()?.catch(()=>{});
  });
  window.addEventListener('blur',()=>cancel('已移出当前窗口；试听中断。'));
  if(typeof ResizeObserver==='function'&&ctx) new ResizeObserver(schedulePaint).observe(canvas);
  else window.addEventListener('resize',schedulePaint,{passive:true});
  forced.addEventListener?.('change',applyCanvas);
  renderCase();applyCanvas();
}
