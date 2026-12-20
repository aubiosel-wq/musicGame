import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,createRun,update,grade,auditionPlan} from '../src/archive-revision-dispatch-model.js';
import {auditionPlan as parentPlan} from '../src/english-source-counterclaim-model.js';
const call=(r,type,station,more)=>update(r,{type,station,...more});
const open=(r,id)=>call(call(r,'read','media',{id}),'observe','media',{id,mode:'timeline'});
const first={
 guide:{source:'print',left:'g-b',right:'g-a-cut',claim:'g-handoff',witness:'g-gap',decision:'unknown',reason:'coverage-gap'},
 transfer:{source:'print',left:'t-a-late',right:'t-c-late',claim:'t-late',witness:'t-late',decision:'support-scoped',reason:'equal-late'}
};
const second={
 guide:{...first.guide,right:'g-a-full',decision:'refute',reason:'observed-gap',keep:'source-only'},
 transfer:{...first.transfer,left:'t-a-full',right:'t-c-full',claim:'t-broad',witness:'t-pivot',decision:'refute',reason:'late-alternation',keep:'late-only'}
};
function fill(r,x){
  r=open(open(call(r,'read','source',{id:x.source}),x.left),x.right);
  for(const [field,value] of Object.entries(x))r=call(r,'write','review',{field,value});
  return r;
}
const check=r=>call(r,'check','review');
const file=r=>call(r,'file','review');
const expand=r=>call(r,'expand','media');
const stage2=id=>expand(file(check(fill(createRun(id),first[id]))));

test('materials are local-versioned, not writable from preview, and the original score remains unchanged',()=>{
  const r=createRun('guide');
  assert.equal(auditionPlan(r,'g-b'),null);
  assert.equal(call(r,'read','source',{id:'g-b'}),r);
  assert.equal(call(r,'read','media',{id:'g-a-full'}),r);
  assert.equal(call(r,'observe','media',{id:'g-b',mode:'audio'}),r);
  assert.equal(call(r,'write','review',{field:'left',value:'g-b'}),r);
  const read=call(r,'read','media',{id:'g-a-cut'}),preview=auditionPlan(read,'g-a-cut');
  assert.deepEqual([preview.record.fromMs,preview.record.toMs],[960,1020]);
  assert.deepEqual(preview.sourcePlan,parentPlan('guide','A'));
  assert.equal(preview.sourcePlan.events.find(x=>x.midi===64).atMs,960);
  assert.ok(!Object.hasOwn(read.observed,'g-a-cut'));
  assert.equal(auditionPlan({...read},'g-a-cut'),null);
  assert.equal(update({...read},{type:'expand',station:'media'}),null);
  assert.equal(getStudy('__proto__'),null);
});
test('explicit check/file/expand keeps the unproven guide packet as history and writes the real-gap revision',()=>{
  const prepared=fill(createRun('guide'),first.guide);
  assert.equal(grade(prepared).passed,true);
  assert.equal(file(prepared),prepared);
  assert.equal(expand(prepared),prepared);
  const checked=check(prepared);
  assert.equal(checked.checked.passed,true);
  const initial=file(checked);
  assert.equal(initial.initial.draft.decision,'unknown');
  assert.equal(initial.initial.witness[1].fromMs,960);
  assert.equal(call(initial,'write','review',{field:'decision',value:'refute'}),initial);
  const ready=expand(initial);
  assert.equal(ready.version,2);
  assert.strictEqual(ready.initial,initial.initial);
  assert.equal(ready.checked,null);
  assert.equal(grade(ready).complete,false);
  assert.equal(expand(ready),ready);
  assert.equal(auditionPlan(ready,'g-a-full'),null);
  const done=file(check(fill(ready,second.guide)));
  assert.equal(done.revision.draft.decision,'refute');
  assert.equal(done.revision.priorVersion,1);
  assert.strictEqual(done.initial,initial.initial);
  assert.throws(()=>{done.initial.witness[1].fromMs=0;},TypeError);
});
test('held preserves truly matching late evidence but refutes the widened scope',()=>{
  const r=stage2('transfer');
  assert.equal(r.initial.draft.claim,'t-late');
  assert.equal(r.initial.draft.decision,'support-scoped');
  const full=fill(r,second.transfer),p=auditionPlan(full,'t-c-full').sourcePlan;
  const at=x=>p.events.find(e=>e.atMs<=x&&e.endMs>x);
  assert.equal(at(940).midi,72);
  assert.deepEqual([at(1120).midi,at(1120).gainDrop.gain],[74,.04]);
  const after=file(check(full));
  assert.equal(after.revision.draft.claim,'t-broad');
  assert.equal(after.revision.draft.witness,'t-pivot');
  assert.equal(after.revision.draft.keep,'late-only');
  assert.equal(after.initial.draft.decision,'support-scoped');
  const erase=call(full,'write','review',{field:'keep',value:'erase'});
  assert.equal(grade(erase).keep,false);
  assert.equal(file(check(erase)).revision,null);
});
test('explicit duplicates, missing edge samples, wrong provenance and stale or unchecked states fail',()=>{
  for(const [id,patch,flag] of [
    ['guide',{right:'g-b-cut'},'roots'],['guide',{source:'note'},'source'],['guide',{witness:'g-next'},'witness'],
    ['transfer',{right:'t-a-copy'},'roots'],['transfer',{right:'t-c-tail'},'coverage'],
    ['transfer',{decision:'refute'},'decision'],['transfer',{reason:'late-alternation'},'reason']
  ]){
    const draft=fill(createRun(id),{...first[id],...patch});
    assert.equal(grade(draft)[flag],false);
    assert.equal(grade(draft).complete,true);
    const checked=check(draft);
    assert.equal(checked.checked.passed,false);
    assert.equal(file(checked),checked);
  }
  for(const [id,right] of [['guide','g-a-edge'],['transfer','t-c-edge']]){
    const draft=fill(stage2(id),{...second[id],right});
    assert.equal(grade(draft).roots,true);
    assert.equal(grade(draft).coverage,false);
    assert.equal(grade(draft).passed,false);
  }
  const checked=check(fill(createRun('guide'),first.guide));
  const altered=call(checked,'observe','media',{id:'g-b',mode:'audio'});
  assert.equal(altered.checked,null);
  assert.equal(file(altered),altered);
  const revised=call(checked,'write','review',{field:'witness',value:'g-next'});
  assert.equal(revised.checked,null);
});
test('bounded manifest combinations prove only scoped complete records reach each phase',()=>{
  const validPairs={
    guide:[new Set(['g-b/g-a-cut','g-b/g-a-copy']),new Set(['g-b/g-a-full'])],
    transfer:[new Set(['t-a-late/t-c-late','t-a-copy/t-c-late','t-a-late/t-c-copy','t-a-copy/t-c-copy']),new Set(['t-a-full/t-c-full'])]
  };
  let tried=0,passed=0;
  for(const id of ['guide','transfer'])for(const version of [1,2]){
    const records=getStudy(id).records.filter(r=>r.version<=version);
    for(const {id:left} of records)for(const {id:right} of records){
      const base=version===1?createRun(id):stage2(id);
      const r=fill(base,{...(version===1?first[id]:second[id]),left,right});
      const pass=grade(r).passed;
      assert.equal(pass,validPairs[id][version-1].has(left+'/'+right));
      tried++;passed+=Number(pass);
    }
  }
  assert.deepEqual([tried,passed],[141,8]);
});
