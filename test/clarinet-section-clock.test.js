import test from 'node:test';
import a from 'node:assert/strict';
import { getStudy } from '../src/clarinet-section-articulation-model.js';
import { clarinetSectionClockBin as bin } from '../src/clarinet-section-articulation-game.js';
test('same public 3/8 clock offers six exact half-open eighth-note intervals, no notes or private outcome',()=>{
 for(const id of ['guide','transfer']){
  const study=getStudy(id);
  const seen=new Set();
  const publicOnly=new Proxy(study,{get(t,key){a.ok(['meter','barTicks','tickMs','durationMs'].includes(key),'read private property '+key);seen.add(key);return t[key];}});
  for(let index=0;index<6;index++){
   const first=250*index;
   for(const time of [first,first+100,first+249.999])a.equal(bin(publicOnly,time),index);
  }
  for(const invalid of [-1, -0.00001, 1500, 1500.005, 24000, NaN, Infinity, null, undefined])a.equal(bin(publicOnly,invalid),null);
  a.deepEqual([...seen].sort(),['barTicks','durationMs','meter','tickMs']);
 }
});
test('future unsupported meter, bad grid or inconsistent duration does not illuminate a false position',()=>{
 const pub=getStudy('guide');
 for(const bad of [{...pub,meter:'6/8'},{...pub,barTicks:25},{...pub,tickMs:-31.25},{...pub,durationMs:1499},null,{}])
  a.equal(bin(bad,400),null);
});
