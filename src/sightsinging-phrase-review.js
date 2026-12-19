import { getStudy } from './sightsinging-phrase-model.js';

// Presenter for the final local report only. The controller decides whether
// it has one from its completed native input attempt. This projection is not
// a second grader, replay, clock measurement, or microphone permission gate.
const STATUSES = ['incomplete','inconclusive','retry','pass'];
const NOTE_CHECKS = ['pitch','occupancy','onset','release'];
const ALL_CHECKS = [...NOTE_CHECKS,'rest','edgesQuiet'];
const EPS = 1e-6;
const isBoolean = (value) => typeof value === 'boolean';
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const countAtMost = (count, maximum) => Number.isSafeInteger(count) && count >= 0 && count <= maximum;
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function checkedTiming(study, note, key, expectedMs) {
  const actual = note[key];
  const raw = note[key + 'RangeMs'];
  const midpointMs = note[key + 'Ms'];
  if (!actual) return raw === null && midpointMs === null ? null : undefined;
  if (!Array.isArray(raw) || raw.length !== 2 || !finite(raw[0]) || !finite(raw[1]) || !finite(midpointMs))
    return undefined;
  const [fromMs,toMs] = raw;
  if (fromMs < 0 || toMs > study.durationMs || toMs <= fromMs ||
    toMs - fromMs > 2 * study.observationMaxGapMs + EPS ||
    Math.abs(fromMs - expectedMs) > study.timingToleranceMs + EPS ||
    Math.abs(toMs - expectedMs) > study.timingToleranceMs + EPS ||
    Math.abs((fromMs + toMs) / 2 - midpointMs) > EPS) return undefined;
  return { fromMs, toMs, midpointMs };
}

function publicNote(row) {
  return { id: row.id, index: row.index, pitch: row.pitch, midi: row.midi, startMs: row.atMs, endMs: row.endMs };
}

function scopedNotes(study, report, usable) {
  const notes = study.notes.map((score, index) => {
    const row = report.notes[index];
    if (!object(row) || row.id !== score.id || row.index !== index ||
      !NOTE_CHECKS.every((key) => isBoolean(row[key])) ||
      !countAtMost(row.observedFrames,report.observedFrames) || !countAtMost(row.matchingFrames,row.observedFrames))
      return null;
    const onset = checkedTiming(study,row,'onset',score.atMs);
    const release = checkedTiming(study,row,'release',score.endMs);
    if (onset === undefined || release === undefined ||
      (onset && release && onset.toMs >= release.fromMs)) return null;
    return {
      ...publicNote(score), observedOnset: usable ? onset : null, observedRelease: usable ? release : null,
      checks: Object.fromEntries(NOTE_CHECKS.map((key)=>[key, usable ? row[key] : null])),
      matchingFrames: usable ? row.matchingFrames : null,
      observedFrames: usable ? row.observedFrames : null,
    };
  });
  return notes.every(Boolean) ? notes : null;
}

function scopedRests(study, report, usable) {
  const rests = study.rests.map((score,index) => {
    const row = report.rests[index];
    if (!object(row) || row.id !== score.id || !isBoolean(row.quiet) ||
      !countAtMost(row.observedFrames,report.observedFrames) || !countAtMost(row.quietFrames,row.observedFrames))
      return null;
    return {
      id: score.id, startMs: score.atMs, endMs: score.endMs, quiet: usable ? row.quiet : null,
      quietFrames: usable ? row.quietFrames : null, observedFrames: usable ? row.observedFrames : null,
    };
  });
  return rests.every(Boolean) ? rests : null;
}

const tip = (axis, text, scope = {}) => ({ axis, ...scope, text });

function nextStep(report, notes, rests) {
  if (report.status === 'pass') return null;
  if (!report.coverage || !report.completed)
    return tip('coverage','这一轮的本地采样没有完整覆盖短句。重开一轮，等到最后的留白结束；这不是对声音的判断。');
  if (report.status === 'inconclusive')
    return tip('input','这一轮没有足够明确的发声证据。可在安静处确认本地输入，或继续不使用麦克风读谱。');
  const failed = (key) => notes.find((note)=>note.checks[key] === false);
  const occupancy = failed('occupancy');
  if (occupancy) return tip('occupancy',
    '在谱上这个音的范围内试着保持发声；这轮没有取得持续发声的完整观察。',{noteId:occupancy.id});
  const pitch = failed('pitch');
  if (pitch) return tip('pitch',
    '先核对谱上 '+pitch.pitch+' 的音位和八度，再用同一音位读唱完整短句。',{noteId:pitch.id});
  const onset = failed('onset');
  if (onset) return tip('onset',
    '先默数预备格，再从谱上标出的开始位置进入；这轮没有可靠的起声区间。',{noteId:onset.id});
  const release = failed('release');
  if (release) return tip('release',
    '看准这个音在谱上结束的位置，在那里收声；这轮没有可靠的收声区间。',{noteId:release.id});
  const rest = rests.find((row)=>row.quiet === false);
  if (rest) return tip('rest',
    '在标出的休止内留出安静，再进入下一音；这轮未取得完整的安静观察。',{restId:rest.id});
  return tip('edges','预备和结尾也留出安静，等整句结束再停。截取到的信号不能说明声音来自谁。');
}

export function makeSightsingingPhraseReview(id, report) {
  const study = getStudy(id);
  if (!study || !object(report) || report.id !== id || !STATUSES.includes(report.status) ||
    !['coverage','completed','passed',...ALL_CHECKS].every((key)=>isBoolean(report[key])) ||
    !countAtMost(report.observedFrames, Math.ceil(study.durationMs / study.minFrameMs) + 2) ||
    !Array.isArray(report.notes) || report.notes.length !== study.notes.length ||
    !Array.isArray(report.rests) || report.rests.length !== study.rests.length) return null;
  const usable = report.status === 'retry' || report.status === 'pass';
  const passes = report.coverage && ALL_CHECKS.every((key) => report[key]);
  if (report.completed !== (report.status !== 'incomplete') ||
    (report.coverage && !report.completed) || (usable && (!report.coverage || !report.observedFrames)) ||
    report.passed !== (report.status === 'pass') || report.passed !== passes ||
    NOTE_CHECKS.some((key) => report[key] !== study.notes.every((_,i)=>report.notes[i]?.[key] === true)) ||
    report.rest !== study.rests.every((_,i)=>report.rests[i]?.quiet === true)) return null;
  const notes = scopedNotes(study,report,usable);
  const rests = scopedRests(study,report,usable);
  if (!notes || !rests) return null;
  if (usable && notes.some((note,i) => {
    const previous = notes[i - 1];
    if (!previous || previous.endMs !== note.startMs) return false;
    const release = previous.observedRelease;
    const onset = note.observedOnset;
    // A contiguous written pitch change is one observed transition, not two
    // invented attacks. Keep its shared bracket on both adjacent note rows.
    return release === null ? onset !== null :
      onset === null || release.fromMs !== onset.fromMs || release.toMs !== onset.toMs;
  })) return null;
  return deepFreeze({
    id, status: report.status, coverage: report.coverage, durationMs: study.durationMs,
    timingBasis: usable ? 'software-frame-centres' : null, notes, rests, next: nextStep(report,notes,rests),
  });
}
