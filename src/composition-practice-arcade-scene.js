// Original walkable perspective gallery. All world addresses, walking poses,
// allowed spokes and door readiness are provided by the corridor model.
const TAU=2*Math.PI;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const under=(a,b)=>a?.z-b?.z;
const cardinals={north:'↑',east:'→',south:'↓',west:'←'};
const directionOrder=['west','north','east','south'];
const names={entry:'回入口',concourse:'去中庭',row:'音列镜廊',phase:'双轨移相',spectrum:'频谱织音',curriculum:'课程证据'};
const doors={
  row:{base:'#56647e',face:'#8898b1',light:'#e1edf7',ink:'#2a3245',glow:'#aabde360'},
  phase:{base:'#655a58',face:'#af865f',light:'#f4d8a1',ink:'#393449',glow:'#d6ad7965'},
  spectrum:{base:'#405d65',face:'#80a8a4',light:'#c8efdf',ink:'#2b434e',glow:'#8fcebf62'},
  curriculum:{base:'#685245',face:'#be986c',light:'#f4dfb6',ink:'#4a3742',glow:'#ead29c60'},
};

function vectorCamera(w,h,position){
  // A small damped geometric follow remains a pure function of the real pose;
  // no separate camera animation or a world target based on selection.
  const ox=(position?.x??0)*.105,oz=14.8+(position?.z??5.65)*.072,oy=9.8;
  const lookZ=2.75+(position?.z??5.65)*.069;
  const d=oz-lookZ,k=Math.hypot(oy,d),up=d/k,slope=oy/k;
  const fx=Math.min(w*.91,h*1.06),fy=Math.min(w*1.49,h*1.12);
  return (x,y,z)=>{
    const dy=y-oy,dz=z-oz,depth=-dy*slope-dz*up;
    const pad=Math.max(2,depth);
    return {x:w*.5+(x-ox)*fx/pad,y:h*.396-(dy*up-dz*slope)*fy/pad,depth};
  };
}

export function projectCompositionPracticeArcade(w,h,map,view={}) {
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||!map?.floor||!Array.isArray(map.doors)||!Array.isArray(map.edges))return null;
  const camera=vectorCamera(w,h,view.position),minY=h-87,targets=[];
  const available=view.moving?[]:[...(view.moves??[])].filter(m=>cardinals[m.direction]&&names[m.id]);
  available.sort((a,b)=>directionOrder.indexOf(a.direction)-directionOrder.indexOf(b.direction));
  const count=available.length,gap=6,pad=9;
  const btnWidth=count?Math.min(102,(w-2*pad-(count-1)*gap)/count):0;
  if(btnWidth>=44){
    const first=(w-(btnWidth*count+gap*(count-1)))/2;
    available.forEach((m,i)=>{
      const left=first+i*(btnWidth+gap);
      targets.push({kind:'move',value:m.id,direction:m.direction,label:m.label,x:left+btnWidth/2,y:minY+25,
        left,right:left+btnWidth,top:minY,bottom:minY+50,w:btnWidth,h:50});
    });
  }
  const active=view.moving?null:map.doors.find(d=>d.id===view.door?.id&&view.id===d.id);
  if(active&&doors[active.id]&&w>=60&&h>=245){
    const point=camera(active.position.x,1.22,active.position.z);
    const dw=Math.min(95,Math.max(50,w*.187));
    const cx=clamp(point.x,dw/2+7,w-dw/2-7),cy=clamp(point.y,79,h-133);
    targets.push({kind:'door',value:active.id,label:active.label,x:cx,y:cy,left:cx-dw/2,right:cx+dw/2,
      top:cy-25,bottom:cy+25,w:dw,h:50});
  }
  return {w,h,map,camera,targets,compact:w<470,stageEnd:h-114};
}

export function hitCompositionPracticeArcade(p,x,y) {
  if(!p||!Number.isFinite(x)||!Number.isFinite(y))return null;
  return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)||null;
}

function rect(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h);}
function path(c,points){
  c.beginPath();
  points.forEach((v,i)=>{const x=v.x??v[0],y=v.y??v[1];if(i)c.lineTo(x,y);else c.moveTo(x,y);});
}
function polygon(c,points,fill,edge,width=1) {
  path(c,points);c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function line(c,points,color,width=1,dash=[]) {
  c.setLineDash(dash);path(c,points);c.strokeStyle=color;c.lineWidth=width;c.stroke();if(dash.length)c.setLineDash([]);
}
function ellipse(c,x,y,rx,ry,fill,edge,w=1) {
  if(rx<=0||ry<=0)return;
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
  if(fill){c.fillStyle=fill;c.fill();}
  if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke();}
}
function text(c,words,x,y,color='#f6e8da',size=12,weight=680,align='center'){
  c.fillStyle=color;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(words,x,y);
}
function shade(c,x,y,xx,yy,stops){
  const g=c.createLinearGradient(x,y,xx,yy);stops.forEach(([at,v])=>g.addColorStop(at,v));return g;
}
function halo(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#ffffff00');
  rect(c,g,x-r,y-r,r*2,r*2);
}
function surface(c,P,points,paint,edge,w){polygon(c,points.map(a=>P(...a)),paint,edge,w);}
function box(c,P,x0,x1,y0,y1,z0,z1,[top,side,front],edge) {
  surface(c,P,[[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]],side,edge);
  surface(c,P,[[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]],side,edge);
  surface(c,P,[[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],front,edge);
  surface(c,P,[[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],top,edge);
}
function ground(c,p,map) {
  const {w,h,camera:P}=p;
  const f=map.floor,x0=f.minX,x1=f.maxX,z0=f.minZ,z1=f.maxZ;
  rect(c,shade(c,0,0,w,h,[[0,'#232c3c'],[.42,'#536172'],[.78,'#36465a'],[1,'#253244']]),0,0,w,h);
  halo(c,w*.30,h*.24,Math.min(143,w*.37),'#d4b79237');
  halo(c,w*.70,h*.40,Math.min(139,w*.36),'#a4d4cb36');
  const backTop=P(0,3.6,z0);
  const stone=shade(c,0,backTop.y,w,backTop.y+h*.29,[[0,'#394959'],[.56,'#5a6372'],[1,'#33485c']]);
  surface(c,P,[[x0,0,z0],[x1,0,z0],[x1,3.35,z0],[x0,3.35,z0]],stone,'#87939c',1.15);
  for(const s of [-1,1]){
    const x=s<0?x0:x1;
    surface(c,P,[[x,0,z0],[x,0,z1],[x,.48,z1],[x,3.35,z0]],s<0?'#384659':'#344c5a','#798b95');
  }
  const front=P(0,0,z1);
  surface(c,P,[[x0,-.15,z1],[x1,-.15,z1],[x1,0,z1],[x0,0,z1]],'#303945','#a4a4a8');
  surface(c,P,[[x0,0,z0],[x1,0,z0],[x1,0,z1],[x0,0,z1]],
    shade(c,0,backTop.y,0,front.y,[[0,'#5a5b6a'],[.56,'#424c60'],[1,'#5e5a65']]),'#c0a78c',1.2);
  for(let i=1;i<12;i++){
    const z=z0+(z1-z0)*i/12;
    line(c,[P(x0,.003,z),P(x1,.003,z)],'#abb1bf50');
  }
  for(let i=1;i<10;i++){
    const x=x0+(x1-x0)*i/10;
    line(c,[P(x,.003,z0),P(x,.003,z1)],'#abb1bf50');
  }
  for(let i=0;i<7;i++){
    const x=x0+(x1-x0)*(i+.45)/7;
    box(c,P,x-.055,x+.055,.03,3.22,z0+.015,z0+.105,['#c3b6a2','#687783','#82919a']);
    const q=P(x,2.67,z0+.118);
    if(q.x>0&&q.x<w)ellipse(c,q.x,q.y,2.2,3.1,'#e9d5ad');
  }
  for(const y of [.37,2.86,3.25])line(c,[P(x0,y,z0+.05),P(x1,y,z0+.05)],'#c4ad9890',1.2);
  for(const s of [-1,1]){
    for(const z of [-2.6,1.88,4.8]){
      const x=s*5.47,hc=z>2?.75:1.45;
      box(c,P,x-.115,x+.115,0,hc,z-.135,z+.135,['#b4a696','#4c5b68','#777a82'],'#393c48');
      const q=P(x,hc+.06,z);
      if(q.x>5&&q.x<w-5){halo(c,q.x,q.y,p.compact?13:18,'#e9cb9870');ellipse(c,q.x,q.y,2.5,2.8,'#f2dfb6');}
    }
  }
}
function routeInlay(c,p,map,view){
  const P=p.camera;
  const moving=view.moving;
  for(const e of map.edges){
    const relevant=!!moving&&((e.from===moving.from&&e.to===moving.to)||(e.to===moving.from&&e.from===moving.to));
    const track=e.path.map(q=>P(q.x,.012,q.z));
    line(c,track,relevant?'#a8dbcfab':'#242e458c',relevant?7:5.3);
    line(c,track,relevant?'#dbf2cb':'#b9ae98',relevant?2.4:1.22,relevant?[]:[5,4]);
  }
  for(const point of map.waypoints??[]){
    const q=P(point.position.x,.014,point.position.z),seen=point.id===view.id&&!moving;
    ellipse(c,q.x,q.y,seen?7:4.8,seen?4.2:2.75,seen?'#d3ead6':'#d1bd97',seen?'#324f59':'#435361',1.25);
  }
}
function stillDoor(c,p,d,enabled){
  const {id,position:{x,z}}=d,P=p.camera,m=doors[id];
  if(!m)return;
  // The trim stays inside the exact model portal footprint; these world
  // faces are signs, not route extenders or legal controls.
  const zf=z+.14,zr=z-.14,y=2.72,reach=.93,cutaway=id==='curriculum';
  const near=P(x,.035,zf),light=P(x,2.25,zf),a=P(x-reach,1.43,zf),b=P(x+reach,1.43,zf);
  const center=P(x,1.49,zf),doorWide=Math.max(15,b.x-a.x),g=Math.min(p.compact?28:47,doorWide*.70);
  ellipse(c,near.x,near.y,doorWide*.55,Math.max(2.3,doorWide*.15),'#2633469c');
  halo(c,light.x,light.y,g,enabled?m.light+'90':m.glow);
  box(c,P,x-reach,x-reach+.19,0,2.34,zr,zf,[m.light,m.base,m.face],'#38404c');
  box(c,P,x+reach-.19,x+reach,0,2.34,zr,zf,[m.light,m.base,m.face],'#38404c');
  surface(c,P,[[x-.84,.16,zf],[x+.84,.16,zf],[x+.84,2.17,zf],[x+.57,2.46,zf],[x-.57,2.46,zf],[x-.84,2.17,zf]],
    cutaway?'#d4b58f20':shade(c,center.x,center.y-20,center.x,center.y+20,[[0,m.face],[.63,m.base],[1,'#313b4c']]),m.light,enabled?1.85:1.15);
  surface(c,P,[[x-.93,cutaway?2.57:2.25,zf],[x+.93,cutaway?2.57:2.25,zf],[x+.57,y,zf],[x-.57,y,zf]],cutaway?m.face+'44':m.base,m.light,enabled?1.7:1);
  if(!cutaway)surface(c,P,[[x-.72,2.20,zf+.003],[x+.72,2.20,zf+.003],[x+.64,2.13,zf+.003],[x-.64,2.13,zf+.003]],m.light);
  // Each portal's relief depicts a real concept in the linked room.
  const at=(a,b)=>P(x+a,b,zf+.008);
  if(id==='row'){
    const q=[at(0,1.93),at(.54,1.28),at(0,.67),at(-.54,1.28)];
    polygon(c,q,m.light,m.ink,1.05);
    polygon(c,[q[0],q[1],q[2],at(.15,1.30)],'#8ca5c9',m.face);
    line(c,[at(-.24,1.54),at(.20,1.10)],'#f6fbff',1.2);
  }else if(id==='phase'){
    for(const [dx,col] of [[-.32,'#f4c58a'],[.30,'#9ed8ca']]){
      const o=at(dx,1.32),e=at(dx+.27,1.32),v=at(dx,1.72);
      ellipse(c,o.x,o.y,Math.abs(e.x-o.x),Math.abs(v.y-o.y),m.ink,col,1.55);
      const side=at(dx+.12,1.49);line(c,[o,side],col,1.1);
    }
  }else if(id==='spectrum'){
    for(const [i,offset] of [-.43,-.14,.14,.43].entries()){
      const q=at(offset,.86),r=at(offset,1.25+i*.18);
      line(c,[q,r],i%2?'#ead4ee':'#b8e6db',1.92);
      ellipse(c,r.x,r.y,1.8,1.8,m.light);
    }
  }else{
    // The nearest frame is a glazed cutaway. Its small book relief is on
    // the right jamb so it can't screen the walker at the entrance.
    polygon(c,[at(.42,1.66),at(.61,1.53),at(.61,1.10),at(.42,1.23)],m.light,m.ink,1);
    polygon(c,[at(.61,1.53),at(.80,1.66),at(.80,1.23),at(.61,1.10)],'#ecd0a4',m.ink,1);
    for(const yl of [1.30,1.43])line(c,[at(.65,yl),at(.76,yl+.065)],'#72616c',.85);
  }
  const label=at(cutaway?.53:0,cutaway?2.72:2.56);
  const labelW=p.compact?43:57;
  if(cutaway)rect(c,'#4d3d3dee',label.x-labelW/2,label.y-7,labelW,14);
  text(c,names[id],label.x,label.y,m.light,p.compact?9.4:11.7,760);
}
function plinth(c,p,o){
  const {minX:x0,maxX:x1,minZ:z0,maxZ:z1,height:h,id}=o,P=p.camera;
  const near=P((x0+x1)/2,h,z1+.03),top=P((x0+x1)/2,h,(z0+z1)/2);
  box(c,P,x0,x1,0,h,z0,z1,['#9d938c','#4f6071','#5d6571'],'#b0a5a3');
  const silver=id.startsWith('west'),teal=id.startsWith('east');
  if(id.startsWith('central')){
    surface(c,P,[[x0+.17,h+.012,z0+.12],[x1-.14,h+.012,z0+.12],[x1-.14,h+.012,z1-.12],[x0+.17,h+.012,z1-.12]],'#d7d0ad','#554d56');
    line(c,[P(x0+.20,h+.017,z1-.32),P(x0+.38,h+.017,z0+.28),P(x1-.40,h+.017,z0+.31),P(x1-.24,h+.017,z1-.25)],
      '#657d80',1.1);
    ellipse(c,top.x,top.y,2.4,1.65,'#e7dfb4');
  }else{
    const x=(x0+x1)/2,z=(z0+z1)/2,col=silver?'#d9dfe8':teal?'#bce5dc':'#f2ca99';
    const r=silver?0:1;
    for(let i=0;i<3;i++){
      const dx=(i-1)*.25;
      surface(c,P,[[x+dx-.08,h+.01,z-.22],[x+dx+.10,h+.01,z-.22],[x+dx+.10,h+.01,z+.21],[x+dx-.08,h+.01,z+.21]],col,'#606874',.6);
      if(r)line(c,[P(x+dx-.02,h+.018,z-.18),P(x+dx-.02,h+.018,z+.16)],'#808788',.7);
    }
  }
  line(c,[{x:near.x-9,y:near.y+3},{x:near.x+9,y:near.y+3}],'#d1c3a7',1.05);
}
function walker(c,p,view){
  if(!view.position)return;
  const P=p.camera,{x,z}=view.position,ux=view.facing?.x??0,uz=view.facing?.z??-1;
  const q=P(x,.025,z),head=P(x,1.04,z),coat=P(x,.59,z),b=P(x+uz*.20,.58,z-ux*.20);
  const stem=Math.max(4,Math.abs(coat.x-b.x));
  const stride=view.moving&&!view.reducedMotion?Math.sin(view.moving.distance*9)*.095:0;
  ellipse(c,q.x+1.5,q.y,stem+4,Math.max(3,stem*.55),'#263543bc');
  const foot=(side)=>{
    const weight=side*stride;
    const low=P(x+side*uz*.10+ux*weight,.03,z-side*ux*.10+uz*weight);
    const hip=P(x+side*uz*.078,.50,z-side*ux*.078);
    line(c,[hip,low],'#1d2f41',2.6);
    line(c,[low,P(x+side*uz*.10+ux*(weight+.105),.018,z-side*ux*.10+uz*(weight+.105))],'#e0c5a3',1.45);
  };
  foot(-1);foot(1);
  const far=P(x+uz*.18,.74,z-ux*.18),near=P(x-uz*.18,.74,z+ux*.18);
  polygon(c,[far,near,{x:coat.x+stem*.75,y:coat.y+2},{x:coat.x-stem*.75,y:coat.y+2}], '#abc9bb','#2d5260',1.25);
  line(c,[P(x,.60,z),P(x+ux*.14,.70,z+uz*.14)],'#ecdeac',1.3);
  ellipse(c,head.x,head.y,stem*.72,stem*.98,'#e3ba9b','#4e4352',1.15);
  const crown=P(x,.965,z),mark=P(x+ux*.18,1.05,z+uz*.18);
  line(c,[crown,mark],'#f0deab',1.2);
  ellipse(c,mark.x,mark.y,1.8,1.8,'#fff2c7');
}
function canvasTargets(c,p,view){
  const {w,h}=p;
  const t=h-99;
  polygon(c,[[10,t-19],[w-10,t-19],[w-3,t+5],[3,t+5]],'#41505f','#9ba4a3',1.25);
  rect(c,'#28394d',4,t+5,w-8,94);
  if(view.moving)text(c,'正在走这段路 · 到站后再选择',w/2,t-6,'#f3debb',12.2,745);
  else text(c,'路线牌 · 只走一段',w/2,t-6,'#f3debb',12,745);
  for(const target of p.targets){
    const {left:l,right:r,top,bottom:b,x,y,value}=target;
    if(target.kind==='move'){
      const m=doors[value],edge=m?.light??'#c8decc';
      polygon(c,[[l+4,top],[r-4,top],[r,b-6],[r-4,b],[l+4,b],[l,b-6]],m?.base??'#3c5662',edge,1.35);
      text(c,cardinals[target.direction],x,top+16,edge,18,765);
      text(c,names[value],x,top+34,edge,Math.min(12.2,target.w*.229),775);
    }else{
      const m=doors[value];
      polygon(c,[[l+4,top],[r-4,top],[r,top+5],[r,b-5],[r-4,b],[l+4,b],[l,b-5],[l,top+5]],
        m.light,m.ink,1.6);
      text(c,'门前',x,y-6,m.ink,12,790);
      text(c,'选进入',x,y+9,m.ink,11,760);
    }
  }
  text(c,view.moving?'行走时不会打开门':view.door?'已到门前 · 进入仍需确认':'门旁的标志只是地标',
    w/2,h-17,'#dbdfdf',11,650);
}
export function drawCompositionPracticeArcade(c,p,map,view={}){
  if(!c||!p||!map?.floor)return;
  const {w,h}=p;
  ground(c,p,map);
  routeInlay(c,p,map,view);
  const volumes=[
    ...map.doors.map(o=>({kind:'door',z:o.position.z,entry:o})),
    ...(map.obstacles??[]).filter(o=>o.kind==='plinth').map(o=>({kind:'plinth',z:(o.minZ+o.maxZ)/2,entry:o})),
    ...(view.position?[{kind:'walker',z:view.position.z}]:[]),
  ].sort(under);
  for(const v of volumes){
    if(v.kind==='door')stillDoor(c,p,v.entry,view.door?.id===v.entry.id&&!view.moving);
    else if(v.kind==='plinth')plinth(c,p,v.entry);
    else walker(c,p,view);
  }
  const band=shade(c,0,0,0,41,[[0,'#243041f8'],[1,'#26324400']]);
  rect(c,band,0,0,w,41);
  text(c,'作曲中庭 / 北向鸟瞰',w/2,18,'#f2d9b4',13,785);
  canvasTargets(c,p,view);
}
