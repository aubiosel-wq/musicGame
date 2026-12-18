import test from 'node:test';
import assert from 'node:assert/strict';
import { TEXTS, makeDraft, rhythmPlan, assessText, frequency } from '../src/vocal-stage-model.js';

const pattern=(lengths, accents, restAt, rest=1)=>lengths.map((length,i)=>({length,accent:accents.includes(i),rest:i===restAt?rest:0}));
const failures=(text,draft)=>assessText(text,draft).checks.filter(({pass})=>!pass).map(({id})=>id);
test('the guided line accepts both dynamic and duration-based treatments',()=>{
  const text=TEXTS.guided;
  assert.equal(assessText(text,text.example).passed,true);
  assert.equal(assessText(text,pattern([1,3,1,2,1,3,1],[3],3,2)).passed,true);
  assert.equal(assessText(text,makeDraft(text)).passed,false);
});
test('transfer changes phrase, lexical stress positions and pause boundary and has no preset answer',()=>{
  const text=TEXTS.transfer;
  assert.deepEqual(text.lexical,[[1,0],[3,4],[5,6]]);
  assert.equal(text.phraseBreak,4);
  assert.equal(text.example,undefined);
  assert.equal(assessText(text,pattern([1,2,1,2,1,2,1,3],[1,3,5,7],4)).passed,true);
  assert.equal(assessText(text,pattern([1,3,1,2,1,2,1,2],[7],4)).passed,true);
});
test('wrong word stress, split word, and misplaced breath are individually diagnosed',()=>{
  const text=TEXTS.guided;
  const bad=pattern([2,1,3,2,1,2,1],[0,2,3],1);
  assert.ok(['lexical','light','word','breath'].every((id)=>failures(text,bad).includes(id)));
  assert.deepEqual(failures(text,[]),['input']);
});
test('a breath is an actual gap in the pitched line, preserving units and timeline',()=>{
  const text=TEXTS.transfer;
  const draft=pattern([1,2,1,2,1,2,1,3],[1,3,5,7],4,2);
  const plan=rhythmPlan(text,draft);
  assert.equal(plan.events[5].start-plan.events[4].stop,2);
  assert.equal(plan.total,15);
  assert.equal(plan.seconds,30/92);
  assert.equal(frequency(69),440);
});
