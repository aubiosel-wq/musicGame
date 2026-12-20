import test from 'node:test';
import assert from 'node:assert/strict';
import { projectFluteOctave, hitFluteOctave } from '../src/flute-octave-scene.js';

test('all three projected sample bays stay distinct, a viable size, and inside supported drawing bounds',()=>{
  for (const width of [264, 296, 320, 390, 720, 1440]) {
    const p = projectFluteOctave(width, 410);
    assert.deepEqual(p.targets.map(t=>t.id),['reference','a','b']);
    for (const t of p.targets) {
      assert.ok(t.w>=44&&t.h>=44&&t.x>=0&&t.x+t.w<=width);
      assert.equal(hitFluteOctave(p,t.x+t.w/2,t.y+t.h/2)?.id,t.id);
      assert.equal(hitFluteOctave(p,t.x+t.w/2,t.y-1),null);
    }
    assert.ok(p.targets.every((t,i,a)=>i===0||a[i-1].x+a[i-1].w<=t.x));
  }
  assert.equal(projectFluteOctave(219,410),null);
});

test('unobserved selection exposes no spectral witness and the frequency bin labels remain aligned',()=>{
  const withheld=projectFluteOctave(296,410,{station:'a',running:true});
  assert.equal(withheld.witnessed,false);
  for(const [station,bins] of [['a',{2:.125,4:.032}],['b',{1:.052,2:.125}]]) {
    const p=projectFluteOctave(296,410,{station,bins});
    assert.equal(p.witnessed,true);
    assert.deepEqual(p.targets,withheld.targets);
    assert.deepEqual(p.spectrum.map(x=>x.multiple),[1,2,4]);
    assert.deepEqual(p.spectrum.map(x=>x.amplitude),[bins[1]??0,.125,bins[4]??0]);
  }
});
