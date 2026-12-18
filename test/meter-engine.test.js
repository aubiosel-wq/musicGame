import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE,BAR,GUIDE,TRANSFERS,pulsePositions,classifyRhythm,notatedBars,audioPlan,evaluateMeter } from '../src/meter-engine-model.js';
import { meterTileTargets } from '../src/meter-engine-scene.js';

const motif=(plan)=>plan.events.filter(({kind})=>kind==='motif');
const sync=(phrase,meter)=>classifyRhythm(phrase.notes,pulsePositions(meter)).filter(({kind})=>kind==='sync').map(({at})=>at);
test('the same original attacks, pitches and releases survive 3/4 and 6/8 reinterpretation',()=>{
  const dry=audioPlan(GUIDE);
  const triple=audioPlan(GUIDE,{mode:'reference',meter:'triple'});
  const duple=audioPlan(GUIDE,{mode:'reference',meter:'duple'});
  assert.deepEqual(motif(dry),motif(triple));
  assert.deepEqual(motif(dry),motif(duple));
  assert.equal(dry.duration,triple.duration);
  assert.equal(dry.duration,duple.duration);
  assert.deepEqual(triple.events.filter(e=>e.kind==='beat'||e.kind==='downbeat').slice(0,6).map(e=>e.at),[0,2,4,6,8,10]);
  assert.deepEqual(duple.events.filter(e=>e.kind==='beat'||e.kind==='downbeat').slice(0,4).map(e=>e.at),[0,3,6,9]);
  const subdivision=audioPlan(GUIDE,{mode:'subdivision',cycles:1});
  assert.equal(subdivision.events.filter(({kind})=>kind==='subdivision').length,12);
  assert.equal(subdivision.events.filter(({kind})=>kind==='downbeat'||kind==='beat').length,0);
});
test('a decorative off-beat accent and strict sustained syncopation are different claims',()=>{
  const decorated=audioPlan(GUIDE,{mode:'accent',cycles:1}),overlay=decorated.events.find(({kind})=>kind==='accent');
  assert.deepEqual(motif(decorated),motif(audioPlan(GUIDE,{cycles:1})));
  assert.equal(overlay.at,7);
  for(const meter of ['triple','duple']){
    assert.equal(classifyRhythm(GUIDE.notes,pulsePositions(meter)).find(({at})=>at===7).kind,'offbeat');
  }
  assert.deepEqual(sync(GUIDE,'triple'),[1,5]);
  assert.deepEqual(sync(GUIDE,'duple'),[5,8]);
  assert.equal(classifyRhythm([{at:1,len:1}],[0,2,4])[0].kind,'offbeat');
  assert.equal(classifyRhythm([{at:1,len:2}],[0,2,4])[0].kind,'sync');
  assert.equal(classifyRhythm([{at:2,len:2}],[0,2,4])[0].kind,'beat');
});
test('both consistent guided answers pass, but marking every subdivision or a short offbeat fails separately',()=>{
  for(const meter of ['triple','duple']){
    const beats=pulsePositions(meter),marks=sync(GUIDE,meter);
    assert.equal(evaluateMeter(GUIDE,meter,beats,marks).passed,true);
    const over=evaluateMeter(GUIDE,meter,Array.from({length:SIZE},(_,i)=>i),marks);
    assert.equal(over.passed,false);
    assert.equal(over.sync.extra.length,0);
    assert.equal(over.group.extra.length,SIZE-beats.length);
    const extra=evaluateMeter(GUIDE,meter,beats,[...marks,7]);
    assert.deepEqual(extra.sync.extra,[7]);
    assert.equal(extra.group.missing.length,0);
  }
});
test('held-outs use fresh notes, new time spacing, opposite audible groupings, and distinct answer sets',()=>{
  assert.deepEqual(TRANSFERS.map(({reference})=>reference),['triple','duple']);
  assert.equal(new Set([GUIDE,...TRANSFERS].map(({tick})=>tick)).size,3);
  assert.deepEqual(TRANSFERS.map((phrase)=>sync(phrase,phrase.reference)),[[7,9],[5,8]]);
  for(const phrase of TRANSFERS){
    const other=phrase.reference==='triple'?'duple':'triple';
    assert.notDeepEqual(phrase.notes.map(n=>n.at),GUIDE.notes.map(n=>n.at));
    assert.equal(evaluateMeter(phrase,phrase.reference,pulsePositions(other),sync(phrase,other)).passed,false);
    const audio=audioPlan(phrase,{mode:'reference',meter:phrase.reference,cycles:1});
    assert.deepEqual(audio.events.filter(({kind})=>kind==='downbeat').map(e=>e.when),[0,BAR*phrase.tick]);
  }
});
test('the fixed notation splits the actual cross-bar sustain into tied halves without adding an audio attack',()=>{
  const [left,right]=notatedBars(GUIDE);
  assert.deepEqual(left.at(-1),{at:5,len:1,kind:'note',tieIn:false,tieOut:true});
  assert.deepEqual(right[0],{at:6,len:1,kind:'note',tieIn:true,tieOut:false});
  assert.equal(motif(audioPlan(GUIDE,{cycles:1})).some(({at})=>at===6),false);
  assert.deepEqual([left,right].map(bar=>bar.reduce((a,item)=>a+item.len,0)),[6,6]);
});
test('twelve indexed perspective targets are distinct and on screen',()=>{
  for(const [w,h] of [[292,169],[360,211],[840,379]]){
    const targets=meterTileTargets(w,h);
    assert.deepEqual(targets.map(t=>t.i),Array.from({length:SIZE},(_,i)=>i));
    for(const [i,a] of targets.entries()){
      assert.ok(a.x-a.halfX>=0&&a.y-a.halfY>=0&&a.x+a.halfX<=w&&a.y+a.halfY<=h);
      for(const b of targets.slice(i+1))assert.ok(Math.abs(a.x-b.x)>=a.halfX+b.halfX||Math.abs(a.y-b.y)>=a.halfY+b.halfY);
    }
  }
});
