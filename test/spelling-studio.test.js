import test from 'node:test';
import assert from 'node:assert/strict';
import {TRIALS,PARTS,KEYS,diatonic,midi,spell,transpose,solution,assess,signature,marksFor,toWrittenInput,audioTake} from '../src/spelling-studio-model.js';
import {printScore} from '../src/spelling-studio-notation.js';
const n=(letter,alt,octave)=>({letter,alt,octave});
test('each written key and note obeys diatonic direction plus chromatic distance, including register crossing',()=>{
  for(const t of TRIALS){
    const part=PARTS[t.part],src=KEYS[t.concert],letter=src.tonic[0],alt=src.table[letter];
    const ton=transpose(n(letter,alt,4),t.part);
    assert.equal(spell(ton).slice(0,-1),KEYS[t.written].tonic);
    for(const [i,p] of solution(t).entries()){
      const x=t.notes[i].pitch;
      assert.equal(diatonic(p)-diatonic(x),part.steps);
      assert.equal(midi(p)-midi(x),part.semitones);
    }
    assert.ok(assess(t,solution(t),t.written).passed);
  }
  assert.equal(spell(solution(TRIALS[0])[4]),'C♯5');
  assert.equal(spell(solution(TRIALS[2])[3]),'D♭5');
  assert.equal(spell(solution(TRIALS[3])[1]),'F𝄪4');
  assert.equal(spell(solution(TRIALS[3])[3]),'B♯4');
});
test('enharmonic playback is exactly equal while spelling accuracy differs, including octave boundary and double accidentals',()=>{
  const coach=TRIALS[0],winner=solution(coach),alt=solution(coach);
  alt[1]=n('G',-1,4);
  assert.equal(midi(winner[1]),midi(alt[1]));
  assert.deepEqual(audioTake(coach,alt),audioTake(coach,winner));
  assert.deepEqual(audioTake(coach,alt),audioTake(coach));
  assert.equal(assess(coach,alt,coach.written).sound,6);
  assert.equal(assess(coach,alt,coach.written).spelling,5);
  const hard=TRIALS[3],hardEdit=solution(hard);
  hardEdit[1]=n('G',0,4);hardEdit[3]=n('C',0,5);
  assert.deepEqual(audioTake(hard,hardEdit),audioTake(hard));
  assert.equal(assess(hard,hardEdit,hard.written).spelling,4);
});
test('enharmonically equivalent but differently named key cannot validate a correct note row',()=>{
  const t=TRIALS[3],written=solution(t);
  assert.equal(KEYS.Cs.sign,7);assert.equal(KEYS.Db.sign,-5);
  const wrong=assess(t,written,'Db');
  assert.equal(wrong.sound,6);assert.equal(wrong.spelling,6);
  assert.equal(wrong.keyCorrect,false);assert.equal(wrong.passed,false);
});
test('within a bar accidentals carry only on the same letter/octave, reset at barlines and restore the key',()=>{
  const f=TRIALS[1], row=f.notes.map((e,i)=>({...e,pitch:solution(f)[i]}));
  assert.deepEqual(marksFor(row,'Bb'),[null,'♮','♭',null,null,null]);
  const events=[
    {at:0,pitch:n('F',2,4)}, {at:.5,pitch:n('F',2,4)}, {at:1,pitch:n('F',1,5)},
    {at:1.5,pitch:n('F',1,4)}, {at:2,pitch:n('F',2,4)}, {at:4,pitch:n('F',1,4)},
  ];
  assert.deepEqual(marksFor(events,'Cs'),['𝄪',null,null,'♯','𝄪',null]);
  assert.equal(signature('Cs').length,7);
  assert.deepEqual(toWrittenInput('B',4,'key','Bb'),n('B',-1,4));
  assert.deepEqual(toWrittenInput('B',4,'0','Bb'),n('B',0,4));
  assert.equal(toWrittenInput('A',3,'key','C'),null);
});
test('score prints true staff changes, natural signs and structural blank events, independent of MIDI equality',()=>{
  const t=TRIALS[0],p=solution(t),q=solution(t);q[1]=n('G',-1,4);
  const records=rows=>t.notes.map((v,i)=>({...v,pitch:rows[i]}));
  const a=printScore(records(p),'D'),b=printScore(records(q),'D');
  assert.match(a,/title>F♯4/);assert.match(b,/title>G♭4/);
  assert.match(a,/class="ss-svg-acc"[^>]+>♮/);
  assert.ok(a.includes('cy="81"')&&b.includes('cy="76"'));
  assert.match(printScore(records([]),'D'),/ss-svg-blank/);
  assert.ok(!a.includes('NaN'));
});
