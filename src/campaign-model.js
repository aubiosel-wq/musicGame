import { noteName, pitchClass } from './music.js';
import {
  BAR_TICKS, normalizeNotes, orderedNotes, positionLabel, sectionFromLines, soundingParts, VOICES, VOICE_NAMES,
} from './score-model.js';

export const CHAPTERS = [
  {
    title: 'Foundations', level: 'Beginner', color: '#dcfc70',
    description: 'Find the beat, read a score, and make a melody.',
    lessons: [
      { id: 'beat', lab: 'rhythm', title: 'Build Your First Beat', guide: 'Play the drum loop, then add or remove a hit. Watch the beat grid as you listen.',
        goals: [['rhythm-0-0', 'Play the drum loop'], ['rhythm-0-1', 'Change a drum step']] },
      { id: 'reading', lab: 'library', title: 'Read the Staff', guide: 'Work through the first four staff exercises. Identify notes by position and count how long a half note lasts.',
        goals: [['notation-0', 'Read a line note'], ['notation-1', 'Read a space note'], ['notation-2', 'Read a ledger note'], ['notation-3', 'Read a half note']] },
      { id: 'motif', lab: 'pitch', title: 'Write a Motif', guide: 'Choose Write notes in the Melody Sketchpad, then play at least four notes on the keyboard. Play back your sketch.',
        goals: [['pitch-compose', 'Write a four-note motif']] },
    ],
  },
  {
    title: 'Technique', level: 'Intermediate', color: '#89dbfc',
    description: 'Connect sound, interval, harmony, and stereo space.',
    lessons: [
      { id: 'octave', lab: 'physics', title: 'Make an Octave', guide: 'In the waveform view, use the frequency control and Check signal to solve Double the pitch.',
        goals: [['physics-0', 'Double a tone’s frequency']] },
      { id: 'intervals', lab: 'ear', title: 'Hear the Distance', guide: 'Audition the reference intervals, then identify at least four of five examples in the Intervals listening round.',
        goals: [['ear-Intervals', 'Pass the intervals round']] },
      { id: 'voicing', lab: 'harmony', title: 'Build and Invert', guide: 'Complete Chord Challenges 1 and 3. Listen for what changes when a chord’s third moves into the bass.',
        goals: [['harmony-0', 'Build C minor'], ['harmony-2', 'Invert F major']] },
      { id: 'mix', lab: 'studio', title: 'Place Sound in Stereo', guide: 'Keep Drums and Lead audible with a shared bar. Pan Lead at least 30 points left or right. Play the mix, then check it.',
        goals: [['studio-balance', 'Balance and pan the loop']] },
    ],
  },
  {
    title: 'Advanced Writing', level: 'Advanced', color: '#c5adff',
    description: 'Write independent lines and give them shape and color.',
    lessons: [
      { id: 'counterpoint', lab: 'harmony', title: 'Counterpoint', guide: 'Write an upper line against a fixed melody. Listen to each voice and check the intervals and motion.',
        goals: [['counterpoint-consonance', 'Resolve the consonance study'], ['counterpoint-motion', 'Complete the motion and cadence study']] },
      { id: 'orchestration', lab: 'studio', title: 'Orchestration', guide: 'Assign instruments to three parts, move them into useful registers, and balance the ensemble by ear.',
        goals: [['orchestration-registers', 'Set playable registers'], ['orchestration-balance', 'Balance the ensemble']] },
      { id: 'form', lab: 'library', title: 'Musical Form', guide: 'Audition the themes and arrange their entrances. Listen for contrast and the return of the opening theme.',
        goals: [['form-ternary', 'Build ternary form'], ['form-rondo', 'Build a five-part rondo']] },
    ],
  },
];

export const FINALE = {
  id: 'finale', lab: 'studio', title: 'Final Composition',
  goals: [['campaign-finale', 'Submit an original composition']],
};

export const CAMPAIGN_LESSONS = [...CHAPTERS.flatMap(({ lessons }) => lessons), FINALE];
export const lessonHref = (lesson) => `#${lesson.lab}/${lesson.id}`;
export const lessonComplete = (lesson, rewarded) => lesson.goals.every(([key]) => rewarded(key));

export function campaignProgress(rewarded) {
  const open = CAMPAIGN_LESSONS.slice(0, -1).filter((lesson) => !lessonComplete(lesson, rewarded));
  return {
    next: open[0] ?? FINALE,
    completed: CAMPAIGN_LESSONS.length - open.length - Number(!lessonComplete(FINALE, rewarded)),
    remaining: open.length,
    graduated: lessonComplete(FINALE, rewarded) && open.length === 0,
  };
}

export const COUNTERPOINT_STUDIES = {
  consonance: {
    title: 'Consonance', lower: [60, 62, 64, 60], startingNotes: [67, 67, 69, 72],
    prompt: 'Replace the fourths with consonant intervals. Start on a fifth or octave and finish on an octave.',
    rules: { opening: true, ending: true, parallels: false },
  },
  motion: {
    title: 'Motion & Cadence', lower: [60, 62, 64, 65, 67, 64, 62, 60],
    startingNotes: [67, 69, 71, 72, 74, 72, 71, 72],
    prompt: 'Keep the consonances, avoid parallel fifths and octaves, and use contrary motion twice. Step into the final octave.',
    rules: { opening: true, ending: true, parallels: true, contrary: 2, cadence: true },
  },
};

export const UPPER_PITCHES = [64, 65, 67, 69, 71, 72, 74, 76, 77, 79];
export const LOWER_PITCHES = [55, 57, 59, 60, 62, 64, 65, 67, 69];
const consonances = new Set([0, 3, 4, 7, 8, 9]);
const intervalLabels = ['P1', 'm2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7'];

export function intervalLabel(lower, upper) {
  if (lower == null || upper == null) return '—';
  if (upper <= lower) return upper === lower ? 'P1' : 'Crossing';
  if (upper - lower === 12) return 'P8';
  const name = intervalLabels[pitchClass(upper - lower)];
  return upper - lower > 12 ? `${name} + 8ve` : name;
}

export function motionLabel(lower, upper, index) {
  if (!index || upper[index] == null || upper[index - 1] == null || lower[index] == null || lower[index - 1] == null) return '—';
  const lines = [Math.sign(lower[index] - lower[index - 1]), Math.sign(upper[index] - upper[index - 1])];
  if (lines[0] === 0 || lines[1] === 0) return lines[0] === lines[1] ? 'Held' : 'Oblique';
  return lines[0] === lines[1] ? 'Similar' : 'Contrary';
}

export function counterpointIssues(lower, upper, rules = { parallels: true, contrary: 1 }) {
  const issues = [];
  const flag = (index, text) => issues.push({ index, text });
  let contrary = 0;
  lower.forEach((bass, index) => {
    const treble = upper[index];
    if (bass == null || treble == null) {
      if (!rules.allowRests) flag(index, 'Choose a note for both voices.');
      return;
    }
    const distance = treble - bass;
    const pitch = pitchClass(distance);
    if (distance <= 0) flag(index, 'Keep the upper voice above the lower voice.');
    else if (!consonances.has(pitch)) flag(index, `${intervalLabel(bass, treble)} sounds against the lower voice. Try a third, fifth, sixth, or octave.`);
    if (index === 0 && rules.opening && distance !== 7 && distance !== 12) flag(index, 'Start with a perfect fifth or octave.');
    const movement = motionLabel(lower, upper, index);
    if (movement === 'Contrary') contrary++;
    if (rules.parallels && movement === 'Similar' && (pitch === 0 || pitch === 7) && distance > 0) {
      const previous = upper[index - 1] - lower[index - 1];
      if (previous > 0 && pitchClass(previous) === pitch) flag(index, `Both voices move together through parallel ${pitch === 7 ? 'fifths' : 'octaves'}. Change one of the notes.`);
    }
  });
  const last = lower.length - 1;
  if (rules.ending && upper[last] != null && upper[last] - lower[last] !== 12) flag(last, 'End one octave above the lower voice.');
  if (rules.cadence && upper[last] != null && upper[last - 1] != null) {
    const step = Math.abs(upper[last] - upper[last - 1]);
    if (step < 1 || step > 2) flag(last, 'Approach the final note by one or two semitones.');
  }
  if (contrary < (rules.contrary ?? 0)) flag(null, `Use contrary motion at least ${rules.contrary} ${rules.contrary === 1 ? 'time' : 'times'} by moving the voices in opposite directions.`);
  return issues;
}

export const INSTRUMENTS = {
  Flute: { family: 'Woodwind', range: [60, 91], harmonics: [1, .22, .075, .045], attack: .038, sustain: .76 },
  Clarinet: { family: 'Woodwind', range: [52, 84], harmonics: [1, .07, .49, .055, .19, .03, .08], attack: .028, sustain: .76 },
  Horn: { family: 'Brass', range: [41, 72], harmonics: [1, .55, .33, .18, .12, .05], attack: .07, sustain: .83 },
  Cello: { family: 'Strings', range: [36, 69], harmonics: [1, .66, .42, .22, .17, .12, .07], attack: .055, sustain: .79 },
  Bassoon: { family: 'Woodwind', range: [34, 69], harmonics: [.91, .92, .31, .24, .21, .07], attack: .04, sustain: .69 },
  Harp: { family: 'Plucked strings', range: [40, 88], harmonics: [1, .36, .25, .11, .08], attack: .008, sustain: .08 },
};
export const PARTS = [
  { name: 'Melody', color: '#dcfc70', pan: -.2, icon: 'pitch' },
  { name: 'Counterline', color: '#c5adff', pan: .24, icon: 'harmony' },
  { name: 'Bass', color: '#89dbfc', pan: 0, icon: 'waveform' },
];
export const ORCHESTRATION_STUDIES = {
  registers: {
    title: 'Playable Registers', prompt: 'Move each line into its instrument’s working range and keep the parts in order from melody to bass.',
  },
  balance: {
    title: 'Ensemble Balance', prompt: 'Keep the ranges clear, give each part a distinct instrument, and set the melody at least 12 level points louder than each supporting part.',
  },
};
export const ORCHESTRA_EXAMPLE = [
  [72, 74, 76, 77, 79, 76, 74, 72], [67, 65, 67, 69, 71, 67, 71, 67], [48, 50, 52, 53, 55, 52, 50, 48],
];

export function partRange(notes, shift) {
  const pitches = notes.filter((note) => note != null);
  if (!pitches.length) return null;
  return [Math.min(...pitches) + shift * 12, Math.max(...pitches) + shift * 12];
}

export function orchestrationIssues(phrases, ensemble, balance = true) {
  const issues = [];
  ensemble.forEach((part, index) => {
    const { range } = INSTRUMENTS[part.instrument];
    const used = partRange(phrases.flatMap((phrase) => phrase[index]), part.octave);
    if (used && (used[0] < range[0] || used[1] > range[1])) {
      issues.push({ index, text: `${PARTS[index].name} uses ${noteName(used[0])}–${noteName(used[1])}. Move it into ${part.instrument}’s working range or change instruments.` });
    }
  });
  for (let index = 1; index < ensemble.length; index++) {
    const upperShift = ensemble[index - 1].octave * 12;
    const lowerShift = ensemble[index].octave * 12;
    if (phrases.some((phrase) => phrase[index].some((note, beat) => {
      const higher = phrase[index - 1][beat];
      return higher != null && note != null && higher + upperShift <= note + lowerShift;
    }))) issues.push({ index, text: `At some points, ${PARTS[index].name.toLowerCase()} reaches or crosses ${PARTS[index - 1].name.toLowerCase()}. Try a lower octave.` });
  }
  if (balance) {
    if (new Set(ensemble.map(({ instrument }) => instrument)).size !== ensemble.length) {
      issues.push({ index: null, text: 'Choose a different instrument for each part in this exercise.' });
    }
    if (ensemble.slice(1).some(({ level }) => level > ensemble[0].level - 12)) {
      issues.push({ index: 0, text: 'Give the melody at least a 12-point level lead over both supporting voices.' });
    }
  }
  return issues;
}

export const FORM_STUDIES = {
  ternary: { title: 'Ternary', pattern: ['A', 'B', 'A'], starter: ['A', 'A', ''], prompt: 'Return to the opening theme after a contrasting middle section.' },
  rondo: { title: 'Five-Part Rondo', pattern: ['A', 'B', 'A', 'C', 'A'], starter: ['A', 'B', '', 'B', ''], prompt: 'Alternate the A refrain with two different episodes, then return to A to finish.' },
};
export const THEME_LABELS = { A: 'Opening theme', B: 'First contrast', C: 'Second contrast' };
export const RHYTHM_PROFILES = {
  even: { name: 'Even quarters', beats: [1, 1, 1, 1] },
  lilt: { name: 'Long ending', beats: [.5, .5, 1, 2] },
  lift: { name: 'Long opening', beats: [1.5, .5, 1, 1] },
};

export function matchesForm(form, layout) {
  const expected = FORM_STUDIES[form].pattern;
  // The two episodes of a rondo may appear in either order.
  const swapped = layout.map((key) => key === 'B' ? 'C' : key === 'C' ? 'B' : key);
  const matches = (parts) => parts.length === expected.length && expected.every((key, index) => parts[index] === key);
  return matches(layout) || (form === 'rondo' && matches(swapped));
}

export function partsFor(section) {
  return [section.upper, section.lower, section.lower.map((note) => note == null ? null : note - 12)];
}

function contrast(first, second) {
  const signature = (section) => {
    const notes = orderedNotes(section, 'upper');
    return notes.map(({ midi, start, length }) => [midi - notes[0].midi, start, length]);
  };
  return JSON.stringify(signature(first)) !== JSON.stringify(signature(second));
}

function timedCounterpoint(section, theme) {
  const issues = VOICES.filter((voice) => orderedNotes(section, voice).length < 3).map((voice) => (
    `Section ${theme}. Write at least three notes in the ${VOICE_NAMES[voice].toLowerCase()}.`
  ));
  const [upper, lower] = soundingParts(section);
  const changes = Array.from({ length: BAR_TICKS }, (_, tick) => tick).filter((tick) => (
    tick === 0 || upper[tick] !== upper[tick - 1] || lower[tick] !== lower[tick - 1]
  ));
  const rules = { parallels: true, contrary: 1, allowRests: true };
  const grade = counterpointIssues(changes.map((tick) => lower[tick]), changes.map((tick) => upper[tick]), rules);
  return issues.concat(grade.map(({ index, text }) => (
    `Section ${theme}${index == null ? '' : ', ' + positionLabel(changes[index]).toLowerCase()}. ${text}`
  )));
}

export function reviewFinale(draft) {
  const references = [...new Set(FORM_STUDIES[draft.form].pattern)];
  const sections = references.map((key) => draft.sections[key]);
  const writing = references.flatMap((key) => timedCounterpoint(draft.sections[key], key));
  const colors = orchestrationIssues(sections.map(soundingParts), draft.ensemble).map(({ text }) => text);
  const structure = [];
  if (!matchesForm(draft.form, draft.layouts[draft.form])) {
    structure.push(`Arrange the sections as ${FORM_STUDIES[draft.form].pattern.join('–')}.`);
  }
  const hasMelody = (section) => orderedNotes(section, 'upper').length >= 3;
  if (sections.some((section) => !hasMelody(section))) structure.push('Write at least three melody notes per theme so you can hear the contrast.');
  sections.forEach((section, index) => {
    if (index === 0 || !hasMelody(section)) return;
    sections.slice(0, index).forEach((earlier, other) => {
      if (hasMelody(earlier) && !contrast(earlier, section)) {
        structure.push(`Give ${references[index]} a different melodic contour or rhythm from ${references[other]}.`);
      }
    });
  });
  return [
    { title: 'Counterpoint', issues: writing, success: 'Complete, consonant lines with contrary motion and clear independence.' },
    { title: 'Orchestration', issues: colors, success: 'Three contrasting timbres, playable ranges, and an audible lead.' },
    { title: 'Musical Form', issues: structure, success: 'The main theme returns after contrasting music.' },
  ];
}

const ensemble = (instrumentNames, levels) => instrumentNames.map((instrument, index) => ({ instrument, octave: 0, level: levels[index] }));
const finaleSection = (lower, rhythm) => sectionFromLines(lower, [], RHYTHM_PROFILES[rhythm].beats);

export function restoreFinaleSections(saved, defaults) {
  return Object.fromEntries(Object.entries(defaults).map(([theme, starter]) => {
    const prior = saved?.[theme];
    if (Array.isArray(prior?.notes)) return [theme, normalizeNotes(prior.notes)];
    if (Array.isArray(prior?.upper) && Array.isArray(prior?.lower)) {
      const profile = RHYTHM_PROFILES[prior.rhythm] ?? RHYTHM_PROFILES.even;
      return [theme, sectionFromLines(prior.lower, prior.upper, profile.beats)];
    }
    return [theme, starter];
  }));
}

export function initCampaign() {
  return {
    counterpoint: Object.fromEntries(Object.entries(COUNTERPOINT_STUDIES).map(([id, study]) => [id, [...study.startingNotes]])),
    orchestration: {
      registers: ensemble(['Cello', 'Clarinet', 'Flute'], [84, 58, 45]),
      balance: ensemble(['Flute', 'Flute', 'Cello'], [62, 72, 54]),
    },
    form: Object.fromEntries(Object.entries(FORM_STUDIES).map(([id, study]) => [id, [...study.starter]])),
    finale: {
      title: 'Study in Contrast', bpm: 100, form: 'ternary', submitted: false,
      layouts: Object.fromEntries(Object.entries(FORM_STUDIES).map(([id, study]) => [id, [...study.pattern]])),
      sections: {
        A: finaleSection([60, 62, 64, 60], 'even'),
        B: finaleSection([60, 64, 65, 62], 'lilt'),
        C: finaleSection([64, 65, 62, 60], 'lift'),
      },
      ensemble: ensemble(['Flute', 'Clarinet', 'Cello'], [69, 68, 52]),
    },
  };
}
