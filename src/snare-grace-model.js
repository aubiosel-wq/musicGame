export const SNARE_GRACE_VALUES = Object.freeze(['', 'soft-L', 'soft-R', 'accent-L', 'accent-R']);

function teachingCase(id, label, tempoBpm, durationMs, flamHand, flamMs, dragHand, dragMs) {
  const line = (id, label, mainHand, slotsMs) =>
    Object.freeze({ id, label, mainHand, slotsMs: Object.freeze(slotsMs) });
  return Object.freeze({
    id, label, tempoBpm, durationMs,
    lines: Object.freeze([
      line('flam', 'Flam · 单倚击', flamHand, flamMs),
      line('drag', 'Drag · 双倚击', dragHand, dragMs),
    ]),
  });
}

// The positions are this room's authored comparison grids, not recommended
// milliseconds for all players or a reproduction of the source's notation.
export const SNARE_GRACE_CASES = Object.freeze([
  teachingCase('guide', '引导排练', 120, 1500, 'R', [455, 477, 500], 'L', [955, 977, 1000]),
  teachingCase('transfer', '换例排练', 100, 1800, 'L', [552, 576, 600], 'R', [1152, 1176, 1200]),
]);

const cases = new Map(SNARE_GRACE_CASES.map(item => [item.id, item]));
const validValues = new Set(SNARE_GRACE_VALUES);
const blankRow = () => ['', '', ''];
const otherHand = hand => hand === 'L' ? 'R' : 'L';

function getCase(caseId) {
  const item = cases.get(caseId);
  if (!item) throw new RangeError('Unknown snare grace practice case');
  return item;
}

function readRow(draft, id) {
  const tokens = draft?.[id];
  if (!Array.isArray(tokens) || tokens.length !== 3) return null;
  // Read explicit indices: sparse arrays must not pass a predicate that skips holes.
  const row = [tokens[0], tokens[1], tokens[2]];
  return row.every(token => validValues.has(token)) ? row : null;
}

export function createSnareGraceDraft() {
  return { flam: blankRow(), drag: blankRow() };
}

export function snareGraceReference(caseId) {
  return Object.fromEntries(getCase(caseId).lines.map(({ id, mainHand }) => {
    const grace = 'soft-' + otherHand(mainHand);
    return [id, [id === 'flam' ? '' : grace, grace, 'accent-' + mainHand]];
  }));
}

export function evaluateSnareGrace(caseId, draft) {
  const rows = getCase(caseId).lines.map(({ id, mainHand }) => {
    const row = readRow(draft, id) ?? blankRow();
    const [early, late, main] = row;
    const grace = [early, late].filter(Boolean);
    const bothRoles = Boolean(main) && grace.length > 0;
    const position = Boolean(late && main) && Boolean(early) === (id === 'drag');
    // Hand and weight inspect the related strokes independently of the chosen
    // time slot. They cannot pass when one of the two roles is absent.
    const hand = bothRoles && main.endsWith('-' + mainHand) &&
      grace.every(token => token.endsWith('-' + otherHand(mainHand)));
    const dynamic = bothRoles && main.startsWith('accent-') &&
      grace.every(token => token.startsWith('soft-'));
    return { id, position, hand, dynamic, passed: position && hand && dynamic };
  });
  return { passed: rows.every(row => row.passed), rows };
}

export function snareGracePlan(caseId, draft) {
  const { durationMs, lines } = getCase(caseId);
  const events = [];
  for (const { id: lineId, slotsMs } of lines) {
    const row = readRow(draft, lineId);
    if (!row) continue; // malformed rows cannot emit unsupported strokes
    row.forEach((token, slot) => {
      if (!token) return;
      const [dynamic, hand] = token.split('-');
      events.push({ lineId, slot, atMs: slotsMs[slot], hand, dynamic });
    });
  }
  return { durationMs, events };
}
