import test from 'node:test';
import assert from 'node:assert/strict';
import {QUALITIES,TRIADS,classify,triadFromRoot,buildNotes,newTrialSet,voiceAtBass,scoreSet,contrastAtReview,soundPlan} from '../src/resonance-forge-model.js';
import {forgeProject,forgeHandlePoint} from '../src/resonance-forge-scene.js';
test('equal-tempered triad quality is invariant to transposition, inversions, and octaves',()=>{
 for(const q of QUALITIES)for(let root=0;root<12;root++){
  const direct=triadFromRoot(48+root,q);
  assert.equal(classify(direct).quality,q);
  assert.equal(classify([direct[1]-12,direct[2],direct[0]+12]).quality,q);
  assert.equal(classify([direct[2]-12,direct[0],direct[1]+12]).quality,q);
 }
});
test('augmented pitches have three candidate roots and root is never inferred in their review',()=>{
 const p=classify([60,64,68]);assert.deepEqual(p.roots,[0,4,8]);assert.equal(p.quality,'augmented');
 for(const t of newTrialSet(704).filter(n=>n.quality==='augmented')){
  const r=contrastAtReview(t);assert.equal(r.root,null);assert.equal(t.inversion,null);
  assert.equal(classify(r.comparison).quality,'augmented');
  assert.equal(classify(r.comparison).roots.length,3);
  assert.deepEqual(classify(t.pitches).roots,classify(r.comparison).roots);
 }
});
test('training changes really alter root intervals and reject doubled pitch classes',()=>{
 assert.equal(classify(buildNotes(48,[0,4,7])).quality,'major');
 assert.equal(classify(buildNotes(48,[0,3,7])).quality,'minor');
 assert.equal(classify(buildNotes(48,[0,3,6])).quality,'diminished');
 assert.equal(classify(buildNotes(48,[0,4,8])).quality,'augmented');
 assert.equal(classify([48,60,67]).quality,null);
 assert.deepEqual(voiceAtBass('minor',53,1,[0,1,1]),[53,69,74]);
});
test('each blinded quality has the same bass, voicing, and timbre in every balanced condition',()=>{
 for(let seed=1;seed<32;seed++){
  const d=newTrialSet(seed);assert.equal(d.length,12);
  assert.ok(d.every((t,i)=>classify(t.pitches).quality===t.quality&&(i===0||d[i-1].quality!==t.quality)));
  for(let b=0;b<3;b++){
   const x=d.filter(p=>p.block===b);assert.equal(new Set(x.map(p=>p.quality)).size,4);
   assert.equal(new Set(x.map(p=>p.bass)).size,1);
   assert.equal(new Set(x.map(p=>p.voicing.join())).size,1);
   assert.equal(new Set(x.map(p=>p.timbre)).size,1);
  }
  assert.equal(new Set(d.map(n=>n.bass)).size,3);
  assert.equal(new Set(d.map(n=>n.timbre)).size,3);
  assert.equal(new Set(d.map(n=>n.voicing.join())).size,3);
  for(const q of QUALITIES)assert.equal(d.filter(t=>t.quality===q).length,3);
  assert.ok(d.every((t,i)=>i<2||!(d[i-1].block===t.block&&d[i-2].block===t.block)));
 }
 assert.notDeepEqual(newTrialSet(1),newTrialSet(32));
 const canonical=(deck,b)=>{
  const q=deck.filter(t=>t.block===b).map(t=>t.quality);
  return q.slice(q.indexOf('major')).concat(q.slice(0,q.indexOf('major'))).join(',');
 };
 // Unlike a shifted starting ring, the balanced structure admits multiple
 // relative condition orderings, not a transposition of the first four labels.
 const across=Array.from({length:30},(_,i)=>newTrialSet(i+100));
 assert.ok(across.some(d=>new Set([0,1,2].map(b=>canonical(d,b))).size===3));
 assert.ok(new Set(across.map(d=>d.slice(4).map(x=>x.quality).join(','))).size>8);
});
test('answer sheet scores independently by quality and refuses an incomplete or sparse deck',()=>{
 const d=newTrialSet(125),a=d.map(n=>n.quality);
 assert.equal(scoreSet(d,a).correct,12);
 a[1]=QUALITIES.find(q=>q!==d[1].quality);
 const bad=scoreSet(d,a);assert.equal(bad.correct,11);assert.equal(bad.complete,true);
 assert.equal(bad.totals[d[1].quality].correct,2);
 assert.equal(scoreSet(d,a.slice(0,11)).complete,false);
 delete a[4];assert.equal(scoreSet(d,a).complete,false);
});
test('blind Web Audio plans have equal length and simultaneous starts, while solo and review are explicitly isolated',()=>{
 const d=newTrialSet(321);
 for(const x of d){const p=soundPlan(x.pitches,x.timbre);
  assert.equal(p.notes.length,3);assert.ok(p.notes.every(n=>n.start===0&&n.seconds===1.19));assert.equal(p.duration,1.265);
 }
 const x=d[0],solo=soundPlan(x.pitches,x.timbre,{solo:1});
 assert.deepEqual(solo.notes.map(n=>n.pitch),[x.pitches[1]]);
 const arp=soundPlan(x.pitches,x.timbre,{arpeggio:true});
 assert.deepEqual(arp.notes.map(n=>n.start),[0,.246,.492]);
 for(const [w,h]of [[873,448],[294,200]]){
  const p=forgeProject(w,h),x=forgeHandlePoint(p,1,3),y=forgeHandlePoint(p,2,8);
  assert.ok([x,y].every(([a,b,c])=>a>0&&a<w&&b>0&&b<h&&c>0));
 }
});
