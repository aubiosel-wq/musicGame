import {test} from 'node:test';
import assert from 'node:assert/strict';
import {REED_HORN_RATE,REED_HORN_CASES,blankReedHornDraft,writeReedHornDraft,
  gradeReedHornDraft,reedHornAudioPlan} from '../src/reed-horn-handoff-model.js';

// Independent fixture: spellings, concert register and half-open timings are
// pinned from the written brief, not obtained from the grader or renderer.
const specs={
  guide:{ob:[69,4800,48000],horn:[72,96000,120000],frames:124800,duration:36000,slots:[36000,48000,60000,72000],
    pitches:{'g5':72,'f-double-sharp5':72,'c5':65,'g4':60},right:'g5',enharmonic:'f-double-sharp5',labels:['C5','G5','F𝄪5']},
  transfer:{ob:[64,4800,38400],horn:[66,76800,105600],frames:110400,duration:28800,slots:[28800,38400,48000,57600],
    pitches:{'c-sharp5':66,'d-flat5':66,'f-sharp4':59,'c-sharp4':54},right:'c-sharp5',enharmonic:'d-flat5',labels:['F♯4','C♯5','D♭5']},
};
const options=[null,'early','start','latest','late'];
const event=(instrument,[midi,start,end])=>({instrument,midi,start,end});

test('guide and unfamiliar transfer preserve independently pinned original notes and exchange clocks',()=>{
  assert.equal(REED_HORN_RATE,48000);
  for(const [id,s] of Object.entries(specs)){
    const c=REED_HORN_CASES[id];
    assert.deepEqual([c.oboe.midi,c.oboe.start,c.oboe.end],s.ob);
    assert.deepEqual([c.concert.midi,c.concert.start,c.concert.end],s.horn);
    assert.deepEqual(c.gap,{start:s.ob[2],end:s.horn[1]});
    assert.equal(c.exchangeFrames,s.duration);
    assert.deepEqual(c.slots.map(x=>x.start),s.slots);
    assert.equal(c.frames,s.frames);
    assert.deepEqual([c.concert.label,c.notes.find(n=>n.id===s.right).label,
      c.notes.find(n=>n.id===s.enharmonic).label],s.labels);
    assert.ok([c,c.concert,c.gap,c.notes,c.notes[0],c.slots[0]].every(Object.isFrozen));
  }
});

test('all 50 partial and complete draft combinations are independently scored, with only two full solutions per case',()=>{
  let pairs=0,complete=0;
  for(const [id,s] of Object.entries(specs)){
    const accepted=[];
    for(const note of [null,...Object.keys(s.pitches)])for(const [index,slot] of options.entries()){
      const grade=gradeReedHornDraft(id,{note,slot});
      const actualMidi=note===null?null:s.pitches[note];
      const exchangeSpan=slot===null?null:{start:s.slots[index-1],end:s.slots[index-1]+s.duration};
      const written=note===s.right,sounding=actualMidi===s.horn[0],exchange=slot==='start'||slot==='latest';
      assert.deepEqual(grade,{written,sounding,exchange,accepted:written&&sounding&&exchange,
        complete:note!==null&&slot!==null,actualMidi,exchangeSpan});
      pairs++;complete+=Number(grade.complete);
      if(grade.accepted)accepted.push([note,slot]);
    }
    assert.deepEqual(accepted,[[s.right,'start'],[s.right,'latest']]);
  }
  assert.equal(pairs,50);
  assert.equal(complete,32);
});

test('either rest edge can be exact, but landing inside the rest alone does not legalize overlap',()=>{
  for(const [id,c] of Object.entries(REED_HORN_CASES)){
    const {right:note}=specs[id];
    const grade=slot=>gradeReedHornDraft(c,{note,slot});
    assert.equal(grade('start').exchangeSpan.start,c.gap.start);
    assert.equal(grade('latest').exchangeSpan.end,c.gap.end);
    assert.ok(grade('early').exchangeSpan.start<c.gap.start&&grade('early').exchangeSpan.end>c.gap.start);
    assert.ok(grade('late').exchangeSpan.start<c.gap.end&&grade('late').exchangeSpan.end>c.gap.end);
    assert.equal(grade('early').exchange,false);
    assert.equal(grade('late').exchange,false);
  }
});

test('an enharmonic application is acoustically correct but fails part spelling in both cases',()=>{
  for(const [id,s] of Object.entries(specs)){
    const right={note:s.right,slot:'start'},foil={note:s.enharmonic,slot:'start'};
    assert.deepEqual(reedHornAudioPlan(id,foil),reedHornAudioPlan(id,right));
    const grade=gradeReedHornDraft(id,foil);
    assert.deepEqual([grade.written,grade.sounding,grade.exchange,grade.accepted],
      [false,true,true,false]);
  }
});

test('sounding the literal concert spelling from an F part and dropping an octave are genuine separate acoustic errors',()=>{
  for(const [id,s] of Object.entries(specs)){
    const copied=id==='guide'?'c5':'f-sharp4',octave=id==='guide'?'g4':'c-sharp4';
    for(const [note,offset] of [[copied,7],[octave,12]]){
      const draft={note,slot:'latest'};
      assert.deepEqual(reedHornAudioPlan(id,draft).notes[1],
        event('english-horn',[s.horn[0]-offset,s.horn[1],s.horn[2]]));
      const grade=gradeReedHornDraft(id,draft);
      assert.deepEqual([grade.written,grade.sounding,grade.exchange,grade.accepted],
        [false,false,true,false]);
    }
  }
});

test('none of the exchange selections moves audio, voices the rest, changes instruments or fills an unanswered target',()=>{
  for(const [id,s] of Object.entries(specs)){
    const oboe=event('oboe',s.ob),reference=event('english-horn',s.horn);
    for(const note of [null,...Object.keys(s.pitches)])for(const slot of options){
      const draft={note,slot};
      const output=reedHornAudioPlan(id,draft);
      assert.deepEqual(output,{rate:48000,frames:s.frames,notes:note===null?[oboe]:
        [oboe,event('english-horn',[s.pitches[note],s.horn[1],s.horn[2]])]});
      assert.deepEqual(reedHornAudioPlan(id,draft,'reference'),{rate:48000,frames:s.frames,notes:[oboe,reference]});
      assert.ok(output.notes.every(n=>n.end<=s.ob[2]||n.start>=s.horn[1]));
      assert.ok(output.notes.every(n=>Number.isInteger(n.start)&&Number.isInteger(n.end)&&n.end>n.start&&n.end<s.frames));
    }
  }
});

test('edits cleanly clear a single field, ignore foreign choices, and produce detached drafts and listen plans',()=>{
  const c=REED_HORN_CASES.guide,empty=blankReedHornDraft();
  const note=writeReedHornDraft(c,empty,'note','g5');
  const both=writeReedHornDraft(c,note,'slot','latest');
  assert.deepEqual(empty,{note:null,slot:null});
  assert.deepEqual(note,{note:'g5',slot:null});
  assert.deepEqual(writeReedHornDraft(c,both,'note',null),{note:null,slot:'latest'});
  assert.deepEqual(writeReedHornDraft(c,both,'slot',null),{note:'g5',slot:null});
  assert.deepEqual(writeReedHornDraft(c,both,'note','d-flat5'),both);
  assert.deepEqual(writeReedHornDraft(c,both,'extra','g5'),both);
  assert.deepEqual(writeReedHornDraft(c,{note:72,slot:'foreign',other:true},'slot','start'),{note:null,slot:'start'});
  reedHornAudioPlan(c,both).notes[0].start=0;
  assert.equal(reedHornAudioPlan(c,both).notes[0].start,4800);
  gradeReedHornDraft(c,both).exchangeSpan.start=0;
  assert.equal(gradeReedHornDraft(c,both).exchangeSpan.start,60000);
});

test('invalid cases cannot change the locked score and unknown preview views are not silently substituted',()=>{
  assert.throws(()=>gradeReedHornDraft('__proto__',{}),RangeError);
  assert.throws(()=>reedHornAudioPlan({...REED_HORN_CASES.guide},{}),RangeError);
  assert.throws(()=>reedHornAudioPlan('guide',{},'unknown'),RangeError);
});
