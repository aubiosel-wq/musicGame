import {RATIOS,THRESHOLD,hardKnee} from './compressor-studio-model.js';
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2]];
const cross3=(a,b)=>[...cross(a,b),a[0]*b[1]-a[1]*b[0]];
const eye=[2.53,7.7,-17.71],f=unit(sub([0,3.74,5.48],eye)),r=unit(cross3([0,1,0],f)),u=cross3(f,r);
const worldX=d=>-7.33+(d+54)*.266;
const worldY=d=>1.16+(d+54)*.111;
const PZ=6.07,END=-5;
export function compressorProject(w,h){
 const scale=Math.min(w*1.18,h*2.44);
 return p=>{const q=sub(p,eye),z=Math.max(.25,dot(q,f));return[w*.50+scale*dot(q,r)/z,h*.49-scale*dot(q,u)/z,z];};
}
export const kneePoint=(P,p)=>P([worldX(p.threshold),worldY(p.threshold+p.makeup),PZ-.12]);
export const ratioPoint=(P,p)=>P([worldX(END),worldY(hardKnee(END,p.threshold,p.ratio)+p.makeup),PZ-.12]);
function shape(ctx,P,p,fill,stroke,k=1){
 const pts=p.map(P);ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
 for(const [x,y]of pts.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=k;ctx.stroke();}
}
function label(ctx,[x,y],s,n,c,dy=0){ctx.fillStyle=c;ctx.textAlign='center';ctx.font='650 '+n+'px ui-monospace,monospace';ctx.fillText(s,x,y+dy);}
function glow(ctx,[x,y],rad,rgb,a){const g=ctx.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(1,'rgba('+rgb+',0)');ctx.fillStyle=g;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);}
const circle=(x,y,z,r)=>Array.from({length:31},(_,i)=>{const t=i/31*Math.PI*2;return[x+r*Math.cos(t),y+r*Math.sin(t),z];});
function room(ctx,P,w,h){
 const b=(p,f,c,k)=>shape(ctx,P,p,f,c,k);
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#242936');g.addColorStop(.55,'#5d5865');g.addColorStop(1,'#444452');
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);glow(ctx,[w*.56,h*.34],w*.6,'217,162,115',.19);glow(ctx,[w*.38,h*.53],w*.45,'123,175,211',.16);
 b([[-16,0,-4],[16,0,-4],[16,0,20],[-16,0,20]],'#586271','#bfbdc152');
 for(let x=-16;x<=16;x++)b([[x,.019,-4],[x,.019,20]],null,'#d4c9d12d',.76);
 for(let z=-4;z<=20;z++)b([[-16,.024,z],[16,.024,z]],null,'#c5c1cc30',.74);
 for(const z of [17,13,9.3,7.6]){
  const arch=[[-9.85,0,z],[-9.85,5.52,z],[-8,7.66,z],[8,7.66,z],[9.85,5.52,z],[9.85,0,z]];
  b(arch,null,'#444856',Math.max(6,w*.019));b(arch,null,'#c4adb290',1.34);
  for(const x of [-9.20,9.20]){
   const q=P([x,4.09,z]);glow(ctx,q,w*.035,'255,199,143',.5);
   b([[x-.057,3.70,z],[x+.062,3.70,z],[x+.062,4.54,z],[x-.057,4.54,z]],'#fee5ae','#d0ab87',.9);
  }
 }
 b([[-7.97,.76,PZ],[7.50,.76,PZ],[7.50,7.55,PZ],[-7.97,7.55,PZ]],'#474859','#bea8ac',1.38);
 b([[-7.76,.89,PZ-.028],[7.33,.89,PZ-.028],[7.33,7.29,PZ-.028],[-7.76,7.29,PZ-.028]],'#333d51','#acbac3a7',1.1);
 for(let k=-54;k<=0;k+=6){
  const x=worldX(k),y=worldY(k);
  b([[x,worldY(-54),PZ-.045],[x,worldY(0),PZ-.045]],null,'#a8adcd46',1);
  b([[worldX(-54),y,PZ-.045],[worldX(0),y,PZ-.045]],null,'#a8adcd46',1);
  const size=Math.max(6,Math.min(11,w*.013));
  label(ctx,P([x,worldY(-54)-.14,PZ-.08]),String(k),size,'#d6dbe9',5);
  label(ctx,P([worldX(-54)-.26,y,PZ-.08]),String(k),size,'#d6dbe9',2);
 }
 b([[worldX(-54),worldY(-54),PZ-.07],[worldX(0),worldY(0),PZ-.07]],null,'#a7bdd19f',1.6);
 label(ctx,P([0,7.54,PZ-.02]),'TRANSFER CURVE / dBFS PK',Math.max(7,Math.min(13,w*.015)),'#eed7bc',1);
 label(ctx,P([4.50,.58,PZ-.13]),'INPUT →',Math.max(7,Math.min(12,w*.013)),'#e4d5e5',4);
 // Shelf and hardware at the foot of the curve comparator.
 b([[-6.93,.48,1.48],[6.81,.48,1.48],[6.81,.48,4.42],[-6.93,.48,4.42]],'#66737a','#c4b6a9');
 b([[-6.93,.48,1.48],[6.81,.48,1.48],[6.81,.04,1.48],[-6.93,.04,1.48]],'#495965','#c1b4ab92');
 for(const x of [-3.8,0,3.8]){
  b([[x-1.53,.5,2.02],[x+1.53,.5,2.02],[x+1.53,1.03,3.02],[x-1.53,1.03,3.02]],'#536171','#b8b6c7b0');
  b(circle(x,.77,2.43,.18),'#b8a89e','#efd6bf',1.05);
 }
}
function display(ctx,P,w,s){
 const k=s.knobs,c=(p,f,i,n)=>shape(ctx,P,p,f,i,n),z=PZ-.12;
 const plot=(db)=>[worldX(db),worldY(hardKnee(db,k.threshold,k.ratio)+k.makeup),z];
 const cp=plot(k.threshold),rp=plot(END),ink='#f7cd97',blue='#a6e7f1';
 c([plot(-48),cp,rp],null,ink,2.5);
 c([[worldX(k.threshold),1.23,z],[cp[0],cp[1],z]],null,ink+'7e',1.2);
 c([[rp[0],worldY(-44),z],[rp[0],worldY(-4),z]],null,blue+'96',1.22);
 for(const x of s.measurement?.test||[]){
  const pt=[worldX(x.input),worldY(x.output),z-.035];
  c(circle(...pt,.083),'#a6e7f1','#e9f8fa',.9);
 }
 const drawGrip=(p,radius,color,rgb)=>{
  glow(ctx,P(p),Math.max(12,w*.044),rgb,.48);
  c(circle(p[0],p[1],p[2]-.017,radius),'#52606c',color,2.0);
  c(circle(p[0],p[1],p[2]-.036,radius*.46),color,'#f4e4d4',1);
 };
 drawGrip(cp,.22,ink,'252,183,102');drawGrip(rp,.22,blue,'141,221,240');
 const n=Math.max(7,Math.min(12,w*.014));
 label(ctx,P([cp[0],cp[1]+.36,z]),'T '+k.threshold,n,ink,-3);
 label(ctx,P([rp[0],rp[1]+.33,z]),k.ratio+':1',n,blue,-2);
 for(const [i,x]of [-3.8,0,3.8].entries())label(ctx,P([x,.78,2.02]),['KNEE','RATIO','POST GAIN'][i],n,'#fff0e0',4);
}
export function mountCompressor(canvas,interact){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.csRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,dpr=0,P=compressorProject(1,1),state=null,drag=null;
 function render(){
  const b=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(b.width)),nh=Math.max(1,Math.round(b.height)),d=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1500/nw));
  if(nw!==w||nh!==h||dpr!==d){w=nw;h=nh;dpr=d;P=compressorProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);room(bgc,P,w,h);}
  ctx.drawImage(bg,0,0,w,h);if(state)display(ctx,P,w,state);
 }
 const coords=e=>{const box=canvas.getBoundingClientRect();return[e.clientX-box.left,e.clientY-box.top];};
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 function move(e,which){
  const p=coords(e),k=state.knobs,opts=which==='threshold'?Array.from({length:THRESHOLD[1]-THRESHOLD[0]+1},(_,i)=>THRESHOLD[0]+i):RATIOS;
  const point=which==='threshold'?kneePoint:ratioPoint;
  const best=opts.map(v=>({v,d:distance(point(P,{...k,[which]:v}),p)})).sort((a,b)=>a.d-b.d)[0];
  interact(which,best.v);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(!state||e.button!==0||e.isPrimary===false)return;
  const p=coords(e),a=distance(p,kneePoint(P,state.knobs)),b=distance(p,ratioPoint(P,state.knobs));
  if(Math.min(a,b)>Math.max(21,Math.min(48,w*.077)))return;
  e.preventDefault();drag={id:e.pointerId,which:a<b?'threshold':'ratio'};try{canvas.setPointerCapture(e.pointerId);}catch{}
  move(e,drag.which);
 });
 canvas.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)move(e,drag.which);});
 for(const n of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(n,e=>{if(drag?.id===e.pointerId)drag=null;});
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(render).observe(canvas);
 win.addEventListener('resize',render);canvas.dataset.csRenderer='perspective';return{available:true,render(s){state=s;render();}};
}
