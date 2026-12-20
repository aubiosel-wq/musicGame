import test from 'node:test';
import assert from 'node:assert/strict';
import { getStudy } from '../src/compound-interval-model.js';
import { projectCompoundInterval, hitCompoundInterval } from '../src/compound-interval-scene.js';

test('the fold lowers only upper written positions by seven staff steps, retaining accidentals',()=>{
  for(const id of ['guide','transfer']){
    const study=getStudy(id),opts={station:'b'};
    const a=projectCompoundInterval(296,365,study,{...opts,view:'full'});
    const b=projectCompoundInterval(296,365,study,{...opts,view:'fold'});
    const half=projectCompoundInterval(296,365,study,{...opts,view:'fold',progress:.5});
    assert.equal(a.yFloor,b.yFloor);
    assert.equal(a.yFloor,half.yFloor);
    assert.deepEqual(a.targets,b.targets);
    for(const [i,p] of a.columns.entries()){
      const q=b.columns[i];
      assert.equal(p.fullStep-q.foldStep,7);
      assert.equal(p.upper.midi-q.upper.midi,12);
      assert.equal(p.upper.letter,q.upper.letter);
      assert.equal(p.upper.accidental,q.upper.accidental);
      assert.ok(q.upperY>p.upperY);
      assert.equal(half.columns[i].upperY,(q.upperY+p.upperY)/2);
    }
  }
});

test('at minimum game bounds, both platform targets and lift are reachable and separate',()=>{
  const p=projectCompoundInterval(230,330,getStudy('guide'));
  assert.deepEqual(p.targets.map(t=>t.id),['a','b','lift']);
  for(const t of p.targets){
    assert.ok(t.w>=44&&t.h>=44);
    assert.equal(hitCompoundInterval(p,t.x+t.w/2,t.y+t.h/2)?.id,t.id);
    assert.ok(t.x>=0&&t.y>=0&&t.x+t.w<=p.w&&t.y+t.h<=p.h);
  }
  assert.ok(p.targets[0].x+p.targets[0].w<p.targets[1].x);
  assert.ok(p.targets[0].y+p.targets[0].h<=p.targets[2].y);
});
