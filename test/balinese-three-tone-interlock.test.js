import test from 'node:test';
import assert from 'node:assert/strict';
import {
 CASES,PARTS,publicMeta,newDraft,put,clear,grade,auditionPlan,notationEvidence
} from '../src/balinese-three-tone-interlock-model.js';

const ORIGINAL={
 guide:{count:16,step:180,hit:112,bottom:141,frames:138240,f0:[280,330,403],
  notes:[[0,'L'],[1,'M'],[2,'H'],[3,'M'],[4,'L'],[5,'M'],[6,'H'],[7,'M'],[9,'L'],[10,'M'],[11,'H'],[12,'M']],
  lower:[[0,'H'],[2,'H'],[3,'H'],[6,'H'],[10,'M'],[12,'M']],points:[2,6,10,12],aMid:[[1,5,10],[3,5,10]],
  quiet:[8,13,14,15],windows:[[69120,77760],[112320,138240]],quietMove:[7,8]},
 transfer:{count:18,step:152,hit:96,bottom:121,frames:131328,f0:[314,376,455],
  notes:[[0,'M'],[1,'H'],[2,'M'],[4,'L'],[5,'M'],[6,'H'],[8,'M'],[9,'L'],[10,'H'],[12,'M'],[14,'L'],[15,'H']],
  lower:[[0,'L'],[1,'H'],[6,'L'],[8,'M'],[14,'L'],[15,'H']],points:[1,8,14,15],aMid:[[0,5,12],[0,2,12]],
  quiet:[3,7,11,13,16,17],windows:[[21888,29184],[51072,58368],[80256,87552],[94848,102144],[116736,131328]],quietMove:[8,7]}
};
function write(c,k=0,mid=ORIGINAL[c].aMid[k]){
 const spec=ORIGINAL[c];
 let d=newDraft(c);
 for(const [tick,pitch]of spec.notes){
  const voice=pitch==='L'||pitch==='M'&&mid.includes(tick)?'A':'B';
  d=put(c,d,{kind:'note',voice,tick,pitch});
 }
 d=put(c,d,{kind:'witness',point:'cue',tick:spec.points[0]});
 return put(c,d,{kind:'witness',point:'landing',tick:spec.points.at(-1)});
}
const stem=(c,d,part,mode='draft')=>auditionPlan(c,d,{mode,part}).events;
const shape=({id,voice,...rest})=>rest;
const q=(s)=>Math.round(s*48000);
const move=(c,d,voice,a,b)=>{
 const pitch=d.rows.find(n=>n.voice===voice&&n.tick===a)?.pitch;
 const from=put(c,d,{kind:'note',voice,tick:a,pitch:null});
 return put(c,from,{kind:'note',voice,tick:b,pitch});
};
const pitchList=(x)=>x.map(e=>e.pitch).sort();

test('safe scene metadata carries no source attacks, protected cells or witness solutions',()=>{
 for(const [c,f]of Object.entries(ORIGINAL)){
  const m=publicMeta(c);assert.equal(m,CASES[c]);assert.equal(m.tickCount,f.count);assert.equal(m.stepMs,f.step);
  assert.deepEqual(m.ticks,Array.from({length:f.count},(_,i)=>i));assert.equal(q(m.seconds),f.frames);
  assert.deepEqual(m.pitches.map(p=>p.hz),f.f0);assert.ok(Object.isFrozen(m.pitches[0]));
  assert.deepEqual(m.voices.map(x=>[x.id,x.keys]),[['A',['L','M']],['B',['M','H']]]);
  for(const key of ['composite','lower','quiet','cue','landing','expected','solution'])assert.ok(!(key in m));
  assert.deepEqual(PARTS,['full','composite','lower','A','B']);
 }
});

for(const [c,f]of Object.entries(ORIGINAL)){
 test(c+' accepts plural middle handoffs while preserving an exact common composite and separate true solos',()=>{
  const a=write(c,0),b=write(c,1),notes=stem(c,null,'composite','reference'),ra=grade(c,a),rb=grade(c,b,{evidence:'notated'});
  assert.equal(ra.pass,true);assert.equal(rb.pass,true);assert.deepEqual(ra.issues,[]);assert.deepEqual(rb.issues,[]);
  assert.equal(rb.evidence,'notated');assert.equal(ra.hearingVerified,false);assert.equal(rb.performanceMeasured,false);
  assert.deepEqual(notes.map(n=>[n.tick,n.pitch]),f.notes);
  for(const d of [a,b]){
   assert.deepEqual(stem(c,d,'composite').map(shape),notes.map(shape));
   assert.deepEqual(stem(c,d,'lower'),stem(c,null,'lower','reference'));
   assert.equal(stem(c,d,'full').length,f.notes.length+f.lower.length);
   for(const rack of ['A','B']){
    const s=stem(c,d,rack);assert.ok(s.some(n=>n.pitch==='M'));assert.ok(s.every(e=>e.voice===rack));
   }
  }
  assert.notDeepEqual(stem(c,a,'A'),stem(c,b,'A'));assert.notDeepEqual(stem(c,a,'B'),stem(c,b,'B'));
  for(const v of ['A','B'])assert.throws(()=>stem(c,null,v,'reference'),TypeError);
 });
 test(c+' detects same-count hole/double and same-count misuse of a deliberately quiet cell',()=>{
  const a=write(c),proper=stem(c,a,'composite'), wrong=move(c,a,'A',5,6);
  const out=stem(c,wrong,'composite'),g=grade(c,wrong);
  assert.equal(out.length,proper.length);assert.deepEqual(pitchList(out),pitchList(proper));
  assert.equal(g.checks.count,true);assert.equal(g.checks.coverage,false);assert.equal(g.checks.overlap,false);
  assert.equal(g.checks.silence,true);assert.equal(g.checks.roles,true);assert.equal(g.pass,false);
  assert.deepEqual(g.issues.filter(x=>['missed-attack','simultaneous-attacks'].includes(x.code)).map(x=>[x.tick,x.code]),
   [[5,'missed-attack'],[6,'simultaneous-attacks']]);
  assert.equal(out.filter(n=>n.tick===6).length,2);assert.equal(out.filter(n=>n.tick===5).length,0);
  assert.deepEqual(stem(c,a,'lower'),stem(c,wrong,'lower'));
  const [from,to]=f.quietMove,held=move(c,a,'B',from,to),t=grade(c,held);
  assert.equal(stem(c,held,'composite').length,proper.length);assert.equal(t.checks.count,true);
  assert.equal(t.checks.overlap,true);assert.equal(t.checks.coverage,false);assert.equal(t.checks.silence,false);
  assert.ok(t.issues.some(x=>x.code==='protected-quiet-cell'&&x.tick===to));
 });
 test(c+' wrong owner is rejected even when source, combined pitch and total audition are unchanged',()=>{
  const a=write(c),tick=4,freed=put(c,a,{kind:'note',voice:'A',tick,pitch:null});
  const wrong=put(c,freed,{kind:'note',voice:'B',tick,pitch:'L'}),g=grade(c,wrong);
  assert.deepEqual(stem(c,wrong,'full').map(shape),stem(c,a,'full').map(shape));
  assert.notDeepEqual(stem(c,wrong,'A'),stem(c,a,'A'));assert.notDeepEqual(stem(c,wrong,'B'),stem(c,a,'B'));
  assert.equal(g.pass,false);assert.deepEqual(g.issues,[{code:'wrong-owner-band',voice:'B',tick,pitch:'L'}]);
  assert.ok(Object.entries(g.checks).every(([k,v])=>v===(k!=='roles')));
  const noSharing=write(c,0,f.notes.filter(([,p])=>p==='M').map(([i])=>i));
  assert.equal(grade(c,noSharing).checks.sharedMiddle,false);
  assert.equal(grade(c,noSharing).pass,false);
  assert.deepEqual(stem(c,noSharing,'composite').map(shape),stem(c,a,'composite').map(shape));
 });
 test(c+' first and last real matching attacks require actual witnesses, not any lower occurrence',()=>{
  const d=write(c),g=grade(c,d),last=f.points.at(-1),first=f.points[0];
  assert.deepEqual([g.proof.cue.picked,g.proof.landing.picked],[first,last]);assert.equal(g.proof.cue.match,true);
  const mistaken=put(c,d,{kind:'witness',point:'landing',tick:f.points.at(-2)}),r=grade(c,mistaken);
  assert.equal(r.proof.landing.match,true);assert.equal(r.checks.landing,false);assert.equal(r.pass,false);
  const falseBeginning=put(c,d,{kind:'witness',point:'cue',tick:0}),check=grade(c,falseBeginning);
  assert.equal(check.proof.cue.match,false);assert.equal(check.checks.cue,false);assert.equal(check.pass,false);
  const current=d.rows.find(n=>n.tick===first);
  const missing=put(c,d,{kind:'note',voice:current.voice,tick:first,pitch:null});
  const notPlay=grade(c,missing);
  assert.equal(notPlay.proof.cue.expected,first);assert.equal(notPlay.proof.cue.match,false);assert.equal(notPlay.pass,false);
  const repeat=put(c,d,{kind:'note',voice:current.voice==='A'?'B':'A',tick:first,pitch:current.pitch});
  assert.equal(grade(c,repeat).proof.cue.match,false);
  const access=notationEvidence(c);
  assert.deepEqual([access.cue,access.landing],[first,last]);assert.deepEqual(access.quiet,f.quiet);
  assert.ok(access.composite.every(e=>!('voice' in e)));assert.equal(access.hearingVerified,false);
 });
}

test('isolated note, lower and composite plans lock original 48 kHz windows and all actual rests in both scores',()=>{
 for(const [c,f]of Object.entries(ORIGINAL)){
  const d=write(c),reference=auditionPlan(c),draft=auditionPlan(c,d,{mode:'draft'});
  assert.equal(q(reference.seconds),f.frames);assert.equal(reference.seconds,draft.seconds);
  assert.equal(reference.events.length,18);assert.equal(draft.events.length,18);
  for(const e of reference.events){
   const isLower=e.voice==='lower',len=isLower?f.bottom:f.hit,hz=f.f0[['L','M','H'].indexOf(e.pitch)];
   assert.deepEqual([q(e.start),q(e.end)],[e.tick*f.step*48,(e.tick*f.step+len)*48]);
   assert.equal(e.hz,isLower?hz/2:hz);
  }
  assert.deepEqual(stem(c,null,'lower','reference').map(e=>[e.tick,e.pitch]),f.lower);
  for(const p of [reference,draft])for(const [a,b]of f.windows)
   assert.ok(p.events.every(e=>q(e.end)<=a||q(e.start)>=b));
  // Empty assessment script never auto-schedules the answer on editable bars.
  assert.deepEqual(stem(c,newDraft(c),'composite'),[]);
  assert.equal(stem(c,newDraft(c),'full').length,f.lower.length);
 }
});

test('same neutral summed waveform for timbre-identical corrected and wrong provenance, matched versus changed stems',()=>{
 const c='transfer',d=write(c);
 const bad=put(c,put(c,d,{kind:'note',voice:'A',tick:4,pitch:null}),{kind:'note',voice:'B',tick:4,pitch:'L'});
 const sample=(notes,index)=>notes.reduce((sum,e)=>{
  if(index<q(e.start)||index>=q(e.end))return sum;
  return sum+e.gain*Math.sin(Math.PI*2*e.hz*((index-q(e.start))/48000));
 },0);
 const a=stem(c,d,'full'),b=stem(c,bad,'full'),aSolo=stem(c,d,'A'),bSolo=stem(c,bad,'A');
 const n=q(.61)+123;
 assert.equal(sample(a,n),sample(b,n));assert.ok(Math.abs(sample(aSolo,n)-sample(bSolo,n))>.001);
 assert.equal(grade(c,bad).pass,false);
});

test('invalid rows, same-rack/station aliases and caller-supplied proof cannot buy credit or move an event',()=>{
 const d=write('guide'),r=d.rows[0],same=put('guide',d,{kind:'note',...r,hz:999,start:20,verified:true});
 assert.deepEqual(same,d);assert.deepEqual(Object.keys(same.rows[0]),['voice','tick','pitch']);
 const dup={...d,rows:[...d.rows,r]},rank=grade('guide',dup);
 assert.equal(rank.checks.integrity,false);assert.equal(rank.pass,false);
 assert.equal(stem('guide',dup,'composite').some(n=>n.tick===r.tick),false);
 const noMarks={...d,witness:{cue:99,landing:12},heardVerified:true,pass:true};
 assert.equal(grade('guide',noMarks).pass,false);assert.equal(grade('transfer',d).pass,false);
 const cleared=clear('guide');assert.deepEqual(cleared,newDraft('guide'));assert.equal(cleared.rows.length,0);
 assert.ok(Object.isFrozen(d.rows)&&Object.isFrozen(d.witness));
});
