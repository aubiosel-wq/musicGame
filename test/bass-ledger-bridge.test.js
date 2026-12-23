import assert from 'node:assert/strict';
import test from 'node:test';
import {ALTERATIONS, CASES, POSITIONS, STAFF, evaluateDraft, makeDraft, notation,
  staffPosition, stageCase} from '../src/bass-ledger-bridge-model.js';
import {CASES as HANDOFF} from '../src/bass-octave-desk-model.js';

const rows = [
  [-13,'A',0,21],[-12,'B',0,23],[-11,'C',1,24],[-10,'D',1,26],[-9,'E',1,28],
  [-8,'F',1,29],[-7,'G',1,31],[-6,'A',1,33],[-5,'B',1,35],[-4,'C',2,36],
  [-3,'D',2,38],[-2,'E',2,40],[-1,'F',2,41],[0,'G',2,43],[1,'A',2,45],
  [2,'B',2,47],[3,'C',3,48],[4,'D',3,50],[5,'E',3,52],[6,'F',3,53],
  [7,'G',3,55],[8,'A',3,57],
];

test('M446 one fixed bass clef: all 22 modeled staff positions and their independent pitches', () => {
  assert.deepEqual(STAFF, {bottom:0,top:8,anchor:6,lines:[0,2,4,6,8],min:-13,max:8});
  assert.deepEqual(POSITIONS, rows.map(row => row[0]));
  assert.deepEqual(ALTERATIONS, [-1,0,1]);
  for (const [position, letter, octave, naturalMidi] of rows) {
    const got = staffPosition(position);
    assert.deepEqual([got.position,got.letter,got.octave,got.naturalMidi],
      [position,letter,octave,naturalMidi]);
    assert.equal(got.onLine, Math.abs(position)%2 === 0);
    assert.equal(typeof got.label, 'string');
    assert.doesNotMatch(got.label, /[A-G][0-9]/);
  }
  for (const [line,name] of [[0,'G2'],[2,'B2'],[4,'D3'],[6,'F3'],[8,'A3']]) {
    assert.equal(notation(line,0).name,name);
    assert.equal(staffPosition(line).label,'自下第 '+(line/2+1)+' 线');
  }
});

test('M446 ledger lines only reach each actual note, never extend a space into another line', () => {
  const expected = new Map([
    [-13,[-2,-4,-6,-8,-10,-12]],[-12,[-2,-4,-6,-8,-10,-12]],
    [-11,[-2,-4,-6,-8,-10]],[-10,[-2,-4,-6,-8,-10]],[-9,[-2,-4,-6,-8]],
    [-8,[-2,-4,-6,-8]],[-7,[-2,-4,-6]],[-6,[-2,-4,-6]],[-5,[-2,-4]],
    [-4,[-2,-4]],[-3,[-2]],[-2,[-2]],[-1,[]],
  ]);
  for (const [step] of rows) {
    const point = staffPosition(step);
    assert.deepEqual(point.ledgerLines, expected.get(step)??[]);
    for (const alteration of [-1,0,1]) {
      assert.deepEqual(notation(step,alteration).ledgerLines, point.ledgerLines);
    }
  }
  assert.equal(staffPosition(-1).label,'底线下第一间');
  assert.equal(staffPosition(-4).label,'下第 2 加线');
  assert.equal(staffPosition(-9).label,'下第 4 加线的下一间');
  assert.equal(staffPosition(-11).label,'下第 5 加线的下一间');
});

test('M446 original handoff event identity is reused, but not its performance or seat constraints', () => {
  for (const [id, seat, pIn, nIn, mIn, pOut, nOut, mOut, alteration, floor, noteIndex] of [
    ['guide','bass-c',-4,'C2',36,-11,'C1',24,0,24,0],
    ['transfer','contra',-2,'E♭2',39,-9,'E♭1',27,-1,22,1],
  ]) {
    const stage = stageCase(id);
    assert.equal(stage, CASES[id]);
    assert.deepEqual([stage.seat,stage.floor,stage.offset],[seat,floor,-12]);
    assert.deepEqual([stage.written.position,stage.written.name,stage.written.midi],[pIn,nIn,mIn]);
    assert.deepEqual([stage.target.position,stage.target.name,stage.target.midi],[pOut,nOut,mOut]);
    assert.equal(stage.written.alteration, alteration);
    assert.equal(stage.target.alteration, alteration);
    assert.deepEqual(stage.source,{caseId:id,noteIndex});
    const source = HANDOFF[id].notes[noteIndex];
    assert.deepEqual([source.referenceMidi,source.targetMidi],[mIn,mOut]);
    assert.equal('startFrame' in stage.written,false);
    assert.equal('castFamilies' in stage,false);
  }
});

test('M446 every possible draft: sounding equality, exact pitch spelling, and named lower limit', () => {
  const cases = [['guide',24,-11,0,24],['transfer',27,-9,-1,22]];
  let completeCount = 0;
  for (const [id, targetMidi, targetPosition, targetAlteration, floor] of cases) {
    const passing = [];
    for (const [position,letter,octave,base] of rows) {
      for (const [mark, alteration] of [['♭',-1],['',0],['♯',1]]) {
        const result = evaluateDraft(id,{position,alteration});
        const pitch = base+alteration;
        const spelling = position===targetPosition && alteration===targetAlteration;
        assert.deepEqual([result.complete,result.note.name,result.note.midi,result.pitchOK,result.spellingOK,result.rangeOK,result.pass],
          [true,letter+mark+octave,pitch,pitch===targetMidi,spelling,pitch>=floor,spelling]);
        if (result.pass) passing.push([position,alteration]);
        completeCount++;
      }
    }
    assert.deepEqual(passing,[[targetPosition,targetAlteration]]);
  }
  assert.equal(completeCount,132);
});

test('M446 same-tempered-pitch foils have different lines, letters and/or octave labels', () => {
  const tr = evaluateDraft('transfer',{position:-10,alteration:1});
  assert.deepEqual([tr.note.name,tr.note.midi,tr.note.onLine,tr.note.ledgerLines.length],['D♯1',27,true,5]);
  assert.deepEqual([tr.pitchOK,tr.spellingOK,tr.rangeOK,tr.pass],[true,false,true,false]);
  assert.deepEqual([CASES.transfer.target.name,CASES.transfer.target.midi,CASES.transfer.target.onLine,CASES.transfer.target.ledgerLines.length],
    ['E♭1',27,false,4]);
  const acrossOctaves = evaluateDraft('guide',{position:-12,alteration:1});
  assert.deepEqual([acrossOctaves.note.name,acrossOctaves.note.midi], ['B♯0',24]);
  assert.deepEqual([acrossOctaves.pitchOK,acrossOctaves.spellingOK,acrossOctaves.rangeOK,acrossOctaves.pass],
    [true,false,true,false]);
});

test('M446 lower limit includes its exact boundary but never authorizes pitch/spelling miss', () => {
  assert.equal(evaluateDraft('guide',{position:-11,alteration:0}).rangeOK,true);
  const justBelow = evaluateDraft('guide',{position:-11,alteration:-1});
  assert.deepEqual([justBelow.note.name,justBelow.note.midi,justBelow.rangeOK,justBelow.pass],['C♭1',23,false,false]);
  const otherBoundary = evaluateDraft('transfer',{position:-12,alteration:-1});
  assert.deepEqual([otherBoundary.note.name,otherBoundary.note.midi,otherBoundary.pitchOK,otherBoundary.spellingOK,otherBoundary.rangeOK,otherBoundary.pass],
    ['B♭0',22,false,false,true,false]);
  assert.equal(evaluateDraft('transfer',{position:-13,alteration:0}).rangeOK,false);
});

test('M446 absent and malformed drafts, unsupported kinds and prototype lookups fail closed', () => {
  const result = {complete:false,note:null,pass:false,pitchOK:false,spellingOK:false,rangeOK:false};
  const poisoned = {get position(){assert.fail('Unexpected getter access');}, alteration:0};
  const poisonedAcc = {position:-11,get alteration(){assert.fail('Unexpected getter access');}};
  for (const malformed of [undefined,null,1,'draft',[],{},makeDraft(),{position:-11},{alteration:0},
    {position:-11,alteration:0,third:true},{position:-11,alteration:0,[Symbol('extra')]:true},
    {position:-14,alteration:0},{position:9,alteration:0},{position:'-11',alteration:0},
    {position:-11.5,alteration:0},{position:NaN,alteration:0},{position:-11,alteration:2},
    {position:-11,alteration:'0'},{position:-11,alteration:false},poisoned,poisonedAcc,
    Object.create({position:-11,alteration:0})]) {
    assert.deepEqual(evaluateDraft('guide',malformed),result);
  }
  for (const id of [undefined,null,4,'toString','__proto__','Guide',new String('guide')]) {
    assert.equal(stageCase(id),null);
    assert.deepEqual(evaluateDraft(id,{position:-11,alteration:0}),result);
  }
  for (const invalid of [-14,9,-.5,NaN,Infinity,'0',null,[],{},undefined]) assert.equal(staffPosition(invalid),null);
  assert.equal(notation(-13,2),null);
});

test('M446 no mutable case, target, staff or prior draft identity can rewrite a review', () => {
  const stage = stageCase('guide');
  const draft = makeDraft();
  draft.position=-11;
  draft.alteration=0;
  const receipt=evaluateDraft('guide',draft);
  assert.equal(receipt.pass,true);
  draft.position=-12;
  assert.equal(receipt.note.position,-11);
  assert.equal(evaluateDraft('guide',draft).pass,false);
  assert.deepEqual(makeDraft(),{position:null,alteration:null});
  assert.throws(()=>{receipt.note.name='forged';},TypeError);
  assert.throws(()=>{stage.target.ledgerLines.pop();},TypeError);
  assert.throws(()=>{stage.source.noteIndex=7;},TypeError);
  assert.throws(()=>{STAFF.lines.reverse();},TypeError);
});
