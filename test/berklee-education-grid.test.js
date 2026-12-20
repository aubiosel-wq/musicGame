import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FIELD_STUDIES} from '../src/field-studies.js';
const d=JSON.parse(readFileSync(new URL('../docs/berklee-education-grid.json',import.meta.url)));
const sum=a=>a.reduce((s,n)=>s+n,0);
test('music education preserves the three observed version labels and four printed PDF totals',()=>{
 assert.deepEqual(d.observedVersions,{pdfFilenameLabel:'2026F',pdfPrintedCatalogYear:'2025F',programPageCurriculumLabel:'2024F',resolvedCohort:null});
 assert.ok(d.sources.grid.endsWith('2026f-music-education-degree-grid.pdf'));
 assert.deepEqual(Object.values(d.gridBlocks),[50,23,35,24]);
 assert.deepEqual(Object.values(d.programPageBlocks),[50,41,43]);
 assert.equal(sum(Object.values(d.programPageBlocks)),134);
 assert.deepEqual(d.semesterTotals,[16,16,16,16,16,15,15,16,6]);
 assert.equal(sum(d.semesterTotals),d.degreeCredits);
 assert.equal(sum(Object.values(d.gridBlocks)),d.degreeCredits);
 assert.deepEqual(d.brassNaming,{grid:{'ISBR-221':'high','ISBR-231':'low'},programPage:{'ISBR-221':'low','ISBR-231':'high'},resolved:null});
});
test('printed planning rows retain choices, four keyboard levels, and credited after-coursework practice separately',()=>{
 const rows=d.educationCoreRows;
 assert.equal(rows.length,24);
 assert.equal(new Set(rows.map(x=>x.row)).size,rows.length);
 assert.equal(sum(rows.flatMap(x=>x.semesters.map(([s,n])=>{assert.ok(s>=2&&s<=9&&Number.isInteger(n)&&n>0);return n;}))),50);
 assert.deepEqual(rows.find(x=>x.row==='ISKB-sequence').courseCodes,['ISKB-221','ISKB-222','ISKB-321','ISKB-322']);
 assert.deepEqual(rows.find(x=>x.row==='elective-slots').semesters,[[3,1],[8,5]]);
 assert.equal(rows.find(x=>x.row==='elective-slots').match,'choice');
 assert.deepEqual(rows.find(x=>x.row==='ME-495').semesters,[[9,6]]);
 for(const id of ['ME-475','ME-495','ENVC-361','PSME-311','PIxx-311-and-312'])assert.equal(rows.find(x=>x.row===id).match,'field');
});
test('all game links are registered, goal mapping is partial, and no qualification or credit is derived',()=>{
 const ids=new Set(FIELD_STUDIES.map(x=>x.id));
 assert.equal(d.statedProgramGoals.length,9);
 assert.equal(new Set(d.statedProgramGoals.map(x=>x.id)).size,9);
 for(const x of [...d.statedProgramGoals,...d.educationCoreRows]){
  assert.ok(['partial','unmapped','field','choice'].includes(x.match));
  assert.equal(x.routes.length>0,x.match==='partial');
  for(const id of x.routes)assert.ok(ids.has(id),id);
 }
 for(const k of ['gameCredits','degreeCoverage','licensureStatus'])assert.equal(d[k],null);
});

test('rote-to-note contributes only a partial ME-211 practice, not fieldwork or credit',()=>{
 const r=d.educationCoreRows.find(x=>x.row==='ME-211');
 assert.deepEqual(r.routes,['rote-to-note-classroom','echo-answer-teaching-studio']);assert.equal(r.match,'partial');
 assert.equal(d.educationCoreRows.find(x=>x.row==='ME-495').match,'field');
 assert.equal(d.gameCredits,null);
});

test('teaching-loop is a bounded ME-152 route without credit or field equivalence',()=>{
 const r=d.educationCoreRows.find(x=>x.row==='ME-152');
 assert.deepEqual(r.routes,['teaching-loop-studio']);assert.equal(r.match,'partial');
 assert.equal(d.educationCoreRows.find(x=>x.row==='ME-495').match,'field');assert.equal(d.gameCredits,null);
});

test('school choir release is partial ME-321 only, not live teaching or credits',()=>{
 const r=d.educationCoreRows.find(x=>x.row==='ME-321');
 assert.deepEqual(r.routes,['school-choir-release-room']);assert.equal(r.match,'partial');
 assert.equal(d.educationCoreRows.find(x=>x.row==='ME-495').match,'field');assert.equal(d.gameCredits,null);
});

test('clarinet register bridge is one partial ME-431 probe with no credit equivalence',()=>{
 const r=d.educationCoreRows.find(x=>x.row==='ME-431');
 assert.deepEqual(r.routes,['clarinet-register-bridge']);assert.equal(r.match,'partial');
 assert.equal(d.educationCoreRows.find(x=>x.row==='ME-495').match,'field');assert.equal(d.gameCredits,null);
});

test('choral repertoire is one bounded ME-383 probe distinct from ME-321',()=>{
 const rows=d.educationCoreRows;
 assert.deepEqual(rows.find(r=>r.row==='ME-383').routes,['choral-repertoire-hall']);
 assert.equal(rows.find(r=>r.row==='ME-383').match,'partial');
 assert.deepEqual(rows.find(r=>r.row==='ME-321').routes,['school-choir-release-room']);
 assert.equal(rows.find(r=>r.row==='ME-495').match,'field');
 assert.equal(d.degreeCoverage,null);
});

test('school instrumental repertoire is one partial score coverage probe only',()=>{
 const rows=d.educationCoreRows;
 assert.deepEqual(rows.find(r=>r.row==='ME-381').routes,['score-coverage-stage']);
 assert.equal(rows.find(r=>r.row==='ME-381').match,'partial');
 assert.deepEqual(rows.find(r=>r.row==='ME-383').routes,['choral-repertoire-hall']);
 assert.equal(rows.find(r=>r.row==='ME-495').match,'field');
 assert.equal(d.degreeCoverage,null);
});

test('secondary classroom methods retains distinct partial rehearsal and manually written fresh-check probes',()=>{
 const rows=d.educationCoreRows;
 assert.deepEqual(rows.find(r=>r.row==='ME-311').routes,['evidence-rehearsal-desk','classroom-evidence-lab']);
 assert.equal(rows.find(r=>r.row==='ME-311').match,'partial');
 assert.equal(rows.find(r=>r.row==='ME-381').match,'partial');
 assert.equal(rows.find(r=>r.row==='ME-495').match,'field');
 assert.equal(d.degreeCoverage,null);
});

test('multicultural classroom materials are represented by one bounded adaptation exercise',()=>{
 const rows=d.educationCoreRows;
 assert.deepEqual(rows.find(r=>r.row==='ME-341').routes,['classroom-adaptation-studio']);
 assert.equal(rows.find(r=>r.row==='ME-341').match,'partial');
 assert.equal(rows.find(r=>r.row==='ME-311').match,'partial');
 assert.equal(rows.find(r=>r.row==='ME-495').match,'field');
 assert.equal(d.degreeCoverage,null);
});

test('single reeds row includes two bounded and distinct activities without course equivalence',()=>{
 const rows=d.educationCoreRows;
 assert.deepEqual(rows.find(r=>r.row==='ISWD-222').routes,['clarinet-break-rehearsal','sax-octave-linkage']);
 assert.equal(rows.find(r=>r.row==='ISWD-222').match,'partial');
 assert.equal(rows.find(r=>r.row==='ME-341').match,'partial');
 assert.equal(rows.find(r=>r.row==='ME-495').match,'field');
 assert.equal(d.degreeCoverage,null);
});
