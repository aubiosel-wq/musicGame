import test from 'node:test';
import assert from 'node:assert/strict';
import {SOURCES,IDS,CASES,mix,otherSource,referenceMotif,contrastSample,sourceSample,planTone,evaluate,phraseDuration,hz} from '../src/timbre-theatre-model.js';
test('mixed phrases keep the motif contour and rhythm despite independent transposition, timbre and seat',()=>{
  for(const c of CASES){
    const events=mix(c);
    assert.equal(events.length,28);assert.ok(events.every((e,i)=>i===0||e.at>=events[i-1].at));
    for(let i=0;i<4;i++){
      const a=events.filter(e=>e.phrase===i&&e.line==='motif');
      assert.deepEqual(a.map(e=>e.midi-a[0].midi),c.motif);
      assert.ok(a.every(e=>e.source===c.carriers[i]));
      assert.ok(a.every((e,j)=>Math.abs((e.at-a[0].at)-referenceMotif(c)[j].at)<1e-8));
      assert.ok(events.filter(e=>e.phrase===i&&e.line==='counter').every(e=>e.source===otherSource(c,i)&&e.source!==c.carriers[i]));
      assert.ok(Math.min(...events.filter(e=>e.phrase===i&&e.line==='counter').map(e=>e.at))<a.at(-1).at);
    }
    assert.ok(events.at(-1).at<4*phraseDuration(c));
    assert.ok(new Set(c.carriers).size===3);
    assert.notEqual(c.roots[0],c.roots[1]);
  }
});
test('registers trade places and isolation returns a real independent line or source',()=>{
  for(const c of CASES){
    const a=mix(c,{phrase:0}),b=mix(c,{phrase:1});
    assert.equal(a.length,7);
    assert.ok(Math.min(...a.filter(n=>n.line==='counter').map(n=>n.midi))<Math.min(...a.filter(n=>n.line==='motif').map(n=>n.midi)));
    assert.ok(Math.max(...b.filter(n=>n.line==='counter').map(n=>n.midi))>Math.max(...b.filter(n=>n.line==='motif').map(n=>n.midi)));
    assert.deepEqual(mix(c,{isolated:'motif'}),mix(c).filter(e=>e.line==='motif'));
    assert.deepEqual(mix(c,{isolated:'pluck'}),mix(c).filter(e=>e.source==='pluck'));
    assert.deepEqual(mix(c,{phrase:-1}),[]);
  }
});
test('optional panning redistributes unchanged pitches, onsets, timbres and envelopes',()=>{
  for(const c of CASES){
    const a=mix(c),b=mix(c,{mono:false});
    assert.ok(a.every(n=>n.pan===0));assert.ok(b.some(n=>n.pan<0)&&b.some(n=>n.pan>0));
    assert.deepEqual(b.map(n=>({...n,pan:0})),a);
    assert.deepEqual(a.map(planTone),b.map(planTone));
  }
});
test('references share controlled pitch while timbre changes deliberately alter attack and spectral ratios',()=>{
  const [p,r,b]=IDS.map(id=>{
    const [n]=sourceSample(id);
    assert.equal(n.pan,0);assert.equal(n.midi,65);
    const tones=planTone(n);assert.ok(tones.every(t=>t.end>t.settle&&t.settle>=t.attack));
    return tones;
  });
  assert.ok(r[0].attack>p[0].attack&&r[0].hold/r[0].peak>p[0].hold/p[0].peak);
  assert.ok(Math.abs(b[1].frequency/(hz(65)*2.73)-1)<1e-9);
  assert.notDeepEqual(r.map(t=>t.frequency),b.map(t=>t.frequency));
  assert.equal(Object.keys(SOURCES).length,3);
  assert.ok(CASES.slice(1).every(c=>contrastSample(c)[0].midi!==65));
});
test('assessment accepts changing or repeated carriers and separately scores the anonymous sample',()=>{
  for(const c of CASES){
    assert.deepEqual(evaluate(c,c.carriers,c.contrast),{checks:[true,true,true,true],sample:true,score:4,passed:true});
    const wrong=evaluate(c,[...c.carriers.slice(0,3),otherSource(c,3)],c.contrast);
    assert.deepEqual(wrong.checks,[true,true,true,false]);assert.equal(wrong.score,3);assert.equal(wrong.passed,false);
    const sampleWrong=evaluate(c,c.carriers,IDS.find(id=>id!==c.contrast));
    assert.equal(sampleWrong.sample,false);assert.equal(sampleWrong.score,4);assert.equal(sampleWrong.passed,false);
  }
});
