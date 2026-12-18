import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import checker from '../qa/berklee-screen-crosswalk.cjs';

const load=()=>JSON.parse(readFileSync(new URL('../docs/berklee-screen-2026f.json',import.meta.url),'utf8'));
const roomSet=scope=>new Set([...scope.majorRequirements.map(x=>x.relatedPilot),...scope.publishedProgramOutcomes.map(x=>x.room)].filter(Boolean));
const map=scope=>new Map(scope.majorRequirements.filter(x=>x.specialistCriterion!==null).map(x=>[x.specialistCriterion,x.relatedPilot]));
test('official grid crosswalk resolves the guided room references without award claim',async()=>{
 const report=await checker.run();
 assert.equal(report.distinctRequiredCourses,14);
 assert.equal(report.electiveSlots,2);
 assert.deepEqual(report.programOutcomes,{sample:6,gap:2,field:1});
 assert.equal(report.degreeCoverage,null);
 assert.equal(report.gameCredits,0);
});
test('rejects FTE and credit inflation, duplicated requirements and unsupported state',()=>{
 const data=load();
 data.creditsAwardedByGame=2;
 assert.throws(()=>checker.audit(data,roomSet(data),map(data)),/not award/);
 data.creditsAwardedByGame=0;
 data.majorRequirements[1].id=data.majorRequirements[0].id;
 assert.throws(()=>checker.audit(data,roomSet(data),map(data)));
 const valid=load();valid.publishedProgramOutcomes[0].state='complete';
 assert.throws(()=>checker.audit(valid,roomSet(valid),map(valid)));
});
test('rejects partial evidence attached to an elective or a nonexistent or unrelated room',()=>{
 const valid=load();valid.majorRequirements.at(-1).relatedPilot='spotting-room';
 assert.throws(()=>checker.audit(valid,roomSet(valid),map(valid)),/Elective slots/);
 const missing=load(),rooms=roomSet(missing);
 rooms.delete('spotting-room');
 assert.throws(()=>checker.audit(missing,rooms,map(missing)),/Unregistered/);
 const mm=map(missing);mm.set('S06.cue-spotting','some-unrelated-room');
 assert.throws(()=>checker.audit(missing,roomSet(missing),mm),/published pilot/);
});
