import {COUNT,VOICES,RANGES} from './inner-voice-chamber-model.js';

const U='#f1c0f0',L='#aee9ff';
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>v.map(a=>a/Math.hypot(...v));
const eye=[2.4,6.0,-15.4],fwd=unit(sub([0,2.7,4],eye)),right=unit(cross([0,1,0],fwd)),up=cross(fwd,right);
const xx=i=>-5.89+i*1.48;
const zOf=v=>v==='upper'?3.1:3.7;
const yy=(v,n)=>(v==='upper'?2.86:.27)+(n-RANGES[v][0])*.09;
export function chamberProject(w,h){const scale=Math.min(w*1.29,h*2.78);return (p)=>{const d=sub(p,eye),z=Math.max(.22,dot(d,fwd));return[w*.50+scale*dot(d,right)/z,h*.49-scale*dot(d,up)/z,z];};}
export const chamberNotePoint=(P,voice,at,pitch)=>P([xx(at)+.16,yy(voice,pitch),zOf(voice)]);
function draw(ctx,pts,fill,ink,width=1){
 ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const [x,y]of pts.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(ink){ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();}
}
function glow(ctx,[x,y],radius,rgb,a){const g=ctx.createRadialGradient(x,y,0,x,y,radius);g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(1,'rgba('+rgb+',0)');ctx.fillStyle=g;ctx.fillRect(x-radius,y-radius,2*radius,2*radius);}
function room(ctx,P,w,h){
 const b=(a,c,i,k)=>draw(ctx,a.map(P),c,i,k);
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#292844');g.addColorStop(.49,'#404968');g.addColorStop(1,'#232637');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.46,h*.36],w*.62,'190,136,221',.24);
 b([[-13,.01,-.7],[13,.01,-.7],[13,.01,19],[-13,.01,19]],'#3a3a59','#aca7c661',.9);
 for(let x=-13;x<14;x++)b([[x,.04,-.7],[x,.04,19]],null,'#c9add02a',.6);
 for(let z=0;z<20;z++)b([[-13,.04,z],[13,.04,z]],null,'#cbb1d632',.7);
 for(const z of [13.6,11.1,8.6,6.2]){
  const a=[[-8.6,0,z],...Array.from({length:21},(_,i)=>{const angle=Math.PI-i*Math.PI/20;return[8.6*Math.cos(angle),3.9+4.3*Math.sin(angle),z];}),[8.6,0,z]];
  b(a,null,'#30354f',w*.016);b(a,null,'#a4a6cba0',1.05);
  for(const x of [-7.4,7.4])glow(ctx,P([x,1.7,z]),w*.032,'182,201,249',.46);
 }
 for(const v of VOICES){
  const [min,max]=RANGES[v],z=zOf(v),start=xx(0),end=xx(8),top=yy(v,max)+.07,base=yy(v,min)-.06,ink=v==='upper'?U:L;
  b([[start,base,z],[end,base,z],[end,top,z],[start,top,z]],v==='upper'?'#65507183':'#405c7783',ink+'99',1.2);
  for(let i=0;i<=COUNT;i++)b([[xx(i),base,z],[xx(i),top,z]],null,ink+(i%2===0?'7f':'3d'),i%2===0?1.13:.62);
  for(let n=min;n<=max;n++)b([[start,yy(v,n),z],[end,yy(v,n),z]],null,ink+(n%12===0?'80':'20'),n%12===0?.91:.56);
  ctx.textAlign='right';ctx.fillStyle=ink;ctx.font=Math.max(8,Math.min(12,w*.014))+'px ui-monospace,monospace';
  const [x,y]=P([start-.23,top+.08,z]);ctx.fillText(v==='upper'?'HIGH / 高':'LOW / 低',x+35,y-5);
 }
 ctx.textAlign='center';ctx.fillStyle='#e7d4ec';
 for(let i=0;i<8;i++){const [x,y]=P([xx(i)+.56,.02,3.76]);ctx.fillText(i%2===0?String(i/2+1):'&',x,y+11);}
}
function overlay(ctx,P,w,state){
 for(const v of VOICES){
  const [min,max]=RANGES[v],z=zOf(v),ink=v==='upper'?U:L;
  if(state.guided){for(const at of state.hints[v]){const x=xx(at)+.16;ctx.setLineDash([3,4]);draw(ctx,[[x,yy(v,min),z],[x,yy(v,max),z]].map(P),null,ink+'85',1.15);ctx.setLineDash([]);}}
  if(state.active===v){
   const x=xx(state.selected)+.16;draw(ctx,[[x,yy(v,min),z],[x,yy(v,max),z]].map(P),null,ink+'d4',1.8);
  }
  if(state.beat>=0){
   const x=xx(state.beat);draw(ctx,[[x,yy(v,min),z],[x+1.46,yy(v,min),z],[x+1.46,yy(v,max),z],[x,yy(v,max),z]].map(P),state.reduced?'#ffe3b827':'#ffe3b842',null);
  }
  for(const n of state.written[v]){
   const x=xx(n.at)+.16,end=x+1.48*n.length-.29,y=yy(v,n.pitch),rad=.048;
   const error=state.result?.[v]?.issues.some(i=>i.at===n.at);
   const color=error?'#ffbda9':ink;
   const q=chamberNotePoint(P,v,n.at,n.pitch);
   glow(ctx,q,Math.max(6,w*.024),v==='upper'?'232,155,234':'169,228,255',.53);
   draw(ctx,[[x,y+rad,z],[end,y+rad,z],[end,y+rad,z+.24],[x,y+rad,z+.24]].map(P),color+'8c',color,.65);
   draw(ctx,[[x,y-rad,z],[end,y-rad,z],[end,y+rad,z],[x,y+rad,z]].map(P),color,color,.85);
   if(v===state.active&&state.selected===n.at){
    ctx.fillStyle=color;ctx.textAlign='left';ctx.font=Math.max(8,Math.min(11,w*.014))+'px ui-monospace,monospace';ctx.fillText(state.name(n.pitch),q[0],q[1]-6);
   }
  }
 }
}
export function mountChamber(canvas,place){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.ivRenderer='unavailable';return{available:false,render(){},dispose(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,pixel=0,P=chamberProject(1,1),state=null;
 function render(){
  const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nr=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1450/nw));
  if(nw!==w||nh!==h||nr!==pixel){w=nw;h=nh;pixel=nr;P=chamberProject(w,h);bg.width=canvas.width=w*pixel;bg.height=canvas.height=h*pixel;ctx.setTransform(pixel,0,0,pixel,0,0);bgc.setTransform(pixel,0,0,pixel,0,0);room(bgc,P,w,h);}
  ctx.drawImage(bg,0,0,w,h);if(state)overlay(ctx,P,w,state);
 }
 function click(e){
  if(e.button!==0||e.isPrimary===false||!state)return;
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  let best=null,dist=Math.min(22,Math.max(10,w*.022));
  for(const v of VOICES){
   const [min,max]=RANGES[v];for(let i=0;i<COUNT;i++)for(let n=min;n<=max;n++){const [u,q]=chamberNotePoint(P,v,i,n),d=Math.hypot(x-u,y-q);if(d<dist){dist=d;best=[v,i,n];}}
  }
  if(best)place(...best);
 }
 const observer=win.ResizeObserver?new win.ResizeObserver(render):null;observer?.observe(canvas);if(!observer)win.addEventListener('resize',render);
 canvas.addEventListener('pointerdown',click);canvas.dataset.ivRenderer='perspective';
 return{available:true,render(next){state=next;canvas.dataset.ivHints=next.guided?'guided':'none';canvas.dataset.ivPlayback=next.referencePlaying?'neutral':next.beat>=0?'own':'idle';render();},
  dispose(){observer?.disconnect();if(!observer)win.removeEventListener('resize',render);canvas.removeEventListener('pointerdown',click);}};
}
