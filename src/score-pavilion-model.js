const note = (pitch, at, dur, staff) => Object.freeze({ pitch, at, dur, staff });
const freeze = (phrase) => Object.freeze({ ...phrase, notes: Object.freeze(phrase.notes) });
export const PHRASES = Object.freeze({
  guided: freeze({
    name: '开页 · C 大调', tonic: 'C', tempo: 68, guided: true,
    notes: [note(60, 0, .5, 'treble'), note(62, .5, .5, 'treble'), note(64, 1, 1, 'treble'),
      note(67, 2, 2, 'treble'), note(53, 4, 1, 'bass'), note(55, 5, 1, 'bass'),
      note(48, 6, 1, 'bass'), note(60, 7, 1, 'treble')],
  }),
  transfer: freeze({
    name: '换谱 · G 大调', tonic: 'G', tempo: 76, guided: false,
    notes: [note(55, 0, 1, 'bass'), note(57, 1, .5, 'bass'), note(59, 1.5, .5, 'bass'),
      note(62, 2, 2, 'treble'), note(66, 4, .5, 'treble'), note(64, 4.5, .5, 'treble'),
      note(62, 5, 1, 'treble'), note(55, 6, 2, 'bass')],
  }),
});
export const LABELS = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const DIATONIC = [0,0,1,1,2,3,3,4,4,5,5,6];
export const noteName = (pitch) => LABELS[pitch % 12] + (Math.floor(pitch / 12) - 1);
export const hz = (pitch) => 440 * 2 ** ((pitch - 69) / 12);
export const isBlack = (pitch) => LABELS[pitch % 12].endsWith('♯');
export const beatLength = ({ tempo }) => 60 / tempo;
const diatonic = (pitch) => Math.floor(pitch / 12) * 7 + DIATONIC[pitch % 12];
export const staffStep = (pitch, staff) => diatonic(pitch) - diatonic(staff === 'treble' ? 64 : 43);
export const KEYBOARD = Object.freeze({
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5,
  KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11,
});

export function staffRests(phrase, staff) {
  const intervals = [];
  for (const start of [0, 4]) {
    let cursor = start;
    const end = start + 4;
    const local = phrase.notes.filter((n) => n.staff === staff && n.at >= start && n.at < end);
    const addGap = (to) => {
      while (to > cursor + .01) {
        const dur = [4, 2, 1, .5].find((n) => n <= to - cursor + .01 &&
          (n < 2 || Math.abs(cursor % n) < .01));
        if (!dur) throw new Error('Unrepresentable rest gap');
        intervals.push({ at: cursor, dur, staff });
        cursor += dur;
      }
    };
    for (const n of local) { addGap(n.at); cursor = n.at + n.dur; }
    addGap(end);
  }
  return intervals;
}

// Monotone matching maximizes timed pairings, then minimizes timing error.
// Pitches are never read here, so an on-time wrong note remains on-time.
function timingPairs(targets, inputs, window) {
  const n = targets.length, m = inputs.length;
  const table = Array.from({ length: n + 1 }, () => Array(m + 1));
  const compare = (a, b) => a.count > b.count || (a.count === b.count && a.cost < b.cost) ? a : b;
  for (let i = n; i >= 0; i--) {
    for (let j = m; j >= 0; j--) {
      if (i === n || j === m) { table[i][j] = { count: 0, cost: 0, pairs: [] }; continue; }
      let best = compare(table[i + 1][j], table[i][j + 1]);
      const gap = Math.abs(targets[i] - inputs[j].at);
      if (gap <= window + 1e-9) {
        const next = table[i + 1][j + 1];
        best = compare({ count: next.count + 1, cost: next.cost + gap, pairs: [[i, j], ...next.pairs] }, best);
      }
      table[i][j] = best;
    }
  }
  return table[0][0].pairs;
}

// Separate edit alignment checks pitch order without consulting timestamps.
// A late but correctly played note still earns credit for pitch.
function pitchPairs(notes, inputs) {
  const n = notes.length, m = inputs.length;
  const table = Array.from({ length: n + 1 }, () => Array(m + 1));
  const add = (item, cost) => ({ ...item, cost: item.cost + cost });
  const better = (a, b) => a.cost < b.cost ||
    (a.cost === b.cost && (a.correct > b.correct ||
      (a.correct === b.correct && a.pairs.length >= b.pairs.length))) ? a : b;
  for (let i = n; i >= 0; i--) {
    for (let j = m; j >= 0; j--) {
      if (i === n || j === m) {
        table[i][j] = { cost: n - i + m - j, correct: 0, pairs: [] };
        continue;
      }
      const next = table[i + 1][j + 1], match = notes[i].pitch === inputs[j].pitch;
      const paired = { cost: next.cost + Number(!match), correct: next.correct + Number(match),
        pairs: [[i, j], ...next.pairs] };
      table[i][j] = better(paired, better(add(table[i + 1][j], 1), add(table[i][j + 1], 1)));
    }
  }
  return table[0][0].pairs;
}

export function scoreReading(phrase, attempts) {
  const valid = attempts.filter(({ pitch, at }) => Number.isInteger(pitch) && Number.isFinite(at)).slice().sort((a, b) => a.at - b.at);
  const anchor = valid[0]?.at ?? 0;
  const inputs = valid.map((a) => ({ ...a, at: a.at - anchor }));
  const beat = beatLength(phrase);
  const targets = phrase.notes.map(({ at }) => at * beat);
  const pairing = timingPairs(targets.slice(1), inputs.slice(1), beat * .30).map(([i, j]) => [i + 1, j + 1]);
  if (inputs.length) pairing.unshift([0, 0]);
  const byTarget = new Map(pairing);
  const pitchAlignment = new Map(pitchPairs(phrase.notes, inputs));
  const details = phrase.notes.map(({ pitch }, i) => {
    const attempt = inputs[byTarget.get(i)];
    const delta = i && attempt ? attempt.at - targets[i] : null;
    const played = inputs[pitchAlignment.get(i)]?.pitch ?? null;
    return {
      pitch, played, pitchOk: played === pitch,
      errorMs: delta === null ? null : Math.round(delta * 1000),
      timeOk: delta !== null && Math.abs(delta) <= beat * .16 + 1e-9,
      anchor: i === 0 && Boolean(attempt),
    };
  });
  const pitchHits = details.filter(({ pitchOk }) => pitchOk).length;
  const timeHits = details.filter(({ timeOk }) => timeOk).length;
  const extras = inputs.length - pitchAlignment.size;
  return { details, pitchHits, timeHits, pitchTotal: targets.length, timeTotal: Math.max(0, targets.length - 1),
    extras, passed: pitchHits >= targets.length - 1 && timeHits >= targets.length - 2 && extras <= 1 };
}
