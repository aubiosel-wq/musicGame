import {roomPoint} from './mix-control-room-model.js';

const d=(a,b)=>a.map((n,i)=>n-b[i]);
const dot=(a,b)=>a.reduce((z,n,i)=>z+n*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>v.map(n=>n/Math.hypot(...v));
const SAGE='#b4f8df',GOLD='#ffcd9b';

export function roomCamera(room,w,h){
 const eye=[room.width*.73,room.depth+3.5,room.depth+8.2];
 const ahead=unit(d([room.width*.50,.9,room.depth*.48],eye));
 const side=unit(cross(ahead,[0,1,0])),up=cross(side,ahead);
 const scale=Math.min(w*1.24,h*2.72),cx=w*.51,cy=h*.51;
 return {
  point(world){const off=d(world,eye),depth=Math.max(.25,dot(off,ahead));return[cx+scale*dot(off,side)/depth,cy-scale*dot(off,up)/depth,depth];},
  floor(x,y){
   const u=(x-cx)/scale,v=(cy-y)/scale,dir=ahead.map((n,i)=>n+u*side[i]+v*up[i]);
   if(dir[1]>=0)return null;
   const k=(.16-eye[1])/dir[1];
   return [eye[0]+k*dir[0],eye[2]+k*dir[2]];
  },
 };
}
function draw(ctx,points,fill,ink,width=1){
 if(!points.length)return;
 ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);for(const [x,y] of points.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(ink){ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();}
}
function glow(ctx,[x,y],r,rgb,peak){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+rgb+','+peak+')');g.addColorStop(1,'rgba('+rgb+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}
function disk(ctx,[x,y],r,color){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
}
const cabin=[ '#566d63','#364c4a','#253935' ],bronze=['#b59266','#876646','#483a32'],plum=['#756073','#533b50','#322d42'];
function box(ctx,P,x,y,z,width,height,depth,colors){
 const l=x-width/2,r=x+width/2,n=z-depth/2,f=z+depth/2,t=y+height;
 const s=(p,c)=>draw(ctx,p.map(P),c,'#b6c4b635',.62);
 s([[l,y,f],[r,y,f],[r,t,f],[l,t,f]],colors[2]);
 s([[r,y,n],[r,y,f],[r,t,f],[r,t,n]],colors[2]);
 s([[l,t,n],[r,t,n],[r,t,f],[l,t,f]],colors[0]);
 s([[l,y,n],[l,t,n],[l,t,f],[l,y,f]],colors[1]);
}
function backdrop(ctx,P,w,h,room){
 const {width:W,depth:D}=room,a=(p,c,i,k)=>draw(ctx,p.map(P),c,i,k);
 const bg=ctx.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#263641');bg.addColorStop(.5,'#3c514f');bg.addColorStop(1,'#182831');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.48,h*.43],w*.6,'117,181,160',.25);
 a([[0,0,0],[W,0,0],[W,0,D],[0,0,D]],'#4c574e','#acb8a0ba',1.15);
 a([[0,0,D],[W,0,D],[W,-.22,D],[0,-.22,D]],'#2a3d38','#c4a88291');
 for(let x=.25;x<W;x+=.29)a([[x,.01,0],[x,.01,D]],null,x%1<.29?'#c1bea25c':'#b1b9a22d',.65);
 for(let z=.25;z<D;z+=.41)a([[0,.01,z],[W,.01,z]],null,'#b2b4a034',.7);
 for(let x=0;x<W;x+=1){
  a([[x,.04,D-.08],[x,.04,D+.11]],null,GOLD,.8);
  const [u,v]=P([x,.02,D+.15]);ctx.textAlign='center';ctx.fillStyle='#e2deb9';ctx.font=Math.max(8,Math.min(11,w*.013))+'px ui-monospace,monospace';ctx.fillText(x+'m',u,v+10);
 }
 a([[0,0,0],[W,0,0],[W,2.65,0],[0,2.65,0]],room.id==='annex'?'#4b5968':'#46534e','#d6bfaf90',1);
 for(let x=.09;x<W;x+=.28)a([[x,.18,.018],[x,2.59,.018]],null,room.id==='annex'?'#afc8e68c':'#baac8d69',x%1<.29?1.22:.75);
 a([[0,0,.03],[W,0,.03]],null,GOLD,1.75);
 a([[0,2.51,.025],[W,2.51,.025]],null,'#edbf969b',1.12);
 a([[0,0,D],[0,0,0],[0,1.08,0],[0,1.08,D]],'#3d524a9c','#93b0a070',.88);
 a([[W,0,0],[W,0,D],[W,1.08,D],[W,1.08,0]],'#40465388','#959db36e',.88);
 for(const x of [.18,W-.18])for(let z=.4;z<D;z+=.8){
  box(ctx,P,x,.28,z,.12,.53,.47,cabin);glow(ctx,P([x,.82,z]),w*.017,x<1?'133,226,189':'255,175,132',.40);
 }
 for(const c of [W*.29,W*.71]){
  box(ctx,P,c,.03,.55,1.24,.62,.62,cabin);
  box(ctx,P,c,.66,.53,.66,.44,.38,plum);
  a([[c-.22,.81,.744],[c+.22,.81,.744],[c+.22,1.03,.744],[c-.22,1.03,.744]],'#698b7c','#a4c6b6b0',.7);
  glow(ctx,P([c,.94,.758]),w*.021,'145,225,185',.41);
 }
 const [u,v]=P([W*.50,2.41,.05]);ctx.textAlign='center';ctx.fillStyle='#f9d2a4';ctx.font=Math.max(8,Math.min(12,w*.015))+'px ui-monospace,monospace';ctx.fillText('REFLECTOR  /  Z = 0',u,v);
}
function overlay(ctx,P,w,state){
 const {settings,paths,playing,reduced}=state;
 const floor=([x,z])=>P([x,.16,z]);
 const src=floor(settings.source),mic=floor(settings.mic),wall=floor([paths.wallX,0]);
 draw(ctx,[src,mic],null,SAGE,Math.max(1.5,w*.0025));
 ctx.setLineDash([5,4]);draw(ctx,[src,wall,mic],null,GOLD,Math.max(1.1,w*.0018));ctx.setLineDash([]);
 disk(ctx,wall,Math.max(2.2,w*.0037),GOLD);
 for(const [i,[x,z]] of [settings.source,settings.mic].entries()){
  const isMic=i===1,color=isMic?SAGE:GOLD,[u,v]=P([x,.73,z]),fu=P([x,.16,z]);
  glow(ctx,fu,Math.max(11,w*.039),isMic?'126,240,193':'255,187,120',playing&&!reduced?.62:.40);
  box(ctx,P,x,.07,z,.42,.12,.47,isMic?cabin:bronze);
  draw(ctx,[fu,[u,v]],null,color,Math.max(1.6,w*.0027));
  if(isMic){disk(ctx,[u,v],Math.max(3.0,w*.0056),color);}
  else{draw(ctx,[[u,v-5],[u+6,v],[u,v+5],[u-6,v]],color);}
  ctx.font=Math.max(8,Math.min(12,w*.013))+'px ui-monospace,monospace';ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(isMic?'MIC':'SOURCE',u,v-9);
 }
}
export function mountMixScene(canvas,onMove){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.mxRenderer='unavailable';return{available:false,render(){},dispose(){}};}
 const win=canvas.ownerDocument.defaultView;
 let state=null,cam=null,w=0,h=0,ratio=0,roomID='',drag=null,active='mic';
 const render=()=>{
  if(!state)return;
  const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nr=Math.max(1,Math.min(win.devicePixelRatio||1,1.7,1460/nw));
  if(nw!==w||nh!==h||nr!==ratio||roomID!==state.room.id){w=nw;h=nh;ratio=nr;roomID=state.room.id;cam=roomCamera(state.room,w,h);bg.width=canvas.width=w*ratio;bg.height=canvas.height=h*ratio;
   ctx.setTransform(ratio,0,0,ratio,0,0);bgc.setTransform(ratio,0,0,ratio,0,0);backdrop(bgc,cam.point,w,h,state.room);}
  ctx.drawImage(bg,0,0,w,h);overlay(ctx,cam.point,w,state);
 };
 const local=(e)=>{const r=canvas.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];};
 const down=(e)=>{
  if(e.button!==0||e.isPrimary===false||drag||!state||!cam)return;
  const location=local(e),raw=cam.floor(...location);
  if(!raw)return;
  const distance=(name)=>{const [x,z]=state.settings[name];return Math.min(Math.hypot(...d(location,cam.point([x,.73,z]).slice(0,2))),Math.hypot(...d(location,cam.point([x,.16,z]).slice(0,2))));};
  const nearest=distance('source')<distance('mic')?'source':'mic';
  if(distance(nearest)<Math.max(15,Math.min(24,w*.038))){
   active=nearest;const point=state.settings[nearest];drag={id:e.pointerId,offset:d(point,raw)};
  }else{
   if(raw[0]<0||raw[0]>state.room.width||raw[1]<0||raw[1]>state.room.depth)return;
   drag={id:e.pointerId,offset:[0,0]};onMove(active,roomPoint(...raw,state.room));
  }
  try{canvas.setPointerCapture(e.pointerId);}catch{}
 };
 const move=(e)=>{
  if(drag?.id!==e.pointerId||!cam)return;
  const raw=cam.floor(...local(e));if(!raw)return;
  onMove(active,roomPoint(raw[0]+drag.offset[0],raw[1]+drag.offset[1],state.room));
 };
 const stop=e=>{if(drag?.id===e.pointerId)drag=null;};
 const observer=win.ResizeObserver?new win.ResizeObserver(render):null;
 observer?.observe(canvas);if(!observer)win.addEventListener('resize',render);
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);canvas.addEventListener('lostpointercapture',stop);
 canvas.dataset.mxRenderer='perspective';
 return{available:true,render(next){state=next;render();},dispose(){observer?.disconnect();if(!observer)win.removeEventListener('resize',render);
  for(const [type,f] of [['pointerdown',down],['pointermove',move],['pointerup',stop],['pointercancel',stop],['lostpointercapture',stop]])canvas.removeEventListener(type,f);}};
}
