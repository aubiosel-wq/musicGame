import { STEPS,MIN,MAX } from './motif-studio-model.js';

const subtract=(a,b)=>a.map((n,i)=>n-b[i]);
const dot=(a,b)=>a.reduce((z,n,i)=>z+n*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(a)=>a.map(n=>n/Math.hypot(...a));
const eye=[2.8,7.0,-14.7],front=unit(subtract([0,2.8,4.3],eye)),side=unit(cross([0,1,0],front)),up=cross(front,side);
const left=(step)=>-5.97+step*1.47;
const high=(pitch)=>.61+(pitch-MIN)*.139;
export function makeProject(w,h) {
 const f=Math.min(w*1.28,h*2.78);
 return (point)=>{const d=subtract(point,eye),z=Math.max(.25,dot(d,front));return[w*.51+f*dot(d,side)/z,h*.49-f*dot(d,up)/z,z];};
}
export const noteTarget=(P,at,pitch)=>P([left(at)+.14,high(pitch),3.55]);
function draw(ctx,vertices,fill,ink,width=1){
 ctx.beginPath();ctx.moveTo(vertices[0][0],vertices[0][1]);for(const[x,y]of vertices.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(ink){ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();}
}
function glow(ctx,[x,y],r,c,a){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+c+','+a+')');g.addColorStop(1,'rgba('+c+',0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);}
function form(ctx,P,w,h){
 const s=(v,fill,ink,width)=>draw(ctx,v.map(P),fill,ink,width);
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#29213b');g.addColorStop(.57,'#4b3d4d');g.addColorStop(1,'#211d30');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.55,h*.43],w*.56,'181,125,106',.29);
 for(let i=-16;i<17;i++)s([[i,0,-3],[i,0,26]],null,'#ad95b32a');
 for(let j=0;j<24;j++)s([[-18,0,j],[18,0,j]],null,'#c7a3b22b');
 for(let k=0;k<7;k++){
  for(const x of [-7.9,7.9]){
   const z=1.2+k*2.65;
   s([[x,0,z],[x,8,z],[x*.94,8.82,z],[x*.91,8.82,z]],null,'#624860',Math.max(2,w*.005));
   s([[x,1.15,z],[x,5.12,z]],null,'#e5ac9180',1.2);
   glow(ctx,P([x,.25,z]),Math.max(6,w*.018),'255,170,113',.62);
  }
 }
 s([[-6.8,.1,1.85],[6.0,.1,1.85],[6.0,.1,6.6],[-6.8,.1,6.6]],'#3f3948','#c1a292a0',1.1);
 s([[-6.8,.1,1.85],[6.0,.1,1.85],[6.0,-.13,1.85],[-6.8,-.13,1.85]],'#211f33','#8c6d7d',1);
 for(let tick=0;tick<=8;tick++){
  const x=left(tick),strong=tick%2===0;
  s([[x,.14,1.93],[x,.14,6.44]],null,strong?'#f8cb9d9b':'#d5b2c847',strong?1.6:.9);
  if(tick===8)continue;
  const [u,v]=P([x+.51,.145,2.15]);ctx.textAlign='center';ctx.fillStyle=strong?'#ffdbad':'#c9beca';
  ctx.font=Math.max(8,Math.min(11,w*.014))+'px ui-monospace,monospace';ctx.fillText(strong?String(tick/2+1):'&',u,v+10);
 }
 for(let pitch=MIN;pitch<=MAX;pitch++){
  const y=high(pitch),accent=pitch%12===0;
  s([[left(0),y,3.55],[left(8),y,3.55]],null,accent?'#e3b89176':'#dcc6dc20',accent?1.25:.65);
  if(accent){const [u,v]=P([left(0)-.59,y,3.55]);ctx.fillStyle='#eccebd';ctx.fillText('C'+(pitch/12-1),u,v+4);}
 }
}
function overlay(ctx,P,w,state){
 const {current,reference,selected,beat,grade,reduced,axis}=state;
 const s=(v,c,i,k)=>draw(ctx,v.map(P),c,i,k);
 const x=left(selected)+.14;
 if(Number.isInteger(axis)){
  const y=high(axis);
  ctx.setLineDash([4,4]);
  s([[left(0),y,3.55],[left(8),y,3.55]],null,'#ffd597d2',1.25);
  ctx.setLineDash([]);
  const [gx,gy]=P([left(8)-.08,y,3.55]);
  ctx.fillStyle='#ffe5b6';ctx.textAlign='right';ctx.font='11px ui-monospace,monospace';ctx.fillText('AXIS '+state.name(axis),gx,gy-7);
 }
 s([[x,high(MIN),3.55],[x,high(MAX),3.55]],null,'#c4f6d3a8',Math.max(1,w*.0021));
 for(let p=MIN;p<=MAX;p++){
  if(p%2!==0&&p%12!==0)continue;
  const [u,v]=noteTarget(P,selected,p);ctx.fillStyle='#dff9e0a2';ctx.fillRect(u-1,v-1,2,2);
 }
 if(beat>=0){
  const lx=left(beat);
  s([[lx,.16,2.12],[lx+1.45,.16,2.12],[lx+1.45,.16,6.45],[lx,.16,6.45]],reduced?'#f1b47622':'#f4b8784d','#f6c58c',1.3);
 }
 const renderNotes=(notes,ref)=>{
  const z=3.55;
  const line=notes.map(n=>[left(n.at)+.14,high(n.pitch),z]);
  if(line.length>1)s(line,null,ref?'#a4b3ed70':'#bef8dc80',ref?1.0:1.45);
  for(const n of notes){
   const x=left(n.at)+.14,end=x+1.47*n.length-.26,y=high(n.pitch),h=.062;
   const issue=!ref&&grade?.issues.some(p=>p.at===n.at);
   const lit=beat===n.at&&!ref;
   const ink=issue?'#ffcdbf':ref?'#b4c1ff':lit?'#f9ffdc':'#beffe0';
   const a=P([x,y,z]);
   if(!ref||lit)glow(ctx,a,w*.026,issue?'255,152,103':'173,253,197',lit?.64:.41);
   s([[x,y+h,z],[end,y+h,z],[end,y+h,z+.26],[x,y+h,z+.26]],ref?'#666caa':'#62ad91',ink,.62);
   s([[x,y-h,z],[end,y-h,z],[end,y+h,z],[x,y+h,z]],ref?'#9ba9ea8a':issue?'#ac6856':'#aaf2c9',ink,1.05);
   if(!ref&&selected===n.at){
    const mid=P([(x+end)/2,y+.16,z]);
    ctx.font=Math.max(8,Math.min(11,w*.015))+'px ui-monospace,monospace';ctx.textAlign='center';ctx.fillStyle=ink;ctx.fillText(state.name(n.pitch),mid[0],mid[1]-5);
   }
  }
 };
 renderNotes(reference,true);renderNotes(current,false);
}
export function mountMotifScene(canvas,onPlace){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.msRenderer='unavailable';return{available:false,render(){},dispose(){}};}
 const win=canvas.ownerDocument.defaultView;
 let w=0,h=0,ratio=0,P=makeProject(1,1),state=null;
 const render=()=>{
  const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nr=Math.max(1,Math.min(win.devicePixelRatio||1,1.7,1600/nw));
  if(nw!==w||nh!==h||nr!==ratio){w=nw;h=nh;ratio=nr;P=makeProject(w,h);bg.width=canvas.width=w*ratio;bg.height=canvas.height=h*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);bgc.setTransform(ratio,0,0,ratio,0,0);form(bgc,P,w,h);}
  ctx.drawImage(bg,0,0,w,h);if(state)overlay(ctx,P,w,state);
 };
 const pointer=(event)=>{
  if(event.button!==0||event.isPrimary===false||!state)return;
  const {left,top}=canvas.getBoundingClientRect(),x=event.clientX-left,y=event.clientY-top;
  let hit=null,dist=Math.min(21,Math.max(9,w*.022));
  for(let at=0;at<STEPS;at++)for(let p=MIN;p<=MAX;p++){
   const [u,v]=noteTarget(P,at,p),d=Math.hypot(x-u,y-v);
   if(d<dist){dist=d;hit=[at,p];}
  }
  if(hit)onPlace(...hit);
 };
 const observer=win.ResizeObserver?new win.ResizeObserver(render):null;
 observer?.observe(canvas);if(!observer)win.addEventListener('resize',render);
 canvas.addEventListener('pointerdown',pointer);canvas.dataset.msRenderer='perspective';
 return{available:true,render(next){state=next;render();},dispose(){observer?.disconnect();if(!observer)win.removeEventListener('resize',render);canvas.removeEventListener('pointerdown',pointer);}};
}
