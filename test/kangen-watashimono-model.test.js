import assert from 'node:assert/strict';
import test from 'node:test';
import {CASES,SOURCES,SCOPE,SHIFT_CHOICES,emptyDraft,grade} from '../src/kangen-watashimono-model.js';

const guideWin = {shift:5,exception:2,claim:'usual-not-universal'};
const transferWin = {shift:-7,exception:4,claim:'origin-order-unresolved'};
const controlWin = {shift:3,exception:0,claim:'uniform-toy-not-general'};
const expected = {guide:guideWin,transfer:transferWin,control:controlWin};

const deltas = (a,b) => a.map((n,i)=>b[i]-n);
const contour = notes => notes.slice(1).map((n,i)=>Math.sign(n-notes[i]));

test('渡物: original guide and transfer defeat endpoint, contour, note-count and remembered-position shortcuts', () => {
  const [guide,transfer,control] = CASES;
  assert.deepEqual(CASES.map(c=>c.id),['guide','transfer','control']);
  assert.deepEqual(deltas(guide.source,guide.target),[5,6,5,5,5,5]);
  assert.deepEqual(deltas(transfer.source,transfer.target),[-7,-7,-7,-8,-7,-7]);
  assert.deepEqual(deltas(control.source,control.target),[3,3,3,3,3,3]);
  assert.notDeepEqual(transfer.source,control.source);
  assert.notEqual(guide.source[0],transfer.source[0]);
  for(const c of CASES){
    assert.equal(c.source.length,6);
    assert.equal(c.target.length,c.source.length);
    assert.ok(c.source.concat(c.target).every(n=>Number.isInteger(n)&&n>=0&&n<=127));
    assert.equal(c.target[0]-c.source[0],c.target.at(-1)-c.source.at(-1));
    assert.deepEqual(contour(c.source),contour(c.target));
  }
});

test('渡物: independently enumerated shift, evidence-position and scope drafts admit only one key per case', () => {
  assert.deepEqual(SHIFT_CHOICES,Array.from({length:25},(_,i)=>i-12));
  let drafts = 0;
  for(const {id,claimOptions} of CASES){
    const wins=[];
    const totals={shift:0,exception:0,claim:0};
    for(const shift of SHIFT_CHOICES) for(let exception=0;exception<=6;exception++) for(const {id:claim} of claimOptions){
      const d={shift,exception,claim};
      const r=grade(id,d);
      for(const k of Object.keys(totals)){
        assert.equal(r.checks[k],d[k]===expected[id][k],`${id} ${k}: ${JSON.stringify(d)}`);
        totals[k]+=Number(r.checks[k]);
      }
      if(r.passed)wins.push(d);
      drafts++;
    }
    assert.deepEqual(totals,{shift:7*3,exception:25*3,claim:25*7});
    assert.deepEqual(wins,[expected[id]]);
  }
  assert.equal(drafts,1575);
});

test('渡物: scope choice cannot rescue numeric error and numbers cannot rescue overclaim', () => {
  assert.deepEqual(grade('guide',{...guideWin,shift:-5}).checks,{shift:false,exception:true,claim:true});
  assert.deepEqual(grade('transfer',{...transferWin,exception:2}).checks,{shift:true,exception:false,claim:true});
  assert.deepEqual(grade('control',{...controlWin,claim:'generalize-to-new-rails'}).checks,
    {shift:true,exception:true,claim:false});
  assert.equal(grade('control',{...controlWin,exception:2}).passed,false);
  assert.equal(grade('control',{...controlWin,exception:4}).passed,false);
  assert.equal(grade('transfer',{...transferWin,claim:guideWin.claim}).passed,false);
  assert.equal(grade('guide',{...guideWin,claim:transferWin.claim}).passed,false);
});

test('渡物: drafts are fresh and null, undefined or textual numbers cannot earn an accidental no-outlier', () => {
  const a=emptyDraft(),b=emptyDraft();
  assert.notEqual(a,b);
  assert.deepEqual(a,{shift:null,exception:null,claim:null});
  assert.deepEqual(grade('control',a).checks,{shift:false,exception:false,claim:false});
  assert.equal(grade('control',{...controlWin,exception:'0'}).passed,false);
  assert.equal(grade('control',{...controlWin,exception:false}).passed,false);
  assert.equal(grade('control',{...controlWin,exception:undefined}).passed,false);
  assert.equal(grade('control',{...controlWin,shift:'3'}).passed,false);
  assert.equal(grade('guide',null).passed,false);
  assert.equal(grade('transfer').passed,false);
  assert.throws(()=>grade('__proto__',guideWin),RangeError);
  assert.throws(()=>grade('',guideWin),RangeError);
  a.shift=5;
  assert.deepEqual(b,emptyDraft());
});

test('渡物: feedback is field-specific and confirmation does not alter model or draft', () => {
  const d=Object.freeze({...guideWin});
  const baseline=grade('guide',d);
  assert.equal(baseline.passed,true);
  for(const [key,bad] of Object.entries({shift:4,exception:3,claim:'unrestricted-families'})){
    const edit=grade('guide',{...d,[key]:bad});
    assert.equal(edit.passed,false);
    for(const k of Object.keys(d)) assert.equal(edit.feedback[k]===baseline.feedback[k],k!==key);
  }
  assert.deepEqual(grade('guide',d),baseline);
});

test('渡物: source links and immutable scene data keep archival claims separate from synthetic pitch rails', () => {
  assert.match(SCOPE,/原创.*不是《越天乐》.*不表现真实调律/);
  assert.deepEqual(SOURCES.map(s=>s.url),[
    'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/kangen/on2.html',
    'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/sakuhin/kangen/s1.html',
  ]);
  assert.ok(Object.isFrozen(SHIFT_CHOICES)&&Object.isFrozen(SOURCES)&&Object.isFrozen(CASES));
  for(const source of SOURCES)assert.ok(Object.isFrozen(source));
  const allOptions=CASES.flatMap(c=>c.claimOptions);
  assert.equal(new Set(allOptions.map(o=>o.id)).size,allOptions.length);
  for(const c of CASES){
    assert.ok([c,c.source,c.target,c.claimOptions,...c.claimOptions].every(Object.isFrozen));
    assert.equal(c.claimOptions.length,3);
    assert.equal(c.claimOptions.filter(o=>o.id===expected[c.id].claim).length,1);
    for(const key of ['shift','exception','claim','answer','solution']) assert.ok(!Object.hasOwn(c,key));
  }
});
