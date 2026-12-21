import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  createEvidenceDraft, getEvidenceCase, gradeEvidenceDraft, updateEvidenceDraft,
} from '../src/japanese-genre-source-handoff-model.js';

// Independent fixture: compare exact card/record IDs, station, and status,
// rather than calculating expectations from the grader's defaults/feedback.
const routing = {
  guide: {
    a: {card:'score-1922', station:'score', verdict:'documented'},
    b: {card:'event-jac', station:'pair', verdict:'unestablished'},
    c: {card:'event-percussion', station:'event', verdict:'contradicted'},
  },
  transfer: {
    a: {card:'event-a488', station:'event', verdict:'documented'},
    b: {card:'score-roku', station:'pair', verdict:'unestablished'},
    c: {card:'event-15545', station:'event', verdict:'contradicted'},
  },
};
const fields = ['card', 'station', 'verdict'];
const set = (draft, row, fields) => Object.entries(fields).reduce(
  (prev, [kind, value]) => updateEvidenceDraft(prev, { row, kind, value }), draft,
);
function solved(id) {
  return Object.entries(routing[id]).reduce(
    (prev, [row, entry]) => set(prev, row, entry), createEvidenceDraft(id),
  );
}

test('documentary cases expose safe links, immutable distinct evidence IDs and fixed pairing anchors', () => {
  const g = getEvidenceCase('guide'), t = getEvidenceCase('transfer');
  assert.deepEqual(g.rows.map(r=>r.id), ['a', 'b', 'c']);
  assert.deepEqual(t.rows.map(r=>r.id), ['c', 'a', 'b']);
  assert.equal(g.rows.find(r=>r.id==='b').anchorCardId, 'score-1922');
  assert.equal(t.rows.find(r=>r.id==='b').anchorCardId, 'event-a488');
  assert.equal(new Set([...g.cards, ...t.cards].map(card=>card.id)).size, 8);
  const event = g.cards.find(card=>card.id==='event-jac');
  const program = new URL(event.relatedHref);
  assert.equal(program.protocol, 'https:');
  assert.equal(program.hostname, 'www2.ntj.jac.go.jp');
  assert.equal(program.searchParams.get('did'), '1400196');
  assert.match(event.recordId, /YC1-53/);
  assert.deepEqual(
    t.cards.filter(card=>card.kind==='event').map(card=>[card.id, card.recordId]),
    [['event-a488', 'NDL PID 2913325'], ['event-15545', 'NDL PID 1313924']],
  );
  for (const archive of [g, t]) {
    for (const {anchorCardId} of archive.rows) {
      if (anchorCardId) assert.ok(archive.cards.some(c=>c.id===anchorCardId));
    }
    for (const item of archive.cards) {
      const url = new URL(item.href);
      assert.equal(url.protocol, 'https:');
      assert.match(url.hostname, /^(www2\.ntj\.jac\.go\.jp|jmapps\.ne\.jp|koizumi\.geidai\.ac\.jp|ndlsearch\.ndl\.go\.jp|senzoku-online\.jp)$/);
      assert.ok(Object.isFrozen(item));
    }
  }
  assert.ok(Object.isFrozen(g.rows[0]));
  assert.equal(getEvidenceCase('constructor'), null);
  assert.equal(createEvidenceDraft('constructor'), null);
});

for (const id of ['guide','transfer']) {
  test(`${id}: exact record, route and verdict are independent over all 108 documentary row combinations`, () => {
    const archive = getEvidenceCase(id), full = solved(id);
    assert.equal(gradeEvidenceDraft(full).complete, true);
    assert.equal(gradeEvidenceDraft(full).pass, true);
    let cases = 0;
    let passes = 0;
    for (const {id: row} of archive.rows) {
      for (const {id: card} of archive.cards) {
        for (const {id: station} of archive.stations) {
          for (const {id: verdict} of archive.verdicts) {
            const entry = {card, station, verdict};
            const grade = gradeEvidenceDraft(set(full, row, entry));
            const checks = fields.map(field => entry[field] === routing[id][row][field]);
            assert.deepEqual(fields.map(field => grade.rows[row][field]), checks);
            assert.equal(grade.complete, true);
            assert.equal(grade.pass, checks.every(Boolean));
            assert.equal(grade.authenticListeningVerified, false);
            assert.equal(grade.permissionVerified, false);
            assert.equal(grade.exactPerformedScoreVerified, false);
            cases++;
            passes += Number(grade.pass);
          }
        }
      }
    }
    assert.equal(cases, 108);
    assert.equal(passes, 3); // one acceptable triple for each independently edited row
  });
}

test('missing edition link is not either explicit contradiction or documentation', () => {
  for (const id of ['guide', 'transfer']) {
    const full = solved(id);
    for (const verdict of ['documented', 'contradicted']) {
      const grade = gradeEvidenceDraft(set(full, 'b', {verdict}));
      assert.equal(grade.rows.b.card, true);
      assert.equal(grade.rows.b.station, true);
      assert.equal(grade.rows.b.verdict, false);
      assert.equal(grade.pass, false);
    }
  }
});

test('a same-title candidate and a general explanation cannot substitute for the exact record', () => {
  const g = solved('guide'), t = solved('transfer');
  for (const [draft, row, card] of [
    [g, 'b', 'event-percussion'],
    [g, 'c', 'note-jac'],
    [t, 'a', 'event-15545'],
    [t, 'c', 'event-a488'],
    [t, 'b', 'note-roku'],
  ]) {
    const grade = gradeEvidenceDraft(set(draft, row, {card}));
    assert.equal(grade.rows[row].card, false);
    assert.equal(grade.rows[row].station, true);
    assert.equal(grade.rows[row].verdict, true);
    assert.equal(grade.pass, false);
  }
});

test('draft writing is immutable, reversible, scoped and fail-closed', () => {
  const empty = createEvidenceDraft('guide');
  const other = createEvidenceDraft('guide');
  assert.notEqual(empty, other);
  assert.equal(gradeEvidenceDraft(empty).complete, false);
  const placed = set(empty, 'a', {card:'score-1922'});
  assert.equal(empty.rows.a.card, null);
  assert.equal(placed.rows.a.card, 'score-1922');
  assert.equal(placed.rows.b, empty.rows.b);
  assert.ok(Object.isFrozen(placed.rows.a));
  assert.equal(set(placed, 'a', {card:'score-1922'}), placed);
  assert.equal(set(placed, 'a', {card:'event-a488'}), placed);
  assert.equal(set(placed, '__proto__', {card:'score-1922'}), placed);
  assert.equal(updateEvidenceDraft(placed, {kind:'__proto__',row:'a',value:'score-1922'}), placed);
  assert.equal(updateEvidenceDraft({...placed}, {kind:'verdict',row:'a',value:'documented'}), null);
  assert.equal(gradeEvidenceDraft({...solved('guide')}), null);
  const full = solved('guide');
  const cleared = set(full, 'c', {station:null});
  assert.equal(gradeEvidenceDraft(cleared).complete, false);
  assert.equal(gradeEvidenceDraft(cleared).pass, false);
  assert.equal(gradeEvidenceDraft(full).pass, true);
  assert.equal(gradeEvidenceDraft(other).pass, false);
});
