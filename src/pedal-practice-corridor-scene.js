// Original first-person acoustic corridor. A door may be visible as scenery
// long before it is an action; ONLY the model's stationary `door` is picked.
const Q=(x,y,z)=>[x,y,z];
const lim=(x,a,b)=>Math.max(a,Math.min(b,x));
const worldTint={wood:'#71584f',beam:'#997461',deep:'#443b43',floor:'#514c50',wall:'#444f59',nav:'#f4d0a3',edge:'#bb9787'};
const short={entry:'入口',junction:'岔口',center:'中踏板门前',right:'右踏板门前'};
const doorlook={center:{trim:'#c79f79',face:'#625659',glass:'#79847f',shade:'#e6aa72',name:'中踏板 / 选择延音'},
 right:{trim:'#9eb6ab',face:'#52686a',glass:'#78928c',shade:'#98c5b6',name:'右踏板 / 整体延音'}};
const decorationDoors={center:{id:'center',position:{x:-2.60,z:-1.36}},right:{id:'right',position:{x:2.60,z:-1.36}}};
function box(x,y,w,h){return {x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};}
function getState(view){return view.state??view;}
function projector(position,frame){
 const ex=position.x,ez=position.z,near=.145,eye=1.40;
 const junctionWeight=lim(1-Math.abs(ez-1.1)/1.5,0,1)*lim(1-Math.abs(ex)/1.6,0,1);
 const mag=Math.min(frame.w*(.535-.157*junctionWeight),frame.h*.48);
 const project=pt=>{
  const depth=ez-pt[2];
  return depth>=near-1e-7?[frame.x+frame.w*.5+(pt[0]-ex)*mag/depth,frame.y+frame.h*.345-(pt[1]-eye)*mag/depth,depth]:null;
 };
 return {project,plane:ez-near};
}
function which(corridor,id){return corridor.waypoints.find(n=>n.id===id)?.position;}
export function projectPedalPracticeCorridor(w,h,corridor,view={}){
 const state=getState(view),position=state.position??which(corridor,'entry')??{x:0,z:3.3};
 const frame={x:9,y:9,w:Math.max(1,w-18),h:Math.max(100,h-83)};
 const lens=projector(position,frame),{project}=lens;
 const targets=[];
 const door=state.moving?null:state.door;
 const moves=Array.isArray(state.moves)&&!state.moving?state.moves:[];
 const options=[...moves.map(a=>({kind:'move',value:a.id,caption:short[a.id]??a.label})),...(door?[{kind:'door',value:door.id,caption:'查看入室'}]:[])];
 const gap=6,cell=(w-18-(options.length-1)*gap)/Math.max(1,options.length);
 if(cell>=44)options.forEach((a,i)=>targets.push({...box(9+cell/2+i*(cell+gap),h-29,cell,44),...a,place:'pad',id:'pad-'+a.kind+'-'+a.value}));
 const visible=[];
 for(const o of options){
  const p=o.kind==='door'?door?.position:which(corridor,o.value);
  if(!p)continue;
  const branching=state.id==='junction'&&o.kind==='move'&&(o.value==='center'||o.value==='right');
  // These are direction signs beside the two branches, not new viewpoints.
  const pt=branching?project(Q(Math.sign(p.x)*1.70,.54,-.82)):
   project(Q(p.x,o.kind==='door'?1.18:.32,p.z));
  if(pt&&pt[0]>=frame.x+12&&pt[0]<=frame.x+frame.w-12&&pt[1]>=frame.y+15&&pt[1]<=frame.y+frame.h-12)
   visible.push({...o,point:pt,position:p});
 }
 if(visible.length&&frame.w>=visible.length*52){
  const stride=frame.w/visible.length;
  visible.sort((a,b)=>a.point[0]-b.point[0]);
  visible.forEach((a,i)=>{
   const x=lim(a.point[0],frame.x+i*stride+24,frame.x+(i+1)*stride-24),
    y=lim(a.point[1]-5,frame.y+25,frame.y+frame.h-26);
   targets.push({...box(x,y,44,44),...a,place:'world',id:'world-'+a.kind+'-'+a.value});
  });
 }
 return {w,h,frame,lens,position,state,targets,opts:options};
}
export function hitPedalPracticeCorridor(p,x,y){
 return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom)??null;
}
function slice(points,maxZ){
 const out=[];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],keepA=a[2]<=maxZ,keepB=b[2]<=maxZ;
  if(keepA)out.push(a);
  if(keepA!==keepB){const t=(maxZ-a[2])/(b[2]-a[2]);out.push(Q(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,maxZ));}
 }
 return out;
}
function poly(c,lens,pts,fill,ink,width=.8){
 const cut=slice(pts,lens.plane);if(cut.length<3)return;
 c.beginPath();cut.forEach((pt,i)=>{const p=lens.project(pt);if(!p)return;if(i)c.lineTo(p[0],p[1]);else c.moveTo(p[0],p[1]);});c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(ink){c.strokeStyle=ink;c.lineWidth=width;c.stroke();}
}
function line(c,lens,a,b,ink,width=.8){
 if(a[2]>lens.plane&&b[2]>lens.plane)return;
 if(a[2]>lens.plane||b[2]>lens.plane){
  const f=(lens.plane-a[2])/(b[2]-a[2]),mid=Q(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,lens.plane);
  if(a[2]>lens.plane)a=mid;else b=mid;
 }
 const p=lens.project(a),q=lens.project(b);if(!p||!q)return;
 arrowless(c,p,q,ink,width);
}
function arrowless(c,p,q,ink,width=.8){
 c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.strokeStyle=ink;c.lineWidth=width;c.stroke();
}
function rr(c,x,y,w,h,r,fill,ink){
 c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(ink){c.strokeStyle=ink;c.lineWidth=.88;c.stroke();}
}
function oval(c,x,y,rx,ry,fill,stroke){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);
 c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=.82;c.stroke();}
}
function text(c,txt,x,y,size,ink='#fff1e3',align='center',weight=690){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=ink;c.fillText(txt,x,y);
}
function bloom(c,x,y,r,ink){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function cuboid(c,lens,x,y,z,dx,dy,dz,[front,side,top,edge]){
 const X=x+dx,Y=y+dy,Z=z+dz;
 poly(c,lens,[Q(x,y,z),Q(x,y,Z),Q(x,Y,Z),Q(x,Y,z)],side,edge);
 poly(c,lens,[Q(X,y,z),Q(X,y,Z),Q(X,Y,Z),Q(X,Y,z)],side,edge);
 poly(c,lens,[Q(x,Y,z),Q(X,Y,z),Q(X,Y,Z),Q(x,Y,Z)],top,edge);
 poly(c,lens,[Q(x,y,Z),Q(X,y,Z),Q(X,Y,Z),Q(x,Y,Z)],front,edge);
}
function shell(c,p,world){
 const {w,h,frame:f,lens:L}=p,{minX:a,maxX:b,minZ:z,maxZ:Z}=world.floor;
 const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#33363a');g.addColorStop(.63,'#2d373e');g.addColorStop(1,'#252c35');c.fillStyle=g;c.fillRect(0,0,w,h);
 c.save();c.beginPath();c.roundRect(f.x,f.y,f.w,f.h,7);c.clip();
 const sky=c.createLinearGradient(f.x,f.y,f.x+f.w*.76,f.y+f.h);sky.addColorStop(0,'#3d444e');sky.addColorStop(1,'#5a545b');c.fillStyle=sky;c.fillRect(f.x,f.y,f.w,f.h);
 poly(c,L,[Q(a,0,z),Q(b,0,z),Q(b,3.0,z),Q(a,3.0,z)],'#685e60','#c1a493');
 poly(c,L,[Q(a,.00,z),Q(a,.00,Z),Q(a,3.0,Z),Q(a,3.0,z)],'#515866','#9f827d');
 poly(c,L,[Q(b,.00,z),Q(b,.00,Z),Q(b,3.0,Z),Q(b,3.0,z)],'#495d66','#9b8b86');
 poly(c,L,[Q(a,0,z),Q(b,0,z),Q(b,0,Z),Q(a,0,Z)],worldTint.floor,'#ab8b87');
 for(let x=a+.14;x<b;x+=.42)line(c,L,Q(x,.008,z),Q(x,.008,Z),'#dbad994d',.68);
 for(let y=z+.17;y<Z;y+=.67)line(c,L,Q(a,.013,y),Q(b,.013,y),'#282d426d',.76);
 for(const side of [-1,1]){
  const x=side*(b-.07);
  for(let y=z+.38;y<Z;y+=.75){
   line(c,L,Q(x,.18,y),Q(x,2.34,y),'#e4bcaf57',.73);
   line(c,L,Q(x,.42,y),Q(x,.42,y+.62),'#a283818e',.68);
  }
  for(const y of [.26,2.33])line(c,L,Q(x,y,z),Q(x,y,Z),'#eab7987a',1.1);
 }
 for(const [u,v,ink] of [[-.38,.38,'#9f857d'],[-2.93,-2.27,'#a27e76'],[2.28,2.93,'#748d85']]){
  const near=(u<-.6||v>.6)?1.12:Z;
  poly(c,L,[Q(u,.018,z+.12),Q(v,.018,z+.12),Q(v,.018,near),Q(u,.018,near)],ink+'4a','#e0ba9f92',.67);
 }
 for(const zz of [-1.94,-.43,1.62,3.29]){
  cuboid(c,L,a+.02,2.56,zz,b-a-.04,.13,.16,['#7a6463','#60565d','#9b7f78','#c39680']);
  const o=L.project(Q(0,2.57,zz+.13));if(o&&o[0]>f.x-20&&o[0]<f.x+f.w+20&&o[1]>f.y-28&&o[1]<f.y+f.h){
   bloom(c,o[0],o[1],f.w*.13,'#e0b68656');oval(c,o[0],o[1],3.2,1.35,'#efce9f');
  }
 }
}
function drawDoor(c,p,d,active){
 const L=p.lens,{x,z}=d.position,s=doorlook[d.id],a=x-.66,b=x+.66,Z=z+.02,H=2.18;
 cuboid(c,L,a-.12,0,z-.25,1.56,H+.18,.25,[s.trim,'#3f414e','#806b68','#cbb0a1']);
 poly(c,L,[Q(a,.025,Z),Q(b,.025,Z),Q(b,H,Z),Q(a,H,Z)],s.face,active?'#ffcc95':s.trim,active?1.5:.9);
 if(d.id==='center'){
  poly(c,L,[Q(a+.10,.26,Z+.013),Q(b-.10,.26,Z+.013),Q(b-.10,1.84,Z+.013),Q(a+.10,1.84,Z+.013)],s.glass,'#daba92');
  for(const q of [-.36,0,.36]){
   const x0=x+q;line(c,L,Q(x0,.35,Z+.019),Q(x0,1.64,Z+.019),'#ead5ae',1.0);
   const o=L.project(Q(x0,1.15,Z+.023));if(o)oval(c,o[0],o[1],Math.max(2,7/o[2]),Math.max(2,8/o[2]),'#a27566','#f3d1a3');
  }
 }else{
  poly(c,L,[Q(a+.10,.33,Z+.013),Q(b-.10,.33,Z+.013),Q(b-.10,1.78,Z+.013),Q(a+.10,1.78,Z+.013)],s.glass,'#d2d3b4');
  for(const y of [.59,.91,1.23,1.55])line(c,L,Q(a+.14,y,Z+.020),Q(b-.14,y,Z+.020),'#d1cab1',1.25);
 }
 const P=L.project(Q(x,1.93,Z+.024));
 if(P&&P[0]>=p.frame.x+24&&P[0]<=p.frame.x+p.frame.w-24&&P[1]>p.frame.y+4){
  const font=lim(15/P[2],8.6,14);
  rr(c,P[0]-font*1.78,P[1]-font*.65,font*3.56,font*1.30,2,'#36313b',s.trim);
  text(c,d.id==='center'?'中踏板':'右踏板',P[0],P[1],font,'#fff0d6');
 }
 const HN=L.project(Q(b-.047,.98,Z+.031));
 if(HN){if(active)bloom(c,HN[0],HN[1],17,s.shade+'63');oval(c,HN[0],HN[1],Math.max(2,4/HN[2]),Math.max(1.4,2/HN[2]),s.shade);}
}
function props(c,p,world){
 const L=p.lens,items=[];
 for(const d of Object.values(decorationDoors))items.push({z:d.position.z,draw:()=>drawDoor(c,p,p.state.door?.id===d.id?p.state.door:d,p.state.door?.id===d.id&&!p.state.moving)});
 for(const o of world.obstacles){
  const {minX:x,maxX:X,minZ:z,maxZ:Z}=o,w=X-x,d=Z-z;
  if(o.id==='acoustic-screen')items.push({z:Z,draw:()=>{
   cuboid(c,L,x,0,z,w,1.42,d,['#5b4b56','#494953','#806962','#a88b81']);
   for(let xx=x+.05;xx<X;xx+=.15)line(c,L,Q(xx,.13,Z+.013),Q(xx,1.34,Z+.013),'#d1a691a5',.93);
   const sign=L.project(Q(0,1.15,Z+.025));
   if(sign){const font=lim(11/sign[2],8.7,14);rr(c,sign[0]-font*2.19,sign[1]-font*.68,font*4.38,font*1.36,3,'#3f3743','#b48275');text(c,'踏板双门',sign[0],sign[1],font,'#f2d1a8');}
  }});
  else items.push({z:Z,draw:()=>{
   cuboid(c,L,x,.09,z,w,.33,d,['#684f59','#534951','#9a796c','#ae8c8a']);
   cuboid(c,L,x,.41,z,w,.068,d,['#9d7e7c','#765a6d','#c59684','#d2a693']);
   for(let zz=z+.12;zz<Z-.05;zz+=.16)line(c,L,Q(x,.478,zz),Q(X,.478,zz),'#e6c3a072',.68);
  }});
 }
 items.sort((a,b)=>a.z-b.z);for(const q of items)q.draw();
 c.restore();rr(c,p.frame.x,p.frame.y,p.frame.w,p.frame.h,7,null,'#b69c92');
}
export function drawPedalPracticeCorridor(c,p,world,view={}){
 shell(c,p,world);props(c,p,world);
 const {w,h,frame:f,state}=p,chosen=view.selected??view.selection??null;
 text(c,state.moving?'正在沿廊移动':(short[state.id]??state.label??'入口')+' · 现场视野',f.x+10,f.y+14,10.8,'#fbe4cb','left');
 for(const t of p.targets){
  const isDoor=t.kind==='door',sel=!isDoor&&t.value===chosen,ink=isDoor?'#e7c49e':sel?'#f2c99d':'#cfbdc4';
  if(t.place==='world'){
   const [x,y]=t.point;arrowless(c,[x,y],[t.x,t.y],ink,.82);oval(c,x,y,2.4,2.4,ink);
   oval(c,t.x,t.y,10.5,10.5,sel?'#e9c7a1':'#454354',ink);
   text(c,isDoor?'门':t.value==='center'?'中':t.value==='right'?'右':'前',t.x,t.y,9.9,sel?'#302735':'#fff0e2');
  }else{
   rr(c,t.left,t.top,t.w,t.h,6,sel?'#e9caa6':isDoor?'#51505d':'#424e57',sel?'#ffe7c2':ink);
   text(c,t.caption,t.x,t.y,10.5,sel?'#342a34':'#fff0e4');
  }
 }
 if(state.moving)text(c,'步行中 / 还不能开门',w/2,h-28,10.7,'#e3d5d1');
 else if(!p.targets.length)text(c,'请用原生步行选择',w/2,h-28,10.7,'#e3d5d1');
}
