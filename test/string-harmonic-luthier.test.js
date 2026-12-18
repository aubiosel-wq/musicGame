import test from 'node:test';
import assert from 'node:assert/strict';
import {
 CASES,STRINGS,DETENTS,METHODS,TOLERANCE_CENTS,publicMeta,newDraft,put,clear,grade,stringTone,auditionPlan
} from '../src/string-harmonic-luthier-model.js';

// Independent fixed authored piano-equivalent score rows: onset, length in quarter beats,
// concert MIDI. All expected frequencies below are numerical fixture constants.
const F={
 guide:{
  instrument:'violin',tuning:[55,62,69,76],bpm:96,meter:[4,4],total:8,samples:240000,
  lead:[[0,1.5,81],[2,1,86],[3,1,88],[4,1,74],[5,2,81],[7,1,86]],
  rest:[[1.5,2]],support:[[0,1.5,50],[2,1,57],[3,1,57],[4,2,50],[6,1,54],[7,1,50]],
  layouts:[
   [['II','1/2'],['III','1/4'],['I','1/2'],['III','1/2'],['II','2/4'],['III','3/4']],
   [['III','1/3'],['III','3/4'],['II','1/3'],['IV','2/3'],['III','2/3'],['III','1/4']]
  ],
  alternatives:[880.9943037522228,1174.6590716696303,1320,587.9931539726239,880.9943037522228,1174.6590716696303],
  methodFoil:{slot:'n5',string:'III',detent:'2/3',method:'stop',hz:880.9943037522228},
  octaveFoil:{slot:'n2',string:'III',detent:'2/4',method:'touch',upOctave:86,wrong:74}
 },
 transfer:{
  instrument:'viola',tuning:[48,55,62,69],bpm:80,meter:[3,4],total:9,samples:324000,
  lead:[[0,1.5,74],[2,1,67],[3,1.5,81],[5,1,72],[6,1,67],[7,1.5,74]],
  rest:[[1.5,2],[4.5,5],[8.5,9]],support:[[0,1,55],[1.5,1.5,55],[3,2,62],[5,1,48],[6,1,55],[7,1.5,50]],
  layouts:[
   [['II','1/2'],['III','1/2'],['I','1/2'],['IV','1/4'],['III','2/4'],['II','2/4']],
   [['III','2/3'],['IV','1/3'],['II','1/3'],['IV','3/4'],['IV','2/3'],['III','1/3']]
  ],
  alternatives:[587.9931539726239,392.43834795089793,880.9943037522228,523.2511306011972,392.43834795089793,587.9931539726239],
  methodFoil:{slot:'n1',string:'III',detent:'2/3',method:'stop',hz:587.9931539726239},
  octaveFoil:{slot:'n4',string:'IV',detent:'2/4',method:'touch',upOctave:72,wrong:60}
 }
};
const close=(actual,expected,epsilon=1e-9)=>assert.ok(Math.abs(actual-expected)<epsilon,`${actual} not near ${expected}`);
const write=(c,n=0)=>F[c].layouts[n].reduce((draft,[string,detent],i)=>
 put(c,draft,{slot:'n'+(i+1),string,detent,method:'touch'}),newDraft(c));
const events=(c,draft,mode,stem='lead')=>auditionPlan(c,draft,{mode,stem}).events;
const noMethod=({method,...e})=>e;
const scoreTuples=rows=>rows.map(x=>[x.at,x.duration,x.midi]);
const actualSupportFrames=(out)=>out.map(e=>[Math.round(e.start*48000),Math.round(e.end*48000),e.midi]);
const fixedScoreFrames=(f,score)=>score.map(([at,d,m])=>[Math.round(at*2880000/f.bpm),Math.round((at+d)*2880000/f.bpm),m]);

test('original score aliases print unchanged durations, rests and tuning in both meters',()=>{
 for(const [id,f] of Object.entries(F)){
  const c=publicMeta(id);
  assert.equal(c,CASES[id]);assert.ok(Object.isFrozen(c.score)&&Object.isFrozen(c.slots[0]));
  assert.equal(c.origin,'nut');assert.equal(c.instrument,f.instrument);assert.equal(c.bpm,f.bpm);
  assert.equal(c.beats,f.total);assert.deepEqual([c.meter.num,c.meter.den],f.meter);
  assert.deepEqual(c.strings.map(s=>s.midi),f.tuning);assert.deepEqual(c.strings.map(s=>s.id),['IV','III','II','I']);
  assert.deepEqual(scoreTuples(c.slots),f.lead);assert.ok(c.slots.every(n=>n.pitchKind==='sounding'));
  assert.deepEqual(c.score.filter(n=>n.rest).map(n=>[n.at,n.at+n.duration]),f.rest);
  assert.deepEqual(scoreTuples(c.accompaniment),f.support);
  assert.equal(c.bars.length,f.total/f.meter[0]);
  assert.equal(c.bars.at(-1).end,f.total);
  assert.ok(!('correct' in c)&&!('solutions' in c)&&!('assignments' in c));
  assert.equal(c.seconds*48000,f.samples);
 }
 assert.notDeepEqual(STRINGS.violin,STRINGS.viola);
 assert.equal(TOLERANCE_CENTS,3);assert.deepEqual(METHODS.map(m=>m.id),['touch','stop']);
});

test('smallest nonzero standing-wave mode satisfies full integer node constraint, including mirror and 2/4',()=>{
 for(const c of ['guide','transfer'])for(const s of ['IV','III','II','I']){
  for(const detent of DETENTS.filter(d=>d.num)){
   const t=stringTone(c,s,detent.id,'touch');
   let first=1;
   while((detent.num*first)%detent.den!==0)first++;
   assert.equal(t.partial,first);assert.equal(t.node.den,first);
   close(Math.sin(Math.PI*first*detent.x),0);
   close(t.hz/t.baseHz,first);
  }
 }
 for(const name of ['1/4','1/3']){
  const mirror=name==='1/4'?'3/4':'2/3';
  const a=stringTone('guide','III',name,'touch'),b=stringTone('guide','III',mirror,'touch');
  close(a.node.x+b.node.x,1);assert.equal(a.hz,b.hz);assert.equal(a.partial,b.partial);
 }
 const two=stringTone('guide','III','2/4','touch'),one=stringTone('guide','III','1/2','touch');
 assert.deepEqual(two.node,one.node);assert.equal(two.partial,2);assert.equal(two.hz,one.hz);
});

test('position orientation changes firm stop but not mirror touch; open comparator is not induced harmonic',()=>{
 const anchor=293.6647679174076;
 const low=stringTone('guide','III','1/3','stop'),high=stringTone('guide','III','2/3','stop');
 close(low.hz,anchor*1.5);close(high.hz,anchor*3);assert.ok(high.hz>low.hz);
 assert.equal(low.partial,null);assert.equal(high.hz,stringTone('guide','III','2/3','touch').hz);
 const endpoint=stringTone('guide','III','0','touch'),open=stringTone('guide','III','0','stop');
 assert.equal(endpoint.reason,'endpoint');assert.equal(endpoint.hz,null);assert.ok(!endpoint.ok);
 assert.equal(open.hz,open.baseHz);assert.equal(open.midi,62);assert.equal(open.partial,null);
 assert.equal(stringTone('guide','III','4/4','touch'),null);
 assert.equal(stringTone('guide','III','0.5','touch'),null);
});

for(const [c,f] of Object.entries(F)){
 test(c+' admits two genuinely different complete scoring solutions and range-equivalent octave choices',()=>{
  for(const i of [0,1]){
   const draft=write(c,i), r=grade(c,draft);
   assert.equal(r.pass,true);assert.deepEqual(r.issues,[]);assert.equal(r.results.length,6);
   assert.ok(r.results.every(q=>q.pitch&&q.method&&q.authored.method==='touch'));
  }
  const a=write(c),b=write(c,1);
  assert.notEqual(a.rows[0].string,b.rows[0].string);
  const rhz=events(c,b,'draft').map(e=>e.hz);
  rhz.forEach((hz,i)=>close(hz,f.alternatives[i]));
  const quantizedError=grade(c,b).results[0].deltaCents;
  close(quantizedError,1.955000865387,1e-8);
  assert.ok(Math.abs(quantizedError)<TOLERANCE_CENTS);
 });
 test(c+' exact frequency method foil remains audible at same time and pitch yet only method fails',()=>{
  const good=write(c,1),foil=put(c,good,f.methodFoil),a=auditionPlan(c,good,{mode:'draft'}),b=auditionPlan(c,foil,{mode:'draft'});
  close(a.events.find(e=>e.id===f.methodFoil.slot).hz,f.methodFoil.hz);assert.equal(a.events.length,12);
  assert.deepEqual(a.events.map(noMethod),b.events.map(noMethod));assert.equal(b.events.find(e=>e.id===f.methodFoil.slot).method,'stop');
  const result=grade(c,foil);
  assert.deepEqual(result.checks,{complete:true,integrity:true,pitch:true,method:false});assert.equal(result.pass,false);
  assert.deepEqual(result.issues.map(i=>[i.code,i.slot]),[['wrong-method',f.methodFoil.slot]]);
 });
 test(c+' 2/4 shifts a requested fourth-mode control down an octave without moving any attack or duration',()=>{
  const good=write(c),foil=put(c,good,f.octaveFoil),a=events(c,good,'draft'),b=events(c,foil,'draft'),r=grade(c,foil);
  assert.deepEqual(a.map(n=>[n.id,n.start,n.end]),b.map(n=>[n.id,n.start,n.end]));
  const n=b.find(n=>n.id===f.octaveFoil.slot);
  assert.equal(n.targetMidi,f.octaveFoil.upOctave);assert.equal(n.midi,f.octaveFoil.wrong);
  assert.equal(r.checks.method,true);assert.equal(r.checks.pitch,false);assert.equal(r.pass,false);
  assert.deepEqual(r.issues.map(i=>i.code),['wrong-pitch']);
 });
}

test('A/B, the two solos, and exact sample windows preserve each immutable source stem',()=>{
 for(const [c,f] of Object.entries(F)){
  const draft=write(c,1),raw=auditionPlan(c,draft),built=auditionPlan(c,draft,{mode:'draft'});
  assert.deepEqual(raw.events.filter(e=>e.stem==='accompaniment'),built.events.filter(e=>e.stem==='accompaniment'));
  assert.deepEqual(actualSupportFrames(events(c,draft,'draft','accompaniment')),fixedScoreFrames(f,f.support));
  assert.deepEqual(actualSupportFrames(events(c,draft,'reference')),fixedScoreFrames(f,f.lead));
  assert.deepEqual(actualSupportFrames(events(c,draft,'draft')),fixedScoreFrames(f,f.lead));
  assert.equal(raw.seconds*48000,f.samples);assert.equal(built.seconds,raw.seconds);
  for(const e of raw.events){
   assert.ok(!('string' in e)&&!('detent' in e)&&!('partial' in e));
   if(e.stem==='lead')assert.equal(e.method,'reference');
  }
  for(const [start,end] of f.rest){
   const l=start*60/f.bpm,r=end*60/f.bpm;
   assert.ok(events(c,draft,'draft').every(e=>e.end<=l||e.start>=r));
  }
 }
});

test('empty, endpoint, copied interface choices and wrong-case files cannot create ghost lead audio or credit',()=>{
 const empty=newDraft('transfer');
 assert.equal(grade('transfer',empty).pass,false);
 assert.equal(events('transfer',empty,'draft').length,0);
 assert.equal(events('transfer',empty,'draft','both').length,6);
 const endpoint=put('transfer',write('transfer'),{slot:'n1',string:'II',method:'touch',detent:'0'});
 assert.equal(grade('transfer',endpoint).issues[0].code,'not-an-interior-node');
 assert.ok(!events('transfer',endpoint,'draft').some(n=>n.id==='n1'));
 assert.equal(grade('transfer',write('guide')).issues[0].code,'invalid-draft');
 const transplanted=F.guide.layouts[0].reduce((d,[string,detent],i)=>
  put('transfer',d,{slot:'n'+(i+1),string,detent,method:'touch'}),empty);
 assert.equal(grade('transfer',transplanted).pass,false);
 assert.equal(grade('transfer',transplanted).checks.complete,true);
 assert.equal(grade('transfer',transplanted).checks.method,true);
});

test('linear drafts are bounded; duplicate/malformed rows and asserted proof cannot influence sound/timing/score',()=>{
 const compliant=write('guide',1);
 const cheat={...F.guide.methodFoil,hz:880.9943037522228,midi:81,
  at:0,duration:9,oscillator:'trusted',isNatural:true,verified:true,pass:true};
 const plan=put('guide',compliant,cheat);
 assert.deepEqual(Object.keys(plan.rows[4]),['slot','string','detent','method']);
 assert.equal(grade('guide',plan).pass,false);
 assert.deepEqual(auditionPlan('guide',plan,{mode:'draft'}).events.map(noMethod),
  auditionPlan('guide',compliant,{mode:'draft'}).events.map(noMethod));
 const dup={...compliant,rows:[...compliant.rows,compliant.rows[0]]};
 assert.ok(grade('guide',dup).issues.some(i=>i.code==='duplicate-slot'&&i.slot==='n1'));
 assert.ok(!events('guide',dup,'draft').some(n=>n.id==='n1'));
 const n={...compliant,rows:[...compliant.rows,{slot:'not-a-real-onset',string:'I',detent:'1/2',method:'touch'}]};
 assert.equal(grade('guide',n).checks.integrity,false);
 assert.equal(grade('guide',{...compliant,rows:Array(13).fill(compliant.rows[0])}).issues[0].code,'invalid-draft');
});

test('replace and clear preserve unaffected rows, stem and immutable source',()=>{
 const c='transfer',d=write(c),cleared=clear(c,d,'n2'),again=put(c,cleared,{slot:'n2',string:'IV',detent:'1/3',method:'touch'});
 assert.equal(d.rows.length,6);assert.equal(cleared.rows.length,5);assert.equal(again.rows.length,6);
 assert.notEqual(again.rows[1],d.rows[1]);assert.ok(Object.isFrozen(again.rows[1]));
 assert.deepEqual(again.rows.filter(r=>r.slot!=='n2'),d.rows.filter(r=>r.slot!=='n2'));
 assert.equal(grade(c,cleared).pass,false);assert.equal(grade(c,again).pass,true);
 assert.deepEqual(events(c,cleared,'draft','accompaniment'),events(c,again,'draft','accompaniment'));
 assert.deepEqual(clear(c,d),newDraft(c));
});
