export const END_TICK = 48;
export const SYMBOLS = Object.freeze(['A', 'B', 'C', 'D', 'E', 'F']);
const motifs = {
  // Three original four-beat cells with distinguishable contours and rhythms.
  A: [[0, 0, 2], [2, 4, 1], [3, 7, 1], [4, 4, 2], [6, 2, 1], [7, 0, 1]],
  B: [[0, 9, 3], [3, 8, 1], [4, 5, 3], [7, 3, 1]],
  C: [[0, 5, 1], [1, 5, 1], [2, 10, 2], [4, 5, 1], [5, 3, 1], [6, 7, 2]],
};

function piece(title, form, bpm, tonic, spec) {
  const names = new Map();
  const sections = spec.map(([at, theme], i) => {
    if (!names.has(theme)) names.set(theme, SYMBOLS[names.size]);
    return Object.freeze({
      at, theme, label: names.get(theme), end: spec[i + 1]?.[0] ?? END_TICK,
      // Entry of the motif, or up to one eighth note on either side of that entry.
      // The half-beat alternates are different accepted cuts, not extra boundaries.
      windows: Object.freeze(at ? [at - 1, at, at + 1] : [0]),
    });
  });
  const notes = sections.flatMap(({ at, end, theme }) => {
    const events = [];
    for (let bar = at; bar < end; bar += 8) {
      for (const [step, interval, duration] of motifs[theme]) {
        if (bar + step >= end) continue;
        events.push({ at: bar + step, end: Math.min(end, bar + step + duration), pitch: tonic + interval, bass: false });
      }
      const root = ({ A: 0, B: -5, C: -2 })[theme];
      for (const step of [0, 4]) {
        if (bar + step >= end) continue;
        events.push({ at: bar + step, end: Math.min(end, bar + step + 4), pitch: tonic + root - 12, bass: true });
      }
    }
    return events;
  }).sort((a, b) => a.at - b.at);
  return Object.freeze({ title, form, bpm, sections: Object.freeze(sections), notes: Object.freeze(notes.map(Object.freeze)) });
}

export const GUIDE = piece('晨钟的回声', '三部曲式 · A–B–A', 112, 60, [[0, 'A'], [16, 'B'], [32, 'A']]);
export const ARCHIVES = Object.freeze([
  piece('沿河回廊', '五部回旋 · A–B–A–C–A', 120, 62, [[0, 'A'], [8, 'B'], [20, 'A'], [28, 'C'], [40, 'A']]),
  piece('塔影', '三部曲式 · A–B–A', 108, 65, [[0, 'A'], [12, 'B'], [34, 'A']]),
  piece('铜门环', '五部回旋 · A–B–A–C–A', 116, 57, [[0, 'A'], [10, 'C'], [20, 'A'], [28, 'B'], [38, 'A']]),
]);

export const beats = (tick) => String(tick / 2).replace('.5', '½');
export const boundaryTick = (value) => Math.max(0, Math.min(END_TICK, Math.round(Number(value) || 0)));

export function buildSections(boundaries, labels = {}) {
  const starts = [0, ...new Set(boundaries.filter((at) => Number.isInteger(at) && at > 0 && at < END_TICK))].sort((a, b) => a - b);
  return starts.map((at, i) => ({
    at,
    end: starts[i + 1] ?? END_TICK,
    label: SYMBOLS.includes(labels[at]) ? labels[at] : '',
  }));
}

export function gradeArchive(work, response, evidence) {
  const targets = work.sections;
  const matched = new Map([[0, response.find(({ at }) => at === 0)]]);
  const used = new Set([0]);
  const cuts = targets.slice(1).map(({ at, windows }) => {
    const candidate = response.filter((cut) => !used.has(cut.at) && windows.includes(cut.at))
      .sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0];
    if (candidate) { used.add(candidate.at); matched.set(at, candidate); }
    return { at, accepted: candidate?.at ?? null };
  });
  const extras = response.filter(({ at }) => !used.has(at)).map(({ at }) => at);
  const relations = [];
  for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) {
    const first = matched.get(targets[i].at)?.label;
    const second = matched.get(targets[j].at)?.label;
    const same = targets[i].theme === targets[j].theme;
    relations.push({ i, j, same, correct: !!first && !!second && (first === second) === same });
  }
  const realized = new Map(targets.filter(({ at }, i) => {
    const provided = matched.get(at);
    const end = matched.get(targets[i + 1]?.at)?.at ?? (i === targets.length - 1 ? END_TICK : null);
    return provided && provided.end === end;
  }).map(({ at, theme }) => [matched.get(at).at, theme]));
  const firstTheme = evidence ? realized.get(evidence.first) : undefined;
  const secondTheme = evidence ? realized.get(evidence.second) : undefined;
  const evidenceAligned = !!firstTheme && !!secondTheme && evidence.first !== evidence.second;
  return {
    cuts, extras, relations,
    evidence: !evidence ? null : {
      aligned: evidenceAligned,
      correct: evidenceAligned && (evidence.relation === 'return') === (firstTheme === secondTheme),
    },
    passed: cuts.every(({ accepted }) => accepted !== null) && extras.length === 0 &&
      relations.every(({ correct }) => correct),
  };
}

export function referenceSections(work, coached, visible, checked) {
  return checked || (coached && visible) ? work.sections : [];
}

export function sliceAudio(work, first = 0, last = END_TICK) {
  const start = boundaryTick(first);
  const end = Math.max(start, boundaryTick(last));
  const step = 30 / work.bpm;
  return {
    // A blind full run always has the same 24-beat score; the finish flag is not section-derived.
    duration: (end - start) * step,
    step,
    events: work.notes.filter((event) => event.at < end && event.end > start).map((event) => ({
      offset: Math.max(0, event.at - start) * step,
      duration: (Math.min(end, event.end) - Math.max(start, event.at)) * step,
      pitch: event.pitch, bass: event.bass,
    })),
  };
}
