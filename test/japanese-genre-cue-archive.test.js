import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,initial,read,moveBand,toggle,overlap,audioPlan} from '../src/japanese-genre-cue-archive-model.js';
const {guide,transfer}=CASES;
const correct=(c,alt=false)=>({g:{band:alt?[c.g.start[1],c.g.end[0]]:[c.g.start[0],c.g.end[1]],marks:[...c.g.pulses]},j:{band:[...c.j.span]},
 tags:Object.fromEntries(c.exhibits.map(x=>[x.id,x.tag]))});
test('different activities and initial/held-out originals; plural correct overlap windows rather than a memorized onset',()=>{
 for(const c of [guide,transfer]){
  assert.equal(read(c,initial(c)).pass,false);
  assert.equal(read(c,correct(c)).pass,true);assert.equal(read(c,correct(c,true)).pass,true);
  const d=correct(c);d.g.band=[0,c.g.size];
  const r=read(c,d);assert.equal(r.overlap,false);assert.equal(r.pulse,true);assert.equal(r.curtain,true);
  d.g=correct(c).g;d.j.band=[c.j.span[0]-1,c.j.span[1]+1];
  assert.equal(read(c,d).curtain,false);assert.equal(read(c,d).overlap,true);
 }
 assert.notDeepEqual(guide.g.reed,transfer.g.reed);assert.notDeepEqual(guide.j.sangen,transfer.j.sangen);
 assert.notEqual(guide.g.unit,transfer.g.unit);assert.notEqual(guide.j.unit,transfer.j.unit);
 assert.equal(read(transfer,correct(guide)).pass,false);
 assert.deepEqual(moveBand([4,7],'a',10,12),[6,7]);
 assert.deepEqual(moveBand([4,7],'b',2,12),[4,5]);
 assert.deepEqual(toggle([2,3],2,14),[3]);
});
test('Kangen pulse attacks do not stand in for the held shō model layer; lead remains independent',()=>{
 for(const c of [guide,transfer]){
  const d=correct(c),a=audioPlan(c,'g',d),b=audioPlan(c,'g',initial(c));
  assert.deepEqual(a.events.filter(x=>x.voice==='reed'),b.events.filter(x=>x.voice==='reed'));
  const layer=a.events.filter(x=>x.voice==='wrap');
  assert.equal(layer.length,3);assert.ok(layer.every(x=>x.on/c.g.unit<=c.g.need[0]&&x.off/c.g.unit>=c.g.need[1]));
  const hits=a.events.filter(x=>x.voice==='frame');
  assert.deepEqual(hits.map(x=>x.tick),c.g.pulses);
  assert.ok(hits.every(x=>(x.off-x.on)/c.g.unit<.5));
  d.g.marks.push(2);
  if(!c.g.pulses.includes(2))assert.equal(read(c,d).pulse,false);
 }
});
test('Tegoto exercise removes only the voice proxy inside its marked instrumental window',()=>{
 for(const c of [guide,transfer]){
  const d=correct(c),valid=audioPlan(c,'j',d),wrong=audioPlan(c,'j',initial(c));
  const [lo,hi]=c.j.span.map(t=>t*c.j.unit);
  assert.ok(valid.events.filter(x=>x.voice==='song').every(x=>!overlap(x.on,x.off,lo,hi)));
  assert.ok(wrong.events.some(x=>x.voice==='song'&&overlap(x.on,x.off,lo,hi)));
  for(const key of ['sangen','koto']){
   const x=valid.events.filter(e=>e.voice===key);
   assert.deepEqual(x,wrong.events.filter(e=>e.voice===key));
   assert.ok(x.some(e=>overlap(e.on,e.off,lo,hi)));
  }
 }
});
test('explicit rest, unavailable item and freely reversible local inference are distinct even when misclassified',()=>{
 for(const c of [guide,transfer]){
  const d=correct(c),local=c.exhibits.find(x=>x.tag==='infer'),missing=c.exhibits.find(x=>x.tag==='unknown'),rest=c.exhibits.find(x=>x.tag==='rest');
  const hist=audioPlan(c,local.genre,d),test=audioPlan(c,local.genre,d,{hypothesis:true});
  const inferred=test.events.filter(x=>x.voice==='inference');
  assert.equal(inferred.length,1);assert.equal(inferred[0].pitch,local.clip[2]);
  assert.deepEqual(hist.events,test.events.filter(x=>x.voice!=='inference'));
  assert.equal(audioPlan(c,local.genre,d,{mode:'reference',hypothesis:true}).events.some(x=>x.voice==='inference'),false);
  d.tags[missing.id]='infer';d.tags[rest.id]='unknown';
  assert.equal(read(c,d).pass,false);
  assert.equal(audioPlan(c,missing.genre,d,{hypothesis:true}).events.some(x=>x.voice==='inference'),false);
 }
});
