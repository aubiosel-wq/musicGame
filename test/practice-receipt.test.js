import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRACTICE_ROOMS, PRACTICE_PHASES, PRACTICE_PREFIX, PRACTICE_RECEIPT_MAX_CHARS, practiceReceiptKey,
  createPracticeCandidate, discardPracticeCandidate, readPracticeReceipts, savePracticeReceipt, clearPracticeReceipts,
} from '../src/practice-receipt-model.js';
import * as resonance from '../src/vowel-resonance-bridge-model.js';
import * as interlock from '../src/balinese-three-tone-interlock-model.js';
import {ATLAS_KEY, RECOVERY_KEY, encodeSave, exportLocalSave, previewImport, replaceLocalSave} from '../src/portable-save-model.js';
import {FIELD_STUDIES} from '../src/field-studies.js';
import {atlasRooms, readAtlas} from '../src/learning-atlas-model.js';
import {JOURNEY_KEY, newShowcase, recordShowcase} from '../src/showcase-journey-model.js';

const [VRB, BTI] = PRACTICE_ROOMS;
const NOW = Date.UTC(2027, 0, 5, 15, 0);
const key = practiceReceiptKey;
const save = (storage, candidate, now = NOW) => savePracticeReceipt(storage, candidate, {now});
const candidate = (room, phase, report, attempted = true) => createPracticeCandidate(room, phase, report, {attempted});

function makeStorage(initial = {}) {
  const data = new Map(Object.entries(initial)), writes = [], reads = [], blockedRead = new Set(),
    blockedWrite = new Set(), blockedRemove = new Set(), ignoredWrite = new Set();
  return {
    data, reads, writes, blockedRead, blockedWrite, blockedRemove, ignoredWrite,
    getItem(k) {
      reads.push(k);
      if (blockedRead.has(k)) throw Error('permission');
      return data.get(k) ?? null;
    },
    setItem(k, value) {
      if (blockedWrite.has(k)) throw Error('quota');
      writes.push(['put', k, value]);
      if (!ignoredWrite.has(k)) data.set(k, value);
    },
    removeItem(k) {
      if (blockedRemove.has(k)) throw Error('permission');
      writes.push(['remove', k]);
      data.delete(k);
    },
  };
}
function makeResonance(phase, route, pass = true) {
  const axis = phase === 'guide' ? 'f2' : 'f1';
  let draft = resonance.put(phase, resonance.newDraft(phase), {kind: 'axis', axis});
  draft = resonance.put(phase, draft, {kind: 'band', band: axis, hz: phase === 'guide' ? (pass ? 1680 : 1520) : (pass ? 390 : 480)});
  return resonance.grade(phase, draft, {evidence: route});
}
const examples = {
  guide: {notes:[[0,'L'],[1,'M'],[2,'H'],[3,'M'],[4,'L'],[5,'M'],[6,'H'],[7,'M'],[9,'L'],[10,'M'],[11,'H'],[12,'M']], cue:2, landing:12},
  transfer: {notes:[[0,'M'],[1,'H'],[2,'M'],[4,'L'],[5,'M'],[6,'H'],[8,'M'],[9,'L'],[10,'H'],[12,'M'],[14,'L'],[15,'H']], cue:1, landing:15},
};
function makeInterlock(phase, route, pass = true) {
  const spec = examples[phase];
  let d = interlock.newDraft(phase), i = 0;
  for (const [tick, pitch] of spec.notes) {
    const voice = pitch === 'L' ? 'A' : pitch === 'H' ? 'B' : i++ % 2 ? 'A' : 'B';
    d = interlock.put(phase, d, {kind: 'note', voice, tick, pitch});
  }
  d = interlock.put(phase, d, {kind: 'witness', point: 'cue', tick: pass ? spec.cue : 0});
  d = interlock.put(phase, d, {kind: 'witness', point: 'landing', tick: spec.landing});
  return interlock.grade(phase, d, {evidence: route});
}
const raw = (room, phase, extra = {}) => JSON.stringify({
  version: 1, caseRevision: room === VRB ? 'M199-v1' : 'M200-v1', room, phase,
  route:'completed-comparison', result:'matched', savedAt:NOW, ...extra,
});

test('closed enumeration yields exactly four independent v1 keys', () => {
  const keys = PRACTICE_ROOMS.flatMap(room => PRACTICE_PHASES.map(phase => key(room, phase)));
  assert.equal(new Set(keys).size, 4);
  assert.ok(keys.every(k => k.startsWith(PRACTICE_PREFIX)));
  for (const [room, phase] of [['constructor', 'guide'],[VRB, 'other'],[null, null],[{id:VRB}, 'guide']])
    assert.equal(key(room, phase), null);
});
test('genuine guide and transfer grades keep per-room semantic evidence and result labels', () => {
  const s = makeStorage();
  const originals = [
    [VRB, 'guide', makeResonance('guide','audio-comparison'), 'completed-comparison', 'matched'],
    [VRB, 'transfer', makeResonance('transfer','numeric-comparison',false), 'numeric-reference', 'needs-revision'],
    [BTI, 'guide', makeInterlock('guide','notated'), 'notated-reference', 'matched'],
    [BTI, 'transfer', makeInterlock('transfer','audio-comparison'), 'completed-comparison', 'matched'],
  ];
  for (const [room, phase, report, route, result] of originals) {
    const intended = candidate(room, phase, report);
    assert.ok(intended);
    const r = save(s, intended);
    assert.equal(r.status, 'saved');
    assert.deepEqual(r.record, {version:1,caseRevision:room === VRB ? 'M199-v1' : 'M200-v1',room,phase,route,result,savedAt:NOW});
  }
  assert.equal(s.data.size, 4);
  assert.deepEqual(readPracticeReceipts(s, VRB).records.map(x => [x.phase,x.route,x.result]), [
    ['guide','completed-comparison','matched'], ['transfer','numeric-reference','needs-revision'],
  ]);
  assert.deepEqual(readPracticeReceipts(s, BTI).records.map(x => [x.phase,x.route]), [
    ['guide','notated-reference'], ['transfer','completed-comparison'],
  ]);
});
test('new/empty room returns absence; attempted=false, no grade, wrong phase and canceled Check never write', () => {
  const s = makeStorage();
  assert.deepEqual(readPracticeReceipts(s, BTI), {status:'ok',records:[],unreadable:[]});
  assert.deepEqual(readPracticeReceipts(s, 'showcase-journey'), {status:'invalid-room',records:[],unreadable:[]});
  const report = makeInterlock('guide','notated');
  const ok = candidate(BTI,'guide',report);
  assert.equal(discardPracticeCandidate(ok),true);
  assert.equal(discardPracticeCandidate(ok),false);
  for (const denied of [ok, null, 'audio-unavailable', {...ok},
    candidate(BTI,'guide',report,false), candidate(BTI,'transfer',report),
    candidate(VRB,'transfer',makeResonance('guide','numeric-comparison')),
    createPracticeCandidate(BTI,'guide',report)]) {
    assert.equal(save(s,denied).status,'invalid-candidate');
  }
  assert.deepEqual(s.writes, []);
});
test('invalid model grade, malformed fields, relabeled route and a false pass are refused', () => {
  const valid = makeResonance('guide','audio-comparison');
  const invalidReal = resonance.grade('guide',{caseId:'guide',axis:'f2',f1:200,f2:1680});
  assert.equal(invalidReal.checks.integrity,false);
  assert.equal(candidate(VRB,'guide',invalidReal),null);
  assert.equal(candidate(VRB,'guide',{...valid,evidence:'notated'}),null);
  assert.equal(candidate(BTI,'guide',{...makeInterlock('guide','notated'),evidence:'numeric-comparison'}),null);
  assert.equal(candidate(VRB,'guide',{...valid,hearingVerified:true}),null);
  assert.equal(candidate(VRB,'guide',{...valid,pass:false}),null);
  assert.equal(candidate(VRB,'guide',{...valid,checks:{...valid.checks,placement:'true'}}),null);
  assert.equal(candidate(VRB,'guide',{...valid,checks:{...valid.checks,added:true}}),null);
  assert.equal(candidate(VRB,'guide',{...valid,rows:[valid.rows[0],{id:'n2',midi:1}]}),null);
});
test('genuine eligible wrong score remains needs-revision (not equivalent to absent, or mastery)', () => {
  const s = makeStorage();
  const wrong = makeInterlock('transfer','audio-comparison',false);
  assert.equal(wrong.checks.integrity,true);
  assert.equal(wrong.checks.cue,false);
  assert.equal(wrong.checks.pitch,true);
  assert.equal(wrong.checks.count,true);
  assert.equal(save(s,candidate(BTI,'transfer',wrong)).record.result,'needs-revision');
  assert.equal(readPracticeReceipts(s,BTI).records[0].phase,'transfer');
});
test('creating a candidate never writes; one confirmed write consumes it and only latest exact slot replaces', () => {
  const s = makeStorage({[key(VRB,'transfer')]:raw(VRB,'transfer')});
  const report = makeResonance('guide','numeric-comparison');
  const first = candidate(VRB,'guide',report);
  assert.deepEqual(s.writes, []);
  assert.equal(save(s,first).status,'saved');
  assert.equal(save(s,first,NOW+1).status,'invalid-candidate');
  const second = candidate(VRB,'guide',makeResonance('guide','audio-comparison',false));
  assert.equal(save(s,second,NOW+60000).status,'saved');
  assert.deepEqual(s.writes.map(([,k])=>k),[key(VRB,'guide'),key(VRB,'guide')]);
  assert.equal(s.data.get(key(VRB,'transfer')),raw(VRB,'transfer'));
  const r = readPracticeReceipts(s,VRB).records[0];
  assert.equal(r.route,'completed-comparison');
  assert.equal(r.result,'needs-revision');
  assert.equal(r.savedAt,NOW+60000);
  assert.deepEqual(Object.keys(JSON.parse(s.data.get(key(VRB,'guide')))).sort(),
    ['caseRevision','phase','result','room','route','savedAt','version']);
});
test('invalid or unrepresentable timestamps cannot write or consume an eligible candidate', () => {
  const s = makeStorage();
  const chosen = candidate(VRB,'guide',makeResonance('guide','audio-comparison'));
  for (const value of [-1,Date.UTC(2023,11,31),Date.UTC(2100,0,1),NOW+.5,NaN,'2027-01-06',null])
    assert.equal(save(s,chosen,value).status,'invalid-date');
  assert.deepEqual(s.writes,[]);
  assert.equal(save(s,chosen).status,'saved');
});
test('missing, corrupt, oversize, wrong-case/revision and excessive-field values remain unscored and unmodified', () => {
  for (const bad of ['{', 'null', 'not JSON', ' '.repeat(PRACTICE_RECEIPT_MAX_CHARS)+raw(VRB,'guide'),
    raw(VRB,'guide',{version:2}),raw(VRB,'guide',{caseRevision:'M199-v2'}),
    raw(VRB,'guide',{phase:'transfer'}),raw(VRB,'guide',{room:BTI}),
    raw(VRB,'guide',{route:'notated-reference'}),raw(VRB,'guide',{result:'mastered'}),
    raw(VRB,'guide',{savedAt:1}),raw(VRB,'guide',{device:'should never be retained'}),
    raw(VRB,'guide',{answer:[520,1680]})]) {
    const s = makeStorage({[key(VRB,'guide')]:bad, [key(VRB,'transfer')]:raw(VRB,'transfer')});
    const viewed = readPracticeReceipts(s,VRB);
    assert.equal(viewed.status,'ok');
    assert.deepEqual(viewed.unreadable,['guide']);
    assert.deepEqual(viewed.records.map(x=>x.phase),['transfer']);
    assert.equal(s.data.get(key(VRB,'guide')),bad);
    assert.deepEqual(s.writes,[]);
  }
});
test('blocked storage differs from no exercise record; a failed save can retry explicitly', () => {
  const s = makeStorage({[key(VRB,'transfer')]:raw(VRB,'transfer')});
  const k = key(VRB,'guide'), checked = candidate(VRB,'guide',makeResonance('guide','audio-comparison'));
  s.blockedRead.add(k);
  assert.equal(readPracticeReceipts(s,VRB).status,'unavailable');
  assert.equal(readPracticeReceipts(s,VRB).records.length,1);
  assert.equal(readPracticeReceipts(null,VRB).status,'unavailable');
  s.blockedRead.delete(k);
  s.blockedWrite.add(k);
  assert.equal(save(s,checked).status,'unavailable');
  assert.equal(s.data.size,1);
  s.blockedWrite.delete(k);
  s.ignoredWrite.add(k);
  assert.equal(save(s,checked).status,'unavailable');
  s.ignoredWrite.delete(k);
  assert.equal(save(s,checked).status,'saved');
});
test('explicit clear touches only two keys in the intended room and reports partial storage denial', () => {
  const s = makeStorage({[key(VRB,'guide')]:'invalid', [key(VRB,'transfer')]:raw(VRB,'transfer'),
    [key(BTI,'guide')]:raw(BTI,'guide'),[ATLAS_KEY]:'unchanged',[JOURNEY_KEY]:'unchanged',unrelated:'keep'});
  assert.deepEqual(clearPracticeReceipts(s,'bogus'),{status:'invalid-room',cleared:[],pending:[]});
  s.blockedRemove.add(key(VRB,'guide'));
  assert.deepEqual(clearPracticeReceipts(s,VRB),{status:'partial',cleared:['transfer'],pending:['guide']});
  s.blockedRemove.clear();
  assert.deepEqual(clearPracticeReceipts(s,VRB),{status:'cleared',cleared:['guide','transfer'],pending:[]});
  assert.deepEqual([...s.data.keys()],[key(BTI,'guide'),ATLAS_KEY,JOURNEY_KEY,'unrelated']);
  assert.deepEqual(clearPracticeReceipts(null,VRB),{status:'unavailable',cleared:[],pending:['guide','transfer']});
});
test('existing Atlas and portable v1 stay byte-identical, and showcase cannot read/credit pilot rooms', () => {
  const atlas = {last:VRB,visits:[VRB],bookmarks:[],rehearsals:[]}, s = makeStorage({[ATLAS_KEY]:JSON.stringify(atlas)});
  const before = exportLocalSave(s);
  const saved = save(s,candidate(VRB,'guide',makeResonance('guide','numeric-comparison')));
  assert.equal(saved.status,'saved');
  assert.equal(exportLocalSave(s),before);
  const incoming = encodeSave({format:'overtone-portable-save',version:1,academy:null,atlas:{...atlas,last:BTI,visits:[BTI,VRB]}});
  assert.equal(replaceLocalSave(s,previewImport(s,incoming)),true);
  assert.ok(s.getItem(RECOVERY_KEY));
  assert.equal(exportLocalSave(s),incoming);
  assert.equal(readPracticeReceipts(s,VRB).records[0].route,'numeric-reference');
  const rooms = atlasRooms(FIELD_STUDIES), legacyWithForeignField = {...atlas, receipts:[saved.record]};
  assert.deepEqual(readAtlas(legacyWithForeignField,rooms),atlas);
  assert.throws(()=>encodeSave({format:'overtone-portable-save',version:1,academy:null,atlas:legacyWithForeignField}));
  const token = '0123456789abcdef01234567', sh = newShowcase(token);
  assert.deepEqual(recordShowcase(sh,token,VRB),sh);
  assert.deepEqual(recordShowcase(sh,token,BTI),sh);
});
