import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,appliedChord,targetChord,homeDominant,homeChord,assess,validPairs,voiceGrade,guidedDraft,pitchName,makePhrase,cadencePalette} from '../src/dominant-lab-model.js';
const tail=c=>[homeDominant(c).id,homeChord(c).id];
test('secondary dominant is derived from the target; minor targets receive a raised leading tone',()=>{
  assert.deepEqual(CASES.map(c=>appliedChord(c).tones),[
    ['D','F♯','A','C'],['A','C♯','E','G'],['G','B','D','F'],['B','D♯','F♯','A'],
  ]);
  assert.deepEqual(CASES.map(c=>targetChord(c).id),['G','Dm','C','Em']);
  assert.ok(CASES.every(c=>appliedChord(c).root===(targetChord(c).root+7)%12));
  assert.equal(pitchName(63,CASES[3]),'D♯4');
});
test('multiple genuinely distinct voicings, bass positions and resolutions are accepted in every case',()=>{
  for(const c of CASES){
    const dom=appliedChord(c),pairs=validPairs(c.target);
    assert.ok(pairs.length>10);
    assert.ok(pairs.some(([a])=>a[0]%12===dom.root));
    assert.ok(pairs.some(([a])=>a[0]%12===dom.pcs[1]));
    for(const pair of pairs){
      const [x,y]=pair,r=assess(c,pair,tail(c));
      assert.equal(r.passed,true);
      assert.equal(y[r.leadIndex]-x[r.leadIndex],1);
      assert.equal(x[r.sevenIndex]-y[r.sevenIndex],c.target.minor?2:1);
    }
    // Returned copies cannot mutate the reference answer or another player's case.
    pairs[0][0].fill(0);
    assert.ok(assess(c,validPairs(c.target)[0],tail(c)).passed);
  }
});
test('same chords with reassigned voices do not count as resolving the tendencies',()=>{
  const c=CASES[0],p=validPairs(c.target)[0];
  const [r]=p;
  const wrong=[...p[1]];[wrong[0],wrong[1]]=[wrong[1],wrong[0]];
  const g=voiceGrade(c.target,[r,wrong]);
  assert.equal(g.completeTarget,true);assert.equal(g.order,false);assert.equal(g.lead,false);assert.equal(g.passed,false);
  assert.equal(voiceGrade(c.target,guidedDraft(c)).completeDominant,false);
});
test('return-home check remains independent from locally correct V7 to target',()=>{
  for(const c of CASES){
    const p=validPairs(c.target)[0];
    const a=assess(c,p,[appliedChord(c).id,targetChord(c).id]);
    assert.equal(a.completeDominant,true);assert.equal(a.lead,true);assert.equal(a.seventhDown,true);
    assert.equal(a.returnDom,false);assert.equal(a.returnTonic,false);assert.equal(a.passed,false);
    assert.ok(cadencePalette(c).some(t=>t.id===homeDominant(c).id));
  }
});
test('blind-neutral draft synthesis follows edits including partial rests, and comparison shares its entire local arrival',()=>{
  for(const c of CASES){
    const A=makePhrase(c,'brief'),B=makePhrase(c,'modulate');
    assert.deepEqual(A.slice(0,6),B.slice(0,6));
    assert.deepEqual(A.map(e=>[e.at,e.dur]),B.map(e=>[e.at,e.dur]));
    assert.deepEqual(A[6].voices,[]);assert.equal(B[6].voices.length,4);
    assert.equal(A[8].voices[0]%12,homeChord(c).root);
    assert.equal(B[8].voices[0]%12,targetChord(c).root);
    const selected=validPairs(c.target).at(-1);selected[0][1]=null;
    const actual=makePhrase(c,'draft',selected,tail(c));
    assert.deepEqual(actual[4].voices,selected[0]);assert.deepEqual(actual[5].voices,selected[1]);
    assert.equal(actual[8].voices[0]%12,homeChord(c).root);
  }
});
