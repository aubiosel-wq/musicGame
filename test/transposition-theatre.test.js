import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PART_IDS,COACH,TRANSFERS,LOW,HIGH,TOTAL,parsePitch,pitchName,sounding,written,
  putNote,correctPart,gradeScore,audioScore,guidance,
} from '../src/transposition-theatre-model.js';

const clean=(work)=>Object.fromEntries(PART_IDS.map((part)=>[part,correctPart(work,part)]));

test('clarinet and horn sound a major second and perfect fifth below treble written pitch', () => {
  assert.equal(sounding('clarinet',60),58);
  assert.equal(sounding('horn',60),53);
  for(const part of PART_IDS)for(let note=LOW;note<=HIGH;note++) {
    assert.equal(written(part,sounding(part,note)),note);
  }
});

test('enharmonic alternatives are explicitly accepted for sounding pitch, not for notation grading', () => {
  const sharp=parsePitch('F#4'),flat=parsePitch('G♭4');
  assert.equal(sharp.pitch,flat.pitch);
  assert.notEqual(sharp.spelling,flat.spelling);
  assert.equal(parsePitch('B#3').pitch,60);
  const response=clean(COACH);
  response.clarinet[1]={...response.clarinet[1],...flat};
  assert.equal(gradeScore(COACH,response).passed,true);
  assert.equal(parsePitch('F3'),null);
});

test('independent original keys and registers produce valid, nonoverlapping written parts', () => {
  assert.equal(new Set(TRANSFERS.map((x)=>x.key)).size,3);
  assert.ok(Math.max(...TRANSFERS[1].parts.clarinet.map((e)=>e.pitch))>Math.max(...COACH.parts.clarinet.map((e)=>e.pitch)));
  for(const work of [COACH,...TRANSFERS])for(const part of PART_IDS){
    let notes=[];
    for(const row of correctPart(work,part)){
      const result=putNote(notes,row);
      assert.equal(result.error,'');
      notes=result.notes;
    }
    assert.deepEqual(notes.map(({spelling,...event})=>event),correctPart(work,part));
  }
});

test('placement preserves independent onsets and prevents overlap or a third measure', () => {
  let notes=putNote([],{at:0,pitch:66,spelling:'Gb4',length:3}).notes;
  assert.equal(notes[0].spelling,'G♭4');
  assert.match(putNote(notes,{at:2,pitch:67,length:1}).error,/重叠/);
  assert.match(putNote(notes,{at:15,pitch:67,length:2}).error,/跨出/);
  assert.match(putNote(notes,{at:0,pitch:66,spelling:'D4',length:3}).error,/音高/);
  notes=putNote(notes,{at:3,pitch:67,length:2}).notes;
  assert.equal(notes.length,2);
});

test('grading separates pitch, onset, duration and extraneous notes per instrument', () => {
  const response=clean(COACH);
  response.clarinet[0].pitch++;
  response.clarinet[1].length--;
  response.horn[0].at++;
  const {parts,passed}=gradeScore(COACH,response);
  assert.equal(passed,false);
  assert.equal(parts.clarinet.pitch,parts.clarinet.total-1);
  assert.equal(parts.clarinet.rhythm,parts.clarinet.total-1);
  assert.equal(parts.clarinet.onset,parts.clarinet.total);
  assert.equal(parts.horn.onset,parts.horn.total-1);
  assert.equal(parts.horn.extra,1);
});

test('preview sends sounding note frequencies with unchanged rhythmic times; either solo is available', () => {
  for(const work of [COACH,...TRANSFERS]){
    const response=clean(work);
    const reference=audioScore(work);
    assert.deepEqual(audioScore(work,response),reference);
    assert.equal(reference.pulse,TOTAL/16*30/work.bpm);
    for(const part of PART_IDS){
      assert.ok(audioScore(work,response,part).events.every((e)=>e.part===part));
      assert.equal(audioScore(work,response,part).duration,reference.duration);
    }
  }
});

test('transfer never gives written answers before submission; guided answers are explicit', () => {
  for(const work of TRANSFERS)for(const part of PART_IDS){
    assert.deepEqual(guidance(work,part,{coached:false,shown:true,submitted:false}),[]);
    assert.equal(guidance(work,part,{coached:false,shown:false,submitted:true}).length,work.parts[part].length);
  }
  assert.equal(guidance(COACH,'horn',{coached:true,shown:true,submitted:false})[0].pitch,55);
  assert.equal(pitchName(66),'F♯4');
});
