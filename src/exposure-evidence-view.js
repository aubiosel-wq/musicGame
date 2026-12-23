import { CASES, gradeExposure } from './exposure-evidence-model.js';

const FIELD_LABELS = {
 a: '记录 A 的已知小计',
 b: '记录 B 的已知小计',
 relation: '完整记录的确切关系',
 unknown: '哪条记录有未观测段'
};
const LANE_LABELS = { a: '记录 A', b: '记录 B' };
const CASE_HELP = {
 guide: '两份记录都有最高的一档。先对齐同一格，再比较这个高度维持了多久。',
 transfer: '两份记录的形状不同。先只加有读数的格，再判断两条完整记录能不能确定是大于、等于或小于。'
};

const node = (doc, tag, content) => {
 const element = doc.createElement(tag);
 if (content !== undefined) element.textContent = content;
 return element;
};

function readingKind(rate) {
 return rate === null ? 'missing' : rate === 0 ? 'zero' : 'known';
}
function readingLabel(rate) {
 return rate === null ? '未观测' : rate === 0 ? '已证为零' : '模拟能量率 ' + rate;
}

export function mountExposureEvidence(root, { noCanvas = false } = {}) {
 const doc = root.ownerDocument;
 const compact = noCanvas || doc.defaultView?.matchMedia?.('(forced-colors: active)').matches;
 root.dataset.eeMode = compact ? 'flat' : 'spatial';
 root.innerHTML = `
  <header class="ee-brief">
   <div class="ee-heading">
    <div>
     <p class="ee-kicker">SOUNDCHECK OBSERVATORY / ENERGY LEDGER</p>
     <h2 data-ee-heading tabindex="-1">累积声能证据台</h2>
    </div>
    <span class="ee-tag">无声模拟 · 独立工单</span>
   </div>
   <p class="ee-help">每一格代表相同的一段时间。方块的高度代表虚构的能量率，不是音量、分贝或现场读数。能量率 × 持续格数，才得到这一段的模拟能量。</p>
   <div class="ee-cases" role="group" aria-label="选择声能记录工单">
    <button type="button" data-ee-case="guide" aria-pressed="true">01 · 同峰不同时</button>
    <button type="button" data-ee-case="transfer" aria-pressed="false">02 · 缺一格记录</button>
   </div>
   <p class="ee-case-help" data-ee-help></p>
  </header>
  <div class="ee-layout">
   <section class="ee-panel" aria-labelledby="ee-rails-title">
    <p class="ee-kicker">01 / ALIGN THE TIME RAILS</p>
    <h3 id="ee-rails-title">沿时间轨勘验原始格</h3>
    <p class="ee-help">按时间从左到右。点按格子，或用 Tab 后按回车，检查它是有读数、确认是零，还是没有记录。两条轨各至少查一格。</p>
    <div class="ee-stage">
     <div class="ee-axis" aria-hidden="true">采样顺序 <span>时间 →</span></div>
     <div class="ee-rails" data-ee-rails></div>
    </div>
    <div class="ee-legend" aria-label="时间轨图例">
     <span><i class="ee-sample ee-sample-rate" aria-hidden="true"></i>有读数</span>
     <span><i class="ee-sample ee-sample-zero" aria-hidden="true"></i>已证为零</span>
     <span><i class="ee-sample ee-sample-missing" aria-hidden="true"></i>未观测</span>
    </div>
    <p class="ee-inspection" data-ee-inspection role="status">还未查格。请选择一格。</p>
   </section>
   <section class="ee-panel ee-desk" aria-labelledby="ee-desk-title">
    <p class="ee-kicker">02 / WRITE THE EVIDENCE</p>
    <h3 id="ee-desk-title">手写两份小计与结论</h3>
    <p class="ee-help">只把有读数的格计入小计。完整记录的关系说的是整个时间窗，不是已知小计的关系。</p>
    <form data-ee-form autocomplete="off">
     <div class="ee-fields">
      <label>${FIELD_LABELS.a}<input name="a" type="number" inputmode="numeric" min="0" step="1"></label>
      <label>${FIELD_LABELS.b}<input name="b" type="number" inputmode="numeric" min="0" step="1"></label>
      <label>${FIELD_LABELS.relation}<select name="relation">
       <option value="">请选择</option><option value="lt">A 小于 B</option>
       <option value="eq">A 等于 B</option><option value="gt">A 大于 B</option>
       <option value="unknown">确切关系无法确定</option>
      </select></label>
      <label>${FIELD_LABELS.unknown}<select name="unknown">
       <option value="">请选择</option><option value="none">两轨均完整</option>
       <option value="a">只有 A</option><option value="b">只有 B</option>
       <option value="both">A 和 B</option>
      </select></label>
     </div>
     <div class="ee-actions">
      <button class="ee-primary" type="button" data-ee-submit disabled>核对回执</button>
      <button type="button" data-ee-clear>清空草稿</button>
     </div>
    </form>
    <div class="ee-result" data-ee-result data-ee-state="idle">
     <p data-ee-summary role="status">还没有提交回执。</p>
     <ul data-ee-checks hidden aria-label="回执四项核对"></ul>
     <p data-ee-explain hidden></p>
    </div>
   </section>
  </div>
  <p class="ee-foot">所有数字均为虚构格数和无量纲模拟单位。这个练习不播放声音、不读麦克风，不能换算实际暴露或判断个人听力风险。</p>
 `;

 const q = selector => root.querySelector(selector);
 const form = q('[data-ee-form]');
 const rails = q('[data-ee-rails]');
 const inspection = q('[data-ee-inspection]');
 const submit = q('[data-ee-submit]');
 const result = q('[data-ee-result]');
 const summary = q('[data-ee-summary]');
 const checksList = q('[data-ee-checks]');
 const explanation = q('[data-ee-explain]');
 let current;
 let selected;
 let inspected;
 let draft;

 const canAct = event => event.isTrusted && !doc.hidden && root.isConnected && root.getClientRects().length > 0;

 function clearResult(text = '还没有提交回执。') {
  result.dataset.eeState = 'idle';
  summary.textContent = text;
  checksList.replaceChildren();
  checksList.hidden = true;
  explanation.textContent = '';
  explanation.hidden = true;
 }

 function clearDraft(text) {
  form.reset();
  draft = { a: null, b: null, relation: '', unknown: '' };
  clearResult(text);
 }

 function inspect(slotButton, lane, index, rate) {
  selected?.setAttribute('aria-pressed', 'false');
  slotButton.setAttribute('aria-pressed', 'true');
  selected = slotButton;
  inspected.add(lane);

  const kind = readingKind(rate);
  inspection.dataset.eeKind = kind;
  inspection.textContent = `${LANE_LABELS[lane]} · 第 ${index + 1} 格 [${index}, ${index + 1})：${readingLabel(rate)}。` + ({
   known: '这格有读数，长度为一格。',
   zero: '有记录支持这格为零。',
   missing: '这一格没有读数，不可当成零。'
  })[kind];
  submit.disabled = inspected.size !== 2;
 }

 function renderTrack(lane) {
  const row = node(doc, 'div');
  row.className = 'ee-track';
  row.dataset.eeLane = lane.id;
  const laneTitle = node(doc, 'h4', LANE_LABELS[lane.id]);
  const timeline = node(doc, 'div');
  timeline.className = 'ee-timeline';
  timeline.setAttribute('role', 'group');
  timeline.setAttribute('aria-label', LANE_LABELS[lane.id] + '时间格');
  timeline.style.setProperty('--ee-slots', lane.slots.length);

  lane.slots.forEach((rate, index) => {
   const control = node(doc, 'button');
   control.type = 'button';
   control.className = 'ee-slot';
   control.dataset.eeSlot = lane.id + ':' + index;
   control.dataset.eeReading = rate ?? 'missing';
   control.setAttribute('aria-label', `${LANE_LABELS[lane.id]}，第 ${index + 1} 格：${readingLabel(rate)}`);
   control.setAttribute('aria-pressed', 'false');

   const platform = node(doc, 'span');
   platform.className = 'ee-platform';
   platform.setAttribute('aria-hidden', 'true');
   const block = node(doc, 'span');
   block.className = 'ee-block';
   platform.append(block);
   const tick = node(doc, 'span', `第 ${index + 1} 格`);
   tick.className = 'ee-tick';
   const value = node(doc, 'strong', rate ?? '缺测');
   value.className = 'ee-value';
   control.append(platform, tick, value);
   control.addEventListener('click', event => {
    if (canAct(event)) inspect(control, lane.id, index, rate);
   });
   timeline.append(control);
  });
  row.append(laneTitle, timeline);
  return row;
 }

 function selectCase(id) {
  const chosen = CASES.find(item => item.id === id);
  if (!chosen) return;
  current = chosen;
  selected = null;
  inspected = new Set();
  submit.disabled = true;
  delete inspection.dataset.eeKind;
  inspection.textContent = '还未查格。请选择一格。';
  q('[data-ee-help]').textContent = CASE_HELP[id];
  rails.replaceChildren(...chosen.lanes.map(renderTrack));
  for (const button of root.querySelectorAll('[data-ee-case]')) {
   button.setAttribute('aria-pressed', String(button.dataset.eeCase === id));
  }
  clearDraft();
 }

 function renderOutcome() {
  const graded = gradeExposure(current.id, draft);
  result.dataset.eeState = graded.pass ? 'pass' : 'retry';
  summary.textContent = graded.pass ? '回执通过。四项证据一致。' : '回执待修订。逐项核查证据。';
  checksList.replaceChildren(...Object.entries(FIELD_LABELS).map(([key, label]) => {
   const ok = graded.checks[key];
   const item = node(doc, 'li', label + '：' + (ok ? '符合' : '需复核'));
   item.dataset.eeCriterion = key;
   item.dataset.eePass = String(ok);
   return item;
  }));
  checksList.hidden = false;

  const complete = [draft.a, draft.b].every(Number.isInteger) && draft.relation && draft.unknown;
  if (graded.pass) {
   explanation.textContent = current.id === 'guide'
    ? '两轨的最高率相同，但 B 多维持了一个有读数的时间格，所以整段能量不同。'
    : '两轨已知小计相等，A 的末格确认为零，B 的末格却未观测。B 不会更低，但有可能相等、也有可能更大，不能确定确切关系。';
  } else if (!complete) {
   explanation.textContent = '四栏都需要明确填写；空白不是零，也不是一项选择。';
  } else if (current.id === 'guide') {
   explanation.textContent = '不要只比最高的一格。沿两条轨各加一次，检查有读数的格数。';
  } else {
   explanation.textContent = '把有证据支持的零与未知分开，再比较你能确定的整段关系。';
  }
  explanation.hidden = false;
 }

 for (const button of root.querySelectorAll('[data-ee-case]')) {
  button.addEventListener('click', event => {
   if (canAct(event) && current.id !== button.dataset.eeCase) selectCase(button.dataset.eeCase);
  });
 }
 for (const name of Object.keys(FIELD_LABELS)) {
  const field = form.elements.namedItem(name);
  const onEdit = event => {
   if (!canAct(event)) return;
   const value = typeof draft[name] === 'string' ? field.value :
    /^\d+$/.test(field.value) && Number.isSafeInteger(Number(field.value)) ? Number(field.value) : null;
   if (value !== draft[name]) {
    draft[name] = value;
    if (result.dataset.eeState !== 'idle') clearResult('草稿已改动，请重新核对。');
   }
  };
  field.addEventListener('input', onEdit);
  field.addEventListener('change', onEdit);
 }
 form.addEventListener('submit', event => event.preventDefault());
 submit.addEventListener('click', event => {
  if (canAct(event) && inspected.size === 2) renderOutcome();
 });
 q('[data-ee-clear]').addEventListener('click', event => {
  if (canAct(event)) clearDraft('草稿已清空。');
 });

 const reset = () => selectCase('guide');
 reset();
 return reset;
}
