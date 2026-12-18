import {countSlots,cantusAt,noteChoices,isStrong,noteName} from './counterpoint-gallery-model.js';

const U='#e4b8ff', C='#acede2', GOLD='#ffd7a3';
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>v.map(n=>n/Math.hypot(...v));
const eye=[3.15,7.8,-14.8], fwd=unit(sub([0,2.6,4.2],eye));
const across=unit(cross([0,1,0],fwd)), upward=cross(fwd,across);
const project=(w,h)=>(world)=>{
 const d=sub(world,eye), z=Math.max(.25,dot(d,fwd)), f=Math.min(w*1.43,h*3.1);
 return [w*.5+f*dot(d,across)/z,h*.49-f*dot(d,upward)/z,z];
};
const xOf=(i,count)=>(i-(count-1)/2)*1.44;
function elevation(midi,item) {return .42+(midi-Math.min(...item.cantus)+1)*.177;}
function shape(ctx,pts,fill,stroke,width=1){
 if(!pts.length)return;
 ctx.beginPath();ctx.moveTo(...pts[0].slice(0,2));
 for(const [x,y] of pts.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function ring(ctx,[x,y],r,color,fill){
 ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
 if(fill){ctx.fillStyle=color;ctx.fill();}else{ctx.strokeStyle=color;ctx.lineWidth=1.1;ctx.stroke();}
}
function radial(ctx,x,y,r,rgb,a){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(1,'rgba('+rgb+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}
function drawArchitecture(ctx,P,w,h) {
 const s=(data,fill,ink,weight)=>shape(ctx,data.map(P),fill,ink,weight);
 const g=ctx.createLinearGradient(0,0,0,h);
 g.addColorStop(0,'#242038');g.addColorStop(.51,'#333050');g.addColorStop(1,'#171929');
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 radial(ctx,w*.55,h*.45,Math.max(20,w*.56),'142,111,185',.31);
 s([[-14,0,-2],[14,0,-2],[14,0,19],[-14,0,19]],'#2b2b47');
 for(let n=-13;n<15;n++) s([[n,.012,-2],[n,.012,22]],null,'#c1b4ed22',.65);
 for(let z=0;z<23;z++)s([[-15,.015,z],[15,.015,z]],null,'#b6a5e72b',.7);
 for(const z of [12,10,8,6]){
  const edges=Array.from({length:17},(_,i)=>{
   const a=Math.PI-i*Math.PI/16;
   return [Math.cos(a)*8.1,3.5+Math.sin(a)*4.9,z];
  });
  const arch=[[-8.1,0,z],...edges,[8.1,0,z]];
  s(arch,null,'#1c1d36',w*.022);
  s(arch,null,'#806a93',Math.max(1,w*.0024));
  s(arch.map(([x,y,z])=>[x*.969,y*.973,z-.06]),null,'#e1b4a47a',Math.max(.7,w*.0013));
 }
 for(const x of [-7.8,7.8]){
  s([[x-.25,.02,1.6],[x+.25,.02,1.6],[x+.23,.02,16],[x-.23,.02,16]],'#4c405d','#a6899b57',.7);
  for(const z of [2,4.5,7,9.5,12,14.5]){
   const [u,v]=P([x,.34,z]);
   radial(ctx,u,v,Math.max(7,w*.017),'240,182,143',.67);
   ring(ctx,[u,v],Math.max(.8,w*.0015),'#ffd9b5',true);
  }
 }
 for(const x of [-7.15,7.15]){
  s([[x,.02,1.7],[x,.52,1.7],[x,.56,7.4],[x,.02,7.4]],'#423852','#9681a17e',.8);
  s([[x,.51,1.7],[x,.54,7.3]],null,'#e3a3be94',.8);
 }
}
function drawLattice(ctx,P,w,state) {
 const {item,line,selected,beat,feedback,reducedMotion}=state;
 const count=countSlots(item), lattice=[];
 // Keep both pitches on the same world plane: unequal depth could visually
 // place a legal high note below its own cantus note in perspective.
 const upper=(i,m)=>P([xOf(i,count),elevation(m,item),3.65]);
 const low=upper;
 const xy=(x,y,z)=>P([x,y,z]);
 const choices=noteChoices(item);
 const l=xy(xOf(0,count)-.42,.1,2.7),r=xy(xOf(count-1,count)+.43,.1,2.7);
 shape(ctx,[l,r,xy(xOf(count-1,count)+.43,.1,5.15),xy(xOf(0,count)-.42,.1,5.15)],'#463a61b5','#9680b18f',1);
 for(let i=0;i<count;i++){
  const x=xOf(i,count), a=xy(x,.12,2.7), b=xy(x,.12,5.15);
  const strong=isStrong(i);
  if(beat===i){radial(ctx,a[0],a[1],w*.048,'255,210,169',reducedMotion?.18:.55);}
  shape(ctx,[a,b],null,beat===i?GOLD:strong?'#e0b3c4a9':'#ad9ac66a',strong?2.3:1.05);
  const label=i===count-1?'5 · 终':strong?(Math.floor(i/2)+1)+'A':(Math.floor(i/2)+1)+'B';
  ctx.fillStyle=strong?'#f1cead':'#bbb3d3';ctx.textAlign='center';ctx.font=Math.max(8,Math.min(12,w*.014))+'px ui-monospace,monospace';
  ctx.fillText(label,a[0],a[1]+(w>450?17:11));
  const base=Math.min(...item.cantus),top=upper(i,choices.at(-1)+1);
  shape(ctx,[upper(i,base-2.5),top],null,i===selected?'#cfaaeccf':strong?'#bd99c83e':'#af95c926',i===selected?1.7:strong?1.05:.7);
  for(const midi of choices){
   const p=upper(i,midi);
   lattice.push({i,midi,p});
   if(i===selected)ring(ctx,p,w>420?1.65:1.15,'#dec5ee8e',true);
  }
  const n=cantusAt(item,i),m=line[i];
  const q=low(i,n);
  if(i){
   const pp=low(i-1,cantusAt(item,i-1));
   shape(ctx,[pp,q],null,C,w>450?3.0:2.2);
  }
  ring(ctx,q,w>450?3.4:2.4,C,true);
  if(strong&&w>380){ctx.fillStyle=C;ctx.fillText(noteName(n,item),q[0],q[1]+14);}
  const previous=line[i-1];
  if(!Number.isInteger(m))continue;
  const p=upper(i,m);
  const issue=feedback?.problems.some(pr=>pr.index===i&&pr.code!=='blank');
  const passage=feedback?.passing.includes(i);
  const ink=issue?'#ffd3cd':passage?GOLD:U;
  shape(ctx,[p,q],null,issue?'#ffd3cda6':passage?'#ffd7a3b0':'#dbb2ed68',strong?1.8:.8);
  if(Number.isInteger(previous)){
   const last=upper(i-1,previous);
   shape(ctx,[last,p],null,ink+'62',w>450?6.4:4.0);
   shape(ctx,[last,p],null,ink,w>450?2.7:1.85);
  }
  if(beat===i||i===selected)radial(ctx,p[0],p[1],Math.max(8,w*.036),'226,160,255',.38);
  ring(ctx,p,w>450?4.0:2.65,ink,true);
  if(w>420&&(i===selected||beat===i)){ctx.fillStyle=ink;ctx.fillText(noteName(m,item),p[0],p[1]-9);}
 }
 return lattice;
}
export function mountCounterpointScene(canvas,onNote){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.cpRenderer='unavailable';return{available:false,render(){},dispose(){}};}
 const win=canvas.ownerDocument.defaultView;
 let state=null,w=0,h=0,dpr=0,P=project(1,1),targets=[];
 function draw(){
  const rect=canvas.getBoundingClientRect(), nw=Math.max(1,Math.round(rect.width)),nh=Math.max(1,Math.round(rect.height));
  const ratio=Math.max(1,Math.min(win.devicePixelRatio||1,1.7,1600/nw));
  if(nw!==w||nh!==h||ratio!==dpr){
   w=nw;h=nh;dpr=ratio;P=project(w,h);
   bg.width=canvas.width=Math.round(w*dpr);bg.height=canvas.height=Math.round(h*dpr);
   ctx.setTransform(dpr,0,0,dpr,0,0);bgc.setTransform(dpr,0,0,dpr,0,0);
   drawArchitecture(bgc,P,w,h);
  }
  ctx.drawImage(bg,0,0,w,h);
  if(state)targets=drawLattice(ctx,P,w,state);
 }
 function pointer(event){
  if(event.button!==0||event.isPrimary===false||state?.locked)return;
  const {left,top}=canvas.getBoundingClientRect(),x=event.clientX-left,y=event.clientY-top;
  let best=null,dist=Math.min(20,Math.max(9,w*.023));
  for(const candidate of targets){
   const ds=Math.hypot(x-candidate.p[0],y-candidate.p[1]);
   if(ds<dist){best=candidate;dist=ds;}
  }
  if(best)onNote(best.i,best.midi);
 }
 const observer=win.ResizeObserver?new win.ResizeObserver(draw):null;
 observer?.observe(canvas);if(!observer)win.addEventListener('resize',draw);
 canvas.addEventListener('pointerdown',pointer);
 canvas.dataset.cpRenderer='perspective';
 return{available:true,render(next){state=next;draw();},dispose(){observer?.disconnect();if(!observer)win.removeEventListener('resize',draw);canvas.removeEventListener('pointerdown',pointer);}};
}
