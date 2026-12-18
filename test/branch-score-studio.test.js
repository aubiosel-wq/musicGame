import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUTES,BEAT,BAR,boundary,newPolicy,planRoute,assessRoute} from '../src/branch-score-studio-model.js';

const design={watch:'beat',alarm:'beat',release:'bar',priority:'safety',repeat:'once',cue:'bell'};
const states=t=>t.transitions.map(e=>[e.t,e.state]);
const stingers=t=>t.notes.filter(n=>n.lane==='cue').map(n=>[n.t,n.pitch,n.id]);
const pitches=t=>Object.fromEntries(t.notes.filter(n=>n.lane==='motif').map(n=>[n.t,n.pitch]));

test('strict beat and bar grids exclude requests stamped exactly at the commit',()=>{
 assert.equal(BEAT,8);assert.equal(BAR,32);
 assert.equal(boundary(7,'beat'),8);assert.equal(boundary(8,'beat'),16);assert.equal(boundary(24,'beat'),32);
 assert.equal(boundary(31,'bar'),32);assert.equal(boundary(32,'bar'),64);
 assert.throws(()=>boundary(7.9,'beat'));assert.throws(()=>boundary(10,'auto'));
});
test('different open routes have literal different note onsets, with absolute phase across transitions',()=>{
 const a=planRoute(ROUTES.a,design),b=planRoute(ROUTES.b,design);
 assert.deepEqual(states(a),[[0,'calm'],[16,'alarm'],[64,'calm']]);
 assert.deepEqual(states(b),[[0,'calm'],[16,'watch'],[24,'alarm'],[96,'calm']]);
 assert.deepEqual(stingers(a),[[16,72,'E1'],[18,75,'E1']]);
 assert.deepEqual(stingers(b),[[24,72,'E2'],[26,75,'E2'],[56,72,'E3'],[58,75,'E3']]);
 assert.equal(pitches(a)[16],63);assert.equal(pitches(a)[48],63);
 assert.equal(pitches(b)[8],52);assert.equal(pitches(b)[16],55);assert.equal(pitches(b)[56],67);assert.equal(pitches(b)[64],57);
 assert.ok(a.notes.every(n=>n.t+n.d<=80));assert.ok(b.notes.every(n=>n.t+n.d<=104&&n.t!==104));
 assert.ok(b.log.some(n=>n.kind==='out-of-window'&&n.t===100&&n.due===104));
 assert.ok(assessRoute(a).pass);assert.ok(assessRoute(b).pass);
 assert.ok(assessRoute(planRoute(ROUTES.b,{...design,cue:'reed'})).pass);
});
test('pending cancel has no release, and later encounter erases the previous release generation',()=>{
 const t=planRoute(ROUTES.b,design);
 assert.ok(t.log.some(x=>x.kind==='canceled-pending'&&x.t===6&&x.id==='E1'&&x.source==='alarm'&&x.due===8));
 assert.ok(t.log.some(x=>x.kind==='canceled-pending'&&x.t===6&&x.id==='E1'&&x.source==='cue'&&x.due===8));
 assert.ok(t.log.some(x=>x.kind==='cleared-before-playing'&&x.t===6&&x.id==='E1'));
 assert.ok(!t.log.some(x=>x.kind==='queued'&&x.source==='release'&&x.id==='E1'));
 assert.ok(!t.transitions.some(n=>n.t===8));
 assert.ok(t.log.some(x=>x.kind==='queued'&&x.source==='release'&&x.t===36&&x.due===64));
 assert.ok(t.log.some(x=>x.kind==='superseded-release'&&x.t===51&&x.due===64&&x.id==='E2'));
 assert.ok(t.log.some(x=>x.kind==='stale-cue'&&x.t===46));
 assert.deepEqual(t.cueHits.map(x=>x.id),['E2','E3']);
});
test('newest-scout, wrong grid, wrong repeated trigger and wrong score phrase fail independently',()=>{
 const a=ROUTES.a;
 for(const wrong of [{priority:'latest'},{alarm:'bar'},{release:'beat'},{repeat:'each'},{cue:'answer'},{cue:'mute'}]){
  const trace=planRoute(a,{...design,...wrong});
  assert.ok(!assessRoute(trace).pass,JSON.stringify(wrong));
  if(wrong.priority)assert.ok(trace.log.some(x=>x.kind==='conflict-drop'&&x.winner==='watch'&&x.lost==='alarm'));
 }
 const b=planRoute(ROUTES.b,{...design,watch:'bar'});
 assert.ok(!assessRoute(b).pass);
 assert.ok(!assessRoute(planRoute(a,newPolicy())).pass);
 const t=planRoute(a,design);
 t.notes.find(n=>n.t===16&&n.lane==='motif').pitch=57; // restart-at-zero regression
 assert.equal(assessRoute(t).checks.find(x=>x.key==='phase').pass,false);
});
test('clearing after the first note removes unseen tail, and partial cue outside routes is not scheduled',()=>{
 const sample={id:'probe',end:34,inputs:[
  {t:1,type:'trip',id:'E1'},{t:2,type:'ping',id:'E1'},{t:9,type:'clear',id:'E1'},
  {t:26,type:'trip',id:'E2'},{t:28,type:'ping',id:'E2'}
 ]};
 const trace=planRoute(sample,design),fx=trace.notes.filter(n=>n.lane==='cue');
 assert.deepEqual(fx.map(n=>[n.t,n.d,n.id]),[[8,1,'E1']]);
 assert.ok(trace.log.some(x=>x.kind==='canceled-tail'&&x.t===9));
 assert.ok(trace.log.some(x=>x.kind==='out-of-window'&&x.t===32&&x.id==='E2'));
 assert.throws(()=>planRoute({...sample,inputs:[{t:1.5,type:'watch'}]},design),/integer|scripted/);
});
