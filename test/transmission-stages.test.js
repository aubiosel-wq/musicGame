import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOOR,DIVIDER,ARRIVAL_RADIUS,MARKS,ROUTE,lineOfSight,floorAllows,neighbors,travel,position,arrivalAt,plans,
} from '../src/transmission-stages-model.js';
import {ROUNDS as KANGEN,referencePlan as kangenReference} from '../src/kangen-winds-model.js';
import {ROUNDS as NOH,baselinePlan as nohBefore,changedPlan as nohProbe} from '../src/noh-phrase-weave-model.js';
const cleanOpen=(id)=>plans(id,MARKS[id].pos);

test('exact artist-shared geometry and one monotonic, reversible topology; all immutable and named',()=>{
  assert.deepEqual(FLOOR,{x0:-7.5,x1:7.5,z0:.65,z1:8.9});
  assert.deepEqual(DIVIDER,{half:.22,near:3.15,far:5.05,clearance:.18});
  assert.equal(ARRIVAL_RADIUS,.20);
  assert.deepEqual(ROUTE,['arrival','gagaku','west','east','noh']);
  assert.deepEqual(ROUTE.map(id=>MARKS[id].pos),[[-6.15,1.45],[-4.25,2.8],[-.9,4.1],[.9,4.1],[4.1,5.25]]);
  assert.deepEqual(ROUTE.map(id=>MARKS[id].station),[null,'kangen',null,null,'noh']);
  assert.deepEqual(ROUTE.map(id=>neighbors(id)),[['gagaku'],['arrival','west'],['gagaku','east'],['west','noh'],['east']]);
  assert.deepEqual(neighbors('__proto__'),[]);
  assert.equal(travel('gagaku','noh'),null);assert.equal(travel('arrival','west'),null);
  assert.equal(travel('west','west'),null);assert.equal(travel('not-a-mark','gagaku'),null);
  for(const id of ROUTE){
    assert.ok(Object.isFrozen(MARKS[id])&&Object.isFrozen(MARKS[id].pos)&&Object.isFrozen(neighbors(id)));
    assert.equal(arrivalAt(MARKS[id].pos),id);
  }
  assert.throws(()=>{ROUTE[0]='noh';},TypeError);
});

test('real line of sight through one doorway works both ways, but a near-wall projected mark behind solid remains blocked',()=>{
  for(const [a,b] of [
    [MARKS.west.pos,MARKS.east.pos],
    [[-3,4.1],[3,4.1]],
    [[-9,4.1],MARKS.east.pos], // legitimate optical camera from beyond the mesh floor
  ]){
    assert.equal(lineOfSight(a,b),true);assert.equal(lineOfSight(b,a),true);
  }
  for(const [a,b] of [
    [[-.6,1.20],MARKS.noh.pos], // named far target can project at the partition yet has no actual ray access
    [[-1,2.50],[1,2.72]],
    [[-2,DIVIDER.near],[2,DIVIDER.near]],
    [[-2,DIVIDER.far],[2,DIVIDER.far]],
    [[-15,4.1],[15,1.6]], // camera outside left cannot see through lower solid just by entering the floor later
    [[0,1.2],[0,1.2]], // on the solid itself
  ]){
    assert.equal(lineOfSight(a,b),false);assert.equal(lineOfSight(b,a),false);
  }
  assert.equal(lineOfSight([-10,.03],[10,.03]),true); // wall finite; no floor clipping in camera math
  assert.equal(floorAllows([-10,.03],[10,.03]),false);
  assert.equal(lineOfSight([0,4.1],[0,4.1]),true);
  assert.equal(lineOfSight([null,4.1],[1,4.1]),false);
  assert.equal(lineOfSight([0,4.1],[1,4.1],{margin:-1}),false);
  assert.equal(lineOfSight([0,4.1],[1,4.1],null),false);
});

test('floor shares the doorway but uses clearance; an open optical edge is not a passage for the observer',()=>{
  const lo=DIVIDER.near,hi=DIVIDER.far,c=DIVIDER.clearance;
  for(const z of [lo-.05,hi+.05,lo,hi]){
    assert.equal(lineOfSight([-2,z],[2,z]),false);
    assert.equal(floorAllows([-2,z],[2,z]),false);
  }
  for(const z of [lo+.03,hi-.03,lo+c,hi-c]){
    const a=[-2,z],b=[2,z];
    assert.equal(lineOfSight(a,b),true);
    assert.equal(lineOfSight(a,b,{margin:c}),false);
    assert.equal(floorAllows(a,b),false);assert.equal(floorAllows(b,a),false);
  }
  assert.equal(floorAllows([-2,lo+c+.035],[2,lo+c+.035]),true);
  // Ray-to-portal centre would look fine if we only checked x=0, but entry to the expanded face grazes the jamb.
  const skewA=[-.52,3.2],skewB=[.65,4.1];
  assert.equal(lineOfSight(skewA,skewB),true);
  assert.equal(floorAllows(skewA,skewB),false);assert.equal(floorAllows(skewB,skewA),false);
  assert.equal(lineOfSight([-7.6,4.1],MARKS.noh.pos),true);
  assert.equal(floorAllows([-7.6,4.1],MARKS.noh.pos),false);
});

test('all eight full legs avoid walls throughout, with no self leg, degenerate sample, teleport shortcut or invented position',()=>{
  const pairs=ROUTE.flatMap(id=>neighbors(id).map(next=>[id,next]));
  assert.equal(pairs.length,8);
  for(const [a,b] of pairs){
    const leg=travel(a,b), reverse=travel(b,a);
    assert.equal(leg.from,a);assert.equal(leg.to,b);assert.ok(leg.ms>250&&leg.ms<4500);
    assert.equal(leg.ms,reverse.ms);assert.ok(Object.isFrozen(leg));
    assert.equal(position(leg,0),MARKS[a].pos);assert.equal(position(leg,1),MARKS[b].pos);
    assert.equal(position(leg,-7),leg.a);assert.equal(position(leg,8),leg.b);
    assert.notDeepEqual(position(leg,.5),leg.a);assert.notDeepEqual(position(leg,.5),leg.b);
    let prev=leg.a;
    for(let i=1;i<=240;i++){
      const now=position(leg,i/240);
      assert.ok(floorAllows(prev,now),'swept leg never enters wall');
      const mirror=position(reverse,1-i/240);
      assert.ok(Math.hypot(now[0]-mirror[0],now[1]-mirror[1])<1e-11);
      prev=now;
    }
    assert.equal(position({...leg},.5),null);
    assert.equal(position(leg,NaN),null);
  }
});

test('preview access truly requires a matching arrived station and settled state; moving through a marker is not arrival permission',()=>{
  for(const id of ['arrival','west','east']){
    assert.equal(cleanOpen(id),null);
    assert.equal(plans(id,MARKS.gagaku.pos),null);
  }
  for(const id of ['gagaku','noh']){
    const [x,z]=MARKS[id].pos;
    const inner=[x+ARRIVAL_RADIUS,z],outer=[x+ARRIVAL_RADIUS+.00001,z];
    assert.equal(arrivalAt(inner),id);assert.equal(arrivalAt(outer),null);
    assert.equal(plans(id,outer),null);assert.ok(plans(id,inner));
    assert.equal(plans(id,MARKS[id].pos,{moving:true}),null);
    assert.equal(plans(id,MARKS[id].pos,{moving:'true'}),null);
    assert.equal(plans(id,MARKS[id].pos,null),null);
    assert.equal(plans(id,MARKS[id==='noh'?'gagaku':'noh'].pos),null);
    assert.equal(plans(id,undefined),null);
  }
  const step=travel('gagaku','west'),near=position(step,.05),mid=position(step,.5);
  assert.equal(arrivalAt(near),'gagaku');assert.equal(plans('gagaku',near,{moving:true}),null);
  assert.equal(arrivalAt(mid),null);assert.equal(plans('gagaku',mid),null);
  const gate=position(travel('west','east'),.5);
  assert.deepEqual(gate,[0,4.1]);assert.ok(floorAllows(gate,gate));
  for(const id of ROUTE) assert.equal(plans(id,gate),null);
  assert.equal(arrivalAt([0,1.3]),null);
});

test('Kangen wing has exactly one complete original guide-neutral reference, no focus/transfer/expanded reproduction',()=>{
  const k=cleanOpen('gagaku');
  assert.deepEqual(Object.keys(k),['station','family','lesson','cleanLabel','variants']);
  assert.equal(k.family,'kangen');assert.equal(k.lesson,'./kangen-winds.html');
  assert.match(k.cleanLabel,/原创合成/);
  assert.deepEqual(k.variants.map(v=>v.id),['reference']);
  const p=k.variants[0].plan;
  assert.deepEqual(p,kangenReference(KANGEN.guide));
  assert.notDeepEqual(p,kangenReference(KANGEN.transfer));
  assert.equal(p.seconds,7.92);assert.equal(p.events.length,22);
  assert.deepEqual(Object.fromEntries(['flute','reed','cluster'].map(v=>[v,p.events.filter(e=>e.voice===v).length])),{flute:12,reed:7,cluster:3});
  assert.ok(Object.isFrozen(k)&&Object.isFrozen(k.variants)&&Object.isFrozen(p)&&Object.isFrozen(p.events)&&p.events.every(Object.isFrozen));
  assert.throws(()=>{p.events[0].hz=44;},TypeError);
});

test('Noh wing has one existing guide-A excerpt in two full comparison phases with no hidden marker, cut or score',()=>{
  const n=cleanOpen('noh');
  assert.equal(n.family,'noh');assert.equal(n.lesson,'./noh-phrase-weave.html');
  assert.match(n.cleanLabel,/并非能乐表演/);
  assert.deepEqual(n.variants.map(v=>v.id),['before','probe']);
  assert.deepEqual(n.variants[0].plan,nohBefore(NOH.guide,{take:'A'}));
  assert.deepEqual(n.variants[1].plan,nohProbe(NOH.guide,{take:'A'}));
  assert.notDeepEqual(n.variants[1].plan,nohProbe(NOH.guide,{take:'B'}));
  for(const v of n.variants){
    assert.equal(v.plan.seconds,6.4);
    assert.equal(v.plan.events.length,12);
    assert.equal(v.plan.events.filter(e=>e.voice==='pulse').length,5);
    assert.equal(v.plan.events.filter(e=>e.voice==='token').length,7);
    assert.ok(v.plan.events.every(e=>e.kind!=='marker'&&e.start>=0&&e.end<=v.plan.seconds));
    assert.ok(Object.isFrozen(v)&&Object.isFrozen(v.plan.events));
  }
  const docs=JSON.stringify(n);
  for(const forbidden of ['checks','score','watcher','reconstruct','transfer','followingTake','witnesses'])assert.equal(docs.includes(forbidden),false);
});
