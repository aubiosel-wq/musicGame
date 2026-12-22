import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEvidenceDraft, getEvidenceCase, gradeEvidenceDraft, updateEvidenceDraft,
} from '../src/japanese-genre-source-handoff-model.js';

// Review witness: expectations tie a claim to one exact artifact, not
// whichever metadata happens to describe the same tune or ensemble.
const answer = {
  marks: {
    a: ['hichiriki-lesson', 'score', 'documented'],
    b: ['hichiriki-lesson', 'score', 'contradicted'],
    c: ['score-za04207', 'pair', 'unestablished'],
  },
  lineups: {
    a: ['archive-1966', 'event', 'unestablished'],
    b: ['edition-m4241', 'pair', 'unestablished'],
    c: ['event-2017', 'event', 'contradicted'],
  },
};
const fields = ['card', 'station', 'verdict'];
const set = (draft, row, values) => values.reduce(
  (old, value, i) => value === undefined ? old : updateEvidenceDraft(old, {row, kind:fields[i], value}), draft,
);
const solved = id => Object.entries(answer[id]).reduce(
  (draft, [row, values]) => set(draft, row, values), createEvidenceDraft(id),
);

test('new source dossiers pin independent institutional records and expose link-only cards', () => {
  const marks = getEvidenceCase('marks'), lineups = getEvidenceCase('lineups');
  assert.deepEqual(marks.rows.map(row=>row.id), ['a', 'b', 'c']);
  assert.deepEqual(lineups.rows.map(row=>row.id), ['c', 'a', 'b']);
  const sources = {
    'score-za04207':'https://koizumi.geidai.ac.jp/db/zatsu/za04207/',
    'event-2002':'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/sakuhin/kangen/s1.html',
    'hichiriki-lesson':'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/butai/column.html',
    'archive-1966':'https://koizumi.geidai.ac.jp/db/opentape/or027905/',
    'event-2017':'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/kiku/genre/sankyoku/index.html',
    'edition-m4241':'https://onlineshop.mother-earth-publishing.com/items/103011814',
    'event-1990':'https://ndlsearch.ndl.go.jp/books/R100000001-I01213004000003395',
  };
  assert.deepEqual(Object.fromEntries([...marks.cards,...lineups.cards].map(c=>[c.id,c.href])), sources);
  for (const archive of [marks, lineups]) {
    for (const entry of archive.cards) {
      assert.ok(Object.isFrozen(entry));
      assert.deepEqual(Object.keys(entry).sort(), ['detail','href','id','kind','label','recordId']);
      assert.doesNotMatch(entry.href, /\.(?:mp[34]|wav|flac|webm|pdf)$/i);
    }
    for (const row of archive.rows) {
      if (row.anchorCardId) assert.ok(archive.cards.some(c=>c.id===row.anchorCardId));
    }
  }
});

for (const [id, size] of [['marks',81],['lineups',108]]) {
  test(`${id}: discriminate each card, station and verdict combination independently`, () => {
    const archive = getEvidenceCase(id), full = solved(id);
    assert.equal(gradeEvidenceDraft(full).pass,true);
    let total=0, passes=0;
    for (const {id: row} of archive.rows)
      for (const {id: card} of archive.cards)
        for (const {id: station} of archive.stations)
          for (const {id: verdict} of archive.verdicts) {
            const values=[card,station,verdict];
            const result=gradeEvidenceDraft(set(full,row,values));
            const match=values.map((value,i)=>value===answer[id][row][i]);
            assert.deepEqual(fields.map(field=>result.rows[row][field]),match);
            assert.equal(result.complete,true);
            assert.equal(result.pass,match.every(Boolean));
            assert.deepEqual(
              [result.authenticListeningVerified,result.permissionVerified,result.exactPerformedScoreVerified],
              [false,false,false],
            );
            total++;
            passes+=Number(result.pass);
          }
    assert.equal(total,size);
    assert.equal(passes,3);
  });
}

test('same teaching page has different source authority for kana versus added breath lines', () => {
  const full=solved('marks');
  const changed=gradeEvidenceDraft(set(full,'b',[undefined,undefined,'documented']));
  assert.deepEqual(fields.map(field=>changed.rows.b[field]),[true,true,false]);
  assert.match(changed.rows.b.feedback,/补写/);
  const unproven=gradeEvidenceDraft(set(full,'c',[undefined,undefined,'contradicted']));
  assert.deepEqual(fields.map(field=>unproven.rows.c[field]),[true,true,false]);
  assert.match(unproven.rows.c.feedback,/不能断言一定不同/);
});

test('different lineups refute identity, but an extent note and an edition listing do not prove audio/score matches', () => {
  const full=solved('lineups');
  const wrongShow=gradeEvidenceDraft(set(full,'c',['event-1990','event','documented']));
  assert.deepEqual(fields.map(field=>wrongShow.rows.c[field]),[false,true,false]);
  assert.match(wrongShow.rows.c.feedback,/富山清琴/);
  for (const row of ['a','b']) {
    for (const wrong of ['documented','contradicted']) {
      const extra=gradeEvidenceDraft(set(full,row,[undefined,undefined,wrong]));
      assert.deepEqual(fields.map(field=>extra.rows[row][field]),[true,true,false]);
    }
  }
  assert.match(gradeEvidenceDraft(full).rows.a.feedback,/没有试听/);
  assert.match(gradeEvidenceDraft(full).rows.b.feedback,/不排除使用同谱系的旧版/);
});

test('new and original case drafts remain separate and can revoke a previously complete receipt', () => {
  const marks=solved('marks'), lineups=solved('lineups'), guide=createEvidenceDraft('guide');
  assert.equal(set(marks,'a',['event-1990']),marks);
  assert.equal(set(lineups,'a',['score-1922']),lineups);
  assert.equal(set(guide,'a',['hichiriki-lesson']),guide);
  const cleared=set(lineups,'b',[undefined,undefined,null]);
  assert.equal(gradeEvidenceDraft(cleared).complete,false);
  assert.equal(gradeEvidenceDraft(cleared).pass,false);
  assert.equal(gradeEvidenceDraft(marks).pass,true);
  assert.equal(gradeEvidenceDraft(lineups).pass,true);
  assert.equal(gradeEvidenceDraft(guide).complete,false);
});
