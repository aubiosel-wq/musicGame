import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,DIRECTIONS,publicMeta,nameOf,emptyDraft,appendStroke,removeStroke,setRetake,grade,auditionPlan}
  from '../src/bowing-rail-studio-model.js';

// Independent transcription of figure, letter signs, and authored test paths.
const GUIDE=[[0,2,62],[2,4,66],[4,6,64],[6,8,69],[8,10,67],[10,14,null],[14,16,66],[16,18,64],[18,20,62],[20,22,64],[22,24,62]];
const TRANSFER=[[0,1,67],[1,3,69],[3,4,70],[4,6,69],[6,9,67],[9,12,null],[12,14,65],[14,15,69],[15,17,67],[17,18,65],[18,20,64],[20,24,65]];
const TONES={guide:GUIDE,transfer:TRANSFER};
const draftFrom=(rows,r)=>({strokes:rows.map(([start,end,from,to,dir],i)=>({id:'s'+i,start,end,from,to,dir})),
  retake:r?{start:r[0],end:r[1],from:r[2],to:r[3]}:null});
function example(caseId,alternate=false){
  if(caseId==='guide')return alternate?
    draftFrom([[0,4,2,6,'D'],[4,6,6,4,'U'],[6,10,4,8,'D'],[14,18,1,5,'D'],[18,22,5,2,'U'],[22,24,2,4,'D']],[12,14,8,1]):
    draftFrom([[0,4,2,8,'D'],[4,6,8,5,'U'],[6,10,5,11,'D'],[14,18,3,9,'D'],[18,22,9,4,'U'],[22,24,4,6,'D']],[10,12,11,3]);
  return alternate?
    draftFrom([[0,3,10,6,'U'],[3,6,6,9,'D'],[6,9,9,5,'U'],[12,17,11,6,'U'],[17,20,6,8,'D'],[20,24,8,5,'U']],[10,12,5,11]):
    draftFrom([[0,3,10,4,'U'],[3,6,4,8,'D'],[6,9,8,2,'U'],[12,17,10,4,'U'],[17,20,4,9,'D'],[20,24,9,4,'U']],[9,11,2,10]);
}
const scoreTuple=n=>[n.start,n.end,n.midi];
const pitchTuple=n=>[n.startTick,n.endTick,n.midi];
const pitches=p=>p.segments.flatMap(s=>s.pitches);
const issueCodes=x=>x.issues.map(y=>y.code);
const close=(a,b)=>Math.abs(a-b)<1e-8;

test('original score/rests, tempo, printed signs and public candidate grid without a solved path',()=>{
  assert.deepEqual(DIRECTIONS,['D','U']);
  for(const [which,meta] of [['guide',[100,300,'4/4',8,2,7.2]],['transfer',[75,400,'3/4',6,10,9.6]]]){
    const c=publicMeta(which);
    assert.deepEqual([c.bpm,c.tickMillis,c.meter,c.barTicks,c.initial,c.seconds],meta);
    assert.deepEqual(c.rail,[0,12]);assert.equal(c.maxTravel,7);assert.equal(c.minRetakeTicks,2);
    assert.deepEqual(c.score.map(scoreTuple),TONES[which]);
    assert.equal(c.bars.length,c.ticks/c.barTicks);
    assert.deepEqual(c.bars.map(b=>[b.start,b.end]),c.bars.map((_,i)=>[c.barTicks*i,c.barTicks*(i+1)]));
    assert.deepEqual(c.score.filter(n=>n.rest).map(n=>[n.start,n.end,n.midi,n.note]),[[...c.rest,null,null]]);
    assert.equal(c.groups.length,6);assert.equal(c.groups[1].printedDirection,null);
    assert.ok(c.groups[0].slur);
    assert.ok(!('strokes'in c)&&!('retake'in c)&&!('answers'in c)&&!('positive'in c));
    assert.strictEqual(c,CASES[which]);
    assert.throws(()=>{c.score[0].midi=0;},TypeError);
  }
  assert.ok(publicMeta('guide').strokeStarts.includes(2));
  assert.ok(publicMeta('transfer').strokeStarts.includes(15));
  assert.equal(nameOf(66),'F♯4');assert.equal(nameOf(70),'B♭4');
});

for(const which of ['guide','transfer'])test(which+': two real finite paths share fixed notes; end/start during rest are exact',()=>{
  const a=example(which),b=example(which,true),c=publicMeta(which);
  assert.notDeepEqual(a,b);
  for(const d of [a,b]){
    const r=grade(c,d);
    assert.deepEqual(r.checks,{input:true,coverage:true,notation:true,direction:true,rail:true,retake:true});
    assert.equal(r.pass,true);assert.deepEqual(r.issues,[]);
    assert.ok(d.retake.start>=c.rest[0]&&d.retake.end<=c.rest[1]);
  }
  assert.equal(a.retake.start,c.rest[0]);
  assert.equal(b.retake.end,c.rest[1]);
  const x=auditionPlan(c,a),y=auditionPlan(c,b);
  assert.deepEqual(x,y);
  assert.equal(x.segments.length,6);
  assert.deepEqual(pitches(x).map(pitchTuple),TONES[which].filter(n=>n[2]!==null));
  assert.deepEqual(x.omissions,[]);
  assert.ok(x.segments.every(s=>s.start<s.end&&s.end<=c.seconds&&!('dir'in s)&&!('from'in s)&&!('to'in s)));
  for(const s of x.segments){
    assert.equal(s.pitches[0].start,s.start);
    assert.equal(s.pitches.at(-1).end,s.end);
    assert.ok(s.pitches.every((p,i)=>!i||p.start===s.pitches[i-1].end));
  }
});

for(const [which,alternate,boundary,early,midi,time] of [
  ['guide',true,4,2,66,.6],['transfer',false,17,15,67,6],
])test(which+': same stroke count and real note onsets, a moved bow boundary alters excitation without replacing a pitch',()=>{
  const d=example(which,alternate),clean=auditionPlan(which,d);
  const i=d.strokes.findIndex(x=>x.end===boundary);
  const problem=d.strokes[i+1];
  assert.equal(problem.start,boundary);
  d.strokes[i].end=early;
  problem.start=early;
  const r=grade(which,d),p=auditionPlan(which,d);
  assert.deepEqual(r.checks,{input:true,coverage:true,notation:false,direction:true,rail:true,retake:true});
  assert.deepEqual(issueCodes(r).sort(),['new-bow-boundary','protected-slur']);
  assert.equal(r.issues.find(x=>x.code==='protected-slur').tick,early);
  assert.deepEqual(p.support,clean.support);
  assert.deepEqual(pitches(p),pitches(clean));
  assert.deepEqual(p.omissions,[]);
  assert.equal(p.seconds,clean.seconds);assert.equal(p.segments.length,clean.segments.length);
  assert.ok(!clean.segments.some(s=>s.startTick===early));
  const shifted=p.segments.find(s=>s.startTick===early);
  assert.equal(shifted.start,time);assert.equal(shifted.pitches[0].midi,midi);
  assert.ok(close(shifted.pitches[0].hz,which==='guide'?369.99442271:391.99543598));
});

test('geometry-supported completely reversed direction is acoustically neutral but fails only printed directions',()=>{
  const wrong=draftFrom([[0,4,2,0,'U'],[4,6,0,3,'D'],[6,10,3,0,'U'],[14,18,8,4,'U'],[18,22,4,8,'D'],[22,24,8,6,'U']],[12,14,0,8]);
  const clean=example('guide',true);
  const r=grade('guide',wrong);
  assert.deepEqual(r.checks,{input:true,coverage:true,notation:true,direction:false,rail:true,retake:true});
  assert.ok(r.issues.every(i=>i.code==='printed-direction'));
  assert.deepEqual(auditionPlan('guide',wrong),auditionPlan('guide',clean));
});

test('silent reset missing or moving the wrong way cannot pass even if preview can sound the same',()=>{
  const no=draftFrom([[0,4,2,6,'D'],[4,6,6,4,'U'],[6,10,4,8,'D'],[14,18,8,12,'D'],[18,22,12,9,'U'],[22,24,9,11,'D']],null);
  const backward=draftFrom([[0,3,10,6,'U'],[3,6,6,9,'D'],[6,9,9,5,'U'],[12,17,3,0,'U'],[17,20,0,3,'D'],[20,24,3,0,'U']],[10,12,5,3]);
  for(const [which,d,code] of [['guide',no,'retake-required'],['transfer',backward,'retake-direction']]){
    const r=grade(which,d);
    assert.deepEqual(r.checks,{input:true,coverage:true,notation:true,direction:true,rail:true,retake:false});
    assert.deepEqual(issueCodes(r),[code]);
    assert.deepEqual(auditionPlan(which,d),auditionPlan(which,example(which,true)));
  }
});

test('retake may not invade sounding time or shrink to one tick; independent stepover and rail tests',()=>{
  const a=example('guide');
  a.retake.start=9;a.retake.end=11; // time is plausible length, but one tick of sounding G4
  assert.deepEqual(issueCodes(grade('guide',a)),['retake-rest']);
  const b=example('transfer',true);
  b.retake.start=11;
  assert.deepEqual(issueCodes(grade('transfer',b)),['retake-duration']);
  b.retake.end=13;
  assert.deepEqual(issueCodes(grade('transfer',b)),['retake-rest']);
  const c=example('guide',true);
  c.strokes[0].from=3; // only the fixed initial anchor
  assert.deepEqual(issueCodes(grade('guide',c)),['initial-position']);
  const d=example('transfer',true);
  d.strokes[3].from=10; // reset did not land at next stroke's start
  assert.deepEqual(issueCodes(grade('transfer',d)),['retake-position']);
  const e=example('guide');
  e.strokes[0].to=11;e.strokes[1].from=11;
  assert.deepEqual(issueCodes(grade('guide',e)),['stroke-travel']);
});

test('plain held-out score sonification reveals no solved contact group, and isolated written rest is strict',()=>{
  for(const which of ['guide','transfer']){
    const a=example(which),c=publicMeta(which);
    const draft=auditionPlan(c,a);
    const plain=auditionPlan(c,null,{mode:'plain'});
    assert.deepEqual(auditionPlan(c,a,{mode:'plain'}),plain);
    assert.deepEqual(plain.segments.map(s=>[s.startTick,s.endTick]),[[0,c.rest[0]],[c.rest[1],c.ticks]]);
    assert.deepEqual(pitches(plain),pitches(draft));
    assert.notDeepEqual(plain.segments,draft.segments);
    const bow=auditionPlan(c,a,{part:'bow'}),low=auditionPlan(c,a,{part:'support'});
    assert.deepEqual(bow.segments,draft.segments);assert.deepEqual(bow.support,[]);
    assert.deepEqual(low.segments,[]);assert.deepEqual(low.support,draft.support);
    for(let i=c.rest[0];i<c.rest[1];i++){
      assert.ok(!bow.segments.some(s=>s.startTick<=i&&i<s.endTick));
      assert.ok(low.support.some(s=>s.startTick<=i&&i<s.endTick));
    }
    const reversed=auditionPlan(c,emptyDraft());
    assert.deepEqual(reversed.segments,[]);
    assert.equal(reversed.omissions.length,c.score.length-1);
  }
});

test('editor is immutable and lets independent wrong choices be submitted; unusable sound is not auto-corrected',()=>{
  const c='guide',original=emptyDraft();
  const a=appendStroke(c,original,{id:'s0',start:0,end:2,from:2,to:5,dir:'D'});
  assert.ok(a.ok);assert.deepEqual(original,{strokes:[],retake:null});
  const b=appendStroke(c,a.draft,{id:'s0',start:0,end:14,from:2,to:6,dir:'D'});
  assert.ok(b.ok);assert.equal(b.draft.strokes.length,1);
  assert.ok(!grade(c,b.draft).pass);
  assert.ok(issueCodes(grade(c,b.draft)).includes('stroke-crosses-rest'));
  assert.deepEqual(auditionPlan(c,b.draft).segments,[]);
  assert.equal(auditionPlan(c,b.draft).omissions.length,10);
  const r=setRetake(c,b.draft,{start:9,end:11,from:6,to:2});
  assert.ok(r.ok);assert.ok(issueCodes(grade(c,r.draft)).includes('retake-rest'));
  assert.equal(removeStroke(r.draft,'s0').strokes.length,0);
  assert.deepEqual(setRetake(c,r.draft,null).draft.retake,null);
  assert.equal(appendStroke(c,original,{id:'s0',start:0,end:2,from:-1,to:5,dir:'D'}).reason,'stroke-input');
  const duplicate=example(c);
  duplicate.strokes.push(duplicate.strokes[0]);
  assert.ok(issueCodes(grade(c,duplicate)).includes('stroke-id-duplicate'));
});
