import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTRITION_CASES, ATTRITION_SOURCES, ATTRITION_STATIONS,
  auditAttritionRows, summarizeAttritionLedger, createAttritionDraft, writeAttritionDraft, gradeAttritionDraft,
} from '../src/listening-attrition-model.js';

const axes=['observe','plan','scope'];
const expected={guide:['o2','p3','s4'],transfer:['o3','p2','s1']};
const from = ids=>Object.fromEntries(axes.map((k,i)=>[k,ids[i]]));
const ideal = key=>from(expected[key]);
const grade=(key,draft)=>gradeAttritionDraft(key,draft);

test('assigned balance, valid completion, row count and retransmission are distinct',()=>{
  const rows=ATTRITION_CASES.guide.ledger;
  assert.equal(rows.length,9);
  assert.equal(new Set(rows.map(r=>r.seat)).size,8);
  assert.deepEqual(rows.filter(r=>r.completedOrder).map(r=>[r.seat,r.completedOrder]),
    [['g1','AB'],['g2','AB'],['g3','AB'],['g5','BA'],['g6','BA']]);
  const copy=rows.find(r=>r.id==='g1-copy');
  assert.equal(copy.seat,'g1');
  assert.equal(copy.order,'AB');
  assert.equal(copy.state,'duplicate');
  assert.equal(copy.completedOrder,null);
  assert.match(copy.detail,/g1.+不是新席位/);
  assert.deepEqual(summarizeAttritionLedger('guide'),{
    assigned:[4,4],completed:[3,2],interrupted:[1,1],absent:[0,1],
    deviation:[0,0],duplicate:1,pattern:'guide',countKind:'imbalanced',
  });
});

test('matched total completion does not erase different missingness stages or unknown reasons',()=>{
  const rows=ATTRITION_CASES.transfer.ledger;
  assert.equal(rows.length,new Set(rows.map(r=>r.seat)).size);
  assert.deepEqual(rows.filter(r=>r.completedOrder).map(r=>r.id),['t1','t2','t5','t6']);
  const missing=rows.filter(r=>!r.completedOrder);
  assert.deepEqual(missing.map(r=>[r.id,r.order,r.state]),
    [['t3','AB','interrupted'],['t4','AB','interrupted'],['t7','BA','absent'],['t8','BA','absent']]);
  assert.ok(missing.slice(0,2).every(r=>/只完成第一段 A.+无成对作答/.test(r.detail)&&/未记停止原因/.test(r.reason)));
  assert.ok(missing.slice(2).every(r=>/未试听.+无成对作答/.test(r.detail)&&/原因未知/.test(r.reason)));
  assert.deepEqual(summarizeAttritionLedger('transfer'),{
    assigned:[4,4],completed:[2,2],interrupted:[2,0],absent:[0,2],
    deviation:[0,0],duplicate:0,pattern:'transfer',countKind:'balanced',
  });
});

test('raw audit rejects unmarked repeated IDs/seats, and reversed playback is not valid completion',()=>{
  const normal={id:'record-1',seat:'seat-1',order:'AB',heard:'AB',state:'complete',pairedResponse:true};
  const reversed={id:'record-2',seat:'seat-2',order:'BA',heard:'AB',state:'complete',pairedResponse:true};
  const copy={...normal,id:'copy-1',state:'duplicate',duplicateOf:'record-1'};
  assert.deepEqual(auditAttritionRows([normal,reversed,copy]),{
    assigned:[1,1],completed:[1,0],interrupted:[0,0],absent:[0,0],deviation:[0,1],duplicate:1,
  });
  assert.equal(auditAttritionRows([normal,{...reversed,id:normal.id}]),null);
  assert.equal(auditAttritionRows([normal,{...reversed,seat:normal.seat}]),null);
  assert.equal(auditAttritionRows([normal,{...copy,heard:'BA'}]),null);
  assert.equal(auditAttritionRows([copy]),null);
  assert.equal(auditAttritionRows([copy,{...copy,id:'copy-2',duplicateOf:'copy-1'}]),null);
});

test('prospective balance is not sufficient if new observations overwrite original missingness',()=>{
  const good=grade('guide',ideal('guide'));
  assert.equal(good.criteria.plan,true);
  assert.match(good.feedback.plan,/独立跟踪/);
  for(const p of ['p1','p2','p4']){
    const bad=grade('guide',{...ideal('guide'),plan:p});
    assert.deepEqual(bad.criteria,{observe:true,plan:false,scope:true});
  }
  const overwrite=grade('guide',{...ideal('guide'),plan:'p4'});
  assert.match(overwrite.feedback.plan,/覆盖旧席/);
  const impute=grade('transfer',{...ideal('transfer'),plan:'p1'});
  assert.match(impute.feedback.plan,/零分/);
  const asymmetric=grade('transfer',{...ideal('transfer'),plan:'p3'});
  assert.match(asymmetric.feedback.plan,/不同的观察标准/);
});

test('scope acknowledges possible but not established bias or a causal effect of the sound',()=>{
  const transfer=grade('transfer',ideal('transfer'));
  assert.equal(transfer.verdict,'accepted');
  assert.match(transfer.feedback.scope,/尚|还未识别/);
  for(const [id,kind] of [['s2',/随机/],['s3',/不能可靠说明为什么/]]){
    const bad=grade('transfer',{...ideal('transfer'),scope:id});
    assert.deepEqual(bad.criteria,{observe:true,plan:true,scope:false});
    assert.match(bad.feedback.scope,kind);
  }
  const early=grade('guide',{...ideal('guide'),scope:'s2'});
  assert.match(early.feedback.scope,/不能识别/);
});

test('exhaustive 250 drafts include 122 incomplete and only two case-local accepted combinations',()=>{
  const accepted={guide:[],transfer:[]};
  let raw=0, complete=0;
  for(const [key,item] of Object.entries(ATTRITION_CASES)){
    const columns=axes.map(k=>[null,...item.options[k].map(it=>it.id)]);
    for(const observe of columns[0])for(const plan of columns[1])for(const scope of columns[2]){
      raw++;
      const draft={observe,plan,scope};
      const result=grade(key,draft);
      const ids=[observe,plan,scope];
      if(ids.includes(null)){
        assert.equal(result.verdict,'incomplete');
        assert.equal(result.complete,false);
        assert.equal(result.passed,false);
        assert.deepEqual(result.feedback,{observe:'',plan:'',scope:''});
      }else{
        complete++;
        assert.equal(result.complete,true);
        const ok=ids.map((id,i)=>id===expected[key][i]);
        assert.deepEqual(axes.map(x=>result.criteria[x]),ok);
        assert.equal(result.passed,ok.every(Boolean));
        if(result.passed) accepted[key].push(ids);
      }
    }
  }
  assert.deepEqual([raw,complete,raw-complete],[250,128,122]);
  assert.deepEqual(accepted,{guide:[expected.guide],transfer:[expected.transfer]});
});

test('immutable edits are scoped to one explicit station and clearing restores incomplete state',()=>{
  const empty=createAttritionDraft();
  const first=writeAttritionDraft('guide',empty,'observe','o2');
  assert.deepEqual(empty,{observe:null,plan:null,scope:null});
  assert.deepEqual(first,{observe:'o2',plan:null,scope:null});
  assert.ok(Object.isFrozen(first));
  assert.equal(writeAttritionDraft('guide',first,'observe','o2'),first);
  assert.equal(writeAttritionDraft('guide',first,'observe','p3'),first);
  assert.equal(writeAttritionDraft('guide',first,'other','o3'),first);
  assert.equal(writeAttritionDraft('wrong',first,'scope','s1'),first);
  assert.deepEqual(writeAttritionDraft('guide',first,'observe',null),empty);
});

test('malformed or accessor drafts do not invoke accessors or produce a valid grade',()=>{
  let hits=0;
  const accessor={observe:'o2',plan:'p3',get scope(){hits++;return 's4';}};
  const ideals=[undefined,[],null,{...ideal('guide'),completed:[4,4]},
    {observe:'o2',plan:'p3',scope:'s9'},Object.create(ideal('guide')),accessor];
  for(const malformed of ideals){
    const out=grade('guide',malformed);
    assert.equal(out.verdict,'incomplete');
    assert.deepEqual(out.criteria,{observe:false,plan:false,scope:false});
  }
  assert.equal(hits,0);
  assert.equal(grade('__proto__',ideal('guide')).verdict,'incomplete');
  assert.equal(summarizeAttritionLedger('__proto__'),null);
});

test('public ledger and choices are immutable descriptive data with bounded primary-source context',()=>{
  assert.deepEqual(ATTRITION_STATIONS.map(s=>s.id),axes);
  for(const key of Object.keys(ATTRITION_CASES)){
    const c=ATTRITION_CASES[key];
    assert.ok(Object.isFrozen(c)&&Object.isFrozen(c.ledger)&&Object.isFrozen(c.ledger[0]));
    for(const station of axes){
      assert.equal(c.options[station].length,4);
      for(const row of c.options[station]){
        assert.deepEqual(Object.keys(row),['id','label','short','detail']);
        assert.ok(Object.isFrozen(row));
      }
    }
  }
  assert.deepEqual(ATTRITION_SOURCES.map(x=>new URL(x.url).hostname),['online.stat.psu.edu','www.cochrane.org']);
  assert.ok(ATTRITION_SOURCES.every(x=>x.note.includes('不')||x.note.includes('本关')));
});
