// An original miniature post-production stage. Perspective supplies all desk hit coordinates.
import {DESKS,shots,sec} from './s06-production-handoff-model.js';
const palettes=[['#82c1c8','#2d4a59','#d8eef2'],['#c4a5cc','#50405f','#ead6ed'],['#ddb17a','#564632','#ffe2b5']];
const names=['同步','配乐','交班'];
function camera(w,h){
 const f=Math.min(w*1.27,h*2.12),a=.50,c=Math.cos(a),s=Math.sin(a);
 return ([x,y,z])=>{const dy=y-7.9,dz=z+13.0,d=dz*c-dy*s;return [w*.5+x*f/d,h*.55-(dy*c+dz*s)*f/d+f*.16];};
}
export function deskLayout(w,h){
 const project=camera(w,h);
 const locations=[[-3.9,2.75],[0,5.75],[3.9,2.75]];
 return {project,desks:locations.map(([x,z],i)=>{
  const [cx,cy]=project([x,1.0,z-.48]);
  return {id:DESKS[i],x,z,cx,cy,left:cx-24,top:cy-23,width:48,height:46};
 })};
}
function path(c,pts,color,ink,width=1,close=true){
 c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
 if(color){if(close)c.closePath();c.fillStyle=color;c.fill();}
 if(ink){c.lineWidth=width;c.strokeStyle=ink;c.stroke();}
}
function tag(c,text,x,y,color,size){
 c.font='720 '+Math.round(size)+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(text,x,y);
}
function haze(c,x,y,r,a,b){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,a);g.addColorStop(1,b);
 c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
function scene(c,w,h,reel,desk,frame){
 const {project:p,desks}=deskLayout(w,h);
 const poly=(a,b,k,t)=>path(c,a.map(p),b,k,t);
 const line=(a,b,t)=>path(c,a.map(p),null,b,t,false);
 const light=reel.id==='r07'?'#6585934e':'#6378b85e';
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#17232d');sky.addColorStop(1,'#21262d');
 c.fillStyle=sky;c.fillRect(0,0,w,h);haze(c,w*.47,h*.22,w*.54,light,'#141c2300');
 poly([[-11,0,-3],[11,0,-3],[11,0,16],[-11,0,16]],'#273b43','#73817e');
 for(let z=-2.5;z<=16;z+=1.37)line([[-11,.01,z],[11,.01,z]],'#a5bab22d',.72);
 for(let x=-10;x<=10;x+=1.28)line([[x,.015,-3],[x,.015,16]],'#a5bab22e',.73);
 for(const sign of [-1,1]){
  poly([[sign*9.2,0,-1],[sign*9.2,0,15],[sign*9.2,6.8,15],[sign*9.2,7.3,-1]],'#27313c','#74837f');
  for(let z=0;z<15;z+=2.2)line([[sign*9.16,.1,z],[sign*9.16,7.0,z]],'#b19a795a',1.35);
 }
 poly([[-9.2,0,15],[9.2,0,15],[9.2,6.5,15],[-9.2,6.5,15]],'#34444b','#77867e');
 const screenZ=14.7,y=2.3,lo=-6.1,hi=6.1;
 const primary=reel.id==='r07'?'#203b43':'#383e59';
 poly([[lo,y,screenZ],[hi,y,screenZ],[hi,y+2.6,screenZ],[lo,y+2.6,screenZ]],'#686d60','#a99879');
 poly([[lo+.14,y+.14,screenZ-.02],[hi-.14,y+.14,screenZ-.02],[hi-.14,y+2.46,screenZ-.02],[lo+.14,y+2.46,screenZ-.02]],primary,'#b6b69e');
 const [lx,ly]=p([0,y+1.98,screenZ-.03]);tag(c,reel.version+'  /  24 fps',lx,ly,'#faecd2',Math.max(10,Math.min(16,w*.035)));
 const stages=shots(reel),active=stages.findIndex(s=>frame>=s.start&&frame<s.end);
 for(const [i,t] of stages.entries()){
  const x=lo+.55+i*3.7,r=x+3.62;
  poly([[x,y+.28,screenZ-.02],[r,y+.28,screenZ-.02],[r,y+1.31,screenZ-.02],[x,y+1.31,screenZ-.02]],i===active?'#ae8c63':'#1e2b38',i===active?'#fce4ac':'#7a8790');
  const [tx,ty]=p([(x+r)/2,y+.8,screenZ-.05]);tag(c,String(t.start)+'–'+String(t.end),tx,ty,i===active?'#231f22':'#ece6d7',Math.max(8,Math.min(12,w*.026)));
 }
 for(const d of [...desks].reverse()){
  const i=DESKS.indexOf(d.id),[tint,wood,white]=palettes[i],active=desk===d.id,x=d.x,z=d.z;
  const base=[x-1.12,x+1.12,z-.82,z+.74];
  const [l,r,a,b]=base;
  // The desks have physical aprons, top surfaces and a black-slate display.
  poly([[l,0,a],[r,0,a],[r,0,b],[l,0,b]],'#22616925',active?'#eec58c50':null);
  poly([[l,.02,a],[r,.02,a],[r,.62,a],[l,.62,a]],'#483a34','#8d7861');
  poly([[r,.02,a],[r,.02,b],[r,.62,b],[r,.62,a]],'#342f34','#6d6158');
  poly([[l,.62,a],[r,.62,a],[r,.62,b],[l,.62,b]],'#766550',active?'#ffe0a8':'#a48a68');
  poly([[l+.18,.66,a+.12],[r-.18,.66,a+.12],[r-.18,1.47,b-.22],[l+.18,1.47,b-.22]],wood,tint,active?1.7:.75);
  haze(c,d.cx,d.cy,active?30:19,active?tint+'58':tint+'25',tint+'00');
  c.fillStyle='#17252c';c.fillRect(d.cx-22,d.cy-8,44,18);
  c.strokeStyle=active?'#ffe1ad':tint;c.strokeRect(d.cx-22,d.cy-8,44,18);
  tag(c,names[i],d.cx,d.cy+1,white,Math.max(11,Math.min(15,w*.035)));
 }
 const play=p([-7.9,.2,11]);
 tag(c,sec(frame),play[0],play[1],'#f2d5a4',Math.max(9,Math.min(15,w*.025)));
 return desks;
}
export function mountHandoff(canvas,choose){
 let c;try{c=canvas.getContext('2d',{alpha:false});}catch{}
 if(!c){canvas.dataset.renderer='unavailable';return {available:false,draw(){}};}
 canvas.dataset.renderer='perspective';
 let state,w=0,h=0,targets=[];
 function draw(){
  if(!state)return;
  const r=canvas.getBoundingClientRect(),px=Math.min(window.devicePixelRatio||1,2,1600/r.width);
  w=r.width;h=r.height;if(!w||!h)return;
  const W=Math.round(w*px),H=Math.round(h*px);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
  c.setTransform(W/w,0,0,H/h,0,0);targets=scene(c,w,h,...state);
 }
 canvas.addEventListener('click',event=>{
  const r=canvas.getBoundingClientRect(),x=(event.clientX-r.left)*w/r.width,y=(event.clientY-r.top)*h/r.height;
  const hit=targets.find(o=>x>=o.left&&x<=o.left+o.width&&y>=o.top&&y<=o.top+o.height);
  if(hit)choose(hit.id);
 });
 if(window.ResizeObserver)new ResizeObserver(draw).observe(canvas);else window.addEventListener('resize',draw);
 return {available:true,draw(...args){state=args;draw();}};
}
