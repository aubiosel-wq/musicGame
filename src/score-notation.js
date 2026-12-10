import { PARTS } from './campaign-model.js';
import { clamp, noteName, pitchClass } from './music.js';
import { BAR_TICKS, lengthLabel, PITCH_MAX, PITCH_MIN, positionLabel } from './score-model.js';
import { escapeHtml } from './ui.js';

const values = [
  [16, 'whole', 16], [12, 'half', 8], [8, 'half', 8], [6, 'quarter', 4],
  [4, 'quarter', 4], [3, 'eighth', 2], [2, 'eighth', 2], [1, '16th', 1],
];
const pitches = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const naturals = [0, 2, 4, 5, 7, 9, 11];
const letters = 'CDEFGAB';
const spacing = 4.3;
const printed = { ink: '#191919', weak: '#383838', bg: '#fff', colors: ['#191919', '#191919', '#191919'] };
const editor = { ink: '#dcdee6', weak: '#595d70', bg: '#171921', colors: ['#dcfc70', '#c5adff'] };

export function writtenPitch(midi) {
  const name = pitches[pitchClass(midi)];
  const octave = Math.floor(midi / 12) - 1;
  return { step: name[0], alter: Number(name.length === 2), octave };
}

function tokensFor(start, length, note) {
  const result = [];
  const end = start + length;
  for (let position = start; position < end;) {
    const [ticks, type, base] = values.find(([size, , unit]) => size <= end - position && position % unit === 0);
    result.push({
      start: position, length: ticks, type, dot: ticks !== base, note,
      tieStop: Boolean(note && position !== start), tieStart: Boolean(note && position + ticks < end),
    });
    position += ticks;
  }
  return result;
}

export function measureTokens(notes) {
  if (!notes.length) return [{ start: 0, length: BAR_TICKS, measureRest: true, type: 'whole' }];
  const result = [];
  const accidentals = new Map();
  let position = 0;
  [...notes].sort((a, b) => a.start - b.start).forEach((note) => {
    if (note.start > position) result.push(...tokensFor(position, note.start - position));
    const tokens = tokensFor(note.start, note.length, note);
    const pitch = writtenPitch(note.midi);
    const key = pitch.step + pitch.octave;
    if (pitch.alter !== (accidentals.get(key) ?? 0)) tokens[0].accidental = pitch.alter ? 'sharp' : 'natural';
    accidentals.set(key, pitch.alter);
    result.push(...tokens);
    position = note.start + note.length;
  });
  if (position < BAR_TICKS) result.push(...tokensFor(position, BAR_TICKS - position));
  return result;
}

function diatonic(midi) {
  const { step, octave } = writtenPitch(midi);
  return octave * 7 + letters.indexOf(step);
}

const clefAnchor = (clef) => diatonic(clef === 'bass' ? 43 : 64);
const degree = (midi, clef) => diatonic(midi) - clefAnchor(clef);

function staffBox(notes, clef) {
  const degrees = notes.map(({ midi }) => degree(midi, clef));
  const high = Math.max(8, ...degrees);
  const low = Math.min(0, ...degrees);
  return { bottom: 22 + high * spacing, height: 45 + (high - low) * spacing };
}

export function pitchAtStaff(y, bottom, clef = 'treble') {
  const index = Math.round((bottom - y) / spacing) + clefAnchor(clef);
  const octave = Math.floor(index / 7);
  return clamp(12 * (octave + 1) + naturals[((index % 7) + 7) % 7], PITCH_MIN, PITCH_MAX);
}

const line = (x1, y1, x2, y2, stroke, width = 1) =>
  `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
const label = (x, y, value, fill, size = 11, attrs = '') =>
  `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" ${attrs}>${escapeHtml(value)}</text>`;

function drawClef(x, bottom, clef, ink) {
  if (clef === 'bass') {
    return `<g transform="translate(${x} ${bottom - spacing * 7})" fill="${ink}">
      <path d="M-3 7C-4-2 10-3 11 5C12 14 2 21-5 23C1 19 7 14 8 8C9 2 3-1 0 2C2 2 3 5 2 7C1 10-2 10-3 7Z"/>
      <circle cx="15" cy="4" r="1.4"/><circle cx="15" cy="12.6" r="1.4"/></g>`;
  }
  return `<g transform="translate(${x} ${bottom - spacing * 2})" fill="none" stroke="${ink}" stroke-linecap="round">
    <path d="M4 17C2 8-1-13 0-23C1-31 6-37 8-32C13-21 3-12-5-5C-13 3-7 16 3 16C15 17 17 3 9-1C2-5-4 2-1 7" stroke-width="2.2"/>
    <path d="M4 15C6 22 4 28-1 28C-7 28-7 22-4 21" stroke-width="1.7"/>
    <circle cx="-4" cy="22" r="2.45" fill="${ink}" stroke="none"/></g>`;
}

function staffLines(x, end, bottom, palette) {
  return Array.from({ length: 5 }, (_, row) => {
    const y = bottom - row * spacing * 2;
    return line(x, y, end, y, palette.weak, .72);
  }).join('');
}

function accidentalSymbol(what, x, y, color) {
  const path = what === 'sharp' ? 'M-2-7v14M2-9V5M-4-2l8-3M-4 3l8-3' : 'M-2-8V3l4-2v7M-2-1l4-2V2';
  return `<path transform="translate(${x} ${y})" d="${path}" fill="none" stroke="${color}" stroke-width="1.2"/>`;
}

function restSymbol(token, x, bottom, ink) {
  const y = bottom - spacing * 4;
  const dot = token.dot ? `<circle cx="${x + 8}" cy="${y - 2}" r="1.25" fill="${ink}"/>` : '';
  if (token.type === 'whole' || token.type === 'half') {
    const top = token.type === 'whole' ? y - spacing * 2 : y - 3.3;
    return `<rect x="${x - 4}" y="${top}" width="8" height="3.3" fill="${ink}"/>${dot}`;
  }
  const mark = token.type === 'quarter'
    ? '<path d="M1-10l-4 5 5 6-4 4q6 0 4 6q-5-3-4-6" fill="none" stroke-width="1.6" stroke-linecap="round"/>'
    : `<path d="M4-9L-1 9M-3-6q4 3 7-3${token.type === '16th' ? 'M-4 0q4 3 7-3' : ''}" fill="none" stroke-width="1.2"/>
      <circle cx="-3" cy="-7" r="2" stroke="none"/>${token.type === '16th' ? '<circle cx="-4" cy="-1" r="2" stroke="none"/>' : ''}`;
  return `<g transform="translate(${x} ${y})" fill="${ink}" stroke="${ink}">${mark}</g>${dot}`;
}

function noteSymbol(token, next, x, nextX, bottom, clef, palette, voice, selected) {
  const { note, type } = token;
  const staffDegree = degree(note.midi, clef);
  const y = bottom - staffDegree * spacing;
  const color = palette.colors[voice];
  const stemUp = staffDegree < 4;
  const stemX = x + (stemUp ? 4.1 : -4.1);
  const stemTip = y + (stemUp ? -25 : 25);
  const closed = type !== 'whole' && type !== 'half';
  let marks = '';
  for (let degree = -2; degree >= staffDegree; degree -= 2) {
    const ledger = bottom - degree * spacing;
    marks += line(x - 7, ledger, x + 7, ledger, palette.weak, .8);
  }
  for (let degree = 10; degree <= staffDegree; degree += 2) {
    const ledger = bottom - degree * spacing;
    marks += line(x - 7, ledger, x + 7, ledger, palette.weak, .8);
  }
  const flag = (tip) => `<path d="M${stemX} ${tip}q${stemUp ? '10 6 6 12' : '10 -6 6 -12'}" fill="none" stroke="${color}" stroke-width="1.35"/>`;
  if (type !== 'whole') marks += line(stemX, y, stemX, stemTip, color, 1.2);
  if (type === 'eighth' || type === '16th') marks += flag(stemTip);
  if (type === '16th') marks += flag(stemTip + (stemUp ? 5 : -5));
  if (token.tieStart && next?.note?.id === note.id) {
    const bend = stemUp ? 7 : -7;
    const baseline = y + (stemUp ? 4 : -4);
    marks += `<path d="M${x + 5} ${baseline}Q${(x + nextX) / 2} ${baseline + bend} ${nextX - 5} ${baseline}" fill="none" stroke="${color}" stroke-width="1.15"/>`;
  }
  const interactive = selected !== undefined;
  return `<g class="notation-note ${selected === note.id ? 'is-selected' : ''}" ${interactive ? `data-editor-note="${note.id}" data-action="score-select" data-value="${note.id}" role="button" tabindex="${token.tieStop ? -1 : 0}" aria-pressed="${selected === note.id}"
    aria-label="${escapeHtml(PARTS[voice].name + ' ' + noteName(note.midi) + ', ' + positionLabel(note.start) + ', ' + lengthLabel(note.length))}"` : ''}>
    ${interactive ? `<rect class="notation-hit" x="${x - 9}" y="${type === 'whole' ? y - 8 : Math.min(y, stemTip) - 5}" width="19" height="${type === 'whole' ? 17 : 37}" fill="transparent"/>` : ''}
    ${marks}
    <ellipse cx="${x}" cy="${y}" rx="${type === 'whole' ? 5.6 : 4.8}" ry="3.1" transform="rotate(-15 ${x} ${y})" fill="${closed ? color : palette.bg}" stroke="${color}" stroke-width="1.05"/>
    ${token.accidental ? accidentalSymbol(token.accidental, x - 10, y, color) : ''}
    ${token.dot ? `<circle cx="${x + 7.8}" cy="${y - 1.4}" r="1.25" fill="${color}"/>` : ''}
  </g>`;
}

function drawMeasure(notes, start, width, bottom, clef, palette, voice, selected) {
  const tokens = measureTokens(notes);
  const position = (entry) => start + ((entry.measureRest ? BAR_TICKS / 2 : entry.start) / BAR_TICKS) * width;
  return tokens.map((token, index) => {
    const next = tokens[index + 1];
    const x = position(token);
    return token.note
      ? noteSymbol(token, next, x, next ? position(next) : x, bottom, clef, palette, voice, selected)
      : restSymbol(token, x, bottom, palette.weak);
  }).join('');
}

export function notationEditor(section, theme, selected) {
  const width = 692;
  const start = 126;
  const end = 680;
  const plot = end - start - 8;
  const notes = ['upper', 'lower'].map((voice) => section.notes.filter((note) => note.voice === voice));
  const top = staffBox(notes[0], 'treble');
  const lower = staffBox(notes[1], 'treble');
  const bottoms = [top.bottom + 23, top.height + lower.bottom + 23];
  const height = top.height + lower.height + 25;
  return `<svg class="notation-staves" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" data-notation
    data-staff-start="${start}" data-staff-width="${plot}" data-staff-upper="${bottoms[0]}" data-staff-lower="${bottoms[1]}" data-staff-split="${top.height + 23}"
    role="group" aria-label="Theme ${theme} notation">
    ${Array.from({ length: 4 }, (_, index) => label(start + index * plot / 4, 14, 'BEAT ' + (index + 1), '#8c90a1', 9, 'font-family="monospace"')).join('')}
    ${bottoms.map((bottom, part) => `
      ${label(8, bottom - 12, part ? 'Counterline' : 'Melody', editor.colors[part], 10)}
      ${staffLines(74, end, bottom, editor)}
      ${drawClef(83, bottom, 'treble', editor.ink)}
      ${label(106, bottom - 18.5, '4', editor.ink, 11, 'font-weight="bold"')}
      ${label(106, bottom - 5, '4', editor.ink, 11, 'font-weight="bold"')}
      ${line(end, bottom - spacing * 8, end, bottom, editor.weak)}
      ${drawMeasure(notes[part], start, plot, bottom, 'treble', editor, part, selected)}
    `).join('')}
    <path class="notation-cursor" data-score-cursor="${plot / BAR_TICKS}" d="M${start} 20V${height - 6}" stroke="#dcfc70" stroke-width="1.25" pointer-events="none"/>
  </svg>`;
}

export const PAGE_WIDTH = 595;
export const PAGE_HEIGHT = 842;

function titleLines(title) {
  const lines = [];
  let line = '';
  let width = 0;
  for (const character of title) {
    const size = character.codePointAt(0) > 255 ? 1 : character === ' ' ? .28 : .67;
    if (width + size > 20) { lines.push(line.trim()); line = ''; width = 0; }
    line += character;
    width += size;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.length ? lines : ['Untitled composition'];
}

export function sheetPages(score, title, bpm) {
  const margin = 32;
  const staffStart = 101;
  const firstBar = 144;
  const staffEnd = PAGE_WIDTH - margin;
  const header = titleLines(title);
  const firstSystem = 102 + (header.length - 1) * 26;
  const pages = [];
  let systemTop = firstSystem;
  let body = '';
  const dense = ({ events }) => PARTS.some((_, part) => measureTokens(events.filter((note) => note.part === part)).length > 8);
  for (let index = 0; index < score.measures.length;) {
    const pair = score.measures.slice(index, index + 2);
    const measures = pair.some(dense) ? pair.slice(0, 1) : pair;
    index += measures.length;
    const band = PARTS.map((_, part) => {
      const clef = part === 2 ? 'bass' : 'treble';
      const notes = measures.flatMap(({ events }) => events.filter((event) => event.part === part));
      return { clef, ...staffBox(notes, clef) };
    });
    const height = 12 + band.reduce((sum, row) => sum + row.height, 0);
    if (body && systemTop + height > PAGE_HEIGHT - 45) {
      pages.push(body);
      body = '';
      systemTop = firstSystem;
    }
    const width = (staffEnd - firstBar) / measures.length;
    measures.forEach(({ theme, slot }, item) => {
      const start = firstBar + width * item;
      body += label(start + 7, systemTop + 9, theme ? `Theme ${theme}` : 'Rest', printed.ink, 10, 'font-weight="bold"');
      body += label(start + width - 8, systemTop + 9, slot + 1, printed.weak, 9, 'text-anchor="end"');
    });
    let top = systemTop + 15;
    const baselines = [];
    band.forEach(({ clef, bottom, height }, part) => {
      const baseline = top + bottom;
      baselines.push(baseline);
      body += label(margin, baseline - 17, PARTS[part].name, printed.ink, 10.5, 'font-weight="bold"');
      body += label(margin, baseline - 4, score.ensemble[part].instrument, printed.weak, 8.5);
      body += staffLines(staffStart, staffEnd, baseline, printed);
      body += drawClef(staffStart + 9, baseline, clef, printed.ink);
      body += label(firstBar - 7, baseline - 18.5, '4', printed.ink, 11, 'font-weight="bold"');
      body += label(firstBar - 7, baseline - 5, '4', printed.ink, 11, 'font-weight="bold"');
      measures.forEach(({ slot, events }, item) => {
        const start = firstBar + width * item;
        const end = start + width;
        body += drawMeasure(events.filter((event) => event.part === part), start + 18, width - 27, baseline, clef, printed, part);
        body += line(end, baseline - spacing * 8, end, baseline, printed.weak, slot === score.measures.length - 1 ? 1.8 : .8);
        if (slot === score.measures.length - 1) body += line(end - 3.7, baseline - spacing * 8, end - 3.7, baseline, printed.weak, .7);
      });
      top += height;
    });
    body += line(staffStart, baselines[0] - spacing * 8, staffStart, baselines.at(-1), printed.weak, .9);
    systemTop += height + 17;
  }
  pages.push(body);
  return pages.map((contents, index) => `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_WIDTH}" height="${PAGE_HEIGHT}" viewBox="0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}" font-family="Arial, sans-serif">
    <rect width="100%" height="100%" fill="#fff"/>
    ${label(margin, 29, 'OVERTONE MUSIC ACADEMY', '#333', 9, 'letter-spacing="1.5"')}
    ${header.map((line, index) => label(margin, 60 + index * 26, line, printed.ink, 24, 'font-family="Georgia, serif" font-weight="bold"')).join('')}
    ${label(margin, firstSystem - 18, `${bpm} BPM  /  4/4  /  Concert pitch`, '#383838', 10)}
    ${contents}
    ${line(margin, PAGE_HEIGHT - 31, staffEnd, PAGE_HEIGHT - 31, '#ddd', .7)}
    ${label(staffEnd, PAGE_HEIGHT - 16, `${index + 1} / ${pages.length}`, '#454545', 9, 'text-anchor="end"')}
  </svg>`);
}
