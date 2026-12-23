import {emptyHybridReceivingDraft,gradeHybridReceiving} from './hybrid-receiving-model.js';

const PACKETS=['A','B','C'];
const DOMAINS=[
  {id:'midi',label:'MIDI',description:'PPQ 不同本身不等于错误。比较实际音符帧与 EOT，不只数音符或看文件名。'},
  {id:'audio',label:'WAV',description:'比较实际采样长度和非零样本位置，区分文件零点与声响开始。'},
];
const FIELDS=PACKETS.flatMap(packet=>DOMAINS.map(domain=>({packet,...domain,key:packet+'-'+domain.id})));
const CHOICES=[
  {id:'match',label:'与工单相符'},
  {id:'mismatch',label:'与工单不符'},
];
const numbers=new Intl.NumberFormat('en-US');
const fmt=n=>n===null||n===undefined?'—':numbers.format(n);
const windowLabel=(a,b)=>'['+fmt(a)+', '+fmt(b)+')';

const trays=PACKETS.map(id=>
  `<article class="hbr-tray" data-hbr-packet="${id}" aria-labelledby="hbr-tray-${id}">
    <div class="hbr-tray-head"><div aria-hidden="true" class="hbr-crate"></div><h6 id="hbr-tray-${id}">封包 ${id}</h6></div>
    <div class="hbr-hatches">${FIELDS.filter(f=>f.packet===id).map(({key,label})=>
      `<button type="button" class="hbr-station" data-hbr-field="${key}" aria-label="封包 ${id}：${label} 查验" aria-pressed="false" aria-controls="hbr-editor">
        <strong>${label}</strong><span class="hbr-current" data-hbr-field="${key}" data-hbr-value="">未写入</span>
      </button>`).join('')}</div>
  </article>`).join('');

export function mountHybridReceiving(panel,{prepared,isCurrent,onClose}) {
  const session=prepared?.session;
  const packets=new Map(prepared?.packets?.map(packet=>[packet.id,packet]));
  if (!session || packets.size!==PACKETS.length || !PACKETS.every(id=>packets.has(id)) ||
      typeof isCurrent!=='function' || !isCurrent() || typeof onClose!=='function')
    throw new TypeError('A current prepared hybrid receiving exercise is required.');

  const doc=panel.ownerDocument, win=doc.defaultView;
  const listeners=new win.AbortController();
  const listen=(element,event,fn)=>element.addEventListener(event,fn,{signal:listeners.signal});
  const force=win.matchMedia('(forced-colors: active)');
  const flat=()=>force.matches||panel.parentElement?.closest('[data-hbd-layout]')?.dataset.hbdLayout==='flat';
  let disposed=false, draft=emptyHybridReceivingDraft(), field=FIELDS[0], candidate=null;

  panel.innerHTML=`
    <header class="hbr-top">
      <div><p class="hbr-cap">CWP / RECEIVING DESK · S06</p>
        <h5 id="hbr-title" tabindex="-1">同源交班包收件核验</h5></div>
      <button type="button" class="hbr-close">返回交班台</button>
      <p class="hbr-origin"></p>
    </header>
    <p class="hbr-brief">三份本课样包沿用同一清单和文件名，ZIP 也各自通过 CRC 核验。这样的封包仍可能装错内容。把每份包的 MIDI 和叠录 WAV 分开核对，六项都写入后，再复核哪些能接收。</p>
    <div class="hbr-bay">
      <section class="hbr-card" aria-labelledby="hbr-door-title">
        <p class="hbr-cap">01 / THREE INTAKE TRAYS</p>
        <h6 id="hbr-door-title">打开查验口</h6>
        <div class="hbr-deck" role="group" aria-label="选一份封包及要查验的轨道">${trays}</div>
        <p class="hbr-flat-note" hidden>平面模式。全部查验口和实际读数仍可使用。</p>
        <section id="hbr-editor" class="hbr-editor" aria-labelledby="hbr-editor-title">
          <h6 id="hbr-editor-title"></h6>
          <p class="hbr-question"></p>
          <div class="hbr-options" role="group" aria-label="对照工单作出判定">
            ${CHOICES.map(({id,label})=>`<button type="button" class="hbr-option" data-hbr-field="" data-hbr-value="${id}" aria-pressed="false">${label}</button>`).join('')}
          </div>
          <button type="button" class="hbr-write hbr-action" data-hbr-field="" data-hbr-value="" disabled>写入判定</button>
          <p class="hbr-preview" hidden></p>
        </section>
      </section>
      <section class="hbr-card hbr-evidence" aria-labelledby="hbr-evidence-title">
        <p class="hbr-cap">02 / READ THE ACTUAL TIME AXES</p>
        <h6 id="hbr-evidence-title"></h6>
        <p class="hbr-envelope"></p>
        <div class="hbr-timeline" aria-hidden="true">
          <div class="hbr-axis"><span>0 帧</span><span class="hbr-axis-end"></span></div>
          <div class="hbr-lane"><span>MIDI · 工单</span><div class="hbr-track" data-hbr-rail="midi-source"></div></div>
          <div class="hbr-lane"><span>MIDI · 包内</span><div class="hbr-track" data-hbr-rail="midi-packet"></div></div>
          <div class="hbr-lane"><span>WAV · 工单</span><div class="hbr-track" data-hbr-rail="audio-source"></div></div>
          <div class="hbr-lane"><span>WAV · 包内</span><div class="hbr-track" data-hbr-rail="audio-packet"></div></div>
          <p class="hbr-rail-legend"></p>
        </div>
        <dl class="hbr-readings">
          <div><dt>MIDI · 解码音符与文件终点</dt><dd class="hbr-midi-data"></dd></div>
          <div><dt>WAV · 实际采样窗</dt><dd class="hbr-wav-data"></dd></div>
        </dl>
        <details class="hbr-events"><summary>展开逐音窗口</summary>
          <table>
            <caption>按起音与音高排列。每格依次为起帧、止帧；计入起帧，不含止帧。</caption>
            <thead><tr><th scope="col" aria-label="MIDI 音高键号">键号</th><th scope="col">工单（帧）</th><th scope="col">包内（帧）</th></tr></thead>
            <tbody></tbody>
          </table>
        </details>
      </section>
    </div>
    <section class="hbr-card hbr-recheck" aria-labelledby="hbr-check-title">
      <p class="hbr-cap">03 / RECEIVE OR HOLD</p>
      <h6 id="hbr-check-title">复核接收判定</h6>
      <p class="hbr-progress"></p>
      <button type="button" class="hbr-check hbr-action" disabled>复核六项查验</button>
      <section class="hbr-result" tabindex="-1" aria-label="收件核验结果" hidden>
        <h6 class="hbr-outcome"></h6><ul class="hbr-scores"></ul>
        <p class="hbr-disposition" hidden></p>
      </section>
      <p class="hbr-status" role="status" aria-atomic="true"></p>
    </section>
    <p class="hbr-boundary">只查验本课生成的三份内存样包。不会读取磁盘上的文件，也不会上传、下载、播放音频或导入 DAW。</p>`;

  const q=selector=>panel.querySelector(selector);
  const live=()=>!disposed&&!doc.hidden&&!panel.hidden&&panel.isConnected&&isCurrent();
  const trusted=e=>e.isTrusted===true&&live();
  const status=q('.hbr-status');
  const stationByKey=new Map(FIELDS.map(({key})=>[key,q(`.hbr-station[data-hbr-field="${key}"]`)]));
  const options=[...panel.querySelectorAll('.hbr-option')];
  const editor=q('#hbr-editor'), preview=q('.hbr-preview'), write=q('.hbr-write');
  const check=q('.hbr-check'), result=q('.hbr-result'), disposition=q('.hbr-disposition');
  const evidence=q('.hbr-evidence'), events=q('.hbr-events'), body=events.querySelector('tbody');
  const axisEnd=Math.max(session.frames,...Array.from(packets.values()).flatMap(({midi,audio})=>[midi.eotFrame,audio.frames]));
  const stage=q('.hbr-deck');
  const timeline=q('.hbr-timeline');
  timeline.dataset.hbrAxisEnd=String(axisEnd);
  timeline.dataset.hbrSessionEnd=String(session.frames);
  const percent=frame=>100*frame/axisEnd+'%';
  timeline.style.setProperty('--hbr-session-end',percent(session.frames));
  q('.hbr-axis-end').textContent=fmt(axisEnd)+' 帧';
  q('.hbr-rail-legend').textContent='竖线：工单终点 '+fmt(session.frames)+' 帧。短条是音符窗口或非零样本范围，不是波形。';
  q('.hbr-origin').textContent=`${session.caseId==='guide'?'潮灯':'雨线'} · 当前 R2 工单 · ${fmt(session.ppq)} PPQ · ${fmt(session.rate)} Hz`;
  panel.dataset.hbrCase=session.caseId;
  panel.dataset.hbrPpq=String(session.ppq);

  function updateLayout() {
    const isFlat=Boolean(flat());
    panel.dataset.hbrLayout=isFlat?'flat':'spatial';
    q('.hbr-flat-note').hidden=!isFlat;
  }

  function paintRail(name,end,extents) {
    const rail=q(`[data-hbr-rail="${name}"]`);
    const window=doc.createElement('span');
    window.className='hbr-window';
    window.style.width=percent(end);
    rail.replaceChildren(window);
    for (const {start,end:stop,lane=0} of extents) {
      const line=doc.createElement('span');
      line.className='hbr-extent';
      line.style.left=percent(start);
      line.style.width=percent(stop-start);
      line.dataset.hbrLane=String(lane);
      rail.append(line);
    }
  }

  function showEvidence() {
    const packet=packets.get(field.packet), {midi,audio}=packet;
    const pitchLanes=(notes)=>notes.map(({midi,startFrame,endFrame})=>({start:startFrame,end:endFrame,lane:midi%2}));
    const sampleExtent=(first,last)=>first===null||last===null||first<0||last<first?[]:[{start:first,end:last+1}];
    Object.assign(evidence.dataset,{
      hbrPacket:packet.id,hbrPpq:String(midi.ppq),hbrEotFrame:String(midi.eotFrame),
      hbrWavFrames:String(audio.frames),hbrFirstNonzero:String(audio.firstNonzero),
      hbrLastNonzero:String(audio.lastNonzero),hbrManifestBytes:String(packet.manifestByteLength),
      hbrArchiveBytes:String(packet.archiveByteLength),
    });
    q('#hbr-evidence-title').textContent='封包 '+packet.id+' · 实际查验';
    q('.hbr-envelope').textContent=`同名：01-bed.mid、02-r2-take.wav、manifest.json。三包的清单字节相同（${fmt(packet.manifestByteLength)} B），并各自通过 ZIP CRC。清单写的是工单要求，不是读回的证据。`;
    q('.hbr-midi-data').textContent=`工单：${fmt(session.ppq)} PPQ、${fmt(session.tempo)} μs/四分音符、EOT ${fmt(session.frames)} 帧；包内：${fmt(midi.ppq)} PPQ、${fmt(midi.tempo)} μs/四分音符、EOT ${fmt(midi.eotFrame)} 帧。PPQ 不同本身不等于错误，须核对实际音符帧与 EOT。`;
    q('.hbr-wav-data').textContent=`工单：${fmt(session.rate)} Hz，${windowLabel(0,session.frames)} 帧，首末非零样本 ${fmt(session.firstNonzero)}／${fmt(session.lastNonzero)}；包内：${fmt(audio.rate)} Hz，${windowLabel(0,audio.frames)} 帧，首末非零样本 ${fmt(audio.firstNonzero)}／${fmt(audio.lastNonzero)}。样本序号从零开始。`;
    paintRail('midi-source',session.frames,pitchLanes(session.notes));
    paintRail('midi-packet',midi.eotFrame,pitchLanes(midi.notes));
    paintRail('audio-source',session.frames,sampleExtent(session.firstNonzero,session.lastNonzero));
    paintRail('audio-packet',audio.frames,sampleExtent(audio.firstNonzero,audio.lastNonzero));
    body.replaceChildren(...midi.notes.map((note,i)=>{
      const row=doc.createElement('tr');
      row.className='hbr-note';
      Object.assign(row.dataset,{hbrMidi:String(note.midi),hbrStartFrame:String(note.startFrame),hbrEndFrame:String(note.endFrame)});
      const pitch=doc.createElement('th'); pitch.scope='row'; pitch.textContent=String(note.midi);
      const cell=n=>{
        const td=doc.createElement('td');
        if (!n) {td.textContent='—';return td;}
        td.setAttribute('aria-label','起帧 '+fmt(n.startFrame)+'，止帧 '+fmt(n.endFrame));
        for (const [label,value] of [['起',n.startFrame],['止',n.endFrame]]) {
          const span=doc.createElement('span'), prefix=doc.createElement('span');
          span.className='hbr-frame'; prefix.className='hbr-frame-label';
          prefix.textContent=label+' ';
          span.append(prefix,doc.createTextNode(fmt(value))); td.append(span);
        }
        return td;
      };
      const expected=cell(session.notes[i]), observed=cell(note);
      row.append(pitch,expected,observed);
      return row;
    }));
  }

  function repaint() {
    for (const {key} of FIELDS) {
      const station=stationByKey.get(key), current=station.querySelector('.hbr-current');
      station.setAttribute('aria-pressed',String(field.key===key));
      current.dataset.hbrValue=draft[key]??'';
      current.textContent=CHOICES.find(choice=>choice.id===draft[key])?.label??'未写入';
    }
    for (const tray of stage.querySelectorAll('.hbr-tray')) tray.dataset.hbrActive=String(tray.dataset.hbrPacket===field.packet);
    for (const option of options) {
      option.dataset.hbrField=field.key;
      option.setAttribute('aria-pressed',String(option.dataset.hbrValue===candidate));
    }
    write.dataset.hbrField=field.key; write.dataset.hbrValue=candidate??'';
    write.disabled=candidate===null;
    q('#hbr-editor-title').textContent=`封包 ${field.packet} · 判定 ${field.label}`;
    q('.hbr-question').textContent=field.description;
    preview.textContent=candidate?('候选：'+CHOICES.find(choice=>choice.id===candidate)?.label+'。尚未写入。'):'';
    preview.hidden=candidate===null;
    const completed=FIELDS.filter(({key})=>CHOICES.some(choice=>choice.id===draft[key])).length;
    q('.hbr-progress').textContent=`已写入 ${completed}／${FIELDS.length} 项。只有两轨都符合，整包才可接收。`;
    check.disabled=completed!==FIELDS.length;
    editor.dataset.hbrActiveField=field.key;
  }

  function clearResult() {
    delete result.dataset.hbrOutcome;
    result.hidden=true;
    q('.hbr-outcome').textContent='';
    q('.hbr-scores').replaceChildren();
    disposition.hidden=true; disposition.textContent='';
  }

  for (const f of FIELDS) {
    listen(stationByKey.get(f.key),'click',e=>{
      if (!trusted(e)) return;
      const replaceEvidence=field.packet!==f.packet;
      field=f; candidate=null;
      if (replaceEvidence) {events.open=false;showEvidence();}
      repaint();
      options[0].focus();
      status.textContent=`正在查验封包 ${f.packet} 的 ${f.label}。`;
    });
  }
  for (const option of options) {
    listen(option,'click',e=>{
      if (!trusted(e)) return;
      const choice=CHOICES.find(c=>c.id===option.dataset.hbrValue);
      if (!choice) return;
      candidate=choice.id; repaint();
      status.textContent='候选已选中，尚未写入。';
    });
  }
  listen(write,'click',e=>{
    if (!trusted(e) || !CHOICES.some(choice=>choice.id===candidate)) return;
    const value=candidate; draft={...draft,[field.key]:value}; candidate=null;
    clearResult(); repaint();
    const next=FIELDS.find(({key})=>!draft[key]);
    if (next) stationByKey.get(next.key).focus(); else check.focus();
    status.textContent=`封包 ${field.packet} 的 ${field.label} 已写入：${CHOICES.find(choice=>choice.id===value).label}。`;
  });
  listen(check,'click',e=>{
    if (!trusted(e)) return;
    const grade=gradeHybridReceiving(prepared,draft);
    if (!grade.complete) return;
    clearResult(); candidate=null; repaint();
    const scores=FIELDS.map(({key,packet,label})=>{
      const correct=grade.checks[key]===true;
      const item=doc.createElement('li');
      item.className='hbr-score';
      item.dataset.hbrField=key; item.dataset.hbrCorrect=String(correct);
      item.textContent=`封包 ${packet} · ${label}：${correct?'判定正确':'再查一次'}。${grade.feedback?.[key]??''}`;
      return item;
    });
    q('.hbr-scores').append(...scores);
    q('.hbr-outcome').textContent=grade.passed?'已核对三份包的实际内容':'还有查验项需要更正';
    if (grade.passed) {
      const intake=PACKETS.filter(id=>draft[id+'-midi']==='match'&&draft[id+'-audio']==='match');
      const hold=PACKETS.filter(id=>!intake.includes(id));
      disposition.textContent=`接收：${intake.join('、')}。暂缓：${hold.join('、')}。这只记录本次练习，并不真的接收文件。`;
      disposition.hidden=false;
    }
    result.dataset.hbrOutcome=grade.passed?'pass':'retry';
    result.hidden=false; result.focus();
    status.textContent=grade.passed?'复核通过。':'请根据实际读数重查，修改后再复核。';
  });
  listen(q('.hbr-close'),'click',e=>{if(trusted(e))onClose();});
  listen(force,'change',updateLayout);
  updateLayout(); showEvidence(); repaint();
  q('#hbr-title').focus();
  return {dispose(){
    if (disposed) return;
    disposed=true; listeners.abort();
    delete panel.dataset.hbrLayout; delete panel.dataset.hbrCase; delete panel.dataset.hbrPpq;
    panel.replaceChildren();
  }};
}
