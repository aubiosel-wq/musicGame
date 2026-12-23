
import assert from 'node:assert/strict';
import test from 'node:test';
import {CASES, PART_SHIFTS, SEATS, SAMPLE_RATE, evaluateDraft, makeDraft, makePreviewPlan,
  pitchName, renderPreviewPcm, stageCase} from '../src/bass-octave-desk-model.js';

const scores = {
  guide:{frames:72_000, options:['cello','bass-e','contra'],
    notes:[[36,24,4800,16800],[38,26,24000,39000],[40,28,45600,64800]]},
  transfer:{frames:86_400,options:['bass-e','bass-c','contra'],
    notes:[[43,31,0,14400],[39,27,19200,28800],[36,24,34800,51600],[41,29,60000,81600]]},
};
const axes = {
  guide: {
    cello:[[true,false,true],[false,true,true],[false,true,true]],
    'bass-e':[[false,false,true],[true,false,true],[false,true,true]],
    contra:[[false,false,true],[true,true,true],[false,true,true]],
  },
  transfer: {
    'bass-e':[[false,false,true],[true,false,true],[false,true,true]],
    'bass-c':[[false,false,true],[true,true,true],[false,true,true]],
    contra:[[false,false,false],[true,true,false],[false,true,false]],
  },
};
const offset = {cello:0,'bass-e':-12,'bass-c':-12,contra:-12};
const floor = {cello:36,'bass-e':28,'bass-c':24,contra:22};
const grade = (id,seat,partShift=0) => evaluateDraft(id,{seat,partShift});
const plan = (id,seat,mode='draft',partShift=0) => makePreviewPlan(id,{seat,partShift},mode);
const pcm = (...args) => renderPreviewPcm(plan(...args));

test('M445 fixed bass-clef examples and assigned seats have independent exact anchors',()=>{
  assert.equal(SAMPLE_RATE,48_000);
  assert.deepEqual(PART_SHIFTS,[-12,0,12]);
  for (const [id,{frames,notes,options}] of Object.entries(scores)) {
    const c = stageCase(id);
    assert.equal(c,CASES[id]);
    assert.equal(c.frameCount,frames);
    assert.deepEqual(c.seatIds,options);
    assert.deepEqual(c.notes.map(({referenceMidi,targetMidi,startFrame,endFrame})=>
      [referenceMidi,targetMidi,startFrame,endFrame]),notes);
    assert.ok(Object.isFrozen(c.notes[0]));
  }
  for (const seat of Object.keys(offset)) {
    assert.equal(SEATS[seat].offset,offset[seat]);
    assert.equal(SEATS[seat].floor,floor[seat]);
  }
  assert.deepEqual([22,24,26,27,28,36,39,43].map(pitchName),
    ['B♭0','C1','D1','E♭1','E1','C2','E♭2','G2']);
  assert.equal(pitchName('36'),'未填');
});

test('M445 all 18 seat and written-octave combinations keep pitch, hardware and cast independent',()=>{
  const passes = [];
  for (const [id,{notes,options}] of Object.entries(scores)) {
    for (const seat of options) for (const [j,shift] of [-12,0,12].entries()) {
      const result = grade(id,seat,shift);
      assert.equal(result.complete,true);
      assert.deepEqual([result.pitchOK,result.rangeOK,result.castOK],axes[id][seat][j]);
      for (const [i,[referenceMidi,targetMidi,startFrame,endFrame]] of notes.entries()) {
        const writtenMidi = referenceMidi + shift;
        const soundingMidi = writtenMidi + offset[seat];
        assert.deepEqual(result.notes[i],{referenceMidi,targetMidi,startFrame,endFrame,
          writtenMidi,soundingMidi,pitchOK:soundingMidi===targetMidi,inRange:soundingMidi>=floor[seat]});
      }
      if (result.pass) passes.push([id,seat,shift]);
    }
  }
  assert.deepEqual(passes,[['guide','contra',0],['transfer','bass-c',0]]);
});

test('M445 named equipment at the lower boundary never silently substitutes pitch or cast',()=>{
  assert.deepEqual(grade('guide','bass-e').notes.map(({inRange})=>inRange),[false,false,true]);
  assert.deepEqual(grade('guide','cello',-12).notes.map(({pitchOK,inRange})=>[pitchOK,inRange]),
    [[true,false],[true,false],[true,false]]);
  assert.deepEqual(grade('transfer','bass-e').notes.map(({inRange})=>inRange),[true,false,false,true]);
  assert.deepEqual(grade('transfer','bass-c').notes.map(({soundingMidi,inRange})=>[soundingMidi,inRange]),
    [[31,true],[27,true],[24,true],[29,true]]);
  assert.equal(grade('transfer','contra').castOK,false);
});

test('M445 malformed drafts and non-reserved instruments fail closed; reference is immutable',()=>{
  const withGetter = {seat:'contra',get partShift(){ throw new Error('must not call getter'); }};
  for (const draft of [null,{},[],makeDraft(),{seat:'contra',partShift:'0'},
      {seat:'contra',partShift:Infinity},{seat:'contra',partShift:NaN},{seat:'contra',partShift:3},
      {seat:'bass-c',partShift:0},{seat:'toString',partShift:0},Object.create({seat:'contra',partShift:0}),
      {seat:'contra',partShift:0,pass:true},withGetter]) {
    assert.deepEqual(evaluateDraft('guide',draft),
      {complete:false,pass:false,pitchOK:false,rangeOK:false,castOK:false,notes:[]});
    assert.equal(makePreviewPlan('guide',draft,'both'),null);
    assert.equal(makePreviewPlan('guide',draft,'draft'),null);
    assert.deepEqual(makePreviewPlan('guide',draft,'reference'),makePreviewPlan('guide',null,'reference'));
  }
  assert.equal(stageCase('__proto__'),null);
  assert.equal(makePreviewPlan('transfer',null,'both'),null);
  assert.equal(makePreviewPlan('typo',null,'reference'),null);
  assert.equal(makePreviewPlan('guide',null,'solo'),null);
  assert.equal(renderPreviewPcm({}),null);
  assert.equal(evaluateDraft('transfer',{seat:'cello',partShift:-12}).complete,false);
});

test('M445 genuinely omitted drafts keep original onset grid and note endings',()=>{
  assert.deepEqual(plan('guide','bass-e').events,
    [{lane:'draft',midi:28,startFrame:45_600,endFrame:64_800}]);
  assert.deepEqual(plan('transfer','bass-e').events,
    [{lane:'draft',midi:31,startFrame:0,endFrame:14_400},
     {lane:'draft',midi:29,startFrame:60_000,endFrame:81_600}]);
  assert.deepEqual(plan('guide','cello','draft',-12).events,[]);
  const mixed = plan('guide','bass-e','both');
  assert.deepEqual(mixed.events,
    [...plan('guide','cello','reference').events,...plan('guide','bass-e').events]);
  assert.ok(Object.isFrozen(mixed.events[0]));
});

test('M445 pitches and rests change the emitted waveform, but same pitches cannot prove family',()=>{
  assert.deepEqual(pcm('transfer','contra'),pcm('transfer','bass-c'));
  assert.deepEqual(pcm('transfer','contra','both'),pcm('transfer','bass-c','both'));
  const reference = pcm('guide','contra','reference');
  const gap = pcm('guide','bass-e');
  const valid = pcm('guide','contra');
  assert.notDeepEqual(valid,reference);
  assert.notDeepEqual(valid,gap);
  assert.ok(gap.slice(4800,39_000).every((v)=>v===0));
  assert.ok(valid.slice(4801,16_799).some((v)=>Math.abs(v)>.01));
  assert.deepEqual(gap.slice(45_600,64_800),valid.slice(45_600,64_800));
  assert.equal(valid[4799],0);
  assert.equal(valid[4800],0);
  assert.notEqual(valid[4801],0);
  assert.notEqual(valid[16_798],0);
  assert.equal(valid[16_799],0);
  assert.equal(valid[16_800],0);
  assert.ok(pcm('guide','cello','draft',-12).every((v)=>v===0));
});

test('M445 rendered 48 kHz plans match independent additive basis, exact gaps and sample bounds',()=>{
  for (const [id,{frames,options,notes}] of Object.entries(scores)) {
    for (const [seat,shift,mode] of [[options[0],0,'reference'],
        ...options.flatMap((s)=>[-12,0,12].flatMap((d)=>[[s,d,'draft'],[s,d,'both']]))]) {
      const got = pcm(id,seat,mode,shift);
      assert.ok(got instanceof Float32Array);
      assert.equal(got.length,frames);
      const pitches = notes.map(([ref,,start,end]) => [start,end,[
        ...(mode!=='draft' ? [ref] : []),
        ...(mode!=='reference' && ref+shift+offset[seat]>=floor[seat] ? [ref+shift+offset[seat]] : []),
      ]]);
      let max = 0,peak = 0;
      for (let i=0;i<frames;i++) {
        const group = pitches.find(([start,end])=>start<=i&&i<end);
        let wanted = 0;
        if (group) {
          const [start,end,midis] = group;
          const t = (i-start)/48000;
          const gain = .22*Math.min(1,(i-start)/480,(end-i-1)/960);
          for (const midi of midis) {
            const hz = 440*2**((midi-69)/12);
            const angle = 2*Math.PI*hz*t;
            wanted += gain*[.52,.28,.14,.06]
              .reduce((sum,coefficient,h)=>sum+coefficient*Math.sin((h+1)*angle),0);
          }
        }
        if (wanted===0 && got[i]!==0) assert.fail('Unexpected sample at '+id+'/'+mode+'/'+i);
        max=Math.max(max,Math.abs(got[i]-Math.fround(wanted)));
        peak=Math.max(peak,Math.abs(got[i]));
      }
      assert.ok(max<2e-7,`${id}/${mode}/${seat}/${shift}: ${max}`);
      assert.ok(peak<=.44);
    }
  }
});
