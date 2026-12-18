// One score per archive. Clave positions use eighth-note indices over two 4/4 bars;
// the documented Răcenica study instead organizes ONE seven-eighth bar into beat groups.
export const STATIONS = Object.freeze({
  son: Object.freeze({
    name: '古巴 Son · Clave',
    transcribe: '木棒声部的击点',
    size: 16,
    labels: ['Claves 木棒', '原创拨弦低音', '合成摇奏'],
    // 1, 2&, 4 | 2, 3. The 2–3 reference is a rotation by one full bar.
    score: Object.freeze([0, 3, 6, 10, 12]),
    variants: [
      { label: '3–2 son clave', ticks: [0, 3, 6, 10, 12], step: .326, backing: 0 },
      { label: '2–3 son clave', ticks: [2, 4, 8, 11, 14], step: .285, backing: 1 },
      { label: '3–2 son clave', ticks: [0, 3, 6, 10, 12], step: .365, backing: 2 },
    ],
  }),
  bulgarian: Object.freeze({
    name: '保加利亚 · Răcenica',
    transcribe: '长短拍组的起点',
    size: 7,
    labels: ['分组重音（合成鼓）', '练习旋律（合成簧声）', '等距细分参照'],
    score: Object.freeze([0, 2, 4]),
    variants: [
      { label: '短–短–长 · 2+2+3', ticks: [0, 2, 4], step: .311, backing: 0 },
      { label: '同样的短–短–长 · 2+2+3', ticks: [0, 2, 4], step: .252, backing: 1 },
      { label: '教材对照 · 3+2+2（不是此 Răcenica 版本）', ticks: [0, 3, 5], step: .292, backing: 2 },
    ],
  }),
});

export const SEATS = ['target', 'bass', 'pulse'];
export const example = (station, index = 0) => STATIONS[station].variants[index];
export function groupingFromHits(size, hits) {
  const starts = [...new Set(hits)].sort((a, b) => a - b);
  if (starts[0] !== 0) return [];
  return starts.map((start, i) => (starts[i + 1] ?? size) - start);
}

export function reconstruct(target, draft) {
  const expected = new Set(target);
  const written = new Set(draft);
  const hits = [...expected].filter((step) => written.has(step));
  const missed = [...expected].filter((step) => !written.has(step));
  const extra = [...written].filter((step) => !expected.has(step)).sort((a, b) => a - b);
  return { hits, missed, extra, passed: !missed.length && !extra.length };
}

export function referenceMarks({ coached, reveal, submitted }, target) {
  return submitted || (coached && reveal) ? target : [];
}

export function loopEvents(station, v, draft = null) {
  const { size } = STATIONS[station];
  const events = (draft ?? v.ticks).map((step) => ({ step, seat: 'target', note: 0 }));
  if (station === 'son') {
    const types = [ [0, 4, 7, 12], [0, 6, 8, 13], [0, 5, 10, 14] ];
    const pitches = [48, 55, 47, 53];
    types[v.backing].forEach((step, i) => events.push({ step, seat: 'bass', note: pitches[(i + v.backing) % pitches.length] }));
    for (let step = 0; step < size; step++) events.push({ step, seat: 'pulse', note: step % 2 });
  } else {
    // The separable accompaniment never encodes the answer on the virtual seating display.
    const types = [ [55, 57, 59, 60, 59, 57, 55], [60, 62, 63, 65, 63, 62, 60], [58, 57, 55, 57, 58, 60, 58] ];
    types[v.backing].forEach((note, step) => events.push({ step, seat: 'bass', note }));
    for (let step = 0; step < size; step++) events.push({ step, seat: 'pulse', note: 0 });
  }
  return events.sort((a, b) => a.step - b.step || SEATS.indexOf(a.seat) - SEATS.indexOf(b.seat));
}

export function repeatedPlan(station, v, { draft = null, seats = SEATS, cycles = 3 } = {}) {
  const { size } = STATIONS[station];
  const cycle = size * v.step;
  const source = loopEvents(station, v, draft).filter((event) => seats.includes(event.seat));
  return {
    cycle,
    duration: cycle * cycles + .12,
    events: Array.from({ length: cycles }, (_, i) => source.map((event) => ({
      ...event, when: event.step * v.step + i * cycle,
    }))).flat(),
  };
}
