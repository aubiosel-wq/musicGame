import {EDGES,NODES} from './curation-walk-model.js';
const lerp=(a,b,t)=>a+(b-a)*t;
export function project(w,h,x,z,height=0) {
 const s=.47+.53*z;
 return {x:w*.5+x*w*.53*s,y:h*.16+z*h*.70-height*h*s};
}
export function mapGeometry(w,h){
 return Object.fromEntries(Object.values(NODES).map(n=>[n.id,project(w,h,n.x,n.z)]));
}
export function walkPoint(a,b,part) {
 const from=NODES[a],to=NODES[b];
 return {x:lerp(from.x,to.x,part),z:lerp(from.z,to.z,part)};
}
export function paint(ctx,w,h,room,path,{emergency,mitigation,guest,contrast}) {
 const g=mapGeometry(w,h),ink=(a,b)=>contrast?b:a;
 const background=ctx.createLinearGradient(0,0,0,h);
 background.addColorStop(0,'#142439');background.addColorStop(1,'#24192b');
 ctx.fillStyle=ink(background,'#000');ctx.fillRect(0,0,w,h);
 function segment(a,b,width,color,dash=[]){
  ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=width;
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
 }
 for(let x=-1;x<=1.01;x+=.2)segment(project(w,h,x,0),project(w,h,x,1),1,ink('#415267','#666'));
 for(let z=.1;z<=1.01;z+=.1)segment(project(w,h,-1,z),project(w,h,1,z),1,ink('#415267','#666'));
 for(const e of EDGES){
  const blocked=(emergency&&room.closed.includes(e.id)),noise=!e.quiet||(emergency&&room.affected.includes(e.id)&&!mitigation);
  const bad=blocked||!e.stepFree||noise;
  segment(g[e.a],g[e.b],bad?2:3,bad?ink('#fbad8b','#fff'):ink('#58818b','#ddd'),bad?[4,6]:[]);
  if(bad){
   const a=g[e.a],b=g[e.b],x=(a.x+b.x)/2,y=(a.y+b.y)/2;
   ctx.beginPath();ctx.arc(x,y,6,0,2*Math.PI);ctx.fillStyle=ink('#351c30','#000');ctx.fill();
   ctx.font='10px system-ui';ctx.textAlign='center';ctx.fillStyle=ink('#ffd6ac','#fff');ctx.fillText(blocked?'×':noise?'!':'階',x,y+3);
  }
 }
 for(let i=1;i<path.length;i++)if(g[path[i-1]]&&g[path[i]])segment(g[path[i-1]],g[path[i]],4,ink('#ffd180','#fff'),[7,6]);
 for(const [i,n] of Object.values(NODES).entries()){
  const p=g[n.id],cap=project(w,h,n.x,n.z,n.id==='stage'?.1:.067);
  ctx.lineWidth=1.5;ctx.strokeStyle=ink('#d8d1f8','#fff');
  ctx.fillStyle=ink(n.id==='stage'?'#474591':'#253859','#000');ctx.beginPath();
  ctx.moveTo(p.x-12,p.y);ctx.lineTo(cap.x-12,cap.y);ctx.lineTo(cap.x+12,cap.y);ctx.lineTo(p.x+12,p.y);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.arc(p.x,p.y,11,0,2*Math.PI);
  ctx.fillStyle=ink(path.includes(n.id)?'#ffdc98':'#2b5267','#fff');ctx.fill();
  ctx.font='bold 11px system-ui';ctx.fillStyle=ink(path.includes(n.id)?'#151323':'#fff','#000');ctx.fillText(String(i+1),p.x,p.y+4);
  ctx.font='12px system-ui';ctx.fillStyle='#fff';ctx.fillText(n.name,p.x,p.y+28);
 }
 if(guest){
  const p=project(w,h,guest.x,guest.z,.028);
  ctx.beginPath();ctx.arc(p.x,p.y,8,0,2*Math.PI);ctx.fillStyle=ink('#83fadc','#fff');ctx.fill();
  ctx.strokeStyle='#172128';ctx.lineWidth=2;ctx.stroke();
 }
}
