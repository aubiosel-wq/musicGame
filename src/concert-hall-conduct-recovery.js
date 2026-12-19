// Conducting feedback is a recommendation, not a score, unlock, or transport.
const action = (id, mode, label, note) => Object.freeze({ id, mode, label, note });

const practice = action('conduct-practice', 'guided', '准备再练指挥',
  '命中还未达标。跟随舞台重音，只在每个分组的开头击拍。');
const reduceExtras = action('conduct-practice', 'guided', '准备再练指挥',
  '本轮多击较多。下一轮留意分组首拍，不必在每个等距脉冲上击拍。');
const openTransfer = action('conduct-open-transfer', 'transfer', '准备指挥迁移',
  '引导练习已通过。下一轮的预备小节仍有声音，舞台不会提示重音。');
const returnGuide = action('conduct-return-guide', 'guided', '返回引导指挥',
  '本轮迁移未达标。先回到有提示的指挥练习，再挑战新的迁移。');
const retryTransfer = action('conduct-retry-transfer', 'transfer', '准备另一轮指挥迁移',
  '本轮迁移已通过。准备另一轮，不会重播本轮。');

export function conductingRecovery(result) {
  const { mode, score, transferOpen } = result ?? {};
  if (mode !== 'guided' && mode !== 'transfer') return null;
  if (typeof score?.passed !== 'boolean' || !Array.isArray(score.hits) || score.hits.length !== 6 ||
      !Number.isSafeInteger(score.extras) || score.extras < 0) return null;
  const hits = [...score.hits];
  if (hits.some((hit) => hit !== null && !Number.isInteger(hit)) ||
      score.matched !== hits.filter((hit) => hit !== null).length) return null;

  if (mode === 'transfer') {
    if (transferOpen !== true) return null;
    return score.passed ? retryTransfer : returnGuide;
  }
  if (score.passed) return transferOpen === true ? openTransfer : null;
  // Reflect a meaningful excess separately from missed targets, without
  // substituting these counts for the actual verdict from the score engine.
  return score.extras > 1 ? reduceExtras : practice;
}
