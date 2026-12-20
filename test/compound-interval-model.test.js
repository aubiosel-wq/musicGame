import test from 'node:test';
import assert from 'node:assert/strict';
import { auditionPlan, emptyDraft, getStudy, grade, update } from '../src/compound-interval-model.js';

const reason = 'same-sound-different-spelling';
const answers = {
  guide: {
    low: 60, upper: 76, folded: 64,
    names: ['C4','E5','F♭5','E4','F♭4'],
    a: [10, 'major', 3, 'major'], b: [11, 'diminished', 4, 'diminished'],
  },
  transfer: {
    low: 62, upper: 77, folded: 65,
    names: ['D4','E♯5','F5','E♯4','F4'],
    a: [9, 'augmented', 2, 'augmented'], b: [10, 'minor', 3, 'minor'],
  },
};
const fields = ['fullNumber','fullQuality','foldedNumber','foldedQuality'];
const row = values => Object.fromEntries(fields.map((key, i) => [key, values[i]]));
const expected = id => ({caseId:id, a:row(answers[id].a), b:row(answers[id].b), reason});
const allTrue = row([true,true,true,true]);
const viewModes = ['full','fold'];

test('study displays independently spelled registers even when the played pitches are identical', () => {
  for (const [id, truth] of Object.entries(answers)) {
    const s = getStudy(id), [a,b] = s.pairs;
    assert.deepEqual([s.low.name,a.upper.name,b.upper.name,a.foldedUpper.name,b.foldedUpper.name], truth.names);
    assert.deepEqual([s.low.midi,a.upper.midi,b.upper.midi,a.foldedUpper.midi,b.foldedUpper.midi],
      [truth.low, truth.upper, truth.upper, truth.folded, truth.folded]);
    for (const [index, pair] of s.pairs.entries()) {
      const human = index === 0 ? truth.a : truth.b;
      assert.equal(pair.upper.staffIndex - s.low.staffIndex + 1,human[0]);
      assert.equal(pair.foldedUpper.staffIndex - s.low.staffIndex + 1,human[2]);
      assert.equal(pair.upper.staffIndex - pair.foldedUpper.staffIndex,7);
      assert.equal(pair.upper.midi - pair.foldedUpper.midi,12);
      assert.ok(pair.foldedUpper.midi > s.low.midi,'folding must not invert this interval');
      assert.equal(pair.upper.letter,pair.foldedUpper.letter);
      assert.equal(pair.upper.accidental,pair.foldedUpper.accidental);
      assert.equal(pair.upper.octave,pair.foldedUpper.octave+1);
      assert.ok(Object.isFrozen(pair.upper));
    }
    assert.ok(Object.isFrozen(s.options.reasons));
    assert.match(s.source.url,/^https:\/\/viva\.pressbooks\.pub\/openmusictheory\//);
    assert.ok(Object.isFrozen(s.source));
  }
  assert.notEqual(getStudy('guide').options.reasons.findIndex(x => x.id===reason),
    getStudy('transfer').options.reasons.findIndex(x => x.id===reason));
  for (const id of [null,undefined,'constructor','__proto__','coach']) assert.equal(getStudy(id),null);
});

test('grade requires both full and folded spellings, separated from the correct sound evidence', () => {
  for (const id of Object.keys(answers)) {
    assert.deepEqual(grade(id,expected(id)),{complete:true,a:allTrue,b:allTrue,reason:true,passed:true});
    for (const pair of ['a','b']) for (const field of fields) {
      const draft=expected(id);
      draft[pair][field]=null;
      const partial=grade(id,draft);
      assert.equal(partial.complete,false);
      assert.equal(partial[pair][field],false);
      assert.equal(partial.passed,false);
      assert.ok(Object.isFrozen(partial[pair]));

      const wrong=expected(id);
      const options = field==='fullNumber' ? [9,10,11,12] : field==='foldedNumber' ? [2,3,4,5] :
        ['major','minor','perfect','augmented','diminished'];
      wrong[pair][field]=options.find(option => option!==wrong[pair][field]);
      const result=grade(id,wrong);
      assert.equal(result.complete,true);
      assert.equal(result[pair][field],false);
      assert.equal(result.passed,false);
    }
    const wrongReason=grade(id,{ ...expected(id), reason:'same-sound-same-name' });
    assert.deepEqual(wrongReason,{complete:true,a:allTrue,b:allTrue,reason:false,passed:false});
  }
});

test('swapped written cards, merged enharmonic labels, and equal-quality shortcuts do not pass', () => {
  for (const id of Object.keys(answers)) {
    const good=expected(id);
    assert.equal(grade(id,{...good,a:good.b,b:good.a}).passed,false);
    assert.equal(grade(id,{...good,b:good.a}).passed,false);
    assert.equal(grade(id,{...good,a:good.b}).passed,false);
    assert.equal(grade(id,{...good,a:{...good.a,foldedQuality:good.b.fullQuality}}).passed,false);
    assert.equal(grade(id,{...good,reason:'fold-is-inversion'}).passed,false);
  }
});

test('each row has exactly one solution among all 400 offered tuples when the other row is fixed', () => {
  let tested=0;
  for (const id of Object.keys(answers)) {
    const s=getStudy(id), q=s.options.qualities.map(entry=>entry.id);
    for (const pair of ['a','b']) {
      const accepted=[];
      for (const n of s.options.fullNumbers) for (const k of q)
        for (const f of s.options.foldedNumbers) for (const j of q) {
          const values=[n,k,f,j];
          tested++;
          if (grade(id,{...expected(id),[pair]:row(values)}).passed) accepted.push(values);
        }
      assert.deepEqual(accepted,[answers[id][pair]]);
    }
  }
  assert.equal(tested,1600);
});

test('invalid, cross-case, spoofed, and out-of-range draft updates fail closed', () => {
  const draft = emptyDraft('guide');
  assert.notStrictEqual(draft.a,draft.b);
  assert.ok(Object.isFrozen(draft.a));
  assert.equal(grade('guide',draft).complete,false);
  assert.equal(grade('transfer',draft),null);
  assert.equal(emptyDraft('constructor'),null);
  for (const action of [
    null, {}, {type:'reason',value:'typo'}, {type:'reason',value:reason,answer:true},
    {type:'interval',pair:'a',field:'fullNumber',value:'10'},
    {type:'interval',pair:'a',field:'foldedNumber',value:10},
    {type:'interval',pair:'a',field:'fullNumber',value:3},
    {type:'interval',pair:'c',field:'fullQuality',value:'major'},
    {type:'interval',pair:'a',field:'__proto__',value:'major'},
    {type:'interval',pair:'a',field:'foldedQuality',value:'natural'},
    {type:'interval',pair:'a',field:'fullNumber',get value(){throw Error('getter ran');}},
  ]) assert.equal(update('guide',draft,action),null);
  for (const wrong of [
    { ...draft, score:true }, { ...draft, a:{...draft.a,hidden:1} }, { ...draft, a:[] },
    { ...draft, get b(){throw Error('getter ran');} }, { ...draft, b:{...draft.b,[Symbol('extra')]:0} },
  ]) assert.equal(grade('guide',wrong),null);
});

test('updates detach both records, target only the intended row, and can explicitly clear fields', () => {
  const input=expected('transfer');
  const next=update('transfer',input,{type:'interval',pair:'b',field:'foldedQuality',value:'major'});
  assert.equal(input.b.foldedQuality,'minor');
  assert.notStrictEqual(next.a,input.a);
  assert.deepEqual(next.a,input.a);
  assert.ok(Object.isFrozen(next.a));
  assert.equal(Object.isFrozen(input.a),false);
  assert.equal(next.b.foldedQuality,'major');
  input.a.fullNumber=11;
  assert.equal(next.a.fullNumber,9);
  const reset=update('transfer',next,{type:'interval',pair:'b',field:'foldedQuality',value:null});
  assert.equal(reset.b.foldedQuality,null);
  assert.equal(grade('transfer',reset).complete,false);
  assert.equal(update('transfer',reset,{type:'reason',value:null}).reason,null);
});

test('full and folded A/B clips have identical native scheduling data within each view only', () => {
  for (const [id, truth] of Object.entries(answers)) for (const view of viewModes) {
    const a=auditionPlan(id,'a',view);
    const b=auditionPlan(id,'b',view);
    assert.notEqual(a.pair,b.pair);
    assert.equal(a.caseId,id);
    assert.equal(a.view,view);
    assert.deepEqual(a.events,b.events);
    assert.equal(a.sampleRate,48_000);
    assert.equal(a.durationMs,800);
    assert.equal(a.durationSamples,38_400);
    const midi=[truth.low,view==='full'?truth.upper:truth.folded];
    assert.deepEqual(a.events.map(x=>x.midi),midi);
    assert.deepEqual(a.events.map(x=>x.hz),midi.map(x=>440*2**((x-69)/12)));
    assert.deepEqual(a.events.map(x=>[x.startSample,x.endSample]),[[3840,15840],[19200,34560]]);
    assert.ok(a.events.every(x=>x.role==='note'&&x.attackMs===10&&x.releaseMs===24&&x.gain===.13&&x.wave==='sine'));
    assert.ok(Object.isFrozen(a.events[0]) && Object.isFrozen(a.events));
    assert.equal(a.events.some(x=>Object.hasOwn(x,'name')||Object.hasOwn(x,'staffIndex')),false);
  }
  assert.deepEqual(auditionPlan('guide','a'),auditionPlan('guide','a','full'));
  for (const [id,pair,view] of [['guide','c','full'],['none','a','full'],['guide','b','folded'],['guide','b',null]]) {
    assert.equal(auditionPlan(id,pair,view),null);
  }
});
