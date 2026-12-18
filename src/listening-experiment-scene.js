const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(x=>x/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[3.1,10.45,-20],f=unit(sub([0,2.52,3.5],eye)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const patch=i=>[-7.2+3.6*i,2.16,6.33],seat=i=>[-5.7+3.8*i,1.35,.25];
const flags=['IOI','PITCH','H2','RMS','LEN'];
export function listeningProject(w,h){const s=Math.min(w*1.22,h*2.64);return p=>{const d=sub(p,eye),z=Math.max(.26,dot(d,f));return[w*.5+s*dot(d,r)/z,h*.505-s*dot(d,u)/z,z];};}
export const listeningPatchPoint=(P,i)=>P(patch(i));
export const listeningSeatPoint=(P,i)=>P(seat(i));
function poly(g,P,a,fill,ink,width=1){
 const p=a.map(P);g.beginPath();g.moveTo(p[0][0],p[0][1]);for(const [x,y]of p.slice(1))g.lineTo(x,y);
 if(fill){g.closePath();g.fillStyle=fill;g.fill();}if(ink){g.strokeStyle=ink;g.lineWidth=width;g.stroke();}
}
function box(g,P,[x,y,z],w,h,d,face,top,side,ink){
 const a=x-w/2,b=x+w/2,c=y-h/2,t=y+h/2,k=z-d/2,l=z+d/2;
 poly(g,P,[[b,c,k],[b,c,l],[b,t,l],[b,t,k]],side,ink);poly(g,P,[[a,t,k],[a,t,l],[b,t,l],[b,t,k]],top,ink);
 poly(g,P,[[a,c,k],[b,c,k],[b,t,k],[a,t,k]],face,ink);
}
function halo(g,[x,y],rad,rgb,a){const b=g.createRadialGradient(x,y,0,x,y,rad);b.addColorStop(0,'rgba('+rgb+','+a+')');b.addColorStop(1,'rgba('+rgb+',0)');g.fillStyle=b;g.fillRect(x-rad,y-rad,2*rad,2*rad);}
function text(g,[x,y],v,z,ink,dy=0){g.fillStyle=ink;g.textAlign='center';g.font='720 '+z+'px ui-monospace,monospace';g.fillText(v,x,y+dy);}
const ring=(x,y,z,rx,ry)=>Array.from({length:25},(_,i)=>{const a=i/25*2*Math.PI;return[x+rx*Math.cos(a),y+ry*Math.sin(a),z];});
function shell(g,P,w,h){
 const c=g.createLinearGradient(0,0,0,h);c.addColorStop(0,'#23313d');c.addColorStop(.56,'#4c6261');c.addColorStop(1,'#314246');g.fillStyle=c;g.fillRect(0,0,w,h);
 halo(g,[w*.55,h*.31],w*.43,'171,168,115',.39);
 const b=(a,f,k,n)=>poly(g,P,a,f,k,n);
 b([[-20,0,-10],[20,0,-10],[20,0,25],[-20,0,25]],'#435458','#718986');
 for(let x=-19;x<20;x+=1.14)b([[x,.015,-10],[x,.015,25]],null,'#bfd8d126',.8);
 for(let z=-9;z<25;z+=1.25)b([[-20,.022,z],[20,.022,z]],null,'#e0d1a526',.8);
 for(const z of [24,19.1,13.33,9.98]){
  const a=[[-9.8,0,z],[-9.8,5.4,z],[-7.4,7.3,z],[7.4,7.3,z],[9.8,5.4,z],[9.8,0,z]];
  b(a,null,'#465a60',Math.max(6,w*.016));b(a,null,'#c3b485b4',1.24);
  for(const x of [-9.60,9.60]){
   halo(g,P([x,4.2,z]),Math.max(12,w*.052),'230,181,120',.44);
   b([[x-.08,3.76,z],[x+.08,3.76,z],[x+.08,4.61,z],[x-.08,4.61,z]],'#ffe6ba','#e7b793');
  }
 }
 for(const x of [-7.0,7.0]){
  box(g,P,[x,3.90,10.12],2.47,4.12,1.13,'#46575b','#879398','#36434b','#aaa68b');
  for(const [y,ra]of [[3.15,.68],[4.66,.39]]){
   b(ring(x,y,9.54,ra,ra), '#253a43','#bdab88',1.4);b(ring(x,y,9.53,ra*.45,ra*.45),'#637777','#aeafa0',1.18);
  }
 }
 box(g,P,[0,1.11,7.16],17.25,1.56,2.79,'#536268','#84959a','#374852','#b1a889');
 for(const k of [4.92,3.8,2.88])b([[-8.3,.047,k],[8.3,.047,k]],null,'#c2a87d83',.8);
}
function gear(g,P,w,s){
 const b=(a,f,k,n)=>poly(g,P,a,f,k,n),q=Math.max(8,Math.min(15,w*.018));const gold='#ffd8a1',turq='#b3f3de';
 for(let i=0;i<flags.length;i++){
  const [x,y,z]=patch(i),on=s.patch[i];
  if(on){halo(g,P([x,y,z]),Math.max(10,w*.065),'207,237,166',.34);
   b([[x,y-.31,z-.08],[x,.17,5.24],[x,.12,3.7],[8.52,.12,3.7]],null,'#9dcead',1.37);}
  box(g,P,[x,y-.16,z+.18],2.67,1.41,1.18,on?'#678074':'#526668',on?'#a5a88c':'#86928d','#3d5356',on?turq:'#bbad8f');
  b(ring(x,y+.07,z-.42,.39,.38),on?'#bfdea3':'#79918a',on?turq:'#c2c6aa',1.4);
  b([[x-.16,y+.05,z-.43],[x+.17,y+(on?.19:-.075),z-.43]],null,on?'#324f47':'#4d5d56',2.3);
  text(g,P([x,y-.29,z-.43]),flags[i],q,on?turq:'#e5dec6',9);
 }
 const lab=s.audio;
 if(lab)halo(g,P([0,4.2,10]),Math.max(16,w*.13),lab==='A'?'215,185,135':'147,222,199',.33);
 for(let i=0;i<s.order.length;i++){
  const [x,y,z]=seat(i),o=s.order[i],on=Boolean(o);
  box(g,P,[x,y-.36,z+.38],2.78,1.53,1.73,'#445a60','#778a88','#344854','#a4b2a3');
  box(g,P,[x,y+.19,z+.60],1.99,.92,1.24,on?'#607f78':'#546971',on?'#8b9b90':'#7c8788','#455963',o==='BA'?turq:o==='AB'?gold:'#a2a99d');
  text(g,P([x,y+.03,z-.035]),o||'–',q*1.06,o==='BA'?turq:o==='AB'?gold:'#d8ded3',6);
  text(g,P([x,y-.55,z-.49]),'SEAT 0'+(i+1),q*.73,'#d1d6c7',4);
 }
 text(g,P([-.65,3.6,10.05]),'A / B',q*1.55,gold,2);
}
export function mountListeningRoom(canvas,choose){
 let g,bg,bgc;try{g=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!g||!bgc){canvas.dataset.leRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,d=0,P=listeningProject(1,1),s=null;
 function paint(){
  const q=canvas.getBoundingClientRect(),x=Math.max(1,Math.round(q.width)),y=Math.max(1,Math.round(q.height)),p=Math.max(1,Math.min(win.devicePixelRatio||1,1.7,1540/x));
  if(w!==x||h!==y||d!==p){w=x;h=y;d=p;P=listeningProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);g.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);shell(bgc,P,w,h);}
  g.drawImage(bg,0,0,w,h);if(s)gear(g,P,w,s);
 }
 canvas.addEventListener('pointerup',e=>{
  if(!s||e.button!==0||e.isPrimary===false)return;const q=canvas.getBoundingClientRect(),x=e.clientX-q.left,y=e.clientY-q.top,dist=([a,b])=>Math.hypot(x-a,y-b);
  const list=[...s.patch.map((o,i)=>({k:'patch',i,d:dist(listeningPatchPoint(P,i))})),...s.order.map((o,i)=>({k:'seat',i,d:dist(listeningSeatPoint(P,i))}))];
  list.sort((a,b)=>a.d-b.d);if(list[0].d<Math.max(12,Math.min(34,w*.044))){e.preventDefault();choose(list[0]);}
 });
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(paint).observe(canvas);win.addEventListener('resize',paint);canvas.dataset.leRenderer='perspective';
 return{available:true,render(x){s=x;paint();}};
}
