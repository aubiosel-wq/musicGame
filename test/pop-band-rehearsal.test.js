import assert from 'node:assert/strict';
import test from 'node:test';
import { auditionPlan, emptyDraft, getStudy, grade, startingDraft, update } from '../src/pop-band-rehearsal-model.js';

const ORACLE = {
  guide: {
    meter: '4/4', tick: 180, length: 16, body: 1440, end: 4320,
    starts: [[5,7], [10,11]], edges: [8,14], keysEntry: [8,10],
    original: [[5,4,43],[8,4,48]], a: [[5,3,43],[10,4,48]], b: [[7,1,47],[11,3,52]],
    fixed: [[36,0,3],[36,14,16]], kick: [0,4,8,12], rim: [2,6,10,14], hat: [1,3,5,7,9,11,13,15],
    count: [-8,-6,-4,-2], demo: [[55,-6,-4],[57,-3,-2]], legalDurations: 20,
    keys: [[0,3,[60,64,67]],[4,5,[55,59,62]],[8,10,[60,64,67]],[14,16,[60,64,67]]],
  },
  transfer: {
    meter: '6/8', tick: 225, length: 12, body: 1350, end: 4050,
    starts: [[4,5], [8,9]], edges: [6,11], keysEntry: [6,8],
    original: [[4,3,45],[6,3,43]], a: [[4,2,45],[8,3,43]], b: [[5,1,48],[9,2,46]],
    fixed: [[38,0,2],[43,11,12]], kick: [0,6], rim: [3,9], hat: [1,2,4,5,7,8,10,11],
    count: [-6,-3], demo: [[53,-5,-3],[55,-2,-1]], legalDurations: 9,
    keys: [[0,2,[62,65,69]],[3,4,[62,65,69]],[6,8,[55,58,62]],[11,12,[55,58,62]]],
  },
};

const fields = ['onset','duration','pitch'];
function write(id, rows, mode = 'count-in') {
  let draft = emptyDraft(id);
  for (let index = 0; index < 2; index++) for (const [i, type] of fields.entries()) {
    draft = update(id, draft, { type, index, value: rows[index][i] });
  }
  return update(id, draft, { type: 'mode', value: mode });
}
const rowArrays = (draft) => draft.events.map((row) => fields.map((key) => row[key]));
const byRole = (plan, role) => plan.events.filter((event) => event.role === role);
const signature = ({ midi, onset, duration }) => [midi, onset, onset + duration];
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, a + ' vs ' + b);

test('each initial score genuinely blocks the keyboard entry on its own original meter', () => {
  for (const [id, expected] of Object.entries(ORACLE)) {
    const study = getStudy(id);
    const initial = startingDraft(id);
    assert.deepEqual([study.meter,study.tickMs,study.tickCount,initial.mode],
      [expected.meter,expected.tick,expected.length,null]);
    assert.deepEqual(rowArrays(initial), expected.original);
    const draft = update(id, initial, { type: 'mode', value: 'count-in' });
    assert.deepEqual(grade(id, draft), {
      complete: true, setup: true, window: false, release: false, pitch: true, independent: true, passed: false,
    });
    const mix = auditionPlan(id, draft, 'mix');
    const opening = byRole(mix,'keys').filter(({ id: note }) => note.startsWith('keys-entry-'));
    assert.equal(opening.length, 3);
    assert.deepEqual(signature(opening[0]).slice(1), expected.keysEntry);
    const pickup = mix.events.find(({ id: note }) => note === 'pickup');
    const response = mix.events.find(({ id: note }) => note === 'response');
    assert.ok(pickup.atMs < opening[0].atMs && pickup.endMs > opening[0].atMs);
    assert.equal(response.atMs, opening[0].atMs);
  }
});

test('alternate actual onset, gate, pitch and safe teaching policies produce different valid recordings of the plan', () => {
  for (const [id, expected] of Object.entries(ORACLE)) {
    for (const [rows, mode] of [[expected.a,'count-in'], [expected.b,'demo']]) {
      const draft = write(id, rows, mode);
      assert.ok(Object.values(grade(id, draft)).every(Boolean));
      const mix = auditionPlan(id, draft, 'mix');
      const solo = auditionPlan(id, draft, 'solo');
      const voices = byRole(mix, 'learner');
      assert.deepEqual(voices, solo.events);
      assert.deepEqual(voices.map(signature), [
        expected.fixed[0], ...rows.map(([onset,duration,midi]) => [midi,onset,onset + duration]), expected.fixed[1],
      ]);
      assert.ok(voices[1].endMs <= expected.body + expected.keysEntry[0] * expected.tick);
      assert.ok(voices[2].atMs >= expected.body + expected.keysEntry[1] * expected.tick);
    }
  }
});

test('weak-subdivision, keyboard entry, too-short/late release, and harmony remain independent axes', () => {
  for (const [id, e] of Object.entries(ORACLE)) {
    const accepted = write(id, e.a);
    const [short,early,late,wrongTone] = [
      { type: 'duration', index: 1, value: 1 },
      { type: 'onset', index: 1, value: e.keysEntry[0] },
      { type: 'duration', index: 0, value: e.a[0][1]+1 },
      { type: 'pitch', index: 1, value: e.a[1][2]+1 },
    ].map((action) => update(id, accepted, action));
    const nonweak = update(id, accepted, { type: 'onset', index: 0, value: e.starts[0][0] - 1 });
    for (const [foil, falseKey] of [
      [short,'release'],[early,'window'],[late,'release'],[wrongTone,'pitch'],[nonweak,'setup'],
    ]) {
      const actual = grade(id, foil);
      assert.equal(actual.passed, false);
      assert.deepEqual(Object.entries(actual).filter(([,value]) => !value).map(([key]) => key), [falseKey,'passed']);
    }
    const event = (draft, noteId) => auditionPlan(id, draft, 'solo').events.find(({ id: note }) => note === noteId);
    assert.equal(event(short,'response').atMs, event(accepted,'response').atMs);
    assert.equal(event(short,'response').midi, event(accepted,'response').midi);
    assert.equal(event(short,'response').durationMs, e.tick);
    assert.equal(event(late,'pickup').endMs, e.body + (e.edges[0] + 1) * e.tick);
    assert.equal(event(early,'response').atMs, e.body + e.keysEntry[0] * e.tick);
    assert.equal(event(wrongTone,'response').midi, e.a[1][2]+1);
  }
});

test('all available timing combinations match independent absolute local constraints', () => {
  for (const [id, expected] of Object.entries(ORACLE)) {
    const { slots: [a,b] } = getStudy(id);
    let legal = 0;
    let alternatives = 0;
    for (const t1 of a.onsetOptions) for (const d1 of a.durationOptions)
      for (const t2 of b.onsetOptions) for (const d2 of b.durationOptions) {
        const expectedMatch = expected.starts[0].includes(t1) && expected.starts[1].includes(t2) &&
          t1 + d1 <= expected.edges[0] && d2 >= 2 && t2 + d2 <= expected.edges[1];
        const draft = { events: [{ onset:t1,duration:d1,pitch:expected.a[0][2] }, { onset:t2,duration:d2,pitch:expected.a[1][2] }], mode:'count-in' };
        assert.equal(grade(id,draft).passed, expectedMatch, [id,t1,d1,t2,d2].join(':'));
        if (expectedMatch) {
          legal++;
          for (const p1 of [expected.a[0][2],expected.b[0][2]]) for (const p2 of [expected.a[1][2],expected.b[1][2]]) {
            alternatives++;
            assert.equal(grade(id,{ events:[{...draft.events[0],pitch:p1},{...draft.events[1],pitch:p2}], mode:'demo' }).passed,true);
          }
        }
      }
    assert.equal(legal, expected.legalDurations);
    assert.equal(alternatives, id === 'guide' ? 80 : 36);
  }
});

test('common conductor clock and immutable drum/keyboard ledger are exact across all scopes and drafts', () => {
  for (const [id, e] of Object.entries(ORACLE)) {
    const draft = write(id, e.a);
    const mix = auditionPlan(id,draft,'mix');
    const old = auditionPlan(id,startingDraft(id),'mix');
    const solo = auditionPlan(id,draft,'solo');
    const clock = auditionPlan(id,draft,'clock');
    for (const plan of [mix,old,solo,clock]) {
      assert.deepEqual([plan.case,plan.tickMs,plan.tickCount,plan.learnerStartMs,plan.durationMs],
        [id,e.tick,e.length,e.body,e.end]);
      for (const event of plan.events) {
        near(event.atMs, e.body + event.onset * e.tick);
        near(event.durationMs, event.duration * e.tick);
        near(event.endMs, event.atMs + event.durationMs);
        near(event.hz, 440 * Math.pow(2,(event.midi - 69)/12));
        assert.ok(event.atMs >= 0 && event.endMs <= e.end);
      }
    }
    assert.deepEqual(clock.events,mix.events.filter(({role})=>role==='count'||role==='beat'));
    assert.deepEqual(solo.events,byRole(mix,'learner'));
    assert.ok(solo.events.every(({atMs})=>atMs>=e.body));
    for (const role of ['count','beat','keys']) assert.deepEqual(byRole(mix,role),byRole(old,role));
    assert.deepEqual(byRole(mix,'count').map(({onset})=>onset),e.count);
    assert.ok(byRole(mix,'count').every(({duration,midi,gain,pan})=>duration===.2&&midi===76&&gain===.095&&pan===0));
    for (const [voice,midi,gain,pan] of [['kick',36,.11,0],['rim',67,.078,0],['hat',79,.044,.15]]) {
      const beats=byRole(mix,'beat').filter((event)=>event.voice===voice);
      assert.deepEqual(beats.map(({onset})=>onset),e[voice]);
      assert.ok(beats.every((event)=>event.midi===midi&&event.duration===.25&&event.gain===gain&&event.pan===pan));
    }
    assert.deepEqual(byRole(mix,'keys').map(signature), e.keys.flatMap(([start,end,pitches])=>pitches.map((midi)=>[midi,start,end])));
  }
});

test('real isolated teacher demo ends before the learner; shadow on the exact correct draft cannot count', () => {
  for (const [id, e] of Object.entries(ORACLE)) {
    const draft = write(id,e.a);
    const demo = update(id,draft,{type:'mode',value:'demo'});
    const shadow = update(id,draft,{type:'mode',value:'shadow'});
    const ordinary = auditionPlan(id,draft,'mix');
    const demonstrated = auditionPlan(id,demo,'mix');
    const shadowed = auditionPlan(id,shadow,'mix');
    assert.deepEqual(byRole(demonstrated,'teacher-demo').map(signature), e.demo);
    assert.ok(byRole(demonstrated,'teacher-demo').every(({endMs})=>endMs<e.body));
    assert.equal(byRole(demonstrated,'teacher-shadow').length,0);
    assert.equal(byRole(shadowed,'teacher-demo').length,0);
    assert.deepEqual(demonstrated.events.filter(({role})=>role!=='teacher-demo'),ordinary.events);
    assert.deepEqual(shadowed.events.filter(({role})=>role!=='teacher-shadow'),ordinary.events);
    const melody = byRole(shadowed,'learner');
    const helped = byRole(shadowed,'teacher-shadow');
    assert.equal(helped.length,4);
    assert.deepEqual(helped.map(signature),melody.map(signature));
    assert.ok(helped.every(({gain,pan,voice,atMs})=>gain===.09&&pan===.34&&voice==='coach'&&atMs>=e.body));
    assert.deepEqual(grade(id,shadow),{ ...grade(id,draft), independent:false, passed:false });
    assert.deepEqual(auditionPlan(id,shadow,'solo').events, auditionPlan(id,draft,'solo').events);
    assert.deepEqual(auditionPlan(id,shadow,'clock').events, auditionPlan(id,demo,'clock').events);
    const offPitch = update(id,shadow,{type:'pitch',index:0,value:e.a[0][2]+1});
    const revised = auditionPlan(id,offPitch,'mix');
    assert.equal(revised.events.find(({id})=>id==='shadow-pickup').midi,e.a[0][2]+1);
    assert.equal(revised.events.find(({id})=>id==='pickup').midi,e.a[0][2]+1);
  }
});

test('partial fields are audible only if fully written and never substitute model pitches or a valid grade', () => {
  for (const [id, e] of Object.entries(ORACLE)) {
    const empty = emptyDraft(id);
    assert.ok(Object.values(grade(id,empty)).every((value)=>value===false));
    const partial = update(id,empty,{type:'pitch',index:0,value:e.a[0][2]});
    assert.deepEqual(auditionPlan(id,partial,'solo').events.map(signature),e.fixed);
    assert.equal(grade(id,partial).passed,false);
    const noMode = update(id,write(id,e.a),{type:'mode',value:null});
    assert.equal(grade(id,noMode).complete,false);
    assert.equal(grade(id,noMode).independent,false);
  }
});

test('model APIs reject malformed cases, actions and drafts; a valid edit does not freeze its caller', () => {
  assert.equal(getStudy('constructor'),null);
  assert.equal(emptyDraft('unknown'),null);
  assert.equal(startingDraft('unknown'),null);
  const good = structuredClone(startingDraft('guide'));
  assert.strictEqual(update('guide',good,{type:'pitch',index:2,value:40}),good);
  assert.strictEqual(update('guide',good,{type:'pitch',index:0,value:'43'}),good);
  assert.strictEqual(update('guide',good,{type:'mode',value:'teacher-proof'}),good);
  assert.strictEqual(update('guide',good,{type:'onset',index:0,value:5}),good);
  const edited = update('guide',good,{type:'mode',value:'shadow'});
  assert.ok(Object.isFrozen(edited.events[0]));
  assert.equal(Object.isFrozen(good.events[0]),false);
  good.events[0].pitch=46;
  assert.equal(edited.events[0].pitch,43);
  assert.equal(auditionPlan('guide',edited,'reference'),null);
  for (const invalid of [
    null, {...edited, success:true}, {...edited, mode:'__proto__'},
    { ...edited, events:[{ ...edited.events[0], onset: 12 },edited.events[1]] },
    { ...edited, events:Array(2) },
  ]) {
    assert.equal(grade('guide',invalid),null);
    assert.equal(auditionPlan('guide',invalid),null);
  }
});
