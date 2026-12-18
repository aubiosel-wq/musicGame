import {COLORS,SLOTS} from './resonance-forge-model.js';
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[2.41,7.93,-17.56],f=unit(sub([0,3.05,5.20],eye)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const nodes=[[-4.8,1.13],[0,2.95],[4.72,1.82]],altitude=k=>2.27+k*.335;
const shade=['135,207,245','241,181,114','228,154,244'];
export function forgeProject(w,h){
 const scale=Math.min(w*1.12,h*2.57);
 return p=>{const q=sub(p,eye),z=Math.max(.26,dot(q,f));return[w*.50+scale*dot(q,r)/z,h*.504-scale*dot(q,u)/z,z];};
}
export const forgeHandlePoint=(P,i,k)=>P([nodes[i][0],altitude(k),nodes[i][1]-.08]);
function poly(ctx,P,p,fill,stroke,k=1){
 const pts=p.map(P);ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
 for(const [x,y]of pts.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=k;ctx.stroke();}
}
function label(ctx,[x,y],s,n,c,dy=0){ctx.fillStyle=c;ctx.textAlign='center';ctx.font='650 '+n+'px ui-monospace,monospace';ctx.fillText(s,x,y+dy);}
function glow(ctx,[x,y],rad,c,a){const g=ctx.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,'rgba('+c+','+a+')');g.addColorStop(1,'rgba('+c+',0)');ctx.fillStyle=g;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);}
function ring(x,y,z,r){return Array.from({length:38},(_,i)=>{const a=i/38*Math.PI*2;return[x+r*Math.cos(a),y+r*Math.sin(a),z];});}
function room(ctx,P,w,h){
 const b=(p,fill,stroke,k)=>poly(ctx,P,p,fill,stroke,k);
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#27283b');g.addColorStop(.54,'#554d61');g.addColorStop(1,'#4a4759');
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);glow(ctx,[w*.41,h*.31],w*.53,'152,171,234',.21);glow(ctx,[w*.62,h*.36],w*.6,'225,169,119',.18);
 b([[-15,.001,-6],[15,.001,-6],[15,.001,21],[-15,.001,21]],'#555969','#baadb092');
 for(let x=-15;x<=15;x++)b([[x,.02,-6],[x,.02,21]],null,'#d4bcce2a',.75);
 for(let z=-6;z<=21;z++)b([[-15,.024,z],[15,.024,z]],null,'#c6b1c833',.75);
 for(const z of [16.5,13,9.1,6.3]){
  const pillar=[[-9.02,0,z],[-9.02,4.41,z],[-7.62,6.38,z],[-5.69,7.42,z],[5.69,7.42,z],[7.62,6.38,z],[9.02,4.41,z],[9.02,0,z]];
  b(pillar,null,'#434255',Math.max(7,w*.021));b(pillar,null,'#d0c0d6a5',1.34);
  for(const x of [-8.48,8.48]){
   const p=P([x,2.97,z]);glow(ctx,p,Math.max(11,w*.048),'239,182,112',.47);
   b([[x-.071,2.60,z],[x+.078,2.60,z],[x+.078,3.27,z],[x-.071,3.27,z]],'#fee5b2','#c79769');
  }
 }
 b([[-6.58,.11,-.63],[6.48,.11,-.63],[6.48,.11,7.36],[-6.58,.11,7.36]],'#626476','#c2a8bcb5');
 b([[-6.58,.11,-.63],[6.48,.11,-.63],[6.48,0,-.63],[-6.58,0,-.63]],'#494961','#b7a7b996');
 for(const z of [.52,3.45,6])b([[-6.46,.116,z],[6.36,.116,z]],null,'#d4b1ba59',.84);
}
function openForge(ctx,P,w,s){
 for(const [i,[x,z]]of nodes.entries()){
  const color=COLORS[i],selected=s.selected===i,k=s.sizes[i],y=altitude(k),m=s.listening===i||s.listening==='all';
  const b=(p,f,c,j)=>poly(ctx,P,p,f,c,j),p=(a,b,c=0)=>[x+a,b,z+c];
  glow(ctx,forgeHandlePoint(P,i,k),Math.max(12,w*.076),shade[i],m?.46:selected?.29:.16);
  const plinth=[p(-1.65,.51,-.76),p(1.65,.51,-.76),p(1.65,.51,1.13),p(-1.65,.51,1.13)];
  b(plinth,'#6b6579',color+'b6',1.4);
  b([p(-1.65,.51,-.76),p(1.65,.51,-.76),p(1.65,.11,-.76),p(-1.65,.11,-.76)],'#4c4b64',color+'8d');
  b([p(1.65,.51,-.76),p(1.65,.51,1.13),p(1.65,.11,1.13),p(1.65,.11,-.76)],'#514d65',color+'6d');
  // The decorative rails indicate adjustable semitone height, never reveal the blind trial.
  for(const a of [-1.15,1.15])b([p(a,.52,.31),p(a,5.92,.31)],null,color+'51',1.3);
  const span=SLOTS[i];
  if(span)for(let q=span[0];q<=span[1];q++){const h=altitude(q);b([p(-1.12,h,.31),p(1.12,h,.31)],null,color+'47',.98);}
  const y0=1.02;
  const fork=[p(-.58,y,.11),p(-.58,y0+.49,.11),p(-.43,y0+.19,.11),p(-.22,y0,.11),p(.22,y0,.11),p(.43,y0+.19,.11),p(.58,y0+.49,.11),p(.58,y,.11)];
  b(fork,null,'#35334b',Math.max(6,w*.016));b(fork,null,color,Math.max(3,w*.0081));
  b([p(0,.59,.12),p(0,y0,.12)],null,color,Math.max(3,w*.0063));
  b(ring(x,y,z-.07,.292),'#564c61',color,1.7);b(ring(x,y,z-.11,.133),color,'#fff2e6');
  label(ctx,P(p(0,.32,-.79)),['BASS / REF','VOICE 2','VOICE 3'][i],Math.max(7,Math.min(12,w*.014)),color,5);
  label(ctx,P(p(0,y+.34,-.095)),i===0?'0 st':'+'+k+' st',Math.max(7,Math.min(13,w*.014)),color,1);
 }
}
function blindForge(ctx,P,w){
 const b=(p,f,c,k)=>poly(ctx,P,p,f,c,k),z=2.19;
 // Hermetic cabinet: all held-out trials use exactly this same drawing, without any signal-driven meter.
 b([[-6.32,.42,z],[6.32,.42,z],[6.32,5.28,z],[-6.32,5.28,z]],'#50586e','#bcb5ca',1.33);
 b([[-6.32,5.28,z],[6.32,5.28,z],[6.73,5.60,z+.57],[-5.96,5.60,z+.57]],'#68728a','#d7cad0',1.21);
 b([[6.32,.42,z],[6.32,5.28,z],[6.73,5.60,z+.57],[6.73,.76,z+.57]],'#3c475e','#acadc3');
 for(const x of [-3.96,0,3.96]){
  b([[x-1.70,1.11,z-.044],[x+1.70,1.11,z-.044],[x+1.70,4.56,z-.044],[x-1.70,4.56,z-.044]],'#414d65','#aab5c58d',1.05);
  for(let i=0;i<9;i++){
   const y=1.37+i*.33;b([[x-1.32,y,z-.077],[x+1.32,y,z-.077]],null,'#b2b4ca58',1.2);
  }
 }
 b([[-2.17,2.45,z-.14],[2.17,2.45,z-.14],[2.17,3.46,z-.14],[-2.17,3.46,z-.14]],'#48536b','#ccbed5',1.24);
 label(ctx,P([0,2.95,z-.20]),'LISTEN ONLY',Math.max(9,Math.min(16,w*.018)),'#efe5ed',4);
}
export function mountResonance(canvas,select,change){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.rfRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,dpr=0,P=forgeProject(1,1),state=null,drag=null;
 function paint(){
  const box=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(box.width)),nh=Math.max(1,Math.round(box.height)),d=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1500/nw));
  if(nw!==w||nh!==h||dpr!==d){w=nw;h=nh;dpr=d;P=forgeProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);room(bgc,P,w,h);}
  ctx.drawImage(bg,0,0,w,h);
  if(state?.mode==='train')openForge(ctx,P,w,state);else blindForge(ctx,P,w);
 }
 function local(e){const b=canvas.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top];}
 function distance(a,b){return Math.hypot(a[0]-b[0],a[1]-b[1]);}
 function adjust(e,i){
  const span=SLOTS[i],q=local(e);let best=span[0],nearest=Infinity;
  for(let n=span[0];n<=span[1];n++){const k=distance(q,forgeHandlePoint(P,i,n));if(k<nearest){nearest=k;best=n;}}
  change(i,best);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(state?.mode!=='train'||e.button!==0||e.isPrimary===false)return;
  const u=local(e),p=nodes.map((_,i)=>({i,d:distance(u,forgeHandlePoint(P,i,state.sizes[i]))})).sort((a,b)=>a.d-b.d)[0];
  if(p.d>Math.max(22,Math.min(55,w*.079)))return;
  e.preventDefault();select(p.i);
  if(SLOTS[p.i]){drag={id:e.pointerId,i:p.i};try{canvas.setPointerCapture(e.pointerId);}catch{}adjust(e,p.i);}
 });
 canvas.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId&&state?.mode==='train')adjust(e,drag.i);});
 for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,e=>{if(e.pointerId===drag?.id)drag=null;});
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(paint).observe(canvas);
 win.addEventListener('resize',paint);canvas.dataset.rfRenderer='perspective';
 return{available:true,render(s){state=s;paint();}};
}
