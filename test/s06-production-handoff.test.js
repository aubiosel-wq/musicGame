import test from 'node:test';
import assert from 'node:assert/strict';
import {FPS,REELS,check,makePacket,fresh,targets,shots,witnessStatus,nightWindow} from '../src/s06-production-handoff-model.js';
import {deskLayout} from '../src/s06-production-handoff-scene.js';
const G=REELS.r07,T=REELS.r11;
const valid=reel=>({...fresh(),review:{...reel.review},cues:Object.fromEntries(targets(reel).map(x=>[x.id,x.frame])),
 silence:[...reel.quiet],verdict:reel.verdict,reason:reel.reason});
test('original lock slates share zero-origin 24 fps and each changes picture/cue windows',()=>{
 assert.equal(FPS,24);
 assert.deepEqual(shots(G).map(x=>[x.start,x.end]),[[24,96],[96,144],[144,216]]);
 assert.deepEqual(shots(T).map(x=>[x.start,x.end]),[[18,78],[78,132],[132,198]]);
 assert.notEqual(G.version,T.version);assert.notDeepEqual(G.quiet,T.quiet);
 for(const reel of [G,T]){
  assert.ok(reel.frames.every(Number.isInteger));
  assert.ok(targets(reel).every(x=>Number.isInteger(x.frame)&&!nightWindow(x.frame,reel.quiet)));
 }
});
test('exact ready and held decisions both pass; only ready creates a metadata packet',()=>{
 const g=check(G,valid(G)),t=check(T,valid(T));
 assert.equal(g.pass,true);assert.equal(g.disposition,'ready');assert.equal(g.mayIssue,true);
 assert.equal(t.pass,true);assert.equal(t.disposition,'hold');assert.equal(t.mayIssue,false);
 const packet=makePacket(G,valid(G));
 assert.deepEqual(packet.cuts,G.frames);assert.equal(packet.disposition,'READY');
 assert.equal(packet.originFrame,0);assert.equal(packet.fps,24);
 assert.deepEqual(packet.silence,{startInclusive:108,endExclusive:132});
 assert.deepEqual(packet.cueIntent.map(x=>x.frame),[60,96,144]);
 assert.equal(makePacket(T,valid(T)),null);
 assert.doesNotMatch(JSON.stringify(packet),/grade|score|mastery|audioData|https/);
});
test('older C with zero residual and a current-fit point are not acceptable substitutes',()=>{
 const locked=valid(G);locked.review.C='c-fit';locked.reason='endpoints';
 assert.equal(witnessStatus(G,'C','c-fit'),'fitting');
 assert.equal(check(G,locked).pass,false);
 const held=valid(T);held.verdict='ready';held.reason='verified';
 assert.equal(witnessStatus(T,'C','c-before'),'version');
 assert.equal(check(T,held).mayIssue,false);
 held.review.C='c-front';
 assert.equal(witnessStatus(T,'C','c-front'),'fitting');
 assert.equal(makePacket(T,held),null);
 const falseHold=valid(G);falseHold.review.B='b-old';falseHold.verdict='hold';falseHold.reason='revision';
 assert.equal(check(G,falseHold).pass,false,'hold is not automatic credit for deliberately picking a wrong witness');
});
test('a correct HOLD still needs all cue and silence metadata and reason explicitly',()=>{
 const proposal=valid(T);proposal.cues.rail=108;
 const r=check(T,proposal);
 assert.equal(r.pass,false);
 assert.deepEqual(r.cues.find(x=>x.id==='rail'),{id:'rail',fit:false,quiet:true});
 proposal.cues.rail=78;proposal.silence=[96,119];
 assert.equal(check(T,proposal).pass,false);
 proposal.silence=[96,120];proposal.reason='audio';
 assert.equal(check(T,proposal).pass,false);
 assert.equal(nightWindow(96,[96,120]),true);assert.equal(nightWindow(120,[96,120]),false);
});
test('incomplete, wrong cues, and mistyped metadata cannot generate',()=>{
 assert.equal(makePacket(G,fresh()),null);
 const t=valid(G);t.cues.cart='96';assert.equal(makePacket(G,t),null);
 t.cues.cart=96;t.silence=[109,132];assert.equal(makePacket(G,t),null);
 t.silence=[108,132];assert.equal(check(G,t).pass,true);
});
test('three projected 48×46 targets are in bounds and distinct at 320/390 and desktop',()=>{
 for(const [w,h] of [[294,182],[364,214],[695,409]]){
  const {desks}=deskLayout(w,h);assert.deepEqual(desks.map(x=>x.id),['sync','spot','delivery']);
  for(const a of desks){
   assert.ok(a.width>=44&&a.height>=44&&a.left>=0&&a.left+a.width<=w&&a.top>=0&&a.top+a.height<=h);
   for(const b of desks)if(a!==b)assert.ok(a.left+a.width<b.left||b.left+b.width<a.left||a.top+a.height<b.top||b.top+b.height<a.top);
  }
 }
});
