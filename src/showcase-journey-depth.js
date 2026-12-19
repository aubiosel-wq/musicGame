import {buildShowcaseWorldMesh,getShowcaseWorldArchitecture,showcaseWorldProjectionMatrix} from './showcase-journey-world.js';

// A static optional sibling canvas. The old 2D layer owns route, keyboard,
// avatar, station faces, and hits; this one never reads or mutates those.
const LIMIT=Object.freeze({css:4096,axis:1536,pixels:1048576,dpr:1.5,samples:4194304,vertices:120000});
const STRIDE=7,MATERIALS=10,LANTERNS=8;
const vert=`#version 300 es
precision highp float;
layout (location=0) in vec3 position;
layout (location=1) in vec3 normal;
layout (location=2) in float materialId;
uniform mat4 camera;
out vec3 world;
out vec3 n;
flat out int m;
void main(){
 world=position;
 n=normal;
 m=int(materialId+.5);
 gl_Position=camera*vec4(position,1.);
}`;
const frag=`#version 300 es
precision highp float;
precision highp int;
in vec3 world;
in vec3 n;
flat in int m;
uniform vec4 palette[10];
uniform vec3 keyAt,keyColor,fillAt,fillColor;
uniform vec3 lampAt[8],lampColor[8];
uniform int lampCount;
out vec4 result;
vec3 incident(vec3 at,vec3 emission,vec3 norm,float energy,float spread){
 vec3 path=at-world;
 float d=max(.025,dot(path,path));
 return emission*(energy*max(0.,dot(norm,path*inversesqrt(d)))/(1.+d*spread));
}
float softSeam(float u,float limit){
 float z=min(fract(u),1.-fract(u)),width=max(.002,fwidth(u));
 return 1.-smoothstep(max(0.,limit-width),limit+width,z);
}
vec3 srgb(vec3 color){
 return mix(12.92*color,1.055*pow(max(color,vec3(.0031308)),vec3(1./2.4))-.055,step(vec3(.0031308),color));
}
void main(){
 int id=clamp(m,0,9);vec4 paint=palette[id];vec3 norm=normalize(n);
 float facing=.48+.055*norm.y+.025*norm.z;
 vec3 ambient=vec3(.88,.98,1.08)*facing;
 vec3 lit=ambient+incident(keyAt,keyColor,norm,.89,.035)+incident(fillAt,fillColor,norm,.40,.024);
 float warm=0.;
 for(int i=0;i<8;i++){
  if(i>=lampCount)break;
  lit+=incident(lampAt[i],lampColor[i],norm,.92,.69);
  vec3 dx=(lampAt[i]-world)*vec3(1.,.42,1.);
  warm+=max(0.,.11-dot(dx,dx)*.013);
 }
 vec3 surface=paint.rgb;
 if(id==3){
  // On layered bronze trim: a broad, shader-only directional sheen, no asset.
  surface*=.96+.085*abs(norm.x)+.047*max(0.,norm.y);
 } else if(id==0){
  // Quiet fine separations. Fading the texture at small screen sizes avoids moire.
  float along=world.z/1.92+.5*mod(floor(world.x/.95),2.);
  float across=world.x/.95;
  float clarity=1.-smoothstep(.22,.68,max(fwidth(across),fwidth(along)));
  float seam=max(softSeam(across,.010),softSeam(along,.008));
  surface*=1.-seam*.08*clarity;
 } else if(id==6){
  surface*=.87+.13*abs(norm.z);
 }
 vec3 radiance=surface*(lit+vec3(.16,.072,.023)*warm);
 radiance+=paint.a*surface;
 float layer=smoothstep(0.9,10.,abs(world.z+1.2))*.19;
 radiance=mix(radiance,vec3(.035,.055,.063),layer);
 vec3 rgb=srgb(clamp(radiance,vec3(.013,.019,.024),vec3(.89)));
 result=vec4(rgb,1.);
}`;
const cleanNumber=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
const validVec=(v,lo,hi)=>Array.isArray(v)&&v.length===3&&v.every(n=>cleanNumber(n,lo,hi));
let worldData,meshData;
function world(){
 if(worldData)return worldData;
 const a=getShowcaseWorldArchitecture();
 if(!Array.isArray(a?.materials)||a.materials.length!==MATERIALS||
  !a.materials.every((v,i)=>v.id===i&&validVec(v.linearTint,0,1)&&cleanNumber(v.emissive,0,2)))throw Error('Showcase material table');
 const lights=a.lights,lamps=lights?.lanterns;
 const validLight=l=>l&&validVec(l.position,-99,99)&&validVec(l.color,0,3);
 if(!validLight(lights?.key)||!validLight(lights?.fill)||!Array.isArray(lamps)||!lamps.length||lamps.length>LANTERNS||!lamps.every(validLight))throw Error('Showcase light table');
 const materials=Float32Array.from(a.materials.flatMap(m=>[...m.linearTint,m.emissive]));
 const position=new Float32Array(LANTERNS*3),emission=new Float32Array(LANTERNS*3);
 lamps.forEach((l,i)=>{position.set(l.position,i*3);emission.set(l.color,i*3);});
 const ground=a.stats?.floorVertices;
 if(!Number.isInteger(ground)||ground<3||ground%3)throw Error('Showcase base pass range');
 worldData={materials,key:lights.key,fill:lights.fill,position,emission,count:lamps.length,ground};
 return worldData;
}
function mesh(){
 if(!meshData){
  const m=buildShowcaseWorldMesh();
  if(!(m instanceof Float32Array)||m.length<3*STRIDE||m.length%(3*STRIDE)||m.length>LIMIT.vertices*STRIDE||!m.every(Number.isFinite))throw Error('Showcase mesh');
  meshData=m;
 }
 return meshData;
}
function viewport(input){
 const {width,height,dpr=1}=input??{};
 if(!cleanNumber(width,1,LIMIT.css)||!cleanNumber(height,1,LIMIT.css)||!Number.isFinite(dpr)||dpr<=0)return null;
 return {width,height,dpr:Math.min(LIMIT.dpr,Math.max(.5,dpr))};
}
function buildShader(gl,type,source){
 const sh=gl.createShader(type);if(!sh)throw Error('Showcase shader unavailable');
 try{
  gl.shaderSource(sh,source);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error('Showcase shader rejected');
  return sh;
 }catch(error){gl.deleteShader(sh);throw error;}
}
export function mountShowcaseDepth(canvas,{onState}={}){
 let mode='cold',disposed=false,gl=null,resources=null,key='',last=null,notification=0;
 function signal(next){
  if(disposed||mode===next)return;
  mode=next;
  const token=++notification;
  if(typeof onState==='function')queueMicrotask(()=>{
   if(!disposed&&token===notification&&mode===next)onState(next);
  });
 }
 function free(useGl){
  if(useGl&&gl&&resources){
   try{
    gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.useProgram(null);
    if(resources.vao)gl.deleteVertexArray(resources.vao);
    if(resources.buffer)gl.deleteBuffer(resources.buffer);
    if(resources.program)gl.deleteProgram(resources.program);
   }catch{/* A retiring native context may already have been lost. */}
  }
  resources=null;key='';
 }
 function lost(event){
  if(disposed||mode==='unavailable')return;
  event?.preventDefault();
  free(false);signal('lost');
 }
 function gone(){try{return Boolean(gl?.isContextLost());}catch{return false;}}
 function restored(){
  if(disposed||mode!=='lost')return;
  mode='cold';
  // The previous explicit opt-in owns one recovery draw. No scheduled loop.
  if(last)render(last);
 }
 function prepare(){
  gl??=canvas?.getContext?.('webgl2',{alpha:false,depth:true,stencil:false,antialias:true,
   premultipliedAlpha:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
  if(!gl)return false;
  if(gone()){lost();return false;}
  const screen=gl.getParameter(gl.MAX_VIEWPORT_DIMS),buf=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),samples=gl.getParameter(gl.SAMPLES);
  const maxX=Math.min(LIMIT.axis,screen?.[0],buf),maxY=Math.min(LIMIT.axis,screen?.[1],buf),
   maxArea=samples>1?Math.min(LIMIT.pixels,Math.floor(LIMIT.samples/samples)):LIMIT.pixels;
  if(![maxX,maxY,maxArea].every(x=>Number.isFinite(x)&&x>=1))return false;
  const scene=world(),data=mesh(),vertices=data.length/STRIDE;
  if(scene.ground>=vertices)return false;
  resources={maxX,maxY,maxArea,program:null,buffer:null,vao:null,matrix:null,vertices,ground:scene.ground};
  let vs,fs;
  try{
   vs=buildShader(gl,gl.VERTEX_SHADER,vert);fs=buildShader(gl,gl.FRAGMENT_SHADER,frag);
   const program=resources.program=gl.createProgram();if(!program)return false;
   gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))return false;
  }finally{if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);}
  const {program}=resources;
  const buffer=resources.buffer=gl.createBuffer(),vao=resources.vao=gl.createVertexArray();
  const loc=name=>{
   const value=gl.getUniformLocation(program,name);
   if(value===null)throw Error('Showcase shader binding');
   return value;
  };
  resources.matrix=loc('camera');
  if(!vao||!buffer)return false;
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  for(const [i,n,offset] of [[0,3,0],[1,3,3],[2,1,6]]){
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,STRIDE*4,offset*4);
  }
  gl.useProgram(program);
  gl.uniform4fv(loc('palette[0]'),scene.materials);
  gl.uniform3fv(loc('keyAt'),scene.key.position);gl.uniform3fv(loc('keyColor'),scene.key.color);
  gl.uniform3fv(loc('fillAt'),scene.fill.position);gl.uniform3fv(loc('fillColor'),scene.fill.color);
  gl.uniform3fv(loc('lampAt[0]'),scene.position);gl.uniform3fv(loc('lampColor[0]'),scene.emission);
  gl.uniform1i(loc('lampCount'),scene.count);
  return true;
 }
 function fail(){
  if(disposed)return false;
  if(gone()){lost();return false;}
  free(true);signal('unavailable');return false;
 }
 function render(input){
  if(disposed||mode==='unavailable')return false;
  const request=viewport(input);if(!request)return false;
  last=request;
  if(mode==='lost')return false;
  try{
   if(gone()){lost();return false;}
   if(!resources&&!prepare())return mode==='lost'?false:fail();
   const {width,height,dpr}=request,{maxX,maxY,maxArea,vao,program,matrix,vertices,ground}=resources;
   const pixel=Math.min(dpr,maxX/width,maxY/height,Math.sqrt(maxArea/(width*height)));
   const w=Math.max(1,Math.floor(width*pixel)),h=Math.max(1,Math.floor(height*pixel));
   const stamp=[width,height,w,h].join('/');
   if(mode==='ready'&&stamp===key&&canvas.width===w&&canvas.height===h)return true;
   const mat=showcaseWorldProjectionMatrix(width,height);
   if(!(mat instanceof Float32Array)||mat.length!==16||!mat.every(Number.isFinite))return fail();
   if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
   gl.viewport(0,0,w,h);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);
   gl.clearColor(.106,.178,.215,1.);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.useProgram(program);gl.bindVertexArray(vao);gl.uniformMatrix4fv(matrix,false,mat);
   // Keep exact legacy screen coordinates: its stylized camera center is
   // below the walking plane. Give the resolved base its own color pass so
   // it cannot hide elevated architectural surfaces behind a depth write.
   gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.drawArrays(gl.TRIANGLES,0,ground);
   gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.drawArrays(gl.TRIANGLES,ground,vertices-ground);
   if(gone()){lost();return false;}
   if(gl.getError()!==gl.NO_ERROR||gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)return fail();
   key=stamp;signal('ready');return true;
  }catch{return fail();}
 }
 canvas?.addEventListener?.('webglcontextlost',lost);
 canvas?.addEventListener?.('webglcontextrestored',restored);
 function destroy(){
  if(disposed)return;
  disposed=true;notification++;
  canvas?.removeEventListener?.('webglcontextlost',lost);
  canvas?.removeEventListener?.('webglcontextrestored',restored);
  free(!gone());last=null;
  if(gl&&canvas){canvas.width=1;canvas.height=1;}
  gl=null;mode='disposed';
 }
 return {render,destroy};
}
