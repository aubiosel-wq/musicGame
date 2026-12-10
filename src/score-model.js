import { clamp, noteName } from './music.js';

export const TICKS_PER_BEAT = 4;
export const BAR_TICKS = TICKS_PER_BEAT * 4;
export const PITCH_MIN = 48;
export const PITCH_MAX = 84;
export const VOICES = ['upper', 'lower'];
export const VOICE_NAMES = { upper: 'Melody', lower: 'Counterline' };

export function positionLabel(tick) {
  const beat = Math.floor(tick / TICKS_PER_BEAT) + 1;
  const subdivision = ['', 'e', '&', 'a'][tick % TICKS_PER_BEAT];
  return subdivision ? `Beat ${beat} ${subdivision}` : `Beat ${beat}`;
}

export const lengthLabel = (ticks) => ({
  1: 'Sixteenth', 2: 'Eighth', 3: 'Dotted eighth', 4: 'Quarter', 6: 'Dotted quarter',
  8: 'Half', 12: 'Dotted half', 16: 'Whole',
})[ticks] ?? `${ticks} sixteenths`;

export function orderedNotes(section, voice) {
  return section.notes.filter((note) => !voice || note.voice === voice).sort((a, b) => a.start - b.start || a.id - b.id);
}

export function sectionFromLines(lower, upper, durations) {
  let start = 0;
  const notes = [];
  durations.forEach((beats, index) => {
    const length = Math.round(beats * TICKS_PER_BEAT);
    [upper[index], lower[index]].forEach((midi, part) => {
      if (midi != null) notes.push({ id: notes.length + 1, voice: VOICES[part], midi, start, length });
    });
    start += length;
  });
  return { notes };
}

export function noteIssue(section, note) {
  if (!VOICES.includes(note.voice) || !Number.isInteger(note.midi) || note.midi < PITCH_MIN || note.midi > PITCH_MAX) {
    return 'Choose a pitch between C3 and C6.';
  }
  if (!Number.isInteger(note.start) || !Number.isInteger(note.length) || note.start < 0 || note.length < 1 || note.start + note.length > BAR_TICKS) {
    return 'Keep the note inside the four-beat measure.';
  }
  const conflict = section.notes.find((other) => other.voice === note.voice && other.id !== note.id &&
    other.start < note.start + note.length && note.start < other.start + other.length);
  return conflict ? `${VOICE_NAMES[note.voice]} already has a ${noteName(conflict.midi)} at ${positionLabel(conflict.start).toLowerCase()}.` : '';
}

export function normalizeNotes(notes) {
  const section = { notes: [] };
  for (const note of notes) {
    if (!note || noteIssue(section, note) || !Number.isSafeInteger(note.id) || note.id < 1 || section.notes.some(({ id }) => id === note.id)) continue;
    const { id, voice, midi, start, length } = note;
    section.notes.push({ id, voice, midi, start, length });
  }
  return section;
}

export function nextNoteId(section) {
  return Math.max(0, ...section.notes.map(({ id }) => id)) + 1;
}

export function openSpan(section, note) {
  for (let length = Math.min(note.length, BAR_TICKS); length > 0; length--) {
    for (let start = 0; start <= BAR_TICKS - length; start++) {
      const candidate = { ...note, start, length };
      if (!noteIssue(section, candidate)) return candidate;
    }
  }
  return null;
}

export function soundingParts(section) {
  const lines = VOICES.map((voice) => Array.from({ length: BAR_TICKS }, (_, tick) => {
    return section.notes.find((note) => note.voice === voice && note.start <= tick && tick < note.start + note.length)?.midi ?? null;
  }));
  return [...lines, lines[1].map((pitch) => pitch == null ? null : pitch - 12)];
}

export function arrangedScore(layout, sections, ensemble) {
  const measures = layout.map((theme, slot) => {
    const events = [];
    for (const note of sections[theme]?.notes ?? []) {
      const part = VOICES.indexOf(note.voice);
      const actual = (index, shift) => ({
        ...note, slot, theme, part: index,
        midi: note.midi + shift + ensemble[index].octave * 12,
        instrument: ensemble[index].instrument, level: ensemble[index].level,
      });
      events.push(actual(part, 0));
      if (part === 1) events.push(actual(2, -12));
    }
    return { theme, slot, events: events.sort((a, b) => a.start - b.start || a.part - b.part) };
  });
  return { measures, ensemble, ticks: measures.length * BAR_TICKS };
}

export function snappedNote(note, start, pitch, length = note.length) {
  const span = clamp(length, 1, BAR_TICKS);
  return { ...note, midi: clamp(pitch, PITCH_MIN, PITCH_MAX), start: clamp(start, 0, BAR_TICKS - span), length: span };
}
