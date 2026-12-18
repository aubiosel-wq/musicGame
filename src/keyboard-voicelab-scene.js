import{PARTS,VOICES,noteName}from'./keyboard-voicelab-model.js';
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[-3.7,9.6,-18],f=norm(sub([0,2.2,3.7],eye)),r=norm(cross([0,1,0],f)),u=cross(f,r);
const tone={bass:'#c1d3ea',inner:'#cde9c2',high:'#f1c39d'};
export function keyboardProject(w,h){const s=Math.min(w*1.18,h*2.14);return p=>{const d=sub(p,eye),z=Math.max(.3,dot(d,f));return[w*.5+s*dot(d,r)/z,h*.52-s*dot(d,u)/z,z];};}
const coord=(v,i)=>[-4+i*3.7+(VOICES[v].keys.length===2?1.35:0),1.0+1.40*PARTS.indexOf(v),1.1+3.08*PARTS.indexOf(v)];
export const keyboardPoint=(P,v,i)=>P(coord(v,i));
function poly(c,P,a,fill,stroke,width=1){
 const p=a.map(P);c.beginPath();c.moveTo(p[0][0],p[0][1]);for(const [x,y]of p.slice(1))c.lineTo(x,y);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function box(c,P,[x,y,z],w,h,d,front,top,side,ink){
 const a=x-w/2,b=x+w/2,v=y-h/2,t=y+h/2,k=z-d/2,l=z+d/2;
 poly(c,P,[[a,v,k],[a,v,l],[a,t,l],[a,t,k]],side,ink);poly(c,P,[[a,t,k],[a,t,l],[b,t,l],[b,t,k]],top,ink);
 poly(c,P,[[a,v,k],[b,v,k],[b,t,k],[a,t,k]],front,ink);
}
function glow(c,[x,y],r,rgb,v){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+rgb+','+v+')');g.addColorStop(1,'rgba('+rgb+',0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
function text(c,[x,y],q,s,ink,dy=0){c.fillStyle=ink;c.textAlign='center';c.font='700 '+s+'px ui-monospace,monospace';c.fillText(q,x,y+dy);}
function room(c,P,w,h){
 const q=c.createLinearGradient(0,0,0,h);q.addColorStop(0,'#26314a');q.addColorStop(.56,'#485e7a');q.addColorStop(1,'#283e5a');c.fillStyle=q;c.fillRect(0,0,w,h);
 glow(c,[w*.55,h*.33],w*.43,'173,162,199',.32);
 const b=(p,f,k,n)=>poly(c,P,p,f,k,n);b([[-18,0,-9],[18,0,-9],[18,0,24],[-18,0,24]],'#344761','#62798f');
 for(let x=-18;x<18;x+=1.5)b([[x,.025,-9],[x,.025,24]],null,'#bacce030',.7);
 for(let z=-9;z<24;z+=1.3)b([[-18,.023,z],[18,.023,z]],null,'#e4cdbb23',.7);
 for(const z of [23,17.4,13,10.1]){
  const a=[[-9,0,z],[-9,4.4,z],[-7.3,6.6,z],[7.3,6.6,z],[9,4.4,z],[9,0,z]];
  b(a,null,'#34475d',Math.max(6,w*.017));b(a,null,'#e5bd9c83',1.45);
  for(const x of [-8.8,8.8]){glow(c,P([x,3.3,z]),w*.047,'241,174,115',.55);b([[x-.11,2.8,z],[x+.11,2.8,z],[x+.11,3.8,z],[x-.11,3.8,z]],'#ffe0b6','#bc927a');}
 }
 for(let i=-7;i<8;i++){
  const ln=3.1+Math.cos(i*.35)*2.4;box(c,P,[i,1.1+ln/2,11.8],.51,ln,.61,'#64728a','#a5a5ad','#3f4e65','#bca89d75');
 }
}
function mechanism(c,P,w,s){
 const size=Math.max(7,Math.min(16,w*.018));
 for(const v of [...PARTS].reverse()){
  const [_,y,z]=coord(v,0),ink=tone[v],vLive=s.demo===v||s.demo==='all';
  box(c,P,[0.42,y-.20,z+.44],11.8,1.01,1.22,'#47506a','#7f8192','#364157','#b1a9b3');
  box(c,P,[-5.1,y-.19,z-.20],1.43,.83,.65,'#4c5b75','#9c9dad','#394157',ink);
  text(c,P([-5.12,y-.12,z-.58]),v.toUpperCase(),size*.74,ink,4);
  for(const [i,[p,k]]of VOICES[v].keys.entries()){
   const origin=coord(v,i),on=s.active.includes(p),base=origin.map((x,j)=>j===1?x-(on?.13:0):x);
   if(on||vLive)glow(c,P(origin),Math.max(12,w*.06),v==='inner'?'166,238,183':'249,203,168',on?.56:.24);
   box(c,P,[base[0],base[1]+.26,base[2]+.34],1.54,.62,.64,on?ink:'#a2a4b7',on?'#fff4e3':'#d6cbd0','#5d627d',ink);
   text(c,P([base[0],base[1]+.21,base[2]-.04]),k+'  '+noteName(p),size,'#28334c',4);
  }
 }
}
export function mountKeyboardRoom(canvas,down,up){
 let c,bg,bgc;try{c=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!c||!bgc){canvas.dataset.kvRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,d=0,P=keyboardProject(1,1),s=null;
 function paint(){
  const q=canvas.getBoundingClientRect(),x=Math.max(1,Math.round(q.width)),y=Math.max(1,Math.round(q.height)),p=Math.max(1,Math.min(win.devicePixelRatio||1,1.7,1500/x));
  if(w!==x||h!==y||p!==d){w=x;h=y;d=p;P=keyboardProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);room(bgc,P,w,h);}
  c.drawImage(bg,0,0,w,h);if(s)mechanism(c,P,w,s);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;const q=canvas.getBoundingClientRect(),x=e.clientX-q.left,y=e.clientY-q.top;
  const a=PARTS.flatMap(v=>VOICES[v].keys.map(([p],i)=>{const a=keyboardPoint(P,v,i);return{p,d:Math.hypot(a[0]-x,a[1]-y)};})).sort((x,y)=>x.d-y.d)[0];
  if(a.d<=Math.max(12,Math.min(34,w*.045))){e.preventDefault();canvas.setPointerCapture?.(e.pointerId);down('scene:'+e.pointerId,a.p);}
 });
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>up('scene:'+e.pointerId));
 if(typeof win.ResizeObserver==='function')new win.ResizeObserver(paint).observe(canvas);win.addEventListener('resize',paint);
 canvas.dataset.kvRenderer='perspective';return{available:true,render(z){s=z;paint();}};
}
