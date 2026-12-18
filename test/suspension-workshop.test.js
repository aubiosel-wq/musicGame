import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,blank,note,pool,grade,take,length,positions} from '../src/suspension-workshop-model.js';
const choices=[[[65,65,64],[71,71,69]],[[67,67,66],[72,72,71]],[[62,62,60],[67,67,65]]];
test('all three distinct cantus cases yield two genuine locally prepared suspensions',()=>{
 assert.deepEqual(CASES.map(c=>c.beats+'/'+c.unit),['4/4','3/4','2/2']);
 assert.deepEqual(CASES.map(c=>c.key),['C','G','F']);
 for(const [i,c] of CASES.entries()){
  assert.notDeepEqual(c.bass,CASES[(i+1)%CASES.length].bass);
  for(const [j,notes] of choices[i].entries()){
   assert.equal(notes.every(n=>pool(c).includes(n)),true);
   const a=grade(c,{notes,tie:true});
   assert.equal(a.pass,true);assert.equal(a.kind,j?'7–6':'4–3');
   assert.equal(grade(c,{notes,tie:false}).pass,false);
  }
 }
 assert.equal(note(CASES[1],66),'F♯4');
 assert.equal(note(CASES[2],58),'B♭3');
});
test('cannot bypass preparation, actual tie, accented dissonance, or downstep independently',()=>{
 const c=CASES[0];
 assert.equal(grade(c,blank()).pass,false);
 assert.equal(grade(c,{notes:[67,65,64],tie:true}).linked,false);
 const unprepared=grade({...c,bass:[60,60]},{notes:[65,65,64],tie:true});
 assert.equal(unprepared.prep,false);assert.equal(unprepared.accent,true);
 assert.equal(grade(c,{notes:[67,67,65],tie:true}).accent,false);
 assert.equal(grade(c,{notes:[74,74,72],tie:true}).accent,false); // 9–8 not accepted here
 assert.equal(grade(c,{notes:[65,65,67],tie:true}).end,false);
 assert.equal(grade(c,{notes:[71,71,67],tie:true}).down,false);
});
test('audio uses one uninterrupted upper event across the accented lower onset, versus explicit reattack',()=>{
 for(const [i,c] of CASES.entries()){
  const draft={notes:choices[i][0],tie:true};
  const [p,d,r]=positions(c),tied=take(c,draft,'tied'),att=take(c,draft,'attack');
  assert.deepEqual(tied,take(c,draft,'draft'));
  assert.deepEqual(take(c,{notes:draft.notes,tie:false},'draft'),att);
  assert.deepEqual(tied.filter(n=>n.voice==='bass'),att.filter(n=>n.voice==='bass'));
  const u=tied.filter(n=>n.voice==='upper');
  assert.deepEqual(u.map(n=>[n.beat,n.until]),[[p,r],[r,length(c)]]);
  assert.deepEqual(att.filter(n=>n.voice==='upper').map(n=>[n.beat,n.until]),[[p,d],[d,r],[r,length(c)]]);
  assert.equal(tied.find(n=>n.beat===c.beats).voice,'bass');
  assert.equal(take(c,{notes:[draft.notes[0],draft.notes[2],draft.notes[2]],tie:true},'draft').filter(n=>n.voice==='upper').length,3);
 }
});
