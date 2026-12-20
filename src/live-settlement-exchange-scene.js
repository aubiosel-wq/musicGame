const stations={
 foyer:{short:'入口',point:[0,.90,0],ink:'#d9c2a0'},
 ticket:{short:'票务台',point:[-2.7,1.35,2.3],ink:'#b4dbc9'},
 door:{short:'入场台',point:[2.7,1.35,2.3],ink:'#b6d1ef'},
 claims:{short:'费用台',point:[-2.5,1.6,-2.26],ink:'#e9c79b'},
 close:{short:'结算台',point:[2.55,1.65,-2.2],ink:'#d6c0ec'},
};
const eyes={intake:[-2.1,10.3,9.6],audit:[2.1,10,9.75]};
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a);return a.map(v=>v/l);};
function publicPlace(study,id){return Object.hasOwn(stations,id)?study?.stations?.find(s=>s.id===id):null;}
function walkables(study,draft){
 const entry=publicPlace(study,draft?.station)||publicPlace(study,'foyer');
 return Array.isArray(entry?.next)?entry.next.filter(id=>publicPlace(study,id)):[];
}
export function projectLiveSettlementExchange(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<248||h<300||!publicPlace(study,'foyer'))return {available:false,targets:[]};
 const camera=view.viewpoint==='audit'?'audit':'intake',E=eyes[camera],f=unit(sub([0,.9,0],E));
 const u=unit(cross(f,[0,1,0])),v=cross(u,f);
 const raw=p=>{const a=sub(p,E),z=dot(f,a);return {x:dot(a,u)/z,y:-dot(a,v)/z,z};};
 const rect={l:14,r:w-14,t:62,b:h-53},box=[];
 for(const x of [-4,4])for(const y of [0,3])for(const z of [-3,3])box.push(raw([x,y,z]));
 const xa=box.map(q=>q.x),ya=box.map(q=>q.y),left=Math.min(...xa),right=Math.max(...xa),top=Math.min(...ya),bottom=Math.max(...ya);
 const scale=Math.min((rect.r-rect.l-14)/(right-left),(rect.b-rect.t-14)/(bottom-top));
 const point=p=>{const q=raw(p);return {x:(rect.l+rect.r)/2+(q.x-(left+right)/2)*scale,y:(rect.t+rect.b)/2+(q.y-(top+bottom)/2)*scale,z:q.z};};
 const targets=walkables(study,view.draft).map(value=>{
  const p=point(stations[value].point),width=value==='foyer'?48:64;
  return {kind:'station',value,x:p.x-width*.5,y:p.y-22,w:width,h:44};
 });
 return {available:true,w,h,camera,point,targets};
}
export function hitLiveSettlementExchange(shape,x,y){
 if(!shape?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const t=shape.targets.find(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h);
 return t?{kind:t.kind,value:t.value}:null;
}
function poly(c,p,ink){
 c.beginPath();c.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))c.lineTo(q.x,q.y);
 c.closePath();c.fillStyle=ink;c.fill();
}
function line(c,p,ink,width=1,dash=[]){
 if(p.length<2)return;
 c.beginPath();c.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))c.lineTo(q.x,q.y);
 c.lineWidth=width;c.strokeStyle=ink;c.setLineDash(dash);c.stroke();c.setLineDash([]);
}
function txt(c,value,x,y,ink='#f6e9d9',size=11,align='left',weight=620){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.fillStyle=ink;c.textAlign=align;c.textBaseline='middle';c.fillText(value,x,y);
}
function box(c,{x,y,w,h},ink,edge=null){
 c.fillStyle=ink;c.fillRect(x,y,w,h);
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1);}
}
function circle(c,p,r,ink,edge=null){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=ink;c.fill();
 if(edge){c.lineWidth=1;c.strokeStyle=edge;c.stroke();}
}
const onFloor=id=>[stations[id].point[0],.03,stations[id].point[2]];
const recordPositions=(study,draft)=>{
 const collected=new Set(draft?.collected??[]);
 return (study.records??[]).filter(r=>collected.has(r.id)&&publicPlace(study,r.source)).map(r=>{
  const lane=(study.lanes??[]).find(l=>l.id===draft?.lanes?.[r.id]);
  return {source:r.source,lane:lane?.id,destination:publicPlace(study,lane?.station)?lane.station:null};
 });
};
export function drawLiveSettlementExchange(c,shape,study,view={}){
 if(!c||!shape?.available)return;
 const {point:P,w,h,camera}=shape,place=publicPlace(study,view.draft?.station)?.id??'foyer';
 const active=new Set(shape.targets.map(t=>t.value));
 const records=recordPositions(study,view.draft);
 const grad=c.createLinearGradient(0,0,0,h);
 grad.addColorStop(0,'#3a4656');grad.addColorStop(1,'#202c3c');
 c.fillStyle=grad;c.fillRect(0,0,w,h);
 const Q=(x,y,z)=>P([x,y,z]);
 poly(c,[Q(-4,0,-3),Q(4,0,-3),Q(4,0,3),Q(-4,0,3)],'#40535d');
 poly(c,[Q(-4,0,-3),Q(4,0,-3),Q(4,2.28,-3),Q(-4,2.28,-3)],'#3f4d5f');
 for(let x=-4;x<=4;x++)line(c,[Q(x,.01,-2.97),Q(x,.01,2.97)],'#70869370',1);
 for(let z=-3;z<=3;z++)line(c,[Q(-4,.01,z),Q(4,.01,z)],'#70869370');
 const walk=P([0,.02,0]),origin=P(onFloor(place));
 for(const id of Object.keys(stations).filter(id=>id!=='foyer'&&publicPlace(study,id))){
  const to=P(onFloor(id));
  line(c,[walk,to],'#234150',9);
  line(c,[walk,to],active.has(id)&&view.destination===id?'#ffdc9f':'#949da09d',active.has(id)&&view.destination===id?2.3:1,[4,4]);
 }
 if(active.has('foyer')&&view.destination==='foyer')line(c,[origin,walk],'#ffdc9f',2.3,[4,4]);
 // Only records actually posted appear in a destination route. Waiting and
 // exclusion paths end at the claims counter instead of joining closeout.
 for(const [i,r] of records.entries()){
  if(!r.destination)continue;
  const p=P(onFloor(r.source)),z=P(onFloor(r.destination)),y={x:walk.x+(i%5-2)*2,y:walk.y+(i%4-1.5)*3};
  const parked=r.lane==='hold'||r.lane==='excluded';
  const bay=r.lane==='hold'?Q(-3.25,.02,-1.70):r.lane==='excluded'?Q(-3.59,.02,-2.62):
   r.lane==='fees'?Q(-3.51,.02,2.52):z;
  const local={x:bay.x+(i%6-2.5)*2.4,y:bay.y+(i%3-1)*3};
  line(c,[p,y,local],parked?'#e6bd8e':'#b5dacc',1,parked?[3,3]:[]);
  if(['face','refund','eligible'].includes(r.lane)){
   const ledger=P(onFloor('close'));
   line(c,[local,{x:walk.x+6+i%3*2,y:walk.y-5},ledger],r.lane==='face'?'#b5dacc78':'#aac6e878',.8);
  }
  circle(c,local,2.35,parked?'#edc496':'#c5efdf','#203645');
 }
 if(place==='close'){
  const ledger=P(onFloor('close')),seam=Q(2.55,.03,-2.65);
  for(const [key,word,x] of [['guarantee','保底',1.17],['split','分成',3.72]]){
   const end=Q(x,.04,-2.70),selected=view.draft?.branch===key;
   const ink=selected?'#ffe3b1':'#c1b5d6';
   line(c,[ledger,seam,end],ink,selected?2.1:1);
   circle(c,end,3.7,ink,'#223645');txt(c,word,end.x,end.y-10,ink,9.6,'center',690);
  }
 }
 const sorted=Object.keys(stations).filter(id=>id!=='foyer'&&publicPlace(study,id))
  .sort((a,b)=>P(stations[b].point).z-P(stations[a].point).z);
 for(const id of sorted){
  const s=stations[id],[x,y,z]=s.point,top=y-.52;
  const rect=(lev)=>[Q(x-.86,lev,z-.47),Q(x+.86,lev,z-.47),Q(x+.86,lev,z+.47),Q(x-.86,lev,z+.47)];
  const low=rect(.06),up=rect(top);
  poly(c,[low[3],low[2],up[2],up[3]],'#293b4c');poly(c,[low[1],low[2],up[2],up[1]],'#334757');
  poly(c,up,id===place?'#657983':'#4c6570');
  line(c,[up[3],up[2]],s.ink,1.35);
  const boxPoint=Q(x,top+.16,z-.21);
  circle(c,boxPoint,4.2,id===place?'#f7d9a3':s.ink,'#253746');
  if(!active.has(id)&&id===place)txt(c,s.short,boxPoint.x,boxPoint.y-13,s.ink,10,'center',740);
 }
 circle(c,origin,4.4,'#ffdfaa','#283849');
 if(place==='foyer')txt(c,'入口',origin.x,origin.y+14,'#ffdfaa',10,'center',720);

 for(const t of shape.targets){
  const st=stations[t.value],highlight=t.value===view.destination;
  box(c,t,highlight?'#edcf9f':'#324d5f',highlight?'#fff0c8':st.ink);
  txt(c,st.short,t.x+t.w/2,t.y+15,highlight?'#243646':st.ink,11,'center',750);
  const n=t.value==='foyer'?null:records.filter(r=>r.destination===t.value).length;
  txt(c,n===null?'返回':n+' 张已归入',t.x+t.w/2,t.y+31,highlight?'#374757':'#e1dfd8',8.9,'center');
 }
 txt(c,camera==='audit'?'核账俯视 · 看实际走向':'收集斜视 · 找原始凭据',13,19,'#f8d6a7',12,'left',760);
 txt(c,'当前位置：'+stations[place].short+(view.destination?' · 预选不算到访':''),13,39,'#dceaf1',10.4);
 line(c,[{x:14,y:h-43},{x:w-14,y:h-43}],'#9caab6',.85);
 const notes=['实线：当前已归路径','虚线凭条：待证或剔除'];
 if(place==='close'&&['guarantee','split'].includes(view.draft?.branch))notes.push('所选结算分支：'+(view.draft.branch==='guarantee'?'保底':'分成'));
 txt(c,notes[0],14,h-25,'#c7e2d8',9.3);txt(c,notes[1],w-14,h-25,'#ebc69f',9.3,'right');
 if(notes[2])txt(c,notes[2],w/2,h-10,'#e4d7f4',9.1,'center');
}
