import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECES, initials, example, plan, assess, beatText } from '../src/phrase-gallery-model.js';
import { scoreMarkup } from '../src/phrase-gallery-notation.js';
const {guide,transfer}=PIECES;
const held=(variant=0)=>transfer.phrases.map((p,i)=>({entry:i===1?variant:0,release:variant?-1:0,peak:p.peaks[variant],level:variant?2:1}));
test('notation includes three actual two-bar phrases, fixed written note starts and differing score, key and meter',()=>{
  assert.deepEqual([guide.meter,transfer.meter],[4,3]);assert.deepEqual([guide.ticks,transfer.ticks],[48,36]);
  assert.notDeepEqual(guide.score,transfer.score);
  assert.equal(guide.phrases.length,3);assert.equal(transfer.phrases.length,3);
  assert.match(scoreMarkup(transfer,0),/♭/);assert.match(scoreMarkup(guide,2),/pg-dyn/);
  assert.equal(beatText(25,transfer),'5 小节 1 拍后半');
  for(const piece of [guide,transfer])assert.ok(piece.phrases.every(p=>p.reply[0]>=piece.score[p.last].at+piece.score[p.last].dur));
});
test('guided and independently solved held-out scores each have two audibly distinct valid approaches',()=>{
  for(const [piece,a,b] of [[guide,example(guide,'clear'),example(guide,'flow')],[transfer,held(),held(1)]]){
    assert.equal(assess(piece,a).pass,true);assert.equal(assess(piece,b).pass,true);
    assert.notDeepEqual(plan(piece,a).line,plan(piece,b).line);
    assert.deepEqual(plan(piece,a).backing,plan(piece,b).backing);
  }
  assert.equal(example(transfer,'clear'),null);
});
test('separately rejects flat phrasing, late note obscuring reply, wrong entrance and truncation',()=>{
  const rejects=(draft,key)=>assert.equal(assess(transfer,draft).rules.find(k=>k.id===key).pass,false);
  rejects(initials(transfer),'shape');
  const late=held();late[0].release=1;rejects(late,'reply');rejects(late,'release');
  const early=held();early[2].entry=-1;rejects(early,'entry');rejects(early,'reply');
  const truncate=held();truncate[1].release=-2;rejects(truncate,'release');
  const wrongPeak=held();wrongPeak[2].peak=transfer.phrases[2].last;rejects(wrongPeak,'shape');
});
test('edits preserve all pitches, internal onsets/ends and fixed sustaining bed across edited phrase releases',()=>{
  for(const [piece,draft] of [[guide,example(guide,'clear')],[transfer,held(1)]]){
    const raw=plan(piece,initials(piece)),edit=plan(piece,draft);
    assert.deepEqual(edit.line.map(n=>n.midi),raw.line.map(n=>n.midi));
    assert.deepEqual(edit.backing,raw.backing);
    for(const p of piece.phrases){
      assert.equal(edit.line[p.last].begin,raw.line[p.last].begin);
      for(let i=p.first+1;i<p.last;i++)assert.deepEqual([edit.line[i].begin,edit.line[i].end],[raw.line[i].begin,raw.line[i].end]);
    }
    const fixed=plan(piece,draft,'ensemble').events;
    for(const evt of fixed)assert.ok(Math.abs(evt.at+evt.dur-evt.end*edit.sec)<1e-9);
    assert.ok(assess(piece,draft).rows.every(r=>r.reply));
    for(const p of piece.phrases){
      const [from,to]=p.reply;
      for(let tick=from;tick<to;tick++)assert.ok(fixed.some(e=>e.part==='sustain'&&e.begin<=tick&&e.end>tick));
    }
  }
});
test('an entrance too late cannot synthesize a negative-duration note; ensemble timing never follows mistaken lead',()=>{
  const d=held();d[0].entry=2;d[1].release=1;
  const audio=plan(transfer,d);
  assert.ok(audio.events.every(e=>e.dur>0));assert.equal(audio.events.some(e=>e.id==='v0'),false);
  assert.deepEqual(audio.backing,plan(transfer,held()).backing);
});
