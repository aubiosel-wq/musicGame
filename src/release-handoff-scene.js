const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[2.4,11.7,-23.35],f=unit(sub([0,2.35,4],eye)),r=unit(cross([0,1,0],f)),u=cross(f,r);
const crate=(i,n)=>[(i-(n-1)/2)*2.65,2.65,7.14],slot=i=>[(i-3.5)*2.10,1.23,-.20];
const inks={desk:'#e9bfa4',studio:'#c9c5f0',reserve:'#a9dac8'};
const ticks={ingest:'IN',credits:'CR',mix:'MX',master:'MA',stems:'ST',proof:'PF',pack:'PK'};
export function releaseProject(w,h){const s=Math.min(w*1.30,h*2.82);return p=>{const d=sub(p,eye),z=Math.max(.2,dot(d,f));return[w*.5+s*dot(d,r)/z,h*.51-s*dot(d,u)/z,z];};}
export const releaseCratePoint=(P,i,n)=>P(crate(i,n));
export const releaseSlotPoint=(P,i)=>P(slot(i));
function poly(c,P,p,fill,stroke,w=1){
 const q=p.map(P);c.beginPath();c.moveTo(q[0][0],q[0][1]);for(const [x,y]of q.slice(1))c.lineTo(x,y);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}
}
function box(c,P,[x,y,z],w,h,d,a,b,s,ink){
 const l=x-w/2,v=x+w/2,j=y-h/2,k=y+h/2,p=z-d/2,q=z+d/2;
 poly(c,P,[[v,j,p],[v,j,q],[v,k,q],[v,k,p]],s,ink);poly(c,P,[[l,k,p],[l,k,q],[v,k,q],[v,k,p]],b,ink);
 poly(c,P,[[l,j,p],[v,j,p],[v,k,p],[l,k,p]],a,ink);
}
function label(c,[x,y],txt,s,ink,dy=0){c.fillStyle=ink;c.textAlign='center';c.font='720 '+s+'px ui-monospace,monospace';c.fillText(txt,x,y+dy);}
function glow(c,[x,y],r,rgb,a){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(1,'rgba('+rgb+',0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
function room(c,P,w,h){
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#312f44');g.addColorStop(.55,'#63536c');g.addColorStop(1,'#493e53');c.fillStyle=g;c.fillRect(0,0,w,h);
 glow(c,[w*.54,h*.33],w*.44,'195,125,143',.35);
 const b=(a,f,k,n)=>poly(c,P,a,f,k,n);
 b([[-21,0,-10],[21,0,-10],[21,0,25],[-21,0,25]],'#51465e','#9c899e');
 for(let x=-21;x<=21;x+=1.2)b([[x,.011,-10],[x,.011,25]],null,'#dec1ca24',.8);
 for(let z=-10;z<=25;z+=1.3)b([[-21,.019,z],[21,.019,z]],null,'#e2c7bc21',.8);
 for(const z of [23,18.1,13.1,9.5]){
  const a=[[-9.75,0,z],[-9.75,5.7,z],[-7.8,7.25,z],[7.8,7.25,z],[9.75,5.7,z],[9.75,0,z]];
  b(a,null,'#5b4960',Math.max(6,w*.016));b(a,null,'#d4aaa88b',1.3);
  for(const x of [-9.46,9.46]){
   glow(c,P([x,4.2,z]),Math.max(12,w*.058),'255,185,141',.46);
   b([[x-.08,3.7,z],[x+.08,3.7,z],[x+.08,4.62,z],[x-.08,4.62,z]],'#ffe6c3','#e5af8e');
  }
 }
 for(let i=-7;i<8;i+=2){
  const z=12.86,h=1.7+(i%3+2)*.60;
  box(c,P,[i,h/2+.14,z],1.48,h,1.59,'#644d5c','#947283','#4c4056','#aa8da0');
  b([[i-.41,.45,z-.81],[i+.41,.45,z-.81],[i+.41,1.07,z-.81],[i-.41,1.07,z-.81]],'#553f52','#ae8a9b',.85);
 }
 box(c,P,[0,1.48,7.8],18.5,1.71,2.36,'#68576a','#8c7187','#4c4359','#ba9fa9');
 box(c,P,[0,.29,2.16],18.1,.44,5.24,'#4e425a','#675871','#453b52','#ad92a6');
 for(const z of [1.63,2.55,3.56,4.60])b([[-8.98,.55,z],[8.98,.55,z]],null,'#bd99ae79',.91);
}
function works(c,P,w,s){
 const b=(a,f,k,n)=>poly(c,P,a,f,k,n),q=Math.max(7,Math.min(14,w*.016)),n=s.id.length;
 const top={desk:3.81,studio:2.93,reserve:2.02};
 const focus=s.id[s.current],picked=s.placement[focus];
 if(picked&&Number.isInteger(picked.at)){
  const [x,y,z]=crate(s.current,n),[a]=slot(picked.at),d=top[picked.lane],wire=[[x,y-.45,z-.33],[x,.62,5.02],[a,.62,5.02],[a,.68,d]];
  b(wire,null,'#493d51',4.6);b(wire,null,inks[picked.lane],1.68);
 }
 for(let i=0;i<n;i++){
  const id=s.id[i],[x,y,z]=crate(i,n),on=s.current===i,p=s.placement[id],isPlaced=Number.isInteger(p?.at);
  if(on)glow(c,P([x,y,z]),Math.max(11,w*.063),'245,170,131',.44);
  box(c,P,[x,y-.28,z+.42],2.01,1.42,1.39,on?'#986c77':'#76596e',on?'#c39694':'#998093','#533f57',on?'#ffddb8':'#c7a8bf');
  b([[x-.65,y+.12,z-.288],[x+.65,y+.12,z-.288],[x+.65,y-.34,z-.288],[x-.65,y-.34,z-.288]],'#574057',isPlaced?inks[p.lane]:'#a0849c',1.1);
  label(c,P([x,y-.13,z-.30]),ticks[id],q,on?'#ffdfba':'#f3dcea',4);
 }
 for(let i=0;i<8;i++){
  const [x,y,z]=slot(i),on=picked?.at===i,locked=i>=s.cutoff;
  box(c,P,[x,y-.22,z+.24],1.73,1.02,1.52,on?'#886974':'#624f6b',on?'#a3828e':'#816984','#4a4059',on?'#ffe0bb':'#b393ad');
  label(c,P([x,y-.09,z-.54]),String(i+1)+(locked?' ×':''),q,on?'#ffe0bb':'#efdcdf',4);
  for(const [j,l]of ['desk','studio','reserve'].entries()){
   const z=top[l],items=s.id.filter(id=>s.placement[id]?.at===i&&s.placement[id].lane===l);
   b([[x-.82,.57,z-.39],[x+.82,.57,z-.39],[x+.82,.57,z+.33],[x-.82,.57,z+.33]],'#56495f',inks[l]+'86',.79);
   for(const [k,id]of items.entries())box(c,P,[x-.38+Math.min(k,2)*.37,.78,z],.28,.28,.34,on?inks[l]:'#a590a0',inks[l],'#4d4256',inks[l]);
  }
 }
}
export function mountReleaseBoard(canvas,choose){
 let c,bg,bgc;try{c=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!c||!bgc){canvas.dataset.rhRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,d=0,P=releaseProject(1,1),s=null;
 function paint(){
  const q=canvas.getBoundingClientRect(),x=Math.max(1,Math.round(q.width)),y=Math.max(1,Math.round(q.height)),p=Math.max(1,Math.min(win.devicePixelRatio||1,1.7,1500/x));
  if(w!==x||h!==y||p!==d){w=x;h=y;d=p;P=releaseProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);room(bgc,P,w,h);}
  c.drawImage(bg,0,0,w,h);if(s)works(c,P,w,s);
 }
 canvas.addEventListener('pointerup',e=>{
  if(!s||e.button!==0||e.isPrimary===false)return;const q=canvas.getBoundingClientRect(),x=e.clientX-q.left,y=e.clientY-q.top,dist=([a,b])=>Math.hypot(x-a,y-b);
  const t=[...s.id.map((id,i)=>({k:'task',i,d:dist(releaseCratePoint(P,i,s.id.length))})),...new Array(8).fill(null).map((_,i)=>({k:'slot',i,d:dist(releaseSlotPoint(P,i))}))];
  t.sort((a,b)=>a.d-b.d);if(t[0].d<Math.max(11,Math.min(33,w*.045))){e.preventDefault();choose(t[0]);}
 });
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(paint).observe(canvas);win.addEventListener('resize',paint);
 canvas.dataset.rhRenderer='perspective';return{available:true,render(x){s=x;paint();}};
}
