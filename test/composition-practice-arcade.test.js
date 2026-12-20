import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceMove,cancelMove,enterArcade,getArcade,getDirectLinks,getView,moveDirection,openDoor,startMove,
} from '../src/composition-practice-arcade-model.js';

const PLACES={
  entry:[0,5.65],concourse:[0,3.45],row:[-3.8,.74],phase:[0,-.98],spectrum:[3.8,.74],curriculum:[0,6.55],
};
const CHOICES={
  entry:{north:'concourse',south:'curriculum'},
  concourse:{south:'entry',west:'row',north:'phase',east:'spectrum'},
  row:{east:'concourse'},phase:{south:'concourse'},spectrum:{west:'concourse'},curriculum:{north:'entry'},
};
const PATHS=[
  ['entry','concourse',[],786],
  ['entry','curriculum',[],322],
  ['concourse','row',[[-3,2.55]],1826],
  ['concourse','phase',[[.99,2.67],[1.01,.33],[.60,-.63]],1907],
  ['concourse','spectrum',[[3,2.55]],1826],
];
const DOORS={
  row:{kind:'practice',point:[-3.8,-.42],href:'./row-mirror-gallery.html'},
  phase:{kind:'practice',point:[0,-2.20],href:'./phase-walk-studio.html'},
  spectrum:{kind:'practice',point:[3.8,-.42],href:'./spectral-voicing-studio.html'},
  curriculum:{kind:'reference',point:[0,7.35],href:'./composition-study-wing.html'},
};
const STEPS={
  entry:[],concourse:['concourse'],curriculum:['curriculum'],row:['concourse','row'],
  phase:['concourse','phase'],spectrum:['concourse','spectrum'],
};
const pair=({x,z})=>[x,z];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
function closePair(a,b){
  close(a[0],b[0]);close(a[1],b[1]);
}
function walkTo(state,id){
  const moving=startMove(state,id);
  assert.ok(moving);
  return advanceMove(moving,getView(moving).moving.durationMs);
}
function reach(id){
  return STEPS[id].reduce((state,next)=>walkTo(state,next),enterArcade());
}
function routeMap(){
  return Object.fromEntries(PATHS.flatMap(([a,b,knees,duration])=>{
    const points=[PLACES[a],...knees,PLACES[b]];
    return [[a+'>'+b,{points,duration}],[b+'>'+a,{points:points.slice().reverse(),duration}]];
  }));
}

// Independent oracle maps elapsed time to actual length, not to a fraction
// of a waypoint's array length. Facing is the normalised current tangent.
function pose(points,fraction){
  const rods=points.slice(1).map((point,i)=>Math.hypot(point[0]-points[i][0],point[1]-points[i][1]));
  const total=rods.reduce((a,b)=>a+b,0);
  let distance=total*fraction;
  for(let i=0;i<rods.length;i++){
    const length=rods[i];
    if(distance<length||i===rods.length-1){
      const begin=points[i],end=points[i+1],drift=end.map((value,j)=>value-begin[j]);
      return {position:begin.map((value,j)=>value+drift[j]*(distance/length)),facing:drift.map((d)=>d/length),
        total,segmentIndex:i,segmentProgress:distance/length};
    }
    distance-=length;
  }
}

test('cold arrival exposes exactly two common-concourse choices and no scene data or room doorway can be restored',()=>{
  const cold=enterArcade('spectrum');
  const v=getView(cold);
  assert.equal(v.id,'entry');
  assert.deepEqual(pair(v.position),[0,5.65]);
  assert.deepEqual(pair(v.facing),[0,-1]);
  assert.equal(v.door,null);
  assert.deepEqual(Object.fromEntries(v.moves.map(({direction,id})=>[direction,id])),CHOICES.entry);
  for(const id of Object.keys(DOORS))assert.equal(openDoor(cold,id),null);
  assert.equal(startMove(cold,'row'),null);
  assert.equal(startMove(cold,'spectrum'),null);
  const fake={id:'phase',position:{x:0,z:-.98},facing:{x:0,z:-1},motion:null};
  assert.equal(getView(fake),null);
  assert.equal(startMove(fake,'concourse'),null);
  assert.equal(openDoor(fake,'phase'),null);
  assert.equal(getView(structuredClone(reach('phase'))),null);
  assert.equal(JSON.stringify(reach('phase')),'{}');
  assert.equal(openDoor(cold,'./composition-study-wing.html'),null);
});

test('real signed floor, plinths and paths define a shared arcade without exposure of runtime href or progress',()=>{
  const venue=getArcade();
  assert.deepEqual(venue.floor,{minX:-5.7,maxX:5.7,minZ:-3.4,maxZ:8.25});
  assert.equal(venue.avatarRadius,.24);
  assert.deepEqual(Object.fromEntries(venue.waypoints.map(({id,position})=>[id,pair(position)])),PLACES);
  assert.deepEqual(venue.edges.map(({from,to,path,durationMs})=>[from,to,path.map(pair),durationMs]),
    PATHS.map(([a,b,knees,duration])=>[a,b,[PLACES[a],...knees,PLACES[b]],duration]));
  assert.deepEqual(venue.doors.map(({id,kind,position,approachThreshold})=>[id,kind,pair(position),approachThreshold]),
    Object.entries(DOORS).map(([id,{kind,point}])=>[id,kind,point,1.28]));
  assert.ok(Object.isFrozen(venue.edges[3].path[2]));
  assert.ok(Object.isFrozen(venue.floor));
  assert.ok(!JSON.stringify(venue).includes('.html'));
});

test('all ten legal crossings are shared exactly by direction buttons and direct projection picking',()=>{
  const oracle=routeMap();
  let edges=0;
  for(const [id,choices] of Object.entries(CHOICES)){
    const current=reach(id),view=getView(current);
    assert.deepEqual(Object.fromEntries(view.moves.map(({direction,id})=>[direction,id])),choices);
    for(const direction of ['north','east','south','west','ArrowUp','forward',null]){
      const next=choices[direction];
      const byArrow=moveDirection(current,direction);
      if(!next){assert.equal(byArrow,null);continue;}
      edges++;
      const signed=oracle[id+'>'+next];
      const byPick=startMove(current,next);
      assert.deepEqual(getView(byArrow),getView(byPick));
      assert.deepEqual(getView(byArrow).moving,{
        from:id,to:next,direction,durationMs:signed.duration,elapsedMs:0,
        distance:0,totalDistance:getView(byArrow).moving.totalDistance,segmentIndex:0,segmentProgress:0,
      });
      let previous=0;
      for(const fraction of [.03,.19,.28,.49,.67,.91,.994]){
        const ms=fraction*signed.duration;
        const s=advanceMove(byArrow,ms),actual=getView(s),expected=pose(signed.points,fraction);
        closePair(pair(actual.position),expected.position);
        closePair(pair(actual.facing),expected.facing);
        close(actual.moving.totalDistance,expected.total);
        close(actual.moving.segmentProgress,expected.segmentProgress);
        assert.equal(actual.moving.segmentIndex,expected.segmentIndex);
        assert.ok(actual.moving.distance>previous);
        assert.equal(actual.door,null);
        assert.deepEqual(actual.moves,[]);
        for(const name of Object.keys(DOORS))assert.equal(openDoor(s,name),null);
        assert.equal(moveDirection(s,direction),null);
        assert.equal(startMove(s,next),null);
        previous=actual.moving.distance;
      }
      const arrived=advanceMove(byArrow,signed.duration);
      assert.equal(getView(arrived).id,next);
      assert.deepEqual(pair(getView(arrived).position),PLACES[next]);
      assert.equal(getView(arrived).moving,null);
    }
    for(const suspect of Object.keys(PLACES).filter((next)=>!Object.values(choices).includes(next)))
      assert.equal(startMove(current,suspect),null);
  }
  assert.equal(edges,10);
});

test('legitimate explicit opening only at the stationary matching portal; proximity while walking does not authorize it',()=>{
  for(const [id,d] of Object.entries(DOORS)){
    const path=STEPS[id];
    const source=path.length===1?enterArcade():reach(path.at(-2));
    const started=startMove(source,id);
    const meta=getView(started).moving;
    const near=advanceMove(started,meta.durationMs-.05);
    const attempted=getView(near);
    assert.ok(Math.hypot(attempted.position.x-d.point[0],attempted.position.z-d.point[1])<1.28);
    assert.equal(attempted.door,null);
    assert.equal(openDoor(near,id),null);
    const arrived=advanceMove(near,meta.durationMs);
    const view=getView(arrived);
    assert.equal(view.door.id,id);
    assert.equal(view.door.kind,d.kind);
    assert.deepEqual(pair(view.door.position),d.point);
    assert.equal(openDoor(arrived,id),d.href);
    assert.ok(!Object.hasOwn(view.door,'href'));
    assert.match(d.href,/^\.\/[a-z-]+\.html$/);
    for(const other of Object.keys(DOORS))if(other!==id)assert.equal(openDoor(arrived,other),null);
    for(const suspect of [id+'?guide',id+'#passed',d.href,d.kind,'toString','__proto__',null])
      assert.equal(openDoor(arrived,suspect),null);
    const leaving=moveDirection(arrived,Object.keys(CHOICES[id])[0]);
    assert.equal(openDoor(leaving,id),null);
  }
  const direct=getDirectLinks();
  assert.ok(Object.isFrozen(direct)&&direct.every(Object.isFrozen));
  assert.deepEqual(direct.map(({id,kind,href})=>[id,kind,href]),Object.entries(DOORS).map(([id,d])=>[id,d.kind,d.href]));
  assert.ok(direct.every((d)=>Object.keys(d).sort().join(',')==='href,id,kind,label'));
  assert.equal(direct.find(({id})=>id==='curriculum').label,'作曲研习翼 · 课程证据');
});

test('cancellation, face direction, and invalid/out-of-order clock calls never restore or unlock a new room',()=>{
  const stationary=reach('concourse');
  const w=startMove(stationary,'phase');
  const advanced=advanceMove(w,400);
  for(const bad of [-1,399,NaN,Infinity,'400'])assert.equal(advanceMove(advanced,bad),null);
  assert.strictEqual(advanceMove(advanced,400),advanced);
  assert.equal(advanceMove(stationary,999),null);
  assert.equal(cancelMove(null),null);
  assert.strictEqual(cancelMove(stationary),stationary);
  const canceled=cancelMove(advanced);
  assert.deepEqual(getView(canceled),getView(stationary));
  assert.equal(openDoor(canceled,'phase'),null);
  assert.equal(advanceMove(canceled,4000),null);
  const reached=advanceMove(advanced,5e3);
  assert.deepEqual(pair(getView(reached).facing),[0,-1]);
  assert.equal(openDoor(reached,'phase'),DOORS.phase.href);
  const returning=moveDirection(reached,'south');
  assert.equal(openDoor(returning,'phase'),null);
  assert.equal(openDoor(cancelMove(returning),'phase'),DOORS.phase.href);
});

// Conservative swept-avatar certificate: if a segment lies outside the
// obstacle expanded as an L∞ box, it also lies outside the exact disk.
function intersects(a,b,box,radius){
  let low=0,high=1;
  for(const [i,axis] of ['X','Z'].entries()){
    const min=box['min'+axis]-radius,max=box['max'+axis]+radius,delta=b[i]-a[i];
    if(delta===0){
      if(a[i]<min||a[i]>max)return false;
    }else{
      const [lo,hi]=[(min-a[i])/delta,(max-a[i])/delta].sort((x,y)=>x-y);
      low=Math.max(low,lo);high=Math.min(high,hi);
      if(low>high)return false;
    }
  }
  return true;
}

test('authored bends really avoid every expanded column/plinth/portal while a central shortcut does not',()=>{
  const map=getArcade(),r=map.avatarRadius;
  const oracle=routeMap();
  assert.deepEqual(map.obstacles.slice(0,3),[
    {id:'central-process-plinth',kind:'plinth',minX:-.68,maxX:.68,minZ:.58,maxZ:1.68,height:.9},
    {id:'west-anthology-plinth',kind:'plinth',minX:-2.60,maxX:-1.38,minZ:.55,maxZ:1.40,height:.58},
    {id:'east-layers-plinth',kind:'plinth',minX:1.38,maxX:2.60,minZ:.55,maxZ:1.40,height:.58},
  ]);
  const floor=map.floor;
  for(const [key,{points}] of Object.entries(oracle)){
    for(const [x,z] of points)assert.ok(x>=floor.minX+r&&x<=floor.maxX-r&&z>=floor.minZ+r&&z<=floor.maxZ-r);
    for(let i=1;i<points.length;i++)for(const body of map.obstacles)
      assert.equal(intersects(points[i-1],points[i],body,r),false,key+' '+body.id);
  }
  assert.ok(intersects(PLACES.concourse,PLACES.phase,map.obstacles[0],r));
  assert.ok(intersects(PLACES.concourse,PLACES.row,map.obstacles[1],r));
  assert.ok(intersects(PLACES.concourse,PLACES.spectrum,map.obstacles[2],r));
});
