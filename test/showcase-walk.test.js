import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STOPS,newShowcase,recordShowcase} from '../src/showcase-journey-model.js';
import {showcaseWalkGeometry,showcaseWalkAt,createShowcaseWalk,updateShowcaseWalk,showcaseWalkArrived} from '../src/showcase-walk-model.js';

const token='0123456789abcdef01234567', other='76543210fedcba9876543210';
const routes=[newShowcase(token)];
for(const stop of STOPS)routes.push(recordShowcase(routes.at(-1),token,stop.id));
for(const route of routes){Object.freeze(route.done);Object.freeze(route);}
const route=routes[0];
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} not ${b}`);
const start=(r=route,w=createShowcaseWalk(r))=>updateShowcaseWalk(r,w,{kind:'start'});
const advance=(r,w,distance)=>updateShowcaseWalk(r,w,{kind:'advance',distance});
const centerDistance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// Independent slab intersection: expanding each axis box by the walking
// radius is a conservative swept-circle obstructor even around its corners.
function hitsExpandedRect(a,b,rect,pad){
  let lo=0,hi=1;
  for(const [axis,minimum,maximum] of [['x',rect.minX-pad,rect.maxX+pad],['z',rect.minZ-pad,rect.maxZ+pad]]){
    const delta=b[axis]-a[axis];
    if(!delta){if(a[axis]<minimum||a[axis]>maximum)return false;continue;}
    const p=(minimum-a[axis])/delta,q=(maximum-a[axis])/delta;
    lo=Math.max(lo,Math.min(p,q));hi=Math.min(hi,Math.max(p,q));
    if(lo>hi)return false;
  }
  return true;
}
const obstacles=[
  {minX:-4.29,maxX:-2.11,minZ:.8,maxZ:1.3},
  {minX:-1.09,maxX:1.09,minZ:-.22,maxZ:.28},
  {minX:2.11,maxX:4.29,minZ:.8,maxZ:1.3}
];

test('three mirrored/canonical paths begin at the same hub and avoid every swept doorway obstacle',()=>{
  const g=showcaseWalkGeometry();
  assert.deepEqual(g.hub,{x:0,z:6.4});
  assert.deepEqual(g.aisle,{x:0,z:4.8});
  assert.equal(g.avatarRadius,.24);
  assert.deepEqual(g.doors.map(d=>[d.index,d.stopId,d.x,d.z]),[
    [0,'contour-relay',-3.2,.82],[1,'tie-engraving',0,-.2],[2,'arrangement-atelier',3.2,.82]
  ]);
  assert.deepEqual(g.doors.map(d=>d.approach),[{x:-3.2,z:1.6},{x:0,z:.6},{x:3.2,z:1.6}]);
  for(const d of g.doors){
    assert.deepEqual(d.path[0],g.hub);
    assert.deepEqual(d.path[1],g.aisle);
    assert.deepEqual(d.path.at(-1),d.approach);
    assert.equal(d.path.length-1,d.segmentLengths.length);
    let length=0;
    for(let i=1;i<d.path.length;i++){
      const a=d.path[i-1],b=d.path[i];
      assert(a.z>b.z,'segments progress toward the room, not through it');
      assert(obstacles.every(o=>!hitsExpandedRect(a,b,o,g.avatarRadius)));
      close(d.segmentLengths[i-1],centerDistance(a,b));
      length+=centerDistance(a,b);
    }
    for(const p of d.path){
      assert(p.x>g.floor.minX+g.avatarRadius&&p.x<g.floor.maxX-g.avatarRadius);
      assert(p.z>g.floor.minZ+g.avatarRadius&&p.z<g.floor.maxZ-g.avatarRadius);
    }
    close(d.length,length);
  }
  close(g.doors[1].length,5.8);
  close(g.doors[0].length,6.716115858035133);
  assert.equal(g.doors[0].length,g.doors[2].length);
  assert.deepEqual(g.doors[0].path.map(({x,z})=>[Math.abs(x),z]),g.doors[2].path.map(({x,z})=>[x,z]));
});

test('segment sampling is continuous in world distance and interpolates instead of jumping door flags',()=>{
  const g=showcaseWalkGeometry();
  for(const d of g.doors){
    let sum=0;
    for(const [j,spanLength] of d.segmentLengths.entries()){
      const a=d.path[j],b=d.path[j+1];
      const start=showcaseWalkAt(d.index,sum), middle=showcaseWalkAt(d.index,sum+spanLength*.5);
      assert.deepEqual(start.position,a);
      close(middle.position.x,(a.x+b.x)/2);close(middle.position.z,(a.z+b.z)/2);
      assert.equal(middle.segmentIndex,j);close(middle.segmentProgress,.5);
      sum+=spanLength;
      const end=showcaseWalkAt(d.index,sum);
      assert.deepEqual(end.position,b);
      close(end.progress,sum/d.length);
    }
    assert.deepEqual(showcaseWalkAt(d.index,1000).position,d.approach);
  }
  assert.equal(showcaseWalkAt(3,1),null);
  assert.equal(showcaseWalkAt(0,-.5),null);
  assert.equal(showcaseWalkAt(0,Infinity),null);
});

test('only advancing movement reaches the ordered current station; attempts to preview an alternate are inert',()=>{
  for(const [i,r] of routes.slice(0,3).entries()){
    const reference={token,done:r.done};
    const create=createShowcaseWalk({...r,preview:(i+1)%3});
    assert.equal(create.station,i);
    assert.equal(create.stopId,STOPS[i].id);
    assert(!create.arrived&&create.status==='idle');
    assert.equal(advance(r,create,5).distance,0);
    const begun=updateShowcaseWalk(r,create,{kind:'start',preview:(i+1)%3,station:(i+1)%3,done:routes[3].done});
    assert(begun.status==='walking'&&!showcaseWalkArrived(r,begun));
    let moved=advance(r,begun,2.4);
    assert(moved.progress>0&&moved.progress<1&&moved.segmentIndex>=1);
    assert.deepEqual(moved.position,showcaseWalkAt(i,2.4).position);
    for(let tries=0;tries<1000&&moved.status==='walking';tries++)moved=advance(r,moved,.015);
    assert(showcaseWalkArrived(r,moved));
    assert.deepEqual(moved.position,showcaseWalkGeometry().doors[i].approach);
    assert.deepEqual(r,reference);
  }
});

test('pause freezes interpolation, resume continues; cancel never opens and reset returns explicitly to hub',()=>{
  const a=advance(route,start(),3.25);
  const paused=updateShowcaseWalk(route,a,{kind:'stop'});
  assert.equal(paused.status,'paused');
  assert.deepEqual(paused.position,a.position);
  assert.deepEqual(advance(route,paused,10),paused);
  const resumed=start(route,paused);
  assert.equal(resumed.status,'walking');
  assert.equal(resumed.distance,a.distance);
  assert.deepEqual(resumed.position,a.position);
  const cancelled=updateShowcaseWalk(route,resumed,{kind:'cancel'});
  assert.equal(cancelled.status,'cancelled');
  assert.deepEqual(cancelled.position,a.position);
  assert.deepEqual(advance(route,cancelled,50),cancelled);
  assert.deepEqual(start(route,cancelled),cancelled);
  const reset=updateShowcaseWalk(route,cancelled,{kind:'reset'});
  assert.deepEqual(reset.position,showcaseWalkGeometry().hub);
  assert.equal(reset.status,'idle');
  assert.equal(reset.distance,0);
  const arrived=advance(route,start(route,reset),20);
  const annul=updateShowcaseWalk(route,arrived,{kind:'cancel'});
  assert(!showcaseWalkArrived(route,annul)&&annul.status==='cancelled');
});

test('stale session, real next stop, invalid prefix and completion revoke old walking state',()=>{
  const arrived=advance(route,start(),100);
  assert(showcaseWalkArrived(route,arrived));
  for(const changed of [{token:other,done:[]},routes[1]]){
    assert(!showcaseWalkArrived(changed,arrived));
    const g=advance(changed,arrived,10);
    assert.equal(g.status,'idle');
    assert.deepEqual(g.position,showcaseWalkGeometry().hub);
    assert.equal(g.distance,0);
  }
  for(const invalid of [null,undefined,'{',routes[3],{token,done:Array(1)},{token,done:['tie-engraving']}]) {
    assert.equal(createShowcaseWalk(invalid).status,'unavailable');
    const g=updateShowcaseWalk(invalid,arrived,{kind:'start'});
    assert.equal(g.station,null);
    assert(!showcaseWalkArrived(invalid,arrived));
  }
});

test('cosmetic arrival flags, mismatched path data and invalid movement do not qualify',()=>{
  const w=advance(route,start(),3.2);
  assert(!showcaseWalkArrived(route,{...w,status:'arrived',arrived:true}));
  const a=advance(route,w,10);
  assert(!showcaseWalkArrived(route,{...a,position:showcaseWalkGeometry().hub}));
  assert(!showcaseWalkArrived(route,{...a,totalDistance:1,distance:1}));
  assert(!showcaseWalkArrived(route,{...a,station:2}));
  for(const invalid of [-1,0,Infinity,NaN,{},'1'])assert.deepEqual(advance(route,w,invalid),w);
  assert.deepEqual(advance(route,a,1),a);
});

test('geometry/position arrays are detached and no route effects or navigation fields are created',()=>{
  const g=showcaseWalkGeometry();
  g.hub.z=100;g.doors[0].path[1].x=99;g.doors[0].segmentLengths[0]=999;
  assert.deepEqual(showcaseWalkGeometry().hub,{x:0,z:6.4});
  assert.deepEqual(showcaseWalkGeometry().doors[0].path[1],{x:0,z:4.8});
  const before=JSON.stringify(route), p=showcaseWalkAt(0,1.2), w=advance(route,start(),2.1);
  p.position.x=999;w.position.z=999;
  assert.notEqual(showcaseWalkAt(0,1.2).position.x,999);
  const a=advance(route,w,1); // structurally corrupted snapshot should not resume motion
  assert.equal(a.status,'idle');
  assert.deepEqual(a.position,showcaseWalkGeometry().hub);
  assert(!Object.hasOwn(a,'href')&&!Object.hasOwn(a,'done')&&!Object.hasOwn(a,'award'));
  assert.equal(JSON.stringify(route),before);
});
