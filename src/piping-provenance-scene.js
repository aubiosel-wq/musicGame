import {PLACES} from './piping-provenance-model.js';
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[2.24,8.26,-19.81],f=unit(sub([0,3.24,5.19],eye)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const xBay=[-6.55,0,6.55],zBay=8.01,zIntake=1.58,intakeX=[-2.29,2.29];
const colors=['#aee9d7','#ddc6f3','#ffd8ae'],gels=['156,239,203','194,171,242','251,186,117'];
export function provenanceProject(w,h){
 const scale=Math.min(w*1.12,h*2.45);
 return p=>{const d=sub(p,eye),z=Math.max(.27,dot(d,f));return[w*.5+scale*dot(d,r)/z,h*.5-scale*dot(d,u)/z,z];};
}
export const provenanceBayPoint=(P,i)=>P([xBay[i],.90,zBay-.76]);
export const provenanceCratePoint=(P,i)=>P([intakeX[i],.95,zIntake]);
function paint(ctx,P,p,fill,stroke,k=1){
 const pts=p.map(P);ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
 for(const [x,y]of pts.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=k;ctx.stroke();}
}
function label(ctx,[x,y],s,n,c,dy=0){ctx.fillStyle=c;ctx.textAlign='center';ctx.font='650 '+n+'px ui-monospace,monospace';ctx.fillText(s,x,y+dy);}
function glow(ctx,[x,y],radius,c,a){
 const g=ctx.createRadialGradient(x,y,0,x,y,radius);g.addColorStop(0,'rgba('+c+','+a+')');g.addColorStop(1,'rgba('+c+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
}
const circle=(x,y,z,r)=>Array.from({length:29},(_,i)=>{const a=i/29*Math.PI*2;return[x+r*Math.cos(a),y+r*Math.sin(a),z];});
const arch=(x,z,w=2.6)=>[[x-w,0,z],...Array.from({length:35},(_,i)=>{const a=Math.PI*(1-i/34);return[x+w*Math.cos(a),3.15+2.89*Math.sin(a),z];}),[x+w,0,z]];
function room(ctx,P,w,h){
 const draw=(p,fill,ink,k)=>paint(ctx,P,p,fill,ink,k);
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#28333f');g.addColorStop(.60,'#4a626c');g.addColorStop(1,'#3a4754');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.50,h*.29],w*.62,'175,181,182',.23);glow(ctx,[w*.72,h*.51],w*.42,'225,184,124',.2);
 draw([[-16,0,-5],[16,0,-5],[16,0,20],[-16,0,20]],'#526773','#b4bfc5a1');
 for(let x=-16;x<=16;x++)draw([[x,.015,-5],[x,.015,20]],null,'#bacedb2c',.76);
 for(let z=-5;z<=20;z++)draw([[-16,.023,z],[16,.023,z]],null,'#bacedb32',.76);
 for(let i=0;i<3;i++){
  const x=xBay[i],c=colors[i];
  for(const z of [14.2,11.1,8.6]){
   const a=arch(x,z);
   if(z===14.2){
    draw(a,c+'35',c+'91',1.2);
    for(const j of [-1.8,-1.2,-.6,0,.6,1.2,1.8])draw([[x+j,.08,z-.05],[x+j,4.8+(.9-Math.abs(j)*.34),z-.05]],null,c+'44',.86);
   }
   draw(a,null,'#3c4d5a',w*.018);draw(a,null,c+'8f',1.30);
   for(const q of [-2.4,2.4]){
    const p=P([x+q,2.17,z]);glow(ctx,p,w*.036,gels[i],.43);
    draw([[x+q-.06,1.9,z],[x+q+.06,1.9,z],[x+q+.06,2.58,z],[x+q-.06,2.58,z]],c,c,1);
   }
  }
  const y=.27,z=zBay;
  draw([[x-1.72,y,z-1.39],[x+1.72,y,z-1.39],[x+1.72,y,z+1.32],[x-1.72,y,z+1.32]],c+'44',c,1.35);
  draw([[x-1.72,y,z-1.39],[x+1.72,y,z-1.39],[x+1.72,.02,z-1.39],[x-1.72,.02,z-1.39]],'#425963',c+'82');
  const path=[[0,.04,zIntake+1.21],[x*.27,.04,4.55],[x,.04,zBay-1.42]];
  draw(path,null,c+'54',w*.025);draw(path,null,'#45606c',w*.016);draw(path,null,c+'7f',1.2);
 }
 draw([[-4.09,.22,zIntake-1.01],[4.09,.22,zIntake-1.01],[4.09,.22,zIntake+1.12],[-4.09,.22,zIntake+1.12]],'#607b86','#b7d4d9',1.17);
 draw([[-4.09,.22,zIntake-1.01],[4.09,.22,zIntake-1.01],[4.09,.02,zIntake-1.01],[-4.09,.02,zIntake-1.01]],'#49606b','#abced3',1.0);
 label(ctx,P([0,.11,zIntake-1.16]),'INTAKE / SOURCE CARDS',Math.max(7,Math.min(11,w*.012)),'#d2ebe7',8);
}
function crate(ctx,P,w,x,z,text,selected,y=.23){
 const d=.70,p=(a,b,c)=>[x+a,y+b,z+c];
 const front=[p(-d,0,-.49),p(d,0,-.49),p(d,.96,-.49),p(-d,.96,-.49)];
 const roof=[p(-d,.96,-.49),p(d,.96,-.49),p(d,.96,.52),p(-d,.96,.52)];
 const side=[p(d,0,-.49),p(d,0,.52),p(d,.96,.52),p(d,.96,-.49)];
 const c=selected?'#eed2a2':'#d1c8bc',a=(nodes,f,k)=>paint(ctx,P,nodes,f,k,selected?1.55:1.05);
 a(side,'#6d6669',c);a(front,selected?'#958577':'#827a7e',c);a(roof,selected?'#bfa687':'#a2958f',c);
 for(const dx of [-.51,.54])a([p(dx,.10,-.51),p(dx,.86,-.51)],null,'#dfd8cd');
 label(ctx,P(p(0,.47,-.54)),text,Math.max(9,Math.min(15,w*.017)),'#fff8e5',2);
}
function overlay(ctx,P,w,v){
 for(const [i,k]of v.case.bays.entries()){
  const x=xBay[i],z=zBay,c=colors[i],pl=PLACES[k],current=v.plan[v.selected]?.venue===k;
  if(current)glow(ctx,provenanceBayPoint(P,i),w*.064,gels[i],.25);
  const p=(a,b,d=0)=>[x+a,b,z+d];
  paint(ctx,P,[p(-2.30,4.31,-.09),p(2.30,4.31,-.09),p(2.30,5.15,.08),p(-2.30,5.15,.08)],'#3e5864',c,1.3);
  label(ctx,P(p(0,4.70,-.145)),pl.english,Math.max(7,Math.min(12,w*.014)),c,1);
  const items=v.case.items.filter(id=>v.plan[id]?.venue===k);
  for(const [j,id]of items.entries())crate(ctx,P,w,x+(j-(items.length-1)/2)*1.52,z-.13,v.case.items.indexOf(id)===0?'A':'B',id===v.selected,.28);
  if(!items.length)label(ctx,provenanceBayPoint(P,i),'0'+(i+1),Math.max(8,Math.min(12,w*.015)),c,3);
  for(const dx of [-1.9,1.9])paint(ctx,P,circle(x+dx,.37,z-1.42,.081),c,c);
 }
 for(const [i,id]of v.case.items.entries()){
  const x=intakeX[i],tag=i===0?'A':'B';
  if(id===v.selected)glow(ctx,provenanceCratePoint(P,i),w*.071,'248,216,161',.29);
  // Persistent intake labels let players select and reroute an already shelved item.
  if(v.plan[id]?.venue)label(ctx,P([x,.29,zIntake]),tag,Math.max(8,Math.min(13,w*.015)),'#fff5d5',4);
  else crate(ctx,P,w,x,zIntake,tag,id===v.selected);
 }
}
export function mountProvenance(canvas,select,place){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.ppRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,dpr=0,P=provenanceProject(1,1),state=null;
 function render(){
  const b=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(b.width)),nh=Math.max(1,Math.round(b.height)),d=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1500/nw));
  if(nw!==w||nh!==h||dpr!==d){w=nw;h=nh;dpr=d;P=provenanceProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);room(bgc,P,w,h);}
  ctx.drawImage(bg,0,0,w,h);if(state)overlay(ctx,P,w,state);
 }
 function target(e,k='all'){
  if(!state)return null;
  const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,d=([px,py])=>Math.hypot(x-px,(y-py)*.88);
  const a=state.case.bays.map((id,i)=>({id,type:'bay',d:d(provenanceBayPoint(P,i))}));
  if(k==='all')for(const [i,id]of state.case.items.entries())a.push({id,type:'crate',d:d(provenanceCratePoint(P,i))});
  const hit=a.sort((a,b)=>a.d-b.d)[0];
  return hit?.d<Math.max(25,Math.min(72,w*.10))?hit:null;
 }
 canvas.addEventListener('click',e=>{const p=target(e);if(p?.type==='crate')select(p.id);else if(p?.type==='bay')place(state.selected,p.id);});
 canvas.addEventListener('dragover',e=>{if(target(e,'bay')){e.preventDefault();e.dataTransfer.dropEffect='move';}});
 canvas.addEventListener('drop',e=>{
  const p=target(e,'bay');if(!p)return;e.preventDefault();place(e.dataTransfer.getData('text/plain'),p.id);
 });
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(render).observe(canvas);
 win.addEventListener('resize',render);canvas.dataset.ppRenderer='perspective';return{available:true,render(s){state=s;render();}};
}
