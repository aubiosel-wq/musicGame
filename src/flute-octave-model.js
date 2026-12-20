// This exercise is an ideal, additive signal comparison. It is not a
// simulation of a flute, its key mechanism, its jet, or a person's hearing.
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
const sampleRate = 48_000;
const samplesPerMs = sampleRate / 1000;
const atMs = 80;
const endMs = 800;
const durationMs = 900;
const reference = 'reference';

const choices = freeze([
  { id: 'a', label: '候选 A' },
  { id: 'b', label: '候选 B' },
]);
const auditions = freeze([{ id: reference, label: '低音参照' }, ...choices]);
const correctReason = 'old-f-absent';
const reasons = freeze([
  { id: correctReason, label: '模型没有旧基频 f；2f 是最低非零成分，4f 是它的二次谐波。' },
  { id: 'upper-louder', label: '只看 2f 是否比低音参照更强，不必核查旧基频。' },
  { id: 'same-fingering', label: '只要保持传统指位牌相同，就足以判定已升一个八度。' },
]);
const partialProfiles = freeze({
  lower: [[1, .110], [2, .032]],
  boosted: [[1, .052], [2, .125]],
  octave: [[2, .125], [4, .032]],
});

function pitch(name, midi) {
  return { name, midi, hz: 440 * 2 ** ((midi - 69) / 12) };
}

function study(id, letter, midi, transfer) {
  const low = pitch(letter + '4', midi), high = pitch(letter + '5', midi + 12);
  const pair = low.name + ' / ' + high.name;
  return {
    id,
    title: (transfer ? '迁移 · ' : '导练 · ') + pair,
    brief: '锁住 ' + pair + ' 的同一常用指法牌。对照参照与两个候选，在这组简化信号中找出基频真正升高八度的一条，并指出证据。',
    source: {
      title: 'UNSW · Modern C flute: ' + high.name + (transfer ? ' (conventional fingering)' : ''),
      url: 'https://www.phys.unsw.edu.au/music/flute/modernC/' + high.name + '.html',
      note: 'UNSW 报告这一常用指法能发出相隔一个八度的两个音，同时指出高音的真实频谱仍可含微弱低音痕迹。这里仅用理想合成频率检验模型，不把“没有旧频率”当作真实长笛的必要条件。指法牌是资料标识，不是按键或气流教程。',
    },
    fingering: { id: 'modern-c-conventional-' + letter.toLowerCase(), label: '现代 C 尾管长笛 · ' + pair + ' 常用同指牌' },
    low, high, modes: choices, reasons: transfer ? [reasons[1], reasons[2], reasons[0]] : reasons, auditions,
  };
}
const studies = freeze({
  guide: study('guide', 'G', 67, false),
  transfer: study('transfer', 'A', 69, true),
});
const answer = freeze({ guide: 'a', transfer: 'b' });
const ownData = (record, key) => Object.hasOwn(Object.getOwnPropertyDescriptor(record, key) ?? {}, 'value');
const exact = (record, keys) => record !== null && typeof record === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(record)) &&
  Reflect.ownKeys(record).length === keys.length && keys.every(key => ownData(record, key));

export const getStudy = id => typeof id === 'string' && Object.hasOwn(studies, id) ? studies[id] : null;
function isOption(options, value) {
  return value === null || options.some(option => option.id === value);
}
function validDraft(s, draft) {
  return s && exact(draft, ['caseId', 'mode', 'reason']) &&
    draft.caseId === s.id && isOption(s.modes, draft.mode) && isOption(s.reasons, draft.reason);
}
export function emptyDraft(id) {
  return getStudy(id) ? freeze({ caseId: id, mode: null, reason: null }) : null;
}
export function update(id, draft, action) {
  const s = getStudy(id);
  if (!validDraft(s, draft) || !exact(action, ['type', 'value'])) return null;
  const bins = action.type === 'mode' ? s.modes : action.type === 'reason' ? s.reasons : null;
  if (!bins || !isOption(bins, action.value)) return null;
  return freeze({ ...draft, [action.type]: action.value });
}
export function grade(id, draft) {
  const s = getStudy(id);
  if (!validDraft(s, draft)) return null;
  const complete = draft.mode !== null && draft.reason !== null;
  const mode = draft.mode === answer[id];
  const reason = draft.reason === correctReason;
  return freeze({ complete, mode, reason, passed: complete && mode && reason });
}

export function auditionPlan(id, source) {
  const s = getStudy(id);
  if (!s || !auditions.some(row => row.id === source)) return null;
  const partials = partialProfiles[source === reference ? 'lower' : source === answer[id] ? 'octave' : 'boosted'];
  const events = partials.map(([multiple, gain]) => ({
    id: 'partial-' + multiple, role: 'partial', multiple,
    hz: s.low.hz * multiple, atMs, endMs,
    startSample: atMs * samplesPerMs, endSample: endMs * samplesPerMs,
    attackMs: 12, releaseMs: 38, gain, wave: 'sine',
  }));
  return freeze({ caseId: id, source, sampleRate, durationMs, durationSamples: durationMs * samplesPerMs, events });
}
