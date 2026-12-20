import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {CAMPUS_REFERENCE_FILES} from '../src/campus-reference-files.js';
import {FIELD_STUDIES,FIELD_STUDY_FILES} from '../src/field-studies.js';
import {COMPOSITION_GALLERIES,readCompositionStudyWing,selectCompositionGallery} from '../src/composition-study-wing-model.js';
const source=new URL('../src/berklee-composition-2026f.json',import.meta.url);
const get=()=>JSON.parse(readFileSync(source,'utf8'));
const ids=['ISKB-211','ISKB-212','CM-221','CP-215','CM-231','MLAN-311','CM-311','CM-312','CM-441','MLAN-312','CM-398','CM-497','CM-498','CM-490'];
const boxes=['major','major-specific-core'];

test('2026F Boston composition comparison enumerates actual major slots once, outside 72 and field-study registries',()=>{
 const actual=get(),checked=readCompositionStudyWing(actual);
 assert.ok(checked);
 assert.equal(actual.version,'2026F');
 assert.equal(actual.programCode,'BM4.COMP');
 assert.deepEqual(boxes.map(k=>actual.slots.filter(x=>x.block===k).map(x=>x.credits).reduce((a,b)=>a+b,0)),[32,22]);
 const major=actual.slots.filter(s=>s.block==='major');
 assert.equal(major.length,16);
 assert.deepEqual(major.map(x=>x.code).filter(x=>ids.includes(x)).sort(),[...ids].sort());
 assert.equal(major.find(x=>x.credits===8).id.toUpperCase(),'MAJOR-ELECTIVES');
 const portfolio=major.find(x=>x.credits===0);
 assert.equal(portfolio.id.toUpperCase(),'COMPOSITION-PORTFOLIO');
 assert.ok(portfolio.targets.every(t=>t.status!=='software-slice'));
 assert.ok(CAMPUS_REFERENCE_FILES.includes('composition-study-wing.html'));
 assert.ok(!FIELD_STUDY_FILES.includes('composition-study-wing.html'));
});
test('missing or duplicate sources, blank of one required slot and fabricated room fail closed',()=>{
 const wrong=get();wrong.source='https://example.com/grid';assert.equal(readCompositionStudyWing(wrong),null);
 const missing=get();missing.slots.pop();assert.equal(readCompositionStudyWing(missing),null);
 const duplicated=get();const first=duplicated.slots[0];duplicated.slots[1]={...first,id:'duplicate-but-different'};
 assert.equal(readCompositionStudyWing(duplicated),null);
 const bad=get();const any=bad.slots.flatMap(s=>s.targets).find(t=>t.evidence.length);
 any.evidence[0].roomId='portable-save';assert.equal(readCompositionStudyWing(bad),null);
});
test('technology facts and evidence are bounded and pinned to live rooms and exact source/test paths',()=>{
 const actual=get(),safe=readCompositionStudyWing(actual),registry=new Set(FIELD_STUDIES.map(r=>r.id));
 const terms=[];
 for(const r of actual.slots)for(const t of r.targets)for(const e of t.evidence){
  assert.ok(registry.has(e.roomId));terms.push(t.status);
  for(const path of [e.model,...(Array.isArray(e.tests)?e.tests:[e.tests])]){
   assert.ok(typeof path==='string'&&/^(src|test|qa)\/[A-Za-z0-9_.-]+$/.test(path),String(path));
   assert.ok(existsSync(new URL('../'+path,import.meta.url)),path);
  }
 }
 assert.ok(terms.includes('software-slice'));assert.ok(terms.includes('partial'));
 const c311=actual.slots.find(r=>r.code==='CM-311'),c312=actual.slots.find(r=>r.code==='CM-312');
 assert.ok(c311.targets.some(t=>t.evidence.some(e=>e.roomId==='row-mirror-gallery')));
 assert.ok(c312.targets.every(t=>t.evidence.every(e=>e.roomId!=='row-mirror-gallery')));
 const ms=actual.slots.filter(s=>['CM-398','CM-497','CM-498','CM-490'].includes(s.code));
 assert.ok(ms.every(x=>x.targets.some(t=>t.status==='external')));
 assert.deepEqual(COMPOSITION_GALLERIES.flatMap(g=>selectCompositionGallery(safe,g.id)).map(x=>x.id).sort(),actual.slots.map(x=>x.id).sort());
});
test('hostile course links stay absent and chart source is the verified HTTPS program grid',()=>{
 for(const link of ['javascript:alert(1)','https://college.berklee.edu.evil.example/academics/demo','https://evil.test@college.berklee.edu/courses/a','https://college.berklee.edu:444/courses/a']){
  const actual=get();actual.slots[0].courseHref=link;assert.equal(readCompositionStudyWing(actual)?.slots[0].courseHref,null);
 }
});
test('dual-tonic evidence applies to the playable CM-311 miniature only',()=>{
 const checked=readCompositionStudyWing(get());
 const owners=checked.slots.flatMap(s=>s.targets.flatMap(t=>t.evidence.filter(e=>e.roomId==='dual-tonic-studio').map(e=>[s.code,t.id,t.status])));
 assert.deepEqual(owners,[['CM-311','dual-tonic-miniature','software-slice']]);
 const pending=checked.slots.find(s=>s.code==='CM-311').targets.find(t=>t.id==='nonfunctional-compose');
 assert.equal(pending.status,'next');
 assert.deepEqual(pending.evidence,[]);
});
test('planing evidence remains a separate bounded CM-311 task',()=>{
 const checked=readCompositionStudyWing(get());
 const owners=checked.slots.flatMap(s=>s.targets.flatMap(t=>t.evidence.filter(e=>e.roomId==='harmony-planing-studio').map(e=>[s.code,t.id,t.status])));
 assert.deepEqual(owners,[['CM-311','parallel-voicing','software-slice']]);
 assert.equal(checked.slots.find(x=>x.code==='CM-311').targets.find(t=>t.id==='nonfunctional-compose').status,'next');
});
test('authentic source phrase evidence is not full historical analysis',()=>{
 const checked=readCompositionStudyWing(get());
 const owners=checked.slots.flatMap(s=>s.targets.flatMap(t=>t.evidence.filter(e=>e.roomId==='historical-phrase-observatory').map(e=>[s.code,t.id,t.status])));
 assert.deepEqual(owners,[['MLAN-311','historical-phrase-witness','software-slice']]);
 const broad=checked.slots.find(s=>s.code==='MLAN-311').targets.find(t=>t.id==='historical-analysis');
 assert.equal(broad.status,'next');assert.deepEqual(broad.evidence,[]);
});
test('numbered orchestra exercise stays a local CM-441 software slice',()=>{
 const checked=readCompositionStudyWing(get());
 const owners=checked.slots.flatMap(s=>s.targets.flatMap(t=>t.evidence.filter(e=>e.roomId==='orchestra-score-foundry').map(e=>[s.code,t.id,t.status])));
 assert.deepEqual(owners,[['CM-441','numbered-orchestra-sketch','software-slice']]);
 assert.equal(checked.slots.find(s=>s.code==='CM-441').targets.find(t=>t.id==='orchestra-score').status,'next');
});

test('CM-312 preparation activity is a fixed campus route and cannot become evidence of independent work',()=>{
 const raw=get(),safe=readCompositionStudyWing(raw), arc='composition-practice-arcade.html';
 const name='arcade-graphic-score-plinth';
 const owners=safe.slots.flatMap(s=>s.targets.filter(t=>t.preparationActivity).map(t=>[s.id,t.id]));
 assert.deepEqual(owners,[['CM-312','composing-workshop']]);
 const t=safe.slots.find(s=>s.id==='CM-312').targets.find(t=>t.id==='composing-workshop');
 assert.equal(t.status,'next');assert.deepEqual(t.evidence,[]);
 assert.equal(t.preparationActivity.activityId,name);assert.equal(t.preparationActivity.href,'/'+arc);
 assert.match(t.preparationActivity.instruction,/自己打开/);
 assert.ok(CAMPUS_REFERENCE_FILES.includes(arc));assert.ok(!FIELD_STUDY_FILES.includes(arc));
 for(const change of [
  (p)=>p.preparationActivity={activityId:'unknown-room'},
  (p)=>p.preparationActivity={activityId:name,href:'/index.html'},
  (p)=>p.preparationActivity={activityId:name,roomId:'phase-walk-studio'},
  (p)=>p.preparationActivity={activityId:name,params:{open:true}},
  (p)=>p.status='software-slice',
  (p)=>p.evidence=[{roomId:'phase-walk-studio',criterion:'not the campus activity'}],
  (p,rows)=>rows.find(x=>x.id==='CM-311').targets[0].preparationActivity={activityId:name},
  (p,rows)=>rows.find(x=>x.id==='CM-312').targets[0].evidence[0].activityId=name,
 ]){
  const hostile=get(), workshop=hostile.slots.find(x=>x.id==='CM-312').targets.find(x=>x.id==='composing-workshop');
  change(workshop,hostile.slots);assert.equal(readCompositionStudyWing(hostile),null);
 }
});
