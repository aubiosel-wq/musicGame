// S07 annex: project-authored classroom records, not measured student outcomes.
// "Independent" excludes a cue to the assessed response, not access supports.
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

export const FADE_SOURCES = freeze([
  {
    label: 'Berklee · ME-311',
    url: 'https://college.berklee.edu/secondary-classroom-methods',
    note: '课程包含音乐课堂的教案设计、实施和评估。本游戏案例并非该校作业。',
  },
  {
    label: 'EEF · 元认知与自我调节学习',
    url: 'https://educationendowmentfoundation.org.uk/education-evidence/guidance-reports/metacognition',
    note: '第二版指南及配套工具讨论如何用示范和提示搭建支架，逐步让学习者独立运用策略。',
  },
]);

export const FADE_STATIONS = freeze([
  { id: 'observe', label: '观察台', prompt: '哪份首轮记录适合作为判断独立迁移的证据？' },
  { id: 'test', label: '复测台', prompt: '下一次怎样安排，才能复查同一个音乐目标？' },
  { id: 'scope', label: '结论台', prompt: '哪条结论最符合已有记录的证据范围？' },
]);
const STATIONS = FADE_STATIONS.map(x => x.id);
const [OBSERVE, TEST, SCOPE] = STATIONS;
const SAME = 'same-skill', OTHER = 'other-skill';
const REUSED = 'reused', FRESH = 'fresh';
const ACCESS_KEPT = 'access-kept', ACCESS_REMOVED = 'access-removed';
const NONE = 'none', IN_ADVANCE = 'in-advance';
const AFTER_RECORD = 'after-record';
const SAMPLE = 'one-sample', ALL = 'overall', COACHED = 'coached';
const SHOWN = 'shown', NOT_SHOWN = 'not-shown';

const record = (id, label, detail, material, target, cue, expected, actual, feedback) =>
  ({ id, label, detail, material, target, cue, expected, actual, feedback });
const plan = (id, label, detail, material, target, cue, access, feedback) =>
  ({ id, label, detail, material, target, cue, access, feedback });
const conclusion = (id, label, detail, extent, finding, feedback) =>
  ({ id, label, detail, extent, finding, feedback });

const AUTHOR = freeze({
  guide: {
    id: 'guide',
    label: '引导 · 同音延续与再起',
    brief: '目标：在两处同音接缝分别读出延续和重起。两处都正确才满足本题目标。教学时用手指划过延音、点出重起；观察时，各份记录都保留同样的放大乐谱；每份记录注明是否给了该手势，此外没有直接指示答案的提示。只用本页的虚构记录判断。',
    prompts: {
      observe: '四份记录都恰好做对两处，哪份真正测试了在新谱上独立分辨延续和重起？',
      test: '下次用哪份计划，复查新谱的两种同音接缝，同时保持原有读谱条件？',
      scope: '四份观察记录中，哪条结论既不漏掉这次表现，也不比它多说？',
    },
    options: {
      observe: [
        record('o1', '记录 A · 练过的谱', '练过的甲谱；教师未指拍。标记依次为「延续、重起」，两处都符合谱面。',
          REUSED, SAME, NONE, ['carry', 'attack'], ['carry', 'attack'],
          '撤去手势后，原谱的两处都对。这是熟悉材料上的独立表现，不是换谱证据。'),
        record('o2', '记录 B · 另一张谱', '未练过的乙谱；教师在作答前划出延续、点出重起。标记「重起、延续」，两处都符合谱面。',
          FRESH, SAME, IN_ADVANCE, ['attack', 'carry'], ['attack', 'carry'],
          '这是新谱和原目标，但教师先给了两处接缝的答案。它能说明有提示时的表现。'),
        record('o3', '记录 C · 另一张谱', '未练过的丙谱；教师未指拍。标记「重起、延续」，两处都符合谱面。',
          FRESH, SAME, NONE, ['attack', 'carry'], ['attack', 'carry'],
          '这里换了谱，仍考两种同音接缝，且没有作答提示；这次两处都读对。'),
        record('o4', '记录 D · 另一张谱', '未练过的丁谱；教师未提示。另一项目标要求指出两个休止符，两处都标对。',
          FRESH, OTHER, NONE, ['rest', 'rest'], ['rest', 'rest'],
          '独立指出休止符是有效的另一项观察，不能替代延续与重起的观察。'),
      ],
      test: [
        plan('t1', '方案 A · 同谱复查', '复查甲谱的两处同音接缝，保留放大乐谱；不提示接缝。',
          REUSED, SAME, NONE, ACCESS_KEPT, '这能复查熟悉谱面，不能增加一份换谱证据。'),
        plan('t2', '方案 B · 换谱复查', '给一张难度相近的新谱，仍含两种接缝，保留放大乐谱；先记下首次作答，再反馈。',
          FRESH, SAME, AFTER_RECORD, ACCESS_KEPT, '新谱保留原目标及读谱条件。先记首答，再帮助，不会把提示后的表现混进记录。'),
        plan('t3', '方案 C · 换谱复查', '给一张难度相近的新谱，保留放大乐谱；教师在首次作答前仍划出、点出接缝。',
          FRESH, SAME, IN_ADVANCE, ACCESS_KEPT, '首次作答前已经提示接缝，测到的会是提示下表现。'),
        plan('t4', '方案 D · 换谱复查', '给一张难度相近的新谱，保留放大乐谱；先独立找拍号和休止符，再反馈。',
          FRESH, OTHER, AFTER_RECORD, ACCESS_KEPT, '新任务可以另外用，但不要求辨认原来的两种同音接缝。'),
      ],
      scope: [
        conclusion('s1', '结论 A · 归档语句', '新谱结果证明，以后撤掉所有支持也能在任何视奏中分清接缝。',
          ALL, SHOWN, '一次小范围的成功不保证后续视奏；读谱需要的支持也不等于答案提示。'),
        conclusion('s2', '结论 B · 归档语句', '这些档案只证明了有接缝提示时能做对，不能记录独立表现。',
          COACHED, SHOWN, '有一份同目标的新谱观察没有接缝提示；只报告有提示的档案会漏记它。'),
        conclusion('s3', '结论 C · 归档语句', '这次换谱在无提示时尚未显示能分清两种接缝；需另测。',
          SAMPLE, NOT_SHOWN, '匹配目标的新谱记录在无提示下两处都对；不能把这次达标写成未达标。'),
        conclusion('s4', '结论 D · 归档语句', '在这次无接缝提示的新谱上，两处都做对；仍需复查能否稳定做到。',
          SAMPLE, SHOWN, '只确认这一次、这两处，不推断稳定掌握或教学有效性。'),
      ],
    },
  },
  transfer: {
    id: 'transfer',
    label: '迁移 · 休止之后再入',
    brief: '目标：维持相同速度，读准两个休止后的入点。两个入点都对才满足本题目标。教学时用进入手势；观察时各份记录使用同样的放大乐谱和无重音连续拍点，拍点不指示哪一拍再入；除记录注明的进入手势外，没有其他答案提示。只用本页的虚构记录判断。',
    prompts: {
      observe: '不要挑分数最高的档案。哪份记录最直接检验了在新谱上、不看进入手势时，是否能找准两个入点？',
      test: '下次怎样复查休止后的两个入点，同时保留读谱和计拍条件？',
      scope: '如何记录这次无进入手势的表现，又不把一次结果写成长期判断？',
    },
    options: {
      observe: [
        record('o1', '记录 A · 另一张谱', '未练过的戊谱；教师给两个进入手势。两处预期依次在第 2、4 拍再入，实做也是第 2、4 拍。',
          FRESH, SAME, IN_ADVANCE, [2, 4], [2, 4],
          '两个点都对，但有进入手势。它不能覆盖无提示条件下的失误。'),
        record('o2', '记录 B · 另一张谱', '未练过的己谱；无进入手势。两处预期依次在第 2、4 拍再入，实做第 2、3 拍。',
          FRESH, SAME, NONE, [2, 4], [2, 3],
          '换谱、同目标、无进入手势，所以这份最直接。第一处做对，第二处早一拍；本次没有满足两处都对的标准。'),
        record('o3', '记录 C · 练过的谱', '练过的庚谱；无进入手势。两处预期依次在第 3、2 拍再入，实做也是第 3、2 拍。',
          REUSED, SAME, NONE, [3, 2], [3, 2],
          '原谱上两处都对，不过该谱练过；不能用它抵消新谱上的失误。'),
        record('o4', '记录 D · 另一张谱', '未练过的辛谱；无进入手势。另一项目标要求辨认末两音的走向，两个标记都符合谱面。',
          FRESH, OTHER, NONE, ['down', 'up'], ['down', 'up'],
          '它测的是音高走向，不测休止后的时间位置。'),
      ],
      test: [
        plan('t1', '方案 A · 换谱复查', '给相近的新谱，保持放大乐谱；让连续拍点在两个正确入点上加重音。',
          FRESH, SAME, IN_ADVANCE, ACCESS_KEPT, '只在正确入点加重音，等于换一种方式提示答案。保留通用拍点不等于标记正确拍。'),
        plan('t2', '方案 B · 原谱复查', '用己谱重做，保留放大乐谱和无重音拍点，无进入手势；记录两个入点。',
          REUSED, SAME, NONE, ACCESS_KEPT, '作答条件合适，但谱已经见过，不能再作为另一张新谱上的记录。'),
        plan('t3', '方案 C · 换谱复查', '给相近的新谱，保持无重音拍点；同时取消放大乐谱，不给进入手势。',
          FRESH, SAME, NONE, ACCESS_REMOVED, '取消放大改变了与目标无关的读谱条件；本轮要区别的是进入手势，不是能否读小字谱。'),
        plan('t4', '方案 D · 换谱复查', '给相近的新谱，保留放大乐谱和无重音拍点；不给进入手势，先记两处实际入点，再反馈。',
          FRESH, SAME, AFTER_RECORD, ACCESS_KEPT, '保留原任务和读谱、计拍条件，只不提供入点答案。首先记录实际入点，再就早入反馈。'),
      ],
      scope: [
        conclusion('s1', '结论 A · 归档语句', '这次无进入手势的新谱有一处早了一拍，尚未显示两个入点都能独立找准；需要复查。',
          SAMPLE, NOT_SHOWN, '这一次完成了第一处，却未达两处都对的目标；结果不说明以后一直做不到。'),
        conclusion('s2', '结论 B · 归档语句', '新谱有一处早进，说明一般节奏能力不足，之后也不能撤提示。',
          ALL, NOT_SHOWN, '一处早入不是整体能力或以后表现的证明；下一次要在可比材料上复查。'),
        conclusion('s3', '结论 C · 归档语句', '有手势的新谱上两处都对，因而这一次无提示的新谱也已验证达标。',
          COACHED, SHOWN, '不同支持条件下的结果不能互换，不能把有手势的成绩记到无手势条件。'),
        conclusion('s4', '结论 D · 归档语句', '这次无手势的新谱有一处找准，已经满足两个入点的独立标准。',
          SAMPLE, SHOWN, '一处找准是部分证据；该任务明确要求两处都对。'),
      ],
    },
  },
});

// The view can display records but only grade against the internal target and conditions.
export const FADE_CASES = freeze(Object.fromEntries(Object.entries(AUTHOR).map(([id, c]) => {
  const options = Object.fromEntries(STATIONS.map(station => [station,
    c.options[station].map(({ id, label, detail }) => ({ id, label, detail })),
  ]));
  return [id, { id, label: c.label, brief: c.brief, prompts: c.prompts, options }];
})));

export const createFadeDraft = () => Object.freeze(Object.fromEntries(STATIONS.map(id => [id, null])));
const subject = id => typeof id === 'string' && Object.hasOwn(AUTHOR, id) ? AUTHOR[id] : null;
const choiceIn = (c, station, id) => c?.options[station].find(x => x.id === id) ?? null;

function readDraft(c, draft) {
  if (!c || !draft || typeof draft !== 'object' || ![null, Object.prototype].includes(Object.getPrototypeOf(draft))) {
    return null;
  }
  const desc = Object.getOwnPropertyDescriptors(draft);
  if (Reflect.ownKeys(desc).length !== STATIONS.length || STATIONS.some(station => {
    if (!Object.hasOwn(desc, station) || !Object.hasOwn(desc[station], 'value')) return true;
    const id = desc[station].value;
    return id !== null && !choiceIn(c, station, id);
  })) return null;
  return Object.fromEntries(STATIONS.map(station => [station, desc[station].value]));
}

export function writeFadeDraft(caseId, draft, stationId, optionId) {
  const c = subject(caseId);
  if (!c || !STATIONS.includes(stationId) || (optionId !== null && !choiceIn(c, stationId, optionId))) return draft;
  const current = readDraft(c, draft);
  if (!current || current[stationId] === optionId) return draft;
  return Object.freeze({ ...current, [stationId]: optionId });
}

const independentTransferRecord = x => x.material === FRESH && x.target === SAME && x.cue === NONE;
const checksBoth = x => x.expected.length === 2 && x.actual.length === 2 &&
  x.expected.every((value, idx) => value === x.actual[idx]);
const appropriateRetest = x => x.material === FRESH && x.target === SAME &&
  x.access === ACCESS_KEPT && (x.cue === NONE || x.cue === AFTER_RECORD);

export function gradeFadeDraft(caseId, draft) {
  const c = subject(caseId), current = readDraft(c, draft);
  const selected = Object.fromEntries(STATIONS.map(station => [station,
    current ? choiceIn(c, station, current[station]) : null,
  ]));
  const evidence = c?.options.observe.filter(independentTransferRecord) ?? [];
  const finding = evidence.length !== 1 ? null : checksBoth(evidence[0]) ? SHOWN : NOT_SHOWN;
  const criteria = {
    [OBSERVE]: selected[OBSERVE] ? independentTransferRecord(selected[OBSERVE]) : null,
    [TEST]: selected[TEST] ? appropriateRetest(selected[TEST]) : null,
    [SCOPE]: selected[SCOPE] ? selected[SCOPE].extent === SAMPLE && selected[SCOPE].finding === finding : null,
  };
  const complete = STATIONS.every(station => selected[station] !== null);
  return freeze({
    complete,
    passed: complete && STATIONS.every(station => criteria[station] === true),
    criteria,
    feedback: Object.fromEntries(STATIONS.map(station => [station, complete ? selected[station].feedback : null])),
  });
}
