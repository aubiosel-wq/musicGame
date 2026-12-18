import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,blank,applyBreath,grade,audioPlan} from '../src/brass-breath-studio-model.js';
import {brassTargets} from '../src/brass-breath-studio-scene.js';
const {guide,transfer}=CASES;
const solution=(room,reason)=>({id:room.sites.find(s=>s.reason===reason).id,cut:reason==='rest'?0:1,breathe:1,reason});

test('both examples accept an existing rest and a different cadential shortening',()=>{
  for(const room of [guide,transfer]){
    const a=grade(room,solution(room,'rest')),b=grade(room,solution(room,'release'));
    assert.equal(a.passed,true);assert.equal(b.passed,true);assert.notEqual(a.release,b.release);
    assert.match(a.site,/休止/);assert.match(b.site,/提前|提早/);
  }
  assert.deepEqual(transfer.sites.map(s=>s.id),['n3','n6']);assert.notEqual(guide.entry,transfer.entry);
  assert.notEqual(guide.bar,transfer.bar);assert.notEqual(guide.bpm,transfer.bpm);
});
test('an equal-duration gap in the middle of an uninterrupted mini-phrase is not a valid breath',()=>{
  const proposal={id:'n4',cut:1,breathe:1,reason:'release'},r=grade(guide,proposal);
  assert.equal(r.gap,true);assert.equal(r.entry,true);assert.equal(r.phrase,false);assert.equal(r.passed,false);
  const wrongReason=grade(transfer,{...solution(transfer,'rest'),reason:'release'});
  assert.equal(wrongReason.gap,true);assert.equal(wrongReason.phrase,false);
});
test('too little silence and too much shortening are independent mismatches',()=>{
  const upper=grade(guide,{...solution(guide,'rest'),breathe:2});
  assert.equal(upper.phrase,true);assert.equal(upper.gap,false);
  const tooShort=grade(transfer,{...solution(transfer,'release'),cut:2,breathe:2});
  assert.equal(tooShort.gap,true);assert.equal(tooShort.phrase,false);
  assert.equal(grade(guide,{...solution(guide,'release'),cut:2,breathe:2}).passed,true);
});
test('the protected entry, its duration, and every downstream attack remain invariant',()=>{
  const plan=solution(transfer,'release'),changed=applyBreath(transfer,plan);
  assert.deepEqual(changed.map(n=>n.at),transfer.notes.map(n=>n.at));
  const moved=changed.map(n=>n.at===transfer.entry?{...n,at:n.at+1}:n),early=changed.map(n=>n.at===transfer.entry?{...n,len:n.len-1}:n);
  assert.equal(grade(transfer,plan,moved).entry,false);assert.equal(grade(transfer,plan,early).entry,false);
  const pick=transfer.notes.find(n=>n.at===transfer.entry);
  assert.equal(grade(transfer,{id:pick.id,reason:'release',cut:1,breathe:1}).entry,false);
});
test('audible alternatives preserve accompaniment and all attacks but shorten only the selected phrase tail',()=>{
  for(const room of [guide,transfer]){
    const baseline=audioPlan(room,blank(),'baseline'),natural=audioPlan(room,solution(room,'rest'),'draft'),
      release=audioPlan(room,solution(room,'release'),'draft'),solo=audioPlan(room,solution(room,'release'),'solo');
    assert.deepEqual(natural,baseline);
    assert.deepEqual(release.events.filter(e=>e.part!=='brass'),baseline.events.filter(e=>e.part!=='brass'));
    assert.deepEqual(release.events.filter(e=>e.part==='brass'),solo.events);
    const trimmed=release.events.find(e=>e.id===solution(room,'release').id);
    assert.ok(Math.abs(baseline.events.find(e=>e.id===trimmed.id).duration-trimmed.duration-30/room.bpm)<1e-10);
    const entry=release.events.filter(e=>e.entry);
    assert.equal(new Set(entry.map(e=>e.at)).size,1);
  }
});
test('twelve projected selectable phrase notes survive common viewports',()=>{
  for(const [w,h] of [[294,177],[366,221],[840,381]]){
    const projected=brassTargets(w,h);
    assert.equal(projected.length,12);
    assert.ok(projected.every(({center:[x,y]})=>x>12&&x<w-12&&y>12&&y<h-12));
  }
});
