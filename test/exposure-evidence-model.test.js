import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,gradeExposure} from '../src/exposure-evidence-model.js';

const guide=Object.freeze({a:8,b:12,relation:'lt',unknown:'none'});
const transfer=Object.freeze({a:8,b:8,relation:'unknown',unknown:'b'});
const empty=Object.freeze({a:null,b:null,relation:null,unknown:null});
const all=Object.freeze({a:true,b:true,relation:true,unknown:true});
const none=Object.freeze({a:false,b:false,relation:false,unknown:false});

test('M451 anchors fixed per-slot evidence separately and freezes the public case data',()=>{
  assert.deepEqual(CASES.map(c=>[c.id,c.lanes.map(l=>[l.id,l.slots])]),[
    ['guide',[['a',[4,4,0,0]],['b',[4,4,4,0]]]],
    ['transfer',[['a',[4,4,0,0,0]],['b',[2,2,2,2,null]]]],
  ]);
  assert.ok(Object.isFrozen(CASES));
  for(const c of CASES){
    assert.ok(Object.isFrozen(c));
    assert.ok(Object.isFrozen(c.lanes));
    for(const l of c.lanes){
      assert.ok(Object.isFrozen(l));
      assert.ok(Object.isFrozen(l.slots));
    }
  }
  assert.throws(()=>{CASES[1].lanes[1].slots[4]=0;},TypeError);
});

test('M451 identical peaks do not prove identical accumulated values; verified zeros are not gaps',()=>{
  assert.deepEqual(gradeExposure('guide',guide),{pass:true,checks:all});
  for(const [field,foil] of [['a',4],['b',4],['relation','eq'],['unknown','both']]){
    assert.deepEqual(gradeExposure('guide',{...guide,[field]:foil}),
      {pass:false,checks:{...all,[field]:false}});
  }
  assert.equal(gradeExposure('guide',{...guide,unknown:'a'}).checks.unknown,false);
  assert.equal(gradeExposure('guide',{...guide,unknown:'b'}).checks.unknown,false);
});

test('M451 rate-duration tradeoff yields equal observed subtotals but no exact full-record relation',()=>{
  assert.deepEqual(gradeExposure('transfer',transfer),{pass:true,checks:all});
  for(const relation of ['eq','lt','gt']){
    assert.deepEqual(gradeExposure('transfer',{...transfer,relation}),
      {pass:false,checks:{...all,relation:false}});
  }
  for(const unknown of ['none','a','both']){
    assert.deepEqual(gradeExposure('transfer',{...transfer,unknown}),
      {pass:false,checks:{...all,unknown:false}});
  }
  assert.equal(gradeExposure('transfer',{...transfer,b:10}).checks.b,false,
    'cannot fill in missing final slot with an assumed continuation of rate 2');
  assert.equal(gradeExposure('transfer',guide).pass,false);
  assert.equal(gradeExposure('guide',transfer).pass,false);
});

test('M451 blanks, fake totals and coerced values do not count as evidence',()=>{
  for(const id of ['guide','transfer']){
    assert.deepEqual(gradeExposure(id,empty),{pass:false,checks:none});
    const correct=id==='guide'?guide:transfer;
    for(const value of [null,undefined,0,'8',8n,NaN,Infinity,{},new Number(8)]){
      assert.deepEqual(gradeExposure(id,{...correct,a:value}),
        {pass:false,checks:{...all,a:false}});
    }
  }
});

test('M451 malformed drafts and case identifiers fail closed without executing field getters',()=>{
  let reads=0;
  const getter={...guide,get a(){reads++;return 8;}};
  for(const draft of [null,undefined,guide.a,[],Object.create(guide),{...guide,extra:0},
    {a:8,b:12,relation:'lt'},getter,{...guide,[Symbol('extra')]:null}]){
    assert.deepEqual(gradeExposure('guide',draft),{pass:false,checks:none});
  }
  assert.equal(reads,0);
  for(const id of ['__proto__','GUIDE',undefined,{},new String('guide')]){
    assert.deepEqual(gradeExposure(id,guide),{pass:false,checks:none});
  }
});

test('M451 exhausts the four written fields, including blanks, with one accepted draft per case',()=>{
  const numerals=[null,...Array.from({length:21},(_,i)=>i)];
  let checked=0;
  for(const [id,answer] of [['guide',guide],['transfer',transfer]]){
    let passed=0;
    for(const a of numerals)for(const b of numerals)
      for(const relation of [null,'lt','eq','gt','unknown'])
        for(const unknown of [null,'none','a','b','both']){
          const score=gradeExposure(id,{a,b,relation,unknown});
          assert.deepEqual(score.checks,{
            a:a===answer.a,b:b===answer.b,relation:relation===answer.relation,unknown:unknown===answer.unknown,
          });
          assert.equal(score.pass,a===answer.a&&b===answer.b&&relation===answer.relation&&unknown===answer.unknown);
          checked++;
          if(score.pass)passed++;
        }
    assert.equal(passed,1);
  }
  assert.equal(checked,24200);
});

test('M451 scoring an edited answer recomputes checks without mutating earlier results',()=>{
  const draft={...transfer};
  const original=gradeExposure('transfer',draft);
  assert.ok(Object.isFrozen(original));
  assert.ok(Object.isFrozen(original.checks));
  draft.relation='eq';
  assert.deepEqual(gradeExposure('transfer',draft),{pass:false,checks:{...all,relation:false}});
  assert.deepEqual(original,{pass:true,checks:all});
});
