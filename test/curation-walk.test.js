import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,assess,routeFor} from '../src/curation-walk-model.js';
import {mapGeometry,walkPoint} from '../src/curation-walk-scene.js';
const viaLift=['foyer','lift','rest','stage'],viaRamp=['foyer','ramp','arcade','stage'];
const matinee={primary:viaLift,backup:viaRamp,support:['dual'],mitigation:true},evening={primary:viaRamp,backup:viaLift,support:['paper'],mitigation:false};
test('checked plans arrive under different conditions with stationary programme',()=>{
 for(const [c,plan,m] of [[CASES.matinee,matinee,[5,6]],[CASES.evening,evening,[6,5]]]){
  const q=assess(c,plan);assert.equal(q.accepted,true);
  assert.deepEqual([q.normal.minutes,q.emergency.minutes],m);
  assert.equal(q.normal.steps.at(-1).b,'stage');
  assert.equal(q.emergency.steps.at(-1).b,'stage');
 }
});
test('fastest stairs, late route, closed gates, noise and physical gaps never count as solved',()=>{
 assert.ok(routeFor(CASES.matinee,['foyer','stair','stage']).issues.includes('stairs'));
 assert.ok(routeFor(CASES.matinee,viaLift,true,true).issues.includes('closed'));
 assert.ok(routeFor(CASES.matinee,viaRamp,true,false).issues.includes('noise'));
 assert.ok(routeFor(CASES.matinee,['foyer','lift','rest','arcade','stage']).issues.includes('late'));
 assert.ok(routeFor(CASES.matinee,['foyer','arcade','stage']).issues.includes('disconnected'));
 assert.ok(routeFor(CASES.matinee,['foyer','lift','foyer','ramp','arcade','stage']).issues.includes('loop'));
 assert.equal(assess(CASES.matinee,{...matinee,backup:viaLift}).distinct,false);
});
test('correct routes do not purchase resource coverage with excess funds or a simulcast',()=>{
 const missing=assess(CASES.matinee,{...matinee,support:['paper']});
 assert.equal(missing.covered,false);assert.equal(missing.accepted,false);
 const expensive=assess(CASES.matinee,{...matinee,support:['paper','captions']});
 assert.equal(expensive.covered,true);assert.equal(expensive.budget,false);
 assert.equal(assess(CASES.evening,{...evening,support:['stream']}).accepted,false);
});
test('guest interpolates on the actual segment and station targets do not overlap',()=>{
 assert.deepEqual(walkPoint('foyer','lift',0),{x:0,z:.15});
 assert.deepEqual(walkPoint('foyer','lift',1),{x:-.65,z:.34});
 const points=Object.values(mapGeometry(260,215));
 for(const [i,p] of points.entries())for(const q of points.slice(i+1))assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>26);
});
