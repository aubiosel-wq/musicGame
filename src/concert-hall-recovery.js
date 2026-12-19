// A recommendation describes what to prepare after a completed poly result.
// It never starts playback, grades a take, or reads the old/next score patterns.
const practice = (id, focus, label, note) => Object.freeze({ id, mode: 'poly-guided', focus, label, note });
const transfer = (id, label, note) => Object.freeze({ id, mode: 'poly-transfer', focus: null, label, note });

const solo = Object.freeze({
  a: practice('practice-a', 'a', '准备单练 A · 木音', '木音的命中或多击还未达标。先把这一条声部打稳，再合奏。'),
  b: practice('practice-b', 'b', '准备单练 B · 金属音', '金属音的命中或多击还未达标。先把这一条声部打稳，再合奏。'),
});
const ensemble = practice('practice-both', 'both', '准备双声部练习', '两个声部的命中或多击还有待练习。回到有提示的排练，分别找稳两条声部。');
const afterSolo = practice('practice-both', 'both', '准备双声部练习', '本轮单练已通过。下一步合奏；单练本身不解锁迁移。');
const together = practice('practice-joint', 'both', '准备双声部合拍练习',
  '两个声部各自已达标，但合拍没有全部达标。跟合拍提示，在相遇点按空格或点「同击」。');
const openTransfer = transfer('open-transfer', '准备复节奏迁移', '双声部与合拍均已达标。下一轮有新的听觉示范，不显示声部入拍提示。');
const retryTransfer = transfer('retry-transfer', '准备另一轮迁移', '本轮迁移已达标。准备另一轮，不会重播本轮。');
const afterBlindFailure = practice('practice-both', 'both', '返回双声部练习',
  '本轮迁移未达标。可以先回到有提示的双声部排练，再挑战新的迁移。');

export function polyRecovery(result) {
  const { mode, voices, score, transferOpen } = result ?? {};
  if (mode !== 'poly-guided' && mode !== 'poly-transfer') return null;
  if (!Array.isArray(voices) || ![1, 2].includes(voices.length) ||
      [...voices].some((voice) => typeof voice !== 'string' || !Object.hasOwn(solo, voice)) ||
      new Set(voices).size !== voices.length) return null;
  if (typeof score?.passed !== 'boolean' || !Array.isArray(score.entrances) ||
      voices.some((voice) => typeof score.byVoice?.[voice]?.passed !== 'boolean')) return null;

  const both = voices.length === 2;
  const individuallyPassed = voices.every((voice) => score.byVoice[voice].passed);
  const meetings = score.entrances.length;
  if (both !== (meetings > 0) || !Number.isInteger(score.together) || score.together < 0 || score.together > meetings ||
      score.passed !== (individuallyPassed && score.together === meetings)) return null;

  if (mode === 'poly-transfer') {
    if (!both || transferOpen !== true) return null;
    return score.passed ? retryTransfer : afterBlindFailure;
  }
  if (!both) return score.passed ? afterSolo : solo[voices[0]];
  if (score.passed) return transferOpen === true ? openTransfer : null;
  if (individuallyPassed) return together;
  const failures = voices.filter((voice) => !score.byVoice[voice].passed);
  return failures.length === 1 ? solo[failures[0]] : ensemble;
}
