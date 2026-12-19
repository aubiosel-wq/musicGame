import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan,cuePlan} from '../src/violin-unison-handoff-model.js';

const players=['p1','p2','p3','p4'];
const exact={
  guide:{meter:'4/4',clock:260,seam:8,end:12,total:16,duration:4340,carry:'p2',role:'low',common:62,
    from:6,low:[[55,0,4],[62,6,8]],high:[[69,0,3],[66,4,7]],tail:[[64,12,14]]},
  transfer:{meter:'3/4',clock:230,seam:6,end:10,total:12,duration:2940,carry:'p3',role:'high',common:69,
    from:4,low:[[62,0,2],[66,3,5]],high:[[76,0,2],[69,4,6]],tail:[[67,10,12]]}
};
const bits=events=>events.map(e=>[e.midi,e.startTick,e.endTick]);
function filled(id,{split=['low','low','high','high'],carry=exact[id].carry,early=1,overrides={}}={}){
  const s=exact[id];
  let d=emptyDraft(id);
  for(const [i,player] of players.entries()){
    d=update(id,d,{kind:'split',player,value:split[i]});
    const mode=overrides[player]?.mode??(player===carry?'carry':'fresh');
    d=update(id,d,{kind:'entry',player,value:mode});
    if(mode==='fresh')d=update(id,d,{kind:'onset',player,value:overrides[player]?.tick??s.seam});
  }
  return update(id,d,{kind:'cue',value:early===null?null:s.seam-early});
}
const perChair=(p,player)=>p.events.filter(e=>e.player===player);
const sameCharOverlap=events=>events.some(a=>events.some(b=>a.id!==b.id&&a.player===b.player&&Math.max(a.startTick,b.startTick)<Math.min(a.endTick,b.endTick)));

test('fixed source expresses original independent pre-movement/rest, exact written seam and named tie clock',()=>{
  for(const id of ['guide','transfer']){
    const s=getStudy(id),e=exact[id],p=auditionPlan(id);
    assert.deepEqual([s.meter,s.tickMs,s.seamTick,s.unisonEndTick,s.totalTicks,s.durationMs,s.carryPlayer,s.carryRole,s.commonMidi],
      [e.meter,e.clock,e.seam,e.end,e.total,e.duration,e.carry,e.role,e.common]);
    assert.deepEqual(s.players.map(p=>[p.id,p.desk]),[['p1',1],['p2',1],['p3',2],['p4',2]]);
    assert.deepEqual(bits(s.pre.low),e.low);assert.deepEqual(bits(s.pre.high),e.high);assert.deepEqual(bits(s.post),e.tail);
    assert.equal(s.pre[e.role].at(-1).endTick,e.seam);
    assert.equal(s.pre[e.role==='low'?'high':'low'].at(-1).endTick,e.seam-1);
    assert(p.events.every(n=>n.voice==='reference'&&n.atMs===n.startTick*e.clock&&n.durationMs===(n.endTick-n.startTick)*e.clock));
    assert.equal(p.events.length,15);
    const c=p.events.filter(n=>n.tiedAcross);
    assert.deepEqual(c.map(n=>[n.player,n.midi,n.startTick,n.endTick]),[[e.carry,e.common,e.from,e.end]]);
    const hits=p.events.filter(n=>n.startTick===e.seam);
    assert.deepEqual(hits.map(n=>n.player),players.filter(x=>x!==e.carry));
    assert(hits.every(n=>n.midi===e.common&&n.endTick===e.end));
    assert(!sameCharOverlap(p.events));
  }
});

test('both cases preserve per-chair pitches/onsets; same-pitch reattack on the partner is a separate actual event',()=>{
  for(const id of ['guide','transfer']){
    const e=exact[id],d=filled(id),g=grade(id,d),p=auditionPlan(id,'draft',d),fixed=auditionPlan(id,'fixed',d);
    assert(g.pass&&g.complete&&g.splitPass&&g.carrierPass&&g.tiePass&&g.onsetPass&&g.cuePass&&g.prePass&&g.acousticPass);
    assert.deepEqual(p.events.map(({voice,...event})=>event),fixed.events.map(({voice,...event})=>event));
    const [carrier]=g.chairs.filter(c=>c.id===e.carry);
    assert.equal(carrier.actualFreshTick,null);assert.equal(carrier.actualTieStartTick,e.from);
    const partner=g.chairs.find(c=>c.role===e.role&&c.id!==e.carry);
    assert.deepEqual(perChair(p,partner.id).filter(n=>n.midi===e.common).map(n=>[n.startTick,n.endTick]),
      [[e.from,e.seam],[e.seam,e.end]]);
    assert.deepEqual(perChair(p,e.carry).filter(n=>n.midi===e.common).map(n=>[n.startTick,n.endTick]),
      [[e.from,e.end]]);
    assert.deepEqual(p.issues,[]);
  }
});

test('exhaustive binary chair assignment and cue enumeration permits exactly three teammates times two independent cues',()=>{
  for(const id of ['guide','transfer']){
    const e=exact[id];
    const passing=[];
    for(let mask=0;mask<16;mask++){
      const split=players.map((p,i)=>mask&(1<<i)?'high':'low');
      for(const early of [2,1,0,-1,null]){
        const r=grade(id,filled(id,{split,early}));
        const correctCount=split.filter(r=>r==='low').length===2&&split[players.indexOf(e.carry)]===e.role;
        assert.equal(r.pass,correctCount&&(early===2||early===1),JSON.stringify({id,split,early}));
        if(r.pass)passing.push([split,early]);
      }
    }
    assert.equal(passing.length,6);
  }
});

test('moving or removing a conductor cue changes only podium evidence, not any audible event or schedule',()=>{
  for(const id of ['guide','transfer']){
    const e=exact[id],a=filled(id,{early:2}),b=filled(id,{early:1}),x=filled(id,{early:0}),z=filled(id,{early:null});
    for(const d of [b,x,z])assert.deepEqual(auditionPlan(id,'draft',a),auditionPlan(id,'draft',d));
    assert.deepEqual(cuePlan(id,a),{cueTick:e.seam-2,cueAtMs:(e.seam-2)*e.clock,
      seamTick:e.seam,seamAtMs:e.seam*e.clock,leadMs:2*e.clock,pass:true});
    assert.equal(cuePlan(id,b).leadMs,e.clock);
    assert.equal(cuePlan(id,x).leadMs,0);
    assert.equal(cuePlan(id,z).cueAtMs,null);
    assert(grade(id,x).acousticPass&&!grade(id,x).cuePass&&!grade(id,x).pass);
    assert(grade(id,z).acousticPass&&!grade(id,z).complete&&!grade(id,z).pass);
  }
});

test('wrong carrying partner can audibly tie the same pitch and produce identical aggregate note times without satisfying identity',()=>{
  for(const id of ['guide','transfer']){
    const e=exact[id],partner=id==='guide'?'p1':'p4';
    const right=filled(id),swapped=filled(id,{carry:partner});
    const a=auditionPlan(id,'draft',right),p=auditionPlan(id,'draft',swapped),r=grade(id,swapped);
    const aggregate=x=>x.events.map(n=>[n.midi,n.startTick,n.endTick].join(':')).sort();
    assert.deepEqual(aggregate(a),aggregate(p));
    assert.deepEqual(p.events.filter(n=>n.tiedAcross).map(n=>n.player),[partner]);
    assert(r.complete&&r.splitPass&&r.cuePass&&!r.carrierPass&&!r.tiePass&&!r.onsetPass&&!r.pass);
    assert.equal(r.chairs.find(c=>c.id===e.carry).actualFreshTick,e.seam);
  }
});

test('same required chair reattacking instead of sustaining creates four new seam hits and does not pass',()=>{
  for(const id of ['guide','transfer']){
    const e=exact[id],d=filled(id,{carry:false}),p=auditionPlan(id,'draft',d),r=grade(id,d);
    assert(r.complete&&r.splitPass&&r.cuePass&&!r.tiePass&&!r.onsetPass&&!r.pass);
    assert.deepEqual(p.events.filter(n=>n.startTick===e.seam).map(n=>n.player),players);
    assert(!p.events.some(n=>n.tiedAcross));
    assert.deepEqual(perChair(p,e.carry).filter(n=>n.midi===e.common).map(n=>[n.startTick,n.endTick]),
      [[e.from,e.seam],[e.seam,e.end]]);
  }
});

test('fresh late/early changes one actual chair schedule; old overlap clips only that chair rather than fabricating polyphony',()=>{
  const canonical=filled('guide'),f=auditionPlan('guide','draft',canonical);
  for(const [tick,wantPre] of [[7,false],[9,true]]){
    const d=filled('guide',{overrides:{p1:{mode:'fresh',tick}}}),p=auditionPlan('guide','draft',d),r=grade('guide',d);
    assert(r.complete&&r.tiePass&&r.cuePass&&!r.onsetPass&&!r.pass);
    assert.equal(r.prePass,wantPre);
    assert.equal(p.events.find(n=>n.player==='p1'&&n.phase==='unis').startTick,tick);
    assert.deepEqual(p.events.filter(n=>n.player!=='p1'),f.events.filter(n=>n.player!=='p1'));
    assert(!sameCharOverlap(p.events));
    if(tick===7){
      assert(p.issues.some(n=>n.player==='p1'&&n.reason==='fresh-cuts-preceding-note'));
      assert.equal(p.events.find(n=>n.player==='p1'&&n.sourceId==='pre-low-2').endTick,7);
    }else assert.deepEqual(p.issues,[]);
    assert.deepEqual(auditionPlan('guide','fixed',d),auditionPlan('guide','fixed',canonical));
  }
});

test('wrong source lane cannot invent a hold out of a different pitch or a rest',()=>{
  for(const id of ['guide','transfer']){
    const e=exact[id];
    const split=id==='guide'?['low','high','low','high']:['high','low','low','high'];
    const d=filled(id,{split}),p=auditionPlan(id,'draft',d),g=grade(id,d);
    assert(g.complete&&g.splitPass&&!g.tiePass&&!g.carrierPass&&!g.pass);
    assert(p.issues.some(n=>n.player===e.carry&&n.reason==='carry-without-common-note'));
    assert(!perChair(p,e.carry).some(n=>n.startTick<=e.seam&&n.endTick>e.seam));
  }
});

test('deletion, premature GUI focusing, malformed actions and cross-case records cannot become an entry or alter reference',()=>{
  const d=emptyDraft('guide');
  assert.deepEqual(update('guide',d,{kind:'onset',player:'p1',value:8}),d);
  assert.deepEqual(update('guide',d,{kind:'onset',player:'p1',value:'8'}),d);
  assert.deepEqual(update('guide',d,{kind:'cue',value:0}),d);
  assert.deepEqual(update('guide',d,{kind:'entry',player:'p7',value:'fresh'}),d);
  assert(!grade('guide',d).complete);
  assert(!grade('guide',filled('transfer')).pass);
  const full=filled('guide');
  const switching=update('guide',full,{kind:'entry',player:'p1',value:'carry'});
  assert.equal(switching.entries[0].tick,null);
  const noTick=update('guide',full,{kind:'onset',player:'p1',value:null});
  assert(!grade('guide',noTick).complete&&!grade('guide',noTick).pass);
  assert(!auditionPlan('guide','draft',noTick).events.some(n=>n.player==='p1'&&n.phase==='unis'));
  for(const id of ['__proto__','constructor',null,undefined])assert.equal(getStudy(id),null);
  const s=getStudy('guide'),r=auditionPlan('guide');
  s.pre.low[0].midi=0;s.players[0].id='p0';s.post[0].endTick=999;r.events[0].startTick=999;
  assert.equal(getStudy('guide').pre.low[0].midi,55);
  assert.equal(getStudy('guide').players[0].id,'p1');
  assert.equal(getStudy('guide').post[0].endTick,14);
  assert.equal(auditionPlan('guide').events[0].startTick,0);
});
