import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,gestureLesson,emptyDraft,update,grade,auditionPlan} from '../src/adi-tala-entry-court-model.js';

const GESTURES = ['clap','little','ring','middle','clap','wave','clap','wave'];
const CASES = {
  guide:{
    subdiv:4,tickMs:140,n:32,entry:5,ret:7,carry:[29,37,64],
    notes:[[5,7,67],[8,10,69],[12,15,71],[17,20,72],[23,25,69],[27,28,67],[29,37,64],
      [39,42,67],[44,46,69],[48,52,71],[54,56,67],[59,62,64]]
  },
  transfer:{
    subdiv:3,tickMs:160,n:24,entry:2,ret:4,carry:[22,27,60],
    notes:[[2,4,65],[5,6,67],[7,9,69],[10,13,72],[14,16,69],[18,20,67],[22,27,60],
      [28,29,65],[30,32,69],[34,36,72],[38,41,67],[44,47,60]]
  }
};
const answer = (study,fields={}) => ({
  study,grouping:'422',gestures:[...GESTURES],entryTick:CASES[study].entry,returnTick:CASES[study].ret,...fields
});
const split = (clip,voice) => clip.events.filter((e) => e.voice === voice);

test('a change of gati changes subdivisions, not the eight Ādi tāḷa structural stations', () => {
  for (const [id,signed] of Object.entries(CASES)) {
    const s = getStudy(id);
    assert.deepEqual([s.beatsPerCycle,s.cycles,s.subdivisions,s.ticksPerCycle,s.tickMs,s.totalTicks],
      [8,2,signed.subdiv,signed.n,signed.tickMs,2*signed.n]);
    assert.equal(s.beatSeconds,signed.tickMs*signed.subdiv/1000);
    assert.equal(s.cycleSeconds,signed.n*signed.tickMs/1000);
    assert.deepEqual(s.gestures.map((x) => [x.count,x.tick]),Array.from({length:8},(_,i) => [i+1,i*signed.subdiv]));
    assert.deepEqual(s.pulseOffsets[0],{tick:0,count:1,subdivision:0,atMs:0});
    assert.deepEqual(s.pulseOffsets.at(-1),{tick:signed.n-1,count:8,subdivision:signed.subdiv-1,atMs:(signed.n-1)*signed.tickMs});
    assert.deepEqual(s.heardPhases.map((p) => [p.id,p.cycle]),[['entry',1],['return',2]]);
  }
  assert.deepEqual(gestureLesson().stations.map((x) => x.kind),GESTURES);
  assert.deepEqual(gestureLesson().stations.map((x) => x.group),
    ['laghu','laghu','laghu','laghu','drutam-1','drutam-1','drutam-2','drutam-2']);
  assert.deepEqual(gestureLesson().groups,[{id:'laghu',counts:4},{id:'drutam-1',counts:2},{id:'drutam-2',counts:2}]);
  assert.equal(gestureLesson('transfer'),null);
});

test('public transfer view contains no phase timings or solved gesture/station/group mapping', () => {
  const publicView = getStudy('transfer');
  assert(publicView.gestures.every((station) => !Object.hasOwn(station,'kind') && !Object.hasOwn(station,'group') && !Object.hasOwn(station,'label')));
  assert(publicView.heardPhases.every((phase) => !Object.hasOwn(phase,'tick') && !Object.hasOwn(phase,'atMs')));
  for (const removed of ['phrase','entryTick','returnTick','answer','track']) assert(!Object.hasOwn(publicView,removed));
  assert.deepEqual(publicView.groupings.map(({id}) => id),['242','422','224']);
  assert.notDeepEqual(publicView.gesturesOptions.map(({id}) => id),[...new Set(GESTURES)]);
});

test('4+2+2 grouping and exact gesture sequence are scored independently of one another and of timing', () => {
  assert(grade('guide',answer('guide')).pass);
  for (const grouping of ['242','224',null]) {
    const g = grade('transfer',answer('transfer',{grouping}));
    assert(!g.pass && !g.groupingPass && g.gesturePass && g.entryPass && g.returnPass);
  }
  for (const wrongIndex of [0,1,2,3,4,5,6,7]) {
    const gestures = [...GESTURES]; gestures[wrongIndex] = gestures[wrongIndex]==='wave' ? 'clap' : 'wave';
    const g = grade('transfer',answer('transfer',{gestures}));
    assert(!g.pass && g.groupingPass && !g.gesturePass && g.entryPass && g.returnPass);
    assert.deepEqual(g.gestures.filter((slot)=>!slot.pass).map(({index}) => index),[wrongIndex]);
  }
  const swappedFingers = [...GESTURES];
  [swappedFingers[1],swappedFingers[2]] = [swappedFingers[2],swappedFingers[1]];
  assert(!grade('guide',answer('guide',{gestures:swappedFingers})).gesturePass);
});

test('all in-cycle offset pairs distinguish eḍuppu from samam, held crossing, and fresh second-cycle attack', () => {
  for (const [id,s] of Object.entries(CASES)) {
    let passing = 0;
    for (let entryTick=0;entryTick<s.n;entryTick++) {
      for (let returnTick=0;returnTick<s.n;returnTick++) {
        const g = grade(id,answer(id,{entryTick,returnTick}));
        assert.equal(g.entry.offset,entryTick);
        assert.equal(g.entry.absoluteTick,entryTick);
        assert.equal(g.return.offset,returnTick);
        assert.equal(g.return.absoluteTick,s.n+returnTick);
        assert.equal(g.entryPass,entryTick===s.entry);
        assert.equal(g.returnPass,returnTick===s.ret);
        assert.equal(g.pass,entryTick===s.entry && returnTick===s.ret);
        if (g.pass) passing++;
      }
    }
    assert.equal(passing,1);
    const repeat = grade(id,answer(id,{returnTick:s.entry}));
    assert(repeat.entryPass && !repeat.returnPass);
    assert(!grade(id,answer(id,{entryTick:0,returnTick:0})).pass);
    assert(!grade(id,answer(id,{returnTick:s.carry[1]-s.n})).returnPass, 'held-note end is not an attack');
  }
});

test('equal subpulse layer includes samam without an automatic sound accent in either cycle', () => {
  for (const [id,s] of Object.entries(CASES)) {
    const source = auditionPlan(id), isolated = auditionPlan(id,'pulse');
    assert.equal(source.durationMs,2*s.n*s.tickMs);
    assert.equal(source.events.length,2*s.n+12);
    assert.deepEqual(split(source,'pulse'),isolated.events);
    assert.equal(isolated.events.length,2*s.n);
    assert.deepEqual(isolated.events.map((p) => [p.startTick,p.atMs,p.midi,p.durationMs,p.endTick]),
      Array.from({length:2*s.n},(_,i) => [i,i*s.tickMs,48,35,null]));
    assert.equal(isolated.events[s.n].atMs,s.n*s.tickMs);
  }
});

test('signed original phrase has one actual held voice at the seam, no attack and a separate silence before the new note', () => {
  for (const [id,s] of Object.entries(CASES)) {
    const events = split(auditionPlan(id),'phrase');
    assert.deepEqual(events.map((e) => [e.startTick,e.endTick,e.midi]),s.notes);
    assert.deepEqual(events.map((e) => [e.atMs,e.durationMs]),s.notes.map(([a,z]) => [a*s.tickMs,(z-a)*s.tickMs]));
    const held = events.filter((e) => e.startTick<s.n && e.endTick>s.n);
    assert.deepEqual(held.map((e) => [e.startTick,e.endTick,e.midi]),[s.carry]);
    assert(!events.some((e) => e.startTick===s.n));
    const next = events.find((e) => e.startTick>=s.n);
    assert(next.startTick>held[0].endTick);
    assert(events.every((e) => e.startTick>=next.startTick || e.endTick<=held[0].endTick));
    assert.equal(next.startTick-s.n,s.ret);
    assert.equal(events[0].startTick,s.entry);
  }
});

test('source and pulse are immutable by the chosen grouping, gestures, entries or unsaved malformed draft', () => {
  for (const id of Object.keys(CASES)) {
    const source = auditionPlan(id), pulse = auditionPlan(id,'pulse');
    for (const d of [undefined,null,answer(id),answer(id,{grouping:'242',entryTick:0,returnTick:0}),emptyDraft(id)]) {
      assert.deepEqual(auditionPlan(id,'source',d),source);
      assert.deepEqual(auditionPlan(id,'pulse',d),pulse);
    }
  }
});

test('gesture preview plays only actual written claps over unshifted pulse, not hidden correct marks or melody', () => {
  for (const [id,s] of Object.entries(CASES)) {
    const base = emptyDraft(id), pulse = auditionPlan(id,'pulse');
    assert.deepEqual(auditionPlan(id,'gesture',base).events,pulse.events);
    let d = update(id,base,{kind:'gesture',index:2,value:'clap'});
    d = update(id,d,{kind:'gesture',index:5,value:'wave'});
    d = update(id,d,{kind:'gesture',index:0,value:'middle'});
    const plan = auditionPlan(id,'gesture',d);
    assert.deepEqual(split(plan,'pulse'),pulse.events);
    assert.equal(split(plan,'phrase').length,0);
    assert.deepEqual(split(plan,'draft-clap').map((p) => [p.startTick,p.atMs,p.midi,p.durationMs]),[
      [2*s.subdiv,2*s.subdiv*s.tickMs,55,55],
      [s.n+2*s.subdiv,(s.n+2*s.subdiv)*s.tickMs,55,55]
    ]);
    const cleared = update(id,d,{kind:'gesture',index:2,value:null});
    assert.deepEqual(auditionPlan(id,'gesture',cleared).events,pulse.events);
  }
});

test('updates are strict, safely erasable and tied to case-local clocks and evidence', () => {
  const base = emptyDraft('guide');
  for (const action of [
    {kind:'grouping',value:'foobar'},{kind:'gesture',index:8,value:'clap'},{kind:'gesture',index:0,value:'foobar'},
    {kind:'entry',value:-1},{kind:'return',value:32},{kind:'return',value:'5'},{kind:'entry',value:NaN}
  ]) assert.deepEqual(update('guide',base,action),base);
  const next = update('guide',answer('guide'),{kind:'entry',value:null});
  const gradeNext = grade('guide',next);
  assert(!gradeNext.complete && !gradeNext.entryPass && gradeNext.returnPass && !gradeNext.pass);
  assert.equal(gradeNext.entry.absoluteTick,null);
  assert(!grade('transfer',answer('guide')).complete);
  assert(!grade('guide',{...answer('guide'),gestures:Array(8)}).complete);
  for (const id of [undefined,'__proto__','constructor','missing']) {
    assert.equal(getStudy(id),null);
    assert.equal(auditionPlan(id),null);
    assert.equal(grade(id,base),null);
    assert.equal(emptyDraft(id),null);
  }
  assert.equal(auditionPlan('guide','malformed'),null);
});

test('mutating metadata, lesson references, or prior audition arrays cannot make a new source or a grading key', () => {
  const s = getStudy('guide'), lesson = gestureLesson(), source = auditionPlan('guide');
  s.groupings[1].beats[0] = 20; s.gestures[0].tick = 99; s.gesturesOptions[0].label = 'bad'; s.heardPhases[0].cycle=99;
  lesson.stations[0].kind = 'wave'; lesson.groups[0].counts = 20;
  source.events[0].atMs = 99;
  assert.equal(getStudy('guide').groupings[1].beats[0],4);
  assert.equal(getStudy('guide').gestures[0].tick,0);
  assert.equal(getStudy('guide').gesturesOptions[0].label,'点中指');
  assert.equal(getStudy('guide').heardPhases[0].cycle,1);
  assert.equal(gestureLesson().stations[0].kind,'clap');
  assert.equal(gestureLesson().groups[0].counts,4);
  assert.equal(auditionPlan('guide').events[0].atMs,0);
  assert(grade('guide',answer('guide')).pass);
});
