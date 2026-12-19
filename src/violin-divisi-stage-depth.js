// Original, static architectural backplate. This renderer never receives a
// lesson, seat, note, score, audio clock, pointer, document style or animation input.
const DPR_LIMIT=1.5,AXIS_LIMIT=1536,PIXEL_LIMIT=1048576,SAMPLE_LIMIT=4194304,CSS_LIMIT=4096;
const STRIDE=10;
const VERTEX=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
layout(location=3) in float surface;
uniform vec2 lens;
out vec3 world;
out vec3 outward;
out vec3 base;
flat out int material;
void main(){
 vec3 p=position-vec3(0.0,3.38,8.70);
 // Fixed camera pitched toward the stage. Actual perspective and occlusion,
 // independent of the Canvas score/selection overlay.
 float depth=dot(p,vec3(0.0,-0.164,-0.98646));
 float y=dot(p,vec3(0.0,0.98646,-0.164));
 gl_Position=vec4(p.x*lens.x,y*lens.y,1.00602*depth-0.36108,depth);
 world=position;
 outward=normal;
 base=tint;
 material=int(surface+0.5);
}`;
const FRAGMENT=`#version 300 es
precision highp float;
in vec3 world;
in vec3 outward;
in vec3 base;
flat in int material;
uniform vec2 pixels;
out vec4 paint;
float lamp(vec3 point,vec3 n,float spread){
 vec3 v=point-world;
 float d=dot(v,v);
 return (0.21+0.79*max(dot(normalize(v),n),0.0))/(1.0+spread*d);
}
void main(){
 vec3 n=normalize(outward);
 vec2 uv=gl_FragCoord.xy/pixels;
 float lower=1.0-uv.y;
 float shade=1.0;
 if(material==1){
  float grain=sin(world.x*40.0+world.z*47.0+sin(world.y*1.8)*1.8);
  float curl=sin(world.x*82.0+world.z*28.0+sin(world.y*2.8+world.z)*1.3);
  shade=0.97+grain*0.045+curl*0.025;
 }else if(material==2){
  // Recessed boards and offset end joints, smoothed in backing pixels.
  float across=world.x*2.85;
  float row=floor(across);
  float along=world.z*0.60+fract(row*.63);
  float seam=abs(fract(across+0.5)-0.5);
  float endSeam=abs(fract(along+0.5)-0.5);
  float joint=(1.0-smoothstep(.012,fwidth(across)*1.3+.019,seam))
     +(1.0-smoothstep(.009,fwidth(along)+.017,endSeam))*.56;
  float grain=sin(world.x*83.0+sin(world.z*1.6)*1.2);
  shade=.93+sin(row*17.3)*.049+grain*.026-joint*.14;
 }else if(material==3){
  // Subdued woven acoustic treatment.
  float weave=sin(world.x*65.0+world.z*43.0)*sin(world.y*62.0);
  shade=.97+weave*.022;
 }
 float west=lamp(vec3(-4.65,4.45,-4.60),n,.125);
 float east=lamp(vec3(4.76,3.60,-4.00),n,.15);
 float fill=lamp(vec3(0.13,5.79,.8),n,.065);
 vec3 dark=vec3(.57,.66,.72);
 vec3 lighting=dark+west*vec3(.58,.36,.17)+east*vec3(.36,.32,.24)+fill*vec3(.15,.23,.28);
 float contact=.85+.15*smoothstep(.0,.72,abs(world.y));
 vec3 c=base*shade*lighting*contact;
 // A restrained amber wash following the slim cove onto the rear wall.
 vec2 arch=vec2(world.x/6.44,(world.y-3.94)/2.08);
 float cove=exp(-13.0*abs(length(arch)-1.0))*smoothstep(3.46,4.21,world.y);
 cove*=smoothstep(.18,.88,n.z)*(1.0-smoothstep(.16,.67,abs(world.z+6.98)));
 c+=cove*vec3(.076,.043,.013);
 vec2 deckPool=vec2((world.x+.45)*.196,(world.z+3.8)*.43);
 c+=exp(-dot(deckPool,deckPool))*smoothstep(.74,1.0,n.y)*vec3(.020,.014,.008);
 if(material==4)c=mix(c,base,.62); // Practical fixtures, not floating effects.
 if(material==5)c=mix(c,base,.32); // Inset amber diffuser, not a control.
 float edge=1.0-.15*pow(abs(uv.x*2.0-1.0),2.0);
 float quiet=1.0-.40*smoothstep(.60,.98,lower);
 c=c*edge*quiet+vec3(.017,.026,.036);
 paint=vec4(clamp(c,0.0,1.0),1.0);
}`;

const COLORS={
 clear:[.079,.117,.154],soffit:[.100,.155,.182],ceiling:[.144,.185,.204],
 wall:[.228,.302,.319],felt:[.181,.273,.288],shadow:[.101,.156,.179],
 wood:[.460,.328,.245],woodRim:[.521,.379,.270],woodDark:[.247,.181,.156],
 deck:[.256,.244,.236],floor:[.198,.229,.243],rim:[.405,.340,.272],
 brass:[.555,.432,.285],lamp:[.750,.575,.358],cool:[.364,.490,.512],
 cove:[.660,.448,.239],arch:[.580,.401,.266],
};

// Box face indices and outward normals. Geometry is static and non-indexed to
// keep face normals/materials sharp without per-frame transforms or uploads.
const FACES=[
 [[0,1,2,3],[0,0,-1]],[[5,4,7,6],[0,0,+1]],
 [[4,0,3,7],[-1,0,0]],[[1,5,6,2],[+1,0,0]],
 [[3,2,6,7],[0,+1,0]],[[4,5,1,0],[0,-1,0]],
];
const CORNERS=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
const TRI=[0,1,2,0,2,3];
let roomMesh;
function createRoomMesh(){
 const v=[];
 const box=(x,y,z,w,h,d,color,material=0,roll=0,yaw=0)=>{
  const a=Math.cos(roll),b=Math.sin(roll),c=Math.cos(yaw),e=Math.sin(yaw);
  const rot=([px,py,pz])=>{
   const u=px*a-py*b;
   return [u*c+pz*e,px*b+py*a,-u*e+pz*c];
  };
  const points=CORNERS.map(([px,py,pz])=>rot([px*w/2,py*h/2,pz*d/2]).map((n,i)=>n+[x,y,z][i]));
  for(const [corners,faceNormal] of FACES){
   const n=rot(faceNormal);
   for(const i of TRI)v.push(...points[corners[i]],...n,...color,material);
  }
 };
 // Continuous elliptical laminated trim instead of touching cuboids: the
 // beveled front profile and smooth curved side normals remain actual depth.
 const archBand=(r,h,z,width,depth,color,material=0)=>{
  const cross=[
   [-.50,-.50,-1,0],[-.50,.19,-1,0],[-.35,.50,-.72,.69],
   [.35,.50,.72,.69],[.50,.19,1,0],[.50,-.50,1,0],
  ];
  const wall=(theta,j)=>{
   const x=Math.cos(theta),y=Math.sin(theta),length=Math.hypot(h*x,r*y),nx=h*x/length,ny=r*y/length;
   const [offset,f,n,nz]=cross[j];
   return [[r*x+nx*offset*width,3.94+h*y+ny*offset*width,z+f*depth],[nx*n,ny*n,nz]];
  };
  function strip(vertices,face){
   for(const i of TRI){
    const [point,normal]=vertices[i];
    v.push(...point,...(face??normal),...color,material);
   }
  }
  for(let i=0;i<56;i++){
   const a=i*Math.PI/56,b=(i+1)*Math.PI/56;
   for(let j=0;j<cross.length;j++){
    const k=(j+1)%cross.length;
    const face=j===2?[0,0,1]:j===5?[0,0,-1]:null;
    strip([wall(a,j),wall(a,k),wall(b,k),wall(b,j)],face);
   }
  }
 };
 // Room envelope, recessed upstage platform, and a quiet downstage floor.
 box(0,-.08,1.0,30,.16,36,COLORS.floor,2);
 box(0,.055,-4.14,13.1,.14,6.55,COLORS.deck,2);
 box(0,.086,-.86,13.15,.13,.12,COLORS.woodDark,1);
 box(0,.153,-.88,13.15,.019,.055,COLORS.rim,1);
 for(const sign of [-1,1])box(sign*5.62,.13,-4.05,.033,.008,5.4,COLORS.brass);
 box(0,3.67,-7.55,26,7.4,.36,COLORS.wall);
 box(0,7.30,-.2,28,.32,20,COLORS.ceiling);
 for(const sign of [-1,1]){
  box(sign*8.65,3.52,-.36,.35,7.1,16.2,COLORS.soffit);
  box(sign*8.42,5.20,-.5,.38,.23,15.2,COLORS.rim,1);
  box(sign*8.25,5.24,-.5,.039,.036,14.8,COLORS.lamp,4);
  box(sign*8.39,.24,-.5,.30,.22,15.2,COLORS.woodDark,1);
  for(let i=0;i<12;i++){
   const z=-6.78+i*.81;
   box(sign*8.37,3.14,z,.32,5.52,.21,COLORS.wood,1);
   box(sign*8.18,3.14,z,.050,5.52,.093,COLORS.woodRim,1);
  }
 }
 // Fabric panels with actual relief: recess, stiles, brass skirt and ribs.
 box(0,2.38,-7.29,12.32,4.48,.20,COLORS.shadow);
 box(0,2.48,-7.07,4.31,4.40,.21,COLORS.felt,3);
 box(0,.36,-6.92,12.67,.38,.17,COLORS.soffit);
 box(0,.60,-6.87,12.64,.031,.20,COLORS.brass,1);
 for(const sign of [-1,1]){
  box(sign*4.37,2.64,-7.07,4.0,4.34,.305,COLORS.felt,3);
  for(let i=0;i<11;i++){
   const x=sign*(2.43+i*.36),top=4.75-i*.04;
   box(x,(.64+top)/2,-6.82+(i%3)*.037,.127,top-.64,.20,i%3===1?COLORS.woodRim:COLORS.wood,1,0,sign*.08);
  }
  // Back-cove pillars, a small fixture, and practical switchback rim.
  box(sign*6.37,2.11,-6.70,.46,3.93,.40,COLORS.woodDark,1);
  box(sign*6.32,2.38,-6.478,.16,1.52,.12,COLORS.shadow);
  box(sign*6.32,2.41,-6.392,.057,1.18,.035,COLORS.lamp,4);
  box(sign*2.26,2.49,-6.79,.092,4.18,.272,COLORS.woodDark,1);
  for(let i=0;i<4;i++)box(sign*(.37+i*.46),2.49,-6.943,.019,3.51,.025,COLORS.wall,3);
 }
 // Warm, laminated proscenium and thin inset diffuser. All relief is a
 // continuous interior surface; nothing moves or marks a musical answer.
 archBand(6.55,2.20,-6.69,.32,.39,COLORS.woodDark,1);
 archBand(6.55,2.20,-6.454,.091,.14,COLORS.arch,1);
 archBand(6.41,2.08,-6.476,.027,.086,COLORS.cove,5);
 for(let i=0;i<4;i++){
  const z=-5.43+i*2.42;
  box(0,6.87,z,17,.29,.35,COLORS.woodDark,1);
  box(0,6.70,z,10.9,.085,.065,i%2?COLORS.cool:COLORS.rim,1);
 }
 return new Float32Array(v);
}

function sizing(width,height,dpr){
 if(!Number.isFinite(width)||!Number.isFinite(height)||!Number.isFinite(dpr)||
  width<1||height<1||width>CSS_LIMIT||height>CSS_LIMIT||dpr<=0)return null;
 const w=Math.round(width),h=Math.round(height),density=Math.min(DPR_LIMIT,Math.max(1,dpr));
 return {w,h,density};
}
function buffers({w,h,density},axisX,axisY,pixelLimit){
 const scale=Math.min(density,axisX/w,axisY/h,Math.sqrt(pixelLimit/(w*h)));
 return [Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale))];
}
function shader(gl,type,source){
 const sh=gl.createShader(type);
 if(!sh)throw new Error('stage shader unavailable');
 gl.shaderSource(sh,source);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){
  gl.deleteShader(sh);
  throw new Error('stage shader rejected');
 }
 return sh;
}

export function createViolinDivisiStageDepth({onInvalidate}={}){
 let status='cold',gpu,snapshot,raster,gl,program,vbo,vao,lens,pixels,axisX=AXIS_LIMIT,axisY=AXIS_LIMIT,pixelLimit=PIXEL_LIMIT,key='';
 function release({lost=false}={}){
  gpu?.removeEventListener('webglcontextlost',contextLost);
  if(gl&&!lost){
   try{
    if(vao)gl.deleteVertexArray(vao);
    if(vbo)gl.deleteBuffer(vbo);
    if(program)gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
   }catch{/* context may already be gone */}
  }
  if(snapshot){snapshot.width=1;snapshot.height=1;}
  if(gpu&&!lost){gpu.width=1;gpu.height=1;}
  key='';gpu=snapshot=raster=gl=program=vbo=vao=lens=pixels=null;
 }
 function contextLost(){
  // No preventDefault: this discarded hidden context must not auto-restore.
  if(status==='lost'||status==='disposed'||status==='unavailable')return;
  status='lost';release({lost:true});
  queueMicrotask(()=>{
   if(status==='lost'&&typeof onInvalidate==='function')onInvalidate('lost');
  });
 }
 function initialize(){
  snapshot=document.createElement('canvas');
  snapshot.width=1;snapshot.height=1;
  raster=snapshot.getContext('2d',{alpha:false});
  if(!raster)return false;
  gpu=document.createElement('canvas');
  gpu.width=1;gpu.height=1;
  gpu.addEventListener('webglcontextlost',contextLost);
  gl=gpu.getContext('webgl2',{alpha:false,depth:true,stencil:false,
   antialias:true,preserveDrawingBuffer:false,powerPreference:'low-power'});
  if(!gl)return false;
  const size=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),view=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  // Antialiasing is requested, not assumed; cap total sample footprint even
  // when an implementation supplies more than the usual four samples.
  const samples=gl.getParameter(gl.SAMPLES);
  if(Number.isFinite(samples)&&samples>1)pixelLimit=Math.min(PIXEL_LIMIT,Math.floor(SAMPLE_LIMIT/samples));
  axisX=Math.min(AXIS_LIMIT,size,view?.[0]);
  axisY=Math.min(AXIS_LIMIT,size,view?.[1]);
  if(!(axisX>0&&axisY>0&&pixelLimit>0))return false;
  let vs,fs;
  try{
   vs=shader(gl,gl.VERTEX_SHADER,VERTEX);fs=shader(gl,gl.FRAGMENT_SHADER,FRAGMENT);
   program=gl.createProgram();
   if(!program)return false;
   gl.attachShader(program,vs);gl.attachShader(program,fs);
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))return false;
  }finally{
   if(vs)gl.deleteShader(vs);
   if(fs)gl.deleteShader(fs);
  }
  lens=gl.getUniformLocation(program,'lens');pixels=gl.getUniformLocation(program,'pixels');
  vbo=gl.createBuffer();vao=gl.createVertexArray();
  if(!lens||!pixels||!vbo||!vao)return false;
  roomMesh??=createRoomMesh();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bufferData(gl.ARRAY_BUFFER,roomMesh,gl.STATIC_DRAW);
  const stride=STRIDE*Float32Array.BYTES_PER_ELEMENT;
  for(const [i,n,at] of [[0,3,0],[1,3,3],[2,3,6],[3,1,9]]){
   gl.enableVertexAttribArray(i);
   gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride,at*Float32Array.BYTES_PER_ELEMENT);
  }
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  gl.clearColor(...COLORS.clear,1);
  return true;
 }
 function frame(width,height,dpr=1){
  const size=sizing(width,height,dpr);
  if(!size||status==='disposed'||status==='lost'||status==='unavailable')return null;
  try{
   if(!gl&&!initialize()){
    if(gl?.isContextLost())contextLost();
    else{status='unavailable';release();}
    return null;
   }
   if(gl.isContextLost()){contextLost();return null;}
   const [bw,bh]=buffers(size,axisX,axisY,pixelLimit);
   const next=[size.w,size.h,bw,bh].join('/');
   if(key===next)return snapshot;
   if(gpu.width!==bw)gpu.width=bw;
   if(gpu.height!==bh)gpu.height=bh;
   gl.viewport(0,0,bw,bh);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.useProgram(program);gl.bindVertexArray(vao);
   const aspect=size.w/size.h;
   gl.uniform2f(lens,2.38/Math.max(.67,aspect),2.38);
   gl.uniform2f(pixels,bw,bh);
   gl.drawArrays(gl.TRIANGLES,0,roomMesh.length/STRIDE);
   if(gl.isContextLost()){contextLost();return null;}
   if(gl.getError()!==gl.NO_ERROR||gl.drawingBufferWidth!==bw||gl.drawingBufferHeight!==bh){
    status='unavailable';release();return null;
   }
   if(snapshot.width!==bw)snapshot.width=bw;
   if(snapshot.height!==bh)snapshot.height=bh;
   raster.globalCompositeOperation='copy';
   raster.drawImage(gpu,0,0);
   key=next;status='ready';
   return snapshot;
  }catch{
   if(status==='lost'||status==='disposed')return null;
   try{if(gl?.isContextLost()){contextLost();return null;}}catch{/* no usable context */}
   status='unavailable';release();
   return null;
  }
 }
 function dispose(){
  if(status==='disposed')return;
  const lost=status==='lost';status='disposed';
  release({lost});
 }
 return {frame,dispose,get status(){return status;}};
}
