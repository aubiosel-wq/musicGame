import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,targets,livePitches,partials,beat,et,bounds,fromCents,evaluate,playPlan,SECONDS,GAP} from '../src/temperament-tribunal-model.js';
const {guide,transfer}=CASES;
const drafted={a:{third:275,fifth:330},b:{third:277.183,fifth:329.628}};
const held={a:{third:327.032,fifth:392.438},b:{third:329.628,fifth:392.438}};
const close=(a,b,tol=.000001)=>assert.ok(Math.abs(a-b)<=tol,a+' != '+b);
test('derived frequencies, cents rail bounds, separately scoped pure and twelve-equal intervals',()=>{
 close(guide.root,220);close(transfer.root,261.6255653005986);
 const pure=targets(guide,'a'),tet=targets(guide,'b'),mixed=targets(transfer,'b');
 assert.deepEqual(pure,{third:275,fifth:330});close(tet.third,277.182630977);close(tet.fifth,329.627556913);
 close(beat(guide,'third',tet),8.730523908);close(beat(guide,'fifth',tet),.744886174);
 close(targets(transfer,'a').third,327.031956626);
 close(mixed.third,329.627556913);close(mixed.fifth,392.438347951);
 close(beat(transfer,'third',mixed),10.382401148);close(beat(transfer,'fifth',mixed),0);
 close(beat(transfer,'fifth',{fifth:et(transfer.root,7)}),.885823938);
 for(const c of [guide,transfer])for(const key of ['third','fifth']){
  const [a,b]=bounds(c,key);
  assert.equal(fromCents(c,key,-32),a);assert.equal(fromCents(c,key,32),b);
  for(const k of ['a','b'])assert.ok(targets(c,k)[key]>a&&targets(c,k)[key]<b);
 }
});
test('frequency evidence and all four independently written values are required, not pitch labels or ability to play',()=>{
 assert.equal(evaluate(guide,drafted,{third:8.73,fifth:.745}).pass,true);
 assert.equal(evaluate(transfer,held,{third:10.38,fifth:0}).pass,true);
 assert.equal(evaluate(guide,drafted,{third:2.18,fifth:.372}).evidence,false); // fundamental difference is not partial beating
 assert.equal(evaluate(transfer,held,{third:0,fifth:10.38}).evidence,false);
 assert.equal(evaluate(transfer,held,{}).pass,false);
 const swapped={a:drafted.b,b:drafted.a};assert.equal(evaluate(guide,swapped,{third:0,fifth:0}).pitches,false);
 const fifth={...held,b:{...held.b,fifth:391.995}};
 const bad=evaluate(transfer,fifth,{third:10.38,fifth:.886});
 assert.equal(bad.evidence,true);assert.equal(bad.pass,false);assert.equal(bad.checks.b.fifth.pass,false);
 assert.equal(evaluate(transfer,{...held,a:{...held.a,fifth:392.469}},{third:10.38,fifth:0}).pitches,false);
});
test('stationary E is immutable in audio and cannot be made a pure 5:4 while preserving its specified frequency',()=>{
 const exact=livePitches(transfer,'b',{third:327.032,fifth:392.438});
 close(exact.third,329.627556913);
 const [root,upper]=partials(transfer,'third',exact);
 close(root,1308.127826503);close(upper,1318.510227651);
 const plan=playPlan(transfer,{...held,b:{third:100,fifth:392.438}},'fifth',['b']);
 assert.deepEqual(plan.events.map(x=>x.hz),[3*transfer.root,2*392.438]);
 assert.deepEqual(plan.events.map(x=>x.amp),[.074,.074]);
});
test('both pairs are distinct actual frequencies when tempered, same phase-start/same gain, and sustained long enough',()=>{
 const exact={a:targets(guide,'a'),b:targets(guide,'b')};
 const plan=playPlan(guide,exact,'fifth',['a','b']);
 assert.equal(plan.events.length,4);
 assert.deepEqual(plan.events.map(x=>x.on),[0,0,SECONDS+GAP,SECONDS+GAP]);
 assert.deepEqual(plan.events.map(x=>x.off-x.on),[SECONDS,SECONDS,SECONDS,SECONDS]);
 assert.ok((SECONDS-.4)*.744886174>4);
 assert.equal(plan.events[0].hz,plan.events[1].hz);
 assert.notEqual(plan.events[2].hz,plan.events[3].hz);
 assert.ok(plan.events.every(x=>x.amp===.074));
 const chord=playPlan(guide,exact,'chord',['a','b']);
 assert.equal(chord.events.length,36);
 for(const [i,e] of chord.events.slice(0,18).entries())assert.equal(e.amp,chord.events[i+18].amp);
});
