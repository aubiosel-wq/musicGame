import test from'node:test';import assert from'node:assert/strict';
import{VOICES,PARTS,SCORES,BEATS,KEYS,partForPitch,midiNote,stemPlan,gradeTake}from'../src/keyboard-voicelab-model.js';
const correct=s=>stemPlan(s).events.map(e=>({pitch:e.pitch,down:e.at,up:e.at+e.len}));
test('proper four-quarter bars and explicit rests account for every beat in each of three voices',()=>{
 for(const {voices}of Object.values(SCORES))for(const p of PARTS){
  const notes=voices[p];assert.equal(notes[0].at,0);assert.ok(notes.some(e=>e.len===.5||p!=='inner'));
  for(const [i,e]of notes.entries()){
   assert.equal(e.at+e.len,notes[i+1]?.at??BEATS);
   assert.ok([.5,1,2].includes(e.len));
   assert.ok(Math.floor((e.at+e.len-.01)/4)===Math.floor(e.at/4));
   if(e.pitch!==null)assert.equal(partForPitch(e.pitch),p);
  }
 }
});
test('held-out differs in notation for every voice, overall tempo, and overlapping sustained notes',()=>{
 assert.notEqual(SCORES.guide.bpm,SCORES.transfer.bpm);
 for(const p of PARTS){assert.notDeepEqual(SCORES.guide.voices[p],SCORES.transfer.voices[p]);assert.ok(VOICES[p].keys.length<=3);}
 for(const s of Object.values(SCORES)){
  assert.ok(s.voices.high.some(h=>h.len===2&&s.voices.inner.some(i=>i.pitch!==null&&i.at>h.at&&i.at<h.at+h.len)));
  assert.ok(s.voices.bass.some(e=>!e.pitch));assert.equal(gradeTake(s,correct(s)).pass,true);
 }
 assert.equal(gradeTake(SCORES.transfer,correct(SCORES.guide)).pass,false);
});
test('all correct onsets cannot rescue simultaneous short, long and unreleased holds',()=>{
 const s=SCORES.transfer,x=correct(s),h=x.findIndex(e=>e.pitch===62),i=x.findIndex(e=>e.pitch===55),b=x.findIndex(e=>e.pitch===43);
 x[h].up=x[h].down+.3;x[i].up+=.35;x[b].up=null;
 const r=gradeTake(s,x);assert.equal(r.pass,false);assert.ok(PARTS.every(p=>r.parts[p].onset===r.parts[p].expected));
 assert.equal(r.parts.high.short,1);assert.equal(r.parts.inner.long,1);assert.equal(r.parts.bass.unreleased,1);
});
test('early or late onsets can preserve duration; wrong and repeated notes cannot mask a missing pitch',()=>{
 const s=SCORES.guide,x=correct(s),high=x.find(n=>n.pitch===64),inner=x.find(n=>n.pitch===52);
 high.down+=.22;high.up+=.22;inner.pitch=53;x.push({...x.find(n=>n.pitch===43)});
 const r=gradeTake(s,x);
 assert.equal(r.parts.high.held,r.parts.high.expected);assert.equal(r.parts.high.onset,r.parts.high.expected-1);
 assert.equal(r.parts.inner.omitted,1);assert.equal(r.parts.inner.extra,1);assert.equal(r.parts.bass.extra,1);assert.equal(r.pass,false);
});
test('Web MIDI accepts only note on/off, including zero-velocity release, and leaves pedal, SysEx and out-of-range untouched',()=>{
 assert.deepEqual(midiNote(Uint8Array.of(0x95,52,90)),{kind:'down',channel:5,pitch:52,voice:'inner'});
 assert.deepEqual(midiNote([0x95,52,0]),{kind:'up',channel:5,pitch:52,voice:'inner'});
 assert.deepEqual(midiNote([0x80,64,90]),{kind:'up',channel:0,pitch:64,voice:'high'});
 for(const b of [[0xb0,64,127],[0xf0,52,0xf7],[0x90,21,127],[0x95,52],[0x95,52,128],[0x90,52,1,0],[0x90,52,-1]])assert.equal(midiNote(b),null);
 assert.deepEqual(Object.keys(KEYS),['a','s','d','f','j','k','l']);
});
test('audio stem timing preserves both score duration and absolute notated hold',()=>{
 const s=SCORES.guide,a=stemPlan(s),p=stemPlan(s,'high');assert.equal(a.seconds,p.seconds);assert.deepEqual(a.events.filter(e=>e.voice==='high'),p.events);
 assert.equal(p.events[0].seconds,0);assert.equal(p.events[0].duration,120/s.bpm);
 assert.ok(a.events.length>p.events.length);assert.ok(p.events.every(e=>e.pitch!==null));
});
