const stations=[{id:'trace',label:'谱系台',x:-3.8,z:1.85},{id:'sources',label:'原件库',x:0,z:-3.55},{id:'judgment',label:'论证席',x:3.8,z:1.85}];
const court=[{id:'supportA',name:'支持一',x:-3.9},{id:'supportB',name:'支持二',x:-1.3},{id:'objection',name:'不同意见',x:1.3},{id:'gap',name:'未厘清',x:3.9}];
const destinations={sources:['trace','judgment'],trace:['sources'],judgment:['sources']};
const legal=(value,list)=>list.includes(value)?value:null;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function cardOrder(study,order){
 const list=Array.isArray(study?.records)?study.records:[],ids=[...new Set(list.map(r=>r.id))].slice(0,6);
 const preferred=Array.isArray(order)?order:[];
 return [...new Set([...preferred.filter(id=>ids.includes(id)),...ids])].map((id,index)=>({id,tag:String(index+1).padStart(2,'0')}));
}
export function projectProvenanceArchive(width,height,study,view={}){
 const w=Number(width),h=Number(height),station=legal(view.station,Object.keys(destinations))??'sources';
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<224||h<308)return {available:false,width:w,height:h,targets:[]};
 const high=view.viewpoint==='tower',yaw=high?.21:-.15,c=Math.cos(yaw),s=Math.sin(yaw),scale=Math.min(w/13.75,h/10.7);
 function P(x,y,z){
  const u=x*c-z*s,d=x*s+z*c,q=clamp(1.04+.069*d-.029*y,.51,1.66);
  return [w*.5+u*scale/q,h*.666+(-d*(high?.65:.39)-y*(high?.76:.97))*scale/q,q];
 }
 const stationLabels=stations.map((st,i)=>({kind:'station',value:st.id,label:st.label,x:w*(.173+.327*i)-30,y:38,w:60,h:44,anchor:P(st.x,1.18,st.z),legal:destinations[station].includes(st.id)}));
 const records=cardOrder(study,view.recordOrder).map((r,i)=>{
  const col=i%3,row=Math.floor(i/3),x=w*(.19+col*.31)-26,y=h*(.408+row*.18)-22;
  return {kind:'record',value:r.id,label:r.tag,tag:r.tag,x,y,w:52,h:44,anchor:P((col-1)*2.35,2.9-row*1.02,2.8)};
 });
 const pos=stations.find(st=>st.id===station),draft=view.draft?.caseId===study?.id?view.draft:null;
 const eligible=station==='sources'||!Array.isArray(view.opened)?records:records.filter(r=>view.opened.includes(r.value));
 return {available:true,width:w,height:h,targets:[...stationLabels.filter(t=>t.legal),...eligible],P,station,stationLabels,records,pos,draft,high,
  selected:legal(view.record,records.map(t=>t.value)),destination:legal(view.destination,destinations[station])};
}
export function hitProvenanceArchive(shape,x,y){
 if(!shape?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const t=shape.targets.find(({x:a,y:b,w,h})=>x>=a&&y>=b&&x<a+w&&y<b+h);
 return t?{kind:t.kind,value:t.value}:null;
}
const middle=t=>[t.x+t.w/2,t.y+t.h/2];
function poly(c,points,fill,stroke,width=1){
 if(!points.length)return;c.beginPath();c.moveTo(...points[0].slice(0,2));
 for(const v of points.slice(1))c.lineTo(...v.slice(0,2));c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function line(c,ps,color,width=1,dash=[]){
 c.setLineDash(dash);c.beginPath();c.moveTo(...ps[0].slice(0,2));
 for(const point of ps.slice(1))c.lineTo(...point.slice(0,2));c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
}
function label(c,string,x,y,color='#f1e7d6',font='600 12px system-ui',align='center'){
 c.font=font;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(string,x,y);
}
function dot(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();}
function cuboid(c,P,x,y,z,w,h,d,colors){
 const a=P(x,y,z),b=P(x+w,y,z),e=P(x,y+h,z),f=P(x+w,y+h,z),g=P(x+w,y+h,z+d),k=P(x,y+h,z+d),j=P(x+w,y,z+d);
 poly(c,[b,j,g,f],colors[1],'#111b23');poly(c,[a,b,f,e],colors[0],'#111b23');poly(c,[e,f,g,k],colors[2],'#15232d');
}
function buildRoom(c,s){
 const {P,width:w,height:h,high}=s;
 const gloom=c.createLinearGradient(0,0,0,h);gloom.addColorStop(0,'#253846');gloom.addColorStop(.48,'#152530');gloom.addColorStop(1,'#101921');c.fillStyle=gloom;c.fillRect(0,0,w,h);
 const floor=c.createLinearGradient(0,h*.39,0,h*.92);floor.addColorStop(0,'#29414d');floor.addColorStop(1,'#26343c');
 poly(c,[P(-6.2,0,-5.5),P(6.2,0,-5.5),P(6.2,0,4.95),P(-6.2,0,4.95)],floor,'#5c777d',1.4);
 poly(c,[P(-6.2,0,4.95),P(6.2,0,4.95),P(6.2,4.48,4.95),P(-6.2,4.48,4.95)],'#273743','#455e68');
 for(let x=-5;x<=5;x+=1)line(c,[P(x,0,-5.5),P(x,0,4.95)],'#45616b',.7);
 for(let z=-5;z<=5;z+=1)line(c,[P(-6.2,0,Math.min(z,4.95)),P(6.2,0,Math.min(z,4.95))],'#45616b',.7);
 for(let x=-5.9;x<6.2;x+=1.18){
  cuboid(c,P,x,0,4.57,.1,4.48,.34,['#495b61','#26363e','#596f73']);
  line(c,[P(x+.065,3.98,4.56),P(x+.065,4.42,4.56)],'#c6a375',1.1);
 }
 for(const s2 of stations.filter(t=>t.id!=='sources')){
  const start=stations[1],mid={x:s2.x*.47,z:-1.15},selected=s.station===s2.id||s.destination===s2.id;
  line(c,[P(start.x,.04,start.z),P(mid.x,.04,mid.z),P(s2.x,.04,s2.z)],selected?'#ddbb8b':'#859899',selected?3:1.5,selected?[]:[4,5]);
 }
 for(let shelf=-1;shelf<=1;shelf++){
  const x=shelf*2.34-1.025;
  cuboid(c,P,x,.12,2.78,2.05,3.62,.45,['#344b58','#22353e','#6a7e7b']);
  for(let row=0;row<3;row++){
   const y=.36+row*1.08;
   cuboid(c,P,x+.1,y,2.65,1.84,.83,.15,['#455964','#273b4a','#667c80']);
   line(c,[P(x+.65,y+.42,2.63),P(x+1.38,y+.42,2.63)],'#9a9c86',1.3);
  }
 }
 for(const t of [...stations].sort((a,b)=>b.z-a.z)){
  const active=t.id===s.station;const gold=active?'#f1c48a':'#7e9296';
  cuboid(c,P,t.x-.83,.07,t.z-.56,1.66,.13,1.12,['#566a70','#273b45','#586c72']);
  cuboid(c,P,t.x-.63,.2,t.z-.34,1.26,.44,.67,['#4b626d','#294759','#6d8283']);
  cuboid(c,P,t.x-.76,.64,t.z-.42,1.52,.16,.82,['#75888b','#314957',active?'#c49c76':'#748988']);
  const bulb=P(t.x,.84,t.z-.45);dot(c,...bulb.slice(0,2),active?4:2.5,gold);
 }
 if(high)line(c,[P(-5.8,3.36,4.54),P(5.8,3.36,4.54)],'#77938c',.8);
}
function drawPaths(c,s){
 if(!s.draft||s.station!=='trace')return;
 const by=new Map(s.records.map(r=>[r.value,r]));
 let n=0;
 for(const r of s.records){
  const link=s.draft.links?.[r.value],to=by.get(link),x=r.x+r.w/2,y=r.y+r.h/2;
  if(to&&to!==r){
   const [xx,yy]=middle(to),bend=(n++%3-1)*13,edgeY=y+(yy>=y?21:-21),endY=yy+(yy>=y?-21:21);
   const mx=(x+xx)/2,my=(y+yy)/2+bend;
   line(c,[[x,edgeY],[x+(mx-x)*.48,my],[mx,my],[xx,endY]],'#182630',4);
   line(c,[[x,edgeY],[x+(mx-x)*.48,my],[mx,my],[xx,endY]],'#efc49a',1.55);
   const ang=Math.atan2(endY-my,xx-mx);
   poly(c,[[xx,endY],[xx-7*Math.cos(ang-.55),endY-7*Math.sin(ang-.55)],[xx-7*Math.cos(ang+.55),endY-7*Math.sin(ang+.55)]],'#efc49a');
  }else if(link==='firsthand'||link==='unresolved'){
   const dx=s.width<300?11:13,xx=x+r.w/2+dx,yy=y+12;
   line(c,[[x+r.w/2,y],[xx,yy]],'#ecc499',1.5,link==='unresolved'?[2,2]:[]);
   if(link==='firsthand')dot(c,xx,yy,3.1,'#ecc499');
   else poly(c,[[xx-3,yy],[xx,yy-3],[xx+3,yy],[xx,yy+3]],null,'#ecc499',1.2);
  }
 }
}
function drawCourt(c,s){
 if(s.station!=='judgment')return;
 const {width:w,height:h,P}=s,spacing=(w-16)/4;
 for(const [i,slot] of court.entries()){
  const x=8+spacing*(i+.5),y=h-64,v=s.draft?.[slot.id],r=s.records.find(t=>t.value===v),a=P(slot.x,.14,-2.35);
  const ww=Math.min(79,spacing-4);line(c,[a,[x,y]],'#6e8587',1,[2,4]);
  poly(c,[[x-ww/2,y+28],[x-ww/2,y-4],[x+ww/2-5,y-4],[x+ww/2,y+1],[x+ww/2,y+28]],'#21323b','#647b81');
  label(c,slot.name,x,y+4,'#d6dcdb','600 10px system-ui');
  label(c,r?'证 '+r.tag:'—',x,y+17,r?'#eed0a8':'#acb9bc','650 10px system-ui');
 }
}
function paintTarget(c,t,on,prepared=false,focused=false,locked=false){
 const x=t.x,y=t.y,w=t.w,h=t.h,fill=on?'#604c3d':prepared?'#3f4750':locked?'#202e37':'#263944';
 const edge=on?'#f4d1a2':focused?'#f5e4c4':prepared?'#cda780':'#799091';
 poly(c,[[x,y+7],[x+7,y],[x+w-5,y],[x+w,y+5],[x+w,y+h-5],[x+w-5,y+h],[x+5,y+h],[x,y+h-5]],fill,edge,on||focused?2:1.05);
 if(focused)line(c,[[x+6,y+h-4],[x+w-6,y+h-4]],'#f9dbaf',1.15,[2,3]);
 if(t.kind==='record'){
  line(c,[[x+10,y+11],[x+w-10,y+11]],on?'#f2ce9e':'#8c9e9c',1);
  label(c,'证 '+t.tag,x+w/2,y+(locked?22:26),on?'#fff2dc':'#e4dfd2','650 13px system-ui');
  if(locked)label(c,'未查阅',x+w/2,y+34,'#bac6c7','500 9px system-ui');
 }else{
  label(c,t.label,x+w/2,y+18,on?'#fff2dc':'#edebe3','650 12px system-ui');
  label(c,on?'在此':prepared?'已选':t.legal?'可达':'需返回',x+w/2,y+32,on?'#ffe0b8':t.legal?'#c7d4d2':'#bdc7c7','500 9px system-ui');
 }
}
export function drawProvenanceArchive(canvas,study,view={}){
 const w=canvas?.clientWidth??0,h=canvas?.clientHeight??0,s=projectProvenanceArchive(w,h,study,view);
 if(!s.available)return s;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return {...s,available:false,targets:[]};}
 if(!ctx)return {...s,available:false,targets:[]};
 const dpr=clamp(Number(globalThis.devicePixelRatio)||1,1,2),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 ctx.setTransform(bw/w,0,0,bh/h,0,0);ctx.lineCap='round';ctx.lineJoin='round';buildRoom(ctx,s);
 const focus=view.focus??view.focusedTarget;
 label(ctx,'ARCHIVE   /   '+(s.high?'UPPER GALLERY':'WITNESS AISLE'),12,19,'#d1d7cd','650 10px system-ui','left');
 for(const t of s.stationLabels){
  const [x,y]=middle(t),on=t.value===s.station,pre=t.value===s.destination;
  line(ctx,[t.anchor,[t.anchor[0],Math.max(y+35,t.anchor[1]-24)],[x,y+22]],on||pre?'#d7ae81':'#73878a',on?1.3:.9,[2,4]);
 }
 for(const t of s.records){
  const on=t.value===s.selected;line(ctx,[t.anchor,middle(t)],on?'#dcc09a':'#849895',on?1.2:.8,[2,4]);
 }
 drawPaths(ctx,s);drawCourt(ctx,s);
 for(const t of s.stationLabels)paintTarget(ctx,t,t.value===s.station,t.value===s.destination,focus?.kind===t.kind&&focus.value===t.value);
 for(const t of s.records)paintTarget(ctx,t,t.value===s.selected,false,focus?.kind===t.kind&&focus.value===t.value,!s.targets.includes(t));
 const key=s.station==='trace'?'自写连线 · 圆点亲历／空菱未厘清':s.station==='judgment'?'裁断位置只显示已归位材料':'同色材料柜 · 先选证号，再查看制作记录';
 label(ctx,key,12,h-19,'#d2dcd9','600 11px system-ui','left');
 return s;
}
