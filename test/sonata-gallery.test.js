import assert from 'node:assert/strict';
import test from 'node:test';
import {STUDIES,CLIP_BEATS,SOURCE,CELLS,clip,compile,createDeck,gradeSonata,tonicReference} from '../src/sonata-gallery-model.js';
const key=n=>((n%12)+12)%12;
const neutral=(study,rnd=()=>.25)=>createDeck(study,rnd);
const boardFor=(deck,ids=SOURCE)=>ids.map(id=>deck.find(e=>e.clip.id===id)?.label||'');
const labels={exposition:'V',recapitulation:'I'};
test('the same S material is transposed by a fifth from recapitulation to exposition with a new real bass and local cadence',()=>{
 for(const study of Object.values(STUDIES)){
  const a=clip(study,'sV'),b=clip(study,'sI');
  assert.equal(a.arrival,7);assert.equal(b.arrival,0);assert.equal(a.authenticCadence,true);assert.equal(b.authenticCadence,true);
  assert.equal(a.endBassClass,key(study.tonic+7));assert.equal(b.endBassClass,key(study.tonic));
  assert.deepEqual(a.melody.map(n=>[n.beat,n.length,n.pitch-7]),b.melody.map(n=>[n.beat,n.length,n.pitch]));
  assert.ok(a.notes.some(n=>n.layer==='bass'));assert.ok(a.notes.some(n=>n.layer==='harmony'));
 }
});
test('P in tonic is reused; both transitions start on P but separate sufficient voice/harmonic evidence from subtle labels',()=>{
 for(const study of Object.values(STUDIES)){
  assert.equal(SOURCE[0],SOURCE[4]);
  const a=clip(study,'trV'),b=clip(study,'trI'),p=clip(study,'p');
  assert.deepEqual(a.melody.filter(n=>n.beat<2),p.melody.filter(n=>n.beat<2));
  assert.deepEqual(b.melody.filter(n=>n.beat<2),p.melody.filter(n=>n.beat<2));
  assert.ok(a.melody.some(n=>n.beat===5&&key(n.pitch)===key(study.tonic+6)));
  assert.equal(a.arrival,7);assert.equal(b.arrival,0);
  assert.equal(a.authenticCadence,true);assert.equal(b.authenticCadence,true);
  assert.notEqual(p.material,clip(study,'sI').material);
 }
});
test('the development audibly transforms P in two minor regions and prepares tonic with dominant, without tonic arrival',()=>{
 for(const s of Object.values(STUDIES)){
  const d=clip(s,'dev'),w=clip(s,'devWrong');
  assert.deepEqual(d.bed.slice(0,2).map(h=>h.triad[1]),[3,3]);
  assert.notEqual(d.bed[0].root,d.bed[1].root);
  assert.equal(d.endBassClass,key(s.tonic+7));assert.equal(d.authenticCadence,false);
  assert.notEqual(d.endBassClass,w.endBassClass);
  assert.notDeepEqual(d.melody.slice(0,2).map(n=>n.pitch),clip(s,'p').melody.slice(0,2).map(n=>n.pitch));
 }
});
test('transfer changes tonic, motives, tempo and deck assignment rather than reusing hidden guide prompts',()=>{
 const a=STUDIES.guide,b=STUDIES.transfer;
 assert.notEqual(a.tonic,b.tonic);assert.notEqual(a.bpm,b.bpm);assert.notDeepEqual(a.p,b.p);assert.notDeepEqual(a.s,b.s);
 const first=neutral(b,()=>.25),second=neutral(b,()=>.75);
 assert.notDeepEqual(first.map(x=>x.clip.id),second.map(x=>x.clip.id));
 assert.deepEqual(first.map(x=>x.label),second.map(x=>x.label));
 assert.equal(new Set(first.map(x=>x.clip.id)).size,8);
});
test('the note stream uses equal-length cards and continuous section joins down to the final tonic',()=>{
 for(const s of Object.values(STUDIES)){
  const p=compile(s,SOURCE);
  assert.equal(p.beats,56);assert.equal(p.bpm,s.bpm);
  for(let i=0;i<CELLS.length;i++){
   const cell=p.notes.filter(e=>e.cell===i);
   assert.equal(Math.min(...cell.map(n=>n.beat)),i*CLIP_BEATS);
   assert.equal(Math.max(...cell.map(n=>n.beat+n.length)),(i+1)*CLIP_BEATS);
  }
  const basses=p.notes.filter(n=>n.layer==='bass');
  for(let i=0;i<basses.length-1;i++)assert.equal(basses[i].beat+basses[i].length,basses[i+1].beat);
  assert.equal(key(basses.at(-1).pitch),key(s.tonic));
  assert.ok(tonicReference(s).notes.every(n=>[0,4,7].includes(key(n.pitch-s.tonic))));
  assert.ok(compile(s,['sV'],{melodyOnly:true}).notes.every(n=>n.layer==='melody'));
 }
});
test('theme identity, tonal version and explicit labels are independently scored',()=>{
 for(const study of Object.values(STUDIES)){
  const deck=neutral(study),board=boardFor(deck);
  assert.ok(gradeSonata(study,deck,board,labels).pass);
  const broken=boardFor(deck,['sI','trV','sIV','devWrong','p','trI','sI']);
  const res=gradeSonata(study,deck,broken,{exposition:'I',recapitulation:'I'});
  assert.equal(res.themeScore,6);assert.equal(res.harmonyScore,5);assert.equal(res.labels.exposition,false);
  assert.equal(res.cells[0].harmony,true);assert.equal(res.cells[2].material,true);
  assert.equal(res.cells[3].material,true);
  assert.equal(res.pass,false);
 }
});
