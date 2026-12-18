// Owns only backdrop materials. Learning paths/hits stay with the common overlay.
const VERTEX = `#version 300 es
precision highp float;
in vec3 aPosition;
in vec3 aNormal;
in vec2 aSurface;
in float aMaterial;
uniform vec4 uView; // width, height, scale, vanishing-plane offset
uniform vec2 uRoom;
uniform vec2 uTurns; // cos, sin
out vec2 vSurface;
out vec3 vWorld;
out vec3 vNormal;
flat out int vMaterial;
void main(){
 vec2 centered = aPosition.xz - uRoom * .5;
 vec2 rot = vec2(centered.x*uTurns.x-centered.y*uTurns.y, centered.y*uTurns.x+centered.x*uTurns.y);
 float depth=13.0-rot.y*.82+aPosition.y*.33;
 float sx=uView.x*.49+rot.x*uView.z*13.0/depth;
 float sy=uView.w+(rot.y*.40-aPosition.y*.92)*uView.z*13.0/depth;
 vec2 clipPixel=vec2(sx/uView.x*2.0-1.0,1.0-sy/uView.y*2.0);
 vec3 clip=vec3(clipPixel,(depth-13.0)/12.0);
 gl_Position=vec4(clip*depth,depth);
 vWorld=aPosition;vNormal=aNormal;vSurface=aSurface;vMaterial=int(aMaterial);
}`;
const FRAGMENT=`#version 300 es
precision highp float;
in vec2 vSurface;
in vec3 vWorld;
in vec3 vNormal;
flat in int vMaterial;
uniform float uCold;
uniform vec2 uRoom;
out vec4 pixel;
float n(vec2 v){return fract(sin(dot(v,vec2(12.9898,78.233)))*43758.5453);}
float groove(float x,float width){float f=fract(x);return 1.0-smoothstep(width,width+.11,min(f,1.0-f));}
void main(){
 vec3 color;
 float rough=1.0;
 vec2 q=vSurface;
 float grit=n(floor(q*128.0))-.5;
 if(vMaterial==0){
  float strip=groove(q.x*2.7,.022);
  float joint=groove(q.y*.57+floor(q.x*2.7)*.389,.017);
  float grain=sin(q.x*45.0+sin(q.y*1.4+q.x*.9)*1.8)*.045;
  vec3 wood=mix(vec3(.29,.23,.17),vec3(.14,.23,.26),uCold);
  color=wood*(1.18-strip*.35-joint*.19+grain+grit*.07+n(vec2(floor(q.x*2.7),4.0))*.26);
  rough=.39;
 } else if(vMaterial==1){
  vec3 lacquer=vec3(.40,.37,.33);
  float slat=groove(q.x*2.45,.055);
  color=lacquer*(1.15-slat*.43+grit*.08);
  rough=.3;
 } else if(vMaterial==2){
  float slat=groove(q.x*5.3,.080);
  vec3 diffuser=vec3(.25,.37,.33);
  color=diffuser*(1.12-slat*.46+grit*.10+sin(floor(q.x*5.3)*5.7)*.16);
  rough=.68;
 } else {
  float perforation=length(fract(q*12.0)-.5);
  float fabric=smoothstep(.12,.21,perforation);
  color=vec3(.38,.245,.178)*(.7+fabric*.44+grit*.18);
 }
 vec3 key=vec3(uRoom.x*.27,4.8,uRoom.y*.43)-vWorld;
 vec3 fill=vec3(uRoom.x*.83,3.5,uRoom.y*.8)-vWorld;
 vec3 toEye=normalize(vec3(uRoom.x*.58,8.0,uRoom.y*1.55)-vWorld);
 float lit=max(0.0,dot(normalize(key),vNormal))/(1.0+dot(key,key)*.056);
 float bounce=max(0.0,dot(normalize(fill),vNormal))/(1.0+dot(fill,fill)*.075);
 vec3 warm=mix(vec3(1.55,.91,.53),vec3(.68,1.14,1.5),uCold);
 vec3 cool=vec3(.53,.91,1.11);
 float glossy=pow(max(0.0,dot(normalize(normalize(key)+toEye),vNormal)),6.0+20.0*(1.0-rough))*.29*lit;
 float edge=min(min(vWorld.x,uRoom.x-vWorld.x),min(vWorld.z,uRoom.y-vWorld.z));
 float occlusion=(.75+.25*smoothstep(0.0,.58,max(0.0,edge)))*(.77+.23*smoothstep(0.0,.7,vWorld.y));
 vec3 composite=(color*(vec3(.50,.56,.61)+warm*lit*.94+cool*bounce*.83)+warm*glossy)*(.95+occlusion*.25);
 pixel=vec4(pow(clamp(composite,0.0,1.0),vec3(.79)),1.0);
}`;
export const DEPTH_RENDER_BUDGET=980_000;

export function meshRoom(width,depth,walls){
 if(!Number.isFinite(width)||!Number.isFinite(depth)||width<=0||depth<=0)throw new RangeError('Invalid room');
 const material=Object.freeze({hard:1,panel:2,felt:3}),vertex=[];
 const quad=(corners,n,m,length,height)=>{
  const uv=[[0,0],[length,0],[length,height],[0,height]];
  for(const i of [0,1,2,0,2,3])vertex.push(...corners[i],...n,...uv[i],m);
 };
 quad([[0,0,0],[width,0,0],[width,0,depth],[0,0,depth]],[0,1,0],0,width,depth);
 const wall=(key,a,b,normal,height)=>{
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),m=material[walls[key]]??1;
  quad([[a[0],0,a[1]],[b[0],0,b[1]],[b[0],height,b[1]],[a[0],height,a[1]]],normal,m,len,height);
 };
 wall('near',[0,0],[width,0],[0,0,1],2.6);
 wall('west',[0,depth],[0,0],[1,0,0],2.6);
 wall('east',[width,0],[width,depth],[-1,0,0],.32);
 wall('far',[width,depth],[0,depth],[0,0,-1],.32);
 return new Float32Array(vertex);
}
function compile(gl,type,source){
 const shader=gl.createShader(type);
 gl.shaderSource(shader,source);gl.compileShader(shader);
 if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw Error(error);}
 return shader;
}
export function createDepthBackdrop(canvas,ran){
 let gl;
 try{
  const win=canvas.ownerDocument.defaultView;
  if(win.matchMedia('(forced-colors: active)').matches)return null;
  gl=canvas.getContext('webgl2',{alpha:true,depth:true,stencil:false,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'low-power'});
 }catch{return null;}
 if(!gl)return null;
 let program,vao,buffer,uniforms,signature='',lastFrame='',lost=true,error=null;
 function setup(){
  const vs=compile(gl,gl.VERTEX_SHADER,VERTEX),fs=compile(gl,gl.FRAGMENT_SHADER,FRAGMENT);
  program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  buffer=gl.createBuffer();vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for(const [name,count,off] of [['aPosition',3,0],['aNormal',3,3],['aSurface',2,6],['aMaterial',1,8]]){
   const location=gl.getAttribLocation(program,name);
   gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,count,gl.FLOAT,false,36,off*4);
  }
  gl.useProgram(program);
  uniforms=Object.fromEntries(['uView','uRoom','uTurns','uCold'].map(name=>[name,gl.getUniformLocation(program,name)]));
  signature='';lastFrame='';lost=false;error=null;
 }
 try{setup();}catch{
  try{gl.deleteProgram(program);gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);}catch{/* fallback */}
  return null;
 }
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;ran();});
 canvas.addEventListener('webglcontextrestored',()=>{
  try{setup();}catch(e){error=e;}
  ran();
 });
 return {
  draw(w,h,state){
   if(error||lost||gl.isContextLost()||w<2||h<2)return false;
   const {lab,draft}=state,{width,depth}=lab,pan=lab.id==='transfer'?-.13:.13;
   const dpr=Math.min(1.45,canvas.ownerDocument.defaultView.devicePixelRatio||1,Math.sqrt(DEPTH_RENDER_BUDGET/(w*h)));
   const bx=Math.max(1,Math.round(w*dpr)),by=Math.max(1,Math.round(h*dpr));
   const id=[lab.id,width,depth,...['near','west','east','far'].map(k=>draft.wall[k])].join(',');
   const frame=[w,h,bx,by,id].join(':');
   if(frame===lastFrame)return true;
   if(canvas.width!==bx)canvas.width=bx;if(canvas.height!==by)canvas.height=by;
   gl.viewport(0,0,bx,by);gl.useProgram(program);gl.bindVertexArray(vao);
   if(id!==signature){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,meshRoom(width,depth,draft.wall),gl.DYNAMIC_DRAW);signature=id;}
   gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform4f(uniforms.uView,w,h,Math.min(w/(width+5.3),h/(depth*.4+5)),(h-70)*.68);
   gl.uniform2f(uniforms.uRoom,width,depth);gl.uniform2f(uniforms.uTurns,Math.cos(pan),Math.sin(pan));gl.uniform1f(uniforms.uCold,lab.id==='transfer'?1:0);
   gl.drawArrays(gl.TRIANGLES,0,30);lastFrame=frame;
   return true;
  },
 };
}
