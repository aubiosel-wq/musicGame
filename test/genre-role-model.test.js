import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLE_CASES, ROLE_STATIONS, newRoleDraft, setRoleSlot, gradeRoleDraft } from '../src/genre-role-model.js';

const ids=ROLE_STATIONS.map(({id})=>id);
// Independent fixture: evidence sourced in M418 docs. Wrong labels deliberately
// preserve some valid attributes while exceeding the source or confusing a role.
const expected={
  guide:{context:'local-identity',role:'beat-vs-interlude',boundary:'scope-hold'},
  transfer:{context:'same-gakuso',role:'rhythm-in-vocal',boundary:'seating-hold'},
};
test('original dossiers independently grade names, roles, and source limits',()=>{
  assert.deepEqual(ids,['context','role','boundary']);
  let inspected=0;
  for(const [caseId, truth] of Object.entries(expected)){
    const choices=ids.map(id=>[null,...ROLE_CASES[caseId].options[id].map(option=>option.id)]);
    assert.deepEqual(choices.map(list=>list.length),[4,4,4]);
    let passed=0,ready=0;
    for(const context of choices[0])for(const role of choices[1])for(const boundary of choices[2]){
      inspected++;
      const draft={context,role,boundary};
      const result=gradeRoleDraft(caseId,draft);
      const complete=ids.every(id=>draft[id]!==null);
      assert.equal(result.ready,complete);
      assert.equal(result.passed,complete&&ids.every(id=>draft[id]===truth[id]));
      for(const station of ids){
        assert.equal(result.checks[station].ok,draft[station]===truth[station]);
        assert.ok(result.checks[station].feedback);
      }
      if(result.passed)passed++;
      if(result.ready)ready++;
    }
    assert.equal(passed,1,caseId);
    assert.equal(ready,27,caseId);
  }
  assert.equal(inspected,128);
});
test('local role and evidence questions cannot pass by carrying just the instrument name',()=>{
  const draft={...expected.guide,role:'same-profile'};
  const result=gradeRoleDraft('guide',draft);
  assert.equal(result.ready,true);
  assert.equal(result.passed,false);
  assert.deepEqual(ids.map(id=>result.checks[id].ok),[true,false,true]);
  const transfer=gradeRoleDraft('transfer',{...expected.transfer,role:'rhythm-vanishes'});
  assert.deepEqual(ids.map(id=>transfer.checks[id].ok),[true,false,true]);
  assert.equal(transfer.passed,false);
});
test('the same instrument designation does not imply the same seating or physical instrument',()=>{
  for(const [caseId,foil] of [['guide','exact-chair'],['transfer','same-seating']]){
    const result=gradeRoleDraft(caseId,{...expected[caseId],boundary:foil});
    assert.equal(result.ready,true);
    assert.equal(result.passed,false);
    assert.deepEqual(ids.map(id=>result.checks[id].ok),[true,true,false]);
  }
  assert.equal(gradeRoleDraft('transfer',{...expected.transfer,context:'same-unit'}).checks.context.ok,false);
});
test('move and clear affects only one station; case-scoped foreign choices are rejected',()=>{
  const blank=Object.freeze(newRoleDraft());
  const draft=Object.freeze(setRoleSlot('guide',blank,'role','beat-vs-interlude'));
  assert.deepEqual(blank,{context:null,role:null,boundary:null});
  assert.deepEqual(draft,{context:null,role:'beat-vs-interlude',boundary:null});
  assert.equal(setRoleSlot('guide',draft,'boundary','beat-vs-interlude'),draft);
  assert.equal(setRoleSlot('guide',draft,'role','rhythm-in-vocal'),draft);
  assert.equal(setRoleSlot('guide',draft,'__proto__','beat-vs-interlude'),draft);
  assert.equal(setRoleSlot('not-a-case',draft,'role',null),draft);
  assert.deepEqual(setRoleSlot('guide',draft,'role',null),blank);
  assert.deepEqual(setRoleSlot('transfer',draft,'boundary','seating-hold'),{context:null,role:null,boundary:'seating-hold'});
});
test('rejects malformed drafts and keeps independent feedback for a corrupt value in one slot',()=>{
  for(const v of [null, ['local-identity','beat-vs-interlude','scope-hold'],
    {context:'local-identity', role:'beat-vs-interlude'},
    {...expected.guide, rogue:true},Object.create(expected.guide),{...expected.guide,[Symbol('extra')]:true}]){
    const result=gradeRoleDraft('guide',v);
    assert.equal(result.ready,false);
    assert.equal(result.passed,false);
    assert.deepEqual(ids.map(id=>result.checks[id].ok),[false,false,false]);
  }
  const bad=gradeRoleDraft('guide',{...expected.guide,boundary:'constructor'});
  assert.equal(bad.ready,false);
  assert.equal(bad.passed,false);
  assert.deepEqual(ids.map(id=>bad.checks[id].ok),[true,true,false]);
  assert.equal(gradeRoleDraft('__proto__',expected.guide).passed,false);
  assert.equal(gradeRoleDraft('transfer',expected.guide).passed,false);
});
test('visible cards contain bounded self-authored copy and official HTTPS citations, never media or answer metadata',()=>{
  const optionIds=new Set();
  for(const [caseId,dossier] of Object.entries(ROLE_CASES)){
    assert.equal(dossier.id,caseId);
    assert.ok(Object.isFrozen(dossier.panels));
    assert.equal(dossier.panels.length,2);
    for(const {title,text,sources} of dossier.panels){
      assert.ok(title && text && sources.length);
      for(const ref of sources){
        assert.ok(Object.isFrozen(ref));
        assert.deepEqual(Object.keys(ref),['label','href']);
        assert.equal(new URL(ref.href).origin,'https://www2.ntj.jac.go.jp');
        assert.match(ref.href,/\.html$/);
      }
    }
    for(const id of ids)for(const option of dossier.options[id]){
      assert.deepEqual(Object.keys(option),['id','label']);
      assert.ok(Object.isFrozen(option));
      assert.ok([option.id,option.label].every(Boolean));
      assert.ok(!optionIds.has(option.id));
      optionIds.add(option.id);
    }
  }
  assert.equal(optionIds.size,18);
});
