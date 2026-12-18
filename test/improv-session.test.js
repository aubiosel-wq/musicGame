import test from 'node:test';
import assert from 'node:assert/strict';
import {LOW,HIGH,FROM,END,COACH,TRANSFERS,parseNote,noteName,insert,motif,evaluateResponse,exampleResponse,musicPlan} from '../src/improv-session-model.js';

test('written response is real monophonic pitch/onset/duration editing with rests',()=>{
  const a={at:8,pitch:60,length:2}, b={at:12,pitch:66,length:3};
  let notes=insert([],a).notes;
  notes=insert(notes,b).notes;
  assert.deepEqual(notes,[a,b]);
  assert.match(insert(notes,{at:14,pitch:60,length:2}).error,/叠音/);
  assert.match(insert(notes,{at:7,pitch:60,length:1}).error,/回应段/);
  assert.match(insert(notes,{at:23,pitch:60,length:2}).error,/超出/);
  assert.equal(parseNote('G♭4'),66);
  for(let i=LOW;i<=HIGH;i++)assert.equal(parseNote(noteName(i)),i);
});

test('every piece has at least two distinct valid response lanes without one fixed melody',()=>{
  for(const piece of [COACH,...TRANSFERS]) {
    const lead=exampleResponse(piece), seventh=exampleResponse(piece,'seventh');
    assert.notDeepEqual(lead,seventh);
    for(const proposed of [lead,seventh]){
      let accepted=[];
      for(const n of proposed){const result=insert(accepted,n);assert.equal(result.error,'');accepted=result.notes;}
      assert.equal(evaluateResponse(piece,accepted).passed,true);
    }
    assert.equal(evaluateResponse(piece,lead).resolve,'leading');
    assert.equal(evaluateResponse(piece,seventh).resolve,'seventh');
  }
  const alternate=exampleResponse(COACH).map((n,i)=>i<3?{...n,pitch:n.pitch+2}:n);
  assert.equal(evaluateResponse(COACH,alternate).passed,true);
});

test('rubric isolates changed motif, late entry and incorrect harmonic resolution',()=>{
  const a=exampleResponse(COACH);
  const offMotif=a.map((n,i)=>i===1?{...n,at:10}:n);
  assert.equal(evaluateResponse(COACH,offMotif).rhythm,false);
  const late=a.map((n,i)=>i===4?{...n,at:17}:n);
  assert.equal(evaluateResponse(COACH,late).onTime,false);
  const badResolution=a.map((n,i)=>i===4?{...n,pitch:n.pitch+12}:n);
  assert.equal(evaluateResponse(COACH,badResolution).resolve,'');
  assert.equal(evaluateResponse(COACH,badResolution).passed,false);
  assert.equal(evaluateResponse(COACH,[]).passed,false);
});

test('transfer keys and original call onset motives are distinct',()=>{
  const all=[COACH,...TRANSFERS];
  assert.equal(new Set(all.map(({key})=>key)).size,4);
  assert.equal(new Set(all.map((piece)=>motif(piece).join('+'))).size,4);
  assert.equal(TRANSFERS.some((piece)=>piece.chords.join()===COACH.chords.join()),false);
});

test('backing is plain even eighths and soloplay is the actual written response',()=>{
  const piece=TRANSFERS[0],response=exampleResponse(piece,'seventh');
  const backing=musicPlan(piece,response,'backing'),call=musicPlan(piece,response,'call');
  const join=musicPlan(piece,response,'join'),solo=musicPlan(piece,response,'solo');
  assert.ok(backing.events.every((event)=>event.seat!=='lead'&&event.seat!=='call'));
  assert.equal(backing.events.filter(({seat})=>seat==='hat').length,END);
  assert.deepEqual(backing.events.filter(({seat})=>seat==='hat').map(({when})=>when),Array.from({length:END},(_,i)=>i*backing.step));
  assert.equal(call.events.filter(({seat})=>seat==='call').length,piece.call.length);
  assert.equal(join.events.filter(({seat})=>seat==='lead').length,response.length);
  assert.equal(solo.events.length,response.length);
  assert.ok(solo.events.every(({seat,pitch,at,length},i)=>seat==='lead'&&pitch===response[i].pitch&&at===response[i].at-FROM&&length===response[i].length));
  assert.equal(backing.duration,call.duration);
  assert.equal(call.duration,join.duration);
});

test('shifted whole motif keeps internal intervals and cadence but fails the specified downbeat entrance',()=>{
  for(const piece of [COACH,...TRANSFERS]){
    const honest=exampleResponse(piece),shifted=honest.map((n,i)=>i<3?{...n,at:n.at+1}:n);
    const result=evaluateResponse(piece,shifted);
    assert.equal(result.rhythm,true);assert.equal(result.cadenceOnTime,true);assert.equal(result.motifEntry,false);
    assert.equal(result.onTime,false);assert.equal(result.passed,false);
  }
});
