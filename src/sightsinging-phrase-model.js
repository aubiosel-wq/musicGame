import { estimatePitchFrame } from './sightsinging-pitch-studio-model.js';

// Original short score in a software sample-clock exercise. Timing and pitch
// are resolved to local frame windows, not to acoustic source identity,
// continuous same-pitch reattacks, a health judgment, or learning efficacy.
const FRAME_SIZE = 4096;
const MIN_FRAME_MS = 36;
const MAX_FRAME_MS = 97;
const SUPPORT_SLOP_MS = 1;
const TIMING_MS = 140;
const NOTE_INSET_MS = 65;
const REST_INSET_MS = 95;
const MATCH_CENTS = 45;
const STABLE_CENTS = 70;
const SEPARATE_CENTS = 150;
const QUIET_RMS = .008;
const QUIET_PEAK = .025;
const CONFIDENCE = .80;
const TRANSITION_CONFIDENCE = .94;
const EPS = 1e-7;
const OBS = Symbol('phrase-frame');
const CAPTURE = Symbol('phrase-clock-history');

function freezeValue(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeValue);
    Object.freeze(value);
  }
  return value;
}

const finite = (n) => typeof n === 'number' && Number.isFinite(n);
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const cents = (one, other) => Math.abs(1200 * Math.log2(one / other));
const names = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const name = (midi) => names[midi % 12] + (Math.floor(midi / 12) - 1);

function makeStudy(id, title, meter, tickMs, endTick, rawNotes, rawRests) {
  return {
    id, title, meter, tickMs, tickCount: endTick, durationMs: endTick * tickMs,
    notes: rawNotes.map(([midi, startTick, stopTick], index) => ({
      id: 'n' + (index + 1), index, midi, pitch: name(midi), hz: hz(midi),
      startTick, endTick: stopTick, atMs: startTick * tickMs, endMs: stopTick * tickMs,
      durationMs: (stopTick - startTick) * tickMs,
    })),
    rests: rawRests.map(([startTick, stopTick], index) => ({
      id: 'r' + (index + 1), startTick, endTick: stopTick, atMs: startTick * tickMs,
      endMs: stopTick * tickMs, durationMs: (stopTick - startTick) * tickMs,
    })),
    frameSize: FRAME_SIZE, minFrameMs: MIN_FRAME_MS, maxFrameMs: MAX_FRAME_MS,
    observationMaxGapMs: MAX_FRAME_MS, supportSlopMs: SUPPORT_SLOP_MS, timingToleranceMs: TIMING_MS,
    pitchToleranceCents: MATCH_CENTS, protectedRestInsetMs: REST_INSET_MS,
    capturesRaw: false,
  };
}

const STUDIES = freezeValue({
  guide: makeStudy('guide', '四拍短句：唱出休止前后的落点', '4/4', 250, 11,
    [[60,3,5],[65,7,9]], [[5,7]]),
  transfer: makeStudy('transfer', '六八拍短句：换音、留白再回来', '6/8', 180, 18,
    [[57,3,6],[64,6,8],[62,11,15]], [[8,11]]),
});

export function getStudy(id) {
  return typeof id === 'string' && Object.hasOwn(STUDIES, id) ? STUDIES[id] : null;
}

export function frameSizeFor(sampleRate) {
  if (!finite(sampleRate)) return null;
  const ms = 1000 * FRAME_SIZE / sampleRate;
  return ms >= MIN_FRAME_MS && ms <= MAX_FRAME_MS ? FRAME_SIZE : null;
}

function observation(kind, frameMs, sampleRate, frequencyHz = null, confidence = null) {
  const output = { kind, frameMs, sampleRate, frequencyHz, confidence };
  return Object.freeze(Object.defineProperty(output, OBS, { value: true }));
}

export function observePitchFrame(samples, sampleRate) {
  if (!(samples instanceof Float32Array) || samples.length !== FRAME_SIZE || frameSizeFor(sampleRate) === null) return null;
  const frameMs = 1000 * samples.length / sampleRate;
  let sum = 0, peak = 0;
  for (const value of samples) {
    if (!finite(value) || Math.abs(value) > 1 + EPS) return null;
    sum += value * value;
    peak = Math.max(peak, Math.abs(value));
  }
  // Uncentered energy plus peak guard are essential: high DC, impulses and
  // audible non-periodic noise do not become evidence of an observed rest.
  if (Math.sqrt(sum / samples.length) <= QUIET_RMS && peak <= QUIET_PEAK)
    return observation('quiet', frameMs, sampleRate);
  if (peak >= .995) return observation('unresolved', frameMs, sampleRate);
  const estimate = estimatePitchFrame(samples, sampleRate);
  return estimate.status === 'pitch' && estimate.confidence >= CONFIDENCE
    ? observation('periodic', frameMs, sampleRate, estimate.frequencyHz, estimate.confidence)
    : observation('unresolved', frameMs, sampleRate);
}

function captureWith(id, history) {
  return Object.freeze(Object.defineProperty({
    id, observedFrames: history.length, lastAtMs: history.at(-1)?.atMs ?? null,
  }, CAPTURE, { value: Object.freeze(history) }));
}

export function emptyCapture(id) {
  return getStudy(id) ? captureWith(id, []) : null;
}

export function addObservation(id, capture, centerMs, obs) {
  const study = getStudy(id);
  if (!study || !capture?.[CAPTURE] || capture.id !== id) return null;
  if (!finite(centerMs) || !obs?.[OBS]) return capture;
  const history = capture[CAPTURE];
  const previous = history.at(-1);
  const fromMs = centerMs - obs.frameMs / 2;
  const toMs = centerMs + obs.frameMs / 2;
  if (fromMs < -SUPPORT_SLOP_MS || fromMs >= study.durationMs - EPS ||
    history.some(({ obs: old }) => obs === old)) return capture;
  if (previous && (obs.sampleRate !== previous.obs.sampleRate || centerMs <= previous.atMs ||
    fromMs < previous.toMs - SUPPORT_SLOP_MS - EPS ||
    (centerMs - previous.atMs) < obs.frameMs * .9)) return capture;
  return captureWith(id, [...history, Object.freeze({ atMs: centerMs, fromMs, toMs, obs })]);
}

function continuous(left, right) {
  return right.atMs - left.atMs <= MAX_FRAME_MS + EPS &&
    Math.abs(right.fromMs - left.toMs) <= SUPPORT_SLOP_MS + EPS;
}

const periodic = ({ obs }) => obs.kind === 'periodic';
const quiet = ({ obs }) => obs.kind === 'quiet';
const coreOf = (frames, from, to) => frames.filter(({ atMs }) => atMs >= from && atMs < to);
const spanOf = (frames) => frames.length > 1 ? frames.at(-1).atMs - frames[0].atMs : 0;

function stableWith(a, b) {
  return continuous(a, b) && ((quiet(a) && quiet(b)) ||
    (periodic(a) && periodic(b) && cents(a.obs.frequencyHz,b.obs.frequencyHz) <= STABLE_CENTS + EPS));
}

function edgeMatches(old, current, kind) {
  if (kind === 'attack') return quiet(old) && periodic(current);
  if (kind === 'release') return periodic(old) && quiet(current);
  return periodic(old) && periodic(current) &&
    cents(old.obs.frequencyHz,current.obs.frequencyHz) >= SEPARATE_CENTS - EPS;
}

// This returns a bracket from adjacent observed frame centres, and only a
// midpoint summary. It is not a reconstructed physical event timestamp.
function boundary(frames, expected, kind) {
  const matches = [];
  for (let i = 1; i < frames.length - 2; i++) {
    const old = frames[i];
    if (old.atMs < expected - TIMING_MS - EPS || !stableWith(frames[i - 1], old)) continue;
    for (const j of [i + 1,i + 2]) {
      if (j + 1 >= frames.length) break;
      const current = frames[j];
      if (current.atMs > expected + TIMING_MS + EPS || !stableWith(current,frames[j + 1]) ||
        !edgeMatches(old,current,kind)) continue;
      if (j === i + 2) {
        const middle = frames[i + 1];
        // A single block straddling two distinct notes can report a weak
        // shared harmonic of both. Bracket around it; its frequency is not
        // corrected or credited to either note or to the protected rest.
        const weakMixed = kind === 'switch' && periodic(middle) &&
          middle.obs.confidence < TRANSITION_CONFIDENCE &&
          cents(middle.obs.frequencyHz,old.obs.frequencyHz) > STABLE_CENTS &&
          cents(middle.obs.frequencyHz,current.obs.frequencyHz) > STABLE_CENTS;
        if (middle.obs.kind !== 'unresolved' && !weakMixed) continue;
      }
      if (!frames.slice(i + 1,j + 1).every((frame,k) => continuous(frames[i + k],frame))) continue;
      const range = [old.atMs,current.atMs];
      matches.push({ midpoint: (old.atMs + current.atMs) / 2, range });
    }
  }
  return matches.length === 1 ? matches[0] : null;
}

function quietCore(frames, from, to, minimum, span) {
  const observations = coreOf(frames,from,to);
  const quietFrames = observations.filter(quiet).length;
  return {
    quiet: observations.length >= minimum && quietFrames === observations.length &&
      spanOf(observations) >= span &&
      observations[0].atMs <= from + MAX_FRAME_MS && observations.at(-1).atMs >= to - MAX_FRAME_MS &&
      observations.slice(1).every((frame,i) => continuous(observations[i],frame)),
    quietFrames, observedFrames: observations.length,
  };
}

function notePitch(frames, note) {
  const core = coreOf(frames, note.atMs + NOTE_INSET_MS, note.endMs - NOTE_INSET_MS);
  const matching = core.filter((frame) => periodic(frame) && cents(frame.obs.frequencyHz,note.hz) <= MATCH_CENTS + EPS);
  const bounded = core.length >= 2 && core[0].atMs <= note.atMs + NOTE_INSET_MS + MAX_FRAME_MS &&
    core.at(-1).atMs >= note.endMs - NOTE_INSET_MS - MAX_FRAME_MS;
  return {
    pitch: bounded && matching.length >= 2 && matching.length >= .8 * core.length && spanOf(matching) >= 55,
    occupancy: bounded && spanOf(core) >= 55 && core.every(periodic) &&
      core.slice(1).every((frame,i) => continuous(core[i],frame)),
    matchingFrames: matching.length, observedFrames: core.length,
  };
}

export function grade(id, capture, elapsedMs) {
  const study = getStudy(id);
  if (!study || capture?.id !== id || !capture[CAPTURE]) return null;
  const frames = capture[CAPTURE];
  const last = frames.at(-1);
  const completed = finite(elapsedMs) && elapsedMs >= study.durationMs - EPS && (!last || elapsedMs >= last.toMs - EPS);
  const coverage = Boolean(completed && last && frames[0].fromMs <= SUPPORT_SLOP_MS + EPS &&
    last.toMs >= study.durationMs - EPS && frames.slice(1).every((frame,i) => continuous(frames[i],frame)));
  const notes = study.notes.map((note,index) => {
    const onset = boundary(frames,note.atMs,study.notes[index - 1]?.endMs === note.atMs ? 'switch' : 'attack');
    const release = boundary(frames,note.endMs,study.notes[index + 1]?.atMs === note.endMs ? 'switch' : 'release');
    return {
      id: note.id, index, ...notePitch(frames,note), onset: onset !== null, release: release !== null,
      onsetMs: onset?.midpoint ?? null, releaseMs: release?.midpoint ?? null,
      onsetRangeMs: onset?.range ?? null, releaseRangeMs: release?.range ?? null,
    };
  });
  const rests = study.rests.map((rest) => ({
    id: rest.id, ...quietCore(frames,rest.atMs + REST_INSET_MS,rest.endMs - REST_INSET_MS,3,110),
  }));
  const edgesQuiet = quietCore(frames,50,study.notes[0].atMs - TIMING_MS,2,55).quiet &&
    quietCore(frames,study.notes.at(-1).endMs + TIMING_MS,study.durationMs - 25,2,55).quiet;
  const [pitch,occupancy,onset,release] = ['pitch','occupancy','onset','release'].map((key) =>
    notes.every((note) => note[key]));
  const rest = rests.every(({quiet: detected}) => detected);
  const passed = coverage && pitch && occupancy && onset && release && rest && edgesQuiet;
  const status = !completed ? 'incomplete' : passed ? 'pass' :
    !coverage || !frames.some(periodic) ? 'inconclusive' : 'retry';
  return freezeValue({ id, status, completed, passed, coverage, pitch, occupancy, onset, release, rest, edgesQuiet,
    observedFrames: frames.length, notes, rests });
}

export function referencePlan(id) {
  const study = getStudy(id);
  return study ? freezeValue({ id, durationMs: study.durationMs, events: study.notes }) : null;
}
