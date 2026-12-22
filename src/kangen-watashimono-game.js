import { CASES, SHIFT_CHOICES, SOURCES, SCOPE, emptyDraft, grade } from './kangen-watashimono-model.js';
import { mountWatashimono } from './kangen-watashimono-scene.js';

const annex = document.getElementById('kw-watashimono');
if (annex) mount(annex);

function mount(root) {
  const $ = id => root.querySelector('#kw-wt-' + id);
  const text = (id, copy) => { $(id).textContent = copy; };
  const el = (tag, copy) => {
    const element = document.createElement(tag);
    if (copy !== undefined) element.textContent = copy;
    return element;
  };
  const makeOption = (value, label) => {
    const option = el('option', label);
    option.value = value;
    return option;
  };
  const keyLabels = { shift: '移位量', exception: '位置标记', claim: '证据结论' };
  const highContrast = matchMedia('(forced-colors: active)');
  const noCanvas = new URLSearchParams(location.search).get('noCanvas') === '1';
  const canvas = $('canvas');
  const marks = Array.from({ length: 7 }, (_, n) => $(n ? 'mark-' + n : 'mark-none'));
  let current = CASES[0], draft = emptyDraft(), scene = null;
  let sceneAttempted = false, claimList = new Map(), rows = [];

  $('shift').replaceChildren(makeOption('', '请选择移位量'), ...SHIFT_CHOICES.map(n =>
    makeOption(String(n), (n > 0 ? '+' : '') + String(n) + ' 半音')));
  $('sources').replaceChildren(...SOURCES.map(source => {
    const li = el('li'), link = el('a', source.title);
    link.href = source.url;
    li.append(link);
    return li;
  }));
  text('scope', SCOPE);

  function clearResult() {
    const result = $('result');
    delete result.dataset.passed;
    result.textContent = '';
    $('feedback').replaceChildren();
  }

  function renderMarker() {
    marks.forEach((button, number) => button.setAttribute('aria-pressed', String(number === draft.exception)));
    rows.forEach((row, i) => { row.dataset.marked = String(draft.exception === i + 1); });
    const number = draft.exception;
    text('evidence', number === null ? '未放置位置标记。' : number === 0 ? '已标记：无例外。' :
      '已标记音 ' + number + '：原线 ' + current.source[number - 1] + '，对照线 ' + current.target[number - 1] + '。');
    if (!canvas.hidden) scene?.render({ source: current.source, target: current.target, exception: number });
  }

  function renderClaim() {
    for (const [id, li] of claimList) li.dataset.selected = String(draft.claim === id);
  }

  function buildRows() {
    rows = current.source.map((source, i) => {
      const row = el('tr'), head = el('th', i + 1), a = el('td', source), b = el('td', current.target[i]);
      head.scope = 'row';
      row.dataset.number = String(i + 1);
      row.append(head, a, b);
      return row;
    });
    $('readings').tBodies[0].replaceChildren(...rows);
  }

  function mountClaim() {
    claimList = new Map();
    text('claim-prompt', current.claimPrompt);
    const options = current.claimOptions.map(({ id, label }, i) => {
      claimList.set(id, el('li', label));
      return makeOption(id, '选项 ' + String.fromCharCode(65 + i));
    });
    $('claim').replaceChildren(makeOption('', '请选择证据结论'), ...options);
    $('claim-options').replaceChildren(...claimList.values());
  }

  function reset() {
    draft = emptyDraft();
    $('claim').value = '';
    $('shift').value = '';
    renderClaim();
    renderMarker();
    clearResult();
  }

  function setCase(next) {
    current = next;
    for (const c of CASES) {
      const button = $('case-' + c.id);
      button.textContent = c.title;
      button.setAttribute('aria-pressed', String(c === current));
    }
    text('prompt', current.prompt);
    buildRows();
    mountClaim();
    reset();
  }

  function chooseMarker(number) {
    draft.exception = number;
    renderMarker();
    clearResult();
  }

  function modes() {
    if (!root.open) {
      canvas.hidden = true;
      $('fallback').hidden = true;
      scene?.cancel();
      return;
    }
    const mayUseScene = !highContrast.matches && !noCanvas;
    if (!sceneAttempted && mayUseScene) {
      sceneAttempted = true;
      scene = mountWatashimono(canvas, chooseMarker);
    }
    canvas.hidden = !mayUseScene || !scene;
    $('fallback').hidden = !canvas.hidden;
    if (canvas.hidden) scene?.cancel();
    renderMarker();
  }

  for (const c of CASES) $('case-' + c.id).addEventListener('click', () => {
    if (c !== current) setCase(c);
  });
  marks.forEach((button, number) => button.addEventListener('click', () => chooseMarker(number)));
  $('shift').addEventListener('change', () => {
    draft.shift = $('shift').value === '' ? null : Number($('shift').value);
    clearResult();
  });
  $('claim').addEventListener('change', () => {
    draft.claim = $('claim').value || null;
    renderClaim();
    clearResult();
  });
  $('check').addEventListener('click', () => {
    const review = grade(current.id, draft);
    $('result').dataset.passed = String(review.passed);
    text('result', review.passed ? '本例的三项判断都吻合。' : '这次核查还有未吻合的项目。');
    $('feedback').replaceChildren(...Object.entries(review.checks).map(([key, pass]) => {
      const line = el('li', keyLabels[key] + '：' + review.feedback[key]);
      line.dataset.check = key;
      line.dataset.passed = String(pass);
      return line;
    }));
  });
  $('reset').addEventListener('click', reset);
  root.addEventListener('toggle', modes);
  highContrast.addEventListener('change', modes);
  setCase(current);
  modes();
}
