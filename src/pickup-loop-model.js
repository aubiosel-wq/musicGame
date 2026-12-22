// Original simple-meter excerpts. The authored repeat follows an explicit local
// rule: the printed closing fragment and the opening pickup share one bar.
const freeze = Object.freeze;
const mod = (value, size) => ((value % size) + size) % size;

export const SOURCE = freeze({
  title:'Open Music Theory · Counting in Simple Meter',
  url:'https://viva.pressbooks.pub/openmusictheory/chapter/simple-meter-and-time-signatures/',
});
export const SCOPE =
  '仅用于两段明示「收尾片段接回弱起，共占一小节」的原创谱例。弱起按首个完整小节前的拍位读；这里的末小节安排不是所有乐谱、作品或返行记号的通则。';

const cueOption = id => freeze({
  id,
  label:id.endsWith('-and') ? '第 ' + id[0] + ' 拍后半（' + id[0] + ' and）' : '第 ' + id + ' 拍起点',
});
function excerpt(id,title,prompt,meter,meterTicks,pickupTicks,boundaryChoices,closureChoices,cues,notes) {
  return freeze({
    id,title,prompt,meter,meterTicks,pickupTicks,
    boundaryChoices:freeze(boundaryChoices),
    closureChoices:freeze(closureChoices),
    cueChoices:freeze(cues.map(cueOption)),
    events:freeze(notes.map(([tick,length,midi]) => freeze({
      tick,length,midi,
      section:tick<pickupTicks?'pickup':tick<pickupTicks+meterTicks?'body':'closing',
    }))),
  });
}

export const CASES = freeze([
  excerpt('guide','四拍导练',
    '4/4 原创短句。每格是一枚八分音符的时值；从第一颗可见的音计作已过 0 格。找到正式的第一拍，再接好返回开头的末端。',
    '4/4',8,2,[0,1,2,4],[2,4,6,8],['1','3','4','4-and'],[
      [0,1,67],[1,1,71],
      [2,2,72],[4,1,74],[5,1,76],[6,2,74],[8,2,72],
      [10,2,69],[12,2,65],[14,2,67],
    ]),
  excerpt('transfer','三拍换例',
    '3/4 原创短句。拍子变了，弱起也不再从整拍开始。仍按同一条明示的返行约定重建，不沿用四拍导练的答案。',
    '3/4',6,3,[0,2,3,4],[1,2,3,6],['1','2','2-and','3'],[
      [0,1,69],[1,1,71],[2,1,74],
      [3,2,79],[5,1,78],[6,1,76],[7,2,74],
      [9,2,71],[11,1,67],
    ]),
]);

function countId(phase) {
  return String(Math.floor(phase / 2) + 1) + (phase % 2 ? '-and' : '');
}

const byId = new Map(CASES.map(item => [item.id,item]));
function getCase(id) {
  const item = byId.get(id);
  if (!item) throw new RangeError('Select an original repeat excerpt');
  return item;
}

export const emptyDraft = () => ({boundary:null,closure:null,cue:null});

export function grade(id,draft) {
  const c = getCase(id), d = draft ?? emptyDraft();
  const checks = {
    boundary:d.boundary === c.pickupTicks,
    closure:d.closure === c.meterTicks - c.pickupTicks,
    cue:d.cue === countId(c.meterTicks - c.pickupTicks),
  };
  return {
    passed:checks.boundary && checks.closure && checks.cue,
    checks,
    feedback:{
      boundary:checks.boundary ? '首个完整小节的边界吻合。' : '第一颗音的计时是 0，但不一定是第一拍；用印刷的首个小节线定位置。',
      closure:checks.closure ? '收尾与回接的弱起正好共占一小节。' : '先保留开头的弱起格数；收尾只占本谱明示的同一小节所剩的格数。',
      cue:checks.cue ? '弱起拍位吻合。' : '从首个完整小节的第一拍向前数；半拍落点须区别整拍起点。',
    },
  };
}

// A draft placement never changes the fixed printed metric origin. The closure
// choice changes repeat length, so a filled tail can put the next pickup on a
// downbeat even if the chosen label and first-bar marker were both correct.
// Immutable note events are the original written record, not a rendered or
// automatically truncated performance; end padding/cutting is represented by
// tailDeltaTicks, without synthesizing new notes.
export function timeline(id,draft) {
  const c = getCase(id), d = draft ?? emptyDraft();
  const {meterTicks,pickupTicks,events} = c;
  const bodyStart = pickupTicks;
  const closureStart = bodyStart + meterTicks;
  const closingTicks = meterTicks - pickupTicks;
  const declaredBoundary = c.boundaryChoices.includes(d.boundary) ? d.boundary : null;
  const plannedClosingTicks = c.closureChoices.includes(d.closure) ? d.closure : null;
  const declaredCue = c.cueChoices.some(o => o.id === d.cue) ? d.cue : null;
  const cycleTicks = plannedClosingTicks === null ? null : closureStart + plannedClosingTicks;
  const cyclePhase = cycleTicks === null ? null : mod(cycleTicks,meterTicks);
  const reopenTick = cycleTicks;
  const reopenPhase = reopenTick === null ? null : mod(reopenTick - bodyStart,meterTicks);
  const reopenCount = reopenPhase === null ? null : countId(reopenPhase);
  const expectedReopenPhase = mod(-bodyStart,meterTicks);
  const tailDeltaTicks = plannedClosingTicks === null ? null : plannedClosingTicks - closingTicks;
  return {
    meterTicks,pickupTicks,bodyStart,closureStart,closingTicks,declaredBoundary,declaredCue,
    plannedClosingTicks,cycleTicks,cyclePhase,reopenTick,reopenPhase,reopenCount,
    expectedReopenPhase,phaseShiftTicks:cyclePhase,tailDeltaTicks,
    nextBodyTick:reopenTick === null ? null : reopenTick + pickupTicks,
    events,
  };
}
