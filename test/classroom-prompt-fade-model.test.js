import test from 'node:test';
import A from 'node:assert/strict';
import {
  FADE_CASES, FADE_SOURCES, FADE_STATIONS, createFadeDraft, writeFadeDraft, gradeFadeDraft,
} from '../src/classroom-prompt-fade-model.js';

const draft = (observe, test, scope) => ({ observe, test, scope });
const solve = { guide: draft('o3', 't2', 's4'), transfer: draft('o2', 't4', 's1') };

test('guide compares four equally successful records but credits only matched novel unprompted material', () => {
  const obs = FADE_CASES.guide.options.observe;
  A.equal(obs.length, 4);
  A.ok(obs.every(option => option.detail.includes('两处都')));
  A.match(obs[0].detail, /^练过的.*教师未指拍/);
  A.match(obs[1].detail, /未练过.*作答前/);
  A.match(obs[2].detail, /未练过.*教师未指拍/);
  A.match(obs[3].detail, /未练过.*另一项目标.*休止/);
  const values = obs.map(x => gradeFadeDraft('guide', { ...solve.guide, observe: x.id }));
  A.deepEqual(values.map(v => v.criteria.observe), [false, false, true, false]);
  A.ok(values.every(v => v.criteria.test && v.criteria.scope));
  A.match(values[0].feedback.observe, /熟悉材料/);
  A.match(values[1].feedback.observe, /先给.*答案/);
  A.match(values[3].feedback.observe, /另.*项.*不能替代/);
});

test('transfer identifies the informative negative observation even when every other record succeeded', () => {
  const obs = FADE_CASES.transfer.options.observe;
  A.match(obs[0].detail, /给两个进入手势.*第 2、4 拍再入，实做也是第 2、4 拍/);
  A.match(obs[1].detail, /无进入手势.*第 2、4 拍再入，实做第 2、3 拍/);
  A.match(obs[2].detail, /练过的.*无进入手势.*第 3、2 拍再入，实做也是第 3、2 拍/);
  A.match(obs[3].detail, /另一项目标.*走向.*都符合谱面/);
  const values = obs.map(x => gradeFadeDraft('transfer', { ...solve.transfer, observe: x.id }));
  A.deepEqual(values.map(v => v.criteria.observe), [false, true, false, false]);
  A.ok(values.every(v => v.criteria.test && v.criteria.scope));
  A.match(values[1].feedback.observe, /第一处做对，第二处早一拍.*没有满足两处都对/);
});

test('follow-up isolates target-specific cues and keeps ordinary access support', () => {
  const ordered = ['t1', 't2', 't3', 't4'];
  const values = (id) => ordered.map(optionId => gradeFadeDraft(id, { ...solve[id], test: optionId }));
  A.deepEqual(values('guide').map(v => v.criteria.test), [false, true, false, false]);
  const results = values('transfer');
  A.deepEqual(results.map(v => v.criteria.test), [false, false, false, true]);
  A.match(results[0].feedback.test, /正确入点加重音.*提示答案/);
  A.match(results[2].feedback.test, /取消放大.*与目标无关/);
  A.match(FADE_CASES.transfer.options.test[3].detail, /放大乐谱和无重音拍点.*不给进入手势.*先记.*再反馈/);
});

test('bounded claims distinguish local positive success, local negative evidence and global overreach', () => {
  const ordered = ['s1', 's2', 's3', 's4'];
  const values = (id) => ordered.map(optionId => gradeFadeDraft(id, { ...solve[id], scope: optionId }));
  A.deepEqual(values('guide').map(v => v.criteria.scope), [false, false, false, true]);
  A.deepEqual(values('transfer').map(v => v.criteria.scope), [true, false, false, false]);
  A.match(values('guide')[3].feedback.scope, /这一次.*不推断稳定掌握或教学有效性/);
  A.match(values('transfer')[0].feedback.scope, /一次.*不说明以后一直做不到/);
  A.match(values('transfer')[1].feedback.scope, /不是整体能力/);
  A.match(values('transfer')[3].feedback.scope, /一处找准是部分证据.*两处都对/);
});

test('all 250 draft combinations retain separate criteria and only the intended complete routes pass', () => {
  let count = 0, complete = 0;
  A.deepEqual(FADE_STATIONS.map(station => station.id), ['observe', 'test', 'scope']);
  for (const [id, c] of Object.entries(FADE_CASES)) {
    const passed = [];
    const opts = station => [null, ...c.options[station].map(x => x.id)];
    for (const observe of opts('observe')) for (const testId of opts('test')) for (const scope of opts('scope')) {
      const value = draft(observe, testId, scope);
      const grade = gradeFadeDraft(id, value);
      count++;
      const valid = Object.values(value).every(option => option !== null);
      A.equal(grade.complete, valid);
      if (valid) complete++;
      for (const station of Object.keys(value)) {
        A.equal(grade.criteria[station], value[station] === null ? null : solve[id][station] === value[station]);
        A.equal(typeof grade.feedback[station], valid ? 'string' : 'object');
        if (!valid) A.equal(grade.feedback[station], null);
      }
      if (grade.passed) passed.push(value);
    }
    A.deepEqual(passed, [solve[id]]);
  }
  A.deepEqual([count, complete], [250, 128]);
});

test('writes are immutable, preserve other stations and reject foreign station and unknown IDs', () => {
  const d0 = createFadeDraft();
  A.deepEqual(d0, draft(null, null, null));
  const d1 = writeFadeDraft('guide', d0, 'observe', 'o3');
  A.deepEqual(d1, draft('o3', null, null));
  const d2 = writeFadeDraft('guide', d1, 'scope', 's4');
  A.deepEqual(d2, draft('o3', null, 's4'));
  A.deepEqual(d1, draft('o3', null, null));
  A.deepEqual(d0, draft(null, null, null));
  A.ok([d0, d1, d2].every(Object.isFrozen));
  A.equal(writeFadeDraft('guide', d2, 'scope', 's4'), d2);
  A.equal(writeFadeDraft('guide', d2, 'test', 'o3'), d2);
  A.equal(writeFadeDraft('guide', d2, 'test', 't0'), d2);
  A.equal(writeFadeDraft('guide', d2, 'constructor', null), d2);
  A.equal(writeFadeDraft('__proto__', d2, 'test', 't2'), d2);
  A.deepEqual(writeFadeDraft('guide', d2, 'observe', null), draft(null, null, 's4'));
});

test('incomplete, malformed and accessor drafts cannot yield feedback or pass', () => {
  const noRead = { test: 't2', scope: 's4' };
  Object.defineProperty(noRead, 'observe', { get() { throw Error('unexpected access'); } });
  const wrong = [
    null, ['o3', 't2', 's4'], noRead, { observe: 'o3' }, { ...solve.guide, extras: null },
    { ...solve.guide, [Symbol('extra')]: null }, { ...solve.guide, observe: ['o3'] },
    { ...solve.guide, test: 'o3' }, Object.create(solve.guide),
  ];
  const empty = gradeFadeDraft('guide', createFadeDraft());
  A.deepEqual(empty, { complete: false, passed: false, criteria: draft(null, null, null), feedback: draft(null, null, null) });
  for (const value of wrong) {
    A.deepEqual(gradeFadeDraft('guide', value), empty);
    A.equal(writeFadeDraft('guide', value, 'test', 't2'), value);
  }
  A.deepEqual(gradeFadeDraft('constructor', solve.guide), empty);
  A.deepEqual(gradeFadeDraft('transfer', solve.guide).criteria, draft(false, false, false));
  A.deepEqual(gradeFadeDraft('guide', solve.transfer).criteria, draft(false, false, false));
});

test('initial view data contains no grade key, is immutable and cites the bounded pedagogical sources', () => {
  for (const c of Object.values(FADE_CASES)) {
    A.ok(Object.isFrozen(c) && Object.isFrozen(c.options));
    for (const options of Object.values(c.options)) {
      A.equal(new Set(options.map(option => option.id)).size, 4);
      for (const option of options) {
        A.deepEqual(Object.keys(option), ['id', 'label', 'detail']);
        A.ok(Object.isFrozen(option));
      }
    }
  }
  A.equal(FADE_SOURCES.length, 2);
  A.ok(FADE_SOURCES.some(ref => ref.url === 'https://college.berklee.edu/secondary-classroom-methods' &&
    /并非该校作业/.test(ref.note)));
  A.ok(FADE_SOURCES.some(ref => ref.url === 'https://educationendowmentfoundation.org.uk/education-evidence/guidance-reports/metacognition'));
});
