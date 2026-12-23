export const SAMPLE_RATE = 48_000;
export const STRINGS = Object.freeze(['I', 'II']);
export const STOPS = Object.freeze([0, 2, 3, 5]);
export const TUNINGS = Object.freeze({
  standard: Object.freeze({I:57, II:50}),
  drop: Object.freeze({I:55, II:50}),
});

function makeCase(id, title, caption, lens, frameCount, notes) {
  return Object.freeze({id, title, caption, lens, frameCount,
    notes:Object.freeze(notes.map(([startFrame,endFrame,expectedString,expectedStop,expectedSounding]) =>
      Object.freeze({startFrame, endFrame, expectedString, expectedStop, expectedSounding,
        expectedWritten:TUNINGS.standard[expectedString]+expectedStop}))),
  });
}

export const CASES = Object.freeze({
  guide: makeCase('guide','换弦签 · 引导',
    '第一弦空弦由 A3 改为 G3，第二弦仍为 D3。用原定弦音名读动作谱：前两音留在第一弦，第三音交给第二弦。对照动作谱和目标实音。',
    'written',72_000,[
      [4_800,16_800,'I',0,55],[24_000,39_000,'I',2,57],[47_040,63_120,'II',5,55],
    ]),
  transfer: makeCase('transfer','两枚 G3 · 迁移',
    '保持第一弦降为 G3。这张谱给的是实音：第一枚 G3 用空弦发声，第二枚移到另一弦，末音回到第一弦。请保留接班次序。',
    'concert',86_400,[
      [3_600,16_320,'I',0,55],[21_840,39_120,'II',5,55],[50_760,75_000,'I',3,58],
    ]),
});
const ROW_COUNT = 3;
const MAX_FRAMES = Math.max(...Object.values(CASES).map(({frameCount}) => frameCount));
const hasTuning = tuning => typeof tuning === 'string' && Object.hasOwn(TUNINGS,tuning);
const supportedCase = id => typeof id === 'string' && Object.hasOwn(CASES,id) ? CASES[id] : null;
const allowedAction = (string, stop) => STRINGS.includes(string) && STOPS.includes(stop);
const isMidi = value => Number.isInteger(value) && value >= 0 && value <= 127;
const PITCHES = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const NOTES_EMPTY = Object.freeze([null,null,null]);

export function pitchName(midi) {
  return isMidi(midi) ? PITCHES[midi%12]+(Math.floor(midi/12)-1) : '未填';
}

export function readNote(tuning,string,stop) {
  if (!hasTuning(tuning) || !allowedAction(string,stop)) return null;
  return Object.freeze({
    written:TUNINGS.standard[string]+stop,
    sounding:TUNINGS[tuning][string]+stop,
  });
}

const record = (value, keys) => value !== null && typeof value === 'object'
  && [Object.prototype,null].includes(Object.getPrototypeOf(value))
  && Reflect.ownKeys(value).length === keys.length
  && keys.every(key => Object.hasOwn(Object.getOwnPropertyDescriptor(value,key) ?? {},'value'));

function supportedDraft(draft) {
  if (!record(draft,['tuning','notes']) || !hasTuning(draft.tuning)
      || !Array.isArray(draft.notes) || Object.getPrototypeOf(draft.notes)!==Array.prototype
      || draft.notes.length !== ROW_COUNT || Reflect.ownKeys(draft.notes).length !== ROW_COUNT+1) return false;
  for (let i=0;i<ROW_COUNT;i++) {
    const cell = Object.getOwnPropertyDescriptor(draft.notes,i);
    if (!cell || !Object.hasOwn(cell,'value')) return false;
    if (cell.value !== null
        && (!record(cell.value,['string','stop']) || !allowedAction(cell.value.string,cell.value.stop))) return false;
  }
  return true;
}

function makeDraft(tuning,notes) {
  return Object.freeze({tuning,notes:Object.freeze(Array.from(notes,cell =>
    cell===null ? null : Object.freeze({string:cell.string, stop:cell.stop})))});
}

export function createDraft(caseId) {
  return supportedCase(caseId) ? makeDraft('standard',NOTES_EMPTY) : null;
}

export function setTuning(draft,tuning) {
  if (!supportedDraft(draft) || !hasTuning(tuning) || draft.tuning===tuning) return draft;
  return makeDraft(tuning,draft.notes);
}

export function setNote(draft,index,string,stop) {
  if (!supportedDraft(draft) || !Number.isInteger(index) || index<0 || index>=ROW_COUNT
      || !allowedAction(string,stop)) return draft;
  if (draft.notes[index]?.string===string && draft.notes[index].stop===stop) return draft;
  const notes = Array.from(draft.notes);
  notes[index] = {string,stop};
  return makeDraft(draft.tuning,notes);
}

export function evaluateDraft(caseId,draft) {
  const exercise = supportedCase(caseId);
  const valid = exercise !== null && supportedDraft(draft);
  const writtenLens = exercise?.lens==='written';
  const rows = exercise?.notes.map((target,index) => {
    const cell = valid ? draft.notes[index] : null;
    const read = cell ? readNote(draft.tuning,cell.string,cell.stop) : null;
    return Object.freeze({
      written:read?.written ?? null,
      sounding:read?.sounding ?? null,
      writtenOK:writtenLens ? read?.written === target.expectedWritten : null,
      soundingOK:read?.sounding === target.expectedSounding,
      actionOK:cell?.string === target.expectedString && cell?.stop === target.expectedStop,
    });
  }) ?? [];
  const complete = valid && rows.every(({written}) => written !== null);
  const tuningOK = valid && draft.tuning==='drop';
  const writtenOK = writtenLens ? complete && rows.every(row => row.writtenOK) : null;
  const soundingOK = complete && rows.every(row => row.soundingOK);
  const actionOK = complete && rows.every(row => row.actionOK);
  return Object.freeze({passed:complete && tuningOK && (writtenOK ?? true) && soundingOK && actionOK,
    tuningOK, complete, writtenOK, soundingOK, actionOK, rows:Object.freeze(rows)});
}

// Technical readout intentionally drops the physical action identity. Two gestures
// producing the same frequencies at the same frames are the same auditory evidence.
export function createPlan(caseId,draft,kind='draft') {
  const exercise = supportedCase(caseId);
  if (!exercise || !['draft','reference'].includes(kind) || (kind==='draft' && !supportedDraft(draft))) return null;
  const events = exercise.notes.flatMap(({startFrame,endFrame,expectedSounding},index) => {
    const note = kind==='draft' ? draft.notes[index] : null;
    const midi = kind==='reference' ? expectedSounding
      : note ? readNote(draft.tuning,note.string,note.stop).sounding : null;
    return midi===null ? [] : [Object.freeze({startFrame,endFrame,midi})];
  });
  return Object.freeze({sampleRate:SAMPLE_RATE,frameCount:exercise.frameCount,events:Object.freeze(events)});
}

function supportedPlan(plan) {
  if (!plan || plan.sampleRate!==SAMPLE_RATE || !Number.isInteger(plan.frameCount)
      || plan.frameCount<0 || plan.frameCount>MAX_FRAMES
      || !Array.isArray(plan.events) || plan.events.length>ROW_COUNT) return false;
  let previousEnd = 0;
  for (const event of plan.events) {
    if (!event || !Number.isInteger(event.startFrame) || !Number.isInteger(event.endFrame)
        || event.startFrame<previousEnd || event.endFrame<=event.startFrame || event.endFrame>plan.frameCount
        || !isMidi(event.midi)) return false;
    previousEnd = event.endFrame;
  }
  return true;
}

// Synthetic equal-tempered test-tone rendering, not an emulation of a cello.
export function renderPCM(plan) {
  if (!supportedPlan(plan)) return new Float32Array(0);
  const samples = new Float32Array(plan.frameCount);
  for (const {startFrame,endFrame,midi} of plan.events) {
    const frequency = 440*2**((midi-69)/12);
    const length = endFrame-startFrame;
    for (let k=1;k<length-1;k++) {
      const envelope = Math.min(1,k/720,(length-1-k)/1440);
      const phase = 2*Math.PI*frequency*k/SAMPLE_RATE;
      samples[startFrame+k] = envelope*(0.21*Math.sin(phase)+0.045*Math.sin(2*phase));
    }
  }
  return samples;
}
