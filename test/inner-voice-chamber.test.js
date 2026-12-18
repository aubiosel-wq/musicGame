import test from 'node:test';
import assert from 'node:assert/strict';
import {STUDY,TRANSFERS,COUNT,valid,placeNote,gradeBoth,compareVoice,playback,newOrder} from '../src/inner-voice-chamber-model.js';

test('each sentence uses different independent onset and duration schedules',()=>{
 for(const phrase of [STUDY,...TRANSFERS]){
  assert.ok(phrase.upper.every(n=>valid(n,'upper')));
  assert.ok(phrase.lower.every(n=>valid(n,'lower')));
  assert.notDeepEqual(phrase.upper.map(n=>n.at),phrase.lower.map(n=>n.at));
  assert.ok(gradeBoth(phrase,{upper:phrase.upper,lower:phrase.lower}).pass);
 }
});

test('note positions only conflict within a voice, not across two strands',()=>{
 const a={at:0,pitch:60,length:3},b={at:1,pitch:53,length:1};
 assert.ok(placeNote([],'upper',a));assert.ok(placeNote([],'lower',b));
 assert.equal(placeNote([a],'upper',{...a,at:1}),null);
 assert.equal(placeNote([],'upper',{...a,at:COUNT-1}),null);
 assert.equal(placeNote([],'lower',{...b,pitch:91}),null);
 assert.equal(placeNote([a],'upper',{...a,length:2})[0].length,2);
});

test('correct high line cannot hide a lower-line missing entrance, wrong pitch, or wrong duration',()=>{
 const a=STUDY,lower=a.lower.slice(1).map(n=>({...n}));
 lower[0].pitch++;lower[1].length=1;
 const r=gradeBoth(a,{upper:a.upper,lower});
 assert.equal(r.upper.pass,true);assert.equal(r.lower.pass,false);assert.equal(r.pass,false);
 assert.equal(r.lower.onsets,3);assert.equal(r.lower.pitches,2);assert.equal(r.lower.lengths,2);
 assert.deepEqual(new Set(r.lower.issues.map(i=>i.code)),new Set(['missing','pitch','length']));
 assert.equal(compareVoice(a.upper,a.upper.map(n=>({...n,at:n.at===0?1:n.at})),'upper').pass,false);
});

test('scored reference cannot be isolated and output plan preserves authored geometry and equal-timbre mode',()=>{
 assert.equal(playback(STUDY,'upper',{scoredReference:true}),null);
 assert.equal(playback(STUDY,'lower',{scoredReference:true}),null);
 const both=playback(TRANSFERS[0],'both',{scoredReference:true});
 assert.equal(both.matchedTimbre,true);
 assert.equal(both.events.filter(n=>n.voice==='upper').length,4);
 assert.equal(both.events.filter(n=>n.voice==='lower').length,4);
 assert.equal(both.duration/both.step,COUNT+2);
 const guide=playback(STUDY,'upper');
 assert.ok(guide.events.every(n=>n.voice==='upper'));
 assert.equal(guide.matchedTimbre,false);
});

test('transfer bank changes key and tempo and never repeats a ticket in the same cycle',()=>{
 const bank=newOrder(()=>.27);
 assert.equal(new Set(bank.map(t=>t.id)).size,TRANSFERS.length);
 assert.equal(new Set(bank.map(t=>t.key)).size,TRANSFERS.length);
 assert.ok(bank.every(t=>t.id!==STUDY.id&&t.bpm!==STUDY.bpm&&t.key!==STUDY.key));
});
