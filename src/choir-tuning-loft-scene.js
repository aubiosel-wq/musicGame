import {SEATS,NAMES} from './choir-tuning-loft-model.js';
export function project(width,height,x,z,y=0){
 const depth=9+z, scale=Math.min(width*.94,height*1.10)/depth;
 return [width*.5+x*scale,height*.44+(4.6-y)*scale-z*height*.015];
}
const colors=['#eab79d','#9ed2be','#cfbaf1'];
export function hotspots(w,h,round){
 return [
  ...round.spatial.map(([x,z],i)=>({kind:'voice',i,point:project(w,h,x,z,1.95),radius:20})),
  ...SEATS.map(([x,z],i)=>({kind:'seat',i,point:project(w,h,x,z,.04),radius:22})),
 ];
}
function poly(ctx,points,fill,stroke){
 ctx.beginPath();for(const [i,[x,y]] of points.entries())i?ctx.lineTo(x,y):ctx.moveTo(x,y);ctx.closePath();
 if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
}
const fore='#e7d5c5';
const clampScale=w=>Math.max(.85,Math.min(1.24,w/410));
export function mountLoft(canvas,onHit){
 let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native controls remain */}
 if(!ctx)return null;
 let width=0,height=0,state=null,handle=0,dead=false;
 function draw(){
  handle=0;if(dead||!state)return;
  const rect=canvas.getBoundingClientRect(),scale=Math.min(devicePixelRatio||1,2);
  if(rect.width<1||rect.height<1)return;
  width=rect.width;height=rect.height;
  const w=Math.round(width*scale),h=Math.round(height*scale);
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  ctx.setTransform(w/width,0,0,h/height,0,0);
  const p=(x,z,y)=>project(width,height,x,z,y);
  const {round,voices,seat,playing}=state;
  const path=(a,b,stroke)=>{ctx.strokeStyle=stroke;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();};
  const grad=ctx.createLinearGradient(0,0,0,height);
  grad.addColorStop(0,'#1e2132');grad.addColorStop(.52,'#303040');grad.addColorStop(1,'#161822');
  ctx.fillStyle=grad;ctx.fillRect(0,0,width,height);
  const amber=ctx.createRadialGradient(width*.50,height*.43,4,width*.50,height*.46,width*.57);
  amber.addColorStop(0,'#ecb37348');amber.addColorStop(1,'#ecb37300');
  ctx.fillStyle=amber;ctx.fillRect(0,0,width,height);
  // Three separate projected surfaces define the rehearsal loft: arched rear wall,
  // thick acoustic wings, and the angled board floor. They carry no pitch answer.
  const spruce=ctx.createLinearGradient(0,height*.36,0,height);
  spruce.addColorStop(0,'#664e47');spruce.addColorStop(1,'#2d2937');
  const wall=ctx.createLinearGradient(0,height*.15,0,height*.61);
  wall.addColorStop(0,'#594457');wall.addColorStop(.62,'#71545b');wall.addColorStop(1,'#42394d');
  poly(ctx,[p(-6,8.9,0),p(6,8.9,0),p(6,8.9,6),p(-6,8.9,6)],wall,'#a47878');
  for(const sign of [-1,1]){
   poly(ctx,[p(sign*6,8.9,0),p(sign*6,8.9,6),p(sign*6,4,5),p(sign*6,4,0)],'#42374a','#735262');
   for(let z=4.4;z<8.8;z+=.58)path(p(sign*5.97,z,.15),p(sign*5.97,z,4.4),'#674d5e');
  }
  for(let x=-5.8;x<6;x+=.38)path(p(x,8.89,.12),p(x,8.89,5.82),'#201f3773');
  for(let x=-4.8;x<=4.8;x+=2.4){
   const arch=[[x-1,8.84,.14],[x-1,8.84,3.7],[x-.85,8.84,4.22],[x-.53,8.84,4.56],[x,8.84,4.72],[x+.53,8.84,4.56],[x+.85,8.84,4.22],[x+1,8.84,3.7],[x+1,8.84,.14]];
   const pts=arch.map(v=>p(...v));
   poly(ctx,pts,x===0?'#293847':'#443947','#be907d');
   for(let y=.45;y<4.6;y+=.3){
    const spread=y<3.7?.92:Math.max(0,.94-(y-3.7)*.92);
    if(spread>.20)path(p(x-spread,8.82,y),p(x+spread,8.82,y),x===0?'#5a7c83':'#68505e');
   }
  }
  for(const x of [-5.4,-2.7,2.7,5.4]){
   const [gx,gy]=p(x,8.77,5.53);
   const halo=ctx.createRadialGradient(gx,gy,1,gx,gy,Math.max(12,width*.065));
   halo.addColorStop(0,'#ffe0a86a');halo.addColorStop(1,'#ffe0a800');
   ctx.fillStyle=halo;ctx.fillRect(gx-width*.10,gy-width*.10,width*.20,width*.20);
   ctx.fillStyle='#ffe1af';ctx.fillRect(gx-4,gy-1,8,2);
  }
  poly(ctx,[p(-6,.65,0),p(-6,8.9,0),p(6,8.9,0),p(6,.65,0)],spruce,'#af8174');
  const boardGlow=ctx.createRadialGradient(width*.52,height*.63,4,width*.52,height*.66,width*.55);
  boardGlow.addColorStop(0,'#ce94593c');boardGlow.addColorStop(1,'#af664500');
  poly(ctx,[p(-5.97,.70,.015),p(-5.97,8.83,.015),p(5.97,8.83,.015),p(5.97,.70,.015)],boardGlow);
  for(let z=.75;z<9;z+=.47)path(p(-5.97,z,.02),p(5.97,z,.02),'#b98d733f');
  for(let x=-5.95;x<=6;x+=.76)path(p(x,.67,.02),p(x,8.87,.02),'#2a2337c0');
  for(const y of [.34,.66]){
   const z=5.88+y*2,edge=3.6;
   poly(ctx,[p(-edge,z,y),p(edge,z,y),p(edge,z+.66,y),p(-edge,z+.66,y)],'#af826c','#e4a980');
   poly(ctx,[p(-edge,z,y),p(edge,z,y),p(edge,z,y-.19),p(-edge,z,y-.19)],'#563f4c','#875767');
   path(p(-edge,z-.015,y-.065),p(edge,z-.015,y-.065),'#dca58d');
  }
  // Only the audition assignment is shown: no pitch drawing or time-modulated UI can expose the drift.
  if(playing){
   const [sx,sz]=SEATS[seat];
   ctx.save();ctx.setLineDash([4,5]);ctx.lineWidth=1.5;
   for(const i of voices){const [x,z]=round.spatial[i];path(p(x,z,.12),p(sx,sz,.12),colors[i]);}
   ctx.restore();
  }
  const hit=hotspots(width,height,round);
  const dots=(x,y,r,color,line)=>{
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle=line;ctx.stroke();
  };
  for(const {i,point:[x,y]} of hit.filter(n=>n.kind==='seat')){
   const on=i===seat;ctx.lineWidth=on?2:1;
   poly(ctx,[[x-13,y+2],[x+13,y+2],[x+9,y-7],[x-9,y-7]],on?'#f0cf9b':'#494b60',fore);
   dots(x,y+9,11,on?'#e3be86':'#2a2d42',fore);
   ctx.fillStyle=on?'#23202b':'#e7d9cd';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(i+1),x,y+9);
  }
  for(const {i,point:[x,y]} of hit.filter(n=>n.kind==='voice').sort((a,b)=>a.point[1]-b.point[1])){
   const [sx,sz]=round.spatial[i],floor=p(sx,sz,.04),idle=!voices.includes(i),c=colors[i],f=clampScale(width);
   ctx.strokeStyle='#2b2737';ctx.lineWidth=1.2;ctx.beginPath();
   ctx.ellipse(floor[0]+1.5*f,floor[1]+1.7*f,16*f,4.6*f,0,0,Math.PI*2);ctx.fillStyle='#1a17236b';ctx.fill();ctx.stroke();
   const top=y+9*f,waist=y+24*f,heel=floor[1];
   const coat=ctx.createLinearGradient(x-11*f,top,x+13*f,waist);
   coat.addColorStop(0,idle?'#44495d':'#f4dcc1');coat.addColorStop(.35,idle?'#383b50':c);
   coat.addColorStop(1,idle?'#2c2d42':'#816073');
   poly(ctx,[[x-6*f,top],[x-12*f,top+4*f],[x-13*f,waist],[x-9*f,heel-2],[x+9*f,heel-2],[x+13*f,waist],[x+10*f,top+4*f],[x+6*f,top]],coat,idle?'#8f8ca2':'#fae7d3');
   path([x-1,top+5*f],[x,waist+3*f],idle?'#747187':'#513a52');
   dots(x,y,11.8*f,idle?'#35364b':c,idle?'#b9a7b6':'#fff0d3');
   ctx.fillStyle=idle?fore:'#282633';ctx.font='bold '+Math.round(12*f)+'px system-ui';ctx.textAlign='center';ctx.fillText(NAMES[i],x,y);
  }
 }
 const schedule=()=>{if(!handle&&!dead)handle=requestAnimationFrame(draw);};
 const pointer=(e)=>{
  if(!state)return;
  const r=canvas.getBoundingClientRect();
  // Re-read live viewport geometry after page scroll; avoid activating a drag or a different pad.
  const x=e.clientX-r.left,y=e.clientY-r.top;
  return hotspots(r.width,r.height,state.round).map(t=>({...t,d:Math.hypot(t.point[0]-x,t.point[1]-y)}))
   .filter(t=>t.d<=t.radius).sort((a,b)=>a.d-b.d)[0];
 };
 let down=null;
 const press=e=>{const hit=pointer(e);down=e.isPrimary&&e.button===0&&hit?{p:e.pointerId,x:e.clientX,y:e.clientY,hit}:null;};
 const release=e=>{
  const prior=down;down=null;if(!prior||prior.p!==e.pointerId||Math.hypot(prior.x-e.clientX,prior.y-e.clientY)>10)return;
  const n=pointer(e);if(n?.kind===prior.hit.kind&&n.i===prior.hit.i)onHit(n.kind,n.i);
 };
 const cancel=()=>{down=null;};
 const move=e=>{if(down?.p===e.pointerId&&Math.hypot(down.x-e.clientX,down.y-e.clientY)>10)cancel();};
 canvas.addEventListener('pointerdown',press);canvas.addEventListener('pointerup',release);
 canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('pointerleave',cancel);canvas.addEventListener('pointermove',move);
 const observer=new ResizeObserver(schedule);observer.observe(canvas);
 return {render(next){state=next;schedule();},cancel(){if(handle)cancelAnimationFrame(handle);handle=0;},restore:schedule,
  dispose(){dead=true;observer.disconnect();if(handle)cancelAnimationFrame(handle);
   canvas.removeEventListener('pointerdown',press);canvas.removeEventListener('pointerup',release);
   canvas.removeEventListener('pointercancel',cancel);canvas.removeEventListener('pointerleave',cancel);canvas.removeEventListener('pointermove',move);}};
}
