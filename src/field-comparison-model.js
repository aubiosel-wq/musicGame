// Original synthetic four-note takes: local timing observations, not actual
// recordings or evidence of effects in venues or communities.
const DURATIONS_MS = Object.freeze([115, 130, 145, 165]);
const GAINS = Object.freeze([.18, .16, .18, .15]);
const LETTERS = 'ABCD';

function defineCase({
  id, title, goal, target, phrase, session, recorder, durationMs,
  performers, rooms, midi, onsets,
}) {
  const records = onsets.map((times, index) => Object.freeze({
    id: id[0] + '-' + LETTERS[index].toLowerCase(),
    label: '片段 ' + LETTERS[index],
    performer: performers[index >> 1],
    room: rooms[index % 2],
    phrase, session, recorder,
    events: Object.freeze(times.map((onsetMs, note) => Object.freeze({
      onsetMs, durationMs: DURATIONS_MS[note], midi: midi[note], gain: GAINS[note],
    }))),
  }));
  return Object.freeze({
    id, title, goal, target, phrase, session, recorder, durationMs, records: Object.freeze(records),
  });
}

export const FIELD_COMPARISON_CASES = Object.freeze({
  guide: defineCase({
    id: 'guide',
    title: '固定演奏者，比较房间',
    goal: '为两位演奏者各找一组只改变房间的片段。以开录时刻为零，比较第三个音的起音位置。',
    target: 'room',
    phrase: '原创短句·田野 A',
    session: '模拟走场 01',
    recorder: '模拟录音机 01',
    durationMs: 1100,
    performers: ['林', '周'],
    rooms: ['木室', '石室'],
    midi: [60, 64, 62, 67],
    onsets: [[90, 310, 520, 830], [90, 310, 560, 830], [90, 350, 520, 870], [90, 350, 560, 870]],
  }),
  transfer: defineCase({
    id: 'transfer',
    title: '固定房间，比较演奏者',
    goal: '为两个房间各找一组只改变演奏者的片段。以开录时刻为零，比较第二个音的起音位置。',
    target: 'performer',
    phrase: '原创短句·田野 B',
    session: '模拟走场 02',
    recorder: '模拟录音机 02',
    durationMs: 1200,
    performers: ['陈', '梁'],
    rooms: ['北室', '南室'],
    midi: [65, 67, 69, 72],
    onsets: [[80, 350, 600, 880], [80, 350, 640, 880], [80, 405, 600, 840], [80, 405, 640, 840]],
  }),
});

function findCase(caseId) {
  return typeof caseId === 'string' && Object.hasOwn(FIELD_COMPARISON_CASES, caseId)
    ? FIELD_COMPARISON_CASES[caseId]
    : null;
}

export function createFieldComparisonDraft() {
  return {pairs: [[null, null], [null, null]], claim: null};
}

function findPair(item, pair) {
  if (!item || !Array.isArray(pair) || pair.length !== 2 || pair[0] === pair[1]) return null;
  const first = item.records.find(record => record.id === pair[0]);
  const second = item.records.find(record => record.id === pair[1]);
  return first && second ? [first, second] : null;
}

export function gradeFieldComparison(caseId, draft) {
  const item = findCase(caseId);
  const validSlots = Array.isArray(draft?.pairs) && draft.pairs.length === 2;
  const pairRows = [0, 1].map(index => validSlots ? findPair(item, draft.pairs[index]) : null);
  const held = item?.target === 'room' ? 'performer' : 'room';
  const pairs = pairRows.map(row => {
    if (!row) return false;
    const [first, second] = row;
    return first[item.target] !== second[item.target]
      && first[held] === second[held]
      && first.phrase === second.phrase
      && first.session === second.session
      && first.recorder === second.recorder;
  });
  const disjoint = pairRows.every(Boolean) && new Set(pairRows.flat()).size === 4;
  const comparison = disjoint && pairs.every(Boolean);
  const claim = Boolean(item) && draft?.claim === 'local';
  return {pairs, disjoint, comparison, claim, passed: comparison && claim};
}

export function renderFieldRecord(context, caseId, recordId) {
  const item = findCase(caseId);
  const record = item?.records.find(candidate => candidate.id === recordId);
  if (!record) throw new RangeError('Unknown field comparison case or record');
  const rate = context.sampleRate;
  const frames = ms => Math.round(rate * ms / 1000);
  const buffer = context.createBuffer(1, frames(item.durationMs), rate);
  const channel = buffer.getChannelData(0);
  const attack = Math.max(1, frames(8));
  const release = Math.max(1, frames(18));
  for (const {onsetMs, durationMs, midi, gain} of record.events) {
    const start = frames(onsetMs);
    const count = frames(durationMs);
    const omega = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / rate;
    for (let index = 0; index < count; index++) {
      const envelope = Math.min(1, index / attack, (count - 1 - index) / release);
      channel[start + index] += Math.sin(omega * index) * gain * envelope;
    }
  }
  return buffer;
}
