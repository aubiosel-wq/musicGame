import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,GUIDE,change,intervals,realize,assess,audioPlan,compare} from '../src/damper-pedal-rail-model.js';
const program=x=>x.flatMap(([a,b])=>[{tick:a,down:true},{tick:b,down:false}]);
const first=[GUIDE,program([[0,12],[14,24]])];
const later=[program([[1,8],[10,18],[20,29]]),program([[0,9],[11,19],[22,31]])];
test('two valid pedaling plans in each exact original score differ in actual logical sound ends',()=>{
 for(const [c,[a,b]] of [[CASES.guide,first],[CASES.transfer,later]]){
  assert.equal(assess(c,a).pass,true);assert.equal(assess(c,b).pass,true);
  const signature=events=>events.map(n=>[n.on,n.up,n.midi]);
  assert.deepEqual(signature(realize(c,a).events),signature(realize(c,b).events));
  assert.ok(compare(c,a,b).pass);assert.equal(compare(c,a,a).pass,false);
  assert.equal(assess(c,[]).pass,false);assert.ok(assess(c,[]).misses.length>=2);
 }
 assert.equal(compare(CASES.guide,...first).different,7);
 assert.equal(compare(CASES.transfer,...later).different,13);
});
test('pedal-up at hand-up prevents a new tail without damping a different key still held',()=>{
 const c=CASES.guide,programmed=program([[1,13]]),data=realize(c,programmed).events;
 const c5=data.find(n=>n.id==='bridge'),f3=data.find(n=>n.id==='f');
 assert.equal(c5.up,13);assert.equal(c5.end,13);assert.equal(c5.tail,false);
 assert.equal(f3.on,12);assert.equal(f3.up,14);assert.equal(f3.end,14);
 assert.equal(realize(c,GUIDE).events.find(n=>n.id==='bridge').end,22,'an exact same-tick down catches the key-up');
 const late=realize(c,program([[14,24]])).events;
 assert.equal(late.find(n=>n.id==='bridge').end,13,'later down cannot revive it');
});
test('late/overwashed harmony and the closure gap fail independently of keeping low notes',()=>{
 const c=CASES.guide,late=assess(c,program([[1,13],[14,22]]));
 assert.equal(late.misses.length,0);
 assert.deepEqual(late.residue.map(n=>[n.id,n.tick,n.silence]),[['e',12,false],['g',12,false]]);
 const washed=assess(c,program([[0,28]]));
 assert.ok(washed.residue.some(r=>r.silence&&r.tick===24));assert.equal(washed.pass,false);
 assert.equal(intervals(c,[{tick:4,down:true}]).valid,false);
 const dupe=change(c,change(c,[],2,true),4,true);
 assert.equal(assess(c,dupe).pedalValid,false);
});
test('held-out same-pitch reattack closes the old voice at the new onset (never layering it)',()=>{
 const c=CASES.transfer,ev=audioPlan(c,later[0]).events;
 const before=ev.find(n=>n.id==='f2'),after=ev.find(n=>n.id==='f3');
 assert.equal(before.midi,after.midi);assert.equal(before.latchTo,29);
 assert.equal(before.end,24);assert.equal(after.on,24);assert.ok(Math.abs(before.at+before.length-after.at)<1e-8);
 assert.equal(after.end,29);
});
