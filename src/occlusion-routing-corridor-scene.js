const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
const tag=t=>t.id.toUpperCase();
const pos=(p,y=0)=>[p.x,y,p.z];
const midway=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
export function projectOcclusionCorridor(width,height,study,view={}){
 const w=Number(width),h=Number(height),source=study?.source,a=study?.wall?.a,b=study?.wall?.b;
 const stations=Array.isArray(study?.stations)?study.stations:[];
 const usable=[source,a,b,...stations].every(point)&&stations.length===3&&stations.every(t=>['a','b','c'].includes(t.id))&&new Set(stations.map(t=>t.id)).size===3&&Math.hypot(b.x-a.x,b.z-a.z)>.001;
 if(!usable||!Number.isFinite(w)||!Number.isFinite(h)||w<224||h<308)return {available:false,width:w,height:h,targets:[]};
 const high=(view.viewpoint??view.view)==='plan',yaw=high?.18:-.54,co=Math.cos(yaw),si=Math.sin(yaw),scale=Math.min(w/(high?18.7:19.5),h/13,(h-144)/(high?13.8:10.6));
 const index=id=>stations.find(p=>p.id===id),station=index(view.station)??null,destination=index(view.destination)??null;
 function P(x,y,z){
  const u=x*co-z*si,d=x*si+z*co,q=clamp(1.03-.039*d-.027*y,.62,1.48);
  return [w*.5+u*scale/q,h*.435+(d*(high?.84:.54)-y*(high?.55:.88))*scale/q,q];
 }
 const targets=stations.map((t,i)=>({kind:'station',value:t.id,label:t.label,tag:tag(t),x:w*(.174+.326*i)-31,y:h-66,w:62,h:46,anchor:P(...pos(t,.38))}));
 return {available:true,width:w,height:h,high,P,source,wall:{a,b},station,destination,stations,targets};
}
export function hitOcclusionCorridor(shape,x,y){
 if(!shape?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const found=shape.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
 return found?{kind:found.kind,value:found.value}:null;
}
function poly(c,ps,fill,border,width=1){
 c.beginPath();c.moveTo(...ps[0].slice(0,2));for(const p of ps.slice(1))c.lineTo(...p.slice(0,2));c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(border){c.strokeStyle=border;c.lineWidth=width;c.stroke();}
}
function line(c,ps,color,width=1,dash=[]){
 c.beginPath();c.moveTo(...ps[0].slice(0,2));for(const p of ps.slice(1))c.lineTo(...p.slice(0,2));
 c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
}
function text(c,label,x,y,tone='#e4eee8',font='600 12px system-ui',align='center'){
 c.textAlign=align;c.textBaseline='middle';c.font=font;c.fillStyle=tone;c.fillText(label,x,y);
}
function dot(c,p,r,tone){c.beginPath();c.arc(p[0],p[1],r,0,Math.PI*2);c.fillStyle=tone;c.fill();}
function disk(c,P,p,r,y,fill,border,width=1){
 const ps=Array.from({length:24},(_,i)=>{const t=2*Math.PI*i/24;return P(p.x+Math.cos(t)*r,y,p.z+Math.sin(t)*r);});
 poly(c,ps,fill,border,width);
}
function block(c,P,x,y,z,w,h,d,palette){
 const v=[P(x,y,z),P(x+w,y,z),P(x+w,y,z+d),P(x,y,z+d),P(x,y+h,z),P(x+w,y+h,z),P(x+w,y+h,z+d),P(x,y+h,z+d)];
 const faces=[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]].map((k,i)=>({p:k.map(j=>v[j]),tone:palette[i]}));
 faces.sort((a,b)=>b.p.reduce((t,p)=>t+p[2],0)-a.p.reduce((t,p)=>t+p[2],0));
 for(const face of faces)poly(c,face.p,face.tone,'#12212a',.9);
}
function floor(c,s){
 const {P,width:w,height:h}=s;
 const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#263d4d');bg.addColorStop(.51,'#142730');bg.addColorStop(1,'#11212a');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const sheen=c.createLinearGradient(0,h*.14,0,h*.79);sheen.addColorStop(0,'#314a56');sheen.addColorStop(1,'#1d3037');
 const x0=-8.1,x1=8.1,z0=-8.1,z1=8.1;
 poly(c,[P(x0,0,z0),P(x1,0,z0),P(x1,0,z1),P(x0,0,z1)],sheen,'#6c8b92',1.15);
 for(let x=-8;x<=8;x+=1)line(c,[P(x,.006,z0),P(x,.006,z1)],x%4===0?'#57707b':'#3a535c',x%4===0?1.1:.62);
 for(let z=-8;z<=8;z+=1)line(c,[P(x0,.006,z),P(x1,.006,z)],z%4===0?'#57707b':'#3a535c',z%4===0?1.1:.62);
 for(const [x,z] of [[-8,-8],[8,-8],[-8,8],[8,8]]){
  block(c,P,x-.18,0,z-.18,.36,.35,.36,['#4b6875','#344f5f','#6f8891','#2c4652','#7c9a9a']);
  const lamp=P(x,.39,z);dot(c,lamp,2.15,'#b4dece');
 }
 if(s.station){
  const ray=[P(...pos(s.source,.035)),P(...pos(s.station,.035))];
  line(c,ray,'#132831',3.5);line(c,ray,'#e1ebbb',1.8,[4,4]);
 }
}
function screen(c,s){
 const {a,b}=s.wall,{P}=s,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),nx=-dz/len*.10,nz=dx/len*.10;
 const Q=(p,t,y)=>P(p.x+nx*t,y,p.z+nz*t);
 poly(c,[Q(a,-1.55,.02),Q(b,-1.55,.02),Q(b,1.55,.02),Q(a,1.55,.02)],'#111d26','#4e6870');
 const fs=[[-1,'#405765'],[1,'#5c7582']].map(([side,tone])=>({side,tone,p:[Q(a,side,.04),Q(b,side,.04),Q(b,side,2.02),Q(a,side,2.02)]}));
 fs.sort((u,v)=>v.p.reduce((t,p)=>t+p[2],0)-u.p.reduce((t,p)=>t+p[2],0));
 for(const f of fs)poly(c,f.p,f.tone,'#232e39');
 const side=fs.at(-1).side;
 poly(c,[Q(a,-1,2.02),Q(b,-1,2.02),Q(b,1,2.02),Q(a,1,2.02)],'#899ca0','#253b49');
 for(const u of [0,.333,.667,1]){const p={x:a.x+u*dx,z:a.z+u*dz};line(c,[Q(p,side,.12),Q(p,side,1.94)],u===0||u===1?'#ced3bc':'#2c4552',u===0||u===1?1.3:.86);}
 for(const p of [a,b]){const edge=P(...pos(p,.06));dot(c,edge,3.5,'#e9d6a4');dot(c,edge,1.35,'#4a5b5b');}
}
function emitter(c,s){
 const p=s.source,P=s.P;
 disk(c,P,p,.67,.014,'#172c34','#90ada8',1.25);disk(c,P,p,.48,.021,'#3e585e','#43676e');
 block(c,P,p.x-.29,.045,p.z-.245,.58,.91,.49,['#40545f','#243844','#4b6970','#37535d','#748480']);
 const face=[P(p.x-.20,.285,p.z+.255),P(p.x+.20,.285,p.z+.255),P(p.x+.20,.78,p.z+.255),P(p.x-.20,.78,p.z+.255)];
 poly(c,face,'#1c303a','#9eaaa2',.8);
 for(const yy of [.39,.49,.59,.69])line(c,[P(p.x-.15,yy,p.z+.261),P(p.x+.15,yy,p.z+.261)],'#78938a',.72);
 const lamp=P(p.x,.93,p.z+.045);dot(c,lamp,3.2,'#eccd97');
 const head=P(p.x,1.24,p.z);text(c,'声源',clamp(head[0],18,s.width-18),head[1]-10,'#f0d4a1','650 11px system-ui');
}
function listen(c,s,t){
 const {P}=s,here=t.id===s.station?.id,prep=t.id===s.destination?.id;
 disk(c,P,t,.84,.019,'#152931',here?'#c4ebd2':'#779a9e',here?1.8:1.15);
 disk(c,P,t,.62,.025,here?'#526d67':prep?'#395a61':'#344c56',here?'#b0d7c7':'#789798',.9);
 const d=P(...pos(t,.29));
 line(c,[P(...pos(t,.04)),d],here?'#d6efd7':'#a4c3bf',here?2:1.3);
 dot(c,d,here?7:5,here?'#c7ecd8':'#a7c8c6');dot(c,d,here?2.7:2.1,'#213b41');
 const p=P(...pos(t,.7));text(c,tag(t),clamp(p[0],12,s.width-12),p[1]-4,'#e8f0e4','700 12px system-ui');
}
function plaque(c,t,here,chosen,focus){
 const {x,y,w,h}=t;
 const fill=here?'#3c655c':chosen?'#304e56':'#233a48';
 const border=here||focus?'#d1eddb':chosen?'#abd3cd':'#79969a';
 poly(c,[[x,y+6],[x+6,y],[x+w-5,y],[x+w,y+5],[x+w,y+h-6],[x+w-6,y+h],[x+5,y+h],[x,y+h-5]],fill,border,here||focus?2:1.05);
 text(c,'听位 '+t.tag,x+w/2,y+17,'#f1f5e8','650 13px system-ui');
 text(c,here?'在此':chosen?'已选，未到站':'可选',x+w/2,y+33,here?'#effbe7':'#c0d5d4','550 9px system-ui');
 if(focus)line(c,[[x+5,y+h-4],[x+w-5,y+h-4]],'#e1f7e6',.9,[2,3]);
}
export function drawOcclusionCorridor(canvas,study,view={}){
 const w=canvas?.clientWidth??0,h=canvas?.clientHeight??0,s=projectOcclusionCorridor(w,h,study,view);
 if(!s.available)return s;
 let c;try{c=canvas.getContext('2d');}catch{return {...s,available:false,targets:[]};}
 if(!c)return {...s,available:false,targets:[]};
 const dpr=clamp(Number(globalThis.devicePixelRatio)||1,1,2),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 c.setTransform(bw/w,0,0,bh/h,0,0);c.lineCap='round';c.lineJoin='round';floor(c,s);
 const {a,b}=s.wall,P=s.P;
 const objects=[{p:P(...pos(s.source)),draw:()=>emitter(c,s)},{p:P((a.x+b.x)/2,.34,(a.z+b.z)/2),draw:()=>screen(c,s)},...s.stations.map(t=>({p:P(...pos(t)),draw:()=>listen(c,s,t)}))];
 for(const o of objects.sort((a0,b0)=>b0.p[2]-a0.p[2]))o.draw();
 const focus=view.focus??view.focusedTarget;
 text(c,s.high?'PLAN / 高处视角':'CORRIDOR / 走廊视角',12,19,'#d4e7e1','650 10px system-ui','left');
 text(c,'点线只表示当前位置到声源',12,36,'#bacfd2','550 10px system-ui','left');
 if(s.station||s.destination){
  const active=s.station&&P(...pos(s.station,.35)),next=s.destination&&P(...pos(s.destination,.35));
  if(active&&next&&s.station.id!==s.destination.id){
   const [mx,my]=midway(active,next);text(c,'预选不移动',clamp(mx,42,w-42),clamp(my+20,60,h-86),'#d3e6df','550 10px system-ui');
  }
 }
 for(const t of s.targets){
  const x=t.x+t.w/2,y=t.y,here=t.value===s.station?.id;
  const curve=[t.anchor,[t.anchor[0],Math.min(y-13,t.anchor[1]+22)],[x,y]];
  line(c,curve,here?'#bcdcc8':'#829d9e',here?1.18:.8,[2,4]);
 }
 for(const t of s.targets)plaque(c,t,t.value===s.station?.id,t.value===s.destination?.id,focus?.kind==='station'&&focus.value===t.value);
 return s;
}
