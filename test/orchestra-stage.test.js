import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIEFS, dbGain, gradeStage, effectiveDb, setupFor, shifted, pitchHz } from '../src/orchestra-stage-model.js';
const transfer=[{seat:0,row:2,level:-14,shift:-12},{seat:2,row:0,level:-7,shift:0},
  {seat:3,row:1,level:-15,shift:0},{seat:1,row:2,level:-13,shift:0}];
const copy=(setup)=>setup.map((s)=>({...s}));
const concerns=(brief,setup)=>gradeStage(brief,setup).checks.filter(({pass})=>!pass).map(({id})=>id);
test('guided arrangement accepts more than one seat, row and fader choice',()=>{
  const p=BRIEFS.guided, alt=copy(p.example);
  alt[0].seat=2;alt[0].level=-7;alt[3].seat=1;
  assert.equal(gradeStage(p,p.example).passed,true);
  assert.equal(gradeStage(p,alt).passed,true);
  assert.equal(gradeStage(p,p.initial).passed,false);
});
test('transfer changes music, lead and a labeled back row constraint without hard-coded voicings',()=>{
  const p=BRIEFS.transfer, alt=copy(transfer);
  assert.notEqual(p.lead,BRIEFS.guided.lead);
  assert.equal(gradeStage(p,transfer).passed,true);
  alt[1].seat=1;alt[3].seat=2;alt[3].level=-12;
  assert.equal(gradeStage(p,alt).passed,true);
  alt[3].row=1;
  assert.ok(concerns(p,alt).includes('rear'));
});
test('jumbling register or piling up players on one seat each triggers its rubric',()=>{
  const p=BRIEFS.guided, alt=copy(p.example);
  alt[0].shift=-12;alt[2].shift=-12;
  alt[2].seat=alt[1].seat;alt[2].row=alt[1].row;
  alt[3].shift=12;alt[3].level=-24;
  assert.ok(['ranges','chairs','register','support'].every((rule)=>concerns(p,alt).includes(rule)));
});
test('seat attenuation, pitch offsets and decibels map to musical/sound parameters',()=>{
  assert.equal(effectiveDb({level:-12,row:2}),-16);
  assert.equal(shifted(BRIEFS.guided,0,12)[0],79);
  assert.equal(pitchHz(69),440);
  assert.ok(Math.abs(dbGain(-6)-.5012)<.001);
});
