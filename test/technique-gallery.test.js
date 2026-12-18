import test from 'node:test';import assert from 'node:assert/strict';
import {LESSONS,MOVES,assess,events} from '../src/technique-gallery-model.js';
test('each piece and precise score source is distinct; transfer reassigns locations and techniques',()=>{
  assert.equal(new Set(LESSONS.flatMap(l=>l.moves)).size,4);
  assert.deepEqual(LESSONS.map(l=>l.moves.map(id=>MOVES[id].beat)),[[6,0],[1,2]]);
  assert.equal(new Set(Object.values(MOVES).map(m=>m.feature)).size,4);
  for(const m of Object.values(MOVES)){assert.match(m.url,/^https:\/\//);assert.match(m.source,/小节/);assert.ok(m.proof&&m.scope);}
});
test('fugue answer matches a fifth above and Invention imitation repeats octave down in the real pitch schedule',()=>{
  const f=MOVES.fuga,i=MOVES.inventio;
  assert.deepEqual(f.high.slice(0,3).map((n,k)=>n.midi-f.low[k].midi),[7,7,7]);
  assert.deepEqual(f.high.map(n=>n.at),[6.5,7,7.5]);
  assert.deepEqual(i.low.map((n,k)=>n.midi-i.high[k].midi),[-12,-12,-12,-12]);
  assert.equal(i.low[0].at,2.25);
});
test('Mozart starts low-high-middle-high while the Clementi upper part continues above a real gap',()=>{
  const m=MOVES.mozart,c=MOVES.clementi;
  assert.deepEqual(m.low.slice(0,4).map(n=>n.midi),[60,67,64,67]);
  assert.equal(m.high[0].at,0);
  assert.equal(c.low[0].at+c.low[0].dur,1);assert.equal(c.low[1].at,4);assert.ok(c.high.some(n=>n.at===1));
  for(const id of Object.keys(MOVES))for(const v of ['high','low'])assert.deepEqual(events(id,v),events(id).filter(e=>e.voice===v));
});
test('a correct era label or technique with incorrect timestamp cannot pass; scores split feature from place',()=>{
  for(const l of LESSONS){
    const a=Object.fromEntries(l.moves.map(id=>[id,{feature:MOVES[id].feature,beat:MOVES[id].beat}]));
    assert.ok(assess(l,a).passed);
    a[l.moves[0]].feature='era';a[l.moves[1]].beat=3;
    assert.deepEqual(assess(l,a).results.map(r=>[r.feature,r.beat]),[[false,true],[true,false]]);
  }
});
