const ROOM={rote:{name:'听奏读谱',notes:'听后写谱',tint:'#a5c594',face:'#55746a',side:true},echo:{name:'回声答句',notes:'比较两份答句',tint:'#e5c390',face:'#806345'},loop:{name:'教学循环',notes:'准备两路输出',tint:'#a9cdd8',face:'#476879',side:true},choir:{name:'合唱句尾',notes:'分辨收声',tint:'#dbc0e2',face:'#6d5875'}};
const SHORT={bench:'回备课桌',class:'去课堂廊',rehearsal:'去排练廊',rote:'近门 · 听写',echo:'内门 · 答句',loop:'近门 · 循环',choir:'内门 · 合唱'};
const MARK={up:'↑',left:'←',down:'↓',right:'→'};
const C=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const band=x=>x==='class'||x==='rote'||x==='echo'?'#d4dfad':x==='rehearsal'||x==='loop'||x==='choir'?'#b6d8e2':'#edcd9c';
const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
function lens(w,h,pos){
 const px=(pos?.x??0)*.19,pz=13.55+(pos?.z??4.2)*.095,y0=8.50;
 const look=1.68+(pos?.z??4.2)*.074,delta=pz-look,len=Math.hypot(y0,delta),u=delta/len,s=y0/len;
 const fx=Math.min(w*1.04,h*1.10),fy=Math.min(w*1.39,h*1.08);
 return (x,y,z)=>{
  const a=y-y0,b=z-pz,depth=Math.max(2,-a*s-b*u);
  return {x:w*.5+(x-px)*fx/depth,y:h*.399-(a*u-b*s)*fy/depth,depth};
 };
}
function plate(kind,value,direction,anchor,cx,cy,w){
 const h=44;return {kind,value,direction,anchor,x:cx,y:cy,w,h,left:cx-w/2,right:cx+w/2,top:cy-h/2,bottom:cy+h/2};
}
function fit(p,kind,id,direction,a,w,targets){
 const minX=w/2+9,maxX=p.w-w/2-9,minY=74,maxY=p.h-49;
 const ax=C(a.x,minX,maxX),ay=C(a.y-(kind==='door'?24:26),minY,maxY);
 const xs=new Set([ax,minX,maxX]),ys=new Set([ay,minY,maxY]);
 for(const x of [-112,-56,56,112])xs.add(C(ax+x,minX,maxX));
 for(const y of [-104,-51,51,104])ys.add(C(ay+y,minY,maxY));
 let chosen=null,score=Infinity;
 for(const x of xs)for(const y of ys){
  const v=plate(kind,id,direction,a,x,y,w);
  if(targets.some(t=>v.left<t.right+6&&v.right>t.left-6&&v.top<t.bottom+6&&v.bottom>t.top-6))continue;
  const d=(x-ax)**2+1.06*(y-ay)**2;if(d<score){chosen=v;score=d;}
 }
 return chosen;
}
export function projectTeacherPreparationCourt(w,h,map,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||!map?.floor||!Array.isArray(map.waypoints)||!Array.isArray(map.doors)||!Array.isArray(map.edges))return null;
 const camera=lens(w,h,valid(view.position)?view.position:null),p={w,h,camera,targets:[]};
 if(view.moving||w<208||h<350)return p;
 const door=map.doors.find(d=>d.id===view.door?.id&&ROOM[d.id]&&valid(d.position));
 if(door){const a=camera(door.position.x,.98,door.position.z),t=fit(p,'door',door.id,null,a,Math.min(121,Math.max(92,w*.30)),p.targets);if(t)p.targets.push(t);}
 const moves=Array.isArray(view.moves)?[...view.moves].sort((a,b)=>['left','up','right','down'].indexOf(a.direction)-['left','up','right','down'].indexOf(b.direction)):[];
 for(const m of moves){
  const pos=m.position??map.waypoints.find(q=>q.id===m.id)?.position;
  if(!Object.hasOwn(SHORT,m.id)||!Object.hasOwn(MARK,m.direction)||!valid(pos))continue;
  const a=camera(pos.x,.025,pos.z),t=fit(p,'walk',m.id,m.direction,a,Math.min(121,Math.max(76,w*.29)),p.targets);
  if(t)p.targets.push(t);
 }
 return p;
}
export function hitTeacherPreparationCourt(p,x,y){
 if(!p||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)??null;
}
const pt=a=>Array.isArray(a)?a:[a.x,a.y];
function path(c,a){c.beginPath();c.moveTo(...pt(a[0]));for(const x of a.slice(1))c.lineTo(...pt(x));}
function poly(c,a,fill,edge){path(c,a);c.closePath();c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function line(c,a,ink,w=1){path(c,a);c.strokeStyle=ink;c.lineWidth=w;c.stroke();}
function rect(c,x,y,w,h,ink,edge){if(ink){c.fillStyle=ink;c.fillRect(x,y,w,h);}if(edge){c.strokeStyle=edge;c.lineWidth=1;c.strokeRect(x,y,w,h);}}
function oval(c,x,y,rx,ry,ink,edge){if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fillStyle=ink;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function text(c,s,x,y,col='#f7ead8',size=11.4,align='left',weight=670){c.font=weight+' '+size+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign=align;c.fillStyle=col;c.fillText(s,x,y);}
function halo(c,x,y,r,ink){const g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,ink);g.addColorStop(1,'#26373d00');rect(c,x-r,y-r,2*r,2*r,g);}
function surface(c,P,a,ink,edge){poly(c,a.map(q=>P(...q)),ink,edge);}
function cuboid(c,P,x0,x1,y0,y1,z0,z1,paint,edge){
 const [top,side,front]=paint;
 surface(c,P,[[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]],side,edge);
 surface(c,P,[[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]],side,edge);
 surface(c,P,[[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],front,edge);
 surface(c,P,[[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],top,edge);
}
function architecture(c,p,map){
 const {camera:P,w,h}=p,{minX:l,maxX:r,minZ:n,maxZ:f}=map.floor;
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#29373f');sky.addColorStop(.55,'#4d6263');sky.addColorStop(1,'#283941');rect(c,0,0,w,h,sky);
 halo(c,w*.31,h*.30,Math.min(180,w*.45),'#d6c68a48');halo(c,w*.75,h*.27,Math.min(171,w*.45),'#97b7bb38');
 const T=(a,col,edge)=>surface(c,P,a,col,edge);
 T([[l,0,n],[r,0,n],[r,3.3,n],[l,3.3,n]],'#535c58','#978c73');
 T([[l,0,n],[l,0,f],[l,.69,f],[l,3.30,n]],'#4a584f','#9a8c73');
 T([[r,0,n],[r,0,f],[r,.69,f],[r,3.30,n]],'#455861','#8c8d7c');
 for(const [x0,x1,col] of [[l+.24,-.21,'#76816b'],[.21,r-.24,'#657881']]){
  T([[x0,2.23,n-.01],[x1,2.23,n-.01],[x1,3.13,n-.01],[x0,3.13,n-.01]],col,'#b4a183');
  for(let j=1;j<8;j++){const x=x0+(x1-x0)*j/8;line(c,[P(x,2.24,n-.03),P(x,3.13,n-.03)],'#e1cda878',.8);}
 }
 T([[l,0,n],[r,0,n],[r,0,f],[l,0,f]],'#62584a','#b9a482');
 T([[l+.19,.003,n+.13],[-.02,.003,n+.13],[-.02,.003,f-.12],[l+.19,.003,f-.12]],'#62634f');
 T([[.02,.003,n+.13],[r-.19,.003,n+.13],[r-.19,.003,f-.12],[.02,.003,f-.12]],'#555d5b');
 for(let x=Math.ceil(l+.3);x<r;x+=.91)line(c,[P(x,.012,n),P(x,.012,f)],'#b6a98a49',.8);
 for(let z=n+.16;z<f;z+=.60)line(c,[P(l,.014,z),P(r,.014,z)],'#c8ba9860');
 for(const x of [l+.15,r-.15])line(c,[P(x,.022,n),P(x,.022,f)],'#d3b588',1.9);
}
function floorRoutes(c,p,map,view){
 const {camera:P}=p,allowed=new Set((view.moving?[]:view.moves??[]).map(x=>x.id));
 for(const edge of map.edges){
  if(!Array.isArray(edge.path)||edge.path.length<2||!edge.path.every(valid))continue;
  const target=edge.from===view.at?edge.to:edge.to===view.at?edge.from:null;
  const live=allowed.has(target),col=live?band(target):'#a79879';
  const path=edge.path.map(q=>P(q.x,.025,q.z));
  c.save();c.lineCap='round';line(c,path,'#4b4b44ae',live?8:5);
  if(live){line(c,path,col+'ba',3);c.setLineDash?.([3,5]);line(c,path,'#fff0c7d9',.85);}
  else line(c,path,'#c2af8677',1);
  c.restore();
 }
 if(view.returning&&view.returnPath?.length===2&&view.returnPath.every(valid)){
  const walked=view.returnPath.map(q=>P(q.x,.031,q.z));
  c.save();c.lineCap='round';line(c,walked,'#534734',5.2);line(c,walked,'#f0c68d',2.05);
  oval(c,walked[1].x,walked[1].y,4,2.5,'#f2cf9b','#544c46');c.restore();
 }
 for(const {id,position:q} of map.waypoints){
  if(!valid(q))continue;
  const active=allowed.has(id),z=q.z,x=q.x,b=active?.25:.16;
  surface(c,P,[[x-b,.052,z-b],[x+b,.052,z-b],[x+b,.052,z+b],[x-b,.052,z+b]],active?band(id)+'a2':'#77705b','#ccbb8b');
 }
}
function door(c,p,d,view){
 const spec=ROOM[d.id],q=d.position,P=p.camera;if(!spec||!valid(q))return;
 const active=!view.moving&&view.door?.id===d.id,side=spec.side,west=d.id==='rote';
 const K=(u,y,v=0)=>side?P(q.x+(west?v:-v),y,q.z+u):P(q.x+u,y,q.z+v);
 const S=(arr,ink,edge)=>poly(c,arr.map(i=>K(...i)),ink,edge);
 if(side)cuboid(c,P,q.x-.12,q.x+.12,0,2.18,q.z-.66,q.z+.66,[spec.tint,spec.face,'#494c4d'],'#a99677');
 else cuboid(c,P,q.x-.66,q.x+.66,0,2.18,q.z-.12,q.z+.12,[spec.tint,'#4b484d',spec.face],'#a99677');
 S([[-.64,.06,.13],[.64,.06,.13],[.64,1.74,.13],[.42,2.05,.13],[-.42,2.05,.13],[-.64,1.74,.13]],'#343e43',spec.tint);
 S([[-.49,.09,.145],[.49,.09,.145],[.49,1.62,.145],[.34,1.86,.145],[-.34,1.86,.145],[-.49,1.62,.145]],spec.face,spec.tint+'cb');
 for(const u of [-.32,-.16,0,.16,.32])line(c,[K(u,.16,.15),K(u,1.66,.15)],'#e7d6b649',.7);
 const pane=[[-.27,.75,.155],[.27,.75,.155],[.27,1.16,.155],[-.27,1.16,.155]];
 S(pane,spec.tint,'#c8b69a');
 if(d.id==='rote')for(const y of [.82,.89,.96,1.03])line(c,[K(-.17,y,.17),K(.15,y,.17)],'#465950',.9);
 if(d.id==='echo')for(const u of [-.128,.128])S([[u-.068,.81,.17],[u+.068,.84,.17],[u+.068,1.06,.17],[u-.068,1.03,.17]],'#6f5445');
 if(d.id==='loop')for(const u of [-.12,.12])line(c,[K(u,.82,.17),K(-u,1.08,.17)],'#365761',1.3);
 if(d.id==='choir')for(const y of [.82,.91,1])line(c,[K(-.17,y,.17),K(.17,y,.17)],'#594967',1.05);
 const cap=K(0,2.31,.15),labelW=Math.min(68,p.w*.22),labelX=C(cap.x,labelW/2+9,p.w-labelW/2-9);
 if(active)halo(c,cap.x,cap.y+5,Math.min(51,p.w*.17),spec.tint+'67');
 rect(c,labelX-labelW/2,cap.y-8,labelW,17,'#303f43ed',spec.tint+'ad');text(c,spec.name,labelX,cap.y+.5,spec.tint,10.3,'center',720);
 const key=K(.30,.37,.17);oval(c,key.x,key.y,2.2,2.2,active?'#ffe9aa':'#c8ae7d');
}
function prop(c,p,o,j){
 const P=p.camera,{minX:x0,maxX:x1,minZ:z0,maxZ:z1}=o;
 const y=[1.12,.91,.77,.77][j]??.88,br='#ac997d',wood=j===0?['#8f8d71','#596254','#6c6a54']:j===1?['#ad8260','#624b3f','#795d48']:['#87876e','#4a584f','#606353'];
 cuboid(c,P,x0,x1,0,y,z0,z1,wood,br);
 if(j===0){
  cuboid(c,P,x0+.10,x1-.10,y-.22,y+.08,z0+.07,z1-.07,['#b6b48f','#8d9a81','#a5aa90'],'#c8ba94');
  for(let z=z0+.22;z<z1-.13;z+=.24)line(c,[P(x0+.10,y+.091,z),P(x1-.10,y+.091,z)],'#e4d6ac81',.9);
 }else{
  for(const [i,u] of [.19,.58].entries()){
   const a=x0+(x1-x0)*u,x=a+(x1-x0)*.23,b=z0+(z1-z0)*.20,d=z0+(z1-z0)*.72,h=y+.025;
   surface(c,P,[[a,h,b],[x,h,b],[x,h,d],[a,h,d]],i===0?'#e2c192':'#acced0',br);
   line(c,[P(a+.035,h+.003,b+.10),P(x-.025,h+.003,b+.10)],'#5e7168');
   line(c,[P(a+.035,h+.003,b+.19),P(x-.025,h+.003,b+.19)],'#66726b');
  }
 }
}
function avatar(c,p,q){
 if(!valid(q))return;const P=p.camera,g=P(q.x,0,q.z),foot=P(q.x,.08,q.z),belt=P(q.x,.38,q.z),face=P(q.x,.69,q.z),k=C(122/g.depth,6,13);
 oval(c,g.x,g.y+2,k*1.02,k*.41,'#292c34b9');
 poly(c,[[foot.x-k*.54,foot.y],[foot.x+k*.58,foot.y],[belt.x+k*.36,belt.y-4],[belt.x-k*.37,belt.y-4]],'#e5c799','#594e47');
 oval(c,face.x,face.y,k*.38,k*.39,'#fff0c9','#725d4d');
 line(c,[[belt.x-k*.32,belt.y+3],[belt.x+k*.31,belt.y+3]],'#7c6655');
}
function signs(c,p){
 for(const t of p.targets){
  const a=t.anchor,col=band(t.value),endX=C(a.x,t.left+9,t.right-9),endY=a.y<t.top?t.top:t.bottom;
  if(Math.hypot(endX-a.x,endY-a.y)>7){
   c.save();c.lineCap='round';line(c,[a,[endX,endY]],'#28373ed6',3.6);line(c,[a,[endX,endY]],col,1.25);c.restore();
  }
  oval(c,a.x,a.y,5.2,3.0,col,'#304047');
 }
 for(const t of p.targets){
  const opened=t.kind==='door',col=band(t.value);
  rect(c,t.left+2,t.top+3,t.w,t.h,'#23323591');rect(c,t.left,t.top,t.w,t.h,opened?col:'#293e46f5',col);
  text(c,opened?'已到门前':MARK[t.direction]+' '+SHORT[t.value],t.x,t.y-5,opened?'#2e3f44':col,opened?12:10.4,'center',750);
  text(c,opened?'定位进入按钮':'可走这一段',t.x,t.y+10,opened?'#435554':'#f1dfc8',9.2,'center');
 }
}
export function drawTeacherPreparationCourt(c,p,map,view={}){
 if(!c||!p||!map)return p;
 c.save();architecture(c,p,map);floorRoutes(c,p,map,view);
 const P=p.camera,shell=[];
 for(const d of map.doors)if(valid(d.position)&&ROOM[d.id])shell.push({z:P(d.position.x,0,d.position.z).depth,paint:()=>door(c,p,d,view)});
 for(const [i,o] of (map.obstacles??[]).slice(0,4).entries()){
  if(![o.minX,o.maxX,o.minZ,o.maxZ].every(Number.isFinite))continue;
  shell.push({z:P((o.minX+o.maxX)/2,0,(o.minZ+o.maxZ)/2).depth,paint:()=>prop(c,p,o,i)});
 }
 if(valid(view.position))shell.push({z:P(view.position.x,0,view.position.z).depth,paint:()=>avatar(c,p,view.position)});
 shell.sort((a,b)=>b.z-a.z);for(const x of shell)x.paint();
 signs(c,p);
 rect(c,0,0,p.w,32,'#293b42d1');text(c,'备课内院',12,17,'#f6d8a9',11.7);
 text(c,view.returning?'沿已走路段返回':view.moving?'沿允许的路线行走':view.door?'门前 · 尚未进入':'课堂廊 / 排练廊',p.w-12,17,'#efe1cc',10.3,'right');
 rect(c,0,p.h-26,p.w,26,'#263b43dc');text(c,view.returning?'返回完成后再选择':view.moving?'这一步结束后再选择':'选路牌只走一段，不会开门',p.w/2,p.h-13,'#ede1ce',10.2,'center');
 c.restore();return p;
}
