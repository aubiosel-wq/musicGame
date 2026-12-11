import { noteName, pitchClass, PIANO_KEYS } from './music.js';

const paths = {
  graduation: '<path d="m2 9 10-5 10 5-10 5L2 9Zm4 3v5c4 3 8 3 12 0v-5m4-3v7"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 4-5 14 0 18m0-18c5 4 5 14 0 18"/>',
  rhythm: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 8v8m5-8v8m5-8v8m-12-5h4m1 3h4m1-4h4"/>',
  pitch: '<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/>',
  harmony: '<path d="m12 3 9 5v8l-9 5-9-5V8l9-5Z"/><path d="m3 8 9 5 9-5m-9 5v8m-4.5-15.5 9 5"/>',
  physics: '<path d="M2 12h3c2 0 2-7 4-7s3 14 5 14 2-7 4-7h4"/>',
  ear: '<path d="M7.5 7a5.3 5.3 0 0 1 10.2 2c0 3.6-3 4-4.3 6.4-.7 1.3-.6 4.6-3.5 4.6A3.2 3.2 0 0 1 6.7 17M10 10a2.1 2.1 0 0 1 4.2 0c0 1.4-1.5 1.9-2.1 2.8"/>',
  library: '<rect x="3" y="4" width="4" height="16" rx="1"/><rect x="8" y="4" width="4" height="16" rx="1"/><path d="m15 5 3.8-1 4.1 15.5-3.8 1zM3 8h4m1 8h4"/>',
  studio: '<path d="M5 3v6m0 4v8m7-18v11m0 4v3m7-18v3m0 4v11"/><rect x="2.5" y="9" width="5" height="4" rx="1"/><rect x="9.5" y="14" width="5" height="4" rx="1"/><rect x="16.5" y="6" width="5" height="4" rx="1"/>',
  play: '<path fill="currentColor" stroke-width="1" d="M8 5.6c0-.5.5-.8.9-.5l10 6.4c.4.2.4.8 0 1.1l-10 6.3c-.4.3-.9 0-.9-.5z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none"/>',
  reset: '<path d="M3.5 11a8.5 8.5 0 1 1 2 6.5M3.5 5v6H9"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  upRight: '<path d="M6 18 18 6M8 6h10v10"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  waveform: '<path d="M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4"/>',
  grid: '<rect x="3.5" y="3.5" width="6" height="6" rx="1"/><rect x="14.5" y="3.5" width="6" height="6" rx="1"/><rect x="3.5" y="14.5" width="6" height="6" rx="1"/><rect x="14.5" y="14.5" width="6" height="6" rx="1"/>',
  circle: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="4" r="2" fill="currentColor"/><circle cx="12" cy="20" r="2" fill="currentColor"/>',
  timer: '<path d="M9 3h6m-3 0v3m5.5 2.2L19 7m-7 4v4l3-1"/><circle cx="12" cy="14" r="7.5"/>',
  metro: '<path d="m8 3-5 17h16l-4-17H8Zm2.5 13 8-9m-7.5 9h.01"/>',
  kick: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  snare: '<path d="M4 9v6c0 1.5 3.6 3 8 3s8-1.5 8-3V9m-13 3v4m5-3v4m5-5v4"/><ellipse cx="12" cy="9" rx="8" ry="3"/>',
  hat: '<path d="M3 9c4-2 14-2 18 0M3 13c4 2 14 2 18 0m-9-9v3m0 8v5"/>',
  clap: '<path d="m8 15 3-3 2 2 1-7a1 1 0 0 1 2 .2v3l1-4a1 1 0 0 1 2 .3l-1 5 1-2.4c.5-1 2-.5 1.6.7l-1.8 6a5.6 5.6 0 0 1-8.7 2.8L8 17a1.3 1.3 0 0 1 0-2Zm-4.5-4h2M6 5.5l1.5 2M11 3v3"/>',
  volume: '<path d="M3 9v6h4l5 4V5L7 9H3Zm13 .5a3.5 3.5 0 0 1 0 5m2.5-8a7.5 7.5 0 0 1 0 11"/>',
  muted: '<path d="M3 9v6h4l5 4V5L7 9H3Zm13 1 5 5m0-5-5 5"/>',
  book: '<path d="M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v13M6 8h3m-3 4h3m6-4h3m-3 4h3"/>',
  zap: '<path d="m13 2-9 11h7l-1 9 10-12h-7l1-8Z"/>',
  keyboard: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M6 9h.01m4 0h.01m4 0h.01m4 0h.01M6 12h.01m4 0h.01m4 0h.01m4 0h.01m-10 3h8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3h.01"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  minus: '<path d="M6 12h12"/>',
  plus: '<path d="M6 12h12m-6-6v12"/>',
  flag: '<path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2M4 13h3a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5Zm16 0h-3a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-5Z"/>',
  trophy: '<path d="M7 4h10v7a5 5 0 0 1-10 0V4Zm0 2H3v3a3 3 0 0 0 4 3m10-6h4v3a3 3 0 0 1-4 3m-5 4v4m-4 0h8"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h9a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h9"/>',
  repeat: '<path d="m17 2 4 4-4 4m4-4H7a4 4 0 0 0-4 4m4 12-4-4 4-4m-4 4h14a4 4 0 0 0 4-4"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v2"/>',
  save: '<path d="M5 3h12l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M7 3v6h10V3m0 18v-8H7v8"/>',
};

export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.info}</svg>`;
}

export const LABS = {
  rhythm: { name: 'Rhythm Lab', module: 'Rhythm & Time', color: '#dcfc70', hue: 0, description: 'Build a beat, find the pulse, and see how rhythm fits together.' },
  pitch: { name: 'Pitch & Melody', module: 'Notes & Scales', color: '#89dbfc', hue: 102, description: 'Play the keyboard, trace the shape of a melody, and hear how intervals change its character.' },
  harmony: { name: 'Harmony', module: 'Chords & Keys', color: '#c5adff', hue: 160, description: 'Stack notes into chords and follow their relationships around the circle of fifths.' },
  physics: { name: 'Sound Physics', module: 'Waves & Spectra', color: '#80dfc3', hue: 76, description: 'Shape a sound from the ground up. See pitch, amplitude, and harmonics change as you listen.' },
  ear: { name: 'Ear Training', module: 'Listening & Perception', color: '#f4adec', hue: 206, description: 'Hear the difference between musical ideas and test how your brain makes sense of sound.' },
  library: { name: 'Musicianship', module: 'Reading & Context', color: '#fac08e', hue: -39, description: 'Read a score, shape a performance, and listen for patterns across musical traditions.' },
  studio: { name: 'Studio', module: 'Composition & Production', color: '#dcfc70', hue: 0, description: 'Turn your rhythm and harmony experiments into an arrangement you can mix and export.' },
};

export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
));

export function hero(id, overrides = {}) {
  const lab = { ...LABS[id], ...overrides };
  return `<section class="hero ${lab.heroClass ?? ''}" aria-labelledby="lab-title" style="--hero-hue:${lab.hue}deg">
    <div class="hero-art" aria-hidden="true"></div>
    <div class="hero-body">
      <div class="hero-tag">${icon(id, 13)}<span>${lab.module}</span></div>
      <h1 id="lab-title">${lab.name}</h1>
      <p>${lab.description}</p>
      ${lab.actions ?? ''}
    </div>
    ${lab.aside ?? ''}
  </section>`;
}

export function panelHeading(symbol, title, description = '', actions = '') {
  return `<div class="panel-heading">
    <div class="panel-title">
      <span class="panel-icon">${icon(symbol, 19)}</span>
      <div><h2>${title}</h2>${description ? `<p>${description}</p>` : ''}</div>
    </div>
    ${actions}
  </div>`;
}

export function selectControl(action, label, options, selected, extra = '', controlKey) {
  return `<label class="select-field ${extra}">
    <span class="sr-only">${label}</span>
    <select data-action="${action}" ${controlKey === undefined ? '' : `data-value="${escapeHtml(controlKey)}"`} aria-label="${escapeHtml(label)}">${options.map(([value, title]) => (
      `<option value="${escapeHtml(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${escapeHtml(title)}</option>`
    )).join('')}</select>
    ${icon('down', 14)}
  </label>`;
}

export function segments(action, options, current, label) {
  return `<div class="segments" role="group" aria-label="${label}">
    ${options.map(([value, name]) => `<button type="button" data-action="${action}" data-value="${value}" aria-pressed="${value === current}">${name}</button>`).join('')}
  </div>`;
}

export function iconButton(action, glyph, label, classes = '', attributes = '') {
  return `<button class="icon-button ${classes}" type="button" data-action="${action}" aria-label="${label}" title="${label}" ${attributes}>${icon(glyph, 17)}</button>`;
}

export function piano({ selected = [], root = -1, start = 60, end = 84, labels = true, action = 'piano', noteLabels } = {}) {
  const white = [];
  const black = [];
  const keys = Object.fromEntries(Object.entries(PIANO_KEYS).map(([key, midi]) => [midi, key.toUpperCase()]));
  const active = new Set(selected.map(pitchClass));
  for (let midi = start; midi <= end; midi++) {
    const name = noteName(midi, false);
    if (name.includes('♯')) black.push({ midi, left: white.length });
    else white.push(midi);
  }
  function makeKey(midi, isBlack, left = 0) {
    const key = pitchClass(midi);
    const inScale = active.has(key);
    const label = noteLabels?.get(key) ?? noteName(midi, !isBlack && key === 0);
    return `<button type="button" class="piano-key ${isBlack ? 'is-black' : 'is-white'} ${inScale ? 'in-scale' : ''} ${key === root ? 'root-note' : ''}"
      ${isBlack ? `style="--key-left:${left / white.length * 100}%"` : ''} data-action="${action}" data-value="${midi}"
      aria-label="Play ${noteName(midi)}${noteLabels?.has(key) && noteLabels.get(key) !== noteName(midi, false) ? ', ' + label + ' in this chord' : ''}"><span>${labels && (!isBlack || inScale) ? label : ''}</span>
      ${labels && keys[midi] && !isBlack ? `<small>${keys[midi]}</small>` : ''}</button>`;
  }
  return `<div class="piano-scroll"><div class="piano" style="--keys:${white.length}" aria-label="Piano keyboard">
    ${white.map((midi) => makeKey(midi, false)).join('')}${black.map(({ midi, left }) => makeKey(midi, true, left)).join('')}
  </div></div>`;
}

export function staff(notes = [], active = -1, showNames = true, durations = []) {
  const lineSpacing = 12;
  const middleC = 86;
  const diatonic = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  const width = Math.max(300, 56 + notes.length * 36);
  const marks = notes.map((note, index) => {
    const x = 57 + index * ((width - 85) / Math.max(1, notes.length - 1));
    const degree = 7 * (Math.floor(note / 12) - 5) + diatonic[pitchClass(note)];
    const y = middleC - degree * lineSpacing / 2;
    const name = noteName(note, false);
    let ledger = '';
    for (let line = 86; line <= y; line += 12) ledger += `<path d="M${x - 13} ${line}h26" class="staff-line"/>`;
    for (let line = 14; line >= y; line -= 12) ledger += `<path d="M${x - 13} ${line}h26" class="staff-line"/>`;
    const stemUp = degree < 6;
    const stem = x + (stemUp ? 7 : -7);
    const duration = durations[index] ?? 1;
    return `<g class="staff-note ${index === active ? 'sounding' : ''}" data-note-index="${index}">${ledger}
      ${name.includes('♯') ? `<text x="${x - 19}" y="${y + 5}">♯</text>` : ''}
      <ellipse cx="${x}" cy="${y}" rx="8" ry="5" ${duration >= 2 ? 'class="open-notehead"' : ''} transform="rotate(-15 ${x} ${y})"/>
      ${duration < 4 ? `<path d="M${stem} ${y}v${stemUp ? -29 : 29}"/>` : ''}
      ${duration === 0.5 ? `<path d="M${stem} ${y + (stemUp ? -29 : 29)}q${stemUp ? '17 10 6 19' : '17 -10 6 -19'}"/>` : ''}
      ${duration === 1.5 ? `<circle cx="${x + 15}" cy="${y - 2}" r="2.2"/>` : ''}
      ${showNames ? `<text x="${x}" y="113" class="staff-label">${name}</text>` : ''}</g>`;
  });
  return `<svg class="staff" viewBox="0 -4 ${width} 129" role="img" aria-label="${showNames ? 'Treble staff. ' + notes.map((note) => noteName(note)).join(', ') : 'Read the notes on the treble staff.'}">
    ${Array.from({ length: 5 }, (_, index) => `<path class="staff-line" d="M8 ${26 + index * lineSpacing}H${width - 9}"/>`).join('')}
    <text class="clef" x="12" y="73" aria-hidden="true">𝄞</text>${marks.join('')}
  </svg>`;
}
