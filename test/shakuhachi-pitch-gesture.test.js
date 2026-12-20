import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan,poseAt} from '../src/shakuhachi-pitch-gesture-model.js';

const truth={
 guide:{tick:220,glyph:'ロ',midi:62,mask:0,open:[false,false,false,false,false],
  tone:[1,10],window:[4,6,'lower'],homeBy:9,seam:5,ref:[[0,1],[4,5],[6,7],[10,11]],
  gesture:'meri',peak:-90,a:[2,4,6,8],b:[3,4,7,9],foil:[2,5,6,8],wrong:'kari'},
 transfer:{tick:270,glyph:'チ',midi:69,mask:7,open:[true,true,true,false,false],
  tone:[2,11],window:[6,8,'higher'],homeBy:10,seam:7,ref:[[0,1],[6,7],[8,9],[11,12]],
  gesture:'kari',peak:70,a:[3,6,8,10],b:[4,5,8,9],foil:[3,6,7,10],wrong:'meri'},
};
const KEYS=['depart','reach','leave','home'];
function author(id,gesture,breath,times){
 let d=emptyDraft(id);
 d=update(id,d,{type:'gesture',value:gesture});
 d=update(id,d,{type:'breath',value:breath});
 times.forEach((value,i)=>{d=update(id,d,{type:'knot',key:KEYS[i],value});});
 return d;
}
const tube=plan=>plan.events.filter(e=>e.role==='tube');
const refs=plan=>plan.events.filter(e=>e.role==='reference');
const pairs=events=>events.map(e=>[e.atTick,e.endTick]);
const near=(a,b,tol=1e-10)=>Math.abs(a-b)<tol;
const f=(m,c)=>440*2**((m-69+c/100)/12);
function expected(t,peak,[depart,reach,leave,home]){
 return t<depart||t>=home?0:t<reach?peak*(t-depart)/(reach-depart):
  t<leave?peak:peak*(home-t)/(home-leave);
}
function fromPlan(plan,t){
 const n=tube(plan).find(e=>e.atTick<=t&&t<e.endTick)??tube(plan).at(-1);
 const j=n.knots.findIndex(k=>k.atTick>=t);
 if(j===0||n.knots[j]?.atTick===t)return n.knots[j].hz;
 const a=n.knots[j-1],b=n.knots[j];
 return a.hz*(b.hz/a.hz)**((t-a.atTick)/(b.atTick-a.atTick));
}

test('both standard basic positions and the original independent reference clock are immutable',()=>{
 for(const [id,o] of Object.entries(truth)){
  const s=getStudy(id);
  assert.deepEqual(s.fingering,{glyph:o.glyph,mask:o.mask,baseMidi:o.midi,open:o.open});
  assert.deepEqual([s.tickMs,s.ticks,s.durationMs],[o.tick,12,12*o.tick]);
  assert.deepEqual([s.tone.atTick,s.tone.endTick],o.tone);
  assert.deepEqual([s.window.atTick,s.window.endTick,s.window.goal],o.window);
  assert.deepEqual([s.homeBy,s.seamTick],[o.homeBy,o.seam]);
  assert.ok(Object.isFrozen(s.fingering.open));
  const d=author(id,o.gesture,'continuous',o.a),mix=auditionPlan(id,d),r=auditionPlan(id,d,'reference');
  assert.deepEqual(pairs(r.events),o.ref);
  assert.deepEqual(r.events,s.reference);
  assert.deepEqual(refs(mix),r.events);
  assert.equal(r.tubeAttacks,0);
  for(const e of r.events){
   assert.equal(e.midi,o.midi-12);
   assert.equal(e.mask,null);
   assert.deepEqual([e.wave,e.gain,e.attackMs,e.releaseMs],['sine',.045,8,35]);
   assert.deepEqual(e.knots.map(k=>k.cents),[0,0]);
  }
  assert.equal(auditionPlan(id,null).tubeAttacks,0);
  const flat=auditionPlan(id,d,'neutral');
  assert.deepEqual(refs(flat),r.events);
  assert.equal(flat.tubeAttacks,1);
  assert.deepEqual(tube(flat)[0].knots.map(k=>k.cents),[0,0]);
  assert.deepEqual(pairs(tube(flat)),[o.tone]);
  assert.equal(s.fingering,getStudy(id).fingering);
  assert.ok(!Object.hasOwn(s,'targetCents')&&!Object.hasOwn(s.window,'cents'));
 }
});

test('1680 complete authored placements separate signed direction, stable listening window, neutral boundaries and breath',()=>{
 let written=0;
 for(const [id,o] of Object.entries(truth)){
  let passes=0;
  const [start,last]=o.tone;
  for(let depart=start;depart<last;depart++)for(let reach=depart+1;reach<last;reach++)
   for(let leave=reach+1;leave<last;leave++)for(let home=leave+1;home<=last;home++)
    for(const direction of [o.gesture,o.wrong])for(const breath of ['continuous','reattack']){
     const d=author(id,direction,breath,[depart,reach,leave,home]),g=grade(id,d);
     const neutralAttack=depart>start,window=reach<=o.window[0]&&leave>=o.window[1],
      done=home<=o.homeBy,timing=neutralAttack&&window&&done;
     const pass=timing&&direction===o.gesture&&breath==='continuous';
     assert.deepEqual([g.complete,g.ordered,g.neutralAttack,g.window,g.home,g.timing,g.direction,g.breath,g.passed],
      [true,true,neutralAttack,window,done,timing,direction===o.gesture,breath==='continuous',pass]);
     if(pass)passes++;
     written++;
    }
  assert.equal(passes,18);
  for(const t of [o.a,o.b])assert.equal(grade(id,author(id,o.gesture,'continuous',t)).passed,true);
 }
 assert.equal(written,1680);
});

test('valid position is a single held source with a real continuous outward and homeward curve',()=>{
 for(const [id,o] of Object.entries(truth)){
  for(const times of [o.a,o.b]){
   const p=auditionPlan(id,author(id,o.gesture,'continuous',times),'tube'),e=tube(p)[0];
   assert.equal(p.tubeAttacks,1);
   assert.equal(p.events.length,1);
   assert.equal(e.midi,o.midi);
   assert.equal(e.mask,o.mask);
   assert.deepEqual([e.wave,e.gain,e.attackMs,e.releaseMs],['triangle',.108,22,36]);
   assert.deepEqual([e.startMs,e.endMs,e.durationMs],
    [o.tone[0]*o.tick,o.tone[1]*o.tick,(o.tone[1]-o.tone[0])*o.tick]);
   assert.deepEqual(e.knots.map(k=>[k.atTick,k.cents]),[
    [o.tone[0],0],[times[0],0],[times[1],o.peak],[times[2],o.peak],[times[3],0],[o.tone[1],0],
   ]);
   for(const k of e.knots)assert.ok(near(k.hz,f(o.midi,k.cents))&&k.atMs===k.atTick*o.tick);
   for(let t=o.tone[0];t<=o.tone[1];t+=.125)assert.ok(near(fromPlan(p,t),f(o.midi,expected(t,o.peak,times))));
   const tied=author(id,o.gesture,'continuous',times),mid=(times[0]+times[1])/2;
   const pose=poseAt(id,tied,mid*o.tick);
   assert.equal(pose.phase,'out');
   assert.equal(pose.amount,Math.sign(o.peak)*.5);
   assert.equal(pose.active,true);
   const stay=poseAt(id,tied,((times[1]+times[2])/2)*o.tick);
   assert.equal(stay.phase,'hold');
   assert.equal(stay.amount,Math.sign(o.peak));
   assert.equal(poseAt(id,tied,((times[2]+times[3])/2)*o.tick).phase,'return');
  }
 }
});

test('same terminal Hz cannot erase a wrong interior window, opposite sign or real reattack',()=>{
 for(const [id,o] of Object.entries(truth)){
  const correct=author(id,o.gesture,'continuous',o.a),good=auditionPlan(id,correct);
  const late=author(id,o.gesture,'continuous',o.foil),latePlan=auditionPlan(id,late);
  const wrong=author(id,o.wrong,'continuous',o.a),wrongPlan=auditionPlan(id,wrong);
  const restart=author(id,o.gesture,'reattack',o.a),split=auditionPlan(id,restart);
  const bounds=p=>[tube(p)[0].knots[0].hz,tube(p).at(-1).knots.at(-1).hz];
  for(const p of [latePlan,wrongPlan,split]){
   assert.deepEqual(bounds(p),bounds(good));
   assert.deepEqual(refs(p),refs(good));
   assert.equal(p.durationMs,good.durationMs);
  }
  assert.equal(grade(id,late).timing,false);
  assert.equal(grade(id,late).window,false);
  assert.equal(grade(id,late).direction,true);
  assert.notEqual(fromPlan(latePlan,id==='guide'?4:7.5),fromPlan(good,id==='guide'?4:7.5));
  assert.equal(grade(id,wrong).direction,false);
  assert.equal(grade(id,wrong).timing,true);
  const q=(o.window[0]+o.window[1])/2;
  assert.equal(Math.sign(fromPlan(wrongPlan,q)-f(o.midi,0)),-Math.sign(fromPlan(good,q)-f(o.midi,0)));
  assert.deepEqual([grade(id,restart).timing,grade(id,restart).direction,grade(id,restart).breath,grade(id,restart).passed],
   [true,true,false,false]);
  assert.deepEqual(pairs(tube(split)),[[o.tone[0],o.seam],[o.seam,o.tone[1]]]);
  assert.equal(split.tubeAttacks,2);
  assert.equal(tube(split)[0].knots.at(-1).hz,tube(split)[1].knots[0].hz);
  for(let t=o.tone[0];t<=o.tone[1];t+=.0625)assert.ok(near(fromPlan(split,t),fromPlan(good,t)));
 }
});

test('when a reattack crosses a sloped segment it preserves its interpolated frequency, not a stepped shortcut',()=>{
 const id='guide',base=author(id,'kari','reattack',[2,6,7,9]),p=auditionPlan(id,base,'tube');
 const [before,after]=tube(p),x=before.knots.at(-1),y=after.knots[0];
 assert.deepEqual(x,y);
 assert.deepEqual([x.atTick,x.atMs,x.cents],[5,1100,52.5]);
 assert.ok(near(x.hz,f(62,52.5)));
 assert.equal(before.endMs,after.startMs);
 assert.ok(before.releaseMs>0&&after.attackMs>0);
});

test('optional scopes and malformed poses fail closed; an invalid time order cannot invent a gesture',()=>{
 assert.equal(getStudy('__proto__'),null);
 assert.equal(emptyDraft('wrong'),null);
 const id='guide',d=emptyDraft(id);
 assert.equal(grade('transfer',d),null);
 assert.equal(auditionPlan('transfer',d),null);
 assert.equal(auditionPlan(id,{...d}),null);
 assert.equal(auditionPlan(id,d,'original-recording'),null);
 assert.equal(poseAt(id,d,-1),null);
 assert.equal(poseAt(id,d,2641),null);
 assert.equal(poseAt(id,d,Infinity),null);
 assert.deepEqual(poseAt(id,d,0),{phase:'before',amount:0,active:false});
 assert.deepEqual(poseAt(id,d,500),{phase:'unwritten',amount:0,active:false});
 assert.deepEqual(poseAt(id,d,2200),{phase:'after',amount:0,active:false});
 const malformed=author(id,'meri','continuous',[4,3,6,9]);
 assert.equal(grade(id,malformed).complete,true);
 assert.equal(grade(id,malformed).ordered,false);
 assert.equal(auditionPlan(id,malformed).tubeAttacks,0);
 assert.equal(poseAt(id,malformed,900).phase,'unwritten');
 for(const a of [{type:'gesture',value:'lower'},{type:'breath',value:'tongue'},
  {type:'knot',key:'reach',value:3.5},{type:'knot',key:'end',value:9},{type:'knot',key:'home',value:11},
  {type:'knot',key:'home',value:9,mask:7},{type:'fingering',value:7}]){
  assert.equal(update(id,d,a),null);
 }
 assert.equal(update(id,d,{type:'knot',key:'reach',value:null}),d);
 assert.ok(Object.isFrozen(d.knots));
});
