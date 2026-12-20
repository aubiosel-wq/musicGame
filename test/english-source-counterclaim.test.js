import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/english-source-counterclaim-model.js';
const answers={
  guide:{source:'print-6',quoteA:'q2',support:'B',counter:'A',window:'g3',reason:'handoff-gap',limit:'local-only'},
  transfer:{source:'print-6',quoteA:'q5',quoteCondition:'q4',quoteModal:'q6',support:'A',counter:'B',window:'t3',reason:'quiet-level',limit:'local-only'}
};
function submit(id,data=answers[id]){
  return Object.entries(data).reduce((d,[field,value])=>update(id,d,{field,value}),emptyDraft(id));
}
const census=events=>events.map(({midi})=>midi);
const anchor=(events,ms)=>events.find(e=>e.atMs<=ms&&e.endMs>ms);

test('the exact leaf fragments total 24 words, with original, gloss and lab distinguished',()=>{
  const s=getStudy('guide');
  assert.deepEqual(s.quotes.map(q=>[q.id,q.text.split(' ').length]),[['q1',4],['q2',6],['q3',3],['q4',5],['q5',3],['q6',3]]);
  assert.equal(s.quotes.reduce((n,q)=>n+q.text.split(' ').length,0),24);
  assert.deepEqual(s.documents.map(d=>d.id),['print-6','editor-note','lab-card']);
  assert.match(s.citation.archive,/05004995/);
  assert.throws(()=>{s.quotes[0].id='fake';},TypeError);
  assert.equal(getStudy('__proto__'),null);
});
test('guide changes only the final gate before the same next written attack',()=>{
  const a=auditionPlan('guide','A'),b=auditionPlan('guide','B');
  assert.equal(a.durationMs,1440);
  assert.deepEqual(a.events.map(e=>[e.midi,e.atMs]),b.events.map(e=>[e.midi,e.atMs]));
  const expected=[[65,120,420],[69,480,600],[67,600,720],[69,720,840],[67,840,900],[64,960,1260],[62,1260,1380]];
  assert.deepEqual(a.events.map(e=>[e.midi,e.atMs,e.endMs]),expected);
  assert.deepEqual(b.events,a.events.map(e=>e.atMs===840?{...e,endMs:960}:e));
  assert.equal(anchor(a.events,940),undefined);
  assert.equal(anchor(b.events,940).midi,67);
  assert.equal(anchor(a.events,460),undefined);
  assert.equal(anchor(b.events,460),undefined);
  assert.equal(grade('guide',submit('guide')).passed,true);
});
test('held profiles have equal pitch bags and independent late-pitch versus stronger-plateau foils',()=>{
  const [a,b,c]=['A','B','C'].map(x=>auditionPlan('transfer',x));
  for(const p of [a,b,c]){
    assert.deepEqual(census(p.events),[69,76,74,72,74,72]);
    assert.equal(p.durationMs,1800);
    assert.ok(p.events.every(e=>e.attackMs===10&&e.releaseMs===20&&e.wave==='sine'));
  }
  assert.deepEqual(a.events.map(e=>e.atMs),[120,600,650,700,750,1200]);
  assert.deepEqual(b.events.map(e=>e.atMs),a.events.map(e=>e.atMs));
  assert.deepEqual(c.events.map(e=>e.atMs),[120,600,740,880,1020,1200]);
  const m=anchor(a.events,940),l=anchor(b.events,940),p=anchor(c.events,940);
  assert.equal(m.midi,74);
  assert.equal(l.midi,74);
  assert.equal(p.midi,72);
  assert.deepEqual(m.gainDrop,{fromMs:760,toMs:800,gain:.04});
  assert.equal(l.gainDrop,null);
  assert.deepEqual(anchor(c.events,1130).gainDrop,{fromMs:1030,toMs:1060,gain:.04});
  assert.equal(m.endMs,1200);
  assert.equal(a.events.some(e=>e.atMs===800),false);
  assert.ok(Object.isFrozen(m.gainDrop));
  assert.equal(grade('transfer',submit('transfer')).passed,true);
  assert.equal(grade('transfer',submit('transfer',{...answers.transfer,counter:'C',reason:'ongoing-alternation'})).passed,true);
});
test('valid words, sources, current narrow claims and rendered examples are judged independently',()=>{
  for(const id of ['guide','transfer']){
    const a=answers[id],d=submit(id),g=grade(id,d);
    for(const [field,value,flag] of [
      ['source','editor-note','source'],['source','lab-card','source'],['limit','historic-recording','limit'],
      ['limit','listener-guarantee','limit'],['quoteA','q3','quote'],['window',id==='guide'?'g1':'t2','window']
    ]){
      const alternative=update(id,d,{field,value});
      assert.deepEqual(grade(id,alternative),{...g,[flag]:false,passed:false});
      assert.equal(d[field],a[field]);
    }
    assert.equal(update(id,d,{field:'quoteA',get value(){throw Error('getter');}}),null);
    assert.equal(update(id,d,{field:'quoteA',value:'invented'}),null);
    assert.equal(grade(id,{...d,passed:true}),null);
    assert.equal(grade(id,emptyDraft(id)).complete,false);
  }
  assert.equal(auditionPlan('guide','C'),null);
  assert.equal(update('guide',emptyDraft('guide'),{field:'quoteModal',value:'q6'}),null);
  assert.equal(update('guide',emptyDraft('transfer'),{field:'quoteA',value:'q2'}),null);
});
test('fully enumerates controls and independently counts the one guide and two held receipts',()=>{
  let seen=0,passed=0,triples=0;
  for(const id of ['guide','transfer']){
    const {clips,windows,reasons,limits,quotes}=getStudy(id);
    for(const {id:support} of clips)for(const {id:counter} of clips)for(const {id:window} of windows)
      for(const {id:reason} of reasons)for(const {id:limit} of limits){
        const expected=window===(id==='guide'?'g3':'t3')&&limit==='local-only'&&(id==='guide'
          ?support==='B'&&counter==='A'&&reason==='handoff-gap'
          :support==='A'&&((counter==='B'&&reason==='quiet-level')||(counter==='C'&&reason==='ongoing-alternation')));
        const r=grade(id,submit(id,{...answers[id],support,counter,window,reason,limit}));
        assert.equal(r.passed,expected);
        seen++;passed+=Number(r.passed);
      }
    if(id==='transfer')for(const {id:quoteA} of quotes)for(const {id:quoteCondition} of quotes)for(const {id:quoteModal} of quotes){
      const expected=quoteA==='q5'&&quoteCondition==='q4'&&quoteModal==='q6';
      assert.equal(grade(id,submit(id,{...answers[id],quoteA,quoteCondition,quoteModal})).passed,expected);
      triples++;
    }
  }
  assert.deepEqual([seen,passed,triples],[468,3,216]);
});
