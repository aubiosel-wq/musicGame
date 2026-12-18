import test from 'node:test';
import assert from 'node:assert/strict';
import {
 DEMO,PRACTICE,PROBLEMS,STEPS,BPM,MIN,MAX,note,validNote,putNote,phraseIssues,relation,
 transformPhrase,assessTransformation,transferOrder,playbackPlan,midiScore,
} from '../src/motif-studio-model.js';
import { encodeMidi } from '../src/score-export.js';

test('authoring validates non-overlapping notes, preserves rest gaps, and rejects bar overflow',()=>{
 const source=[note(60,0,2),note(64,3),note(67,5,2)];
 assert.deepEqual(phraseIssues(source),[]);
 assert.ok(phraseIssues([note(60,0),note(60,2),note(60,4)]).includes('shape'));
 assert.ok(phraseIssues([note(60,0,2),note(62,1),note(64,2)]).includes('bounds'));
 assert.equal(putNote(source,note(63,1)),null);
 assert.equal(putNote(source,note(63,7,2)),null);
 assert.deepEqual(putNote(source,note(66,3,2)),[note(60,0,2),note(66,3,2),note(67,5,2)]);
 assert.equal(validNote(note(MAX+1,1)),false);
 assert.equal(validNote(note(MIN,7)),true);
});

test('same rubric accepts multiple original authored motifs and detects pitch versus duration failures separately',()=>{
 const other=[note(55,0,2),note(63,4),note(58,6)];
 for(const source of [DEMO,other]){
  const answer=transformPhrase(source,PRACTICE);
  assert.equal(assessTransformation(source,answer,PRACTICE).pass,true);
  assert.ok(assessTransformation(source,answer.map((n,i)=>({...n,pitch:n.pitch+(i?0:12)})),PRACTICE).issues.some(i=>i.code==='pitch'));
  const changed=[...answer];changed[0]={...changed[0],length:changed[0].length===1?2:1};
  assert.ok(assessTransformation(source,changed,PRACTICE).issues.some(i=>i.code==='duration'));
  assert.equal(assessTransformation(source,answer.filter((_,i)=>i>0),PRACTICE).rhythmOK,false);
 }
});

test('pitch inversion is an involution, reverses pitch direction, and never reverses time or octave-wraps',()=>{
 const spec=PROBLEMS.find(p=>p.rule.kind==='I');
 const a=spec.notes,b=transformPhrase(a,spec.rule);
 assert.deepEqual(b.map(n=>n.at),a.map(n=>n.at));
 assert.deepEqual(b.map(n=>n.length),a.map(n=>n.length));
 for(let i=0;i<a.length;i++)assert.equal(a[i].pitch+b[i].pitch,2*spec.rule.value);
 assert.deepEqual(transformPhrase(b,spec.rule),a);
 assert.equal(assessTransformation(a,b,spec.rule).pass,true);
 const wrong=b.map((n,i)=>({...n,pitch:i===0?n.pitch+12:n.pitch}));
 assert.equal(assessTransformation(a,wrong,spec.rule).pass,false);
});

test('creative report distinguishes rhythm, contour and repetition without a pass grade',()=>{
 const shifted=transformPhrase(DEMO,PRACTICE), differently=[note(70,1),note(68,3),note(65,7)];
 assert.deepEqual(relation(DEMO,shifted),{rhythmSame:true,intervalSame:true,directionSame:true,identical:false});
 assert.equal(relation(DEMO,DEMO).identical,true);
 assert.deepEqual(relation(DEMO,differently),{rhythmSame:false,intervalSame:false,directionSame:false,identical:false});
});

test('all held-out motifs are valid, varied and solvable in range',()=>{
 assert.equal(new Set(transferOrder(()=>.3).map(p=>p.id)).size,PROBLEMS.length);
 assert.equal(new Set(PROBLEMS.map(p=>p.rule.kind)).size,2);
 for(const spec of PROBLEMS){
  assert.notDeepEqual(spec.notes,DEMO);
  assert.deepEqual(phraseIssues(spec.notes),[]);
  assert.equal(assessTransformation(spec.notes,transformPhrase(spec.notes,spec.rule),spec.rule).pass,true);
 }
});

test('playback and MIDI preserve measured bar boundaries and duration without filling rests',async()=>{
 const a=[note(60,1,2),note(62,4),note(68,7)],b=[note(64,0,2),note(70,4),note(72,6)];
 const plan=playbackPlan([a,b]);assert.equal(plan.events[3].at,STEPS);assert.equal(plan.duration,16*30/BPM);
 const score=midiScore([a,b]);assert.equal(score.ticks,32);assert.deepEqual(score.measures[0].events[0],{part:0,start:2,length:4,midi:60});
 const bytes=Buffer.from(await encodeMidi(score,'Motif QA',BPM).arrayBuffer());
 assert.equal(bytes.subarray(0,4).toString(),'MThd');
 assert.equal(bytes.readUInt16BE(10),4);
 assert.ok(bytes.includes(Buffer.from([0x90,60,92])));
 assert.ok(bytes.includes(Buffer.from([0x80,60,0])));
});
