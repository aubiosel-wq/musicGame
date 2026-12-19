import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceMove,cancelMove,enterCorridor,getCorridor,getView,openDoor,startMove,
} from '../src/pedal-practice-corridor-model.js';

const GEOMETRY = {
  entry:[0,3.30],junction:[0,1.10],center:[-2.60,-.32],right:[2.60,-.32],
};
const ROUTES = {
  entry:['junction'],junction:['entry','center','right'],center:['junction'],right:['junction'],
};
const DOORS = {
  center:['./sostenuto-select-studio.html',[-2.60,-1.36]],
  right:['./damper-pedal-rail.html',[2.60,-1.36]],
};
const reconstruct = {
  entry:[],junction:['junction'],center:['junction','center'],right:['junction','right'],
};
const xy = ({x,z}) => [x,z];
const expectPoint = (p,expected) => expected.forEach((n,i)=>assert.ok(Math.abs(xy(p)[i]-n)<1e-11));
const duration = (a,b) => a==='entry'||b==='entry'?917:1235;

function reach(state,to) {
  const initial=getView(state);
  const walking=startMove(state,to);
  const elapsed=duration(initial.id,to);
  assert.ok(walking);
  return advanceMove(walking,elapsed);
}

function arrive(id) {
  return reconstruct[id].reduce((state,to)=>reach(state,to),enterCorridor());
}

test('cold entry has one honest connector, no door, and no direct branch entry or outside state', () => {
  const fresh=enterCorridor('right');
  const {id,label,position,moves,moving,door}=getView(fresh);
  assert.equal(id,'entry');
  assert.equal(label,'排练廊入口');
  assert.deepEqual(xy(position),GEOMETRY.entry);
  assert.deepEqual(moves.map(({id})=>id),['junction']);
  assert.deepEqual([moving,door,openDoor(fresh,'center'),openDoor(fresh,'right')],[null,null,null,null]);
  assert.equal(startMove(fresh,'center'),null);
  assert.equal(startMove(fresh,'right'),null);
  const impersonation={id:'center',moving:null};
  assert.equal(getView(impersonation),null);
  assert.equal(openDoor(impersonation,'center'),null);
  assert.equal(startMove(impersonation,'junction'),null);
  assert.equal(advanceMove(impersonation,9000),null);
  for(const target of ['',null,'toString','__proto__','./sostenuto-select-studio.html','#center','Right'])
    assert.equal(startMove(fresh,target),null);
});

test('public geometry stays immutable and scene gets no reachable-room URL until deliberate open', () => {
  const map=getCorridor();
  assert.deepEqual(map.floor,{minX:-4.2,maxX:4.2,minZ:-2.1,maxZ:4.05});
  assert.equal(map.walkerRadius,.24);
  assert.deepEqual(Object.fromEntries(map.waypoints.map(({id,position})=>[id,xy(position)])),GEOMETRY);
  assert.deepEqual(map.edges,[
    {from:'entry',to:'junction',durationMs:917},{from:'junction',to:'center',durationMs:1235},
    {from:'junction',to:'right',durationMs:1235},
  ]);
  for(const id of Object.keys(ROUTES)) {
    const state=arrive(id);
    const view=getView(state);
    assert.ok(Object.isFrozen(view)&&Object.isFrozen(view.moves)&&Object.isFrozen(view.position));
    assert.ok(!JSON.stringify(view).includes('.html'));
    assert.equal(JSON.stringify(state),'{}');
    assert.equal(getView(JSON.parse(JSON.stringify(state))),null);
    assert.equal(openDoor(structuredClone(state),id),null);
  }
  assert.ok(Object.isFrozen(map.obstacles[0]));
  assert.equal(JSON.stringify(map).includes('.html'),false);
});

test('every legal directed segment has a real monotone linear intermediate location and no instantaneous activation', () => {
  let count=0;
  for(const [id,neighbors] of Object.entries(ROUTES)) {
    const origin=arrive(id);
    assert.deepEqual(getView(origin).moves.map(({id})=>id),neighbors);
    for(const to of Object.keys(ROUTES)) {
      const segment=startMove(origin,to);
      if(!neighbors.includes(to)) {
        assert.equal(segment,null);
        continue;
      }
      count++;
      const span=duration(id,to);
      let walking=segment;
      assert.deepEqual(getView(walking).moving,{from:id,to,elapsedMs:0,durationMs:span});
      expectPoint(getView(walking).position,GEOMETRY[id]);
      for(const phase of [.17,.40,.65,.90,.999999]) {
        walking=advanceMove(walking,phase*span);
        const frame=getView(walking);
        const [start,end]=[GEOMETRY[id],GEOMETRY[to]];
        expectPoint(frame.position,start.map((p,i)=>p+(end[i]-p)*phase));
        assert.equal(frame.id,id);
        assert.equal(frame.door,null);
        assert.deepEqual(frame.moves,[]);
        for(const door of Object.keys(DOORS)) assert.equal(openDoor(walking,door),null);
      }
      const end=advanceMove(walking,span);
      assert.equal(getView(end).id,to);
      assert.equal(getView(end).moving,null);
      expectPoint(getView(end).position,GEOMETRY[to]);
    }
  }
  assert.equal(count,6);
});

test('both routes can be visited and retraced in sequence; only the matching stationary approach returns its bare href', () => {
  let state=enterCorridor();
  for(const id of ['entry','junction','center','junction','right','junction','center','junction','entry']) {
    if(getView(state).id!==id) state=reach(state,id);
    const view=getView(state);
    for(const [candidate,[href,position]] of Object.entries(DOORS)) {
      const wantsOpen=id===candidate;
      assert.equal(openDoor(state,candidate),wantsOpen?href:null);
      if(wantsOpen) {
        assert.deepEqual(xy(view.door.position),position);
        assert.equal(view.door.id,candidate);
        assert.ok(!Object.hasOwn(view.door,'href'));
        assert.match(href,/^\.\/[a-z-]+\.html$/);
      }
    }
    if(!Object.hasOwn(DOORS,id)) assert.equal(view.door,null);
    for(const forbidden of [id+'?case=transfer',id+'#passed',DOORS[id]?.[0],id.toUpperCase()])
      assert.equal(openDoor(state,forbidden),null);
  }
  assert.deepEqual(getView(state),getView(enterCorridor()));
});

test('start/departure, cancellation, duration cap, and illegal elapsed updates never authorize the destination', () => {
  const atCenter=arrive('center');
  const headingBack=startMove(atCenter,'junction');
  const mid=advanceMove(headingBack,400);
  assert.equal(openDoor(headingBack,'center'),null);
  assert.equal(openDoor(mid,'center'),null);
  assert.equal(startMove(mid,'right'),null);
  assert.equal(startMove(mid,'center'),null);
  assert.equal(advanceMove(mid,399),null);
  assert.equal(advanceMove(mid,'999'),null);
  assert.equal(advanceMove(mid,NaN),null);
  assert.equal(advanceMove(mid,Infinity),null);
  assert.strictEqual(advanceMove(mid,400),mid);
  const canceled=cancelMove(mid);
  assert.equal(getView(canceled).id,'center');
  assert.equal(openDoor(canceled,'right'),null);
  assert.equal(openDoor(canceled,'center'),DOORS.center[0]);
  assert.equal(advanceMove(canceled,9999),null);
  const overshoot=advanceMove(mid,1235+123);
  assert.equal(getView(overshoot).id,'junction');
  assert.equal(getView(overshoot).door,null);
  assert.equal(cancelMove(null),null);
  assert.strictEqual(cancelMove(overshoot),overshoot);
});

// Conservative capsule check: if the line segment cannot intersect any
// obstacle expanded as a closed L-infinity box by the avatar radius, it
// cannot intersect the smaller exact Euclidean swept disk either.
function lineHitsBox(a,b,rect,radius) {
  let lo=0,hi=1;
  for(const [i,axis] of ['X','Z'].entries()) {
    const bounds=[rect['min'+axis]-radius,rect['max'+axis]+radius];
    const delta=b[i]-a[i];
    if(delta===0){
      if(a[i]<bounds[0]||a[i]>bounds[1]) return false;
    } else {
      const [low,high]=bounds.map((n)=>(n-a[i])/delta).sort((x,y)=>x-y);
      lo=Math.max(lo,low); hi=Math.min(hi,high);
      if(lo>hi) return false;
    }
  }
  return true;
}

test('all physical routes and final door approach sight lines clear swept avatar collision boxes', () => {
  const {floor,obstacles,walkerRadius,edges}=getCorridor();
  const authored=[
    {id:'acoustic-screen',minX:-.78,maxX:.78,minZ:-1.68,maxZ:-.10},
    {id:'west-bench',minX:-3.85,maxX:-3.22,minZ:-.60,maxZ:.55},
    {id:'east-bench',minX:3.22,maxX:3.85,minZ:-.60,maxZ:.55},
  ];
  assert.deepEqual(obstacles,authored);
  const lines=[
    ...edges.map(({from,to})=>[GEOMETRY[from],GEOMETRY[to]]),
    ...Object.entries(DOORS).map(([id,[,location]])=>[GEOMETRY[id],location]),
  ];
  for(const [a,b] of lines) {
    for(const p of [a,b]) assert.ok(
      p[0]>=floor.minX+walkerRadius&&p[0]<=floor.maxX-walkerRadius&&
      p[1]>=floor.minZ+walkerRadius&&p[1]<=floor.maxZ-walkerRadius);
    for(const object of authored) assert.equal(lineHitsBox(a,b,object,walkerRadius),false,object.id);
  }
  assert.equal(lineHitsBox(GEOMETRY.center,GEOMETRY.right,authored[0],walkerRadius),true);
  assert.equal(startMove(arrive('center'),'right'),null);
});
