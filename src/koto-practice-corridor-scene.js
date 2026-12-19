// A small perspective timber atrium. Geometry is authored in corridor world
// units, while touch controls retain their actual CSS-pixel size.
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const m=Math.hypot(...a);return a.map(x=>x/m);};
const eye=[4.0,11.25,15.9],at=[0,.05,2.17],f=norm(sub(at,eye)),r=norm(cross(f,[0,1,0])),u=norm(cross(r,f));
const modelPoint=(x,y,z)=>{
 const p=sub([x,y,z],eye),d=dot(p,f);return {x:dot(p,r)/d,y:-dot(p,u)/d,d};
};
const xMin=-5.15,xMax=5.15,zMin=-2.54,zMax=6.1;
const borders=[
 [xMin,0,zMin],[xMax,0,zMin],[xMin,0,zMax],[xMax,0,zMax],
 [xMin,1.94,zMin],[xMax,1.94,zMin],
];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const chips=[
 {id:'press',label:'拨后押弦',number:'01',color:'#f3c485'},
 {id:'release',label:'松押余音',number:'02',color:'#b4d6ae'},
 {id:'lineage',label:'文献书架',number:'03',color:'#e1c598'},
];
const listeningChip={id:'listening',label:'听证廊门',number:'04',color:'#b7ddd3'};
export function projectKotoPracticeCorridor(w,h,model={}){
 const bounds=borders.map(q=>modelPoint(...q)),minX=Math.min(...bounds.map(x=>x.x)),maxX=Math.max(...bounds.map(x=>x.x)),
  minY=Math.min(...bounds.map(x=>x.y)),maxY=Math.max(...bounds.map(x=>x.y)),floorTop=58,floorBottom=h-100;
 const scale=Math.min((w-30)/(maxX-minX),(floorBottom-floorTop)/(maxY-minY)),
  dx=w/2-(minX+maxX)/2*scale,dy=(floorTop+floorBottom)/2-(minY+maxY)/2*scale;
 const point=(x,y,z)=>{const p=modelPoint(x,y,z);return {x:p.x*scale+dx,y:p.y*scale+dy,d:p.d};};
 const chipW=Math.max(44,Math.min(150,(w-31)/3)),edge=(w-(3*chipW+14))/2;
 const targets=chips.map((c,i)=>{
  const left=edge+(chipW+7)*i,top=h-79,station=model.stations?.find(s=>s.id===c.id);
  return {...c,kind:'station',value:c.id,x:left+chipW/2,y:top+24,w:chipW,h:48,left,right:left+chipW,top,bottom:top+48,
   anchor:station?point(station.x,.9,station.z):null};
 });
 const gate=model.stations?.find(s=>s.id==='listening');
 if(gate){
  // Keep the three established floor-rail targets byte-for-byte in place.
  // A separate upper placer points directly to the west-rear physical door.
  const anchor=point(gate.x,1.52,gate.obstacle.maxZ),left=9,gw=Math.max(44,Math.min(96,w*.28,w-18)),top=clamp(Math.round(anchor.y-28),49,90);
  targets.push({...listeningChip,kind:'station',value:'listening',left,right:left+gw,top,bottom:top+48,x:left+gw/2,y:top+24,w:gw,h:48,anchor});
 }
 return {w,h,scale,point,targets,floorTop,floorBottom};
}
export function hitKotoPracticeCorridor(p,x,y){return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom)??null;}
function poly(c,pts,fill,outline,width=1,dash=[]){
 c.beginPath();c.moveTo(pts[0].x,pts[0].y);for(const p of pts.slice(1))c.lineTo(p.x,p.y);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(outline){c.strokeStyle=outline;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
}
function text(c,v,x,y,ink='#f6e6bb',size=11,align='center',weight=650){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.fillStyle=ink;c.fillText(v,x,y);
}
function circle(c,x,y,size,color,ink=null){
 c.beginPath();c.arc(x,y,size,0,Math.PI*2);c.fillStyle=color;c.fill();if(ink){c.strokeStyle=ink;c.lineWidth=1;c.stroke();}
}
function round(c,x,y,w,h,r,fill,ink){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(ink){c.strokeStyle=ink;c.lineWidth=1;c.stroke();}
}
function face(p,c,a,fill,ink,w=1,dash=[]){poly(c,a.map(q=>p.point(...q)),fill,ink,w,dash);}
function cuboid(faces,p,x,z,w,d,h,side,top,front,y=0){
 const l=x-w/2,r=x+w/2,b=z-d/2,t=z+d/2,a=y+h;
 const add=(verts,color)=>{const pts=verts.map(v=>p.point(...v));faces.push({pts,color,depth:pts.reduce((s,v)=>s+v.d,0)/4});};
 add([[l,a,b],[r,a,b],[r,a,t],[l,a,t]],top);
 add([[r,y,b],[r,y,t],[r,a,t],[r,a,b]],side);
 add([[l,y,t],[r,y,t],[r,a,t],[l,a,t]],front);
 add([[l,y,b],[l,y,t],[l,a,t],[l,a,b]],front);
}
function shadow(c,p,x,z,w,d,alpha){
 face(p,c,[[x-w/2,.007,z-d/2],[x+w/2,.007,z-d/2],[x+w/2+.22,.007,z+d/2],[x-w/2+.22,.007,z+d/2]],alpha,null);
}
function atmosphere(c,p){
 const {w,h}=p,g=c.createLinearGradient(0,0,w,h);
 g.addColorStop(0,'#33423c');g.addColorStop(.4,'#556755');g.addColorStop(.73,'#3d4a3d');g.addColorStop(1,'#34423a');
 c.fillStyle=g;c.fillRect(0,0,w,h);
}
function flooring(c,p){
 // Skirting and the original burnished planks.
 const floor=c.createLinearGradient(0,p.floorTop,0,p.floorBottom);
 floor.addColorStop(0,'#674e3d');floor.addColorStop(.4,'#997b56');floor.addColorStop(1,'#725744');
 face(p,c,[[xMin,-.14,zMax],[xMax,-.14,zMax],[xMax,0,zMax],[xMin,0,zMax]],'#4f4436','#ae9269');
 face(p,c,[[xMax,-.14,zMin],[xMax,-.14,zMax],[xMax,0,zMax],[xMax,0,zMin]],'#554734','#9c805a');
 face(p,c,[[xMin,0,zMin],[xMax,0,zMin],[xMax,0,zMax],[xMin,0,zMax]],floor,'#c1a57c');
 for(let i=0;i<16;i++){
  const x=xMin+i*(xMax-xMin)/16,z=zMin+(i%4+1)*1.29;
  face(p,c,[[x,0,zMin],[x,0,zMax]],null,i%3?'#4d3a2f60':'#e7bd7b75',.7);
  face(p,c,[[x,0,z],[x+(xMax-xMin)/16,0,z]],null,'#644d3d8c',.65);
 }
 // Central lighter continuous aisle inlaid with bronze thresholds.
 face(p,c,[[-.52,.003,6],[.52,.003,6],[.50,.003,-.4],[-.50,.003,-.4]],'#dec08a26','#d5b27b65');
 for(const z of [5.92,5.83,3.35,1.6,-.4])face(p,c,[[-.55,.004,z],[.55,.004,z]],null,'#f1cc925c',1);
 // Back shoji-inspired surfaces, original frosted rectangles and receding low roof.
 for(let i=0;i<8;i++){
  const x=xMin+i*(xMax-xMin)/8,x2=x+(xMax-xMin)/8-.025;
  const fill=i===3||i===4?'#dfd5a5':'#adae84';
  face(p,c,[[x,.14,zMin],[x2,.14,zMin],[x2,1.68,zMin],[x,1.68,zMin]],fill,'#665844');
  for(const y of [.56,1.00,1.43])face(p,c,[[x,y,zMin+.004],[x2,y,zMin+.004]],null,'#797251',.8);
  face(p,c,[[(x+x2)/2,.14,zMin+.004],[(x+x2)/2,1.67,zMin+.004]],null,'#75694d',.8);
 }
 face(p,c,[[xMin,1.63,zMin],[xMax,1.63,zMin],[xMax,1.93,zMin],[xMin,1.93,zMin]],'#593e32','#8f7056');
 face(p,c,[[xMin,1.93,zMin],[xMax,1.93,zMin],[xMax,1.87,zMin+.47],[xMin,1.87,zMin+.47]],'#745843','#a48760');
 for(const x of [xMin,xMax]){
  face(p,c,[[x,.10,zMin],[x,.10,1.1],[x,1.16,1.1],[x,1.55,zMin]],x<0?'#787f60':'#77826a','#a3946d');
  for(const z of [-2.4,-1.54,-.58,.41,1.11])face(p,c,[[x,.095,z],[x,Math.min(1.5,1.27-z*.12),z]],null,'#414739',1.4);
 }
}
function landmarks(c,p,model){
 // Lamp spills are fixed architecture, never notation of a correct answer.
 for(const station of model.stations??[]){
  if(station.id==='listening'){
   shadow(c,p,station.x,station.z+.25,1.77,.69,'#222e225a');
   const {x,z}=station.approach;
   // Twin bronze inlays frame the true landing, not a second enter target.
   for(const off of [-.25,.25])face(p,c,[[x+off-.11,.007,z],[x+off+.11,.007,z]],null,'#d1d5a794',1);
  }else shadow(c,p,station.x,station.z+.34,2.08,1.16,'#5d452a44');
 }
 for(const q of model.nodes??[]){
  if(q.id==='hub'||q.id==='junction'){const a=p.point(q.x,.01,q.z);circle(c,a.x,a.y,2,'#f3d4a0');}
 }
}
function makeWorld(c,p,model,v){
 const faces=[],art=[];
 const box=(...x)=>cuboid(faces,p,...x);
 for(const s of model.stations??[]){
  if(s.id==='listening'){
   const {x,z,obstacle:o}=s,w=o.maxX-o.minX,d=o.maxZ-o.minZ;
   const active=v.target===s.id,arrived=v.station===s.id,beacon=arrived?'#fff0ba':active?'#ccebe1':'#a2c8bc';
   // A freestanding teal-lacquer gate with actual thickness, open center
   // and a folded score-shaped transom. Its bounds fit wholly before the shoji.
   for(const sign of [-1,1]){
    box(x+sign*(w-.19)/2,z,.19,d,1.52,'#253f3d','#67867c','#3c5c55');
    box(x+sign*(w-.30)/2,z+.062,.30,.29,.13,'#3b4942','#8f9779','#546957');
   }
   box(x,z,w,d, .16,'#324a45','#70958a','#476962',1.51);
   box(x,z+.072,w-.20,.22,.062,'#3f5b53','#abbb95','#6b8b78',1.42);
   box(x,z+.06,w-.11,.24,.045,'#4e574a','#a5aa8b','#7e8c70');
   for(const sign of [-1,1])for(const i of [0,1,2]){
    box(x+sign*(.51+i*.085),z-.09,.029,.105,.93,'#3f554e','#92aa91','#57796c',.16);
   }
   const q=p.point(x,1.52,o.maxZ+.005);
   art.push({depth:q.d-.026,draw:()=>{
    const front=o.maxZ+.008;
    face(p,c,[[x-.31,1.56,front],[x,1.53,front],[x+.31,1.56,front],[x+.31,1.43,front],[x,1.40,front],[x-.31,1.43,front]],'#d8cd9f','#314740',.9);
    face(p,c,[[x,1.53,front],[x,1.40,front]],null,'#526c5a',.9);
    for(const sign of [-1,1])for(const height of [1.455,1.495])
     face(p,c,[[x+sign*.057,height-.013,front],[x+sign*.252,height+.014,front]],null,'#718555',.65);
    circle(c,q.x,q.y-4,arrived?3.4:2.05,beacon,'#324b43');
   }});
   continue;
  }
  const color=s.id==='press'?['#683e32','#9d6b4c','#8b5842']:s.id==='release'?['#485945','#7a8c68','#607358']:['#766044','#ae9063','#8d734f'];
  const point=p.point(s.x,.85,s.z);
  if(s.id==='lineage'){
   box(s.x,s.z,1.91,.66,1.22,...color);box(s.x,s.z+.012,2.07,.74,.11,'#644b35','#c4a175','#9d7d57',1.20);
   art.push({depth:point.d-.13,draw:()=>{
    for(let i=0;i<9;i++){
     const a=s.x-.83+i*.192,top=.58+(i%4)*.105;
     face(p,c,[[a,.28,s.z+.345],[a+.135,.28,s.z+.345],[a+.137,top,s.z+.345],[a+.008,top,s.z+.345]],i%3===0?'#ded2a9':i%3===1?'#9fa386':'#c99567','#584b3c',.7);
    }
   }});
  }else{
   box(s.x,s.z-.053,1.85,.73,.54,...color);box(s.x,s.z-.053,1.98,.83,.09,color[0],color[1],color[2],.52);
   box(s.x-.53,s.z-.07,.20,.63,.22,color[0],'#bb9563',color[2],.59);
   art.push({depth:point.d-.07,draw:()=>{
    const ringing=v.audible&&v.station===s.id;
    const ray=s.id==='press'?'#f3c485':'#bce0ad',x=s.x,z=s.z;
    for(const dx of [-.215,-.075,.08,.224])face(p,c,[[x-.69,.636,z+dx+.16],[x+.70,.636,z+dx-.10]],null,ringing?ray:'#e2c094',ringing?1.35:.75);
    for(const br of [-.38,-.16,.09])face(p,c,[[x+br,.63,z+.16],[x+br+.063,.77,z-.14],[x+br+.13,.63,z-.27]],null,ringing?'#fff0bc':'#75523f',1.15);
   }});
  }
  art.push({depth:point.d-.2,draw:()=>{
   const light=v.station===s.id&&v.audible;
   circle(c,point.x,point.y,light?5:2.25,light?'#fff0ae':chips.find(ch=>ch.id===s.id).color,light?'#fff1db':null);
  }});
 }
 // Pair of central slatted acoustic screens: the shared aisle remains open
 // between them. User paths go round their front edges to side benches.
 for(const x of [-1.17,1.17]){
  shadow(c,p,x,2.46,.92,.33,'#43372940');
  box(x,2.48,.94,.24,.115,'#604e39','#887254','#775e46');
  box(x,2.48,1,.155,.076,'#634c38','#a0855e','#826343',.99);
  for(const offset of [-.44,-.26,-.08,.10,.28,.44])
   box(x+offset,2.48,.062,.124,.91,'#766349','#b49861','#8f7550',.115);
 }
 const q=v.walk?.position;
 if(q&&Number.isFinite(q.x)&&Number.isFinite(q.z)){
  shadow(c,p,q.x,q.z,.52,.38,'#231f215f');
  const a=p.point(q.x,0,q.z);
  art.push({depth:a.d,draw:()=>{
   const b=p.point(q.x,.56,q.z),mid=p.point(q.x,.28,q.z),j=Math.max(2.5,(a.y-b.y)/5.5);
   poly(c,[{x:a.x-j*.82,y:a.y},{x:mid.x-j*1.05,y:mid.y},{x:mid.x+j*.85,y:mid.y-1},{x:a.x+j*.71,y:a.y}],v.walk.status==='walking'?'#d9a765':'#deb879','#fff1bb',.9);
   circle(c,b.x,b.y,j*.77,'#e6bf89','#fff0ba');
   if(v.walk.status==='arrived')circle(c,b.x,b.y-10,2.25,'#f0d39a');
  }});
 }
 for(const f of faces)art.push({depth:f.depth,draw:()=>poly(c,f.pts,f.color,'#c5ad7f86',.68)});
 art.sort((a,b)=>b.depth-a.depth).forEach(a=>a.draw());
}
export function drawKotoPracticeCorridor(c,p,model,v){
 atmosphere(c,p);
 if(v.backplate)c.drawImage(v.backplate,0,0,p.w,p.h);else flooring(c,p);
 landmarks(c,p,model);
 const {w,h}=p,path=v.walk?.path??[];
 const points=path.map(q=>typeof q==='string'?model.nodes.find(n=>n.id===q):q)
  .filter(q=>q&&Number.isFinite(q.x)&&Number.isFinite(q.z)).map(q=>p.point(q.x,.013,q.z));
 if(points.length>1)poly(c,points,null,'#fff0a6b0',2,[4,4]);
 makeWorld(c,p,model,v);
 text(c,'竹木回廊 · 保留相邻房间的独立练习',w/2,30,'#f5ddb0',12);
 for(const x of p.targets){
  const active=v.target===x.id,at=v.station===x.id;
  if(x.anchor){
   if(x.id==='listening'){
    poly(c,[{x:x.right+3,y:x.y},x.anchor],null,active?'#d7f2df':'#b9d7c4a0',active?1.2:.72,[3,3]);
   }else{
    poly(c,[x.anchor,{x:x.x,y:x.top-6}],null,active?'#f8d99e':'#d6ca9962',active?1.2:.68,[3,3]);
    circle(c,x.anchor.x,x.anchor.y,active?3:1.8,x.color);
   }
  }
  round(c,x.left,x.top,x.w,x.h,7,active?'#e5c994':'#495a4e',active?'#f9e2ad':'#aa9b77');
  text(c,x.number+(at?' · 已抵达':''),x.x,x.y-5,active?'#554432':x.color,9);
  text(c,x.label,x.x,x.y+11,active?'#353b30':'#f5ead0',Math.max(10,Math.min(13,x.w/6.5)));
 }
 text(c,'选择席位 → 沿廊出发 → 到达后另行进入',w/2,h-11,'#f4e2b9',10);
}
