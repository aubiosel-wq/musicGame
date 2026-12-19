// Static, original timber and paper architecture, separate from the corridor's
// authoritative Canvas controls, obstacle model, station props, path and avatar.
import {getCorridor} from './koto-practice-corridor-model.js';

const xMin=-5.15,xMax=5.15,zMin=-2.54,zMax=6.10,near=2,far=40,stride=7;
const depthScale=(far+near)/(far-near),depthBias=-2*far*near/(far-near);
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.values(value).forEach(freeze);Object.freeze(value);
 }
 return value;
};
const MATERIALS=[
 {id:0,name:'deck',linearTint:[.46,.30,.19]},
 {id:1,name:'inlay',linearTint:[.56,.43,.25]},
 {id:2,name:'dark-timber',linearTint:[.23,.146,.095]},
 {id:3,name:'timber',linearTint:[.42,.285,.175]},
 {id:4,name:'paper',linearTint:[.63,.59,.43]},
 {id:5,name:'lattice',linearTint:[.33,.257,.159]},
 {id:6,name:'central-paper',linearTint:[.77,.68,.46]},
];
const LIGHTS={
 frontFill:{position:[-3.7,5.4,4.25],color:[.65,.78,.67]},
 rearCove:{position:[.3,2.45,-1.90],color:[1,.70,.36]},
};

function buildArchitecture(){
 const solids=[];
 const solid=(id,x0,y0,z0,x1,y1,z1,material)=>solids.push({id,min:[x0,y0,z0],max:[x1,y1,z1],material});
 const seam=zMax-.018;
 solid('deck',xMin,-.14,zMin,xMax,0,seam,0);
 solid('front-fascia',xMin,-.14,seam,xMax,-.030,zMax,2);
 solid('front-rim',xMin,-.030,seam,xMax,0,zMax,3);
 solid('aisle-inlay',-.515,0,-.44,.515,.004,6,1);
 for(const [i,z] of [5.92,5.83,3.35,1.60,-.40].entries())
  solid('aisle-threshold-'+i,-.55,.0043,z-.012,.55,.007,z+.012,5);

 // Freestanding real depth members in the rear/perimeter rather than any
 // additional obstacle in the existing walkable aisle.
 solid('rear-plinth',xMin,0,zMin,xMax,.146,zMin+.21,2);
 solid('rear-sill',xMin,.145,zMin,xMax,.195,zMin+.16,3);
 solid('rear-frieze',xMin,1.633,zMin,xMax,1.809,zMin+.242,2);
 solid('rear-eave',xMin,1.810,zMin,xMax,1.94,zMin+.455,3);
 solid('rear-eave-edge',xMin,1.808,zMin+.455,xMax,1.844,zMin+.482,5);
 solid('rear-cove-strip',xMin+.31,1.737,zMin+.244,xMax-.31,1.763,zMin+.273,1);
 const bay=(xMax-xMin)/8;
 for(let i=0;i<8;i++){
  const a=xMin+i*bay,b=a+bay,mid=(a+b)/2;
  solid('paper-'+i,a+.056,.192,zMin,b-.056,1.641,zMin+.037,i===3||i===4?6:4);
  solid('paper-mullion-'+i,mid-.018,.175,zMin+.038,mid+.018,1.642,zMin+.079,5);
  for(const [r,y] of [.56,1,1.43].entries())
   solid('paper-crossbar-'+i+'-'+r,a+.047,y-.013,zMin+.039,b-.047,y+.013,zMin+.084,5);
 }
 for(let i=0;i<=8;i++){
  const x=xMin+i*bay,a=Math.max(xMin,x-.052),b=Math.min(xMax,x+.052);
  solid('back-column-'+i,a,.135,zMin,b,1.809,zMin+.173,3);
  solid('back-column-cap-'+i,Math.max(xMin,x-.071),1.569,zMin+.075,
   Math.min(xMax,x+.071),1.637,zMin+.20,2);
 }
 for(const side of [-1,1]){
  const label=side<0?'west':'east',ox=side<0?xMin:xMax-.099,ix=side<0?xMin+.152:xMax-.053;
  const beam=(name,a,b,y0,y1,z0,z1,material)=>{
   const cl=l=>Math.max(xMin,Math.min(xMax,l));
   solid(label+'-'+name,cl(a),y0,z0,cl(b),y1,z1,material);
  };
  beam('plinth',ox-.018,ix+.055,0,.132,zMin+.17,1.105,2);
  beam('lower-infill',ox,ix-.018,.132,.54,zMin+.192,1.075,5);
  // Low, receding side lintels stop before the benches.
  for(const [i,[z0,z1,h]] of [[zMin+.19,-1.66,1.52],[-1.66,-.72,1.40],[-.72,.22,1.28],[.22,1.09,1.16]].entries()){
   beam('side-paper-'+i,ox,ix-.039,.54,h-.048,z0+.015,z1-.015,4);
   beam('side-lintel-'+i,ox-.008,ix+.028,h-.049,h,z0,z1,3);
   beam('side-post-'+i,ox-.014,ix+.031,.123,h+.018,z1-.063,z1+.017,3);
   beam('side-post-foot-'+i,ox-.021,ix+.047,.126,.199,z1-.079,z1+.033,2);
  }
 }
 const corridor=getCorridor();
 return freeze({
  solids,materials:MATERIALS,lights:LIGHTS,
  walkable:{...corridor.floor,avatarRadius:corridor.avatarRadius},
  visualFloor:{minX:xMin,maxX:xMax,minZ:zMin,maxZ:zMax,topY:0},
  stationFootprints:corridor.stations.map(({id,obstacle})=>({id,...obstacle})),
  // Physically unchanged Canvas props: conservatively bound full slatted
  // screen geometry, separate from playable bench footprints and GL solids.
  propKeepouts:[-1,1].map(side=>{
   const x=side*1.17;
   return {id:side<0?'west-aisle-screen':'east-aisle-screen',minX:x-.5,maxX:x+.5,minZ:2.36,maxZ:2.60,maxY:1.066};
  }),
  stats:{solids:solids.length,triangles:solids.length*12,vertices:solids.length*36,stride},
 });
}
const ARCHITECTURE=buildArchitecture();

export function getKotoCorridorArchitecture(){return ARCHITECTURE;}

// Non-indexed outward-wound triangles, hard face normals and per-solid
// material ID. Renderer may upload once and safely discard its own copy.
const FACES=[
 [[1,0,3,2],[0,0,-1]],[[4,5,6,7],[0,0,1]],
 [[0,4,7,3],[-1,0,0]],[[5,1,2,6],[1,0,0]],
 [[3,7,6,2],[0,1,0]],[[0,1,5,4],[0,-1,0]],
];
const TRI=[0,1,2,0,2,3];
export function buildKotoCorridorMesh(){
 const vertices=new Float32Array(ARCHITECTURE.stats.vertices*stride);
 let head=0;
 for(const {min:[l,b,n],max:[r,t,f],material} of ARCHITECTURE.solids){
  const corners=[[l,b,n],[r,b,n],[r,t,n],[l,t,n],[l,b,f],[r,b,f],[r,t,f],[l,t,f]];
  for(const [face,[nx,ny,nz]] of FACES)for(const i of TRI){
   const [x,y,z]=corners[face[i]];
   vertices[head++]=x;vertices[head++]=y;vertices[head++]=z;
   vertices[head++]=nx;vertices[head++]=ny;vertices[head++]=nz;vertices[head++]=material;
  }
 }
 return vertices;
}

function validProjection(p){
 return p&&typeof p.point==='function'&&Number.isFinite(p.w)&&p.w>0&&Number.isFinite(p.h)&&p.h>0;
}
function clip(p,x,y,z){
 const q=p.point(x,y,z);
 if(!q||!Number.isFinite(q.x)||!Number.isFinite(q.y)||!Number.isFinite(q.d)||q.d<=0)return null;
 const homogeneous=[(q.x*2/p.w-1)*q.d,(1-q.y*2/p.h)*q.d,depthScale*q.d+depthBias,q.d];
 return homogeneous.every(Number.isFinite)?homogeneous:null;
}
export function corridorClipPoint(p,x,y,z){
 if(!validProjection(p)||![x,y,z].every(Number.isFinite))return null;
 try{return clip(p,x,y,z);}catch{return null;}
}
export function corridorProjectionMatrix(p){
 if(!validProjection(p))return null;
 try{
  // Undo only the authoritative scene's perspective divide. The product
  // of its image offset and original positive view depth is affine, so
  // four basis samples recover its camera exactly without a parallel lens
  // or new CSS layout rule. OpenGL's Y goes up; Canvas CSS Y goes down.
  const origin=clip(p,0,0,0),x=clip(p,1,0,0),y=clip(p,0,1,0),z=clip(p,0,0,1);
  if(!origin||!x||!y||!z)return null;
  const matrix=new Float32Array([
   ...x.map((v,i)=>v-origin[i]),...y.map((v,i)=>v-origin[i]),...z.map((v,i)=>v-origin[i]),...origin,
  ]);
  return matrix.every(Number.isFinite)?matrix:null;
 }catch{return null;}
}
