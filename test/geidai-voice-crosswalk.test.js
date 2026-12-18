import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const load=(f)=>JSON.parse(readFileSync(new URL('../docs/'+f,import.meta.url),'utf8'));
const data=load('geidai-voice-2026.json'),schema=load('geidai-voice-2026.schema.json');
const source=new Map(data.sources.map(e=>[e.id,e])),project=new Map(data.project.map(e=>[e.id,e]));
const EXACT_REQUIRED=[
 ['voice-applied',32,[8,8,4,4,4,4]],
 ['chorus',12,[4,4,4]],['graduation-performance',4,[4]],['internal-performance',2,[2]],
 ['solfege-a',8,[2,2,2,2]],['secondary-piano-i',2,[1,1]],['theory-i',4,[4]]
];
const EXACT_CHOICES=['ensemble-a','ensemble-b','opera-fundamentals','opera-practicum','vocal-repertoire-studies',
 'body-technique','stage-diction','theory-ii','classical-dance','secondary-practical','solfege-b'];
const allKeys=(o,p='')=>Object.entries(o).flatMap(([k,v])=>{
 if(Array.isArray(v))return [[p+k,v],...v.flatMap((a,i)=>a&&typeof a==='object'?allKeys(a,p+k+'.'+i+'.'):[])];
 return v&&typeof v==='object'?[[p+k,v],...allKeys(v,p+k+'.')]:[[p+k,v]];
});
const refs=(xs)=>xs.forEach(x=>assert.ok(source.has(x),'Unknown official reference '+x));

test('dataset is frozen to one 2026 undergraduate pathway; policy cannot emit a percentage or denominators',()=>{
 assert.equal(data.id,'GEIDAI-UG-VOICE-2026R8');
 assert.deepEqual([data.program.institution,data.program.division,data.program.name],['東京藝術大学','音楽学部','声楽科']);
 assert.deepEqual([data.program.entryYear,data.program.referenceYear,data.program.normalYears],[2026,2026,4]);
 assert.equal(data.program.level,'undergraduate');
 assert.ok(data.program.excluded.some(s=>s.includes('大学院')));
 assert.ok(data.program.excluded.some(s=>s.includes('他大学')));
 assert.ok(data.program.excluded.some(s=>s.includes('2025年度以前')));
 assert.equal(data.policy.atomsAreProjectLocal,true);
 assert.equal(data.policy.degreeCompletionMeasured,false);
 assert.equal(data.policy.studentPerformanceMeasured,false);
 assert.equal(data.policy.localCasesNeverSubstituteForFacultyOrRecital,true);
 assert.deepEqual(allKeys(data).filter(([k])=>/percent|denominator|coverageRate|creditEquivalent/i.test(k)),
  [['policy.coveragePercentage',null],['policy.coverageDenominator',null]]);
 assert.ok(data.atoms.every(r=>r.degreeCredit===false&&r.assignmentVerified===false));
});

test('seven exact compulsory rows reconcile 64; common and choice budgets reconcile 124 without crediting games',()=>{
 assert.deepEqual(data.required.map(r=>[r.id,r.credits,r.sequence]),EXACT_REQUIRED);
 for(const row of data.required){
  assert.equal(row.sequence.reduce((s,n)=>s+n,0),row.credits);
  assert.equal(row.sourceRef,'G26');
 }
 assert.equal(data.required.reduce((s,r)=>s+r.credits,0),64);
 const {required,specialtyChoiceBudget,common,total,commonBreakdown}=data.credits;
 assert.deepEqual([required,specialtyChoiceBudget,common,total],[64,28,32,124]);
 assert.deepEqual(Object.values(commonBreakdown),[16,12,4]);
 assert.equal(Object.values(commonBreakdown).reduce((s,x)=>s+x,0),common);
 assert.equal(required+specialtyChoiceBudget+common,total);
 assert.equal(data.required.find(x=>x.id==='secondary-piano-i').yearBand,'Y1, both semesters');
});

test('electives, prerequisite, early approval and recommended history are retained but not cloned into required',()=>{
 assert.deepEqual(data.choices.map(r=>r.id),EXACT_CHOICES);
 assert.ok(data.choices.every(r=>!data.required.some(x=>x.id===r.id)&&!r.mandatory));
 const sum=data.choices.flatMap(r=>r.printedCredits??[]).reduce((s,n)=>s+n,0);
 assert.ok(sum>data.credits.specialtyChoiceBudget);
 const songs=data.choices.find(x=>x.id==='vocal-repertoire-studies');
 assert.deepEqual(songs.printedCreditRange,[2,16]);assert.deepEqual(songs.families,
  ['French art song','Spanish art song','Russian art song','German art song']);
 assert.match(data.choices.find(x=>x.id==='opera-practicum').observed,/I Y3; II Y4;.*prerequisite/);
 assert.equal(data.conditions.earlyGraduation.automatic,false);
 assert.equal(data.conditions.earlyGraduation.doesNotWaivePerformance,true);
 assert.equal(data.conditions.graduationExam.chapterArticle,14);
 assert.equal(data.conditions.graduationExam.medium,'real-performance');
 assert.deepEqual(data.conditions.exclusions.items,['classical dance','survey of orchestration','counterpoint']);
 assert.equal(data.recommendation.note,6);assert.equal(data.recommendation.mandatory,false);
 assert.ok(data.recommendation.families.some(s=>s.includes('opera history')));
});

test('older handbook and conflicting admissions claims cannot overwrite 2026 course names, years or evidence',()=>{
 const changes=new Map(data.editionFindings.map(r=>[r.id,r]));
 assert.match(changes.get('old-instrument').prior,/instrumental practice.+piano II/);
 assert.equal(changes.get('old-instrument').current,'2026 two-credit compulsory secondary piano I.');
 assert.deepEqual(changes.get('old-instrument').refs,['G25','G26']);
 assert.match(changes.get('old-coaching').prior,/2–8-credit.*Korrepetition/);
 assert.match(changes.get('old-coaching').decision,/No assertion.*discontinued/);
 assert.ok(!data.choices.some(row=>/コレペティツィオーン|声楽実習Ⅰ/.test(row.label)));
 assert.match(changes.get('chorus-years').prior,/Y1–Y4/);
 assert.match(changes.get('chorus-years').current,/Y1–Y3/);
 assert.equal(data.required.find(x=>x.id==='chorus').yearBand,'Y1–Y3');
 assert.match(data.choices.find(x=>x.id==='ensemble-a').observed,/A Y3/);
 assert.match(data.choices.find(x=>x.id==='ensemble-b').observed,/B Y4/);
 assert.match(changes.get('oratorio-summary').current,/No separate compulsory oratorio/);
 assert.match(data.choices.find(x=>x.id==='stage-diction').observed,/Y3–4.*no syllabus subject inferred/);
 assert.equal(data.syllabusDetail.year,2026);assert.equal(data.syllabusDetail.status,'not-verified');
 assert.ok(data.syllabusDetail.observed.some(x=>x.includes('HTTP 503')));
 assert.equal(data.syllabusDetail.institutionAssignmentKnown,false);
});

test('program references, isolated credit rows, atoms and exact evidence states are referentially closed',()=>{
 assert.equal(new Set(data.sources.map(x=>x.id)).size,data.sources.length);
 assert.equal(new Set(data.project.map(x=>x.id)).size,data.project.length);
 assert.equal(new Set(data.atoms.map(x=>x.id)).size,data.atoms.length);
 const ids=new Set([...data.required,...data.choices].map(x=>x.id));
 ['recommended-history','common-education','language-i','language-ii'].forEach(x=>ids.add(x));
 for(const row of data.atoms){
  refs([row.sourceRef]);assert.ok(row.rows.every(id=>ids.has(id)));
  assert.ok(row.human.trim().length>0&&row.observable.trim().length>0);
  const expected={'local-slice':'pinned-local','pending-slice':'pending-at-pin'}[row.state];
  if(expected){
   assert.ok(row.routes.length>0);
   assert.ok(row.routes.every(m=>project.get(m)?.state===expected));
  }else assert.deepEqual(row.routes,[]);
 }
 refs(data.required.map(x=>x.sourceRef));refs(data.editionFindings.flatMap(e=>e.refs));
 refs(Object.values(data.conditions).map(e=>e.sourceRef));
 refs([data.syllabusDetail.officialIndexRef,data.recommendation.sourceRef,data.credits.specialtyChoiceSourceRef]);
 for(const id of ['phrase-gallery','choir-tuning-loft','release-keys','lyric-prosody-stage','clef-listening-passage','duet-blocking-studio'])
  assert.equal(project.get(id).state,'pinned-local');
 for(const id of ['italian-diction-gate','vowel-resonance-bridge'])assert.equal(project.get(id).state,'pending-at-pin');
 for(const id of ['graduation-performance','internal-performance'])assert.ok(data.atoms.some(e=>e.rows.includes(id)&&e.state==='human-only'));
 assert.ok(data.atoms.some(e=>e.id==='V02-live-voice'&&e.state==='human-only'));
 assert.match(data.snapshot.commit,/^[0-9a-f]{40}$/);assert.equal(data.snapshot.lastMilestone,'M198');
});

test('exact sources and JSON schema guard publication boundaries independently of course count',()=>{
 assert.deepEqual(Object.keys(data).sort(),[...schema.required].sort());
 assert.equal(schema.properties.required.maxItems,7);
 assert.equal(schema.properties.policy.properties.coveragePercentage.type,'null');
 assert.equal(schema.properties.proposedNext.properties.status.const,'proposal-only');
 assert.equal(schema.$defs.atom.properties.degreeCredit.const,false);
 assert.equal(source.get('G26').sha256,'1a066bfabda11c9c68658e20ec69f23c93a8bc41d882bf4159d4ab66d6d0ecb9');
 assert.equal(source.get('G25').sha256,'b06eef4c2dbdf1832c040c1b6c287ad8ce23705a44ab9a840d371f66acfe02c8');
 assert.match(source.get('G25').locator,/PDF p\.25/);
 assert.doesNotMatch(source.get('G25').locator,/印刷 p\./);
 assert.equal(source.get('TIME').sha256,'ef527b3ae31a870edba08a1d9fd5aa7188d4a30b762c81525be53075b5468de4');
 assert.equal(source.get('APP').sha256,'7fbb360fa9c7df5afb529fd45d1a715b30c7fb755b75ec6b1f0a322e2d68fd47');
 assert.ok(data.sources.every(s=>s.url.startsWith('https://')&&s.locator.trim().length));
});

test('priority French proposal is correctly bounded, distinct and cannot appear as delivered or an exact assignment',()=>{
 const p=data.proposedNext;
 assert.equal(p.milestone,'M202');assert.equal(p.status,'proposal-only');assert.equal(p.evidenceRoute,null);
 assert.equal(p.institutionalAssignmentKnown,false);assert.equal(p.usesHumanAudio,false);assert.equal(p.validatesPronunciation,false);
 refs([...p.programRefs,...p.languageRefs]);
 assert.ok(p.sourceRows.every(id=>data.choices.some(r=>r.id===id)));
 assert.deepEqual([p.guide.use,p.guide.protect],['les hommes','les harpes']);
 assert.equal(source.get('ACA').url,'https://www.academie-francaise.fr/lharceleur-ou-le-harceleur');
 assert.ok(p.languageRefs.includes('ACA'));
 assert.deepEqual([p.transfer.use,p.transfer.protect],['les hivers','les hiboux']);
 assert.deepEqual([p.guide.pitchMidi.length,p.transfer.pitchMidi.length],[2,3]);
 for(const plan of [p.guide,p.transfer]){
  assert.equal(plan.vowelOnsetsMs.length,plan.pitchMidi.length);
  for(const [lo,hi] of plan.allowedNoiseMs){
   assert.equal(hi-lo,60);
   assert.ok(lo>plan.vowelOnsetsMs[0]&&hi<plan.vowelOnsetsMs[1]&&plan.lengthMs>plan.vowelOnsetsMs.at(-1));
  }
 }
 assert.match(p.negative,/exactly one consonant marker/i);
 assert.ok(data.atoms.some(e=>e.state==='missing-software'&&e.rows.includes('stage-diction')&&e.routes.length===0));
 assert.ok(!data.project.some(e=>e.id===p.id));
});
