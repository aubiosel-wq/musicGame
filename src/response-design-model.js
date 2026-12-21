// Original fixed classroom examples. The assessment is creation/notation of a
// temporal relation, not a live tapping test and not an accessibility audit.
const MODE_DEFINITIONS = [
  {
    id: 'pads',
    label: '大按钮逐格编辑',
    detail: '可逐格点按，不拖拽、不计时；印有时间格与文字，用自己的答案。',
    largeTouch: true, keyboard: false, silent: true, untimed: true, authored: true,
  },
  {
    id: 'keys',
    label: '原生键盘逐格编辑',
    detail: '用键盘逐格写入，时间格与文字无需声音；不设作答倒计时。',
    largeTouch: false, keyboard: true, silent: true, untimed: true, authored: true,
  },
  {
    id: 'dual',
    label: '双入口逐格编辑',
    detail: '大按钮和原生键盘都可以，不拖拽；保留无声材料与独立写入。',
    largeTouch: true, keyboard: true, silent: true, untimed: true, authored: true,
  },
  {
    id: 'timed',
    label: '随音频限时击键',
    detail: '听到声音后必须在实时窗口应答；虽可用大按钮或键盘，但会把速度计入结果。',
    largeTouch: true, keyboard: true, silent: false, untimed: false, authored: true,
  },
  {
    id: 'auto',
    label: '资料台代写',
    detail: '用按钮或键盘可立即交卷，静音也可；系统直接填正确答案，不由学习者写。',
    largeTouch: true, keyboard: true, silent: true, untimed: true, authored: false,
  },
];

export const RESPONSE_DESIGN_MODES = Object.freeze(MODE_DEFINITIONS.map(mode => Object.freeze(mode)));
const modeById = new Map(RESPONSE_DESIGN_MODES.map(mode => [mode.id, mode]));
export const RESPONSE_DESIGN_CELL_OPTIONS = Object.freeze(['attack', 'hold', 'rest']);

const station = (id, label, need, ...requires) => Object.freeze({
  id, label, need, requires: Object.freeze(['untimed', ...requires]),
});

function defineCase({id, title, goal, stations, stepMs, midi, score}) {
  return Object.freeze({
    id, title, goal,
    stations: Object.freeze(stations),
    stepMs, midi,
    score: Object.freeze(score),
  });
}

export const RESPONSE_DESIGN_CASES = Object.freeze({
  guide: defineCase({
    id: 'guide',
    title: '四格：写出两次起音与收音',
    goal: '设计可以慢慢作答的入口，保留给定两次起音和各自持时；不把答题动作的速度当成节奏成绩。',
    stations: [
      station('touch', '点按席', '只能用大按钮独立点按，不可拖放或追实时节拍。', 'largeTouch'),
      station('keyboard', '键盘席', '没有指针，必须用原生键盘逐格作答，不能依赖速度。', 'keyboard'),
    ],
    stepMs: 250,
    midi: 60,
    score: ['attack', 'rest', 'attack', 'hold'],
  }),
  transfer: defineCase({
    id: 'transfer',
    title: '八格：占格相同不代表同音延续',
    goal: '提交可以无声阅读的作答格式，写对同音的持续与重新起音；仅仅圈对发声格数不够。',
    stations: [
      station('silent', '无声资料席', '设备不能播放声音；需从文字或时间格取得材料，并自主编辑。', 'silent'),
      station('keyboard', '键盘席', '不使用触摸、拖动或限时击键；需用原生键盘完成。', 'keyboard'),
    ],
    stepMs: 180,
    midi: 67,
    score: ['attack', 'hold', 'rest', 'attack', 'hold', 'hold', 'rest', 'rest'],
  }),
});

function findCase(caseId) {
  return typeof caseId === 'string' && Object.hasOwn(RESPONSE_DESIGN_CASES, caseId)
    ? RESPONSE_DESIGN_CASES[caseId]
    : null;
}
function getCase(caseId) {
  const item = findCase(caseId);
  if (!item) throw new RangeError('Unknown response design case');
  return item;
}
function matchesGrid(item, steps) {
  return Array.isArray(steps) && steps.length === item.score.length &&
    item.score.every((_, index) => steps[index] === null || RESPONSE_DESIGN_CELL_OPTIONS.includes(steps[index]));
}

export function createResponseDesignDraft(caseId) {
  return {routes: [null, null], steps: Array(getCase(caseId).score.length).fill(null)};
}

export function gradeResponseDesign(caseId, draft) {
  const item = findCase(caseId);
  const ids = Array.isArray(draft?.routes) && draft.routes.length === 2 ? draft.routes : [];
  const choices = [0, 1].map(index => modeById.get(ids[index]));
  const access = choices.map((mode, index) => Boolean(item && mode &&
    item.stations[index].requires.every(requirement => mode[requirement] === true)));
  const authorship = choices.map(mode => Boolean(item && mode?.authored));
  const routes = access.map((fits, index) => fits && authorship[index]);
  const rhythm = Boolean(item && matchesGrid(item, draft?.steps) &&
    item.score.every((cell, index) => draft.steps[index] === cell));
  return {access, authorship, routes, rhythm, passed: routes.every(Boolean) && rhythm};
}

// Intervals are half-open. Fixed cells not written yet make no sound. An
// isolated hold never synthesizes an onset, and each explicit attack resets
// phase, even when it is adjacent to the previous attack at the same pitch.
export function getResponseDesignEvents(caseId, steps) {
  const item = getCase(caseId);
  if (!matchesGrid(item, steps)) throw new TypeError('Invalid response design step grid');
  const events = [];
  let open = null;
  for (let index = 0; index <= steps.length; index++) {
    const cell = steps[index];
    if (cell === 'hold') continue;
    if (open !== null) {
      events.push({
        onsetMs: open * item.stepMs, durationMs: (index - open) * item.stepMs,
        midi: item.midi, gain: .18,
      });
      open = null;
    }
    if (cell === 'attack') open = index;
  }
  return events;
}

export function renderResponseDesign(context, caseId, steps) {
  const item = getCase(caseId);
  const events = getResponseDesignEvents(caseId, steps);
  const rate = context.sampleRate;
  const frame = milliseconds => Math.round(rate * milliseconds / 1000);
  const buffer = context.createBuffer(1, frame(item.stepMs * steps.length), rate);
  const pcm = buffer.getChannelData(0);
  const attack = Math.max(1, frame(8));
  const release = Math.max(1, frame(16));
  for (const {onsetMs, durationMs, midi, gain} of events) {
    const start = frame(onsetMs);
    const count = frame(onsetMs + durationMs) - start;
    const omega = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / rate;
    for (let sample = 0; sample < count; sample++) {
      const envelope = Math.min(1, sample / attack, (count - 1 - sample) / release);
      pcm[start + sample] = Math.sin(omega * sample) * gain * envelope;
    }
  }
  return buffer;
}
