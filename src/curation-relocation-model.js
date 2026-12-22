// S08 curatorial simulation, not an inspection, booking or compliance decision.
// Every room, failure, need, deadline and notice is project-authored.
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

export const RELOCATION_STATIONS = freeze([
  { id: 'route', label: '替场入口', prompt: '哪条接待路线能履行原来承诺？' },
  { id: 'setup', label: '支持准备', prompt: '在实际到达和开场时，所需的支持能用吗？' },
  { id: 'bulletin', label: '观众公告', prompt: '观众应该知道哪些已确认的信息？' },
]);
export const RELOCATION_SOURCES = freeze([
  {
    label: 'NEA · 文化活动可及性规划指南',
    url: 'https://www.arts.gov/accessibility-planning-and-resource-guide-cultural-administrators',
    note: '参考其中把观众可及性纳入文化活动规划的做法，不在此判定法律合规。',
  },
  {
    label: 'Torbay Council · 包容性活动规划',
    url: 'https://www.torbay.gov.uk/council/policies/corporate/inclusion/planning-inclusive-events/',
    note: '参考其中对场地入口、观众到场信息、可及安排更新和未确认事项的提醒。两份案件的时间窗口为本项目自设。',
  },
]);
const STATIONS = RELOCATION_STATIONS.map(({id}) => id);
const [ROUTE, SETUP, BULLETIN] = STATIONS;
const STEP_FREE = 'step-free', LIVE = 'live-captions', LARGE_PRINT = 'large-print';
const SHARED_LIFT = 'common-lift', SHARED_UPLINK = 'common-uplink', ROOM_LOCAL = 'local-caption-link';
const SIGNAGE = 'entrance-display', ORIGINAL_PAGE = 'original-information-page';
const HOLD = 'hold', RELOCATE = 'relocate';
const time = (hour, minute) => hour * 60 + minute;
const clock = minute => [Math.floor(minute / 60), minute % 60].map(x => String(x).padStart(2, '0')).join(':');

function route(id, label, short, detail, room, entrance, doors, show, dependencies = []) {
  return { id, label, short, detail, room, entrance, doors, show, decision: RELOCATE, stepFree: true, dependencies };
}
function holdRoute(detail) {
  return { id: 'r4', label: '暂缓 · 不引导观众换厅', short: '暂缓', detail, decision: HOLD };
}
function setup(id, label, short, detail, roomRecords) {
  return { id, label, short, detail, roomRecords, decision: RELOCATE };
}
function readiness(feature, ready, dependencies = []) { return { feature, ready, dependencies, confirmed: true }; }
const captions = (ready, dependencies) => readiness(LIVE, ready, dependencies);
const printed = ready => readiness(LARGE_PRINT, ready);
function holdSetup(at) {
  return {
    id: 's4', label: '待核清单 · 不发开演确认', short: '待核', decision: HOLD, reviewAt: at,
    checks: [STEP_FREE, LIVE, LARGE_PRINT],
    detail: '保留原支持承诺，不引导转场。复查无台阶入口、签到可领的大字导览和开场实时字幕。未一起确认前不发开演消息。',
  };
}
function bulletin(id, label, short, detail, room, entrance, doors, show, claims, overrides = {}) {
  return {
    id, label, short, detail, room, entrance, doors, show, claims, decision: RELOCATE,
    channels: [ORIGINAL_PAGE, SIGNAGE], ...overrides,
  };
}
function holdBulletin(detail, show, reviewAt) {
  return {
    id: 'b4', label: '状态公告 · 等下一次确认', short: '等更新', detail, show, reviewAt,
    decision: HOLD, noTravel: true, claims: [], channels: [ORIGINAL_PAGE, SIGNAGE],
  };
}
const originalClaims = [STEP_FREE, LARGE_PRINT, LIVE];
const AUTHOR = freeze({
  guide: {
    id: 'guide',
    label: '引导 · 午后室内乐的替厅',
    brief: '原演奏厅的共用客梯和字幕上行链路故障。观众已获承诺：走无台阶入口，签到就能领大字导览，讲解开场即有实时字幕。可更换到 14:30 或 14:45 的已备场次；如有满足承诺的替场，就安排其中一条。公告同时更新原活动页和入口屏。',
    prompts: {
      route: '哪间厅能绕开坏掉的入口，并配出已确认的原有支持？',
      setup: '选择与这间厅和两道截止时间相符的配置：签到发导览，开场有实时字幕。',
      bulletin: '在原活动页和入口屏上发哪条草稿，才能指向真正选定的地点和时间？',
    },
    failed: [SHARED_LIFT, SHARED_UPLINK],
    promises: originalClaims,
    originalShow: time(14, 30), reviewAt: time(14, 15),
    options: {
      route: [
        route('r1', '北厅 · 北侧坡道', '北厅', '北侧坡道可走，不依赖共用客梯。北厅 14:20 签到，14:30 开场。', 'north', 'north-ramp', time(14, 20), time(14, 30)),
        route('r2', '东厅 · 东门平层入口', '东厅', '东门平层入口可走，不依赖共用客梯。东厅 14:35 签到，14:45 开场。', 'east', 'east-level', time(14, 35), time(14, 45)),
        route('r3', '楼上小厅 · 共用客梯', '楼上厅', '换了门牌，仍要走已停运的同一部共用客梯。小厅原计划 14:20 签到、14:30 开场。', 'upper', 'shared-lift', time(14, 20), time(14, 30), [SHARED_LIFT]),
        holdRoute('暂停原场次，先不发替厅引导；看看已备替厅是否都无法履行原承诺。'),
      ],
      setup: [
        setup('s1', '沿用远端字幕上行', '远端', '两厅的纸本都可及时备好。字幕设备在北厅、东厅均能提前接好，但都仍用已故障的字幕上行链路。', {
          north: [printed(time(14, 18)), captions(time(14, 25), [SHARED_UPLINK])],
          east: [printed(time(14, 33)), captions(time(14, 40), [SHARED_UPLINK])],
        }),
        setup('s2', '便携电池屏 · 本地实时键入', '便携', '只与北厅或楼上小厅的独立输入台配套。大字导览 14:18 到相应签到台，字幕员在本地键入，电池屏 14:25 联调确认。不用原字幕上行链路。', {
          north: [printed(time(14, 18)), captions(time(14, 25), [ROOM_LOCAL])],
          upper: [printed(time(14, 18)), captions(time(14, 25), [ROOM_LOCAL])],
        }),
        setup('s3', '东厅独立显示 · 本地实时键入', '东厅屏', '只供东厅。大字导览 14:33 到签到台，14:42 完成本地键入和厅内显示联调。不用原字幕上行链路。', {
          east: [printed(time(14, 33)), captions(time(14, 42), [ROOM_LOCAL])],
        }),
        setup('s4', '仅印好大字讲解提纲', '仅纸本', '北厅、东厅可以在签到前发大字提纲和导览。提纲不随现场讲解变化，没有实时字幕。', {
          north: [printed(time(14, 18))], east: [printed(time(14, 33))],
        }),
      ],
      bulletin: [
        bulletin('b1', '北厅公告 · 14:30 开场', '北厅讯', '原活动页和入口屏：移至北厅，请走北侧无台阶坡道。14:20 签到，现场可领大字导览；14:30 开场，讲解配实时字幕。', 'north', 'north-ramp', time(14, 20), time(14, 30), originalClaims),
        bulletin('b2', '东厅公告 · 14:45 开场', '东厅讯', '原活动页和入口屏：移至东厅，请走东门平层入口。14:35 签到，现场可领大字导览；14:45 开场，讲解配实时字幕。', 'east', 'east-level', time(14, 35), time(14, 45), originalClaims),
        bulletin('b3', '楼上厅公告 · 14:30 开场', '楼上讯', '原活动页和入口屏：移至楼上小厅，照常使用共用客梯，所有支持已确认。14:20 签到，14:30 开场。', 'upper', 'shared-lift', time(14, 20), time(14, 30), originalClaims, { allClear: true }),
        holdBulletin('原活动页和入口屏：14:30 的场次暂缓，请勿转场。下一次核查消息在 14:15 发布；不承诺原场照常。', time(14, 30), time(14, 15)),
      ],
    },
  },
  transfer: {
    id: 'transfer',
    label: '换任务 · 晚场新作导聆',
    brief: '原厅的共用客梯和字幕上行仍停用。晚场只有一个 19:00 开场时段；观众已按 18:40 签到、无台阶到达、签到即领大字导览及开场有实时字幕来安排。两厅用于本次导聆的大字导览各自只有下列一批，不能提前补印或从旧厅取用。不能拿开演前才到的导览补签到的承诺。若没有同时满足的替场，不发照常消息；18:50 仍在原活动页和入口屏通报状态，不承诺恢复时间。',
    prompts: {
      route: '替厅入口开着，是否已经足够发布照常？',
      setup: '检查纸本和字幕的两道截止线；如果没有替厅能同时达标，记录待核安排。',
      bulletin: '在原活动页和入口屏上，明确观众现在该做什么，何时再看消息。',
    },
    failed: [SHARED_LIFT, SHARED_UPLINK],
    promises: originalClaims,
    originalShow: time(19, 0), reviewAt: time(18, 50),
    options: {
      route: [
        route('r1', '西厅 · 西门平层入口', '西厅', '西门平层入口可走；18:40 签到，19:00 开场。核查西厅自己的导览与实时字幕配置。', 'west', 'west-level', time(18, 40), time(19, 0)),
        route('r2', '南厅 · 南侧坡道', '南厅', '南侧坡道可走；18:40 签到，19:00 开场。核查南厅自己的导览与实时字幕配置。', 'south', 'south-ramp', time(18, 40), time(19, 0)),
        route('r3', '楼上小厅 · 共用客梯', '楼上厅', '18:40 签到，19:00 开场；仍需使用停运的同一部共用客梯。', 'upper', 'shared-lift', time(18, 40), time(19, 0), [SHARED_LIFT]),
        holdRoute('暂停 19:00 这场，不引导观众换厅；把恢复条件交给支持准备台复核。'),
      ],
      setup: [
        setup('s1', '西厅 · 沿用远端字幕', '西厅远端', '西厅唯一的大字导览 18:46 到；18:53 接好远端字幕设备，但仍使用已故障的字幕上行链路。', {
          west: [printed(time(18, 46)), captions(time(18, 53), [SHARED_UPLINK])],
        }),
        setup('s2', '西厅 · 本地字幕，补送纸本', '西厅本地', '西厅 18:55 完成本地实时字幕联调，不用原上行链路。与这套配置同时到位的大字导览 18:46 才到签到台。', {
          west: [printed(time(18, 46)), captions(time(18, 55), [ROOM_LOCAL])],
        }),
        setup('s3', '南厅 · 本地字幕、晚到纸本', '南厅本地', '南厅 18:58 完成独立实时字幕联调，大字导览 18:45 才到签到台。', {
          south: [printed(time(18, 45)), captions(time(18, 58), [ROOM_LOCAL])],
        }),
        holdSetup(time(18, 50)),
      ],
      bulletin: [
        bulletin('b1', '西厅开演 · 照原时段', '西厅讯', '原活动页和入口屏：走西门平层入口，西厅 18:40 签到就可领大字导览；19:00 开场配实时字幕。', 'west', 'west-level', time(18, 40), time(19, 0), originalClaims),
        bulletin('b2', '南厅开演 · 照原时段', '南厅讯', '原活动页和入口屏：走南侧坡道，南厅 18:40 签到就可领大字导览；19:00 开场配实时字幕。', 'south', 'south-ramp', time(18, 40), time(19, 0), originalClaims),
        bulletin('b3', '原场时间不变 · 一切如常', '全畅通', '原活动页和入口屏：照旧到原厅，器材开演前都会到，入场支持全部照常。西厅、南厅无需核查。', 'old', 'old-gate', time(18, 40), time(19, 0), originalClaims, { allClear: true }),
        holdBulletin('立即在原活动页和入口屏公告：原定 19:00 的导聆暂缓，请先不要换厅。签到即发的大字导览和开场实时字幕尚未在同一可达厅确认。18:50 在这两个渠道再更新核查状态，不承诺恢复时间。', time(19, 0), time(18, 50)),
      ],
    },
  },
});

// Public choices include facts and authored descriptions, but never acceptance data.
export const RELOCATION_CASES = freeze(Object.fromEntries(Object.entries(AUTHOR).map(([id, item]) => [
  id, {
    id, label: item.label, brief: item.brief, prompts: item.prompts,
    options: Object.fromEntries(Object.entries(item.options).map(([station, choices]) => [
      station, choices.map(({ id, label, short, detail, dependencies }) =>
        ({ id, label, short, detail, ...(station === ROUTE && dependencies?.some(dep => item.failed.includes(dep)) ?
          { closed: true } : {}) })),
    ])),
  },
])));

export function createRelocationDraft() {
  return Object.freeze(Object.fromEntries(STATIONS.map(id => [id, null])));
}

function caseById(caseId) {
  return typeof caseId === 'string' && Object.hasOwn(AUTHOR, caseId) ? AUTHOR[caseId] : null;
}

function validChoices(item, draft) {
  if (!item || !draft || typeof draft !== 'object' || Array.isArray(draft)) return null;
  const keys = Reflect.ownKeys(draft);
  if (keys.length !== STATIONS.length) return null;
  const selections = {};
  for (const id of STATIONS) {
    const desc = Object.getOwnPropertyDescriptor(draft, id);
    if (!desc || !Object.hasOwn(desc, 'value')) return null;
    const value = desc.value;
    if (value === null) selections[id] = null;
    else {
      const match = item.options[id].find(choice => choice.id === value);
      if (!match) return null;
      selections[id] = match;
    }
  }
  return selections;
}

export function writeRelocationDraft(caseId, draft, stationId, optionId) {
  const item = caseById(caseId);
  const old = validChoices(item, draft);
  if (!old || !STATIONS.includes(stationId) ||
      (optionId !== null && !item.options[stationId].some(choice => choice.id === optionId))) return draft;
  if ((old[stationId]?.id ?? null) === optionId) return draft;
  return Object.freeze({ ...draft, [stationId]: optionId });
}

function sameList(a, b) { return a.length === b.length && a.every(v => b.includes(v)); }
function supportResult(item, venue, plan) {
  if (venue.decision === HOLD) {
    if (plan.decision === HOLD && plan.reviewAt === item.reviewAt && sameList(plan.checks, item.promises)) {
      return { ok: true, note: '先不发开演确认；把入口、大字导览与实时字幕一起列入待核。' };
    }
    return { ok: false, note: '暂缓时不要写下某厅已备妥；明确复核哪些条件，等同一厅全部确认再更新。' };
  }
  if (plan.decision !== RELOCATE) {
    return { ok: false, note: '未为所选替厅安排可以按时使用的支持。' };
  }
  const records = plan.roomRecords[venue.room];
  if (!records) return { ok: false, note: '配置只在列明的厅内可用；换厅不会自动搬过去。' };
  const notes = [];
  for (const feature of item.promises) {
    if (feature === STEP_FREE) continue; // The venue gate also checks dependency.
    const entry = records.find(p => p.feature === feature && p.confirmed);
    const name = feature === LARGE_PRINT ? '大字导览' : '实时字幕';
    const deadline = feature === LARGE_PRINT ? venue.doors : venue.show;
    if (!entry) { notes.push('没有已确认的' + name); continue; }
    if (entry.dependencies.some(dep => item.failed.includes(dep))) {
      notes.push(name + '仍依赖已故障的链路');
    }
    if (entry.ready > deadline) {
      notes.push(name + ' ' + clock(entry.ready) + ' 才到位，晚于' +
        (feature === LARGE_PRINT ? '签到' : '开场') + ' ' + clock(deadline));
    }
  }
  return notes.length ? { ok: false, note: notes.join('；') + '。' } :
    { ok: true, note: '厅内配置已核：大字导览在签到前备妥，开场有不依赖故障链路的实时字幕。入口另核。' };
}

function availableTransfer(item) {
  return item.options.route.some(venue => venue.decision === RELOCATE && routeClear(item, venue) &&
    item.options.setup.some(plan => supportResult(item, venue, plan).ok));
}

function routeClear(item, venue) {
  return venue.stepFree && !venue.dependencies.some(dep => item.failed.includes(dep));
}

function routeResult(item, venue) {
  if (venue.decision === HOLD) {
    return availableTransfer(item)
      ? { ok: false, note: '已有能按时兑现全部支持的可达替场；本案要求在这类备选中安排一条。' }
      : { ok: true, note: '现有场次没有同时满足入口、签到导览和开场字幕；当前决定暂缓。' };
  }
  if (!routeClear(item, venue)) {
    return { ok: false, note: '替厅仍要走停运的共用客梯；更换厅名不能恢复无台阶到达。' };
  }
  if (!item.options.setup.some(plan => supportResult(item, venue, plan).ok)) {
    return { ok: false, note: '这个入口可走，但候选配置都没有按时满足两项支持；不可确认替场。' };
  }
  return { ok: true, note: '替厅使用独立的无台阶入口，并且至少有一项可履约的配置。' };
}

function bulletinResult(item, venue, support, notice) {
  if (!sameList(notice.channels, [ORIGINAL_PAGE, SIGNAGE])) {
    return { ok: false, note: '把同一条最新消息放在原活动页和入口屏。' };
  }
  if (venue.decision !== notice.decision) {
    return { ok: false, note: '草稿对外发布的状态要与替场或暂缓决定一致。' };
  }
  if (notice.decision === HOLD) {
    const ok = notice.noTravel && notice.show === item.originalShow &&
      notice.reviewAt === item.reviewAt && notice.claims.length === 0;
    return { ok, note: ok ?
      '公告明确先不转场和下次更新时间，不把状态更新说成开演。' :
      '临时公告需给清楚的下一次更新时间、到场指引和未确认范围。' };
  }
  if (notice.room !== venue.room || notice.entrance !== venue.entrance ||
    notice.doors !== venue.doors || notice.show !== venue.show) {
    return { ok: false, note: '替厅、入口、签到及开场时间需对应本次选择，不能发上一版。' };
  }
  if (!routeClear(item, venue) || !support.ok || notice.allClear || !sameList(notice.claims, item.promises)) {
    return { ok: false, note: '不能公告未落实的入口或支持。正式替场公示只列本厅实际兑现的承诺。' };
  }
  return { ok: true, note: '发布的是本次选择的厅、入口和时间，且没有超出已验证的支持。' };
}

export function gradeRelocationDraft(caseId, draft) {
  const item = caseById(caseId);
  const choices = validChoices(item, draft);
  if (!choices || STATIONS.some(id => choices[id] === null)) {
    return freeze({
      complete: false, passed: false, verdict: 'incomplete',
      criteria: { route: false, setup: false, bulletin: false },
      feedback: { route: '', setup: '', bulletin: '' },
    });
  }
  const venue = choices[ROUTE];
  const r = routeResult(item, venue);
  const s = supportResult(item, venue, choices[SETUP]);
  const b = bulletinResult(item, venue, s, choices[BULLETIN]);
  const passed = r.ok && s.ok && b.ok;
  return freeze({
    complete: true, passed, verdict: passed ? venue.decision : 'revise',
    criteria: { route: r.ok, setup: s.ok, bulletin: b.ok },
    feedback: { route: r.note, setup: s.note, bulletin: b.note },
  });
}
