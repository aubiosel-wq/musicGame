import {FLOOR,DIVIDER,MARKS,ROUTE,lineOfSight,neighbors} from './transmission-stages-model.js';

// One real world: walkability and the visible timber partition use the same extents.
// Materials and projected controls never receive musical or scoring data.
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const v=(x,y,z)=>[x,y,z], dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const unit=a=>{const n=Math.hypot(...a);return a.map(x=>x/n);};
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const EPS=.30, WALL_H=3.06;
const labels={arrival:'入口',gagaku:'三管台',west:'门西',east:'门东',noh:'双案台'};
const finitePoint=(p)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const smooth=t=>t*t*(3-2*t);

function read(view){
 const current=Object.hasOwn(MARKS,view?.current)?view.current:'arrival';
 const at=finitePoint(view?.point)?[clamp(view.point[0],FLOOR.x0,FLOOR.x1),clamp(view.point[1],FLOOR.z0,FLOOR.z1)]:[...MARKS[current].pos];
 const moving=view?.moving===true,reach=new Set(Array.isArray(view?.reachable)?view.reachable:neighbors(current));
 return {current,point:at,moving,reachable:neighbors(current).filter(x=>reach.has(x))};
}
export function transmissionCamera(w,h,point){
 const [x,z]=point,neck=(DIVIDER.near+DIVIDER.far)/2;
 const neckEase=smooth(clamp(1-Math.abs(x)/4.45,0,1))*smooth(clamp(1-Math.abs(z-neck)/3.5,0,1));
 const eye=[x*.975,4.45-1.88*neckEase,z-5.72+4.82*neckEase];
 const aim=[x*.74-clamp(x/.65,-1,1)*.83*neckEase,.47,z+1.12+.17*neckEase],fwd=unit(sub(aim,eye)),right=unit(cross([0,1,0],fwd)),up=unit(cross(fwd,right));
 const focal=Math.min(w*.89,h*.99),ox=w*.50,oy=h*.49;
 const view=p=>{const q=sub(p,eye);return [dot(q,right),dot(q,up),dot(q,fwd)];};
 const screen=([a,b,d])=>[ox+focal*a/d,oy-focal*b/d,d];
 const project=p=>{const p0=view(p);return p0[2]<EPS?null:screen(p0);};
 return {eye,view,screen,project};
}
const rect=(id,x,y,width,height,extra={})=>({kind:'waypoint',id,x,y,width,height,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2,...extra});
function intersects(p,a){return p.left<a.right&&p.right>a.left&&p.top<a.bottom&&p.bottom>a.top;}
export function projectTransmissionControls(w,h,view={}){
 const state=read(view),camera=transmissionCamera(w,h,state.point),targets=[];
 const ordered=[...state.reachable,state.current].filter((id,i,all)=>all.indexOf(id)===i);
 for(const id of ordered){
  const data=MARKS[id],coord=[data.pos[0],.12,data.pos[1]],q=camera.project(coord),active=id===state.current,reachable=!state.moving&&state.reachable.includes(id);
  const visible=lineOfSight([camera.eye[0],camera.eye[2]],data.pos);
  if(!visible)continue;
  const fallback=!q?[data.pos[0]<state.point[0]?0:w,h*.32,0]:q;
  const gx=fallback[0],gy=fallback[1]-7,edge=!q||gx<29||gx>w-29||gy<48||gy>h-76;
  const xx=clamp(gx,26,w-26),yy=clamp(gy,44,h-72),minY=28,maxY=h-45;
  const extra={active,reachable,edge,raw:q??null,ground:coord,world:data.pos,number:data.number,label:labels[id]};
  const candidates=[[xx,yy],[xx,yy-48],[xx,yy+48],[xx-48,yy],[xx+48,yy],[xx,yy-94],[xx,yy+94]];
  const options=candidates.filter(([vx,vy])=>vx>=24&&vx<=w-24&&vy>=minY&&vy<=maxY);
  const target=options.map(([vx,vy])=>rect(id,vx,vy,46,46,extra)).find(b=>!targets.some(a=>intersects(a,b)));
  if(target)targets.push({...target,edge:target.edge||Math.hypot(target.x-gx,target.y-gy)>10});
 }
 return {state,camera,project:camera.project,targets};
}

function add(list,verts,color,edge=null,thickness=.66,normal=null){list.push({verts,color,edge,thickness,normal});}
const palettes={
 timber:['#805f50','#977057','#624c47','#8b6c5b','#ac8367','#a3836d'],
 lacquer:['#57464c','#65505a','#49424e','#6e5a65','#796577','#af8c82'],
 warm:['#b48f6a','#bd9069','#95715b','#a17e63','#c89d76','#bc966e'],
 deep:['#3a4f54','#617679','#424d5d','#526173','#778582','#a0a49d'],
 pale:['#b0a79c','#a49a8f','#7f8c92','#909997','#bfbaaa','#ddd2b8'],
 brass:['#a47d55','#b3875d','#725d56','#9b795e','#c29a6d','#edbc8a'],
};
function box(out,x,y,z,w,h,d,m='timber',edge=true){
 const x2=x+w,y2=y+h,z2=z+d,p=palettes[m];
 const faces=[
  [v(x,y,z),v(x2,y,z),v(x2,y2,z),v(x,y2,z)],
  [v(x2,y,z),v(x2,y,z2),v(x2,y2,z2),v(x2,y2,z)],
  [v(x2,y,z2),v(x,y,z2),v(x,y2,z2),v(x2,y2,z2)],
  [v(x,y,z2),v(x,y,z),v(x,y2,z),v(x,y2,z2)],
  [v(x,y2,z),v(x2,y2,z),v(x2,y2,z2),v(x,y2,z2)],
 ];
 const outward=[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0],[0,1,0]];
 for(let i=0;i<faces.length;i++)add(out,faces[i],p[i],edge?p[5]:null,.65,outward[i]);
}
const floorFaces=[],sceneFaces=[],accents=[],contacts=[];
function craft(){
 const {x0,x1,z0,z1}=FLOOR,{half,near,far}=DIVIDER;
 const west=['#886854','#927258','#866855','#9d785c','#8b6953','#8e7058'];
 const east=['#626e71','#667576','#617073','#748181','#667377','#6d797a'];
 const strip=.442;
 for(const [side,start,end,colors] of [[0,x0,0,west],[1,0,x1,east]]){
  for(let i=0,startX=start;startX<end-.002;i++,startX=start+i*strip){
   const endX=Math.min(end,startX+strip-.009);
   add(floorFaces,[v(startX,0,z0),v(endX,0,z0),v(endX,0,z1),v(startX,0,z1)],colors[i%colors.length],'#4d4a44',.66);
   for(let z=z0+.35+(i%4)*.42;z<z1;z+=2.33)
    add(floorFaces,[v(startX,0,z),v(endX,0,z),v(endX,0,z+.015),v(startX,0,z+.015)],side?'#97a1a16a':'#c1a07b6a');
  }
 }
 // Exact aperture: decorative post strips sit outside its two boundaries.
 box(sceneFaces,-half,0,z0,half*2,WALL_H,near-z0,'lacquer');
 box(sceneFaces,-half,0,far,half*2,WALL_H,z1-far,'lacquer');
 const cap=.13,j=.13;
 box(sceneFaces,-half-.089,0,near-j,half*2+.178,WALL_H+.03,j,'timber');
 box(sceneFaces,-half-.089,0,far,half*2+.178,WALL_H+.03,j,'timber');
 box(sceneFaces,-half-.09,WALL_H-.115,near-j,half*2+.180,cap,far-near+j*2,'brass');
 add(floorFaces,[v(-.38,.018,near),v(.38,.018,near),v(.38,.018,far),v(-.38,.018,far)],'#a98465','#d1a579',1);
 for(const u of [-.26,.26])add(floorFaces,[v(u,.020,near),v(u+.032,.020,near),v(u+.032,.020,far),v(u,.020,far)],'#d1ad81');
 for(const [a,b] of [[z0,near],[far,z1]]){
  for(const x of [-half-.026,half])for(let z=a+.25;z<b-.16;z+=.54)box(sceneFaces,x,.09,z,.026,2.88,.043,'timber',false);
  for(const x of [-half-.026,half])for(const y of [.17,2.72])box(sceneFaces,x,y,a,.026,.055,b-a,'timber',false);
 }
 // Back galleries share structure; western baffled panels and eastern matte insets distinguish acoustical learning areas, not eras.
 box(sceneFaces,x0,.0,z1-.13,x1-x0,2.79,.13,'lacquer');
 for(let i=0;i<12;i++){
  const x=x0+.22+i*1.255,m=x<0?'warm':'pale';
  box(sceneFaces,x,.30,z1-.179,1.01,2.20,.04,m,false);
  for(const y of [.80,1.36,1.91])box(sceneFaces,x,y,z1-.191,1.01,.028,.01,'lacquer',false);
 }
 for(const x of [x0+.12,-5.46,-3.21,-1.05,1.15,3.38,5.65,x1-.29])box(sceneFaces,x,0,z1-.47,.146,2.94,.34,'timber');
 box(sceneFaces,x0,2.62,z1-.49,x1-x0,.10,.31,'timber');
 for(const x of [x0,x1-.095])box(sceneFaces,x,0,z0,.096,.12,z1-z0,'lacquer');
 // Two original teaching surfaces with different figure-ground treatment, no instruments or historical objects.
 const alpha='warm',beta='deep';
 box(sceneFaces,-6.66,.011,5.58,4.30,.153,2.07,alpha);
 box(sceneFaces,-6.48,.165,5.85,3.94,.10,1.49,'timber');
 box(sceneFaces,-6.52,.009,5.25,4.02,.070,.32,'brass');
 box(sceneFaces,2.24,.014,6.10,4.60,.151,1.79,beta);
 box(sceneFaces,2.38,.164,6.38,4.31,.098,1.34,'lacquer');
 box(sceneFaces,2.38,.013,5.77,4.31,.074,.32,'pale');
 for(const x of [-5.96,-4.63,-3.30]){
  box(sceneFaces,x,.266,6.40,.62,.19,.74,'brass');
  box(sceneFaces,x+.055,.454,6.47,.51,.037,.57,'warm');
 }
 for(const x of [3.20,5.19]){
  box(sceneFaces,x,.265,6.54,.78,.44,.55,'deep');
  box(sceneFaces,x-.069,.705,6.48,.92,.054,.66,'pale');
  box(sceneFaces,x+.244,.759,6.64,.33,.08,.30,'lacquer');
 }
 box(sceneFaces,3.97,.27,7.31,1.15,.08,.11,'brass');
 for(const [x,z,m] of [[-6.92,7.78,'timber'],[-2.03,7.78,'timber'],[2.03,8.08,'lacquer'],[7.04,8.08,'lacquer']]){
  box(sceneFaces,x-.055,0,z,.112,2.09,.135,m);
  box(sceneFaces,x-.095,0,z-.041,.192,.055,.215,m);
  box(sceneFaces,x-.135,1.58,z-.086,.276,.328,.318,m==='timber'?'warm':'pale');
 }
 // Soft outer pigment and shallow contact band share the projected floor plane.
 for(const [x0,x1,z0,z1] of [[-6.66,-2.31,5.54,7.66],[2.24,6.89,6.08,7.88],[-.22,.22,FLOOR.z0,DIVIDER.near],[-.22,.22,DIVIDER.far,FLOOR.z1]]){
  add(contacts,[v(x0-.18,.016,z0-.25),v(x1+.28,.016,z0-.30),v(x1+.20,.016,z1+.17),v(x0-.12,.016,z1+.19)],'#2e282d39');
  add(contacts,[v(x0-.074,.021,z0-.112),v(x1+.115,.021,z0-.16),v(x1+.10,.021,z1+.066),v(x0-.055,.021,z1+.072)],'#27242b5c');
 }
 // World-aligned light pools are static pigments, not fake sound/beat displays.
 for(const [x,z,c] of [[-4.60,6.25,'#e8b47535'],[-4.56,5.52,'#cda87027'],[4.45,6.82,'#c1d5cd25'],[4.44,5.94,'#bed6d521']]){
  add(accents,[v(x-1.64,.012,z-.59),v(x+1.64,.012,z-.59),v(x+1.07,.012,z+.68),v(x-1.07,.012,z+.68)],c);
 }
}
craft();

function cut(points){
 let old=points.at(-1),list=[];
 for(const p of points){
  const a=old[2]>=EPS,b=p[2]>=EPS;
  if(a!==b)list.push(mix(old,p,(EPS-old[2])/(p[2]-old[2])));
  if(b)list.push(p);
  old=p;
 }
 return list;
}
function face(camera,f,w,h){
 if(f.normal&&dot(sub(camera.eye,f.verts[0]),f.normal)<=.001)return null;
 const n=cut(f.verts.map(camera.view));if(n.length<3)return null;
 const p=n.map(camera.screen);
 if(p.every(a=>a[0]<-2)||p.every(a=>a[0]>w+2)||p.every(a=>a[1]<-2)||p.every(a=>a[1]>h+2))return null;
 return [p,n.reduce((s,q)=>s+q[2],0)/n.length,f];
}
function path(c,a,fill,stroke=null,width=1){
 c.beginPath();a.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function renderFaces(c,camera,faces,w,h,sort=true){
 const a=faces.map(f=>face(camera,f,w,h)).filter(Boolean);
 if(sort)a.sort((u,v)=>v[1]-u[1]);
 for(const [q,_,p] of a)path(c,q,p.color,p.edge,p.thickness);
}
function round(c,x,y,w,h,r,fill,stroke=null,width=1){
 const R=Math.min(w/2,h/2,r);
 c.beginPath();c.moveTo(x+R,y);c.arcTo(x+w,y,x+w,y+h,R);c.arcTo(x+w,y+h,x,y+h,R);
 c.arcTo(x,y+h,x,y,R);c.arcTo(x,y,x+w,y,R);c.closePath();
 c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function words(c,s,x,y,color,size,weight=730,max){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;
 if(max)c.fillText(s,x,y,max);else c.fillText(s,x,y);
}
function oval(camera,[x,_,z],r){
 const pp=cut(Array.from({length:25},(_,i)=>camera.view([x+r*Math.cos(i*Math.PI/12),.024,z+r*Math.sin(i*Math.PI/12)])));
 return pp.map(camera.screen);
}
function top(c,g,w,h){
 const zone=MARKS[g.state.current].area;
 const barH=w<418?33:38;
 c.fillStyle='#242c36d9';c.fillRect(0,0,w,barH);
 const title=zone==='gagaku'?'雅乐 · 唐乐管絃三管':zone==='noh'?'能乐囃子 · 局部拍点':zone==='threshold'?'中隔木门 · 共用门洞':'传习廊 · 两座工作台';
 words(c,title,w/2,barH/2,'#fae1bf',w<418?11:14,760,w*.92);
}
function room(c,g,w,h){
 const cc=g.camera;
 const sky=c.createLinearGradient(0,0,0,h);
 sky.addColorStop(0,'#2e353e');sky.addColorStop(.48,'#5c5c59');sky.addColorStop(1,'#283640');c.fillStyle=sky;c.fillRect(0,0,w,h);
 renderFaces(c,cc,floorFaces,w,h,false);renderFaces(c,cc,accents,w,h,false);renderFaces(c,cc,contacts,w,h,false);
 for(const t of g.targets){
  const a=oval(cc,t.ground,.26);
  if(a.length>=3)path(c,a,t.active?'#455762':'#50494a',''+(t.active?'#cde9da':'#e6c7a0'),1.28);
  if(t.reachable){const b=oval(cc,t.ground,.35);if(b.length>=3)path(c,b,null,'#f3d5a9',1.15);}
 }
 renderFaces(c,cc,sceneFaces,w,h);
 // Placards remain legible without painting behind the wall: projector already checked their planar sight line.
 for(const t of g.targets){
  if(g.state.moving&&!t.active)continue;
  const {x,y,active,raw,edge,reachable}=t,fg=active?'#263137':'#f7e8d5',p=active?'#c8e5da':reachable?'#4a535e':'#404d58';
  if(edge&&raw)path(c,[[x,y],[clamp(raw[0],20,w-20),clamp(raw[1],39,h-42)]],null,'#dfc29da6',.78);
  round(c,x-20+2,y-17+3,40,34,6,'#2b2934','#8b7566');
  round(c,x-20,y-17,40,34,6,p,active?'#e5f8ed':reachable?'#f1d0a4':'#b6aba3',active?1.8:1.16);
  words(c,t.number+(edge&&!active?(raw&&raw[0]<x?' ‹':' ›'):''),x,y-5.3,fg,w<418?10.7:12,820);
  words(c,t.label,x,y+6.8,fg,w<418?9.1:10.7,740);
 }
 top(c,g,w,h);
 const footer=c.createLinearGradient(0,h*.845,0,h);footer.addColorStop(0,'#26303a02');footer.addColorStop(1,'#252d38ec');
 c.fillStyle=footer;c.fillRect(0,h*.845,w,h*.155);
 words(c,g.state.moving?'正在沿木廊移动':'木门连接两座台 · 到站才可试听',w*.5,h*.963,'#ead8c0',w<418?10.4:12.2,750,w*.94);
}
const contains=(t,x,y)=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom;
export function mountTransmission(canvas,{onPick=()=>{},onStep=()=>{}}={}){
 let c;try{c=canvas.getContext('2d',{alpha:false});}catch{/* native route is independent */}
 if(!c){canvas.dataset.renderer='unavailable';return null;}
 canvas.dataset.renderer='perspective';
 const doc=canvas.ownerDocument,win=doc.defaultView;let view={},key=null,press=null,suspended=false,disposed=false;
 const reset=()=>{press=null;};
 const running=()=>!disposed&&!suspended&&canvas.isConnected&&!doc.hidden&&!canvas.hidden;
 const onScreen=r=>r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<win.innerWidth&&r.top<win.innerHeight;
 function render(next=view){
  view=next;if(!running())return;
  const r=canvas.getBoundingClientRect();if(!onScreen(r))return;
  const {width:w,height:h}=r;
  const g=projectTransmissionControls(w,h,view),d=Math.min(1.65,win.devicePixelRatio||1,Math.sqrt(920000/(w*h))),a=Math.round(w*d),b=Math.round(h*d);
  const uid=JSON.stringify([w,h,a,b,g.state]);if(uid===key)return;key=uid;
  if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b;
  c.setTransform(a/w,0,0,b/h,0,0);room(c,g,w,h);
 }
 function find(e){
  if(!running()||!e.isTrusted||view.moving||e.clientX<0||e.clientY<0||e.clientX>=win.innerWidth||e.clientY>=win.innerHeight)return null;
  const r=canvas.getBoundingClientRect();if(!onScreen(r))return null;
  return projectTransmissionControls(r.width,r.height,view).targets.find(t=>t.reachable&&contains(t,e.clientX-r.left,e.clientY-r.top))??null;
 }
 const far=e=>Math.hypot(e.clientX-press.x,e.clientY-press.y)>10;
 const down=e=>{reset();if(!e.isTrusted||e.isPrimary===false||e.button!==0)return;const target=find(e);if(target)press={id:e.pointerId,mark:target.id,x:e.clientX,y:e.clientY};};
 const move=e=>{if(press?.id===e.pointerId&&far(e))reset();};
 const up=e=>{if(press?.id!==e.pointerId)return;const old=press.mark,f=far(e)?null:find(e);reset();if(f?.id===old)onPick({kind:'waypoint',id:old});};
 const arrow=e=>{
  if(!running()||!onScreen(canvas.getBoundingClientRect())||!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||view.moving||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();const d=e.key==='ArrowLeft'?-1:1,at=ROUTE.indexOf(read(view).current);
  if(read(view).reachable.includes(ROUTE[at+d]))onStep(d);
 };
 const events=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',reset],['pointerleave',reset],['keydown',arrow]];
 for(const [n,fn] of events)canvas.addEventListener(n,fn);
 const resize=()=>render(),ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(resize):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',resize);
 return {render,suspend(){suspended=true;reset();},resume(){suspended=false;render();},dispose(){
  disposed=true;reset();ro?.disconnect();if(!ro)win.removeEventListener('resize',resize);
  for(const [n,fn] of events)canvas.removeEventListener(n,fn);
 }};
}
