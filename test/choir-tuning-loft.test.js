import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUNDS,plan,study,pitch,DURATION} from '../src/choir-tuning-loft-model.js';
import {hotspots} from '../src/choir-tuning-loft-scene.js';
test('unison and octave reference compare signed coincident partials, not fundamental in both',()=>{
 const g=study(ROUNDS.guide,{voice:0,cents:24}),t=study(ROUNDS.transfer,{voice:1,cents:-27});
 assert.equal(g.pass,true);assert.equal(t.pass,true);
 assert.deepEqual([g.partial,g.referencePartial,t.partial,t.referencePartial],[1,1,2,1]);
 assert.ok(Math.abs(g.before-1*(pitch(67,-24)-pitch(67)))<1e-10);
 assert.ok(Math.abs(t.before-(2*pitch(51,27)-pitch(63)))<1e-10);
 assert.equal(g.after,0);assert.equal(t.after,0);
});
test('only correction to the drifting voice passes, including more than one valid cent value',()=>{
 for(const r of Object.values(ROUNDS)){
  const tune=-r.drift[r.voice];
  for(let i=0;i<3;i++)for(let c=-40;c<=40;c++){
   const result=study(r,{voice:i,cents:c});
   assert.equal(result.pass,i===r.voice&&Math.abs(c-tune)<=2);
  }
  for(const [voice,cents] of [[null,0],[0,41],[0,-41],[0,1.2],[-1,0],[1,'0']])
   assert.equal(study(r,{voice,cents}).validDraft,false);
 }
});
test('moving the chair changes gain/pan but neither note pitch nor partial frequency',()=>{
 for(const r of Object.values(ROUNDS)){
  const a=plan(r,{seat:0,voices:[2,1,1,0]},null),b=plan(r,{seat:2,voices:[0,1,2]},null);
  assert.equal(a.duration,DURATION);assert.equal(a.events.length,3);
  for(let i=0;i<3;i++){
   assert.equal(a.events[i].f,b.events[i].f);
   assert.deepEqual(a.events[i].partials.map(n=>n.f),b.events[i].partials.map(n=>n.f));
   assert.notEqual(a.events[i].pan,b.events[i].pan);
  }
  assert.ok(a.events[0].gain>b.events[0].gain);
  assert.ok(a.events[1].gain<b.events[1].gain);
 }
});
test('the original fixed note survives A/B and octave tuning does not transpose the fundamental',()=>{
 for(const r of Object.values(ROUNDS)){
  const d={voice:r.voice,cents:-r.drift[r.voice]},s={seat:1,voices:[0,1,2]};
  const a=plan(r,s,d,false),b=plan(r,s,d,true);
  assert.deepEqual(a.events[r.fixed],b.events[r.fixed]);assert.deepEqual(a.events[r.control],b.events[r.control]);
  assert.notEqual(a.events[r.voice].f,b.events[r.voice].f);
  const fixed=b.events[r.fixed].f,changed=b.events[r.voice].f;
  assert.equal(changed*(r.id==='guide'?1:2),fixed);
  assert.deepEqual(plan(r,{seat:-1,voices:[2,-1,9,2]},d).events.map(n=>n.i),[2]);
 }
});
test('all source and seat targets remain within the projected view at narrow and broad sizes',()=>{
 for(const r of Object.values(ROUNDS))for(const [w,h] of [[258,260],[282,260],[334,260],[430,260],[685,410],[1010,410]]){
  const pts=hotspots(w,h,r);
  assert.equal(pts.length,6);
  for(const {point:[x,y],radius} of pts)assert.ok(x>=radius&&x<=w-radius&&y>=radius&&y<=h-radius,[w,h,x,y]);
  for(const [a,i] of pts.map((a,i)=>[a,i]))for(const b of pts.slice(i+1)){
   const aDist=Math.hypot(a.point[0]-b.point[0],a.point[1]-b.point[1]);
   assert.ok(aDist>=37,[w,h,a.i,b.i,aDist]);
  }
 }
});
