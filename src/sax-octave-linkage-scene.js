// Original mechanical schematic, not a real saxophone drawing or a repair guide.
// The renderer contains no routing truth table. Physical output is shown only
// from a current explicit observation supplied by the controller.
const STATIONS=[
 {id:'rig',label:'观察台'},
 {id:'predict',label:'预测席'}
];
const ROUTE_LABEL={off:'两孔关',body:'管身',bocal:'吹口端',both:'两孔开'};
const P={
 bg:'#172e29',dark:'#0c231e',panel:'#284039',floor:'#213b31',shadow:'#122820',
 frame:'#524f38',line:'#5b7568',faint:'#3a5147',warm:'#edcd8f',text:'#f1f0e1',
 soft:'#c0d2c5',brass:'#ad8248',gold:'#fae1a4',silver:'#bdcbb8'
};
const OFF={available:false,targets:[]};
const point=(x,y)=>({x,y});
const rect=(x,y,w,h)=>({x:x-w/2,y:y-h/2,w,h});
const inputNames={thumb:'拇指键','g-key':'G 键'};
function draftRoute(trace,id){
 const value=Array.isArray(trace)?trace.find(r=>(r.stepId??r.id)===id)?.route:trace?.[id];
 return Object.hasOwn(ROUTE_LABEL,value)?value:null;
}

export function projectSaxOctaveLinkage(width,height,study,view={}){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<245||height<342||
  !Array.isArray(study?.steps)||study.steps.length!==5)return OFF;
 const w=width,h=height,cut=view.camera==='cutaway',rig=view.station==='rig',predict=view.station==='predict';
 const allowed=Array.isArray(view.allowedStations)?view.allowedStations:[];
 const stations=STATIONS.map((s,i)=>({...s,active:s.id===view.station,selected:s.id===view.destination,legal:allowed.includes(s.id),
  rect:rect(w*(i? .73:.27),68,Math.min(118,w*.34),44)}));
 const octaveDown=rig&&view.octaveDown===true,gDown=rig&&view.gDown===true;
 const observation=view.observation;
 const observed=rig&&observation&&typeof view.octaveDown==='boolean'&&typeof view.gDown==='boolean'&&
  observation.octaveDown===view.octaveDown&&observation.gDown===view.gDown&&
  typeof observation.bodyOpen==='boolean'&&typeof observation.bocalOpen==='boolean'?observation:null;
 const inputs=[
  {id:'thumb',pressed:octaveDown,hit:rect(w*.205,h*.448,Math.max(63,Math.min(92,w*.25)),46)},
  {id:'g-key',pressed:gDown,hit:rect(w*.205,h*.681,Math.max(63,Math.min(92,w*.25)),46)}
 ];
 const axis=a=>point(w*(.565+a*.113+(cut ? .015 : 0)),112+a*(h-190-(predict?28:0)));
 const neckPoint=axis(.29),bodyPoint=axis(.65);
 const vents=[
  {id:'bocal',label:'吹口端孔',point:neckPoint,open:observed?observed.bocalOpen:null},
  {id:'body',label:'管身孔',point:bodyPoint,open:observed?observed.bodyOpen:null}
 ];
 const spacing=(w-12)/5,rw=Math.min(68,Math.max(44,spacing-7));
 const rows=study.steps.map((s,i)=>({id:s.id,written:s.written,index:i+1,selected:s.id===view.stepId,
  route:draftRoute(view.draftTrace,s.id),hit:rect(6+spacing*(i+.5),h-38,rw,44)}));
 const targets=[
  ...stations.filter(s=>s.legal).map(s=>({kind:'station',value:s.id,...s.rect})),
  ...(rig?inputs.map(a=>({kind:'input',value:a.id,...a.hit})):[]),
  ...(predict?rows.map(r=>({kind:'row',value:r.id,...r.hit})):[])
 ];
 return {available:true,targets,w,h,rig,predict,cut,observed,stations,inputs,rows,vents,focus:view.focus??null,
  crown:axis(0),bell:axis(1),joint:point(w*.427,h*.558),octaveDown,gDown};
}

export function hitSaxOctaveLinkage(projection,x,y){
 if(!projection?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return projection.targets.find(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h)??null;
}
function stroke(ctx,color,width,...pts){
 ctx.beginPath();ctx.moveTo(...pts[0]);for(const item of pts.slice(1))ctx.lineTo(...item);
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function polygon(ctx,color,...pts){
 ctx.beginPath();ctx.moveTo(...pts[0]);for(const item of pts.slice(1))ctx.lineTo(...item);
 ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function ellipse(ctx,x,y,rx,ry,color,border=null,angle=0){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
 if(border){ctx.lineWidth=1;ctx.strokeStyle=border;ctx.stroke();}
}
function text(ctx,value,x,y,color=P.text,size=12,align='left'){
 ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.font='600 '+size+'px system-ui,sans-serif';ctx.fillText(value,x,y);
}
function plate(ctx,r,label,tag='',active=false,enabled=true){
 ctx.fillStyle=active?'#394d3d':enabled?P.panel:P.shadow;ctx.fillRect(r.x,r.y,r.w,r.h);
 ctx.strokeStyle=active?P.gold:enabled?P.soft:P.faint;ctx.lineWidth=active?1.7:1;
 ctx.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);
 const x=r.x+r.w/2;
 text(ctx,label,x,r.y+(tag?15:r.h/2),enabled?P.text:P.soft,12,'center');
 if(tag)text(ctx,tag,x,r.y+32,active?P.gold:P.soft,9,'center');
}
function room(ctx,p){
 const {w,h}=p,grad=ctx.createLinearGradient(0,0,0,h);
 grad.addColorStop(0,P.bg);grad.addColorStop(.61,P.dark);grad.addColorStop(1,P.floor);
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 polygon(ctx,'#244438',[0,33],[w*.34,8],[w*.66,8],[w,33],[w,102],[0,102]);
 stroke(ctx,P.line,.9,[9,33],[w*.34,9],[w*.66,9],[w-9,33]);
 for(let i=1;i<6;i++)stroke(ctx,P.faint,1,[w*.5+(i*w/6-w*.5)*.53,10],[i*w/6,35]);
 text(ctx,'高音萨克斯 · 机械原理',w/2,27,P.gold,12,'center');
 polygon(ctx,P.floor,[w*.28,h*.63],[w*.72,h*.63],[w,h],[0,h]);
 for(let i=0;i<=8;i++){
  const x=i*w/8;
  stroke(ctx,P.faint,.8,[w*.5+(x-w*.5)*.44,h*.63],[x,h]);
 }
 for(const s of p.stations)
  plate(ctx,s.rect,s.label,s.active?'到站':s.selected?'预选':'',s.active||s.selected,s.legal||s.active);
}

function bore(ctx,p){
 const {crown:a,bell:b,cut,w,h}=p,depth=cut?15:8;
 const metal=ctx.createLinearGradient(a.x-11,a.y,b.x+25,b.y-22);
 metal.addColorStop(0,'#684f2d');metal.addColorStop(.29,'#a98450');metal.addColorStop(.52,'#e5c78a');metal.addColorStop(.68,'#b28b50');metal.addColorStop(1,'#6d573b');
 ellipse(ctx,b.x+depth-1,b.y+26,34,8,P.shadow);
 polygon(ctx,P.shadow,[a.x-6+depth,a.y],[a.x+6+depth,a.y],[b.x+27+depth,b.y+13],[b.x-27+depth,b.y+13]);
 polygon(ctx,metal,[a.x-6,a.y],[a.x+6,a.y],[b.x+27,b.y+13],[b.x-27,b.y+13]);
 stroke(ctx,'#f0d59d',1,[a.x-3,a.y],[b.x-12,b.y+10]);
 stroke(ctx,'#65563b',1,[a.x+6,a.y],[b.x+23,b.y+9]);
 ellipse(ctx,b.x,b.y+13,28,9,'#89673c','#e7c88a',.02);
 ellipse(ctx,b.x+1,b.y+15,21,5,P.shadow,null,.02);
 polygon(ctx,'#3c4940',[a.x-8,a.y-18],[a.x+4,a.y-22],[a.x+7,a.y+1],[a.x-4,a.y+1]);
 if(cut){
  polygon(ctx,'#253c34',[a.x+2,a.y+3],[a.x+6,a.y+2],[b.x+19,b.y+6],[b.x+4,b.y+8]);
  stroke(ctx,P.silver,1,[a.x+5,a.y+6],[b.x+17,b.y+2]);
 }
 for(const part of p.vents){
  const {x,y}=part.point,capX=x+depth+6;
  stroke(ctx,P.silver,2,[x+2,y+3],[capX,y+5],[capX+8,y-6]);
  if(part.open===null){
   ellipse(ctx,capX,y,13,7,'#3a4940',P.soft,-.19);
   stroke(ctx,P.line,1,[capX-8,y+2],[capX+7,y-2]);
  }else{
   ellipse(ctx,capX,y,10,5,part.open?'#101b14':'#635132',part.open?P.gold:'#a99063',-.19);
   if(part.open){
    stroke(ctx,P.gold,2,[capX+7,y-2],[capX+9,y-15]);
    ellipse(ctx,capX+4,y-15,11,4,metal,P.gold,-.22);
   }else{
    ellipse(ctx,capX,y-1.5,11,5,metal,P.silver,-.19);
   }
  }
  const end=w-8,ty=y-7;
  stroke(ctx,P.line,.8,[capX+13,y+2],[end-31,ty+6],[end,ty+6]);
  text(ctx,part.label,end,ty, P.text,11,'right');
  text(ctx,part.open===null?'未显示':part.open?'打开':'关闭',end,y+16,part.open===true?P.gold:P.soft,10,'right');
 }
}
function mechanics(ctx,p){
 const j=p.joint,y=p.h-75;
 if(!p.rig){
  ellipse(ctx,j.x,j.y,14,10,P.panel,P.line);
  text(ctx,'预测席不运行联动',p.w*.23,p.h*.414,P.soft,11,'center');
  text(ctx,'下方只显示自己写的预测',p.w*.23,p.h*.468,P.soft,10,'center');
  return;
 }
 const arms=[];
 for(const a of p.inputs){
  const r=a.hit,x=r.x+r.w,y=r.y+r.h*.5+(a.pressed?7:-7);
  arms.push([x,y]);
  plate(ctx,r,inputNames[a.id],a.pressed?'按下':'松开',a.pressed);
  stroke(ctx,P.line,4,[x-2,y],[j.x-14,j.y],[j.x,j.y]);
  ellipse(ctx,x+1,y,5,4,P.brass,P.silver);
 }
 const main=p.observed!==null?P.warm:P.line;
 ellipse(ctx,j.x,j.y,15,9,P.shadow,main);
 ellipse(ctx,j.x,j.y,5,4,P.panel,P.soft);
 if(!p.observed){
  text(ctx,'先预选，再试动',p.w*.25,y,P.gold,12,'center');
  return;
 }
 const arm=p.vents.find(v=>v.open);
 const octaveOn=p.observed.octaveDown;
 if(octaveOn){
  stroke(ctx,P.gold,2,arms[0],[j.x-14,j.y],[j.x,j.y]);
  if(p.observed.gDown)stroke(ctx,P.warm,2,arms[1],[j.x-14,j.y],[j.x,j.y]);
 }
 if(arm){
  const d=p.cut?15:8;
  stroke(ctx,P.gold,2,[j.x,j.y],[j.x+12,j.y],[arm.point.x-4,arm.point.y+3],[arm.point.x+d-3,arm.point.y+1]);
 }
 text(ctx,arm?arm.label+'开启':'两孔都关',p.w*.25,y,P.gold,12,'center');
}
function predictions(ctx,p){
 if(!p.predict)return;
 for(const r of p.rows)
  plate(ctx,r.hit,'第 '+r.index+' 步',r.route?ROUTE_LABEL[r.route]:'未写',r.selected);
}

export function drawSaxOctaveLinkage(canvas,study,view={}){
 if(!canvas?.getBoundingClientRect)return OFF;
 const box=canvas.getBoundingClientRect(),p=projectSaxOctaveLinkage(box.width,box.height,study,view);
 if(!p.available)return p;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return OFF;}
 if(!ctx)return OFF;
 const raw=canvas.ownerDocument?.defaultView?.devicePixelRatio??globalThis.devicePixelRatio??1;
 const d=Number.isFinite(raw)?Math.min(2,Math.max(1,raw)):1;
 const w=Math.round(p.w*d),h=Math.round(p.h*d);
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h;
 ctx.setTransform(d,0,0,d,0,0);
 room(ctx,p);bore(ctx,p);mechanics(ctx,p);predictions(ctx,p);
 const target=p.targets.find(t=>t.kind===p.focus?.kind&&t.value===p.focus?.value);
 if(target){ctx.strokeStyle='#a3eae7';ctx.lineWidth=2;ctx.strokeRect(target.x+3,target.y+3,target.w-6,target.h-6);}
 return p;
}
