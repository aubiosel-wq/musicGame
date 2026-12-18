const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const PROGRAM = 'https://catalog.juilliard.edu/preview_program.php?catoid=75&poid=6855&returnto=8696';
const CATALOG = 'https://catalog.juilliard.edu/index.php?catoid=75';
const roomId = (x) => typeof x === 'string' && /^[a-z][a-z0-9-]+$/.test(x);
const text = (x) => typeof x === 'string' && x.trim();
const groups = {
  'first-year':'sample-only',
  applied:'human-required', jury:'human-required', recital:'human-required', chamber:'human-required',
  'ear-training':'sample-only', theory:'sample-only', 'theory-choice':'institution-choice',
  history:'sample-only', 'history-choice':'institution-choice', 'keyboard-skills':'sample-only',
  'piano-topics':'gap', 'piano-performance':'human-required', 'piano-forum':'human-required',
  'piano-literature':'gap', 'liberal-arts':'out-of-product',
};
const subjectRows = [
  ['JUILL 101','JUILL 102','ETMUS 111-112','THMUS 111','THMUS 211','MHMUS 111','MSMUS 100','MSMUS 110','LARTS 102','LARTS 111'],
  ['ETMUS 211-212','THMUS 311','THMUS 411','MHMUS 211','MHMUS 311','KSMUS 111-112','MLMUS 133-134','MSMUS 221-222','LARTS 112','LARTS 000'],
  ['CMENS 500-0','THMUS 511','THMUS E500','MHMUS 000','KSMUS 211','MLMUS 233-234','MSMUS 321-322','LARTS 000-0'],
  ['CMENS 500-0','THMUS 500E','MHMUS 000',null,'MLMUS 333-334','MSMUS 421-422','LARTS 000-0'],
];
const creditSignatures = [
  ['1x1','1x1','2x2','3x1','3x1','3x1','1x1','1x1','3x1','3x1'],
  ['2x2','3x1','3x1','3x1','3x1','2x2','2x2','1x2','3x1','3x1'],
  ['4x1','3x1','3x1','6x1','2x1','2x2','1x2','6x1'],
  ['4x1','3x1','3x1','1x1','2x2','1x2','6x1'],
];
const allowedSpecialist = new Map([
  ['keyboard-voicelab','qa/keyboard-voicelab.cjs'],
  ['release-handoff','qa/release-handoff.cjs'],
]);
const reviewedEvidence = {
  'first-year':['release-handoff'],
  'ear-training':['C02.01','C02.05'],
  theory:['C04.01','C04.08','C05.01'],
  history:['C05.06','C05.07'],
  'keyboard-skills':['C03.06','C03.07','C03.03','keyboard-voicelab'],
};
const kindByCode = (code) => code === null ? 'performance-event'
  : /^LARTS 000|^MHMUS 000|^THMUS (?:E500|500E)$/.test(code) ? 'choice-slot' : 'course';
function groupByCode(code) {
  if (code === null) return 'recital';
  if (code === 'MSMUS 100') return 'piano-topics';
  if (code === 'MHMUS 000') return 'history-choice';
  if (/^THMUS (?:E500|500E)$/.test(code)) return 'theory-choice';
  const prefix = code.split(' ')[0];
  return { JUILL:'first-year',ETMUS:'ear-training',THMUS:'theory',MHMUS:'history',
    MSMUS:'piano-performance',LARTS:'liberal-arts',KSMUS:'keyboard-skills',MLMUS:'piano-literature',CMENS:'chamber' }[prefix];
}

function audit(data, roomMap, coreMap, sourceExists = () => true) {
  assert.deepEqual(Object.keys(data).sort(), [
    'accounting','admissionCohort','annualRequirements','catalogEdition','chamberRule','checkedOn',
    'creditsAwardedByGame','degreeCoverage','gameEvidenceScope','id','nextPlayableGap','officialProgramAtomDenominator',
    'opportunitiesNotDegreeRequirements','projectMappings','schemaVersion','sources','track','yearPlan',
  ].sort(), 'Unexpected claim fields');
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.id, 'JUILLIARD-PIANO-BM-CATALOG-2026-27');
  assert.equal(data.catalogEdition, '2026–2027');
  assert.equal(data.admissionCohort, null, 'Do not infer admission cohort');
  assert.equal(data.track, 'College Division / Piano, BM');
  assert.equal(data.degreeCoverage, null, 'Degree coverage must remain unknown');
  assert.equal(data.officialProgramAtomDenominator, null, 'No catalog atom denominator');
  assert.equal(data.creditsAwardedByGame, 0, 'No game credits');
  assert.ok(text(data.gameEvidenceScope));
  assert.equal(data.sources.program, PROGRAM);
  assert.equal(data.sources.catalogIndex, CATALOG);
  assert.equal(new Date(data.checkedOn).toISOString().slice(0, 10), data.checkedOn);
  for (const url of Object.values(data.sources)) {
    const parsed = new URL(url);
    assert.equal(parsed.protocol, 'https:');
    assert.ok(['catalog.juilliard.edu', 'www.juilliard.edu'].includes(parsed.hostname));
  }

  assert.deepEqual(data.yearPlan.map(({ year }) => year), [1,2,3,4]);
  assert.deepEqual(data.annualRequirements.map(({ id, code }) => [id, code]), [
    ['APPLIED','PNKMU 100'], ['JURY',null], ['FORUM','MSMUS 533R-534R'],
  ]);
  for (const row of data.annualRequirements) {
    assert.deepEqual(row.years, [1,2,3,4]);
    assert.equal(row.group, { APPLIED:'applied', JURY:'jury', FORUM:'piano-forum' }[row.id]);
  }
  const [applied, jury, forum] = data.annualRequirements;
  assert.deepEqual([applied.listedCreditsPerTerm, applied.privateLessonsPerTerm, applied.minutesPerLesson], [5,15,60]);
  assert.equal(jury.listedCreditsPerTerm, null);
  assert.equal(jury.frequency, 'each-residency-year-end-of-spring');
  assert.equal(forum.listedCreditsPerTerm, 0);

  const used = new Set(), grouped = new Set(data.annualRequirements.map(({ group }) => group));
  const visible = data.yearPlan.map(({ year, lines }, i) => {
    assert.deepEqual(lines.map(({ code }) => code), subjectRows[i], 'Catalog rows changed or duplicated');
    assert.deepEqual(lines.map((row) => row.listedCredits + 'x' + row.termsForVisibleArithmetic), creditSignatures[i]);
    for (const row of lines) {
      assert.ok(!used.has(row.id) && new RegExp('^Y' + year + '-').test(row.id), 'Duplicate or misdated row');
      used.add(row.id);
      assert.ok(text(row.titleZh) && Object.hasOwn(groups, row.group));
      grouped.add(row.group);
      assert.equal(row.kind, kindByCode(row.code));
      assert.equal(row.group, groupByCode(row.code), 'Course group changed');
    }
    return applied.listedCreditsPerTerm * 2 + lines.reduce((sum, row) => sum + row.listedCredits * row.termsForVisibleArithmetic, 0);
  });
  const printed = data.yearPlan.map(({ printedTotal }) => printedTotal);
  assert.deepEqual(printed, [33,42,42,35]);
  assert.deepEqual(data.accounting.printedYearTotals, printed);
  assert.equal(data.accounting.printedDegreeCredits, 152);
  assert.equal(printed.reduce((sum, n) => sum + n, 0), data.accounting.printedDegreeCredits);
  assert.deepEqual(visible, [33,42,40,33]);
  assert.deepEqual(data.accounting.visibleLineYearTotals, visible);
  assert.equal(data.accounting.visibleLineTotal, visible.reduce((sum, n) => sum + n, 0));
  assert.deepEqual(data.accounting.unreconciledCreditsByYear, printed.map((n, i) => n - visible[i]));
  assert.equal(data.accounting.reconciliation, 'unresolved-from-visible-program-page');
  assert.equal(data.accounting.printedCreditsAreGameDenominator, false);
  assert.deepEqual(data.chamberRule, {
    requiredCredits:8, yearCredits:{3:4,4:4}, optionalDuoChamberMaxYears:1,
    optionalDuoPianoMaxSemestersWithinDuo:1, duoPianoCatalogReference:'CMENS 561-562', substitutionAddsCredits:false,
  });
  const chamberRows = data.yearPlan.flatMap(({ year, lines }) => lines.filter(({ group }) => group === 'chamber')
    .map((row) => [year, row.listedCredits]));
  assert.deepEqual(chamberRows, [[3,4],[4,4]]);
  assert.deepEqual(data.opportunitiesNotDegreeRequirements.map(({ id, type }) => [id, type]), [
    ['OPP-CONCERTO','department-opportunity'], ['OPP-ADDITIONAL-RECITAL','department-opportunity'], ['OPP-DUO-OPTION','conditional-substitution'],
  ]);
  for (const item of data.opportunitiesNotDegreeRequirements) {
    assert.deepEqual(Object.keys(item).sort(), ['id','note','type']);
    assert.ok(text(item.note) && !used.has(item.id));
  }

  assert.deepEqual(grouped, new Set(Object.keys(groups)), 'Grouping must cover plan lines, not invent categories');
  assert.deepEqual(data.projectMappings.map(({ group }) => group).sort(), Object.keys(groups).sort(),
    'Each catalog category gets one crosswalk, not a new coverage count');
  const retained = new Set();
  for (const mapping of data.projectMappings) {
    assert.equal(mapping.state, groups[mapping.group]);
    assert.ok(text(mapping.boundary));
    assert.deepEqual(Object.keys(mapping).sort(), ['boundary','evidence','group','state']);
    assert.equal(mapping.evidence.length > 0, mapping.state === 'sample-only', 'Only bounded software samples can reference assessed rooms');
    const identities = [];
    for (const evidence of mapping.evidence) {
      assert.ok(roomId(evidence.room) && roomMap.has(evidence.room), 'Unregistered room');
      const target = roomMap.get(evidence.room);
      assert.ok(sourceExists(target.file), 'Registered page file missing');
      let identity;
      if (evidence.kind === 'scoped-core-sample') {
        assert.deepEqual(Object.keys(evidence).sort(), ['kind','outcomeId','room']);
        const core = coreMap.get(evidence.outcomeId);
        assert.ok(core && core.route.id === evidence.room && core.status === 'software-assessed', 'Core sample must resolve to its own route');
        assert.ok(core.evidence?.unit?.file && core.evidence?.browser?.file &&
          sourceExists(core.evidence.unit.file) && sourceExists(core.evidence.browser.file), 'Missing existing Core sample tests');
        identity = evidence.outcomeId;
      } else {
        assert.equal(evidence.kind, 'specialist-sample');
        assert.deepEqual(Object.keys(evidence).sort(), ['kind','room','verificationFile']);
        assert.equal(evidence.verificationFile, allowedSpecialist.get(evidence.room));
        assert.ok(sourceExists(evidence.verificationFile), 'Specialist fixture missing');
        identity = evidence.room;
      }
      assert.ok(!retained.has(identity), 'Do not duplicate game evidence to inflate the crosswalk');
      retained.add(identity);
      identities.push(identity);
    }
    assert.deepEqual(identities, reviewedEvidence[mapping.group] ?? [], 'Only reviewed local evidence matches this catalog category');
  }
  assert.deepEqual(data.nextPlayableGap, {
    state:'pilot', sourceCourse:'KSMUS 111-112', titleZh:'数字低音织谱台', unregistered:false, room:'figured-bass-workshop',
    relatedButNotEquivalent:['functional-keyboard','harmony-forge','keyboard-voicelab'], coreCountDelta:0, gameCredits:0,
  });
  assert.ok(roomMap.has(data.nextPlayableGap.room) && sourceExists('qa/figured-bass-workshop.cjs'), 'Missing figured-bass pilot proof');
  for (const room of data.nextPlayableGap.relatedButNotEquivalent) assert.ok(roomMap.has(room));
  return { id:data.id, program:PROGRAM, printedDegreeCredits:152, visibleLineCredits:data.accounting.visibleLineTotal,
    unreconciledByYear:data.accounting.unreconciledCreditsByYear, requiredChamberCredits:8, catalogAtoms:null, degreeCoverage:null,
    gameCredits:0, newCoreOutcomes:0 };
}

async function run(root = resolve(__dirname,'..')) {
  const file = (path) => resolve(root, path);
  const load = (path) => JSON.parse(readFileSync(file(path),'utf8'));
  const { FIELD_STUDIES } = await import(pathToFileURL(file('src/field-studies.js')).href);
  const core = load('docs/core-outcomes.json');
  assert.equal(core.scope.id, 'OVT-CORE-2026.12-v1');
  assert.equal(core.scope.fixedOutcomeCount, 72);
  return audit(load('docs/juilliard-piano-bm-2026-27.json'), new Map(FIELD_STUDIES.map((room) => [room.id,room])),
    new Map(core.outcomes.map((outcome) => [outcome.id,outcome])), (path) => existsSync(file(path)));
}
if (require.main === module) run().then((result) => console.log(JSON.stringify(result))).catch((error) => {
  console.error(error.message); process.exitCode = 1;
});
module.exports = { audit, run };
