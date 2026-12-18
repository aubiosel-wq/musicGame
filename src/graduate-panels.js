import { escapeHtml, icon } from './ui.js';
import { compressedDb, groupStarts, highpassDb, intervalVector, micDelta, phaseDb, pulses, reserve, tuningBeat } from './graduate-model.js';
import { noteName } from './music.js';

const pointNames = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const colors = ['#ddfb8d', '#c5aafb', '#8de3e5', '#ffba9f', '#ee9dcc', '#b3b4ff'];
const svgHead = (label, viewBox = '0 0 480 180') =>
  '<svg role="img" aria-label="' + escapeHtml(label) + '" viewBox="' + viewBox + '" xmlns="http://www.w3.org/2000/svg">';

const pitchPoint = (pitch, radius) => [
  150 + radius * Math.sin(pitch * Math.PI / 6), 150 - radius * Math.cos(pitch * Math.PI / 6),
];

function polygon(values, className) {
  if (!values.length) return '';
  const locations = [...values].sort((a, b) => a - b).map((pitch) => pitchPoint(pitch, 101).join(',')).join(' ');
  return '<polygon points="' + locations + '" class="' + className + '"/>';
}

function circle(source, chosen, axis = false, annotate = false) {
  const spokes = pointNames.map((label, index) => {
    const [x, y] = pitchPoint(index, 101);
    const [tx, ty] = pitchPoint(index, 126);
    return '<line x1="150" y1="150" x2="' + x + '" y2="' + y + '" class="g-spoke"/>' +
      '<circle cx="' + x + '" cy="' + y + '" r="' + (source.includes(index) || chosen.includes(index) ? 5 : 2.5) +
      '" class="' + (chosen.includes(index) ? 'g-point' : source.includes(index) ? 'g-reference' : 'g-dot') + '"/>' +
      '<text x="' + tx + '" y="' + (ty + 4) + '" text-anchor="middle">' + label + '</text>';
  }).join('');
  const lines = annotate ? source.flatMap((pitch, index) => source.slice(index + 1).map((other) => {
    const distance = Math.min(other - pitch, 12 - other + pitch);
    const [x, y] = pitchPoint(pitch, 101);
    const [u, v] = pitchPoint(other, 101);
    return '<line tabindex="0" x1="' + x + '" y1="' + y + '" x2="' + u + '" y2="' + v +
      '" class="g-inspect" aria-label="' + pointNames[pitch] + ' 到 ' + pointNames[other] + '，音程类 ' + distance +
      '"><title>' + pointNames[pitch] + '–' + pointNames[other] + ' · IC ' + distance + '</title></line>';
  })).join('') : '';
  return svgHead('音级圆。参考音 ' + source.map((pitch) => pointNames[pitch]).join('、') +
    '。选中音 ' + chosen.map((pitch) => pointNames[pitch]).join('、'), '0 0 300 300') +
    '<circle cx="150" cy="150" r="101" class="g-ring"/><circle cx="150" cy="150" r="70" class="g-inner-ring"/>' +
    (axis ? '<path d="M150 23V277" class="g-axis"/>' : '') + polygon(source, 'g-ghost') + polygon(chosen, 'g-shape') + spokes + lines + '</svg>';
}

export function actionButton(action, value, label, attributes = '', glyph = '', classes = '') {
  return '<button type="button" class="button ' + classes + '" data-action="' + action + '" data-value="' + value + '" ' +
    attributes + '>' + (glyph ? icon(glyph, 16) : '') + label + '</button>';
}

const runningButton = (mode, label, playing) => actionButton(
  'grad-play', mode, playing === mode ? '停止 · ' + label : label,
  'aria-pressed="' + (playing === mode) + '"', playing === mode ? 'stop' : 'play',
);

export function rhythmPanel(mission, state, playing) {
  const count = pulses(mission.groups);
  const groups = groupStarts(mission.groups);
  const rows = mission.voices.map(({ label, fixed }, index) =>
    '<div class="grad-grid-row"><span class="grad-row-label">' + label + (fixed ? '<small>伴奏</small>' : '') + '</span>' +
    Array.from({ length: count }, (_, step) => {
      const on = state.pattern[index].includes(step);
      return '<button type="button" class="grad-cell ' + (groups.includes(step) ? 'group-start ' : '') + (on ? 'lit' : '') +
        '" aria-label="' + label + ' 第 ' + (step + 1) + ' 格" aria-pressed="' + on + '" data-grad-step="' + step +
        '" data-action="grad-cell" data-value="' + index + '-' + step + '" ' + (fixed ? 'disabled' : '') +
        '><span aria-hidden="true"></span></button>';
    }).join('') + '</div>').join('');
  return '<div class="grad-transport">' + runningButton('reference', '听示范', playing) + runningButton('mine', '播放我的节奏', playing) +
    '<span>' + mission.groups.join(' + ') + (mission.id === 'vertical-layers' ? ' · 状态段' : ' · 脉冲分组') + '</span></div>' +
    '<div class="grad-sequencer sequence-scroll" data-scroll-key="grad-grid"><div class="grad-grid" style="--pulses:' + count + '">' +
    '<div class="grad-grid-row grad-grid-count"><span>' + (mission.id === 'vertical-layers' ? '危险值' : '脉冲') + '</span>' +
    Array.from({ length: count }, (_, step) => '<span class="' + (groups.includes(step) ? 'group-start' : '') +
      '" data-grad-step="' + step + '">' + (mission.id === 'vertical-layers' ? [10, 45, 80, 20][step] : step + 1) + '</span>').join('') +
    '</div>' + rows + '</div></div>';
}

function flowDiagram(steps) {
  return '<ol class="grad-flow" aria-label="流程">' + steps.map((step) => '<li>' + step + '</li>').join('') + '</ol>';
}

function pairedDiagram({ labels, pairs, series }) {
  const y = (value) => 144 - value * 11.4;
  const grid = [0, 2, 4, 6, 8, 10].map((value) => '<path d="M53 ' + y(value) + 'H429"/><text x="42" y="' + (y(value) + 4) +
    '" text-anchor="end">' + value + '</text>').join('');
  const lines = pairs.map(([left, right], index) => {
    const offset = index * 3 - pairs.length * 1.5;
    const x1 = 122 + offset;
    const x2 = 354 + offset;
    return '<g style="--series:' + colors[index] + '"><title>' + (series?.[index] ?? '参与者 ' + (index + 1)) + ' · ' + left + ' → ' + right +
      '</title><line x1="' + x1 + '" y1="' + y(left) + '" x2="' + x2 + '" y2="' + y(right) +
      '"/><circle cx="' + x1 + '" cy="' + y(left) + '" r="4"/><circle cx="' + x2 + '" cy="' + y(right) + '" r="4"/></g>';
  }).join('');
  return '<figure class="grad-chart paired"><figcaption>' + (series ? '标准化偏差 · 分数越高偏差越大' : '模拟数据 · 每条线代表一位参与者') +
    '</figcaption>' + svgHead(pairs.map(([a, b], index) => (series?.[index] ?? '参与者 ' + (index + 1)) + ' ' + a + ' 对 ' + b).join('；')) +
    '<g class="g-grid">' + grid + '</g><g class="g-pairs">' + lines + '</g><text x="122" y="168" text-anchor="middle">' + labels[0] +
    '</text><text x="354" y="168" text-anchor="middle">' + labels[1] + '</text></svg>' +
    (series ? '<div class="grad-series">' + series.map((label, i) => '<span style="--series:' + colors[i] + '">' + label + '</span>').join('') + '</div>' : '') +
    '</figure>';
}

function diagramView(diagram) {
  if (!diagram) return '';
  if (diagram.type === 'flow') return flowDiagram(diagram.steps);
  if (diagram.type === 'paired') return pairedDiagram(diagram);
  if (diagram.type === 'set') return '<div class="grad-inline-set">' + circle(diagram.source, [], false, true) +
    '<p>12 个音级围成一圈。相邻点的距离为一个半音。<br><span>将指针移到连线上可查看距离。</span></p></div>';
  return '';
}

const optionLabel = (option) => escapeHtml(option?.label ?? option ?? '待选择');

export function arrangePanel(mission, state, playing, audible) {
  const configured = mission.slots.every((_, index) => state.slots[index] !== null);
  const slotPreview = mission.slots.map(({ label, options }, index) =>
    '<div class="grad-slot-clip" data-grad-step="' + index + '"><small>' + label + '</small><strong>' +
    optionLabel(options[state.slots[index]]) + '</strong></div>').join('');
  return (audible ? '<div class="grad-transport">' + (mission.reference ? runningButton('reference', '听原句', playing) : '') +
    runningButton('mine', '播放整段', playing) + '<span>' + (configured ? '已接好全部片段' : '选择片段，试听并组装') + '</span></div>' : '') +
    diagramView(mission.diagram) + '<div class="grad-clips">' + slotPreview + '</div>' +
    '<div class="grad-slot-options">' + mission.slots.map(({ label, options }, index) =>
      '<fieldset><legend>' + label + '</legend><div>' + options.map((option, choice) => {
        const active = state.slots[index] === choice;
        return actionButton('grad-slot', index + '-' + choice, optionLabel(option),
          'aria-pressed="' + active + '"', option?.notes || option?.melody ? 'waveform' : '', 'grad-option' + (active ? ' chosen' : ''));
      }).join('') + '</div></fieldset>').join('') + '</div>';
}

export function wheelPanel(mission, state, playing) {
  const vector = intervalVector(state.pitches);
  return '<div class="grad-transport">' + runningButton('reference', '听参考集合', playing) +
    (state.pitches.length ? runningButton('mine', '听我的集合', playing) : '') + '<span>顺时针每格一个半音</span></div>' +
    '<div class="grad-wheel">' + circle(mission.source, state.pitches, mission.axis) +
    '<div><div class="grad-legend"><span>参考</span><span>我的集合</span></div><div class="grad-pitch-keys">' +
    pointNames.map((label, pitch) => actionButton('grad-pitch', pitch, label, 'aria-pressed="' + state.pitches.includes(pitch) + '"',
      '', state.pitches.includes(pitch) ? 'chosen' : '')).join('') + '</div>' +
    '<div class="grad-vector" aria-label="我的音程类向量"><span>音程类向量</span>' +
    vector.map((count, index) => '<span><b>' + count + '</b><small>IC ' + (index + 1) + '</small></span>').join('') + '</div></div></div>';
}

export function writingPanel(mission, state, playing) {
  const columns = mission.given.length;
  const species = mission.exercise === 'species';
  const givenLabel = species ? '低声部' : '原列';
  const columnClass = (index) => index % (species ? 2 : 4) === 0 ? ' group-start' : '';
  return '<div class="grad-transport">' + runningButton('reference', '听' + givenLabel, playing) +
    runningButton('mine', '听我的写作', playing) + '<span>在每一格放一个音</span></div>' +
    '<div class="grad-writing sequence-scroll" data-scroll-key="grad-writing"><div class="grad-writing-grid" style="--pulses:' + columns + '">' +
    '<div class="grad-write-row grad-given"><span>' + givenLabel + '</span>' + mission.given.map((note, index) =>
      '<span class="' + columnClass(index) + '" data-grad-step="' + index + '">' + (species && index % 2 ? '·' : noteName(note)) + '</span>').join('') +
    '</div>' + [...mission.scale].reverse().map((note) => '<div class="grad-write-row"><span>' + noteName(note) + '</span>' +
      state.line.map((pitch, index) => {
        const selected = note === pitch;
        return '<button type="button" tabindex="-1" class="grad-cell' + columnClass(index) + (selected ? ' lit' : '') +
          '" aria-label="第 ' + (index + 1) + ' 格 ' + noteName(note) + '" aria-pressed="' + selected + '" data-grad-step="' + index +
          '" data-action="grad-note" data-value="' + index + '-' + note + '"><span aria-hidden="true"></span></button>';
      }).join('') + '</div>').join('') + '<div class="grad-write-row grad-write-input"><span>选音</span>' +
      state.line.map((pitch, index) => '<select aria-label="第 ' + (index + 1) + ' 格音高" data-action="grad-note-select" data-value="' + index +
        '"><option value="" ' + (pitch === null ? 'selected' : '') + '>—</option>' + mission.scale.map((note) => '<option value="' + note + '" ' +
        (pitch === note ? 'selected' : '') + '>' + noteName(note) + '</option>').join('') + '</select>').join('') + '</div></div></div>';
}

function axes(x, y, ticksX, ticksY) {
  return '<g class="g-grid">' + ticksY.map(([value, caption]) => '<path d="M45 ' + y(value) + ' H455"/>' +
    '<text x="39" y="' + (y(value) + 4) + '" text-anchor="end">' + caption + '</text>').join('') +
    ticksX.map(([value, caption]) => '<path d="M' + x(value) + ' 16 V148"/><text x="' + x(value) + '" y="170" text-anchor="middle">' +
      caption + '</text>').join('') + '</g>';
}

function responsePlot({ label, minX, maxX, minY, maxY, series, labelsX, labelsY, logarithmic = false, points = [] }) {
  const scale = logarithmic ? Math.log : (value) => value;
  const x = (value) => 45 + (scale(value) - scale(minX)) / (scale(maxX) - scale(minX)) * 410;
  const y = (value) => 148 - (Math.max(minY, Math.min(maxY, value)) - minY) / (maxY - minY) * 132;
  return svgHead(label) + axes(x, y, labelsX, labelsY) + series.map(({ curve, style }, index) => {
    const samples = Array.from({ length: 101 }, (_, position) => logarithmic
      ? Math.exp(Math.log(minX) + (Math.log(maxX) - Math.log(minX)) * position / 100)
      : minX + (maxX - minX) * position / 100);
    return '<polyline class="' + (style ?? 'g-line') + '" style="--series:' + colors[index] + '" points="' +
      samples.map((value) => x(value).toFixed(2) + ',' + y(curve(value)).toFixed(2)).join(' ') + '"/>';
  }).join('') + points.map(({ input, value }) => '<circle class="g-point" cx="' + x(input) + '" cy="' + y(value) + '" r="5"/>').join('') + '</svg>';
}

function frequencyPlot(cutoff) {
  const low = highpassDb(45, cutoff).toFixed(1);
  const high = highpassDb(220, cutoff).toFixed(1);
  return '<figure class="grad-chart"><figcaption><strong>高通响应</strong><span>45 Hz ' + low + ' dB · 220 Hz ' + high + ' dB</span></figcaption>' +
    responsePlot({
      label: '45 Hz ' + low + ' dB，220 Hz ' + high + ' dB', minX: 30, maxX: 750, minY: -36, maxY: 0, logarithmic: true,
      labelsX: [[45, '45 Hz'], [100, '100'], [220, '220 Hz'], [500, '500']],
      labelsY: [[0, '0 dB'], [-12, '−12'], [-24, '−24'], [-36, '−36']],
      series: [{ curve: (value) => highpassDb(value, cutoff) }], points: [{ input: 45, value: +low }, { input: 220, value: +high }],
    }) + '</figure>';
}

function compressionPlot(threshold, ratio) {
  const peak = compressedDb(-4, threshold, ratio).toFixed(1);
  return '<figure class="grad-chart"><figcaption><strong>输入 → 输出</strong><span>−4 dB 输入 → ' + peak + ' dB 输出</span></figcaption>' +
    responsePlot({
      label: '压缩曲线，峰值 ' + peak + ' dB', minX: -36, maxX: 0, minY: -36, maxY: 0,
      labelsX: [[-36, '−36 dB'], [-24, '−24'], [-12, '−12'], [0, '0']],
      labelsY: [[-36, '−36'], [-24, '−24'], [-12, '−12'], [0, '0 dB']],
      series: [{ curve: (value) => compressedDb(value, threshold, ratio) }, { curve: (value) => value, style: 'g-axis' }],
      points: [{ input: -4, value: +peak }],
    }) + '</figure>';
}

function beatPlot(pitch) {
  const beat = tuningBeat(pitch);
  return '<figure class="grad-chart"><figcaption><strong>合成波的振幅包络</strong><span>拍频 ' + beat.toFixed(2) + ' Hz</span></figcaption>' +
    responsePlot({
      label: '振幅包络，拍频 ' + beat.toFixed(2) + ' 赫兹', minX: 0, maxX: 1, minY: -1, maxY: 1,
      labelsX: [[0, '0 s'], [.25, '0.25'], [.5, '0.50'], [.75, '0.75'], [1, '1 s']],
      labelsY: [[-1, '−1'], [0, '0'], [1, '1']],
      series: [{ curve: (time) => Math.abs(Math.cos(Math.PI * beat * time)) },
        { curve: (time) => -Math.abs(Math.cos(Math.PI * beat * time)) }],
    }) + '</figure>';
}

function phasePlot(ms) {
  const difference = micDelta(ms);
  const firstNull = difference < .001 ? '两路对齐' : '第一处抵消约 ' + Math.round(500 / difference) + ' Hz';
  return '<figure class="grad-chart"><figcaption><strong>两路叠加的频响</strong><span>' + firstNull + '</span></figcaption>' +
    responsePlot({
      label: '相对时间差 ' + difference.toFixed(2) + ' 毫秒，' + firstNull, minX: 50, maxX: 5000, minY: -30, maxY: 0, logarithmic: true,
      labelsX: [[50, '50 Hz'], [200, '200'], [800, '800'], [2500, '2.5k'], [5000, '5k']],
      labelsY: [[-30, '−30'], [-20, '−20'], [-10, '−10'], [0, '0 dB']], series: [{ curve: (hz) => phaseDb(hz, difference) }],
    }) + '</figure>';
}

function duckPlot(depth, release) {
  const times = [.48, 1.55, 2.78];
  function db(time) {
    for (const start of times) {
      if (time >= start - .05 && time < start) return -depth * (time - start + .05) / .05;
      if (time >= start && time <= start + .26) return -depth;
      const remain = time - start - .26;
      if (time > start + .26 && remain < release / 1000) return -depth * (1 - remain / (release / 1000));
    }
    return 0;
  }
  return '<figure class="grad-chart"><figcaption><strong>提示声到来时的配乐增益</strong><span>恢复 ' + release + ' ms</span></figcaption>' +
    responsePlot({ label: '配乐在三句提示音期间的衰减', minX: 0, maxX: 4, minY: -18, maxY: 0,
      labelsX: [[0, '0 s'], [1, '1'], [2, '2'], [3, '3'], [4, '4 s']],
      labelsY: [[-18, '−18'], [-12, '−12'], [-6, '−6'], [0, '0 dB']], series: [{ curve: db }],
    }) + '</figure>';
}

function delayPlot(ms, wet) {
  const marks = [0, 500, 1000, 1500];
  return '<figure class="grad-chart"><figcaption><strong>干声与回声</strong><span>每拍 500 ms</span></figcaption>' + svgHead('每个干声之后 ' + ms +
    ' 毫秒有一个回声') + '<g class="g-grid"><path d="M45 148H455"/></g>' +
    marks.map((time) => {
      const x = 45 + time / 2160 * 410;
      const echoX = x + ms / 2160 * 410;
      return '<path class="g-line" d="M' + x + ' 148V30"/><path class="g-axis" d="M' + echoX + ' 148V' + (148 - wet * 1.18) +
        '"/><text x="' + x + '" y="168" text-anchor="middle">' + time + '</text>';
    }).join('') + '</svg></figure>';
}

function mixPlot(gain, pan) {
  return '<figure class="grad-chart grad-mix"><figcaption><strong>增益与声像</strong><span>独奏始终可用回放检验</span></figcaption>' +
    '<div class="grad-mix-bars"><span>伴奏</span><i style="--amount:' + (100 * 10 ** (gain / 20)) +
    '%"></i><b>' + gain + ' dB</b><span>独奏</span><i style="--amount:100%"></i><b>0 dB</b></div>' +
    '<div class="grad-pan" style="--pan:' + (pan + 100) / 2 + '%"><i></i><span>左</span><span>中</span><span>右</span></div></figure>';
}

export const timecode = (frame) => String(Math.floor(frame / 24)).padStart(2, '0') + ':' + String(frame % 24).padStart(2, '0');

function filmPlot(first, second) {
  return '<figure class="grad-chart grad-film" data-grad-film data-zone="0"><figcaption><strong>山间信号站</strong>' +
    '<span><output data-grad-clock>00:00</output> · 24 fps</span></figcaption>' +
    '<div class="grad-screen" role="img" aria-label="短片场景：靠近信号站，门打开，然后切到山谷全景"><div class="grad-moon"></div>' +
    '<div class="grad-peak back"></div><div class="grad-peak front"></div><div class="grad-door"><i></i></div><span data-grad-shot>靠近信号站</span></div>' +
    '<div class="grad-film-line"><span style="--at:31.25%" title="开门 02:12">门</span><span style="--at:75%" title="切镜 06:00">切</span>' +
    '<b style="--at:' + first / 192 * 100 + '%" title="我的开门击点"></b><b style="--at:' + second / 192 * 100 +
    '%" title="我的切镜击点"></b><i></i></div><div class="grad-film-labels"><span>00:00</span><span>02:12 开门</span>' +
    '<span>06:00 切镜</span><span>08:00</span></div></figure>';
}

function splitPlot(instrument, a, b) {
  const isBudget = instrument === 'budget';
  const remaining = isBudget ? reserve(a, b) : 50 - a - b;
  const parts = isBudget ? [['录音', a], ['混音', b], ['母带', 15], ['预留', Math.max(0, remaining)]]
    : [['作曲 A', 50], ['作曲 B', a], ['作词者', b], ['未分配', Math.max(0, remaining)]];
  const total = Math.max(100, parts.reduce((sum, [, value]) => sum + value, 0));
  return '<figure class="grad-chart grad-allocation"><figcaption><strong>' + (isBudget ? '制作分配' : '创作分配') + '</strong><span>' +
    (remaining < 0 ? '超出 ' + -remaining : '剩余 ' + remaining) + (isBudget ? ' 点' : '%') + '</span></figcaption>' +
    '<div class="grad-allocation-bar" aria-hidden="true">' + parts.map(([, value], index) => '<i style="--amount:' + value / total * 100 +
      '%;--series:' + colors[index] + '"></i>').join('') + '</div><div class="grad-series">' + parts.map(([label, value], index) =>
      '<span style="--series:' + colors[index] + '">' + label + ' ' + value + (isBudget ? ' 点' : '%') + '</span>').join('') + '</div></figure>';
}

export function dialFigure(mission, state) {
  const [a, b] = state.values;
  switch (mission.instrument) {
    case 'tuning': return beatPlot(a);
    case 'eq': return frequencyPlot(a);
    case 'compress': return compressionPlot(a, b);
    case 'duck': return duckPlot(a, b);
    case 'delay': return delayPlot(a, b);
    case 'balance': return mixPlot(a, b);
    case 'picture': return filmPlot(a, b);
    case 'phase': return phasePlot(a);
    default: return splitPlot(mission.instrument, a, b);
  }
}

export function dialLabel(mission, value, index) {
  return mission.instrument === 'picture' ? timecode(value) + ' · ' + value + ' 帧' : value + mission.controls[index].unit;
}

export function dialPanel(mission, state, playing, audible) {
  const film = mission.instrument === 'picture';
  return (audible ? '<div class="grad-transport">' + runningButton('original', '原始设置', playing) +
    runningButton('mine', film ? '播放短片' : '试听我的设置', playing) +
    '<span>' + (film ? '击点与画面同轴播放' : '来回试听，比较变化') + '</span></div>' : '') +
    '<div data-grad-figure>' + dialFigure(mission, state) + '</div><div class="grad-dials">' +
    mission.controls.map(({ label, min, max, step }, index) => '<label class="grad-dial"><span>' + label +
      '</span><output data-grad-value="' + index + '">' + dialLabel(mission, state.values[index], index) +
      '</output><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + state.values[index] +
      '" data-action="grad-dial" data-value="' + index + '" aria-label="' + label + '" aria-valuetext="' +
      dialLabel(mission, state.values[index], index) + '"></label>').join('') + '</div>';
}

export function earPanel(state, playing) {
  const current = Math.min(state.answers.length - Number(Boolean(state.reveal)), state.rounds.length - 1);
  const complete = state.answers.length === state.rounds.length;
  const previous = state.answers.length - 1;
  const hasFeedback = previous >= 0 && !complete && state.reveal;
  const canAnswer = state.heard.has('X') && !hasFeedback && !complete;
  return '<div class="grad-rounds" aria-label="听辨进度">' + state.rounds.map((round, index) => {
    const answer = state.answers[index];
    const style = answer !== undefined ? (round.correct === answer ? 'hit' : 'miss') : (current === index ? 'on' : '');
    const status = answer !== undefined ? (round.correct === answer ? '正确' : '失误') : (current === index ? '进行中' : '待开始');
    return '<span class="' + style + '" aria-label="第 ' + (index + 1) + ' 轮 ' + status + '">' + (index + 1) + '</span>';
  }).join('') + '<b>第 ' + (current + 1) + ' / ' + state.rounds.length + ' 轮</b></div>' +
    '<div class="grad-ear-stage' + (playing ? ' active' : '') + '" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
    (!complete ? '<div class="grad-samples">' + ['A', 'B', 'X'].map((sample) => actionButton('grad-play', sample,
      (playing === sample ? '停止 ' : '试听 ') + sample,
      'aria-pressed="' + (playing === sample) + '" ' + (hasFeedback ? 'disabled' : ''),
      playing === sample ? 'stop' : 'play', sample === 'X' ? 'sample-x' : '')).join('') + '</div>' : '') +
    '<div class="grad-ear-choices">' + (hasFeedback ?
      '<span role="status">' + (state.answers[previous] === state.rounds[previous].correct ? '命中。' : '再听下一轮。') +
        '刚才的 X 与 ' + ['A', 'B'][state.rounds[previous].correct] + ' 对应。</span>' +
        actionButton('grad-ear-next', 'next', '下一轮', '', 'arrow', 'primary') :
      complete ? '' : '<span>试听完 X 后选择它对应的版本。</span>' + ['A', 'B'].map((sample, index) =>
        actionButton('grad-answer', index, 'X 对应 ' + sample, canAnswer ? '' : 'disabled')).join('')) + '</div>';
}

export function tapPanel(mission, state, playing) {
  const { groups, accents } = mission;
  const count = pulses(groups);
  const stage = '<div class="grad-tap-stage"><div class="grad-tap-pulses">' + Array.from({ length: count }, (_, index) =>
    '<i class="' + (accents.includes(index) ? 'acc' : '') + '" data-grad-step="' + index + '">' + (index + 1) + '</i>').join('') +
    '</div><span data-grad-tap-status aria-live="polite">' + (playing ? '准备进入预备小节' : groups.join(' + ') + ' · 预备一小节，击拍两小节') +
    '</span></div>';
  return stage + '<div class="grad-transport">' + actionButton('grad-run-tap', 'start', playing ? '结束本轮' : '开始击拍', '',
    playing ? 'stop' : 'play') + actionButton('grad-tap', 'hit', '击拍 <kbd>Space</kbd>', playing ? '' : 'disabled', 'waveform', 'primary') +
    '<span>按空格、点击或轻触击拍</span></div>';
}
