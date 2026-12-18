import test from 'node:test';
import assert from 'node:assert/strict';
import {JOBS,FIELDS,evaluateRights,handoffRecord} from '../src/rights-archive-model.js';
import {archiveTargets} from '../src/rights-archive-scene.js';
const draft=job=>Object.fromEntries(FIELDS.map(({id})=>[id,job[id]]));

test('a valid audit identifies the exact sound recording evidence, performer, license, and reuse action',()=>{
  for(const job of JOBS){
    const good=draft(job);
    assert.deepEqual(evaluateRights(job,good),{good:[true,true,true,true],passed:true});
    for(const {id,options} of FIELDS){
      const fail=evaluateRights(job,{...good,[id]:options(job).find(x=>x.id!==good[id]).id});
      assert.deepEqual(fail.good,FIELDS.map(field=>field.id!==id));
      assert.equal(fail.passed,false);
    }
  }
});
test('neither a profile, a score portal, nor an applicable generic license page alone is a recording rights declaration',()=>{
  for(const job of JOBS)for(const wrong of job.sources.filter(x=>x.id!==job.source)){
    assert.equal(handoffRecord(job,{...draft(job),source:wrong.id}),null);
  }
});
test('held-out share-alike reuse rejects previous CC0 and coverage of cover art, but exports traceable evidence and changes',()=>{
  const [guide,transfer]=JOBS;
  assert.equal(evaluateRights(transfer,draft(guide)).passed,false);
  assert.equal(handoffRecord(transfer,{...draft(transfer),release:'cover-too'}),null);
  const result=handoffRecord(transfer,draft(transfer));
  assert.equal(result.scope,'recording-only');assert.equal(result.performer,'Tobias ToBeFree Frei');
  assert.equal(result.evidence.url,transfer.sources.find(x=>x.id===transfer.source).url);
  assert.deepEqual([result.audioIncluded,result.externalPublication],[false,false]);
  assert.match(result.license.url,/by-sa\/4\.0/);assert.match(result.changes,/拟作混音/);
});
test('both independent rows of the virtual cabinet stay hittable on narrow and wide screens',()=>{
  for(const [w,h] of [[276,154],[340,180],[550,310],[800,420]]){
    const t=archiveTargets(w,h);assert.equal(t.length,7);
    for(const a of t){
      assert.ok(a.x>=22&&a.x<w-22&&a.y>=12&&a.y<h-12);
      assert.ok(t.filter(b=>b.type===a.type&&b!==a).every(b=>Math.abs(a.x-b.x)>=44));
    }
  }
});
