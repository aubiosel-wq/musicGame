const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[3.65,8.90,-17.4],f=unit(sub([0,2.8,5.27],eye)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const edge=i=>-7.32+i*2.90,deckY=1.42,zDeck=5.55;
const socket=split=>[edge(split),1.32,3.79];
export const meterHandlePoint=P=>P([0,1.05,-.28]);
export const meterSocketPoint=(P,split)=>P(socket(split));
export function meterLockProject(w,h){
 const scale=Math.min(w*1.13,h*2.42);
 return p=>{const d=sub(p,eye),z=Math.max(.3,dot(d,f));return[w*.50+scale*dot(d,r)/z,h*.497-scale*dot(d,u)/z,z];};
}
function poly(ctx,P,a,fill,ink,k=1){
 const pts=a.map(P);ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const [x,y]of pts.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(ink){ctx.strokeStyle=ink;ctx.lineWidth=k;ctx.stroke();}
}
function text(ctx,[x,y],string,size,color,dy=0){
 ctx.fillStyle=color;ctx.textAlign='center';ctx.font='650 '+size+'px ui-monospace,monospace';ctx.fillText(string,x,y+dy);
}
function light(ctx,[x,y],r,rgb,alpha){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+rgb+','+alpha+')');g.addColorStop(1,'rgba('+rgb+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
}
const disc=(x,y,z,r,n=26)=>Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2;return[x+r*Math.cos(a),y+r*Math.sin(a),z];});
function frame(ctx,P,w,h){
 const b=(p,f,c,k)=>poly(ctx,P,p,f,c,k);
 const a=ctx.createLinearGradient(0,0,0,h);a.addColorStop(0,'#15323e');a.addColorStop(.58,'#486e77');a.addColorStop(1,'#344d55');ctx.fillStyle=a;ctx.fillRect(0,0,w,h);
 light(ctx,[w*.55,h*.34],w*.55,'214,169,103',.23);light(ctx,[w*.38,h*.74],w*.53,'98,219,223',.12);
 b([[-17,0,-6],[17,0,-6],[17,0,21],[-17,0,21]],'#426064','#c6d9ca6a');
 for(let x=-17;x<=17;x++)b([[x,.02,-6],[x,.02,21]],null,'#d2eae12a',.75);
 for(let z=-6;z<=21;z++)b([[-17,.02,z],[17,.02,z]],null,'#d2eae12a',.75);
 b([[edge(0)-1.3,.035,1.32],[edge(5)+1.3,.035,1.32],[edge(5)+1.3,.035,10.81],[edge(0)-1.3,.035,10.81]],'#294856','#84a7b79a');
 for(let z=2.2;z<10.8;z+=.58)b([[edge(0)-1.25,.043,z],[edge(5)+1.18,.043,z]],null,'#89c3d24e',.7);
 for(const z of [16.55,12.44,8.77]){
  const arch=[[-9.25,0,z],[-9.25,5.35,z],[-8.03,7.13,z],[8.03,7.13,z],[9.25,5.35,z],[9.25,0,z]];
  b(arch,null,'#345563',Math.max(7,w*.020));b(arch,null,'#d4c5a5a8',1.45);
  for(const x of [-8.93,8.93]){
   const lamp=P([x,4.32,z]);light(ctx,lamp,w*.041,'248,188,104',.55);
   b([[x-.06,3.98,z],[x+.06,3.98,z],[x+.06,4.61,z],[x-.06,4.61,z]],'#fff1bb','#c3925a',.88);
  }
 }
 for(const x of [-8.21,8.18]){
  const z=4.91;
  b([[x-.75,.01,z-.61],[x+.75,.01,z-.61],[x+.75,.01,z+3.47],[x-.75,.01,z+3.47]],'#384b56','#b5cbca');
  b([[x-.58,1.50,z],[x+.58,1.50,z],[x+.58,.1,z],[x-.58,.1,z]],'#64695f','#dbba8b');
 }
}
function mechanism(ctx,P,w,s){
 const b=(p,f,c,k)=>poly(ctx,P,p,f,c,k);
 const tone=s.open?'#a8f6c9':'#f4ce93',mid=edge(s.split);
 const back=9.52;
 // Sliding flood gate rises only after the completed, successful five-eighth round.
 const lift=s.open?2.35:0;
 b([[-6.85,5.43,back],[6.85,5.43,back],[6.85,5.85,back],[-6.85,5.85,back]],'#647780',tone,1.4);
 for(const x of [-6.91,6.91])b([[x,.12,back],[x,5.60,back]],null,'#b8d3d3',Math.max(3,w*.008));
 for(let y=1.44;y<=3.21;y+=.41)b([[-6.82,y+lift,back-.03],[6.82,y+lift,back-.03]],null,s.open?'#9cd1bc':'#98a9aa',2);
 for(let x=-6.8;x<=6.9;x+=.69)b([[x,1.44+lift,back],[x,3.38+lift,back]],null,'#899ea8',1.4);
 for(let i=0;i<5;i++){
  const a=edge(i)+.09,d=edge(i+1)-.10,ink=i<s.split?'#b4e8ed':'#ffd29c',f=i<s.split?'#6e9da7':'#927b68';
  b([[a,deckY,zDeck-1.21],[d,deckY,zDeck-1.21],[d,deckY-.44,zDeck-1.21],[a,deckY-.44,zDeck-1.21]],i<s.split?'#456975':'#665a56',ink+'76',1.04);
  b([[a,deckY,zDeck-1.21],[d,deckY,zDeck-1.21],[d,deckY,zDeck+1.72],[a,deckY,zDeck+1.72]],f,ink,1.12);
  for(const z of [zDeck-.85,zDeck-.20,zDeck+.43,zDeck+1.15])b([[a+.14,deckY+.026,z],[d-.14,deckY+.026,z]],null,ink+'54',.87);
  text(ctx,P([(a+d)/2,deckY+.15,zDeck]),String(i+1),Math.max(8,Math.min(14,w*.016)),ink,2);
 }
 b([[edge(0)+.1,deckY+.10,zDeck-1.02],[mid-.1,deckY+.10,zDeck-1.02]],null,'#c3f8f6',3.0);
 b([[mid+.1,deckY+.10,zDeck-1.02],[edge(5)-.1,deckY+.10,zDeck-1.02]],null,'#ffdfb2',3.0);
 b([[mid-.08,.97,3.61],[mid+.08,.97,3.61],[mid+.08,deckY+.10,6.81],[mid-.08,deckY+.10,6.81]],tone,tone,.8);
 for(const k of [2,3]){
  const [x,y,z]=socket(k),active=k===s.split;
  if(active)light(ctx,P(socket(k)),Math.max(11,w*.045),'242,185,109',.37);
  b([[x-.46,y-.07,z],[x,y-.37,z-.13],[x+.46,y-.07,z],[x,y+.26,z+.14]],active?'#ac8361':'#526c76',active?'#ffe0a0':'#9bc4d1',1.3);
  text(ctx,P([x,y-.35,z-.13]),k+'+'+(5-k),Math.max(7,Math.min(12,w*.014)),active?'#ffe3b2':'#cae9f5',8);
 }
 const press=s.flash&&!s.reduced?.09:0;
 const base=[[ -1.6,.59,-1.38],[1.6,.59,-1.38],[1.6,.59,1.16],[-1.6,.59,1.16]];
 b(base.map(([x,y,z])=>[x,y-.53,z]),'#2f4e5b','#b8cbce');
 b(base,'#5b7b84','#acc5c4');
 const q=disc(0,1.14-press,-.21,.75,34);
 if(s.flash||s.open)light(ctx,meterHandlePoint(P),Math.max(16,w*.067),s.open?'128,254,185':'248,184,113',.42);
 b(q.map(([x,y,z])=>[x,y-.095,z+.27]),'#524d50','#efd09f');
 b(q,s.flash?'#c7855c':'#926d61',tone,2.04);
 b(disc(0,1.14-press,-.24,.46,34),'#5a6064',tone,1.53);
 text(ctx,P([0,1.15-press,-.25]),s.open?'OPEN':'LATCH',Math.max(8,Math.min(14,w*.015)),tone,3);
}
export function mountMeterLock(canvas,split,hit){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.mlRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;
 let w=0,h=0,dpr=0,P=meterLockProject(1,1),state=null;
 function paint(){
  const rect=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(rect.width)),nh=Math.max(1,Math.round(rect.height)),d=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1500/nw));
  if(w!==nw||h!==nh||dpr!==d){w=nw;h=nh;dpr=d;P=meterLockProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);frame(bgc,P,w,h);}
  ctx.drawImage(bg,0,0,w,h);if(state)mechanism(ctx,P,w,state);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.isPrimary===false)return;
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  const d=([a,b])=>Math.hypot(x-a,(y-b)*.94);
  const [p]=[{id:'hit',d:d(meterHandlePoint(P))},...([2,3].map(k=>({id:k,d:d(meterSocketPoint(P,k))})))].sort((a,b)=>a.d-b.d);
  if(p.d<Math.max(21,Math.min(68,w*.095))){e.preventDefault();p.id==='hit'?hit(e):split(p.id);}
 });
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(paint).observe(canvas);
 win.addEventListener('resize',paint);canvas.dataset.mlRenderer='perspective';
 return{available:true,render(s){state=s;paint();}};
}
