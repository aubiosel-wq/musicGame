// Original static concert foyer. All navigation, events, door identity,
// hit boxes and dynamic markers remain in the existing Showcase scene.
import { showcaseWalkGeometry } from './showcase-walk-model.js';

const STRIDE=7;
const NEAR=4;
const FAR=36;
const Z_SCALE=(FAR+NEAR)/(FAR-NEAR);
const Z_BIAS=-2*FAR*NEAR/(FAR-NEAR);

function freezeTree(value){
  if(value && typeof value==='object' && !Object.isFrozen(value)){
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

const materials=[
  {id:0,name:'basalt-floor',linearTint:[.22,.29,.31],emissive:0},
  {id:1,name:'quiet-aisle-inlay',linearTint:[.245,.335,.345],emissive:0},
  {id:2,name:'dark-structure',linearTint:[.13,.19,.22],emissive:0},
  {id:3,name:'aged-bronze',linearTint:[.50,.35,.205],emissive:.025},
  {id:4,name:'pale-column-stone',linearTint:[.36,.415,.407],emissive:0},
  {id:5,name:'smoke-blue-wall',linearTint:[.195,.252,.279],emissive:0},
  {id:6,name:'frosted-glass',linearTint:[.37,.457,.454],emissive:.06},
  {id:7,name:'amber-lantern',linearTint:[.89,.59,.25],emissive:.47},
  {id:8,name:'ribbed-ceiling',linearTint:[.16,.205,.239],emissive:0},
  {id:9,name:'muted-guide-metal',linearTint:[.36,.391,.333],emissive:.018},
];
const lights={
  key:{position:[-4.8,4.25,-.85],color:[1,.78,.54]},
  fill:{position:[4.9,3.45,6.8],color:[.55,.76,.87]},
  lanterns:[],
};

function makeWorld(){
  const route=showcaseWalkGeometry();
  const ground=[], structure=[], guideStrips=[];
  const solid=(group,id,kind,min,max,material,bevel=0)=>group.push({id,kind,min,max,material,bevel});
  const floor=(id,min,max,material,bevel=0)=>solid(ground,id,'ground',min,max,material,bevel);
  const body=(id,kind,min,max,material,bevel=0)=>solid(structure,id,kind,min,max,material,bevel);
  const {minX,maxX,minZ,maxZ}=route.floor;
  floor('basalt-deck',[minX,-.18,minZ],[maxX,0,maxZ],0);
  floor('aisle-runner',[-1.19,0,1.20],[1.19,.006,8.25],1,.12);
  floor('stage-apron',[-4.43,0,-1.84],[4.43,.005,1.57],1,.34);
  for(const side of [-1,1]){
    const [left,right]=side<0?[-7.81,-7.67]:[7.67,7.81];
    floor('deck-rim-'+side,[left,.004,minZ+.10],[right,.012,maxZ-.09],2);
    const [runnerNear,runnerFar]=side<0?[-1.18,-1.14]:[1.14,1.18];
    floor('runner-seam-'+side,[runnerNear,.007,2.06],[runnerFar,.012,8.14],3);
  }
  for(const [i,z] of [.55,2.13,3.70,5.34,7.01,8.28].entries())
    floor('paver-seam-'+i,[-7.66,.002,z],[7.66,.003,z+.017],5);
  const included=new Set();
  for(const door of route.doors){
    const points=door.path;
    for(let i=1;i<points.length;i++){
      const from=points[i-1],to=points[i];
      const key=from.x+'/'+from.z+'>'+to.x+'/'+to.z;
      if(included.has(key))continue;
      included.add(key);
      guideStrips.push({id:'guide-'+guideStrips.length,kind:'guide',from:[from.x,from.z],to:[to.x,to.z],
        width:.058,bottomY:.013,topY:.019,material:9});
    }
  }

  // All new raised bodies are in the perimeter or already within a door
  // footprint. The lines on the floor are flush architectural decoration.
  body('rear-shell','wall',[-8,.0,8.83],[8,4.83,9],5);
  body('rear-black-plinth','wall',[-8,0,8.41],[8,.23,8.83],2);
  body('rear-cove-rail','ceiling',[-8,4.09,8.44],[8,4.23,8.83],3);
  body('rear-cove-sill','ceiling',[-8,4.22,8.63],[8,4.29,8.84],2);
  for(let i=0;i<7;i++){
    const left=-7.77+i*2.22,right=left+2.11,mid=(left+right)/2;
    body('rear-bay-'+i,'wall',[left,.34,8.71],[right,4.04,8.831],i===2||i===4?6:5,.045);
    body('rear-bay-sill-'+i,'wall',[left,.31,8.57],[right,.39,8.75],4);
    body('rear-bay-frame-'+i,'wall',[mid-.025,.44,8.665],[mid+.025,3.97,8.72],2);
    for(const [j,y] of [1.22,2.10,3.05].entries())
      body('rear-crosspiece-'+i+'-'+j,'wall',[left+.08,y-.014,8.665],[right-.08,y+.014,8.722],2);
  }
  for(const side of [-1,1]){
    const x0=side<0?-8:7.81,x1=side<0?-7.81:8;
    const ix0=side<0?-7.89:7.72,ix1=side<0?-7.72:7.89;
    body('return-wall-'+side,'wall',[x0,.0,-2.85],[x1,4.83,8.83],5);
    body('return-plinth-'+side,'wall',[ix0,0,-2.82],[ix1,.245,8.83],2);
    body('return-belt-'+side,'wall',[ix0,2.8,-2.82],[ix1,2.86,8.83],4);
    for(const [i,z0] of [-2.5,-.28,1.94,4.16,6.38].entries()){
      body('side-acoustic-panel-'+side+'-'+i,'wall',[ix0,.38,z0],[ix1,2.55,z0+1.68],i%2?4:5,.045);
      body('side-panel-sill-'+side+'-'+i,'wall',[ix0,.345,z0],[ix1,.416,z0+1.68],2);
    }
  }
  body('ceiling-field','ceiling',[-8,4.81,-2.94],[8,5.02,8.91],8);
  for(const [i,z] of [-2.58,-.23,2.18,4.75,7.26].entries()){
    body('ceiling-rib-'+i,'ceiling',[-7.99,4.55,z-.077],[7.99,4.84,z+.077],2);
    body('ceiling-bronze-edge-'+i,'ceiling',[-7.96,4.545,z-.034],[7.96,4.577,z+.034],3);
  }

  for(const side of [-1,1])for(const [depth,[absX,z,height]] of [[5.22,1.62,4.57],[6.36,5.60,4.57]].entries()){
    const x=side*absX, id='column-'+(side<0?'west':'east')+'-'+depth;
    const block=(suffix,kind,cx,cy,cz,rx,ry,rz,material,bevel=0)=>
      body(id+'-'+suffix,kind,[cx-rx,cy-ry,cz-rz],[cx+rx,cy+ry,cz+rz],material,bevel);
    block('shoe','column',x,.125,z,.36,.125,.36,2,.08);
    block('base-edge','column',x,.275,z,.315,.031,.315,3,.063);
    block('shaft','column',x,(height+.30)*.5,z,.235,(height-.30)*.5,.235,4,.075);
    block('capital','column',x,height-.12,z,.335,.16,.335,2,.060);
    block('capital-rim','column',x,height-.28,z,.290,.035,.290,3,.058);
    const lampX=x-side*.305, lampY=2.24, lampZ=z-.09;
    block('lantern-mount','lantern',lampX,lampY,lampZ,.10,.267,.15,2,.036);
    block('lantern-amber','lantern',lampX-side*.092,lampY,lampZ,.051,.176,.112,7,.033);
    block('lantern-cap','lantern',lampX-side*.078,lampY+.187,lampZ,.093,.029,.137,3,.038);
    block('lantern-foot','lantern',lampX-side*.078,lampY-.187,lampZ,.093,.029,.137,3,.038);
    lights.lanterns.push({id,position:[lampX-side*.19,lampY,lampZ-.04],color:[1,.58,.27]});
  }

  for(const door of route.doors){
    const {index,x,z,obstacle}=door;
    // Existing Canvas face and the 44px native hit geometry remain untouched.
    // Trim never intrudes into the swept approach. Equal static per-door tint.
    const lo=obstacle.minZ+.08, hi=obstacle.maxZ-.03;
    for(const side of [-1,1]){
      const sx=x+side*.997;
      body('portal-'+index+'-post-'+side,'portal',[sx-.064,.07,lo],[sx+.064,2.16,hi],2,.020);
      body('portal-'+index+'-gasket-'+side,'portal',[sx-.034,.17,lo-.012],[sx+.034,2.05,hi],3,.015);
    }
    body('portal-'+index+'-lintel','portal',[x-1.052,2.70,lo],[x+1.052,2.92,hi],2,.035);
    body('portal-'+index+'-lintel-inset','portal',[x-.78,2.776,lo-.009],[x+.78,2.805,hi],3,.012);
    body('portal-'+index+'-lintel-cap','portal',[x-.98,2.92,lo],[x+.98,3.025,hi],4,.031);
  }

  const trianglesFor=(solid)=>solid.bevel>0?28:12;
  const floorTriangles=ground.reduce((sum,solid)=>sum+trianglesFor(solid),0)+guideStrips.length*12;
  const triangles=floorTriangles+structure.reduce((sum,solid)=>sum+trianglesFor(solid),0);
  return freezeTree({
    materials,lights,solids:[...ground,...structure],guideStrips,
    doorAnchors:route.doors.map(({index,stopId,x,z,approach,obstacle})=>
      ({index,stopId,position:[x,1.1,z],approach,obstacle})),
    walkable:{...route.floor,avatarRadius:route.avatarRadius,hub:route.hub,aisle:route.aisle},
    stats:{solids:ground.length+structure.length,triangles,vertices:triangles*3,stride:STRIDE,floorVertices:floorTriangles*3},
  });
}

const world=makeWorld();
export function getShowcaseWorldArchitecture(){return world;}

function bevelRing(min,max,bevel) {
  const [l,,n]=min,[r,,f]=max;
  if(!bevel)return [[l,n],[r,n],[r,f],[l,f]];
  // Each face gets its actual outward normal, including the four chamfers.
  const b=Math.min(bevel,(r-l)*.49,(f-n)*.49);
  return [[l+b,n],[r-b,n],[r,n+b],[r,f-b],[r-b,f],[l+b,f],[l,f-b],[l,n+b]];
}

function unpackRail({from:[ax,az],to:[bx,bz],width}) {
  const dx=bx-ax,dz=bz-az,scale=width/(2*Math.hypot(dx,dz));
  const x=-dz*scale,z=dx*scale;
  return [[ax-x,az-z],[bx-x,bz-z],[bx+x,bz+z],[ax+x,az+z]];
}

export function buildShowcaseWorldMesh() {
  const data=new Float32Array(world.stats.vertices*STRIDE);
  let write=0;
  const vertex=([x,z],y,[nx,ny,nz],material)=>{
    data[write++]=x;data[write++]=y;data[write++]=z;
    data[write++]=nx;data[write++]=ny;data[write++]=nz;data[write++]=material;
  };
  function extrude(ring,minY,maxY,material){
    const bottom=[0,-1,0],top=[0,1,0],m=ring.length;
    for(let i=1;i<m-1;i++){
      vertex(ring[0],minY,bottom,material);vertex(ring[i],minY,bottom,material);vertex(ring[i+1],minY,bottom,material);
      vertex(ring[0],maxY,top,material);vertex(ring[i+1],maxY,top,material);vertex(ring[i],maxY,top,material);
    }
    for(let i=0;i<m;i++){
      const a=ring[i],b=ring[(i+1)%m],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
      const normal=[dz/length,0,-dx/length];
      vertex(b,minY,normal,material);vertex(a,minY,normal,material);vertex(a,maxY,normal,material);
      vertex(b,minY,normal,material);vertex(a,maxY,normal,material);vertex(b,maxY,normal,material);
    }
  }
  const emit=(solid)=>extrude(bevelRing(solid.min,solid.max,solid.bevel),solid.min[1],solid.max[1],solid.material);
  world.solids.filter(({kind})=>kind==='ground').forEach(emit);
  for(const strip of world.guideStrips)extrude(unpackRail(strip),strip.bottomY,strip.topY,strip.material);
  world.solids.filter(({kind})=>kind!=='ground').forEach(emit);
  return data;
}

export function showcaseWorldProjectionMatrix(w,h) {
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return null;
  const s=13*Math.min(w/13,h/7.4);
  const sx=2*(s/w),sy=2*(s/h);
  // Turn Canvas CSS Y into GL Y without changing the old projection center
  // or pseudo-lens. Clip W is the old denominator, and only Z is a new
  // depth mapping. The ground UI batch is intentionally drawn first without
  // writing depth; this oblique original lens looks upward from below y=0.
  const result=new Float32Array([
    sx,0,0,0,
    0,sy,0,0,
    0,-.04-.42*sy,Z_SCALE,1,
    0,-.52,13*Z_SCALE+Z_BIAS,13,
  ]);
  return result.every(Number.isFinite)?result:null;
}
