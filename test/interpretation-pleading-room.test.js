import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,contrast,pair,grade,bounds,playPlan,GAP} from '../src/interpretation-pleading-room-model.js';
const {guide,transfer}=CASES;
const obs=(event,observation)=>({event,observation});
const gA={priority:'gate',preferred:'a',support:obs('upper-2','a-gate'),counter:obs('lower-4','b-level'),control:'gate'};
const gB={priority:'level',preferred:'b',support:obs('lower-12','b-level'),counter:obs('upper-6','a-gate'),control:'level'};
const hA={priority:'level',preferred:'a',support:obs('upper-7','a-level'),counter:obs('lower-8','b-gate'),control:'level'};
const hB={priority:'gate',preferred:'b',support:obs('lower-3','b-gate'),counter:obs('upper-1','a-level'),control:'gate'};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);
test('both aesthetic priorities pass in either excerpt, using different objective voice and time clues',()=>{
 for(const [c,w] of [[guide,gA],[guide,gB],[transfer,hA],[transfer,hB]]){
  assert.equal(grade(c,w).pass,true);
  assert.equal(grade(c,{...w,notes:'I prefer the other version, no matter what.'}).pass,true);
  assert.equal(grade(c,{...w,control:'raw'}).controlled,false);
  assert.equal(grade(c,{...w,control:w.control==='gate'?'level':'gate'}).controlled,false);
 }
 assert.notEqual(guide.beats,transfer.beats);assert.notEqual(guide.bpm,transfer.bpm);
 assert.equal(grade(transfer,gA).pass,false);
});
test('wrong location and direction, same anchor, a true but irrelevant observation, and missing opposition fail independently',()=>{
 assert.equal(grade(guide,{...gA,support:obs('lower-2','a-gate')}).support.reason,'fact');
 assert.equal(grade(guide,{...gA,support:obs('upper-2','b-gate')}).support.reason,'fact');
 assert.equal(grade(guide,{...gA,support:gA.counter}).support.reason,'relevance');
 assert.equal(grade(guide,{...gA,counter:gA.support}).counter.reason,'same');
 assert.equal(grade(guide,{...gA,counter:null}).counter.reason,'missing');
 assert.equal(grade(transfer,{...hB,counter:obs('lower-1','a-level')}).counter.reason,'missing');
 assert.equal(grade(transfer,{...hA,preferred:'b'}).pass,false);
});
test('score identity, 2 cue types, and controlled playback result derive from actual scheduling without removing the rival',()=>{
 for(const [c,onA,onB] of [[guide,3.19,3.86],[transfer,5.88,5]]){
  const gate=c===guide?'upper-2':'lower-3',gain=c===guide?'lower-4':'upper-1';
  near(pair(c,gate).a.end,onA);near(pair(c,gate).b.end,onB);
  assert.ok(contrast(c,gate,'gate').gaps.every(x=>x>0));
  assert.equal(contrast(c,gain,'level').partner.split('-')[0],c===guide?'upper':'lower');
  const raw=playPlan(c,['a','b']),g=playPlan(c,['a','b'],'gate'),l=playPlan(c,['a','b'],'level');
  assert.equal(raw.events.length,c.notes.length*2);
  for(const [i,a] of raw.events.entries()){
   for(const controlled of [g,l])for(const key of ['id','take','pitch','voice','at'])assert.equal(controlled.events[i][key],a[key]);
   assert.equal(g.events[i].gain,a.gain);assert.equal(l.events[i].off,a.off);
   if(a.take==='a'){assert.deepEqual(a,g.events[i]);assert.deepEqual(a,l.events[i]);}
  }
  near(raw.events.find(x=>x.take==='b'&&x.id===gate).off-raw.span-GAP,onB*c.step);
  near(g.events.find(x=>x.take==='b'&&x.id===gate).off-g.span-GAP,onA*c.step);
  assert.deepEqual(contrast(c,gain,'level','gate'),contrast(c,gain,'level'));
  assert.deepEqual(contrast(c,gate,'gate','level'),contrast(c,gate,'gate'));
  assert.equal(contrast(c,gate,'gate','gate'),null);
  assert.equal(contrast(c,gain,'level','level'),null);
 }
});
test('local excerpts do not reattack a held voice at their artificial start boundary',()=>{
 for(const c of [guide,transfer])for(const {id} of c.notes){
  const [start,end]=bounds(c,id);
  assert.ok(c.notes.every(n=>n.on>=start||n.on+n.written<=start));
  const p=playPlan(c,['a','b'],'raw',id);
  assert.ok(p.events.every(n=>n.at>=0&&n.off>n.at&&n.off<=p.duration+1e-10));
  near(p.span,(end-start)*c.step);
 }
});
