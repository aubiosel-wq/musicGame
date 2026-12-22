import { SIGNAL_DECISION_CASES, SIGNAL_DECISION_THRESHOLDS, SIGNAL_DECISION_CLAIMS,
  evaluateSignalDecision, gradeSignalDecision } from './signal-decision-model.js';

const mode = document.getElementById('signal-decision');
if (mode) mount(mode);

function mount(mode) {
  const $ = name => mode.querySelector('#sd-' + name);
  const set = (name, copy) => { $(name).textContent = copy; };
  const node = (tag, copy) => {
    const el = document.createElement(tag);
    if (copy !== undefined) el.textContent = copy;
    return el;
  };
  const rail = $('rail'), canvas = $('canvas');
  const thresholdButtons = [...mode.querySelectorAll('[data-sd-threshold]')];
  const caseButtons = [...mode.querySelectorAll('[data-sd-case]')].filter(el => el.tagName === 'BUTTON');
  const labels = Object.freeze({1:'全报有', 2:'≥ 2 报有', 3:'≥ 3 报有', 4:'全报无'});
  const outcomes = Object.freeze({
    hit: ['命中','#c0f3da','○'], miss: ['漏报','#ffd58e','△'],
    falseAlarm: ['误报','#f4b6bb','◇'], correctRejection: ['正确拒绝','#b9d9f2','□'],
  });
  const columns = Object.keys(outcomes);
  const forcedColors = matchMedia('(forced-colors: active)');
  let ctx;
  let study = SIGNAL_DECISION_CASES[0], chosen = null, mounted = false, pointer = null, activation = null;
  const observed = new Map(), ticketRows = new Map();

  const comparable = () => observed.has(2) && observed.has(3);
  const gradeInput = () => ({
    threshold: Number($('policy').value),
    cost: $('cost').valueAsNumber,
    claim: $('claim').value,
  });
  const draftComplete = draft => SIGNAL_DECISION_THRESHOLDS.includes(draft.threshold) &&
    Number.isInteger(draft.cost) && draft.cost >= 0 && draft.cost <= 100 &&
    SIGNAL_DECISION_CLAIMS.includes(draft.claim);

  function clearReview() {
    const result = $('result');
    result.hidden = true;
    delete result.dataset.passed;
    result.replaceChildren();
    set('status','');
  }
  function syncReview() {
    const ready = comparable();
    for (const el of [$('policy'),$('cost'),$('claim')]) el.disabled = !ready;
    $('check').disabled = !ready || !draftComplete(gradeInput());
  }

  function makeLedger() {
    ticketRows.clear();
    const rows = study.tickets.map(ticket => {
      const row = node('tr');
      Object.assign(row.dataset, { ticketId:ticket.id, level:ticket.level, present:ticket.present, yes:'', outcome:'' });
      const title = node('th',ticket.id);
      title.scope = 'row';
      row.append(title,node('td',ticket.level),node('td',ticket.present ? '有' : '无'),node('td','—'),node('td','—'));
      ticketRows.set(ticket.id,row);
      return row;
    });
    $('ledger').replaceChildren(...rows);
  }
  function showDecision(result) {
    for (const el of mode.querySelectorAll('[data-sd-outcome]')) {
      const number = result?.counts[el.dataset.sdOutcome];
      el.querySelector('output').textContent = number === undefined ? '—' : number;
    }
    for (const { ticket,yes,outcome } of result?.decisions ?? []) {
      const row = ticketRows.get(ticket.id);
      row.dataset.yes = String(yes);
      row.dataset.outcome = outcome;
      row.cells[3].textContent = yes ? '报有' : '报无';
      row.cells[4].textContent = outcomes[outcome][0];
    }
  }
  function comparison() {
    const rows = SIGNAL_DECISION_THRESHOLDS.filter(t=>observed.has(t)).map(t => {
      const result = observed.get(t), row = node('tr');
      row.dataset.threshold = String(t);
      const heading = node('th',labels[t]);
      heading.scope = 'row';
      row.append(heading);
      for (const [column,value] of [...columns.map(column=>[column,result.counts[column]]),['correct',result.correct]]) {
        const cell = node('td',value);
        cell.dataset.column = column;
        row.append(cell);
      }
      return row;
    });
    if (!rows.length) {
      const tr = node('tr'), td = node('td','还没有观察记录');
      td.colSpan = 6;
      tr.append(td);
      rows.push(tr);
    }
    $('comparison-rows').replaceChildren(...rows);
  }
  function chooseThreshold(t, fromScene = false) {
    if (!mounted || !mode.open || !SIGNAL_DECISION_THRESHOLDS.includes(t)) return;
    const result = evaluateSignalDecision(study.id,t);
    if (!result) return;
    chosen = result;
    if (!observed.has(t)) observed.set(t,result);
    rail.dataset.threshold = String(t);
    set('rail-label',labels[t]);
    for (const button of thresholdButtons) button.setAttribute('aria-pressed',String(Number(button.dataset.sdThreshold)===t));
    showDecision(result);
    comparison();
    syncReview();
    set('comparison-state',labels[t] + '：' + result.correct + ' / ' + result.total + ' 判决正确。' +
      (comparable() ? ' 两道中间门槛都已观察，可以提交判决。' : ' 请分别查看 ≥ 2 与 ≥ 3。'));
    draw();
    if (fromScene) thresholdButtons.find(button=>Number(button.dataset.sdThreshold)===t)?.focus({preventScroll:true});
  }
  function reset(id) {
    const next = SIGNAL_DECISION_CASES.find(c=>c.id===id);
    if (!next) return;
    study = next;
    chosen = null;
    pointer = null;
    activation = null;
    observed.clear();
    rail.dataset.case = study.id;
    rail.dataset.threshold = '';
    for (const b of caseButtons) b.setAttribute('aria-pressed',String(b.dataset.sdCase===study.id));
    for (const b of thresholdButtons) b.setAttribute('aria-pressed','false');
    for (const el of [$('policy'),$('cost'),$('claim')]) el.value = '';
    set('rail-label','门槛未设置');
    set('brief',study.id==='guide' ?
      '筛查一批模拟证物。查看两道中间门槛，再选择能使总损失最低的一条报告规则。' :
      '证物批次和委托代价都变了。请重新比较，不沿用上一案的门槛。');
    set('miss-cost',study.missCost);
    set('false-alarm-cost',study.falseAlarmCost);
    set('comparison-state','证物已锁定。请移动门槛，查看 ≥ 2 与 ≥ 3 的判决。');
    makeLedger();
    showDecision(null);
    comparison();
    clearReview();
    syncReview();
    draw();
  }
  function grade(event) {
    event.preventDefault();
    const draft = gradeInput();
    if (!comparable() || !draftComplete(draft)) return;
    const verdict = gradeSignalDecision(study.id,draft);
    const result = $('result'), list = node('ul');
    const copy = {
      policy:['所选规则的总损失最低。','规则尚未使总损失最低。请比较漏报、误报各自的代价。'],
      cost:['填写的损失与所选规则相符。','填写的损失与所选规则不符。请分别乘以本案的两种代价再相加。'],
      claim:['解释准确：证物未变，移动的是报告门槛。','结论超出了证据。这里没有改变或测量听觉敏锐度。'],
    };
    for (const key of Object.keys(copy)) {
      const passed = verdict[key] === true;
      const li = node('li',(passed ? '✓ ' : '· ') + copy[key][passed ? 0 : 1]);
      Object.assign(li.dataset,{sdAxis:key,passed});
      list.append(li);
    }
    result.dataset.passed = String(verdict.passed);
    result.replaceChildren(node('h4',verdict.passed ? '判决方案通过' : '判决方案仍可调整'),list);
    result.hidden = false;
    set('status',verdict.passed ? '通过。本凭证只核对模拟决策，不表示听觉变好。' : '已核对三项。可以调整后再提交。');
  }

  const fill = (points,color,edge) => {
    ctx.beginPath();
    for (const [i,[x,y]] of points.entries()) i ? ctx.lineTo(x,y) : ctx.moveTo(x,y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (edge) { ctx.strokeStyle=edge; ctx.lineWidth=1; ctx.stroke(); }
  };
  function line(x1,y1,x2,y2,color,width=1) {
    ctx.beginPath();
    ctx.moveTo(x1,y1); ctx.lineTo(x2,y2);
    ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
  }
  function label(copy,x,y,color,size=11,strong=false) {
    ctx.textBaseline='middle'; ctx.textAlign='center';
    ctx.font=(strong ? '700 ' : '500 ') + size + 'px system-ui,sans-serif';
    ctx.fillStyle=color; ctx.fillText(copy,x,y);
  }
  function glyph(x,y,shape,color) {
    const r=4.7;
    ctx.fillStyle=color;
    if (shape==='hit') {
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
    } else if (shape==='miss') fill([[x,y-r],[x+r,y+r],[x-r,y+r]],color);
    else if (shape==='falseAlarm') fill([[x-r,y],[x,y-r],[x+r,y],[x,y+r]],color);
    else ctx.fillRect(x-r*.8,y-r*.8,r*1.6,r*1.6);
  }
  function handle(t,w,h) { return { x:w*(2*t-1)/8, y:.2*h, halfWidth:Math.min(30,w/8-1), halfHeight:24 }; }
  function draw() {
    if (!ctx || !mode.open || canvas.hidden) return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (w<1 || h<1) return;
    const scale=Math.min(devicePixelRatio||1,2);
    const rw=Math.round(w*scale),rh=Math.round(h*scale);
    if (canvas.width!==rw) canvas.width=rw;
    if (canvas.height!==rh) canvas.height=rh;
    ctx.setTransform(rw/w,0,0,rh/h,0,0);
    const horizon=.33*h, front=.94*h;
    const sky=ctx.createLinearGradient(0,0,w,h);
    sky.addColorStop(0,'#1b344b'); sky.addColorStop(1,'#0a1727');
    ctx.fillStyle=sky; ctx.fillRect(0,0,w,h);
    const left=.024*w,right=.976*w,narrow=.14*w;
    const platform=ctx.createLinearGradient(0,horizon,0,front);
    platform.addColorStop(0,'#25465b'); platform.addColorStop(1,'#172f41');
    fill([[narrow,horizon],[w-narrow,horizon],[right,front],[left,front]],platform,'#537b8d');
    fill([[left,front],[right,front],[right-5,front+7],[left+5,front+7]],'#101d2a','#324e61');
    for (let i=0;i<7;i++) {
      const f=i/6;
      line(narrow+(w-2*narrow)*f,horizon,left+(right-left)*f,front,'#39576c');
    }
    for (const f of [.10,.24,.43,.67,.86]) {
      line(narrow+(left-narrow)*f,horizon+(front-horizon)*f,w-narrow+(right-w+narrow)*f,horizon+(front-horizon)*f,'#324f62');
    }
    const u=w/4;
    for (let s=1;s<=3;s++) {
      const x=w*s/4, bw=Math.min(u*.74,114), y=.40*h;
      fill([[x-bw/2,y],[x+bw/2,y],[x+bw*.47,y+19],[x-bw*.47,y+19]],'#29465c','#6c8f9f');
      label('等级 '+s,x,y+10,'#ecf7ff',11,true);
    }
    const yA=h*.55, yB=h*.74;
    label('真实有',w*.07,yA-16,'#cee6ee',10,true);
    label('真实无',w*.07,yB-16,'#cee6ee',10,true);
    const grouped=new Map(), decisions=new Map(chosen?.decisions.map(d=>[d.ticket.id,d])??[]);
    for (const ticket of study.tickets) {
      const key=ticket.level+'-'+ticket.present;
      const subset=grouped.get(key) ?? [];
      subset.push(ticket);
      grouped.set(key,subset);
    }
    for (const subset of grouped.values()) {
      const {level,present}=subset[0], center=w*level/4, y=present ? yA : yB;
      const spacing=Math.max(10,Math.min(u*.15,14)), count=Math.min(subset.length,5);
      for (const [i,ticket] of subset.entries()) {
        const result=decisions.get(ticket.id), shape=result?.outcome ?? (present?'hit':'correctRejection');
        glyph(center+(i%5-(count-1)/2)*spacing, y+Math.floor(i/5)*12,shape,result?outcomes[shape][1]:'#a9c9d6');
      }
    }
    if (chosen) {
      const x=handle(chosen.threshold,w,h).x;
      fill([[x-4,h*.295],[x+4,h*.305],[x+4,h*.865],[x-4,h*.855]],'#9cead066','#b8fce5');
      fill([[x+4,h*.305],[x+9,h*.28],[x+9,h*.84],[x+4,h*.865]],'#4fa88d76','#80cdb2');
      label('门槛',x,front-9,'#c0f6e2',11,true);
    } else label('请选择报告门位',w/2,front-9,'#adcad9',11,true);

    for (const t of SIGNAL_DECISION_THRESHOLDS) {
      const {x,y,halfWidth,halfHeight}=handle(t,w,h), b=halfWidth,c=halfHeight;
      const active=chosen?.threshold===t;
      fill([[x-b,y-c],[x+b,y-c],[x+b-4,y+c],[x-b+4,y+c]],active?'#a5efd8':'#28475e',active?'#d8fbf0':'#7593aa');
      fill([[x-b+4,y+c],[x+b-4,y+c],[x+b-7,y+c+5],[x-b+7,y+c+5]],active?'#508f80':'#132738');
      label(labels[t],x,y,active?'#123632':'#effaff',w<345?10:12,true);
    }
  }
  function drawMode() {
    if (!mode.open) return;
    if (ctx === undefined && !forcedColors.matches) ctx = canvas.getContext('2d');
    const fallback=!ctx || forcedColors.matches;
    rail.dataset.renderer=fallback?'fallback':'canvas';
    canvas.hidden=fallback;
    $('fallback').hidden=!fallback;
    draw();
  }
  function getHit(event) {
    const bounds=canvas.getBoundingClientRect(), x=event.clientX-bounds.left, y=event.clientY-bounds.top;
    return SIGNAL_DECISION_THRESHOLDS.find(t=>{
      const pos=handle(t,bounds.width,bounds.height);
      return Math.abs(x-pos.x)<=pos.halfWidth && Math.abs(y-pos.y)<=pos.halfHeight;
    });
  }

  const initialize=()=>{
    if (!mode.open) return;
    if (!mounted) { mounted=true; reset(study.id); }
    drawMode();
  };
  const isDeepLink=()=>location.hash==='#signal-decision';
  const openFromHash=()=>{
    if (!isDeepLink()) return false;
    mode.open=true;
    initialize();
    return true;
  };
  const focusDeepLink=()=>{
    if (!isDeepLink() || !mode.open || document.activeElement!==document.body) return;
    const title=$('title');
    title.focus({preventScroll:true});
    title.scrollIntoView({block:'start',behavior:'instant'});
  };
  const queueDeepLinkFocus=()=>requestAnimationFrame(focusDeepLink);
  mode.addEventListener('toggle',initialize);
  window.addEventListener('hashchange',()=>{ if (openFromHash()) queueDeepLinkFocus(); });
  forcedColors.addEventListener('change',drawMode);
  if (typeof ResizeObserver === 'function') new ResizeObserver(draw).observe(canvas);
  else window.addEventListener('resize',draw);

  for (const b of caseButtons) b.addEventListener('click',()=>{ if (b.dataset.sdCase!==study.id) reset(b.dataset.sdCase); });
  for (const b of thresholdButtons) b.addEventListener('click',()=>chooseThreshold(Number(b.dataset.sdThreshold)));
  const editDraft=()=>{ clearReview(); syncReview(); };
  for (const el of [$('policy'),$('cost'),$('claim')]) el.addEventListener('input',editDraft);
  for (const el of [$('policy'),$('claim')]) el.addEventListener('change',editDraft);
  $('review-form').addEventListener('submit',grade);
  $('reset').addEventListener('click',()=>reset(study.id));
  canvas.addEventListener('pointerdown',event=>{
    activation=null;
    pointer=event.isPrimary && event.button===0 ? { id:event.pointerId,t:getHit(event) } : null;
  });
  canvas.addEventListener('pointerup',event=>{
    const t=getHit(event);
    activation=pointer?.id===event.pointerId && pointer.t===t ? t : null;
    pointer=null;
  });
  canvas.addEventListener('pointercancel',()=>{ pointer=null; activation=null; });
  canvas.addEventListener('click',event=>{
    const t=activation;
    activation=null;
    // Transfer focus after synthesized touch/mousedown focus defaults.
    if (t && getHit(event)===t) chooseThreshold(t,true);
  });
  if (openFromHash()) {
    // Initial browser fragment processing can blur focus set by a deferred
    // module before load. Hand off once after this navigation settles.
    if (document.readyState==='complete') queueDeepLinkFocus();
    else window.addEventListener('pageshow',queueDeepLinkFocus,{once:true});
  }
  initialize();
}
