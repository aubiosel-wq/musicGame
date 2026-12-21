// This portfolio reuses three previously authored lessons verbatim.
// The comparison cards describe the selected action, not proof that a player
// heard a clip or a new measure of mastery.
import { getStudy as rhythmStudy, emptyDraft as emptyRhythm, update as updateRhythm,
  auditionPlan as rhythmPlan } from './rhythmic-scaling-model.js';
import { getStudy as fluteStudy, auditionPlan as flutePlan } from './flute-octave-model.js';
import { getStudy as intervalStudy, auditionPlan as intervalPlan } from './compound-interval-model.js';

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

const stations = ['rhythm', 'flute', 'interval'];
const sides = ['a', 'b'];
const each = (choices) => choices.map(([id, label]) => ({ id, label }));
const text = {
  rhythm: {
    title: '拍脉窗',
    brief: '两个候选的旋律发声时点一样。要知道哪一轨保留了原拍脉，必须核对哪些资料？',
    source: { title: '时值伸缩工坊', url: '/rhythmic-scaling.html' },
    evidence: [['click-grid', '逐拍和原参照的拍点'], ['melody-clock', '旋律音符的实际起收时刻'], ['clip-length', '整个片段的结束时刻']],
    claims: [['a-keeps-beats', 'A 保留参照拍点，B 改变了拍速。'], ['b-keeps-beats', 'B 保留参照拍点，A 改变了拍速。'], ['same-clock', '旋律时点相同，两轨的拍脉一定相同。']],
  },
  flute: {
    title: '频带窗',
    brief: '同一指位牌下，两个候选的第二分量强度一样。在哪一轨，模型的最低非零频率真的升了八度？',
    source: { title: '长笛同指八度台', url: '/flute-octave.html' },
    evidence: [['partial-floor', 'f、2f、4f 的实际分量及最低非零分量'], ['upper-strength', '只看 2f 的相对电平'], ['clip-window', '发声的起止窗口']],
    claims: [['a-octave', 'A 的最低非零分量升了一八度，B 仍保留原 f。'], ['b-octave', 'B 的最低非零分量升了一八度，A 仍保留原 f。'], ['both-octave', '两轨 2f 电平一样，所以两轨都升了一八度。']],
  },
  interval: {
    title: '谱字窗',
    brief: '在原高度对照两份复音程。两份声音的相同或不同，足以替代哪一种书写证据吗？',
    source: { title: '复音程折叠台', url: '/compound-interval.html' },
    evidence: [['written-spelling', '底音与上音的字母、临时记号和八度'], ['sounding-pitches', '只看发出的 MIDI 音高'], ['clip-length', '整个片段的结束时刻']],
    claims: [['same-sound-different-spelling', '两轨实音相同，但上音拼写不同，不能仅凭试听定书写音程。'], ['same-interval-name', '两轨实音相同，所以书写音程相同。'], ['a-higher-than-b', 'A 的上音实音比 B 高。']],
  },
};
const evidenceId = freeze({ rhythm: 'click-grid', flute: 'partial-floor', interval: 'written-spelling' });
const sourceClips = (kind, pair) => Object.fromEntries(
  sides.map((side, index) => [side, { kind, plan: pair[index] }]),
);
const sourceNoteEvents = (plan) => plan.events.filter(event => event.role === 'note');
const amplitudeAt = (plan, multiple) => plan.events.find(event => event.multiple === multiple)?.gain ?? 0;
const minimumPartial = (plan) => Math.min(...plan.events.filter(event => event.gain > 0).map(event => event.multiple));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const insist = (condition, description) => {
  if (!condition) throw Error('Evidence transfer source changed: ' + description);
};
function rotation(choices, offset) {
  return [...choices.slice(offset), ...choices.slice(0, offset)];
}

function round(id, variant) {
  const rhythm = rhythmStudy(id);
  let written = emptyRhythm(id);
  for (const { id: index, steps } of rhythm.segments)
    written = updateRhythm(id, written, { type: 'steps', index, value: steps * rhythm.ratio.num / rhythm.ratio.den });
  written = updateRhythm(id, written, { type: 'basis', value: 'scale-each-on-fixed-grid' });
  const fixed = rhythmPlan(id, 'draft', written), tempo = rhythmPlan(id, 'tempo-only', written);
  const rhythmReference = rhythmPlan(id, 'reference');
  insist(fixed && tempo && rhythmReference && fixed.beatMs === rhythmReference.beatMs &&
    fixed.beatMs !== tempo.beatMs && fixed.durationSamples === tempo.durationSamples &&
    same(sourceNoteEvents(fixed), sourceNoteEvents(tempo)), id + ' rhythm');
  const rhythmA = variant ? tempo : fixed, rhythmB = variant ? fixed : tempo;

  const flute = fluteStudy(id);
  const fluteA = flutePlan(id, 'a'), fluteB = flutePlan(id, 'b');
  const fluteSide = minimumPartial(fluteA) === 2 ? 'a' : 'b';
  const fluteHigh = fluteSide === 'a' ? fluteA : fluteB, fluteFoil = fluteSide === 'a' ? fluteB : fluteA;
  insist(minimumPartial(fluteHigh) === 2 && minimumPartial(fluteFoil) === 1 &&
    amplitudeAt(fluteHigh, 4) > 0 && amplitudeAt(fluteHigh, 2) === amplitudeAt(fluteFoil, 2) &&
    fluteHigh.durationSamples === fluteFoil.durationSamples &&
    fluteHigh.events[0].atMs === fluteFoil.events[0].atMs &&
    fluteHigh.events[0].endMs === fluteFoil.events[0].endMs, id + ' flute');

  const interval = intervalStudy(id);
  const intervalA = intervalPlan(id, 'a', 'full'), intervalB = intervalPlan(id, 'b', 'full');
  insist(intervalA.durationSamples === intervalB.durationSamples && same(intervalA.events, intervalB.events) &&
    interval.pairs[0].upper.name !== interval.pairs[1].upper.name, id + ' interval');

  const intro = variant
    ? '改用三间课已经收录的另一组素材。分别核对拍点、频率和谱字，再写下对应证据。'
    : '重取三间课的合成素材。每一站都问哪一项观察支持结论，不用试听结果代替写谱证据。';
  return freeze({
    study: {
      id, title: variant ? '复核卷 · 复用换例' : '导练卷 · 复用源课', brief: intro,
      stations: stations.map((name, index) => {
        const s = text[name];
        return {
          id: name, title: s.title, brief: s.brief, source: s.source,
          evidenceOptions: each(rotation(s.evidence, (index + (variant ? 1 : 0)) % 3)),
          claimOptions: each(rotation(s.claims, (index + (variant ? 2 : 1)) % 3)),
        };
      }),
    },
    clips: {
      rhythm: sourceClips('rhythm', [rhythmA, rhythmB]),
      flute: sourceClips('flute', [fluteA, fluteB]),
      interval: sourceClips('interval', [intervalA, intervalB]),
    },
    claims: {
      rhythm: (rhythmA.beatMs === rhythmReference.beatMs ? 'a' : 'b') + '-keeps-beats',
      flute: fluteSide + '-octave',
      interval: 'same-sound-different-spelling',
    },
    context: { beatMs: rhythmReference.beatMs, flute, interval },
  });
}

const rounds = freeze({ guide: round('guide', false), transfer: round('transfer', true) });
const hasId = id => typeof id === 'string' && Object.hasOwn(rounds, id);
const pick = (caseId, stationId) => hasId(caseId) && stations.includes(stationId)
  ? rounds[caseId].study.stations.find(station => station.id === stationId)
  : null;

export function getStudy(caseId) {
  return hasId(caseId) ? rounds[caseId].study : null;
}

export function getClip(caseId, stationId, side) {
  return pick(caseId, stationId) && sides.includes(side) ? rounds[caseId].clips[stationId][side] : null;
}

const row = (label, a, b) => ({ label, a: String(a), b: String(b) });
const firstMs = (plan) => plan.events[0].atMs;
const lastMs = (plan) => Math.max(...plan.events.map(event => event.endMs));
const durationRows = (a, b) => [
  row('声响窗口终点', lastMs(a) + ' ms', lastMs(b) + ' ms'),
  row('完整文件长度', a.durationMs + ' ms', b.durationMs + ' ms'),
];

export function getWitness(caseId, stationId, id) {
  const station = pick(caseId, stationId);
  if (!station || !station.evidenceOptions.some(option => option.id === id)) return null;
  const a = getClip(caseId, stationId, 'a').plan, b = getClip(caseId, stationId, 'b').plan;
  const contextInfo = rounds[caseId].context;
  let title, context, rows, diagram = null;
  switch (id) {
    case 'click-grid': {
      const times = plan => plan.events.filter(event => event.role === 'click').map(event => event.atMs);
      const left = times(a), right = times(b);
      const fmt = time => time === undefined ? '无' : time + ' ms';
      title = '拍脉：按编号比较';
      context = '源课原参照每拍 ' + contextInfo.beatMs + ' ms。这里展示各候选合成时间线里的实际节拍点。';
      rows = [row('拍点间隔', a.beatMs + ' ms', b.beatMs + ' ms')];
      for (let index = 0; index < Math.max(left.length, right.length); index++)
        rows.push(row('拍点 ' + (index + 1), fmt(left[index]), fmt(right[index])));
      diagram = { kind: 'ticks', a: left, b: right, referenceBeatMs: contextInfo.beatMs, durationMs: a.durationMs };
      break;
    }
    case 'melody-clock': {
      const left = sourceNoteEvents(a), right = sourceNoteEvents(b);
      const fmt = event => event.atMs + '–' + event.endMs + ' ms';
      title = '绝对时钟：只看旋律';
      context = '这里不显示节拍提示音。发声时间可对照，但这一张卡没有参照拍点。';
      rows = left.map((event, i) => row('第 ' + (i + 1) + ' 个音', fmt(event), fmt(right[i])));
      break;
    }
    case 'clip-length':
      title = '只比较终点';
      context = '长度是一项观测；这张卡没有提供节拍顺序或谱名。';
      rows = durationRows(a, b);
      break;
    case 'partial-floor': {
      title = '信号分量：同一频率尺';
      context = '旧 f = ' + contextInfo.flute.low.hz.toFixed(2) + ' Hz。数值来自两条合成计划，不是乐器实测；0 表示模型未安排该分量。';
      const multiples = [1, 2, 4];
      diagram = { kind: 'partials', multiples, a: multiples.map(n => amplitudeAt(a, n)), b: multiples.map(n => amplitudeAt(b, n)) };
      rows = multiples.map((n, i) => row(n === 1 ? 'f' : n + 'f', diagram.a[i].toFixed(3), diagram.b[i].toFixed(3)));
      rows.push(row('最低非零位置', minimumPartial(a) === 1 ? 'f' : minimumPartial(a) + 'f', minimumPartial(b) === 1 ? 'f' : minimumPartial(b) + 'f'));
      break;
    }
    case 'upper-strength':
      title = '只看第二分量';
      context = '两候选来自同一指位牌；只列 2f 的相对电平，不列其他分量。';
      rows = [row('2f', amplitudeAt(a, 2).toFixed(3), amplitudeAt(b, 2).toFixed(3))];
      break;
    case 'clip-window':
      title = '只看两个发声窗口';
      context = '窗口不包含频率位置。';
      rows = [row('起声', firstMs(a) + ' ms', firstMs(b) + ' ms'), ...durationRows(a, b)];
      break;
    case 'written-spelling': {
      const { low, pairs } = contextInfo.interval;
      const letter = ({ name, staffIndex, midi }) => ({ name, staffIndex, midi });
      diagram = { kind: 'spelling', lower: letter(low), a: letter(pairs[0].upper), b: letter(pairs[1].upper) };
      title = '原谱：字母、记号和八度';
      context = '把原高度写谱记录和同一十二平均律合成计划的发声音高并列，不靠播放感受反推升降记号。';
      rows = [row('底音原谱', low.name, low.name), row('上音原谱', pairs[0].upper.name, pairs[1].upper.name),
        row('上音临时记号', pairs[0].upper.accidental || '无', pairs[1].upper.accidental || '无'),
        row('合成底音 MIDI', a.events[0].midi, b.events[0].midi), row('合成上音 MIDI', a.events[1].midi, b.events[1].midi)];
      break;
    }
    case 'sounding-pitches':
      title = '实音：MIDI 音高编号';
      context = '这张卡没有谱名字母或升降记号；同一个实音编号可用不同方式记写。';
      rows = [row('底音 MIDI', a.events[0].midi, b.events[0].midi), row('上音 MIDI', a.events[1].midi, b.events[1].midi)];
      break;
    default:
      return null;
  }
  return freeze({ id, title, context, rows, diagram });
}

const ownData = (record, key) => Object.hasOwn(Object.getOwnPropertyDescriptor(record, key) ?? {}, 'value');
function exact(record, keys) {
  return record !== null && typeof record === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(record)) &&
    Reflect.ownKeys(record).length === keys.length && keys.every(key => ownData(record, key));
}
const allowed = (options, value) => value === null || options.some(option => option.id === value);
const validDraft = (caseId, station, draft) => station !== null &&
  exact(draft, ['caseId', 'stationId', 'evidence', 'claim']) &&
  draft.caseId === caseId && draft.stationId === station.id &&
  allowed(station.evidenceOptions, draft.evidence) && allowed(station.claimOptions, draft.claim);

export function emptyDraft(caseId, stationId) {
  return pick(caseId, stationId) ? freeze({ caseId, stationId, evidence: null, claim: null }) : null;
}

export function update(caseId, stationId, draft, action) {
  const station = pick(caseId, stationId);
  if (!validDraft(caseId, station, draft) || !exact(action, ['type', 'value'])) return null;
  const options = action.type === 'claim' ? station.claimOptions : action.type === 'evidence' ? station.evidenceOptions : null;
  if (!options || !allowed(options, action.value)) return null;
  return freeze({ ...draft, [action.type]: action.value });
}

export function grade(caseId, stationId, draft) {
  if (!validDraft(caseId, pick(caseId, stationId), draft)) return null;
  const complete = draft.evidence !== null && draft.claim !== null;
  const evidence = draft.evidence === evidenceId[stationId];
  const claim = draft.claim === rounds[caseId].claims[stationId];
  return freeze({ complete, evidence, claim, passed: complete && evidence && claim });
}
