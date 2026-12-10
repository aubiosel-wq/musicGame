export const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const FIFTHS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
export const FIFTH_NAMES = ['C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'D♭', 'A♭', 'E♭', 'B♭', 'F'];
export const KEY_NAMES = NOTES.map((_, pitch) => FIFTH_NAMES[FIFTHS.indexOf(pitch)]);
export const SCALES = {
  Major: [0, 2, 4, 5, 7, 9, 11],
  'Natural minor': [0, 2, 3, 5, 7, 8, 10],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Mixolydian: [0, 2, 4, 5, 7, 9, 10],
  Pentatonic: [0, 2, 4, 7, 9],
  Blues: [0, 3, 5, 6, 7, 10],
  Chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};
export const CHORDS = {
  Major: [0, 4, 7],
  Minor: [0, 3, 7],
  Diminished: [0, 3, 6],
  Augmented: [0, 4, 8],
  'Suspended 4th': [0, 5, 7],
  'Dominant 7th': [0, 4, 7, 10],
  'Major 7th': [0, 4, 7, 11],
  'Minor 7th': [0, 3, 7, 10],
};
export const INTERVALS = [
  'Unison', 'Minor 2nd', 'Major 2nd', 'Minor 3rd', 'Major 3rd', 'Perfect 4th',
  'Tritone', 'Perfect 5th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Major 7th', 'Octave',
];
export const PROGRESSIONS = {
  cadence: { name: 'Home & Away', chords: [[0, 'Major', 'I'], [5, 'Major', 'IV'], [7, 'Major', 'V'], [0, 'Major', 'I']] },
  pop: { name: 'Pop Loop', chords: [[0, 'Major', 'I'], [7, 'Major', 'V'], [9, 'Minor', 'vi'], [5, 'Major', 'IV']] },
  jazz: { name: 'Jazz Turnaround', chords: [[2, 'Minor 7th', 'ii⁷'], [7, 'Dominant 7th', 'V⁷'], [0, 'Major 7th', 'Iᵐᵃʲ⁷'], [9, 'Minor 7th', 'vi⁷']] },
  minor: { name: 'Minor Cadence', chords: [[0, 'Minor', 'i'], [8, 'Major', '♭VI'], [5, 'Minor', 'iv'], [7, 'Dominant 7th', 'V⁷']] },
};
export const TRACKS = [
  { name: 'Kick', icon: 'kick', color: '#dbf66f' },
  { name: 'Snare', icon: 'snare', color: '#bca5fc' },
  { name: 'Hi-hat', icon: 'hat', color: '#78bff9' },
  { name: 'Clap', icon: 'clap', color: '#f4a879' },
];
export const METERS = {
  '4/4': { beats: 4, divisions: 4, pulse: 'Quarter note' },
  '3/4': { beats: 3, divisions: 4, pulse: 'Quarter note' },
  '5/4': { beats: 5, divisions: 4, pulse: 'Quarter note' },
  '6/8': { beats: 2, divisions: 3, pulse: 'Dotted quarter' },
};
export const PRESETS = {
  foundation: { name: 'Foundation Beat', bpm: 110, meter: '4/4', swing: 50, hits: [[0, 6, 8, 11], [4, 12], [0, 2, 4, 6, 8, 10, 12, 14], [4, 12, 15]] },
  floor: { name: 'Four on the Floor', bpm: 126, meter: '4/4', swing: 50, hits: [[0, 4, 8, 12], [4, 12], [2, 6, 10, 14], [4, 12]] },
  shuffle: { name: 'Swing Pocket', bpm: 92, meter: '4/4', swing: 66, hits: [[0, 7, 8, 10], [4, 12], [0, 2, 4, 6, 8, 10, 12, 14], [7, 15]] },
  waltz: { name: 'Waltz in Three', bpm: 94, meter: '3/4', swing: 50, hits: [[0], [4, 8], [0, 2, 4, 6, 8, 10], [8]] },
  compound: { name: 'Six-Eight Flow', bpm: 88, meter: '6/8', swing: 50, hits: [[0, 5], [3], [0, 1, 2, 3, 4, 5], [3]] },
  odd: { name: 'Three Plus Two', bpm: 104, meter: '5/4', swing: 50, hits: [[0, 8, 12], [4, 16], [0, 2, 4, 6, 8, 10, 12, 14, 16, 18], [8, 16]] },
};

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const pitchClass = (midi) => ((midi % 12) + 12) % 12;
export const noteName = (midi, octave = true) => NOTES[pitchClass(midi)] + (octave ? Math.floor(midi / 12) - 1 : '');
export const frequency = (midi, reference = 440) => reference * 2 ** ((midi - 69) / 12);
export const secondsPerBeat = (bpm) => 60 / bpm;

export function chordNotes(root, quality, inversion = 0) {
  const notes = CHORDS[quality].map((interval) => root + interval);
  for (let index = 0; index < inversion % notes.length; index++) notes.push(notes.shift() + 12);
  return notes;
}

export function chordNames(root, quality, inversion = 0) {
  const letters = 'CDEFGAB';
  const naturalPitches = [0, 2, 4, 5, 7, 9, 11];
  const letter = letters.indexOf(KEY_NAMES[pitchClass(root)][0]);
  const degrees = quality === 'Suspended 4th' ? [0, 3, 4] : [0, 2, 4, 6];
  const names = CHORDS[quality].map((interval, index) => {
    const degree = (letter + degrees[index]) % letters.length;
    let accidental = pitchClass(root + interval - naturalPitches[degree]);
    if (accidental > 6) accidental -= 12;
    const symbol = accidental < 0 ? '♭' : '♯';
    return letters[degree] + symbol.repeat(Math.abs(accidental));
  });
  const offset = inversion % names.length;
  return [...names.slice(offset), ...names.slice(0, offset)];
}

export function progressionFor(harmony) {
  if (harmony.progression === 'custom' && harmony.custom?.length === 4) {
    return harmony.custom.map(([root, quality, inversion]) => ({ root, quality, inversion, degree: '' }));
  }
  const preset = PROGRESSIONS[harmony.progression] ?? PROGRESSIONS.pop;
  return preset.chords.map(([offset, quality, degree]) => ({
    root: pitchClass(harmony.root + offset), quality, degree, inversion: 0,
  }));
}

export function progressionName(harmony) {
  return PROGRESSIONS[harmony.progression]?.name ?? 'Custom Progression';
}

export function rhythmFromPreset(id) {
  const preset = PRESETS[id];
  return {
    preset: id,
    bpm: preset.bpm,
    meter: preset.meter,
    swing: preset.swing,
    hits: preset.hits.map((row) => [...row]),
  };
}

export function stepDuration(index, rhythm) {
  const meter = METERS[rhythm.meter];
  const subdivision = secondsPerBeat(rhythm.bpm) / meter.divisions;
  if (meter.divisions % 2 || rhythm.swing === 50) return subdivision;
  const pairFraction = rhythm.swing / 100;
  return subdivision * 2 * (index % 2 ? 1 - pairFraction : pairFraction);
}

export function melodySlot(step, meter) {
  const spacing = meter.divisions === 3 ? 1 : meter.divisions / 2;
  return step % spacing === 0 ? step / spacing : -1;
}

export const LESSONS = [
  {
    title: 'The Pulse', challenge: 'Match the pulse', labels: ['Play the drum loop', 'Change a step in the grid', 'Complete the timing challenge'],
    description: 'Find the steady beat beneath the groove. Every rhythm starts with a pulse you can feel.',
    note: 'Beats & bars',
    theory: 'A beat is a steady pulse. A bar groups beats into a repeating unit, with the strongest accent usually on beat one.',
    bpm: 96, pulses: [0], cycle: 1, limit: 0.15,
  },
  {
    title: 'Subdivision', challenge: 'Split the beat', labels: ['Play a loop', 'Switch the meter', 'Complete the timing challenge'],
    description: 'Fit more notes into the same beat. Count “one and” to hear two even subdivisions.',
    note: 'Equal parts',
    theory: 'An eighth note is half a quarter note. In simple meter, four sixteenth notes take up one quarter-note beat.',
    bpm: 88, pulses: [0, 0.5], cycle: 1, limit: 0.13,
  },
  {
    title: 'Swing', challenge: 'Find the pocket', labels: ['Play a loop', 'Change the swing amount', 'Complete the timing challenge'],
    description: 'Stretch the first step in each pair and shorten the second. Try straight and swung versions of the same beat.',
    note: 'Long–short pairs',
    theory: 'At 66% swing, the first subdivision takes about two thirds of the pair. The second gets the remaining third.',
    bpm: 84, pulses: [0, 2 / 3], cycle: 1, limit: 0.13,
  },
  {
    title: 'Polyrhythm', challenge: 'Three against two', labels: ['Play a loop', 'Listen to the 3:2 overlay', 'Complete the timing challenge'],
    description: 'Three evenly spaced hits fit over two beats. Use the circle to see where the layers meet.',
    note: '3:2 ratio',
    theory: 'Split a cycle into six equal slices. One layer hits every two slices and the other every three. They meet at the start of each cycle.',
    bpm: 84, pulses: [0, 2 / 3, 4 / 3], cycle: 2, limit: 0.15,
  },
];

export function challengeOffsets(lesson, count = 8) {
  return Array.from({ length: count }, (_, index) => {
    const cycle = Math.floor(index / lesson.pulses.length);
    return (cycle * lesson.cycle + lesson.pulses[index % lesson.pulses.length]) * secondsPerBeat(lesson.bpm);
  });
}

export function nearestTap(time, targets, hits, limit) {
  let closest = -1;
  let distance = Infinity;
  targets.forEach((target, index) => {
    if (hits[index] !== null) return;
    const difference = Math.abs(time - target);
    if (difference <= limit && difference < distance) {
      closest = index;
      distance = difference;
    }
  });
  if (closest < 0) return null;
  return { index: closest, error: time - targets[closest], score: Math.round(100 - 45 * distance / limit) };
}

export const waveSample = (wave, phase) => {
  const position = ((phase % 1) + 1) % 1;
  if (wave === 'square') return position < 0.5 ? 1 : -1;
  if (wave === 'triangle') return 1 - 4 * Math.abs(position - 0.5);
  if (wave === 'sawtooth') return 2 * position - 1;
  return Math.sin(phase * Math.PI * 2);
};

export function harmonics(wave, count = 10) {
  return Array.from({ length: count }, (_, index) => {
    const harmonic = index + 1;
    if (wave === 'sine') return harmonic === 1 ? 1 : 0;
    if (wave === 'sawtooth') return 1 / harmonic;
    if (harmonic % 2 === 0) return 0;
    return 1 / harmonic ** (wave === 'triangle' ? 2 : 1);
  });
}

export const PIANO_KEYS = {
  a: 60, w: 61, s: 62, e: 63, d: 64, f: 65, t: 66, g: 67, y: 68,
  h: 69, u: 70, j: 71, k: 72, o: 73, l: 74, p: 75, ';': 76, "'": 77,
};
