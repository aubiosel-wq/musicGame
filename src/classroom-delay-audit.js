/**
 * An evidence-sorting simulation, not a calendar, student database, or efficacy
 * estimator. "Delayed" is an authored relationship to a fictional lesson.
 */
export const DELAY_ROLES = Object.freeze([
  Object.freeze({ id: 'immediate', label: '当堂独立检查', description: '找本课结束时、同一音乐目标、未见平行题、答前无提示、可对回原学员的作答。' }),
  Object.freeze({ id: 'retention', label: '延后保留证据', description: '间隔后仍用同一教学情境和目标，换未见的平行题、答前无提示，并确认与原学员关联。' }),
  Object.freeze({ id: 'transfer', label: '新情境迁移证据', description: '找换到新音乐任务情境、仍需用同一技能的独立作答，且能对回原学员。' }),
]);

export const DELAY_CLAIMS = Object.freeze([
  Object.freeze({ id: 'growth', label: '证明进步和成因', description: '把三份记录当成同一分数尺度，并据此证明教学让学员进步。' }),
  Object.freeze({ id: 'bounded', label: '只报告三次所见', description: '分别报告当堂、延后平行题和新情境下的独立表现；不把它们当成可直接相减的分数或教学因果。' }),
  Object.freeze({ id: 'universal', label: '确认长期通用掌握', description: '把这次新情境表现推广为以后在所有音乐情境中都会独立做对。' }),
]);

// Keep the observable evidence separate from the criteria used to assess it.
// "Fresh" refers to this fictional learner, not the game player's replay history.
const CONDITIONS = Object.freeze({
  'now-new':          ['now', 'parallel', true, false, true],
  'later-new':        ['later', 'parallel', true, false, true],
  'later-transfer':   ['later', 'new-context', true, false, true],
  'later-cued':       ['later', 'parallel', true, true, true],
  'later-repeat':     ['later', 'parallel', false, false, true],
  'now-cued':         ['now', 'parallel', true, true, true],
  'later-unlinked':   ['later', 'parallel', true, false, false],
  'later-moved-target': ['later', 'other-target', true, false, true],
});

function matches(role, [when, setting, fresh, cued, linked]) {
  if (!fresh || cued || !linked) return false;
  if (role === 'immediate') return when === 'now' && setting === 'parallel';
  if (role === 'retention') return when === 'later' && setting === 'parallel';
  // This scenario's only new-context record is delayed; delay is not one
  // of the necessary criteria for transfer as a construct.
  return role === 'transfer' && setting === 'new-context';
}

const guide = {
  id: 'guide',
  title: '六八拍的主拍入口',
  target: '在 6/8 完整小节中定位两拍，各用三个八分单位；以小节起点为准把两次主拍指在第 1、4 格。',
  intro: '你是接手课后记录的音乐教师。课堂用一小节八分单位网格，学员 G 的教学记录已核对。沿三条档案轨道分别找出可报告的独立证据。',
  worked: '课堂已带做谱 A（八分格 1、2、3、4、5、6；下笔标在 1 与 4）。复测不能把这份带做过的谱当成未见平行题。',
  delay: '课程结束七天后（案卷时间）',
  learner: '学员 G',
  order: ['now-cued', 'later-moved-target', 'later-new', 'later-repeat', 'now-new', 'later-unlinked', 'later-transfer', 'later-cued'],
  evidence: {
    'now-new': ['同一种六格读谱任务；未见谱 B，有休止但仍是完整 6/8 小节，指出两次主拍。', '完整保留原作答：标在 1、4。'],
    'later-new': ['同一种六格读谱任务；未见谱 C，旋律和休止位置改变，仍指出完整小节的两次主拍。', '回访先交谱 C；未讲评前留存原答：标在 1、4。'],
    'later-transfer': ['交回谱 C 后、教师尚未反馈，另发没有在谱 A–F 用过的合奏接入卡。它有一个弱起；学员先划定弱起后的完整 6/8 小节，再标出该小节的两次主拍。', '保留排练标记：弱起不算第 1 格；第一完整小节标在 1、4。'],
    'later-cued': ['与未见谱 C 同类的平行材料；未见谱 D，要求指出两次主拍。', '保留原答：标在 1、4，但两处在作答前已经被点亮。'],
    'later-repeat': ['发回课堂上带做并讲评过的谱 A；版面不变，要求在完全相同的位置重标主拍。', '保留原答：标在 1、4。'],
    'now-cued': ['同一种六格读谱任务；未见谱 E，指出两次主拍。', '保留原答：标在 1、4，但答前教师已经拍过两次主拍。'],
    'later-unlinked': ['同一种六格读谱任务；未见谱 F，只要求指出两次主拍。', '留存匿名作答，标在 1、4；无法对回学员 G，也无法核对该作答者是否上过这节课。'],
    'later-moved-target': ['未见 6/8 短谱附抄写格；本票只要求圈出升记号，不要求找主拍。', '原答只圈记号，既未标主拍也未划分节拍。'],
  },
  prompt: {
    'now-cued': '作答前教师已拍出两次主拍，范例随后移开。',
    'later-cued': '作答前界面已在 1、4 两格亮起定位标记。',
  },
};

const transfer = {
  id: 'transfer',
  title: '终止式的排练交接',
  target: '在已给调性及根音位置和声的短乐句中，在本案给出的两种收尾备选中，依据 V 接到 I 还是 vi，分别辨认为到主和弦收住或转往 vi。本练习不按最后一个旋律音判分，不推广到所有乐句终止。',
  intro: '改用另一份虚构课堂卷宗。学员 H 学过两种给定和声走向。你须分开收录短谱作答和新排练情境中的判断；不能只挑正确的片段。',
  worked: '课堂已分析 C 大调谱 A 的 G 大三和弦 → C 大三和弦。这里不区分正格终止的细分类，也不从单个低音猜和声。',
  delay: '课程结束十四天后（案卷时间）',
  learner: '学员 H',
  order: ['later-transfer', 'later-unlinked', 'later-repeat', 'now-new', 'later-moved-target', 'later-cued', 'later-new', 'now-cued'],
  evidence: {
    'now-new': ['未见双谱对 B；按同一书面题式，给出 F 大调的 C→F 和 C→Dm 两组根音位置三和弦。', '保留全部原答：把 C→F 记为闭合；把 C→Dm 也记为闭合，第二条错。'],
    'later-new': ['未见双谱对 C；同一题式改成 G 大调 D→G 和 D→Em，要求分别指出闭合或转向。', '回访先交谱对 C；未讲评前留存全部原答：D→G 为闭合（V→I），D→Em 为转向（V→vi）。'],
    'later-transfer': ['交回谱对 C 后、教师尚未反馈，另发未见的排练交接图，不是书面配对题。两张候选收尾卡给出降 B 大调 F→B♭ 与 F→Gm；排练提示明确要求为「在主和弦收住」和「转到 vi 继续」各交一张卡，并写和声理由。', '保留排练决策：把 F→B♭ 交给收住角色，把 F→Gm 交给继续角色；分别写出 V→I、V→vi。'],
    'later-cued': ['未见双谱对 D；按原书面题式判断 D 大调 A→D 和 A→Bm。', '保留全部原答：闭合、转向均正确，但答前两行分别已有终止标签。'],
    'later-repeat': ['原样发回课堂已经逐行分析的 C 大调谱 A，仍是 G→C。', '保留原答：表示闭合并写 V→I。'],
    'now-cued': ['未见双谱对 E；按原书面题式判断 A 大调 E→A 和 E→F♯m。', '保留全部原答：闭合、转向均正确，但答前教师已经逐行口述了类别。'],
    'later-unlinked': ['未见双谱对 F；按原书面题式判断 E 大调 B→E 和 B→C♯m。', '保留匿名原答：分类均正确；不能对回 H，也不知它是否来自上过该课的学员。'],
    'later-moved-target': ['未见的大调收尾短谱；这一页只要求找到渐强与渐弱记号，未要求判断走向。', '保留力度标注，无 I / vi 或收尾决策。'],
  },
  prompt: {
    'now-cued': '答前已逐行口述闭合／转向类别；随后收走提示。',
    'later-cued': '作答前两行分别已贴有闭合与转向标签。',
  },
};

function makeCase(spec) {
  const tickets = spec.order.map((id, index) => {
    const [when, , , , linked] = CONDITIONS[id];
    const [task, evidence] = spec.evidence[id];
    return Object.freeze({
      id,
      title: `档案 ${String(index + 1).padStart(2, '0')}`,
      when: when === 'now' ? '本课结束当堂（案卷时间）' : spec.delay,
      task,
      cues: spec.prompt[id] ?? '答前没有示范、标签、打拍或已标答案；题面要求与谱面仍可见。',
      record: linked ? `${spec.learner}（与原课堂记录对应）。${evidence}` : evidence,
    });
  });
  const passing = Object.fromEntries(DELAY_ROLES.map(({ id }) => [id, tickets.find((ticket) => matches(id, CONDITIONS[ticket.id])).id]));
  return Object.freeze({
    id: spec.id,
    title: spec.title,
    target: spec.target,
    intro: spec.intro,
    worked: spec.worked,
    tickets: Object.freeze(tickets),
    passing: Object.freeze({ ...passing, claim: 'bounded' }),
  });
}

export const DELAY_CASES = Object.freeze({ guide: makeCase(guide), transfer: makeCase(transfer) });

export function emptyDelayDraft() {
  return { immediate: null, retention: null, transfer: null, claim: null };
}

const success = {
  immediate: '同一学员，当堂用未见的平行谱、答前无提示；保留原答，不要求全对才入档。',
  retention: '同一学员，延后做同目标、同类情境的未见平行题，答前无提示。证据只及该题。',
  transfer: '同一学员，在新的音乐任务中独立使用同一技能。这个作答应另记，不替代同类平行复测。',
  claim: '三份证据分别呈报。题本和情境不同，不据此比较分数、推断教学因果或承诺以后都能做对。',
};

function roleFeedback(role, condition, passed) {
  if (!condition) return '先为这条轨道选一份本案档案。';
  if (passed) return success[role];
  const [when, setting, fresh, cued, linked] = condition;
  if (!linked) return '这份匿名答卷不能对回原课堂的学员与先前教学。它可以记录匿名表现，不能为本案学员入档。';
  if (setting === 'other-target') return '时间对不等于目标相同。作答没有留下本案所需音乐判断。';
  if (!fresh) return '这份作答来自课堂上做过的原题，可记录重复原题的表现，不能作为本案未见平行题或新情境证据。';
  if (cued) return '题目虽然新，答前却已经提示了关键判断；记录不支持独立表现。';
  if (setting === 'new-context') return '这份记录有新情境下的独立表现，但不能替代同类平行检查。';
  if (role === 'transfer') return '这是同一类练习换题，仍不是把技能用于新的音乐任务。';
  return when === 'now' ? '这份是当堂记录，不是延后证据。' : '这份作答发生在课程之后，不是当堂记录。';
}

const claimFeedback = {
  bounded: success.claim,
  growth: '同一目标不等于同一分数尺度。比较需额外的可比性证据；因果还需另外设计。',
  universal: '一次新情境作答不是所有音乐场景或持续掌握的凭证。',
};

export function gradeDelayDraft(caseId, draft) {
  const item = typeof caseId === 'string' && Object.hasOwn(DELAY_CASES, caseId) ? DELAY_CASES[caseId] : null;
  const checks = {};
  const feedback = {};
  let complete = Boolean(item);
  for (const { id } of DELAY_ROLES) {
    const selection = draft?.[id];
    const condition = typeof selection === 'string' && item?.tickets.some((ticket) => ticket.id === selection)
      ? CONDITIONS[selection] : null;
    complete = complete && Boolean(condition);
    checks[id] = condition ? matches(id, condition) : false;
    feedback[id] = roleFeedback(id, condition, checks[id]);
  }
  const claim = draft?.claim;
  const claimValid = Boolean(item) && typeof claim === 'string' && DELAY_CLAIMS.some(({ id }) => id === claim);
  complete = complete && claimValid;
  checks.claim = claimValid && claim === 'bounded';
  feedback.claim = claimValid ? claimFeedback[claim] : '先选择一个能由这些记录支持的结论。';
  return { passed: complete && Object.values(checks).every(Boolean), complete, checks, feedback };
}
