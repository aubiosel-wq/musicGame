import test from 'node:test';
import assert from 'node:assert/strict';
import { projectEvidenceTransfer, hitEvidenceTransfer } from '../src/evidence-transfer-scene.js';

test('the three projected benches have distinct stable touch targets at constrained widths',()=>{
  for(const w of [224,264,296,320,390,720,1440]){
    const p=projectEvidenceTransfer(w,410);
    assert.equal(p.witness,null);
    assert.deepEqual(p.targets.map(r=>r.id),['rhythm','flute','interval']);
    for(const [i,r] of p.targets.entries()){
      assert.ok(r.x>=0&&r.x+r.w<=w&&r.w>=44&&r.h>=44);
      assert.equal(hitEvidenceTransfer(p,r.cx,r.y+r.h/2)?.id,r.id);
      if(i)assert.ok(p.targets[i-1].x+p.targets[i-1].w<r.x);
    }
  }
});
test('a bench-to-bench move passes through the hall junction, not directly between sample controls',()=>{
  const w=296,h=410;
  const point=(progress)=>projectEvidenceTransfer(w,h,{station:'rhythm',walk:{from:'rhythm',to:'interval',progress}});
  assert.deepEqual(point(0).traveler,projectEvidenceTransfer(w,h,{station:'rhythm'}).traveler);
  assert.deepEqual(point(1).traveler,projectEvidenceTransfer(w,h,{station:'interval'}).traveler);
  assert.deepEqual(point(.5).traveler,{x:w/2,y:point(.5).foot+21});
  assert.equal(point(.5).station,'rhythm');
  assert.equal(point(.5).to,'interval');
  assert.equal(hitEvidenceTransfer(point(.5),w/2,point(.5).foot+21),null);
});
