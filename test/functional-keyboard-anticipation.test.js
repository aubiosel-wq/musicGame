import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANTICIPATION_CASES,ANTICIPATION_JOINS,blankAnticipationDraft,
  referenceAnticipationDraft,anticipationPlan,gradeAnticipation,
} from '../src/functional-keyboard-anticipation-model.js';

const attached={guided:[64,65,2.5,3.5,5.5,96],transfer:[65,64,2.25,3.25,5.75,108]};
const arrangement={
  guided:[[43,47,50,53],[48,52,55]],
  transfer:[[45,49,52,55],[50,53,57]],
};
const projection=(plan)=>plan.events.map((e)=>[e.segment,e.midi,e.atBeat,e.atBeat+e.lengthBeats]);
const failures=(result)=>result.checks.filter(({pass})=>!pass).map(({id})=>id);

test('guide and transfer hold full chords across the same exact seam but use different tempo, place and melodic pitch',()=>{
  for(const [id,[midi,prior,priorAt,entry,end,tempo]] of Object.entries(attached)){
    const work=ANTICIPATION_CASES[id],co=referenceAnticipationDraft(id);
    const pure=anticipationPlan(work,co,'harmony'),together=anticipationPlan(id,co);
    assert.equal(pure.tempo,tempo);
    assert.equal(pure.duration,8*60/tempo);
    assert.equal(pure.beatSeconds,60/tempo);
    assert.deepEqual(projection(pure),[
      ...arrangement[id][0].map(note=>['initial',note,0,4]),
      ...arrangement[id][1].map(note=>['next',note,4,8]),
    ]);
    const pc=(n)=>n%12;
    assert.ok(arrangement[id][0].map(pc).includes(pc(prior)));
    assert.ok(!arrangement[id][0].map(pc).includes(pc(midi)));
    assert.ok(arrangement[id][1].map(pc).includes(pc(midi)));
    assert.equal(Math.abs(prior-midi),1);
    assert.deepEqual(projection({events:together.events.filter(({role})=>role==='line')}),[
      ['prior',prior,priorAt,entry],['early',midi,entry,4],['landing',midi,4,end],
    ]);
    for(const e of together.events){
      assert.ok(e.atBeat>=0&&e.lengthBeats>0&&e.atBeat+e.lengthBeats<=8);
      assert.ok(Math.abs(e.at-e.atBeat*60/tempo)<=1e-15);
      assert.ok(Math.abs(e.duration-e.lengthBeats*60/tempo)<=1e-15);
    }
  }
});

test('three source controls preserve pitch and release but schedule separately reattacked, held and late events',()=>{
  for(const [id,[midi,prior,priorAt,entry,end]] of Object.entries(attached)){
    const reartic=projection(anticipationPlan(id,referenceAnticipationDraft(id,'rearticulate'),'line'));
    const held=projection(anticipationPlan(id,referenceAnticipationDraft(id,'hold'),'line'));
    const late=projection(anticipationPlan(id,referenceAnticipationDraft(id,'late'),'line'));
    const predecessor=['prior',prior,priorAt,entry];
    assert.deepEqual(reartic,[predecessor,['early',midi,entry,4],['landing',midi,4,end]]);
    assert.deepEqual(held,[predecessor,['carry',midi,entry,end]]);
    assert.deepEqual(late,[predecessor,['landing',midi,4,end]]);
    assert.equal(gradeAnticipation(id,referenceAnticipationDraft(id,'rearticulate')).passed,true);
    assert.deepEqual(failures(gradeAnticipation(id,referenceAnticipationDraft(id,'hold'))),['seam']);
    assert.deepEqual(failures(gradeAnticipation(id,referenceAnticipationDraft(id,'late'))),['identity','anticipation','placement']);
  }
});

test('moving the actual onset or landing pitch changes only the appropriate independent criteria and scheduled spans',()=>{
  for(const [id,[midi,prior,priorAt,entry,end]] of Object.entries(attached)){
    const reference=referenceAnticipationDraft(id),timing={...reference,entryBeat:3.75};
    const cross={...reference,landingMidi:67};
    assert.deepEqual(failures(gradeAnticipation(id,timing)),['placement']);
    assert.deepEqual(failures(gradeAnticipation(id,cross)),['harmonic','identity']);
    assert.deepEqual(projection(anticipationPlan(id,timing,'line')),[
      ['prior',prior,priorAt,3.75],['early',midi,3.75,4],['landing',midi,4,end],
    ]);
    assert.deepEqual(projection(anticipationPlan(id,cross,'line')),[
      ['prior',prior,priorAt,entry],['early',midi,entry,4],['landing',67,4,end],
    ]);
    const atSeam={...reference,entryBeat:4};
    assert.deepEqual(failures(gradeAnticipation(id,atSeam)),['identity','anticipation','placement']);
    assert.deepEqual(projection(anticipationPlan(id,atSeam,'line')),[
      ['prior',prior,priorAt,4],['landing',midi,4,end],
    ]);
  }
});

test('classifies every legal draft combination and rejects the guide solution on transfer',()=>{
  for(const [id,[midi,b,,,release]] of Object.entries(attached)){
    const work=ANTICIPATION_CASES[id],accepted=[];
    for(const join of [null,...ANTICIPATION_JOINS]){
      for(const entryMidi of [null,...work.choices]){
        for(const landingMidi of [null,...work.choices]){
          for(const entryBeat of [null,...work.entryOptions]){
            const draft={entryMidi,landingMidi,entryBeat,join},result=gradeAnticipation(id,draft);
            const expectedReady=Boolean(join&&(join==='late'||entryMidi!==null&&entryBeat!==null)
              &&(join==='hold'||landingMidi!==null));
            assert.equal(result.ready,expectedReady);
            if(result.passed)accepted.push(draft);
            const line=anticipationPlan(work,draft,'line').events;
            assert.equal(line[0].midi,b);
            assert.ok(line.every((e,i)=>e.lengthBeats>0&&e.atBeat+e.lengthBeats<=release
              &&(i===0||line[i-1].atBeat+line[i-1].lengthBeats<=e.atBeat)));
          }
        }
      }
    }
    assert.deepEqual(accepted,[{entryMidi:midi,landingMidi:midi,entryBeat:work.entryBeat,join:'rearticulate'}]);
  }
  assert.equal(gradeAnticipation('transfer',referenceAnticipationDraft('guided')).passed,false);
});

test('clearly separates missing active cells from inactive stale cells; no typed coercion',()=>{
  for(const id of Object.keys(ANTICIPATION_CASES)){
    const blank=blankAnticipationDraft();
    assert.equal(gradeAnticipation(id,blank).ready,false);
    assert.equal(gradeAnticipation(id,{...referenceAnticipationDraft(id),entryBeat:'3.5'}).ready,false);
    assert.equal(gradeAnticipation(id,{...referenceAnticipationDraft(id),entryMidi:NaN}).ready,false);
    for(const join of ['hold','late']){
      const ref=referenceAnticipationDraft(id,join);
      const compare=join==='hold'?{...ref,landingMidi:67}:{...ref,entryMidi:67,entryBeat:3};
      assert.equal(gradeAnticipation(id,ref).ready,true);
      assert.deepEqual(anticipationPlan(id,compare),anticipationPlan(id,ref));
      assert.deepEqual(gradeAnticipation(id,compare),gradeAnticipation(id,ref));
    }
  }
  assert.throws(()=>anticipationPlan('unknown'),/Unknown anticipation exercise/);
  assert.throws(()=>anticipationPlan('guided',undefined,'combined'),/Unknown anticipation playback scope/);
  assert.throws(()=>referenceAnticipationDraft('guided','bad'),/Unknown anticipation connection/);
});

test('precomputed references, returned event packets and readiness checks do not mutate caller state',()=>{
  const work=ANTICIPATION_CASES.guided;
  assert.equal(Object.isFrozen(work),true);
  assert.equal(Object.isFrozen(work.initial.notes),true);
  const draft=referenceAnticipationDraft(work);Object.freeze(draft);
  const engine=anticipationPlan(work,draft);
  assert.equal(Object.isFrozen(engine.events),true);
  assert.equal(Object.isFrozen(engine.events[0]),true);
  assert.equal(Object.isFrozen(gradeAnticipation(work,draft).checks[0]),true);
  assert.deepEqual(anticipationPlan(work,{...draft,join:'late'},'harmony'),anticipationPlan(work,draft,'harmony'));
});
