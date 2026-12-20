const C={sky:'#162037',floor:'#19283c',ridge:'#283b53',faint:'#385d74',steel:'#7395aa',
  stone:'#3d6075',shadow:'#0f1d2c',paper:'#f3e9d7',ice:'#b9e7e7',
  mint:'#a6f3cb',teal:'#527b70',amber:'#ffce86',maroon:'#855633'};
const TAU=2*Math.PI;
const allowed=b=>Number.isInteger(b)&&b>=1&&b<=6;
function set(values){return new Set((Array.isArray(values)?values:[]).filter(allowed));}
const compactText=(ctx,s,x,y,{color=C.paper,size=12,max=220,weight=650}={})=>{
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textAlign='center';
  ctx.textBaseline='middle';ctx.fillText(s,x,y,max);
};
function shape(ctx,points,fill,stroke=null,width=1){
  ctx.beginPath();ctx.moveTo(...points[0]);for(const point of points.slice(1))ctx.lineTo(...point);ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function line(ctx,points,stroke,width=1,dash=[]){
  ctx.beginPath();ctx.moveTo(...points[0]);for(const point of points.slice(1))ctx.lineTo(...point);
  ctx.setLineDash(dash);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();ctx.setLineDash([]);
}
function circle(ctx,x,y,r,fill,stroke=null){
  ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}
}
function round(ctx,r,fill,stroke=null){
  ctx.beginPath();ctx.roundRect(r.x,r.y,r.w,r.h,r.r??6);
  ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
export function projectHemiolaBridge(width,height,view={}){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<223||height<300)return null;
  const narrow=width<440, top=view.view==='top',opened=!!view.opened;
  const marks=set(view.pendingMarks),draft=set(view.draftMarks), source=set(view.sourceMarks);
  const stones=[];
  const distributed=width*(top?.73:.78);
  for(let beat=1;beat<=6;beat++){
    const index=beat-1;
    const cx=narrow?width*(.20+.30*(index<3?index:5-index)):width/2-distributed/2+distributed*index/5;
    const cy=narrow?height*(index<3?.31:.66):height*(top?.52:.56)+(top?0:(index-2.5)*2.2);
    const w=narrow?Math.max(48,Math.min(72,width*.235)):Math.max(48,Math.min(83,width*.119));
    const h=57;
    stones.push({beat,cx,cy,x:cx-w/2,y:cy-h/2,w,h,
      marked:marks.has(beat),draft:draft.has(beat),source:source.has(beat),playing:beat===view.playheadBeat,
      hovered:beat===view.hoverBeat,bar:beat<=3?1:2});
  }
  const groups=[];
  const sorted=[...marks].sort((a,b)=>a-b);
  for(const [i,first] of sorted.entries()){
    const last=(sorted[i+1]??7)-1;
    if(first<last)groups.push({from:stones[first-1],to:stones[last-1],cross:first<4&&last>=4});
  }
  return {width,height,narrow,top,opened,stones,targets:opened&&view.editable!==false?stones:[],groups,
    returnBeat:view.returnBeat??null,presented:!!view.presented,playheadBeat:view.playheadBeat,
    hasDraft:!!view.hasDraft,status:view.status??''};
}
export function hitHemiolaBridge(projection,x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  return projection?.targets.find(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h)??null;
}
function landscape(ctx,p){
  const {width:w,height:h}=p;
  const sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,C.sky);sky.addColorStop(.65,C.ridge);sky.addColorStop(1,C.floor);
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  shape(ctx,[[0,h*.16],[w*.14,h*.12],[w*.27,h*.2],[w*.40,h*.11],[w*.52,h*.14],[w*.63,h*.11],[w*.76,h*.17],[w*.94,h*.10],[w,h*.14],[w,h*.93],[0,h*.93]],'#24384e');
  for(let i=0;i<13;i++){
    const t=i/12;line(ctx,[[w*.5+(t-.5)*w*.7,h*.26],[w*t,h*.91]],'#355266',.69);
  }
  for(let i=0;i<8;i++){
    const t=(i/7)**1.55,y=h*(.25+.66*t);line(ctx,[[0,y],[w,y]],'#355266',.69);
  }
  ctx.fillStyle='#132235d4';ctx.fillRect(0,h*.91,w,h*.09);
  compactText(ctx,'小节线固定 · 草稿桥拱可换',w/2,h*.955,{color:C.ice,size:11,max:w-10});
}
function engraving(ctx,p){
  const {width:w,height:h,narrow}=p;
  if(narrow){
    const y=h*.485;
    line(ctx,[[w*.08,y],[w*.92,y]],C.ice,2,[5,4]);
    compactText(ctx,'第 1 小节',w*.19,h*.115,{color:C.ice,max:85});
    compactText(ctx,'第 2 小节',w*.19,h*.555,{color:C.ice,max:85});
    compactText(ctx,'印刷小节线',w*.50,y-11,{color:C.ice,size:10,max:87});
  }else{
    const y0=h*.27,y1=h*.73,x=w*.5;
    line(ctx,[[x,y0],[x,y1]],C.ice,2,[5,4]);
    compactText(ctx,'第 1 小节 · 3/4',w*.28,h*.19,{color:C.ice,max:145});
    compactText(ctx,'第 2 小节 · 3/4',w*.72,h*.19,{color:C.ice,max:145});
    compactText(ctx,'印刷小节线',x,y1+11,{color:C.ice,size:10,max:90});
  }
}
function arch(ctx,p,g){
  const a=g.from,b=g.to,wideRow=!p.narrow||a.bar===b.bar;
  const x0=a.cx,x1=b.cx,y0=a.y+2,y1=b.y+2;
  const bend=wideRow?Math.min(78,32+Math.abs(x1-x0)*.19):45;
  const color=g.cross?C.amber:C.mint;
  ctx.beginPath();ctx.moveTo(x0,y0);
  if(wideRow)ctx.quadraticCurveTo((x0+x1)/2,Math.min(y0,y1)-bend,x1,y1);
  else ctx.bezierCurveTo(x0+18,y0-42,x1+36,(y0+y1)*.5,x1,y1);
  ctx.strokeStyle=C.shadow;ctx.lineWidth=g.cross?9:7;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=g.cross?4:2.6;ctx.stroke();
}
function drawStone(ctx,s,opened,top){
  const {x,y,w,h,cx,cy}=s;
  const bottom=top?4:10;
  round(ctx,{x:x-2,y:y+bottom,w:w+4,h:h+2,r:8},C.shadow);
  const topPad={x,y,w,h,r:7};
  const face=s.playing?'#4e6d61':s.marked?'#4f6869':s.bar===1?'#344d67':'#3b566c';
  round(ctx,topPad,face,s.marked?C.amber:s.hovered?C.mint:C.steel);
  if(s.playing||s.hovered){
    ctx.lineWidth=2;ctx.strokeStyle=s.playing?C.mint:C.ice;ctx.strokeRect(x+3,y+3,w-6,h-6);
  }
  compactText(ctx,String(s.beat),cx,cy-5,{size:18,color:opened?C.paper:'#cbdbe1',weight:750,max:w-10});
  if(s.marked)shape(ctx,[[cx-5,cy+14],[cx+5,cy+14],[cx,cy+6]],C.amber);
  else line(ctx,[[cx-4,cy+13],[cx+4,cy+13]],C.steel,1);
  if(s.source)circle(ctx,x+w-8,y+9,3.8,C.mint,C.shadow);
  if(s.draft)line(ctx,[[x+5,y+h-4],[x+w-5,y+h-4]],C.ice,1,[2,3]);
}
export function drawHemiolaBridge(ctx,p){
  if(!ctx||!p)return;
  landscape(ctx,p);engraving(ctx,p);
  for(const group of p.groups)arch(ctx,p,group);
  for(const stone of p.stones)drawStone(ctx,stone,p.opened,p.top);
  const {width:w,height:h,narrow}=p;
  compactText(ctx,p.presented?'薄荷色圆点：已呈现声响中的重音':'三拍子原谱 · 尚不预示候选答案',
    w/2,h*.05,{color:C.ice,size:11,max:w-17});
  for(const [i,beat] of [7,8].entries()){
    const rw=narrow?66:92,x=w*.50+(i-.5)*(rw+12)-rw/2,y=h*.81,chosen=p.returnBeat===beat;
    const playing=p.playheadBeat===beat;
    round(ctx,{x,y,w:rw,h:27,r:6},chosen?'#553d2e':'#1a2c40',playing?C.mint:chosen?C.amber:C.steel);
    compactText(ctx,'续拍 '+beat,x+rw/2,y+13,{color:chosen?C.amber:C.ice,size:11,max:rw-10});
  }
}
