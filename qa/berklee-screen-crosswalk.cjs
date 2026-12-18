const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const primaryCourseIds = ['FILM-200','SCRN-202','SCRN-240','CP-215','FILM-205','FILM-207','FILM-305','FILM-340','FILM-307','FILM-351','FILM-405','FILM-407','FILM-487','SCRN-491'];
const electiveIds = ['ADVANCED-ELECTIVE','MAJOR-ELECTIVE'];
const publishedCoRequisiteClusters = [['SCRN-202','SCRN-240'],['FILM-205','FILM-207'],['FILM-305','FILM-307','FILM-340'],['FILM-405','FILM-407']];
const nonempty = v => typeof v === 'string' && v.trim().length > 0;
function audit(data, rooms, pilotByCriterion) {
  assert.equal(data.id,'BERKLEE-BM4.FILM-2026F');
  assert.equal(data.catalogYear,'2026F');
  assert.equal(data.degreeCoverage,null,'Do not infer degree coverage from route links');
  assert.equal(data.creditsAwardedByGame,0,'Crosswalk must not award credits');
  assert.ok(nonempty(data.scope));
  for (const url of Object.values(data.sources)) {
    const source=new URL(url);assert.equal(source.hostname,'college.berklee.edu');assert.equal(source.protocol,'https:');
  }
  assert.ok(data.sources.degreeGrid.endsWith('/2026f-film-and-media-scoring-degree-grid.pdf'));
  const {major,majorSpecificMixed,musicCoreRemainder,liberalArtsRemainder,generalElectives,total}=data.creditAccounting;
  assert.deepEqual([major,majorSpecificMixed,musicCoreRemainder,liberalArtsRemainder,generalElectives,total],[32,22,35,24,7,120]);
  assert.equal(major+majorSpecificMixed+musicCoreRemainder+liberalArtsRemainder+generalElectives,total);
  assert.deepEqual(data.majorRequirements.map(row=>row.id),[...primaryCourseIds,...electiveIds]);
  assert.equal(data.majorRequirements.reduce((sum,row)=>sum+row.credits,0),major);
  for (const row of data.majorRequirements) {
    assert.equal(row.credits,2);
    assert.ok(nonempty(row.skillHint)&&nonempty(row.missingEvidence));
    assert.equal(row.kind,electiveIds.includes(row.id)?'slot':'course');
    if (row.kind==='slot')assert.equal(row.relatedPilot,null,'Elective slots cannot be credited to a game room');
    if (row.relatedPilot!==null)assert.ok(rooms.has(row.relatedPilot),'Unregistered room '+row.relatedPilot);
    if (row.specialistCriterion!==null) assert.equal(pilotByCriterion.get(row.specialistCriterion),row.relatedPilot,'Link must resolve to the published pilot for criterion: '+row.specialistCriterion);
  }
  assert.deepEqual(data.coRequisiteClusters,publishedCoRequisiteClusters);
  assert.deepEqual(data.publishedProgramOutcomes.map(({id})=>id),Array.from({length:9},(_,i)=>'FILM-O0'+(i+1)));
  const counts={sample:0,gap:0,field:0};
  for (const outcome of data.publishedProgramOutcomes){
    assert.ok(nonempty(outcome.skill)&&nonempty(outcome.requiredEvidence));
    assert.ok([...primaryCourseIds,'COND-217'].includes(outcome.courseAnchor));
    assert.ok(Object.hasOwn(counts,outcome.state));counts[outcome.state]++;
    if (outcome.state==='sample')assert.ok(rooms.has(outcome.room));
    else assert.equal(outcome.room,null);
  }
  for (const value of Object.values(data.outOfGame))assert.ok(nonempty(value));
  return {id:data.id,catalog:data.catalogYear,distinctRequiredCourses:primaryCourseIds.length,electiveSlots:electiveIds.length,
    programOutcomes:counts,degreeCoverage:null,gameCredits:0};
}
async function run(root=resolve(__dirname,'..')){
  const file=p=>resolve(root,p);
  const load=p=>JSON.parse(readFileSync(file(p),'utf8'));
  const specialist=load('docs/specialist-acceptance.json');
  const {FIELD_STUDIES}=await import(pathToFileURL(file('src/field-studies.js')).href);
  return audit(load('docs/berklee-screen-2026f.json'),new Set(FIELD_STUDIES.map(x=>x.id)),
    new Map(specialist.tracks.flatMap(t=>t.criteria).filter(x=>x.state==='pilot').map(x=>[x.id,x.evidenceRoute])));
}
if(require.main===module)run().then(report=>console.log(JSON.stringify(report))).catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={audit,run};
