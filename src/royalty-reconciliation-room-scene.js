import {VAULTS} from './royalty-reconciliation-room-model.js';
const P=(...x)=>x,clamp=(n,l,h)=>Math.min(h,Math.max(l,n));
const sourcePoint=i=>[(i-2.5)*3.16,1.10,14.8];
const vaultPoint=i=>[(i%3-1)*5.68,.70,i<3?5.7:-.20];
const cast=(w,h)=>{
 const a=.55,c=Math.cos(a),s=Math.sin(a),f=Math.min(w*1.28,h*2.05);
 return ([x,y,z])=>{const Y=y-10.3,Z=z+18.1,D=Z*c-Y*s;return [w*.5+x*f/D,h*.83-(Y*c+Z*s)*f/D];};
};
export const ledgerPoint=(w,h,type,i)=>cast(w,h)((type==='card'?sourcePoint:vaultPoint)(i));
const paints=['#d4a977','#83bdc7','#bba2ce','#d9b88e','#a4c9c9','#9a9ab1'];
function polygon(c,p,points,fill,stroke=null,width=.87){
 c.beginPath();
 for(const [i,pt] of points.entries()){const [x,y]=p(pt);i?c.lineTo(x,y):c.moveTo(x,y);}
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function cabinet(c,p,x,y,z,w,h,d,face,side,top,line='#828b95'){
 polygon(c,p,[P(x,y,z),P(x+w,y,z),P(x+w,y+h,z),P(x,y+h,z)],face,line);
 polygon(c,p,[P(x+w,y,z),P(x+w,y,z+d),P(x+w,y+h,z+d),P(x+w,y+h,z)],side,line);
 polygon(c,p,[P(x,y+h,z),P(x+w,y+h,z),P(x+w,y+h,z+d),P(x,y+h,z+d)],top,line);
}
function walls(c,p,w,h){
 const back=c.createLinearGradient(0,0,0,h);back.addColorStop(0,'#203142');back.addColorStop(.6,'#50626a');back.addColorStop(1,'#273646');
 c.fillStyle=back;c.fillRect(0,0,w,h);
 const glow=c.createRadialGradient(w*.48,h*.22,3,w*.48,h*.22,w*.56);
 glow.addColorStop(0,'#f2bd8e4b');glow.addColorStop(1,'#6c748300');c.fillStyle=glow;c.fillRect(0,0,w,h);
 polygon(c,p,[P(-13,0,-4),P(13,0,-4),P(13,0,24),P(-13,0,24)],'#3c5060','#8d8d90');
 for(let x=-13;x<=13;x+=1.37)polygon(c,p,[P(x,.02,-4),P(x,.02,24)],null,'#5e707e',.63);
 for(let z=-4;z<24;z+=1.83)polygon(c,p,[P(-13,.035,z),P(13,.035,z)],null,'#5d717d',.69);
 polygon(c,p,[P(-13,0,24),P(13,0,24),P(13,6.6,24),P(-13,6.6,24)],'#354958','#85969c');
 for(let x=-12.5;x<=12.5;x+=1.35)polygon(c,p,[P(x,.07,23.96),P(x,6.52,23.96)],null,'#536a74',.9);
 for(const x of [-10.65,9.95]){
  cabinet(c,p,x,0,20.2,.62,5.3,.65,'#615054','#433d48','#997469');
  polygon(c,p,[P(x+.32,3.22,20.17),P(x+.32,4.53,20.17)],null,'#f9c786',2);
 }
}
function text(c,p,pt,t,fill,size){
 const [x,y]=p(pt);c.textAlign='center';c.textBaseline='middle';c.font='740 '+size+'px system-ui';c.fillStyle=fill;c.fillText(t,x,y);
}
function racks(c,p,w,s){
 const font=clamp(w*.029,9,17);
 cabinet(c,p,-9.67,0,13.35,19.30,.80,3.1,'#68594e','#474957','#877563','#b2a99b');
 for(const [i,row] of s.brief.lines.entries()){
  const [x,y,z]=sourcePoint(i),chosen=i===s.selected,theBin=VAULTS.findIndex(v=>v.id===s.draft.rows[row.id].vault);
  cabinet(c,p,x-1.18,.81,z-1.16,2.36,.22,2.20,'#776654','#596068',chosen?'#f4cd94':theBin<0?'#c5b398':paints[theBin],chosen?'#fff0bd':'#b9b2ae');
  text(c,p,P(x,y+.19,z),row.id,'#1d2932',font);
 }
 for(const [i,v] of VAULTS.entries()){
  const [x,y,z]=vaultPoint(i),data=s.ledger.vault[v.id],face=paints[i],over=s.over===i;
  cabinet(c,p,x-2.16,.07,z-1.00,4.32,.55,2.15,'#545866','#354559',over?'#f9e1b7':face,over?'#ffedd1':'#ccccbb');
  const n=Math.min(5,data.count);
  for(let j=0;j<n;j++)cabinet(c,p,x-1.2,.64+j*.085,z+.02,2.40,.081,.80,'#ad9b83','#6b6669','#e5d4b5','#a7988d');
  const value=['hold','dup'].includes(v.id)?data.face:data.typed;
  text(c,p,P(x,y+.12,z-.48),v.short+' '+value,'#222b36',font);
 }
}
export function mountLedger(canvas,select,move){
 let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* original native editor */}
 if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='perspective';
 const win=canvas.ownerDocument.defaultView,bg=canvas.ownerDocument.createElement('canvas');let b;
 try{b=bg.getContext('2d',{alpha:false});}catch{/* direct room render */}
 let w=0,h=0,dpr=0,p,state,drag=null;
 function draw(){
  if(!state)return;
  const rect=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(rect.width)),nh=Math.max(1,Math.round(rect.height)),nd=Math.min(win.devicePixelRatio||1,2,1600/nw);
  if(w!==nw||h!==nh||nd!==dpr){
   w=nw;h=nh;dpr=nd;p=cast(w,h);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
   ctx.setTransform(dpr,0,0,dpr,0,0);
   if(b){bg.width=canvas.width;bg.height=canvas.height;b.setTransform(dpr,0,0,dpr,0,0);walls(b,p,w,h);}
  }
  if(b)ctx.drawImage(bg,0,0,w,h);else walls(ctx,p,w,h);
  racks(ctx,p,w,{...state,over:drag?.over??-1});
  if(drag?.moved){
   const [x,y]=drag.xy;ctx.fillStyle='#f7daad';ctx.strokeStyle='#263c45';ctx.lineWidth=1;
   ctx.fillRect(x-20,y-12,40,24);ctx.strokeRect(x-20,y-12,40,24);
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#20313b';ctx.font='760 10px system-ui';ctx.fillText(state.brief.lines[drag.index].id,x,y);
  }
 }
 function rel(e){
  const rr=canvas.getBoundingClientRect();
  return [(e.clientX-rr.left)*w/rr.width,(e.clientY-rr.top)*h/rr.height];
 }
 function hit(x,y,type){
  let best=type==='card'?Math.min(34,Math.max(15,w*.076)):Math.min(47,Math.max(21,w*.092)),out=-1;
  for(let i=0;i<6;i++){
   const [a,b]=ledgerPoint(w,h,type,i),d=Math.hypot(x-a,y-b);if(d<best){best=d;out=i;}
  }
  return out;
 }
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.isPrimary===false||!state)return;
  const [x,y]=rel(e),card=hit(x,y,'card');
  if(card>=0){
   e.preventDefault();canvas.setPointerCapture(e.pointerId);select(card);
   drag={key:e.pointerId,index:card,origin:[x,y],xy:[x,y],moved:false,over:-1};return;
  }
  const bin=hit(x,y,'vault');if(bin>=0){e.preventDefault();move(state.selected,VAULTS[bin].id);}
 });
 canvas.addEventListener('pointermove',e=>{
  if(!drag||drag.key!==e.pointerId)return;
  const xy=rel(e);drag.xy=xy;
  if(Math.hypot(xy[0]-drag.origin[0],xy[1]-drag.origin[1])>7)drag.moved=true;
  if(drag.moved){drag.over=hit(...xy,'vault');draw();}
 });
 canvas.addEventListener('pointerup',e=>{
  if(!drag||drag.key!==e.pointerId)return;
  const data=drag;drag=null;
  const bin=hit(...rel(e),'vault');
  if(data.moved&&bin>=0)move(data.index,VAULTS[bin].id);
  draw();
 });
 canvas.addEventListener('pointercancel',()=>{drag=null;draw();});
 canvas.addEventListener('lostpointercapture',()=>{if(drag){drag=null;draw();}});
 if(win.ResizeObserver)new win.ResizeObserver(draw).observe(canvas);else win.addEventListener('resize',draw);
 return {render(next){state=next;draw();}};
}
