import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUNDS, RULES, SOURCES, scoreSheet, pitchOptions, emptyDraft, grade, auditionPlan } from '../src/florid-counterpoint-loom-model.js';

// Four exact verified original designs, frozen independently of the runtime.
// R = restart at the written segment; T = outgoing tie into the immediately following segment.
const guideA = [[0,2,60],[2,2,67],[4,4,65],[8,2,64],[10,2,67,true],[12,2,67],[14,2,65],[16,2,62],[18,1,57],[19,1,59],[20,2,60],[22,2,59,true],[24,2,59],[26,2,59],[28,4,60]];
const guideB = [[0,4,60],[4,2,57],[6,2,57],[8,1,60],[9,1,64],[10,2,67,true],[12,2,67],[14,1,65],[15,1,64],[16,2,62],[18,2,60,true],[20,2,60],[22,1,59],[23,1,55],[24,2,57],[26,2,59],[28,4,60]];
const transferA = [[0,2,60],[2,2,65],[4,4,64],[8,2,67],[10,1,62],[11,1,64],[12,2,65],[14,2,65,true],[16,2,65],[18,1,64],[19,1,67],[20,2,64],[22,2,60,true],[24,2,60],[26,2,67],[28,4,65]];
const transferB = [[0,4,65],[4,2,64],[6,1,62],[7,1,64],[8,2,67],[10,2,65],[12,1,69],[13,1,67],[14,2,65,true],[16,2,65],[18,2,64,true],[20,2,64],[22,1,65],[23,1,64],[24,2,60],[26,2,67],[28,4,65]];
// New independent authored upper line whose *only* accepted suspension is tick 12 in the F trial.
const transferDifferentMark = [[0,4,65],[4,2,64],[6,1,62],[7,1,64],[8,2,67],[10,2,67,true],[12,2,67],[14,2,65],[16,2,64],[18,1,67],[19,1,65],[20,2,64],[22,2,60],[24,2,64],[26,2,67],[28,4,65]];
const draft = (rows, anchor = null) => ({ notes:rows.map(([at,length,midi,tie = false]) => ({ at,length,midi,tie })),anchor });
const spans = d => d.notes.map(n => [n.at,n.length,n.midi]);
const physical = p => p.events.map(x => [x.at,x.length,x.midi]);
const approx = (a,b) => assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
const byVoice = (round,d,voice,reattackAt = null) => auditionPlan(round,d,{voices:[voice],reattackAt});
const issue = (g,code,at) => g.issues.some(x=>x.code===code&&(at===undefined||x.at===at));

test('primary teaching links and original source whole-note structure with no transfer witness or examples in runtime', () => {
  assert.match(SOURCES.omt,/Fifth-Species_Counterpoint/);
  assert.match(SOURCES.ito,/cmu\.edu.*5thSpecies/);
  assert.match(RULES.join(' '),/不包括八分音/);
  assert.deepEqual(ROUNDS.guide.cantus,[48,50,52,50,53,52,50,48]);
  assert.deepEqual(ROUNDS.transfer.cantus,[53,55,58,57,55,57,52,53]);
  assert.notDeepEqual(ROUNDS.guide.cantus.map(x=>x+5),ROUNDS.transfer.cantus);
  assert.notEqual(ROUNDS.guide.tempo,ROUNDS.transfer.tempo);
  assert.equal(ROUNDS.guide.guideMarker,12); assert.equal(ROUNDS.transfer.guideMarker,null);
  assert.deepEqual(Object.keys(ROUNDS.transfer),['id','kind','key','tonic','tempo','range','cantus','bars','guideMarker']);
  for(const round of Object.values(ROUNDS)) {
    const sheet=scoreSheet(round);
    assert.ok(Object.isFrozen(sheet) && sheet.every(Object.isFrozen));
    assert.deepEqual(sheet.map(x=>x.midi),round.cantus);
    assert.deepEqual(sheet.map(x=>[x.at,x.length]), [[0,4],[4,4],[8,4],[12,4],[16,4],[20,4],[24,4],[28,4]]);
    assert.equal(auditionPlan(round,emptyDraft()).events.length,8);
    assert.deepEqual(byVoice(round,emptyDraft(),'counterpoint').events,[]);
    assert.equal(grade(round,emptyDraft()).pass,false);
  }
  assert.ok(pitchOptions(ROUNDS.transfer).some(x=>x.name==='B♭4'));
  assert.ok(!pitchOptions(ROUNDS.transfer).some(x=>x.name==='B4'));
  assert.throws(()=>scoreSheet({...ROUNDS.guide,cantus:[60]}),RangeError);
});

test('two concrete authored rhythm and pitch alternatives in each key independently work', () => {
  for (const [round,a,b,mark,k] of [[ROUNDS.guide,guideA,guideB,12,'4–3'],[ROUNDS.transfer,transferA,transferB,16,'7–6']]) {
    const compare = rows => rows.map(([at,length])=>[at,length]);
    assert.notDeepEqual(compare(a),compare(b));
    assert.notDeepEqual(a.map(x=>x[2]),b.map(x=>x[2]));
    for (const rows of [a,b]) {
      const d=draft(rows,mark),g=grade(round,d);
      assert.equal(g.pass,true,JSON.stringify(g.issues));
      assert.ok(Object.values(g.checks).every(Boolean));
      assert.deepEqual(g.evidence.suspensions.map(x=>[x.at,x.kind]),[[mark,k]]);
      assert.ok(g.evidence.passing.length>=1);
      assert.ok(g.evidence.syncopations.length>=1);
      assert.deepEqual([...new Set(d.notes.map(x=>x.length))].sort((x,y)=>x-y),[1,2,4]);
      assert.equal(d.notes.at(-1).length,4);
      assert.equal(d.notes.reduce((n,x)=>n+x.length,0),32);
    }
  }
});

test('held-out witness must be chosen and accepts another actual location; no hidden example lock', () => {
  const near=grade(ROUNDS.transfer,draft(transferA));
  assert.equal(near.pass,false);assert.equal(near.checks.prepared,true);assert.equal(near.checks.anchor,false);
  assert.ok(issue(near,'choose-structural-downbeat',null));
  const unfamiliar=draft(transferDifferentMark,12), g=grade(ROUNDS.transfer,unfamiliar);
  assert.equal(g.pass,true,JSON.stringify(g.issues));
  assert.deepEqual(g.evidence.suspensions,[{at:12,prepAt:10,resolveAt:14,kind:'7–6',midi:67,resolveMidi:65}]);
  assert.deepEqual(g.evidence.syncopations,[]);
  const canonical=grade(ROUNDS.transfer,{...unfamiliar,anchor:16});
  assert.equal(canonical.pass,false);assert.deepEqual(canonical.issues,[{check:'anchor',code:'not-that-suspension',at:16}]);
  assert.equal(grade(ROUNDS.guide,draft(guideA)).pass,true); // guided target is explicitly printed
});

test('exact same written pitch and rhythmic starts fail when the prepared sound actually reattacks', () => {
  for(const [round,example,mark,beforeAfter,midi] of [[ROUNDS.guide,guideA,12,[13,14],67],[ROUNDS.transfer,transferA,16,[14,15],65]]) {
    const yes=draft(example,mark), restart=draft(example,mark);
    restart.notes.find(n=>n.at===mark-2).tie=false;
    assert.deepEqual(spans(yes),spans(restart));
    const correct=byVoice(round,yes,'counterpoint');
    const wrong=byVoice(round,restart,'counterpoint');
    assert.deepEqual([correct.events.length,wrong.events.length],beforeAfter);
    assert.deepEqual(physical(wrong),physical(byVoice(round,yes,'counterpoint',mark)));
    assert.ok(physical(correct).some(x=>x[0]===mark-2&&x[1]===4&&x[2]===midi));
    assert.ok(physical(wrong).some(x=>x[0]===mark&&x[1]===2&&x[2]===midi));
    assert.equal(correct.events.some(x=>x.at===mark),false);
    assert.equal(grade(round,yes).pass,true);
    const evaluated=grade(round,restart);
    assert.equal(evaluated.pass,false);
    assert.equal(evaluated.checks.notation,true);
    assert.equal(evaluated.checks.coverage,true);
    assert.equal(evaluated.checks.prepared,false); assert.equal(evaluated.checks.structure,false);
    assert.equal(evaluated.checks.cadence,true); assert.equal(evaluated.checks.mix,true);
    assert.ok(issue(evaluated,'unprepared-accented-dissonance',mark));
  }
});

test('pure consonant syncopation remains optional and never earns the separate evidence point', () => {
  for(const [round,line,yesAt] of [[ROUNDS.guide,guideA,12],[ROUNDS.transfer,transferA,16]]) {
    const original=draft(line,yesAt),wrong=draft(line,24),g=grade(round,wrong);
    assert.equal(g.pass,false);
    assert.equal(g.checks.prepared,true);
    assert.equal(g.checks.anchor,false);
    assert.deepEqual(g.issues.map(x=>x.check),['anchor']);
    assert.deepEqual(g.evidence.syncopations.map(x=>x.at),[24]);
    assert.deepEqual(g.evidence.suspensions.map(x=>x.at),[yesAt]);
    assert.deepEqual(auditionPlan(round,original),auditionPlan(round,wrong));
  }
  const untied=draft(transferB,16); untied.notes.find(n=>n.at===18).tie=false;
  const g=grade(ROUNDS.transfer,untied);
  assert.equal(g.pass,true);assert.deepEqual(g.evidence.syncopations,[]);
  assert.deepEqual(g.evidence.suspensions.map(x=>x.at),[16]);
});

test('explicit per-bar notation rejects implicit cross-bar glyph, odd half placement and overlap without fake proof or sound', () => {
  const scenarios=[
    [['note-window',10],d=>d.notes.find(n=>n.at===10).length=4],
    [['duration-off-grid',9],d=>d.notes.find(n=>n.at===8).at=9],
    [['overlap',8],d=>d.notes.splice(3,0,{at:8,length:1,midi:65,tie:false})],
  ];
  for(const [[code,at],change] of scenarios) {
    const d=draft(guideA,12); change(d);
    const g=grade(ROUNDS.guide,d);
    assert.equal(g.pass,false);assert.equal(g.checks.notation,false);assert.equal(g.checks.cadence,null);
    assert.ok(issue(g,code,at));assert.deepEqual(g.evidence.suspensions,[]);
    assert.deepEqual(byVoice(ROUNDS.guide,d,'counterpoint').events,[]);
    assert.deepEqual(auditionPlan(ROUNDS.guide,d).events,byVoice(ROUNDS.guide,emptyDraft(),'cantus').events);
  }
});

test('wrong-pitch, absent or outgoing last-bar tie cannot manufacture a sounding hold', () => {
  const malformed=draft(transferA,16);
  malformed.notes.find(n=>n.at===16).midi=67;
  const graded=grade(ROUNDS.transfer,malformed);
  assert.ok(issue(graded,'tie-destination',14));assert.equal(graded.checks.notation,false);
  assert.deepEqual(graded.evidence.suspensions,[]);
  const upper=byVoice(ROUNDS.transfer,malformed,'counterpoint');
  assert.deepEqual(physical(upper).filter(x=>x[0]===14||x[0]===16),[[14,2,65],[16,2,67]]);
  const gap=draft(transferA,16); gap.notes=gap.notes.filter(n=>n.at!==16);
  const missing=grade(ROUNDS.transfer,gap);
  assert.ok(issue(missing,'tie-destination',14));assert.ok(issue(missing,'empty-span',16));
  assert.equal(byVoice(ROUNDS.transfer,gap,'counterpoint').events.some(x=>x.at<18&&x.at+x.length>16),false);
  const late=draft(transferA,16);late.notes.at(-1).tie=true;
  assert.ok(issue(grade(ROUNDS.transfer,late),'tie-destination',28));
});

test('mixed durations and contrary closure are assessed independently of a correctly prepared local suspension', () => {
  const dry=draft(transferA,16);
  const pos=dry.notes.findIndex(n=>n.at===4); const whole=dry.notes[pos];
  dry.notes.splice(pos,1,{...whole,length:2},{...whole,at:6,length:2});
  const mixFail=grade(ROUNDS.transfer,dry);
  assert.equal(mixFail.checks.prepared,true);assert.equal(mixFail.checks.anchor,true);
  assert.equal(mixFail.checks.cadence,true);assert.equal(mixFail.checks.mix,false);
  assert.ok(issue(mixFail,'interior-whole-needed'));
  const cadence=draft(transferA,16);cadence.notes.find(n=>n.at===26).midi=64;
  const cadenceFail=grade(ROUNDS.transfer,cadence);
  assert.equal(cadenceFail.checks.prepared,true);assert.equal(cadenceFail.checks.mix,true);
  assert.equal(cadenceFail.checks.cadence,false);assert.ok(issue(cadenceFail,'ending-contrary-step',28));
});

test('A/B preview only articulates a real existing held onset; solo equals stem in the real mix', () => {
  for(const [round,line,anchor,midi] of [[ROUNDS.guide,guideA,12,67],[ROUNDS.transfer,transferA,16,65]]) {
    const d=draft(line,anchor),both=auditionPlan(round,d),aa=byVoice(round,d,'counterpoint');
    const bb=byVoice(round,d,'counterpoint',anchor),ctl=byVoice(round,d,'counterpoint',anchor+1);
    const cf=byVoice(round,d,'cantus');
    assert.deepEqual(aa,ctl);
    assert.deepEqual(both.events.filter(x=>x.voice==='cantus'),cf.events);
    assert.deepEqual(both.events.filter(x=>x.voice==='counterpoint'),aa.events);
    assert.deepEqual(byVoice(round,d,'cantus',anchor),cf);
    approx(both.seconds,32*60/round.tempo);
    const tied=aa.events.find(x=>x.at===anchor-2);
    approx(tied.hz,440*2**((midi-69)/12));
    approx(tied.start,(anchor-2)*60/round.tempo);approx(tied.end,(anchor+2)*60/round.tempo);
    const changedA=aa.events.filter(x=>x.at!==anchor-2);
    const changedB=bb.events.filter(x=>x.at!==anchor-2&&x.at!==anchor);
    assert.deepEqual(changedA,changedB);
    assert.equal(bb.events.find(x=>x.at===anchor).midi,midi);
    for(const solo of [aa,bb,cf]) {
      for(let i=0;i<solo.events.length;i++) {
        const x=solo.events[i];
        assert.ok(x.end>x.start && x.kind==='tone' && Number.isFinite(x.hz));
        approx(x.end, solo.events[i+1]?.start??solo.seconds);
      }
    }
  }
});

test('nonkey and malformed entries cannot render concealed examples or overruns', () => {
  const d=draft([[1,1,65],[2,1,71],[3,1,NaN]],16);
  const p=byVoice(ROUNDS.transfer,d,'counterpoint');
  assert.deepEqual(physical(p),[[1,1,65]]);
  const result=grade(ROUNDS.transfer,d);
  assert.equal(result.checks.pitches,false);assert.equal(result.checks.coverage,false);
  assert.ok(issue(result,'outside-key-or-range',2));assert.ok(issue(result,'outside-key-or-range',3));
  const beyond=draft([[31,2,65]],16);
  assert.ok(issue(grade(ROUNDS.transfer,beyond),'note-window',31));
  assert.equal(byVoice(ROUNDS.transfer,beyond,'counterpoint').events.length,0);
  assert.throws(()=>auditionPlan(ROUNDS.guide,d,{voices:['expected-answer']}),RangeError);
});
