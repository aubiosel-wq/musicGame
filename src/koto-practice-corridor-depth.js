import {buildKotoCorridorMesh,corridorProjectionMatrix} from './koto-practice-corridor-architecture.js';

// This offscreen pass is scenery only. The original Canvas still draws all
// touch targets, shadows for moving objects, routes, lamps, and the avatar.
const CSS_LIMIT=4096,AXIS_LIMIT=1536,PIXEL_LIMIT=1048576,SAMPLE_LIMIT=4194304,DPR_LIMIT=1.5,STRIDE=7;
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 a_position;
layout(location=1) in vec3 a_normal;
layout(location=2) in float a_material;
uniform mat4 u_projection;
out vec3 v_world;
out vec3 v_normal;
flat out int v_material;
void main(){
 v_world=a_position;v_normal=a_normal;v_material=int(a_material+0.5);
 gl_Position=u_projection*vec4(a_position,1.);
}`;
const fragment=`#version 300 es
precision highp float;
precision highp int;
in vec3 v_world;
in vec3 v_normal;
flat in int v_material;
out vec4 color;
float hash(vec2 q){q=fract(q*vec2(.1031,.11369));q+=dot(q,q.yx+19.19);return fract((q.x+q.y)*q.x);}
float noise(vec2 p){
 vec2 a=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1.,0.)),u.x),mix(hash(a+vec2(0.,1.)),hash(a+vec2(1.,1.)),u.x),u.y);
}
float softened(float x,float w){float a=max(.001,fwidth(x));return 1.-smoothstep(w-a,w+a,x);}
float pond(vec2 p,vec2 centre,vec2 span){vec2 d=(p-centre)/span;return exp(-dot(d,d)*2.1);}
float grain(vec2 p){
 float warp=noise(vec2(p.x*3.2,p.y*.7));
 float spread=noise(vec2(p.x*14.7+warp*.48,p.y*1.5));
 float w=p.x*73.+p.y*.65+4.2*warp;
 float fine=(sin(w)+1.)*.5;
 float aa=1.-smoothstep(.56,1.55,fwidth(w));
 return (spread-.50)*.086+(fine-.50)*.021*aa;
}
void main(){
 vec3 p=v_world,n=normalize(v_normal);bool top=n.y>.55;
 vec3 sun=normalize(vec3(-3.7,6.6,-3.0)),fill=normalize(vec3(4.2,3.2,5.));
 float lift=max(0.,dot(n,sun)),lift2=max(0.,dot(n,fill));
 float leftLight=pond(p.xz,vec2(-2.9,-.78),vec2(5.3,4.7));
 float cove=pond(p.xz,vec2(.1,-2.15),vec2(4.8,1.0));
 float lambert=.79+.18*lift+.10*lift2;
 vec3 main=vec3(.52,.38,.285);
 if(v_material==0){
  float board=(p.x+5.15)/.644,strip=floor(board);
  float seam=softened(min(fract(board),1.-fract(board)),.0085);
  float along=(p.z+2.54+mod(strip,4.)*1.29)/3.4;
  seam=max(seam,softened(min(fract(along),1.-fract(along)),.004)*.72);
  float alternating=(hash(vec2(strip,2.))-.48)*.067;
  main=vec3(.565,.428,.304)+vec3(1.,.83,.66)*(alternating+grain(p.xz)+.083*leftLight);
  main-=vec3(.078,.045,.026)*seam;
  float ends=1.-smoothstep(0.,.67,min(p.x+5.15,5.15-p.x));
  float back=1.-smoothstep(0.,.57,(p.z+2.54));
  float feet=.068*max(pond(p.xz,vec2(-3.16,.79),vec2(1.29,.73)),pond(p.xz,vec2(3.33,.78),vec2(1.30,.71)))+
    .097*pond(p.xz,vec2(.14,-1.24),vec2(1.27,.63))+
    .042*(pond(p.xz,vec2(-1.17,2.51),vec2(.65,.29))+pond(p.xz,vec2(1.17,2.52),vec2(.65,.29)));
  main-=vec3(.106,.081,.06)*(max(ends,back));
  main-=vec3(feet)*vec3(1.,.83,.73);
 }else if(v_material==1){
  main=vec3(.688,.554,.373)+.068*leftLight+.019*grain(p.xz);
 }else if(v_material==2){
  main=vec3(.336,.255,.198)+vec3(1.,.87,.70)*(grain(vec2(p.y,p.x+p.z))+.029*leftLight);
 }else if(v_material==3){
  main=vec3(.500,.377,.267)+vec3(1.,.83,.63)*(grain(vec2(p.y,p.x+p.z))+.075*leftLight);
 }else if(v_material==4||v_material==6){
  float paper=noise(vec2(p.x*30.,p.y*35.))*.023+noise(vec2(p.x*2.1,p.y*1.4))*.049;
  float vertical=sin(clamp((p.y-.12)/1.56,0.,1.)*3.14159265);
  main=mix(vec3(.560,.574,.473),vec3(.770,.739,.565),vertical*.37+.42*cove)+paper;
  if(v_material==6)main+=vec3(.075,.068,.043);
  lambert=.95;
 }else{
  main=vec3(.426,.394,.283)+vec3(1.,.87,.60)*(grain(vec2(p.y,p.x+p.z))+.062*leftLight);
 }
 vec3 warm=vec3(.046,.028,.010)*lift*(.4+leftLight);
 vec3 cool=vec3(.010,.024,.025)*lift2*(1.-leftLight*.62);
 vec3 rgb=clamp(main*lambert+warm+cool,.06,.96);
 if(!top&&v_material<=1)rgb*=.89;
 color=vec4(rgb,1.);
}`;
let mesh;
const valid=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
function sizeOf(w,h,dpr){
 if(!valid(w,1,CSS_LIMIT)||!valid(h,1,CSS_LIMIT)||!Number.isFinite(dpr)||!(dpr>0))return null;
 return {w:Math.round(w),h:Math.round(h),d:Math.min(DPR_LIMIT,Math.max(1,dpr))};
}
function bufferSize(s,x,y,maxPixels){
 const d=Math.min(s.d,x/s.w,y/s.h,Math.sqrt(maxPixels/(s.w*s.h)));
 return [Math.max(1,Math.floor(s.w*d)),Math.max(1,Math.floor(s.h*d))];
}
function compile(gl,type,source){
 const sh=gl.createShader(type);if(!sh)throw new Error('corridor shader unavailable');
 gl.shaderSource(sh,source);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){gl.deleteShader(sh);throw new Error('corridor shader failed');}
 return sh;
}
export function createKotoCorridorDepth({onInvalidate}={}){
 let status='cold',off=null,snap=null,copy=null,gl=null,program=null,buffer=null,vao=null,lens=null,
  maxX=AXIS_LIMIT,maxY=AXIS_LIMIT,maxPixels=PIXEL_LIMIT,key='';
 function release(lost=false){
  off?.removeEventListener('webglcontextlost',handleLoss);
  if(gl&&!lost){
   try{
    if(vao)gl.deleteVertexArray(vao);
    if(buffer)gl.deleteBuffer(buffer);
    if(program)gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
   }catch{/* Context may be unavailable while retiring. */}
  }
  if(snap){snap.width=1;snap.height=1;}
  if(off&&!lost){off.width=1;off.height=1;}
  key='';off=snap=copy=gl=program=buffer=vao=lens=null;
 }
 function handleLoss(){
  if(status==='lost'||status==='disposed'||status==='unavailable')return;
  // This obsolete hidden context will not be restored. A user-triggered
  // recovery creates a fresh context; it cannot touch the audio or route.
  status='lost';release(true);
  queueMicrotask(()=>{if(status==='lost'&&typeof onInvalidate==='function')onInvalidate('lost');});
 }
 function checkLost(){
  try{if(gl?.isContextLost()){handleLoss();return true;}}catch{}
  return status==='lost';
 }
 function initialize(){
  off=document.createElement('canvas');off.width=1;off.height=1;
  off.addEventListener('webglcontextlost',handleLoss);
  gl=off.getContext('webgl2',{alpha:true,depth:true,stencil:false,antialias:true,
   premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'low-power'});
  if(!gl)return false;
  const axis=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),view=gl.getParameter(gl.MAX_VIEWPORT_DIMS),samples=gl.getParameter(gl.SAMPLES);
  maxX=Math.min(AXIS_LIMIT,axis,view?.[0]);maxY=Math.min(AXIS_LIMIT,axis,view?.[1]);
  if(samples>1)maxPixels=Math.min(PIXEL_LIMIT,Math.floor(SAMPLE_LIMIT/samples));
  if(![maxX,maxY,maxPixels].every(x=>Number.isFinite(x)&&x>=1))return false;
  snap=document.createElement('canvas');snap.width=1;snap.height=1;copy=snap.getContext('2d',{alpha:true});
  if(!copy)return false;
  let vs,fs;
  try{
   vs=compile(gl,gl.VERTEX_SHADER,vertex);fs=compile(gl,gl.FRAGMENT_SHADER,fragment);
   program=gl.createProgram();if(!program)return false;
   gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))return false;
  }finally{
   if(vs)gl.deleteShader(vs);
   if(fs)gl.deleteShader(fs);
  }
  buffer=gl.createBuffer();vao=gl.createVertexArray();lens=gl.getUniformLocation(program,'u_projection');
  if(!buffer||!vao||!lens)return false;
  mesh??=buildKotoCorridorMesh();
  if(!(mesh instanceof Float32Array)||mesh.length<3*STRIDE||mesh.length%(3*STRIDE))return false;
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
  for(const [i,count,offset] of [[0,3,0],[1,3,3],[2,1,6]]){
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,count,gl.FLOAT,false,STRIDE*4,offset*4);
  }
  gl.clearColor(0,0,0,0);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  return true;
 }
 function frame(w,h,dpr,projection){
  const s=sizeOf(w,h,dpr);
  if(!s||!projection||projection.w!==w||projection.h!==h||['lost','unavailable','disposed'].includes(status))return null;
  try{
   if(!gl&&!initialize()){
    if(!checkLost()){status='unavailable';release();}
    return null;
   }
   if(checkLost())return null;
   const [bw,bh]=bufferSize(s,maxX,maxY,maxPixels),next=[s.w,s.h,bw,bh].join('/');
   if(key===next)return snap;
   const matrix=corridorProjectionMatrix(projection);
   if(!(matrix instanceof Float32Array)||matrix.length!==16||!matrix.every(Number.isFinite))throw new Error('Invalid corridor projector');
   if(off.width!==bw)off.width=bw;if(off.height!==bh)off.height=bh;
   gl.viewport(0,0,bw,bh);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.useProgram(program);gl.bindVertexArray(vao);gl.uniformMatrix4fv(lens,false,matrix);
   gl.drawArrays(gl.TRIANGLES,0,mesh.length/STRIDE);
   if(checkLost())return null;
   if(gl.getError()!==gl.NO_ERROR||gl.drawingBufferWidth!==bw||gl.drawingBufferHeight!==bh){
    status='unavailable';release();return null;
   }
   if(snap.width!==bw)snap.width=bw;if(snap.height!==bh)snap.height=bh;
   copy.globalCompositeOperation='copy';copy.drawImage(off,0,0);
   key=next;status='ready';return snap;
  }catch{
   if(!checkLost()&&status!=='disposed'){status='unavailable';release();}
   return null;
  }
 }
 function dispose(){if(status!=='disposed'){const lost=status==='lost';status='disposed';release(lost);}}
 return {frame,dispose,get status(){checkLost();return status;}};
}
