import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {
 CASES,publicMeta,newDraft,put,clear,grade,reductionScore,auditionPlan
} from '../src/foreground-reduction-desk-model.js';

const CASE={
 guide:{
  bpm:90,num:4,seconds:8,samples:384000,counts:[16,12,7],
  hash:'0447da6294d46beae8cbbcec8722392865adc7f81c524f04f63b88e979809782',
  frames:[[0,4],[4,6],[6,8],[8,10],[10,12]],
  rests:[[3.5,4],[7.75,8],[9.75,10],[11.5,12]],
  direct:[['u1','b1'],['u7','b4'],['u9','b5'],['u13','b6'],['u16','b7']],
  alternate:[['u3','b1'],['u8','b4'],['u9','b5'],['u13','b6'],['u16','b7']],
  directions:[[76,79,74,71,72],[76,76,74,71,72]],bass:[48,52,53,55,48],
  bassFoil:['f2','i5',4,50,4.5,52],late:['u13','u15',8.5,9.25,71,74]
 },
 transfer:{
  bpm:72,num:3,seconds:7.5,samples:360000,counts:[15,13,5],
  hash:'1d61669f2344dfd4b810922dd3828ee9368889fd99dc877d3c66d38d2d4d02cc',
  frames:[[0,1.5],[1.5,3],[3,4.5],[4.5,6],[6,9]],
  rests:[[5.75,6],[8.5,9]],
  direct:[['u1','b1'],['u5','b2'],['u7','b3'],['u10','b4'],['u13','b5']],
  alternate:[['u3','b1'],['u6','b2'],['u7','b3'],['u10','b4'],['u13','b5']],
  directions:[[70,72,74,78,79],[70,75,74,78,79]],bass:[43,51,50,50,43],
  bassFoil:['f5','i10',6,42,6.5,43],late:['u10','u11',4.75,5.25,78,81]
 }
};
const voices=['upper','inner','bass'];
function insert(c,route){
 let d=newDraft(c);
 route.forEach(([u,b],i)=>{
  d=put(c,d,{frame:'f'+(i+1),lane:'upper',sourceId:u});
  d=put(c,d,{frame:'f'+(i+1),lane:'bass',sourceId:b});
 });
 return d;
}
const pairs=(notes)=>notes.map(n=>[n.start,n.end]);
const pick=(c,id)=>publicMeta(c).events.find(n=>n.id===id);
const within=(left,right)=>(left.start>=right.start&&left.end<=right.end);
const at48k=(a)=>Math.round(a*48000);
const round9=n=>Math.round(n*1e9)/1e9;
const notationValues={sixteenth:.25,eighth:.5,'dotted-eighth':.75,quarter:1,
 'dotted-quarter':1.5,half:2,'dotted-half':3,whole:4};

test('entire original three-voice note content, printed meter and necessary provenance survive source construction',()=>{
 for(const [k,f] of Object.entries(CASE)){
  const c=publicMeta(k);assert.equal(c,CASES[k]);assert.equal(c.bpm,f.bpm);assert.equal(c.total,3*f.num);
  assert.deepEqual(c.meter,{num:f.num,den:4});assert.equal(c.seconds,f.seconds);
  const tuples=Object.fromEntries(voices.map(v=>[v,c.events.filter(n=>n.voice===v).map(n=>[n.start,n.duration,n.midi])]));
  assert.deepEqual(Object.values(tuples).map(v=>v.length),f.counts);
  assert.equal(createHash('sha256').update(JSON.stringify(tuples)).digest('hex'),f.hash);
  assert.deepEqual(pairs(c.frames),f.frames);assert.deepEqual(pairs(c.rests),f.rests);
  assert.ok(!('rubric' in c)&&!('solutions' in c)&&!('validPitches' in c.frames[0]));
  assert.ok(Object.isFrozen(c.events)&&Object.isFrozen(c.score.upper[0]));
 }
});

test('every printed voice partitions score into authentic notes/rests; tied values do not create attacks',()=>{
 for(const k of Object.keys(CASE)){
  const c=publicMeta(k);
  let splitNotes=0;
  for(const v of voices){
   let cursor=0;
   for(const n of c.score[v]){
    assert.equal(n.start,cursor);
    const a=n.written,b=c.bars.find(b=>b.id===n.bar);
    assert.ok(a.length>0);assert.equal(a[0].start,n.start);assert.equal(a.at(-1).end,n.end);
    assert.ok(within(n,b));
    a.forEach((m,i)=>{
     assert.equal(notationValues[m.kind],m.duration);assert.ok(i===0||a[i-1].end===m.start);
     assert.equal(m.tieIn,!n.rest&&i>0);assert.equal(m.tieOut,!n.rest&&i<a.length-1);
    });
    assert.equal(n.beat,n.start-b.start+1);
    if(!n.rest&&a.length>1)splitNotes++;
    cursor=n.end;
   }
   assert.equal(cursor,c.total);
   assert.equal(auditionPlan(c,null,{voice:v}).events.length,c.score[v].filter(n=>!n.rest).length);
  }
  assert.ok(splitNotes>=2);
 }
});

for(const [k,f] of Object.entries(CASE)){
 test(k+' accepts different coherent original contours without grading taste or perception',()=>{
  for(const [i,path] of [f.direct,f.alternate].entries()){
   const d=insert(k,path),g=grade(k,d,{evidence:i?'notated':'audition-assisted'});
   assert.equal(g.pass,true);assert.deepEqual(g.issues,[]);assert.ok(g.checks.tendency&&g.checks.closure);
   assert.deepEqual(g.rows.filter(r=>r.lane==='upper').map(r=>r.event.midi),f.directions[i]);
   assert.deepEqual(g.rows.filter(r=>r.lane==='bass').map(r=>r.event.midi),f.bass);
   assert.equal(g.performanceMeasured,false);assert.equal(g.hearingVerified,false);
   assert.equal(g.evidence,i?'notated':'audition-assisted');
  }
 });
 test(k+' strong low beat wrong source still plays regardless of claimed bass lane, never earns credit',()=>{
  const d=insert(k,f.direct),[frame,sourceId,at,midi,a,b]=f.bassFoil;
  const good=grade(k,d).rows.find(n=>n.frame===frame&&n.lane==='bass').event;
  assert.deepEqual([good.start,good.midi],[a,b]);
  const foil=put(k,d,{frame,lane:'bass',sourceId}), r=grade(k,foil);
  const n=pick(k,sourceId);
  assert.deepEqual([n.voice,n.start,n.midi],['inner',at,midi]);
  const heard=auditionPlan(k,foil,{mode:'draft'});
  assert.equal(heard.events.length,10);assert.equal(heard.events.find(e=>e.id===sourceId).voice,'inner');
  assert.equal(heard.events.some(e=>e.id===good.id),false);
  assert.equal(r.checks.complete,true);assert.equal(r.checks.voice,false);assert.equal(r.pass,false);
  assert.ok(r.issues.some(q=>q.frame===frame&&q.code==='foreign-voice'));
  assert.deepEqual(heard.events.filter(e=>e.id!==sourceId),
   auditionPlan(k,d,{mode:'draft'}).events.filter(e=>e.id!==good.id));
 });
 test(k+' equally long, same-count nearby chord member cannot replace the true cadence line',()=>{
  const d=insert(k,f.direct),[original,sourceId,t0,t1,p0,p1]=f.late;
  const a=pick(k,original),b=pick(k,sourceId);
  assert.deepEqual([a.start,b.start,a.midi,b.midi],[t0,t1,p0,p1]);
  assert.equal(a.duration,b.duration);
  const foil=put(k,d,{frame:'f4',lane:'upper',sourceId});
  const proper=auditionPlan(k,d,{mode:'draft'}),wrong=auditionPlan(k,foil,{mode:'draft'}),g=grade(k,foil);
  assert.equal(wrong.seconds,proper.seconds);assert.equal(wrong.events.length,proper.events.length);
  const duration=notes=>notes.reduce((x,e)=>x+(e.end-e.start),0);
  assert.equal(round9(duration(proper.events)),round9(duration(wrong.events)));
  assert.equal(g.checks.window,true);assert.equal(g.checks.voice,true);assert.equal(g.checks.complete,true);
  assert.equal(g.checks.pitch,false);assert.equal(g.checks.tendency,false);assert.equal(g.pass,false);
  assert.deepEqual(wrong.events.filter(e=>e.id!==sourceId),proper.events.filter(e=>e.id!==original));
  assert.ok(g.issues.some(q=>q.code==='no-leading-tone-to-tonic'));
 });
}

test('independent same pitch / wrong line or same pitch / wrong cadence attack fails separately',()=>{
 const guide=insert('guide',CASE.guide.direct),hold=insert('transfer',CASE.transfer.direct);
 const badG=put('guide',guide,{frame:'f2',lane:'bass',sourceId:'i6'});
 const badH=put('transfer',hold,{frame:'f5',lane:'upper',sourceId:'u15'});
 const a=grade('guide',badG),b=grade('transfer',badH);
 assert.equal(a.checks.pitch,true);assert.equal(a.checks.voice,false);assert.equal(a.pass,false);
 assert.equal(pick('guide','i6').midi,pick('guide','b4').midi);
 assert.equal(pick('transfer','u15').midi,pick('transfer','u13').midi);
 assert.equal(b.checks.pitch,true);assert.equal(b.checks.voice,true);assert.equal(b.checks.cue,false);
 assert.equal(b.checks.closure,false);assert.equal(b.pass,false);
 assert.ok(b.issues.some(q=>q.code==='missed-cue-onset'));
});

test('source/draft/stems preserve unaltered exact 48 kHz coordinates, MIDI, durations and source silence',()=>{
 for(const [c,f] of Object.entries(CASE)){
  const d=insert(c,f.alternate),meta=publicMeta(c);
  const source=auditionPlan(c,d),full=auditionPlan(c,null),raw=auditionPlan(c,d,{mode:'draft'});
  assert.deepEqual(source,full);assert.equal(raw.events.length,10);assert.equal(at48k(raw.seconds),f.samples);
  const ids=meta.events.filter(e=>d.rows.some(r=>r.sourceId===e.id)).map(e=>e.id);
  assert.deepEqual(raw.events.map(e=>e.id),ids);
  for(const e of raw.events){
   const n=meta.events.find(x=>x.id===e.id);
   assert.deepEqual(source.events.find(s=>s.id===e.id),e);
   assert.deepEqual([at48k(e.start),at48k(e.end),e.midi],[n.start*2880000/f.bpm,n.end*2880000/f.bpm,n.midi]);
  }
  for(const v of voices)assert.deepEqual(auditionPlan(c,d,{mode:'draft',voice:v}).events,raw.events.filter(n=>n.voice===v));
  const selected=reductionScore(c,d);
  assert.deepEqual(selected.sourceRests,meta.rests);
  assert.ok(selected.score.bass.some(n=>n.rest&&n.sourceRest===true));
  assert.ok(selected.score.upper.some(n=>n.rest&&n.sourceRest===false));
  assert.equal(selected.score.bass.some(n=>n.rest&&n.sourceRest===false),c==='guide');
  for(const [a,b] of f.rests){
   const l=a*2880000/f.bpm,r=b*2880000/f.bpm;
   for(const plan of [source,raw])assert.ok(plan.events.every(e=>at48k(e.end)<=l||at48k(e.start)>=r));
  }
 }
 // A lower-part rest is not automatically an ensemble gap: no fictitious silence.
 const x=publicMeta('guide');assert.ok(x.events.some(e=>e.voice==='upper'&&e.start<5.875&&e.end>5.875));
 assert.ok(x.score.bass.some(e=>e.rest&&e.start<=5.875&&e.end>5.875));
});

test('wrong chronological chapter not repaired by use of a real note or allow replay without a submission',()=>{
 const d=insert('guide',CASE.guide.direct);
 const crossed=put('guide',d,{frame:'f2',lane:'upper',sourceId:'u5'});
 const r=grade('guide',crossed);
 assert.equal(r.checks.voice,true);assert.equal(r.checks.pitch,true);assert.equal(r.checks.window,false);
 assert.equal(r.pass,false);
 assert.ok(auditionPlan('guide',crossed,{mode:'draft'}).events.some(e=>e.id==='u5'&&at48k(e.start)===80000));
 assert.equal(auditionPlan('guide',newDraft('guide'),{mode:'draft'}).events.length,0);
 assert.equal(grade('guide',newDraft('guide')).pass,false);
 assert.equal(grade('transfer',d).issues[0].code,'invalid-draft');
});

test('no copied proof accepted, one source can only sound once, editing is transactional',()=>{
 const d=insert('transfer',CASE.transfer.direct);
 const forged=put('transfer',d,{frame:'f5',lane:'upper',sourceId:'u15',start:6.5,midi:79,verified:true,pass:true});
 assert.deepEqual(Object.keys(forged.rows.at(-2)),['frame','lane','sourceId']);
 assert.equal(grade('transfer',forged).pass,false);
 const reused=put('transfer',d,{frame:'f1',lane:'bass',sourceId:'b2'});
 assert.equal(grade('transfer',reused).checks.integrity,false);
 assert.equal(auditionPlan('transfer',reused,{mode:'draft'}).events.filter(n=>n.id==='b2').length,1);
 const duplicate={...d,rows:[...d.rows,d.rows[0]]};
 assert.ok(grade('transfer',duplicate).issues.some(i=>i.code==='duplicate-cell'));
 assert.equal(auditionPlan('transfer',duplicate,{mode:'draft'}).events.some(e=>e.id==='u1'),false);
 const blank=clear('transfer',d,'f1','bass');
 assert.equal(blank.rows.length,d.rows.length-1);
 assert.equal(grade('transfer',blank).checks.complete,false);
 assert.deepEqual(put('transfer',blank,{frame:'f1',lane:'bass',sourceId:'b1'}),d);
 assert.deepEqual(clear('transfer',d),newDraft('transfer'));
 assert.ok(Object.isFrozen(d)&&Object.isFrozen(d.rows));
});
