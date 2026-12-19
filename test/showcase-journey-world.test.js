import assert from 'node:assert/strict';
import test from 'node:test';
import { showcaseWalkGeometry,showcaseWalkAt } from '../src/showcase-walk-model.js';
import { projectShowcaseWalk,showcaseTargets } from '../src/showcase-journey-scene.js';
import { buildShowcaseWorldMesh,getShowcaseWorldArchitecture,showcaseWorldProjectionMatrix } from '../src/showcase-journey-world.js';

const WORLD_DOORS=[[-3.2,1.1,.82],[0,1.1,-.2],[3.2,1.1,.82]];
const VIEWPORTS=[[320,308],[390,356],[1240,365],[1440,480],[700,220],[1,1]];
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const cross=([ax,ay,az],[bx,by,bz])=>[ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx];
const close=(a,b,e=2e-4)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b);

function clip(matrix,pos){
  return Array.from({length:4},(_,i)=>dot([...pos,1],[matrix[i],matrix[4+i],matrix[8+i],matrix[12+i]]));
}
function screen(matrix,w,h,pos){
  const p=clip(matrix,pos);
  return [(p[0]/p[3]+1)*w/2,(1-p[1]/p[3])*h/2];
}

test('immutable architecture consumes exact existing walk floor, three door/hit centers, approach and route segments',()=>{
  const original=showcaseWalkGeometry();
  const a=getShowcaseWorldArchitecture();
  assert.deepEqual(a.doorAnchors.map(({position})=>position),WORLD_DOORS);
  assert.deepEqual(a.doorAnchors.map(({index,stopId,approach,obstacle})=>({index,stopId,approach,obstacle})),
    original.doors.map(({index,stopId,approach,obstacle})=>({index,stopId,approach,obstacle})));
  assert.deepEqual(a.walkable,{...original.floor,avatarRadius:original.avatarRadius,hub:original.hub,aisle:original.aisle});
  const edges=new Set();
  for(const {path} of original.doors)for(let i=1;i<path.length;i++)
    edges.add([path[i-1].x,path[i-1].z,path[i].x,path[i].z].join(':'));
  assert.deepEqual(new Set(a.guideStrips.map(({from,to})=>[...from,...to].join(':'))),edges);
  assert.equal(a.guideStrips.length,edges.size);
  assert.ok(a.guideStrips.every(({width,topY})=>width<original.avatarRadius && topY<.025));
  assert.ok(Object.isFrozen(a)&&Object.isFrozen(a.doorAnchors[2].position)&&Object.isFrozen(a.solids[0].min));
  assert.ok(!JSON.stringify(a).includes('arrived')&&!JSON.stringify(a).includes('overtone-showcase-journey-v1'));
});

test('float32 matrix aligns world markers, native CSS hit centers, and entire authoritative walk trajectory',()=>{
  const {doors}=showcaseWalkGeometry();
  for(const [w,h] of VIEWPORTS){
    const matrix=showcaseWorldProjectionMatrix(w,h);
    assert.ok(matrix instanceof Float32Array&&matrix.length===16);
    const original=showcaseTargets(w,h);
    for(const [index,center] of WORLD_DOORS.entries()){
      const [x,y]=screen(matrix,w,h,center);
      close(x,original[index].px);close(y,original[index].py);
      close(x,(original[index].left+original[index].right)*.5);
      close(y,(original[index].top+original[index].bottom)*.5);
      assert.equal(original[index].w,44);assert.equal(original[index].h,44);
    }
    for(const {index,length} of doors)for(let j=0;j<=37;j++){
      const point=showcaseWalkAt(index,length*j/37).position;
      const {px,py}=projectShowcaseWalk(w,h,point);
      const [x,y]=screen(matrix,w,h,[point.x,0,point.z]);
      close(x,px);close(y,py);
    }
    const [x,y]=screen(matrix,w,h,[1.6,2.22,6.2]);
    const f=Math.min(w/13,h/7.4)*13/(6.2+13);
    close(x,w*.5+1.6*f);close(y,h*.52+(.42*6.2-2.22)*f);
  }
});

test('new OpenGL depth increases with original positive view denominator and rejects degenerate CSS sizes',()=>{
  const matrix=showcaseWorldProjectionMatrix(390,410);
  const near=clip(matrix,[0,0,-9]);
  const far=clip(matrix,[0,0,23]);
  assert.deepEqual([near[2]/near[3],far[2]/far[3]],[-1,1]);
  let previous=-1;
  for(const z of [-3,-.2,.82,1.62,5.6,8.83,9]){
    const [,,d,w]=clip(matrix,[4.5,2.24,z]);
    close(w,z+13);
    assert.ok(d/w>previous&&d/w<1);
    previous=d/w;
  }
  for(const size of [[0,300],[320,0],[-1,300],[NaN,300],[320,Infinity],['320',200]])
    assert.equal(showcaseWorldProjectionMatrix(...size),null);
});

function hitsExpandedBox(a,b,box,radius){
  let lo=0,hi=1;
  for(const [key,index] of [['x',0],['z',2]]){
    const v=a[key], d=b[key]-v, min=box.min[index]-radius,max=box.max[index]+radius;
    if(d===0){
      if(v<min||v>max)return false;
    }else{
      const values=[(min-v)/d,(max-v)/d].sort((x,y)=>x-y);
      lo=Math.max(lo,values[0]);hi=Math.min(hi,values[1]);
      if(lo>hi)return false;
    }
  }
  return true;
}

test('caps, screen furniture and doorway trim never enter the unchanged swept walkable position',()=>{
  const world=getShowcaseWorldArchitecture();
  const geometry=showcaseWalkGeometry();
  const raisedBodies=world.solids.filter(({kind,min})=>kind!=='ground'&&min[1]<1.08);
  assert.ok(raisedBodies.some(({kind})=>kind==='column')&&raisedBodies.some(({kind})=>kind==='portal'));
  for(const {path} of geometry.doors)for(let i=1;i<path.length;i++)for(const solid of raisedBodies)
    assert.equal(hitsExpandedBox(path[i-1],path[i],solid,geometry.avatarRadius),false,solid.id);
  for(const {index,obstacle} of geometry.doors){
    const trim=world.solids.filter(({id})=>id.startsWith('portal-'+index+'-'));
    assert.ok(trim.length>=6);
    for(const {min,max} of trim){
      assert.ok(min[0]>=obstacle.minX&&max[0]<=obstacle.maxX);
      assert.ok(min[2]>=obstacle.minZ&&max[2]<=obstacle.maxZ);
    }
    assert.deepEqual(trim.map(({material})=>material),[2,3,2,3,2,3,4]);
  }
  const shafts=world.solids.filter(({id})=>/^column-.*-shaft$/.test(id));
  assert.equal(shafts.length,4);
  assert.deepEqual(shafts.map(({min,max})=>Math.round((min[2]+max[2])*50)).sort((a,b)=>a-b),[162,162,560,560]);
  for(const {position,color} of world.lights.lanterns){
    assert.ok(position.every(Number.isFinite)&&Math.abs(position[0])>4.5);
    assert.ok(color[0]>color[1]&&color[1]>color[2]);
  }
  assert.deepEqual(world.materials.filter(({emissive})=>emissive>.1).map(({id})=>id),[7]);
});

test('bounded deterministic interleaved render mesh uses valid materials, finite geometry and properly wound faces',()=>{
  const a=getShowcaseWorldArchitecture(), stats=a.stats;
  const mesh=buildShowcaseWorldMesh(),another=buildShowcaseWorldMesh();
  assert.equal(stats.stride,7);
  assert.equal(mesh.length,stats.vertices*stats.stride);
  assert.equal(stats.vertices,stats.triangles*3);
  assert.ok(stats.triangles>1000&&stats.triangles<4000);
  assert.ok(stats.floorVertices>0&&stats.floorVertices%3===0&&stats.floorVertices<stats.vertices/3);
  assert.deepEqual(mesh,another);
  assert.notStrictEqual(mesh,another);
  mesh[0]=999;
  assert.notEqual(another[0],999);
  const materials=new Set(a.materials.map(({id})=>id));
  for(let k=0;k<another.length;k+=21){
    const row=(i)=>Array.from(another.slice(k+i*7,k+(i+1)*7));
    const t=[row(0),row(1),row(2)];
    assert.ok(t.every((row)=>row.every(Number.isFinite)&&materials.has(row[6])));
    assert.ok(t.every((row)=>row[6]===t[0][6]));
    const [p,q,r]=t.map((row)=>row.slice(0,3)),normal=t[0].slice(3,6);
    assert.ok(t.every((row)=>dot(row.slice(3,6),normal)>1-1e-6));
    assert.ok(dot(cross(sub(q,p),sub(r,p)),normal)>0);
    assert.ok(Math.abs(dot(normal,normal)-1)<1e-6);
    if(k/7<stats.floorVertices)assert.ok(t.every((row)=>row[1]<.025));
  }
  const rest=another.subarray(stats.floorVertices*7);
  assert.ok(rest.some((v,i)=>i%7===1&&v>4.8));
  assert.equal(a.lights.lanterns.length,4);
});
