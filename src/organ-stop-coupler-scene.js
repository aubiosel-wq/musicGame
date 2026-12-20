// Original perspective organ cabinetry. Mechanical positions show only authored settings.
const C={sky:'#292234',well:'#1d1c2a',back:'#352e40',floor:'#403040',grain:'#5c4246',
 wood:'#553a35',side:'#352b35',panel:'#6a4c43',rim:'#bc966b',pipe:'#d6b389',
 pipeDim:'#967358',key:'#e4d6bf',darkKey:'#514455',ink:'#faf1de',muted:'#d9caba',
 seam:'#886974',teal:'#91d4cb',blue:'#8ab9d7',lilac:'#d3b9e4',amber:'#f6dd9f',
 status:'#2d3e44',route:'#d2bb9c'};
const OFF=Object.freeze({available:false,targets:Object.freeze([])});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function bounds(x,y,w,h){return {x:x-w/2,y:y-h/2,w,h};}
function pads(list,w,y,limit=126){
 const n=list.length;if(!n)return [];
 const u=(w-18)/n;return list.map((v,i)=>({...v,hit:bounds(9+(i+.5)*u,y,Math.min(limit,u-6),44)}));
}
function poly(c,p,fill,line=null){
 c.beginPath();c.moveTo(...p[0]);for(const pt of p.slice(1))c.lineTo(...pt);c.closePath();
 c.fillStyle=fill;c.fill();if(line){c.strokeStyle=line;c.stroke();}
}
function panel(c,x,y,w,h,d=8){
 poly(c,[[x,y],[x+w,y],[x+w+d,y-d],[x+d,y-d]],C.panel);
 poly(c,[[x+w,y],[x+w+d,y-d],[x+w+d,y+h-d],[x+w,y+h]],C.side);
 poly(c,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],C.wood,C.rim);
}
function label(c,s,x,y,size=13,color=C.ink,max=170){
 c.font='600 '+size+'px system-ui,sans-serif';c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y,max);
}
function box(c,b,a,s,{selected=false,on=false,allowed=true}={}){
 c.fillStyle=selected?C.seam:on?C.status:C.side;
 c.fillRect(b.x,b.y,b.w,b.h);
 c.strokeStyle=selected?C.amber:on?C.teal:(allowed?C.seam:C.grain);
 c.lineWidth=selected?2:1;c.strokeRect(b.x+.5,b.y+.5,b.w-1,b.h-1);c.lineWidth=1;
 label(c,a,b.x+b.w/2,b.y+(s?16:22),12,allowed?C.ink:C.muted,b.w-8);
 if(s)label(c,s,b.x+b.w/2,b.y+32,10,selected?C.ink:C.muted,b.w-8);
}
function drawkeys(c,x,y,w,active){
 const base=w-8,unit=base/12;
 poly(c,[[x-base/2,y],[x+base/2,y],[x+base/2+4,y+14],[x-base/2-4,y+14]],C.panel,C.rim);
 for(let i=0;i<12;i++){
  const tone=active.has(i);c.fillStyle=tone?C.teal:C.key;
  c.fillRect(x-base/2+i*unit+1,y+1,Math.max(1,unit-1),11);
 }
}
function ray(c,a,b,midY,dashed,color){
 if(!a||!b)return;
 c.strokeStyle=color;c.lineWidth=2;if(dashed)c.setLineDash?.([4,4]);
 c.beginPath();c.moveTo(a.x,a.y);c.lineTo(a.x,midY+14);c.lineTo(b.x,midY);c.lineTo(b.x,b.y+5);c.stroke();c.setLineDash?.([]);
 poly(c,[[b.x,b.y],[b.x+4,b.y+7],[b.x-4,b.y+7]],color);c.lineWidth=1;
}
const ST=[{id:'reference',label:'开柜说明'},{id:'console',label:'联接台'},{id:'review',label:'对照席'}];
const DV=[
 {id:'great',label:'主键盘',tag:'Great',color:C.teal},
 {id:'swell',label:'表情键盘',tag:'Swell',color:C.lilac},
 {id:'pedal',label:'脚键盘',tag:'Pedal',color:C.blue}
];
const SCOPE={mix:'完整短谱',target:'指定键盘',isolated:'暂去一列管'};
const mod=(a,b)=>((a%b)+b)%b;
const ft=s=>Number.isFinite(s?.offset)?(s.offset===12?'4′':s.offset===-12?'16′':'8′'):'';
export function projectOrganStopCoupler(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<238||h<455||!Array.isArray(study?.stops)||
  !Array.isArray(study?.keys)||!Array.isArray(study?.couplers))return OFF;
 const station=ST.some(s=>s.id===view.station)?view.station:'reference',opened=Boolean(view.opened);
 const d=view.draft?.caseId===study.id?view.draft:null;
 const stops=Array.isArray(d?.stops)?d.stops:[],couplers=Array.isArray(d?.couplers)?d.couplers:[];
 const allowed=Array.isArray(view.allowedStations)?view.allowedStations:[],over=view.camera==='overhead';
 const nodes=pads(ST,w,68,111).map(n=>({...n,active:n.id===station,legal:allowed.includes(n.id),selected:n.id===view.destination}));
 const levels={rackY:119,keyY:284,rayY:242,guideY:h-160,top:h-126,middle:h-76,bottom:h-26};
 const divisions=pads(DV,w,123).map(({hit,...x})=>{
  const center=hit.x+hit.w/2,unit=(w-18)/3,sign=over?0:x.id==='swell'?-5:3;
  const ranks=study.stops.filter(s=>s.division===x.id);
  return {...x,x:center,dY:sign,unit,ranks:ranks.map((s,i)=>({...s,x:center+(i===0?-1:1)*unit*.18,pinY:210+sign+i*5,on:stops.includes(s.id)}))};
 });
 const allRanks=divisions.flatMap(x=>x.ranks),sortDivision=id=>DV.findIndex(x=>x.id===id);
 const rackControls=opened&&station==='console'?[0,1].flatMap((row)=>pads(divisions.map(n=>n.ranks[row]).filter(Boolean),w,row?levels.middle:levels.top).map(s=>({...s,selected:s.id===view.stopId}))):[];
 const linkControls=opened&&station==='console'?pads(study.couplers,w,levels.bottom).map(c=>({...c,on:couplers.includes(c.id),selected:c.id===view.couplerId})):[];
 const keyControls=opened&&station==='review'?pads(study.keys,w,levels.bottom).map((k,i)=>({...k,i,selected:k.id===view.keyId})):[];
 const links=opened&&station==='console'?study.couplers.filter(x=>couplers.includes(x.id)).flatMap(x=>{
  const from=divisions.find(n=>n.id===x.trigger),to=divisions.find(n=>n.id===x.donor);
  return from&&to&&from!==to?[{id:x.id,from,to,index:sortDivision(to.id)}]:[];
 }):[];
 const now=Number.isFinite(view.clockMs)?view.clockMs:null;
 const plan=opened&&station==='review'&&view.plan?.caseId===study.id&&Array.isArray(view.plan.events)&&
  Number.isFinite(view.plan.durationMs)&&view.plan.durationMs>0?view.plan:null;
 const events=plan?plan.events.filter(e=>Number.isFinite(e.atMs)&&Number.isFinite(e.endMs)&&e.atMs<e.endMs&&allRanks.some(r=>r.id===e.stopId&&r.division===e.division)):[];
 const live=now===null?[]:events.filter(e=>e.atMs<=now&&now<e.endMs);
 const routes=[];
 for(const e of now===null?events:live){
  const rank=allRanks.find(s=>s.id===e.stopId);
  for(const id of Array.isArray(e.keys)?e.keys:[]){
   const k=study.keys.find(x=>x.id===id),from=divisions.find(x=>x.id===k?.division);
   if(!from||routes.some(r=>r.key===id&&r.rank.id===rank.id))continue;
   const to=divisions.find(x=>x.id===rank.division);
   const direct=rank.division===k.division;
   const keyX=from.x+(mod(k.midi,12)-5.5)*(from.unit-21)/12;
   routes.push({key:id,from,to,keyX,rank,midi:e.midi,direct});
  }
 }
 const targets=[
  ...nodes.filter(n=>n.legal).map(n=>({kind:'station',value:n.id,...n.hit})),
  ...rackControls.map(n=>({kind:'stop',value:n.id,...n.hit})),
  ...linkControls.map(n=>({kind:'coupler',value:n.id,...n.hit})),
  ...keyControls.map(n=>({kind:'key',value:n.id,...n.hit}))
 ];
 return {available:true,w,h,opened,station,over,nodes,levels,divisions,rackControls,linkControls,
  keyControls,links,plan,events,now,live,routes,targets};
}
export function hitOrganStopCoupler(p,x,y){
 return (p?.targets??[]).find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h)??null;
}
function pipes(c,n,levels,p){
 const w=n.unit-15,y=levels.rackY+n.dY;
 panel(c,n.x-w/2,y,w,105,p.over?5:8);
 label(c,n.tag,n.x,y+18,13,C.ink,w-6);
 for(const [i,s] of n.ranks.entries()){
  const sound=p.live.some(e=>e.stopId===s.id);
  const shown=p.opened&&!p.plan&&s.on;
  const body=sound?n.color:shown?C.pipe:C.pipeDim;
  for(let j=0;j<4;j++){
   const x=s.x+(j-1.5)*Math.min(5,w/13),h=37-j*4+i*4,top=s.pinY-h;
   c.fillStyle=C.side;c.fillRect(x+1,top-1,4,h+3);c.fillStyle=body;c.fillRect(x-1,top,3,h);
   c.fillStyle=sound?C.ink:C.rim;c.fillRect(x-1,top,3,2);
  }
  if(p.opened){
   c.fillStyle=shown||sound?body:C.side;c.fillRect(s.x-9,s.pinY-3,18,5);
   label(c,ft(s),s.x,y+99,10,sound?C.ink:C.muted,21);
  }
 }
}
function drawstop(c,s){
 const b=s.hit,x=b.x+16,y=b.y+23,dy=s.on?-5:2,dx=s.on?5:0;
 c.fillStyle=s.selected?C.seam:C.side;c.fillRect(b.x,b.y,b.w,b.h);
 c.strokeStyle=s.selected?C.amber:C.seam;c.lineWidth=s.selected?2:1;c.strokeRect(b.x+.5,b.y+.5,b.w-1,b.h-1);
 c.lineWidth=1;
 if(s.on){
  poly(c,[[x-5,y-2],[x+4,y-2],[x+dx+4,y+dy+2],[x+dx-5,y+dy+2]],C.rim);
 }
 c.beginPath();c.ellipse(x+dx,y+dy,8,6,-.22,0,Math.PI*2);c.fillStyle=s.on?C.pipe:C.pipeDim;c.fill();c.strokeStyle=C.rim;c.stroke();
 const tx=b.x+30+(b.w-34)/2;
 label(c,s.label,tx,b.y+15,12,C.ink,b.w-35);
 label(c,s.on?'已拉出':'已推回',tx,b.y+32,10,C.muted,b.w-35);
}
function drawFoot(c,x,y,w,active){
 const base=w-9,u=base/12;
 poly(c,[[x-base/2,y],[x+base/2,y],[x+base/2+6,y+19],[x-base/2-6,y+19]],C.panel,C.rim);
 for(let i=0;i<12;i++){
  c.fillStyle=active.has(i)?C.teal:C.key;c.fillRect(x-base/2+i*u+1,y+2,Math.max(1,u-2),16);
 }
}
function timeline(c,p){
 const w=p.w,h=p.h,d=p.plan.durationMs,tw=w-32,x=16,top=h-136;
 panel(c,x,top,tw,68,4);
 for(const [i,n] of p.divisions.entries()){
  c.fillStyle=C.side;c.fillRect(x+5,top+i*19+8,tw-10,9);
  for(const e of p.events.filter(e=>e.division===n.id)){
   const start=clamp(e.atMs/d,0,1),end=clamp(e.endMs/d,0,1),y=top+13+i*19;
   c.fillStyle=n.color;c.fillRect(x+5+start*(tw-10),y-4,Math.max(1,(end-start)*(tw-10)),8);
  }
 }
 if(p.now!==null){
  const r=clamp(p.now/d,0,1),xx=x+5+r*(tw-10);
  c.strokeStyle=C.ink;c.beginPath();c.moveTo(xx,top+4);c.lineTo(xx,top+62);c.stroke();
 }
}
export function drawOrganStopCoupler(c,p,study){
 if(!c||!p?.available)return false;
 const w=p.w,h=p.h,l=p.levels;
 c.lineWidth=1;c.fillStyle=C.well;c.fillRect(0,0,w,h);c.fillStyle=C.sky;c.fillRect(0,0,w,105);
 poly(c,[[0,112],[17,100],[w-17,100],[w,112],[w,307],[0,307]],C.back);
 poly(c,[[0,308],[w,308],[w,h],[0,h]],C.floor);
 for(let i=1;i<5;i++){c.strokeStyle=C.grain;c.beginPath();c.moveTo(i*w/5,309);c.lineTo(i*w/5+(i-2.5)*12,h);c.stroke();}
 c.fillStyle=C.side;c.fillRect(0,302,w,12);c.fillStyle=C.rim;c.fillRect(0,303,w,1);
 label(c,'三分部 · 同一张短谱',w/2,21,13,C.ink,w-25);
 for(const n of p.nodes)box(c,n.hit,n.label,n.active?'所在位置':n.selected?'已预选':'工作台',{selected:n.selected,on:n.active,allowed:n.legal});
 for(const n of p.divisions)pipes(c,n,l,p);
 for(const n of p.divisions){
  const keys=new Set();
  for(const e of p.live)for(const id of e.keys){
   const k=study.keys.find(x=>x.id===id&&x.division===n.id);if(k)keys.add(mod(k.midi,12));
  }
  label(c,n.label,n.x,l.keyY-12,11,C.ink,n.unit-12);
  if(n.id==='pedal')drawFoot(c,n.x,l.keyY,n.unit-13,keys);else drawkeys(c,n.x,l.keyY,n.unit-13,keys);
 }
 for(const x of p.links){
  const mid=l.rayY+6*x.index;
  ray(c,{x:x.from.x,y:l.keyY-1},{x:x.to.x,y:227+x.to.dY},mid,true,C.route);
 }
 for(const r of p.routes){
  const debt=r.direct?0:(r.from.x>r.to.x?9:-5);
  ray(c,{x:r.keyX,y:l.keyY},{x:r.rank.x,y:r.rank.pinY},l.rayY+debt,!r.direct,r.to.color);
 }
 if(p.opened&&p.station==='console'){
  for(const s of p.rackControls)drawstop(c,s);
  for(const k of p.linkControls){
   const a=DV.find(n=>n.id===k.trigger)?.label,b=DV.find(n=>n.id===k.donor)?.label;
   box(c,k.hit,a&&b?a+'→'+b:k.label,k.on?'已接通':'已断开',{selected:k.selected,on:k.on});
  }
 }else if(p.opened&&p.station==='review'){
  if(p.plan){label(c,(SCOPE[p.plan.scope]??'明确呈现')+(p.now===null?' · 已呈现路线':' · 正在呈现'),w/2,l.guideY+3,12,C.ink,w-32);timeline(c,p);}
  else label(c,'明确呈现后才标出发声路径',w/2,l.guideY+36,13,C.muted,w-32);
  for(const k of p.keyControls){
   const n=DV.find(x=>x.id===k.division);
   box(c,k.hit,'按键 '+(k.i+1),(n?.label??'')+' · '+k.midi,{selected:k.selected});
  }
 }else{
  label(c,p.opened?'按键的位置与管的位置可以不同':'先明确打开本台规格和短谱',w/2,l.guideY+40,13,C.ink,w-26);
  label(c,p.opened?'接通联键不等于拉出音栓':'工作台可以预选；到站请按原生按钮',w/2,l.guideY+65,12,C.muted,w-26);
 }
 return true;
}
