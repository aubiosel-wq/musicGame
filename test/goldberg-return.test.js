import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {TAKES,TAKE_IDS,ROUNDS,blankPins,placePin,checkRound,compareSpans,repeatControl} from '../src/goldberg-return-model.js';
import media from '../src/goldberg-return-media.json' with {type:'json'};
function fill(round) {
  return TAKE_IDS.reduce((out,id)=>round.tracks[id].keys.reduce(
    (prev,key,i)=>placePin(round,prev,id,i,key),out),blankPins());
}
test('local excerpt ledger binds the four ordered cuts to source sample and binary identities',async()=>{
  const paths=new Set();
  for(const round of Object.values(ROUNDS)){
    for(const id of TAKE_IDS){
      const t=round.tracks[id],c=media.clips[id+'-'+round.id],s=media.sources[id];
      assert.ok(!paths.has(t.asset));paths.add(t.asset);
      assert.deepEqual(c.anchors,t.keys.map(i=>t.marks[i]));
      assert.ok(c.from<c.anchors[0]&&c.anchors[0]<c.anchors[1]&&c.anchors[1]<c.to&&c.to<s.durationMs);
      assert.ok(c.to-c.from<6000);
      assert.deepEqual(c.samples,[c.from,c.to].map(ms=>Math.round(ms*media.sourceRate/1000)));
      assert.match(s.sha1,/^[a-f0-9]{40}$/);assert.match(s.sha256,/^[a-f0-9]{64}$/);
      const bytes=await readFile(new URL('../'+t.asset.slice(2),import.meta.url));
      assert.equal(bytes.length,c.bytes);
      assert.equal(createHash('sha256').update(bytes).digest('hex'),c.sha256);
      assert.ok(c.transientsClipMs.every((ms,i)=>Math.abs(ms-c.anchors[i]+c.from)<=50));
    }
  }
  assert.notEqual(media.sources.open.sha256,media.sources.return.sha256);
  assert.equal(paths.size,4);
});
test('a guided pairing cannot pass the held-out cadence, replace a missing endpoint, or reuse one mark',()=>{
  const g=ROUNDS.guide,c=ROUNDS.cadence;
  const guide=fill(g),one=placePin(c,blankPins(),'open',0,c.tracks.open.keys[0]);
  assert.ok(checkRound(g,guide).pass);
  assert.ok(!checkRound(c,guide).pass);
  assert.ok(!checkRound(c,one).pass);
  assert.equal(placePin(c,one,'open',1,'1'),one);
  assert.equal(placePin(c,one,'not-scope',1,4),one);
  assert.ok(!checkRound(c,placePin(c,fill(c),'return',1,c.tracks.return.keys[0])).pass);
  assert.equal(compareSpans(guide,one),null);
});
test('real local span ordering reverses; total duration is not a tempo measurement',()=>{
  const r=compareSpans(fill(ROUNDS.guide),fill(ROUNDS.cadence));
  assert.deepEqual(r,{
    guide:{open:4380,return:4800},cadence:{open:2420,return:2200},guideOrder:-1,cadenceOrder:1
  });
  assert.ok(TAKES.open.total>TAKES.return.total);
});
test('authored control repeats route segments but preserves each beat and original cell',()=>{
  const a=repeatControl(true),b=repeatControl(false);
  assert.notEqual(a.events.length,b.events.length);assert.equal(a.beatMs,b.beatMs);
  assert.deepEqual(a.paths,['a','a','b','b']);assert.deepEqual(b.paths,['a','b']);
  assert.deepEqual(a.events.map(x=>x.midi),[...b.events.slice(0,4),...b.events.slice(0,4),...b.events.slice(4),...b.events.slice(4)].map(x=>x.midi));
  for(const item of [a,b]) assert.ok(item.events.every((e,i)=>e.atMs===i*500));
  assert.deepEqual([a.totalMs,b.totalMs],[8000,4000]);
});
