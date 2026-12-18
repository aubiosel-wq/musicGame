import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,SOURCES,classify,sonify} from '../src/version-scanner-model.js';
test('primary witness identifiers, private-bundle exclusion and bar evidence stay explicit',()=>{
  for(const c of CASES)for(const id of c.sources){
    const s=SOURCES[id],p=s.pages[c.id];
    assert.ok(s.holder&&s.date&&s.rights&&s.policy);
    assert.match(p.url,/^https:\/\//);
    assert.match(p.label,/3r|2v|14r|印页 3/);
  }
  assert.match(SOURCES.zurich.pages.late.url,/9823136/);
  assert.match(SOURCES.berlin.pages.late.url,/813072077-0005/);
  assert.match(SOURCES.yale.pages.early.url,/10991109/);
});
test('printed insertion aligns shared bass and shifts source-local bar numbers without changing the manuscript timeline',()=>{
  const q=CASES[0],a=q.rows.berlin,b=q.rows.zurich;
  assert.equal(a[2],null);assert.equal(b[2].midi,43);
  assert.equal(a[3].bar,23);assert.equal(b[3].bar,24);
  assert.deepEqual(sonify(q,'berlin').map(e=>e.midi),[41,42,44,43]);
  assert.deepEqual(sonify(q,'zurich').map(e=>e.midi),[41,42,43,44,43]);
});
test('held-out marks the first documented shorthand instead of a bass insertion and never claims an audio reading',()=>{
  const t=CASES[1];
  assert.notEqual(t.slot,CASES[0].slot);
  assert.equal(t.rows.yale.findIndex(e=>e.form==='stack'),t.slot);
  assert.equal(t.rows.yale[t.slot].bar,7);assert.equal(t.rows.berlin[t.slot].form,'arp');
  assert.deepEqual(sonify(t,'yale'),[]);
});
test('evidence classification independently rejects wrong work, source, location or interpretation',()=>{
  for(const c of CASES){
    const correct={work:c.work,source:c.attest,slot:c.slot,observation:c.observation};
    assert.ok(classify(c,correct).passed);
    for(const [k,v] of [['work','847'],['source','other'],['slot',0],['observation','tempo']]){
      const p=classify(c,{...correct,[k]:v});
      assert.equal(p.passed,false);assert.equal(p[k],false);
      for(const n of ['work','slot','source','observation'].filter(n=>n!==k))assert.equal(p[n],true);
    }
  }
});
