import test from 'node:test';
import assert from 'node:assert/strict';
import {getCorridor,walkAt} from '../src/koto-practice-corridor-model.js';
import {projectKotoPracticeCorridor,hitKotoPracticeCorridor} from '../src/koto-practice-corridor-scene.js';
import {getKotoCorridorArchitecture,buildKotoCorridorMesh,corridorClipPoint,corridorProjectionMatrix} from '../src/koto-practice-corridor-architecture.js';

const near=(a,b,epsilon=1e-5)=>assert.ok(Math.abs(a-b)<epsilon,`${a} != ${b} (ε=${epsilon})`);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const diff=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const times=(m,v)=>[0,1,2,3].map(i=>m[i]*v[0]+m[i+4]*v[1]+m[i+8]*v[2]+m[i+12]*v[3]);
const rect=s=>({minX:s.min[0],maxX:s.max[0],minZ:s.min[2],maxZ:s.max[2]});
const byId=(list,id)=>list.find(x=>x.id===id);

function lineIntersects([a,b],r){
 let lo=0,hi=1;
 for(const [axis,min,max] of [['x',r.minX,r.maxX],['z',r.minZ,r.maxZ]]){
  const start=a[axis],delta=b[axis]-start;
  if(delta===0){if(start<min||start>max)return false;continue;}
  const s=(min-start)/delta,t=(max-start)/delta;
  lo=Math.max(lo,Math.min(s,t));hi=Math.min(hi,Math.max(s,t));
  if(hi<lo)return false;
 }
 return true;
}
function segmentRectangleDistance([a,b],r){
 if(lineIntersects([a,b],r))return 0;
 const dir=[b.x-a.x,b.z-a.z],pRect=p=>Math.hypot(Math.max(0,r.minX-p.x,p.x-r.maxX),Math.max(0,r.minZ-p.z,p.z-r.maxZ));
 const closest=[];
 for(const x of [r.minX,r.maxX])for(const z of [r.minZ,r.maxZ]){
  const p=[x-a.x,z-a.z],t=Math.max(0,Math.min(1,dot(p,dir)/dot(dir,dir)));
  closest.push(Math.hypot(p[0]-t*dir[0],p[1]-t*dir[1]));
 }
 return Math.min(pRect(a),pRect(b),...closest);
}

test('original visual floor and immutable architecture are not the logical floor or an extra rule',()=>{
 const a=getKotoCorridorArchitecture(),m=getCorridor();
 assert.deepEqual(a.visualFloor,{minX:-5.15,maxX:5.15,minZ:-2.54,maxZ:6.1,topY:0});
 assert.deepEqual(a.walkable,{...m.floor,avatarRadius:.22});
 assert.notEqual(a.visualFloor.maxX,a.walkable.maxX);
 assert.deepEqual(a.stationFootprints,m.stations.map(({id,obstacle})=>({id,...obstacle})));
 assert.throws(()=>{a.solids[0].min[0]=0;},TypeError);
 assert.throws(()=>{a.stationFootprints[0].minX=0;},TypeError);
 assert.throws(()=>{a.materials[0].linearTint[0]=0;},TypeError);
 assert.throws(()=>{a.lights.rearCove.position[0]=4;},TypeError);
 assert.ok(a.materials.every((m,i)=>m.id===i&&m.linearTint.every(k=>k>0&&k<1)));
 assert.ok(a.lights.rearCove.position[2]<0&&a.lights.frontFill.position[2]>0);
});

test('only decorative layers cross the old route, with swept-avatar margins for every segment',()=>{
 const a=getKotoCorridorArchitecture(),m=getCorridor();
 assert.equal(a.propKeepouts.length,2);
 assert.deepEqual(a.propKeepouts.map(({minZ,maxZ,maxY})=>[minZ,maxZ,maxY]),[[2.36,2.6,1.066],[2.36,2.6,1.066]]);
 const build=a.solids.filter(s=>s.max[1]>.01);
 assert.equal(build.length,a.solids.length-9); // deck, fascia, rim, inlay, five raised-≤7mm thresholds
 const blockers=[...a.stationFootprints,...a.propKeepouts,...build.map(rect)];
 for(const edge of m.edges){
  const segment=edge.map(id=>byId(m.nodes,id));
  for(const p of segment){
   assert.ok(p.x-a.walkable.minX>a.walkable.avatarRadius&&a.walkable.maxX-p.x>a.walkable.avatarRadius);
   assert.ok(p.z-a.walkable.minZ>a.walkable.avatarRadius&&a.walkable.maxZ-p.z>a.walkable.avatarRadius);
  }
  for(const r of blockers)assert.ok(segmentRectangleDistance(segment,r)>a.walkable.avatarRadius,
   `Contact along ${edge.join('/')} with ${JSON.stringify(r)}`);
 }
 // Selected station endpoints, including the fully navigable crossover, are
 // still the canonical old model's actual approach, not the bench itself.
 const across=walkAt('press','release',100);
 assert.deepEqual(across.path.map(x=>x.id),['press','west','junction','east','release']);
 assert.deepEqual(across.position,byId(m.stations,'release').approach);
});

test('panels have physical recess, support depth and an unchanged low side silhouette',()=>{
 const {solids}=getKotoCorridorArchitecture(),panel=byId(solids,'paper-3'),column=byId(solids,'back-column-3');
 assert.equal(panel.material,6);assert.equal(byId(solids,'paper-4').material,6);
 assert.equal(byId(solids,'paper-1').material,4);
 assert.equal(solids.filter(s=>/^paper-\d$/.test(s.id)).length,8);
 assert.ok(panel.max[2]<byId(solids,'paper-crossbar-3-1').min[2]);
 assert.ok(column.max[2]-column.min[2]>.17);
 assert.ok(byId(solids,'rear-eave').max[2]-byId(solids,'rear-eave').min[2]>.45);
 assert.ok(solids.filter(s=>s.id.includes('side-post')).every(s=>s.max[2]<=1.125&&s.max[1]<1.55));
 assert.ok(solids.filter(s=>s.max[1]>.01).every(s=>s.max[1]<=1.94));
 const floor=getKotoCorridorArchitecture().visualFloor;
 assert.ok(solids.every(({min,max})=>min[0]>=floor.minX&&max[0]<=floor.maxX&&min[2]>=floor.minZ&&max[2]<=floor.maxZ));
 assert.equal(byId(solids,'front-rim').max[2],floor.maxZ);
 assert.equal(new Set(solids.map(s=>s.id)).size,solids.length);
 assert.ok(solids.every(s=>s.min.every((x,i)=>Number.isFinite(x)&&Number.isFinite(s.max[i])&&x<s.max[i])));
});

test('compact mesh is complete, outward-wound and detached from each returned buffer',()=>{
 const {solids,stats}=getKotoCorridorArchitecture(),mesh=buildKotoCorridorMesh();
 assert.ok(mesh instanceof Float32Array);
 assert.equal(mesh.length,stats.vertices*7);assert.equal(stats.triangles,solids.length*12);
 assert.ok(mesh.byteLength<120000&&mesh.every(Number.isFinite));
 assert.deepEqual([...new Set(mesh.filter((_,i)=>i%7===6))].sort(),[0,1,2,3,4,5,6]);
 for(const [s,solid] of solids.entries()){
  const center=solid.min.map((v,i)=>(v+solid.max[i])/2);
  for(let t=0;t<12;t++){
   const k=(s*12+t)*21,points=[0,7,14].map(i=>Array.from(mesh.slice(k+i,k+i+3)));
   const n=Array.from(mesh.slice(k+3,k+6));
   assert.equal(dot(n,n),1);
   assert.ok(dot(cross(diff(points[1],points[0]),diff(points[2],points[0])),n)>0);
   assert.ok(dot(diff(points[0],center),n)>0);
   for(const [i,pt] of points.entries()){
    assert.deepEqual(Array.from(mesh.slice(k+i*7+3,k+i*7+6)),n);
    assert.equal(mesh[k+i*7+6],solid.material);
    assert.ok(pt.every((v,d)=>Math.abs(v-solid.min[d])<1e-6||Math.abs(v-solid.max[d])<1e-6));
   }
  }
 }
 const copy=buildKotoCorridorMesh();
 assert.notEqual(mesh.buffer,copy.buffer);
 const first=copy[0];mesh[0]=99;
 assert.equal(copy[0],first);assert.equal(buildKotoCorridorMesh()[0],first);
});

test('old projection is recovered across landscape, mobile, awkward aspect ratios and every navigation landmark',()=>{
 const data=getCorridor();
 const solids=getKotoCorridorArchitecture().solids;
 const landmarks=[...solids.flatMap(s=>[s.min,s.max]),...data.nodes.flatMap(q=>[[q.x,0,q.z],[q.x,.56,q.z]]),
  ...data.stations.map(q=>q.id==='listening'?[q.x,1.52,q.obstacle.maxZ]:[q.x,.9,q.z]),[-1.17,1.03,2.48],[1.17,1.03,2.48],[.261,.47,-1.229]];
 for(const [width,height] of [[320,350],[390,447],[641,370],[700,418],[900,580.25],[1440,670],[366.375,768]]){
  const p=projectKotoPracticeCorridor(width,height,data),matrix=corridorProjectionMatrix(p);
  assert.ok(matrix instanceof Float32Array&&matrix.length===16);
  for(const [x,y,z] of landmarks){
   const expected=p.point(x,y,z),actual=times(matrix,[x,y,z,1]),direct=corridorClipPoint(p,x,y,z);
   near(actual[3],expected.d,3e-6);
   for(let i=0;i<4;i++)near(actual[i],direct[i],4e-6);
   near(width*(1+actual[0]/actual[3])/2,expected.x,.00012);
   near(height*(1-actual[1]/actual[3])/2,expected.y,.00012);
   assert.ok(Math.abs(actual[2]/actual[3])<1);
  }
  // Interaction still uses the old CSS-pixel chip boxes and none of the
  // GL clip dimensions, world obstacles, or buffer density.
  for(const target of p.targets){
   assert.ok(target.w>=44&&target.h>=44);
   assert.equal(hitKotoPracticeCorridor(p,target.x,target.y),target);
   const s=byId(data.stations,target.id);
   assert.deepEqual(target.anchor,s.id==='listening'?p.point(s.x,1.52,s.obstacle.maxZ):p.point(s.x,.9,s.z));
   assert.ok(target.left>=0&&target.right<=width&&target.top>=0&&target.bottom<=height);
   for(const other of p.targets.filter(q=>q!==target))
    assert.ok(target.right<other.left||target.left>other.right||target.bottom<other.top||target.top>other.bottom,'targets never mask one another');
  }
  assert.equal(hitKotoPracticeCorridor(p,width*.5,4),null);
  const classic={...data,stations:data.stations.filter(s=>s.id!=='listening')};
  assert.deepEqual(p.targets.slice(0,3),projectKotoPracticeCorridor(width,height,classic).targets);
 }
});

test('non-affine perspective divide remains real and only signed camera depth sorts occlusion',()=>{
 const p=projectKotoPracticeCorridor(390,470,getCorridor()),m=corridorProjectionMatrix(p);
 const a=times(m,[0,0,6,1]),b=times(m,[0,0,-2,1]),c=times(m,[0,0,2,1]);
 assert.ok(a[3]<c[3]&&c[3]<b[3]);
 assert.ok(a[2]/a[3]<c[2]/c[3]&&c[2]/c[3]<b[2]/b[3]);
 assert.notEqual((a[1]/a[3]+b[1]/b[3])/2,c[1]/c[3]);
});

test('invalid coordinates, invalid CSS dimensions and unavailable projection fail closed',()=>{
 for(const p of [null,{}, {w:Infinity,h:470,point:()=>({x:0,y:0,d:10})},
  {w:390,h:-1,point:()=>({x:0,y:0,d:10})},
  {w:390,h:470,point:()=>({x:0,y:0,d:0})},
  {w:390,h:470,point:()=>({x:NaN,y:0,d:10})},
  {w:390,h:470,point:()=>{throw Error('unavailable');}}]){
  assert.equal(corridorProjectionMatrix(p),null);
  assert.equal(corridorClipPoint(p,0,0,0),null);
 }
 assert.equal(corridorClipPoint(projectKotoPracticeCorridor(390,470),Infinity,0,0),null);
});
