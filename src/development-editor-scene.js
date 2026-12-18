import {pitchesName} from './development-editor-model.js';
const V=(...p)=>p;
const paint=(c,points,fill,stroke,width=1,close=true)=>{
 c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(close)c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
};
const project=(w,h)=>{
 const f=Math.min(w*1.26,h*1.96),a=.60,co=Math.cos(a),si=Math.sin(a);
 return ([x,y,z])=>{
  const b=y-11.7,d=z+15.8,depth=d*co-b*si;
  return [w*.5+x*f/depth,h*.87-(b*co+d*si)*f/depth];
 };
};
const station=i=>({x:(i%4-1.5)*4.67,z:i<4?13.8:4.8});
const kind=i=>i<2?0:i<6?1:2;
export const barPoint=(w,h,i)=>{const {x,z}=station(i);return project(w,h)([x,.55,z]);};
function background(c,p,w,h){
 const backdrop=c.createLinearGradient(0,0,0,h);backdrop.addColorStop(0,'#181c2b');backdrop.addColorStop(.65,'#31434a');backdrop.addColorStop(1,'#111a25');
 c.fillStyle=backdrop;c.fillRect(0,0,w,h);
 const haze=c.createRadialGradient(w*.51,h*.30,0,w*.51,h*.30,w*.63);haze.addColorStop(0,'#ffc68b52');haze.addColorStop(1,'#31587d00');c.fillStyle=haze;c.fillRect(0,0,w,h);
 const draw=(arr,fill,stroke,ww,close)=>paint(c,arr.map(p),fill,stroke,ww,close);
 draw([V(-13,0,-3),V(13,0,-3),V(12,0,23),V(-12,0,23)],'#26333f','#8b8790');
 for(let i=-12;i<=12;i+=1.35)draw([V(i,.03,-3),V(i,.03,23)],null,'#536672',.6,false);
 for(let i=-2;i<=23;i+=2)draw([V(-12,.04,i),V(12,.04,i)],null,'#4b5262',.75,false);
 draw([V(-11,0,22),V(11,0,22),V(11,6,22),V(-11,6,22)],'#2d3b47','#707d8a');
 for(let i=-11;i<=11;i+=1.25)draw([V(i,.1,21.9),V(i,6,21.9)],null,'#5b6c75',1.05,false);
 for(const x of [-9,9]) {
  draw([V(x-1.2,0,20),V(x+1.2,0,20),V(x+1.2,4.5,20),V(x-1.2,4.5,20)],'#3d3d46','#b7a496');
  draw([V(x,1,19.96),V(x,3.9,19.96)],null,'#ffd09c',2.2,false);
 }
 for(const z of [4.8,13.8])draw([V(-10,.11,z),V(10,.11,z)],null,'#bb8e71',1.55,false);
}
const colors=['#e6af7c','#9eced6','#c8d7a4'],fills=['#665346','#426074','#51634e'];
function stage(c,p,w,state){
 const size=Math.max(10,Math.min(15,w*.026)),detail=Math.max(6,Math.min(11,w*.021));
 c.textAlign='center';c.textBaseline='middle';
 for(let i=0;i<8;i++){
  const {x,z}=station(i),accent=colors[kind(i)],fill=fills[kind(i)],selection=i===state.selected,playing=i===state.active;
  const q=(X,Y,Z)=>p(V(x+X,Y,z+Z));
  const base=[q(-2.12,.43,-1.35),q(2.12,.43,-1.35),q(2.12,.43,1.35),q(-2.12,.43,1.35)];
  const glow=p([x,.05,z-.3]);
  c.save();c.translate(...glow);c.scale(1,.29);
  const radius=Math.max(14,Math.abs(base[1][0]-base[0][0])*.63);
  const light=c.createRadialGradient(0,0,0,0,0,radius);
  light.addColorStop(0,accent+(playing?'89':'52'));light.addColorStop(1,accent+'00');
  c.fillStyle=light;c.fillRect(-radius,-radius,radius*2,radius*2);c.restore();
  paint(c,[base[0],base[1],q(2.12,.03,-1.35),q(-2.12,.03,-1.35)],'#263745','#9c9184');
  paint(c,base,playing?'#817966':fill,selection?'#ffe4af':accent,selection?2.1:1);
  for(let j=0;j<8;j++){
   const n=-1.75+j*.50;
   paint(c,[q(n,.47,-1.14),q(n,.47,.95)],null,accent+'88',.76,false);
  }
  const notes=i===0?state.brief.theme:i===1?state.brief.answer:state.score[i];
  for(const e of notes){
   const n=-1.74+e.at*.5,d=-.65+(e.pitch-55)*.052,z2=d+.29;
   const ledge=[q(n,.61,d),q(n+.47*e.length,.61,d),q(n+.47*e.length,.61,z2),q(n,.61,z2)];
   paint(c,[ledge[0],ledge[1],q(n+.47*e.length,.46,d),q(n,.46,d)],'#52666c','#142735',.58);
   paint(c,ledge,playing?'#fff1c7':accent,'#e8ecce',.62);
   if(w>=570&&e.length>=2){const [u,v]=q(n+.21*e.length,.69,d);c.font='650 '+detail+'px system-ui';c.fillStyle='#17202d';c.fillText(pitchesName(e.pitch),u,v);}
  }
  const [tx,ty]=q(0,.06,-1.8),cy=Math.round(ty+size*.58);
  const label=String(i+1).padStart(2,'0')+(w>=420?' · '+['呈示','发展','再现'][kind(i)]:' '+['呈','展','再'][kind(i)]);
  c.font='800 '+size+'px system-ui';
  const width=c.measureText(label).width+8;
  c.fillStyle=selection?'#464037':'#1a2530';c.fillRect(tx-width/2,cy-size*.58,width,size*1.16);
  c.strokeStyle=accent;c.lineWidth=selection?1.4:.65;c.strokeRect(tx-width/2,cy-size*.58,width,size*1.16);
  c.fillStyle=selection?'#ffebc6':'#e6edf4';c.fillText(label,tx,cy);
 }
}
export function mountDevelopment(canvas,onBar){
 let c;try{c=canvas.getContext('2d',{alpha:false});}catch{/* fallback controls */}
 if(!c){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='perspective';
 const bg=document.createElement('canvas'),win=canvas.ownerDocument.defaultView;let cached;
 try{cached=bg.getContext('2d',{alpha:false});}catch{/* direct render */}
 let w=0,h=0,dpr=0,p,state;
 function draw(){
  if(!state)return;
  const rect=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(rect.width)),nh=Math.max(1,Math.round(rect.height)),nd=Math.min(win.devicePixelRatio||1,2,1600/nw);
  if(nw!==w||nh!==h||nd!==dpr){
   w=nw;h=nh;dpr=nd;p=project(w,h);
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);c.setTransform(nd,0,0,nd,0,0);
   if(cached){bg.width=canvas.width;bg.height=canvas.height;cached.setTransform(nd,0,0,nd,0,0);background(cached,p,w,h);}
  }
  if(cached)c.drawImage(bg,0,0,w,h);else background(c,p,w,h);
  stage(c,p,w,state);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.isPrimary===false||!p)return;
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*w/r.width,y=(e.clientY-r.top)*h/r.height;
  const nearest=Array.from({length:8},(_,i)=>{const [a,b]=barPoint(w,h,i);return {i,d:Math.hypot(x-a,y-b)};}).sort((a,b)=>a.d-b.d)[0];
  const max=Math.min(44,Math.max(19,w*.074));
  if(nearest?.d<max){e.preventDefault();onBar(nearest.i);}
 });
 if(win.ResizeObserver)new win.ResizeObserver(draw).observe(canvas);else win.addEventListener('resize',draw);
 return {render(next){state=next;draw();}};
}
