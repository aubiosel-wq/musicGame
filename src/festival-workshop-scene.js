import {SLOT_COUNT,slotLabel,IDS,ROOMS,reservations} from './festival-workshop-model.js';
const d=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>v.map(n=>n/Math.hypot(...v));
const eye=[3.0,8.7,-13.1],ahead=unit(d([0,1.0,4.2],eye)),right=unit(cross([0,1,0],ahead)),up=cross(ahead,right);
const x=i=>-6.21+i*1.38;
const z=id=>id==='river'?5.60:2.55;
const tabletop=1.27;
const paints={trio:['#bde9cb','#405c53'],screen:['#ffc6a2','#73564d'],forum:['#d4c4fa','#5b5075']};
export function deckCamera(w,h){
 const scale=Math.min(w*1.25,h*2.78),cx=w*.5,cy=h*.50;
 return {
  project(p){const t=d(p,eye),dep=Math.max(.25,dot(t,ahead));return[cx+scale*dot(t,right)/dep,cy-scale*dot(t,up)/dep,dep];},
  inverse(u,v){const dx=(u-cx)/scale,dy=(cy-v)/scale,dir=ahead.map((n,i)=>n+dx*right[i]+dy*up[i]);
   if(dir[1]>=0)return null;const k=(tabletop-eye[1])/dir[1];return[eye[0]+k*dir[0],eye[2]+k*dir[2]];},
 };
}
export function cellPosition(cam,room,slot){return cam.project([x(slot+.5),tabletop,z(room)]);}
function renderPath(ctx,pts,fill,ink,width=1){ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const[u,v]of pts.slice(1))ctx.lineTo(u,v);if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(ink){ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();}}
function glow(ctx,[u,v],r,rgb,a){const g=ctx.createRadialGradient(u,v,0,u,v,r);g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(1,'rgba('+rgb+',0)');ctx.fillStyle=g;ctx.fillRect(u-r,v-r,r*2,r*2);}
function box(ctx,P,cx,y,cz,w,h,dep,palette){const l=cx-w/2,r=cx+w/2,n=cz-dep/2,f=cz+dep/2,t=y+h;
 const b=(points,ink)=>renderPath(ctx,points.map(P),ink,'#c0c7b73e',.72);
 b([[l,t,n],[r,t,n],[r,t,f],[l,t,f]],palette[0]);b([[l,y,n],[r,y,n],[r,t,n],[l,t,n]],palette[1]);
 b([[l,y,n],[l,y,f],[l,t,f],[l,t,n]],palette[2]);}
function room(ctx,P,w,h){
 const s=(a,b,c,d)=>renderPath(ctx,a.map(P),b,c,d);
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#293842');bg.addColorStop(.48,'#475c5b');bg.addColorStop(1,'#22333d');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.48,h*.38],w*.61,'160,197,176',.26);
 for(let i=-12;i<14;i++)s([[i,0,-2],[i,0,19]],null,'#b5d1c130',.63);
 for(let i=0;i<19;i++)s([[-13,0,i],[13,0,i]],null,'#c1cdb02b',.67);
 const p=['#64716c','#3d5355','#354c4e'],c=['#af9778','#67574d','#4e4c48'];
 s([[-9,0,15],[9,0,15],[9,7,15],[-9,7,15]],'#39474f','#b0c2ab55',.8);
 for(let i=-7;i<=7;i+=2){
  box(ctx,P,i,.6,14,1.61,3.34,.68,p);
  for(let j=0;j<5;j++)s([[i-.66,1+j*.46,13.60],[i+.66,1+j*.46,13.60]],null,'#d4b7927c');
 }
 for(const a of [-6.9,6.9]){box(ctx,P,a,.1,3.8,.63,1.05,.66,c);box(ctx,P,a,.1,6.6,.63,1.05,.66,c);}
 box(ctx,P,0,1.04,4.15,13.55,.22,5.88,c);
 box(ctx,P,0,1.25,4.15,13.22,.015,5.60,p);
 for(const id of ['river','lane']){
  const depth=z(id);
  s([[x(0),tabletop,depth-.74],[x(9),tabletop,depth-.74],[x(9),tabletop,depth+.74],[x(0),tabletop,depth+.74]],id==='river'?'#415858':'#544e64','#d3c5a190',1.05);
  for(let i=0;i<=SLOT_COUNT;i++)s([[x(i),tabletop,depth-.74],[x(i),tabletop,depth+.74]],null,'#e2d6b193',1.04);
 }
 ctx.font=Math.max(8,Math.min(12,w*.013))+'px ui-monospace,monospace';
 ctx.textAlign='center';ctx.fillStyle='#f9dfba';
 for(let i=0;i<SLOT_COUNT;i++){
  const [u,v]=P([x(i+.5),tabletop,1.35]);
  ctx.fillText(w<480?String(i+1):slotLabel(i),u,v+9);
 }
 for(const id of Object.keys(ROOMS)){
  const [u,v]=P([x(0)+1.03,tabletop,z(id)+1.00]);ctx.fillStyle=id==='river'?'#d0ffe9':'#ede2ff';ctx.fillText(id==='river'?'RIVER / 主厅':'LANE / 小厅',u,v-4);
 }
}
function layer(ctx,P,w,state){
 const s=(a,b,c,d)=>renderPath(ctx,a.map(P),b,c,d);
 if(Number.isInteger(state.pointer)){
  const i=state.pointer;s([[x(i),tabletop+.02,1.82],[x(i+1),tabletop+.02,1.82],[x(i+1),tabletop+.02,6.46],[x(i),tabletop+.02,6.46]],'#ffd9a25a','#ffdfac',1.1);
 }
 for(const [j,id] of IDS.entries()){
  const entry=state.plan[id],d=reservations(id,entry);if(!d)continue;
  const color=paints[id][0],dark=paints[id][1],depth=z(d.room)+(j-1)*.29,y=tabletop+.12+j*.085;
  const bar=(a,b,solid)=>{
   a=Math.max(0,a);b=Math.min(SLOT_COUNT,b);if(a>=b)return;
   const center=(x(a)+x(b))/2,wid=x(b)-x(a)-.095;
   box(ctx,P,center,y,depth,wid,solid?.16:.056,solid?.39:.29,[solid?color:dark,solid?dark:color+'7c',dark]);
   if(solid){
     const pos=P([center,y+.167,depth]);
     if(state.selected===id&&!state.reduced)glow(ctx,pos,w*.043,'238,224,156',.33);
     ctx.font=Math.max(8,Math.min(11,w*.014))+'px ui-monospace,monospace';ctx.textAlign='center';ctx.fillStyle='#272f35';
     ctx.fillText(j===0?'TRIO':j===1?'FILM':'FORUM',pos[0],pos[1]+3.4);
   }
  };
  bar(d.useFrom,d.start,false);bar(d.end,d.useTo,false);bar(d.start,d.end,true);
 }
}
export function mountFestival(canvas,onSelect){
 let ctx,buffer,buf;
 try{ctx=canvas.getContext('2d',{alpha:false});buffer=canvas.ownerDocument.createElement('canvas');buf=buffer.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!buf){canvas.dataset.fwRenderer='unavailable';return{available:false,render(){},dispose(){}};}
 const win=canvas.ownerDocument.defaultView;
 let w=0,h=0,ratio=0,cam=deckCamera(1,1),state=null;
 function draw(){
  const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nr=Math.max(1,Math.min(win.devicePixelRatio||1,1.6,1460/nw));
  if(nw!==w||nh!==h||nr!==ratio){w=nw;h=nh;ratio=nr;cam=deckCamera(w,h);buffer.width=canvas.width=w*ratio;buffer.height=canvas.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);buf.setTransform(ratio,0,0,ratio,0,0);room(buf,cam.project,w,h);}
  ctx.drawImage(buffer,0,0,w,h);if(state)layer(ctx,cam.project,w,state);
 }
 function pick(e,id){
  const local=canvas.getBoundingClientRect(),point=cam.inverse(e.clientX-local.left,e.clientY-local.top);if(!point)return;
  const [wx,wz]=point,i=Math.floor((wx-x(0))/1.38);
  if(i<0||i>=SLOT_COUNT)return;
  for(const venue of Object.keys(ROOMS))if(Math.abs(wz-z(venue))<.86){onSelect(venue,i,id);return;}
 }
 const down=e=>{if(e.button===0&&e.isPrimary!==false)pick(e);};
 const over=e=>e.preventDefault();
 const drop=e=>{e.preventDefault();const id=e.dataTransfer?.getData('application/x-overtone-show');if(IDS.includes(id))pick(e,id);};
 const observer=win.ResizeObserver?new win.ResizeObserver(draw):null;observer?.observe(canvas);if(!observer)win.addEventListener('resize',draw);
 for(const [event,fn] of [['pointerdown',down],['dragover',over],['drop',drop]])canvas.addEventListener(event,fn);
 canvas.dataset.fwRenderer='perspective';
 return{available:true,render(next){state=next;draw();},dispose(){observer?.disconnect();if(!observer)win.removeEventListener('resize',draw);
  for(const [event,fn] of [['pointerdown',down],['dragover',over],['drop',drop]])canvas.removeEventListener(event,fn);}};
}
