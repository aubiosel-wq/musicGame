import {
  INSTRUMENTS, intervalLabel, LOWER_PITCHES, motionLabel, PARTS,
  partRange, THEME_LABELS, UPPER_PITCHES,
} from './campaign-model.js';
import { clamp, noteName } from './music.js';
import { escapeHtml, icon, selectControl } from './ui.js';

export function playButton(action, title, active, value, variant = 'button', label) {
  return `<button type="button" class="${variant}" data-action="${action}" ${value === undefined ? '' : `data-value="${value}"`} ${label ? `aria-label="${label}"` : ''}>
    ${icon(active ? 'stop' : 'play', 16)} ${active ? 'Stop playback' : title}
  </button>`;
}

export function issueList(issues, labelFor) {
  return `<ul class="writing-issues">${issues.map(({ index, text }) => (
    `<li>${index == null || !labelFor ? '' : `<b>${labelFor(index)}</b> `}${escapeHtml(text)}</li>`
  )).join('')}</ul>`;
}

function contour(lower, upper) {
  const width = 640;
  const present = [...lower, ...upper].filter((note) => note != null);
  const min = Math.min(58, ...present);
  const max = Math.max(74, ...present);
  const rowWidth = width / lower.length;
  const x = (index) => rowWidth * (index + .5);
  const y = (midi) => 103 - (midi - min) / (max - min) * 87;
  return `<svg class="voice-contour" viewBox="0 0 ${width} 119" preserveAspectRatio="none" role="img" aria-label="Pitch contour of upper and lower voices">
    <path class="contour-grid" d="${lower.map((_, index) => `M${x(index)} 0V119`).join(' ')} M0 30H640 M0 60H640 M0 89H640"/>
    ${[upper, lower].map((line, voice) => {
      const color = voice === 0 ? '#dcfc70' : '#c5adff';
      let start = true;
      const path = line.map((midi, index) => {
        if (midi == null) {
          start = true;
          return '';
        }
        const next = `${start ? 'M' : 'L'}${x(index)} ${y(midi)}`;
        start = false;
        return next;
      }).join(' ');
      return `<g style="--part:${color}"><path class="contour-line" d="${path}"/>
        ${line.map((midi, index) => midi == null ? '' : `<circle data-score-beat="${index}" cx="${x(index)}" cy="${y(midi)}" r="4"/>`).join('')}</g>`;
    }).join('')}
  </svg>`;
}

export function voiceBoard(lower, upper, { action, theme, issues = [], editableLower = false } = {}) {
  const options = (pitches) => [['', '–'], ...pitches.map((midi) => [midi, noteName(midi)])];
  const unit = theme ? 'note' : 'beat';
  const control = (voice, index, midi) => selectControl(action, `${voice === 'upper' ? 'Upper' : 'Lower'} voice, ${unit} ${index + 1}`,
    options(voice === 'upper' ? UPPER_PITCHES : LOWER_PITCHES), midi ?? '', 'score-select', `${voice}:${index}`);
  return `<div class="voice-board" ${theme ? `data-score-theme="${theme}"` : ''}>
    <div class="voice-legend"><span><i></i> Upper voice</span><span><i></i> Lower voice</span></div>
    <div class="score-scroll" tabindex="0" aria-label="Pitch contour and note grid">
      <div class="voice-content" style="--score-columns:${lower.length}">
        ${contour(lower, upper)}
        <div class="voice-columns">
          ${lower.map((bass, index) => `<div class="voice-column ${issues.some((issue) => issue.index === index) ? 'needs-work' : ''}" data-score-beat="${index}">
            <span class="column-time">${unit.toUpperCase()} ${index + 1}</span>
            ${control('upper', index, upper[index])}
            ${editableLower ? control('lower', index, bass) : `<span class="fixed-note">${noteName(bass)}</span>`}
            <strong title="Interval between the voices">${intervalLabel(bass, upper[index])}</strong>
            <small>${motionLabel(lower, upper, index)}</small>
          </div>`).join('')}
        </div>
      </div>
    </div>
  </div>`;
}

const instruments = Object.keys(INSTRUMENTS).map((name) => [name, name]);
const octaves = [[-1, '−1 octave'], [0, 'Written'], [1, '+1 octave']];
const position = (note) => clamp((note - 24) * 100 / 72, 0, 100);
const rangeStyle = ([low, high]) => `--range-left:${position(low)}%;--range-width:${Math.max(1.4, position(high) - position(low))}%`;

export function ensembleEditor(ensemble, phrases, prefix, player, issues = []) {
  return `<div class="ensemble-grid">
    ${ensemble.map(({ instrument, octave, level }, index) => {
      const part = PARTS[index];
      const synth = INSTRUMENTS[instrument];
      const used = partRange(phrases.flatMap((phrase) => phrase[index]), octave);
      const soloing = player.active('solo-' + index);
      return `<div class="ensemble-strip ${issues.some((issue) => issue.index === index) ? 'needs-work' : ''}" style="--part:${part.color}">
        <div class="ensemble-head"><span>${icon(part.icon, 17)} ${part.name}</span>${playButton(prefix + '-solo', 'Solo', soloing, index, 'text-button', (soloing ? 'Stop solo ' : 'Solo ') + part.name)}</div>
        <div class="ensemble-fields">
          ${selectControl(prefix + '-instrument', `${part.name} instrument`, instruments, instrument, '', index)}
          ${selectControl(prefix + '-octave', `${part.name} octave`, octaves, octave, '', index)}
        </div>
        <div class="ensemble-family">${synth.family}</div>
        <div class="register-line" aria-hidden="true"><i style="${rangeStyle(synth.range)}"></i>${used ? `<b style="${rangeStyle(used)}"></b>` : ''}</div>
        <p class="ensemble-range">${used ? `${noteName(used[0])}–${noteName(used[1])}` : 'Add notes to show register'}</p>
        <label class="lab-slider"><span>Level <output data-ensemble-level="${index}">${level}%</output></span>
          <input type="range" min="28" max="100" step="1" value="${level}" aria-label="${part.name} level" data-action="${prefix}-level" data-value="${index}">
        </label>
      </div>`;
    }).join('')}
  </div><div class="range-legend"><span><i></i> Instrument’s working range</span><span><i></i> Part’s register</span></div>`;
}

export function editEnsemble(parts, field, value, element, event) {
  const index = Number(element.dataset.value);
  const part = parts[index];
  if (field === 'level') {
    part.level = clamp(Number(value), 28, 100);
    document.querySelector(`[data-ensemble-level="${index}"]`).textContent = part.level + '%';
    return event.type === 'change';
  }
  part[field] = field === 'octave' ? Number(value) : value;
  return true;
}

export function formBoard(layout, themes, action, playAction, player, editable = true) {
  return `<div class="theme-palette">
    ${themes.map((key) => `<button class="theme-piece" type="button" data-action="${playAction}" data-value="${key}" data-theme="${key}" data-playing-theme="${key}" aria-label="${player.active('theme-' + key) ? 'Stop theme' : 'Hear theme'} ${key}">
      <b>${key}</b><span>${THEME_LABELS[key]}</span>${icon(player.active('theme-' + key) ? 'stop' : 'play', 15)}
    </button>`).join('')}
  </div><div class="form-slots" style="--slots:${layout.length}">
    ${layout.map((key, index) => `<div class="form-slot" data-score-slot="${index}" data-theme="${key}">
      <span>SECTION ${index + 1}</span><strong>${key || '–'}</strong>
      ${editable ? selectControl(action, `Theme for section ${index + 1}`, [['', 'Choose'], ...themes.map((name) => [name, name])], key, 'form-select', index) : ''}
    </div>`).join('')}
  </div>`;
}
