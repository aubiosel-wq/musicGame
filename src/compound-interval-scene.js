// The vertical rails count written letter steps; sound is a separate ledger.
// The lift moves the upper note only and never changes the selected answer.
const palette = {
  dark:'#241e39', rail:'#8f6e99', soft:'#ded2e7', light:'#fff3df',
  violet:'#caacd8', brass:'#f5d3a5', jade:'#a0e2ce', edge:'#6f5b84',
};
const finite=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const stations=['a','b'];

export function projectCompoundInterval(w,h,study,view={}) {
  if (!finite(w,230,4000)||!finite(h,330,3000)||
      !Number.isInteger(study?.low?.staffIndex)||!Array.isArray(study.pairs)||study.pairs.length!==2) return null;
  const selected=stations.includes(view.station)?view.station:'a';
  const viewId=view.view==='fold'?'fold':'full';
  const fold=finite(view.progress,0,1)?view.progress:viewId==='fold'?1:0;
  const margin=Math.max(13,w*.065), span=w-margin*2, gap=Math.min(28,w*.04);
  const bayW=(span-gap)/2;
  const yFloor=Math.round(h*.615), step=(yFloor-Math.max(57,h*.128))/11;
  const bayY=yFloor+19, bayH=48, liftY=h-59, liftW=Math.min(w-2*margin,278);
  const rung=(n)=>yFloor-n*step;
  const targets=[];
  const columns=study.pairs.map((p,i)=>{
    if (!stations.includes(p?.id)||!Number.isInteger(p.upper?.staffIndex)||!Number.isInteger(p.foldedUpper?.staffIndex)) return null;
    const x0=margin+i*(bayW+gap);
    const x1=x0+bayW;
    const center=(x0+x1)/2;
    const fullStep=p.upper.staffIndex-study.low.staffIndex;
    const foldStep=p.foldedUpper.staffIndex-study.low.staffIndex;
    const upperY=rung(fullStep*(1-fold)+foldStep*fold);
    if (bayW>=44) targets.push({id:p.id,x:x0,y:bayY,w:bayW,h:bayH});
    return {id:p.id,x0,x1,center,upperY,fullStep,foldStep,upper:viewId==='fold'?p.foldedUpper:p.upper};
  });
  if(columns.some(x=>!x))return null;
  if(liftW>=44) targets.push({id:'lift',x:(w-liftW)/2,y:liftY,w:liftW,h:47});
  return {w,h,columns,targets,selected,viewId,fold,study,rung,yFloor,bayY,liftY,margin,
    hover:view.hover,roomReady:view.roomReady!==false,moving:!!view.moving,
    event:view.event,receipt:!!view.receipt,reduced:!!view.reduced};
}

export function hitCompoundInterval(project,x,y) {
  if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  return project?.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h)??null;
}
function poly(c,points,fill,stroke){
  c.beginPath();c.moveTo(...points[0]);for(const pt of points.slice(1))c.lineTo(...pt);c.closePath();
  c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function line(c,points,color,width=1,dash=[]){
  c.beginPath();c.setLineDash(dash);c.moveTo(...points[0]);for(const pt of points.slice(1))c.lineTo(...pt);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
}
function rect(c,x,y,w,h,fill,stroke){
  c.fillStyle=fill;c.fillRect(x,y,w,h);if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1);}
}
function label(c,text,x,y,{size=12,color=palette.soft,align='center',max=580}={}){
  c.fillStyle=color;c.font='700 '+size+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign=align;
  c.fillText(text??'',x,y,max);
}
function dot(c,x,y,r,color){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
}
function backdrop(c,p) {
  const {w,h,margin,yFloor}=p;
  const g=c.createLinearGradient(0,0,w*.26,h);
  g.addColorStop(0,'#593f63');g.addColorStop(.52,'#372d4c');g.addColorStop(1,'#251e3b');
  c.fillStyle=g;c.fillRect(0,0,w,h);
  poly(c,[[1,h-79],[margin,yFloor],[w-margin,yFloor],[w-1,h-79]],'#30263f','#6f5a7e');
  for(let i=0;i<=10;i++){
    const dx=i/10;
    line(c,[[margin+(w-2*margin)*dx,yFloor],[w*dx,h-79]],'#4f3e61');
  }
  line(c,[[1,h-79],[w-1,h-79]],'#9880a0');
  label(c,'刻线 = 书写字母位置',w*.5,22,{size:12,color:palette.jade,max:w-25});
  if(w>470)label(c,'低音钉在地台；折叠不改字母名或升降号',w*.5,41,{size:11,color:palette.soft,max:w-25});
}
function platform(c,x0,x1,y,depth,kind,active) {
  const color = kind==='anchor'?'#bd9fcd':active?'#f9dcb2':'#d7b5d7';
  const stroke = active ? '#fff4d9' : '#e3c4df';
  poly(c,[[x0,y],[x1,y],[x1+depth,y-depth],[x0+depth,y-depth]],color,stroke);
  poly(c,[[x0,y],[x1,y],[x1,y+8],[x0,y+8]],kind==='anchor'?'#6d527d':active?'#ac735f':'#78546f',stroke);
  poly(c,[[x1,y],[x1+depth,y-depth],[x1+depth,y+8-depth],[x1,y+8]],'#664b69',stroke);
}
function bay(c,p,col) {
  const {x0,x1,center,upperY,id}=col;
  const active=id===p.selected;
  const dx=Math.min(13,(x1-x0)*.1);
  const l=x0+8,r=x1-dx-7,low=p.yFloor;
  const top=p.rung(11)-9;
  poly(c,[[l,low],[l,top],[r,top],[r,low]],active?'#493952':'#42334e',active?'#ab8ca9':'#746080');
  poly(c,[[r,low],[r,top],[r+dx,top-dx],[r+dx,low-dx]],'#2f273f','#8a7291');
  poly(c,[[l,top],[r,top],[r+dx,top-dx],[l+dx,top-dx]],'#725271','#9a7b9b');
  for(let i=0;i<=11;i++){
    const y=p.rung(i);
    const isOct=i===7;
    line(c,[[l+1,y],[r-1,y]],isOct?'#e1bf92':'#725e83',isOct?1.5:1,isOct?[4,4]:[]);
  }
  line(c,[[l,low],[l,top]],'#c2a3bf',2);
  line(c,[[r,low],[r,top]],'#cfafd1',2);
  // A stationary pin and an actual moving up/down carriage.  The pitch names
  // can be the same chromatically; their rail heights are independent of MIDI.
  line(c,[[center-4,low],[center-4,upperY]],active?'#e7ab89':'#b58ba7',1.3,[3,3]);
  platform(c,l-2,r+1,low,dx,'anchor',p.event==='lower'&&active);
  platform(c,l+4,r-2,upperY,dx,'moving',p.event==='upper'&&active);
  dot(c,l-3,low+3,3.6,p.event==='lower'&&active?palette.brass:palette.violet);
  dot(c,l+3,upperY+3,3.4,p.event==='upper'&&active?palette.jade:palette.brass);
  const tag=(text,y,upper)=>{
    const half=Math.min(23,(r-l-6)/2);
    rect(c,center-half,y-20,2*half,17,upper?'#482f50':'#39304a',upper?'#e9c1af':'#c6a9ce');
    label(c,text,center,y-11,{size:12,color:palette.light,max:2*half-5});
  };
  tag(p.study.low.name,low,false);
  if(!p.moving)tag(col.upper.name,upperY,true);
}
function button(c,p,target) {
  const {x,y,w,h,id}=target;
  const chosen=id===p.selected;
  const hovered=p.hover===id;
  const face=chosen?'#e8c4ac':hovered?'#885e81':'#553c64';
  const stroke=chosen||hovered?'#f4d8b6':'#af8ba8';
  rect(c,x,y,w,h,face,stroke);
  line(c,[[x+4,y+h-4],[x+w-4,y+h-4]],chosen?'#553a50':'#351f42',2);
  const text=id==='lift'?(p.moving?'升降中…':p.viewId==='fold'?'↑ 展开上音 +8ve':'↓ 折回上音 −8ve'):'轨 '+id.toUpperCase();
  label(c,text,x+w/2,y+h*.45,{size:id==='lift'?14:13,color:chosen?'#35253c':palette.light,max:w-8});
  if(id!=='lift'&&chosen)dot(c,x+w-9,y+9,2.7,'#7a504c');
}
export function drawCompoundInterval(c,p) {
  if(!c||!p)return;
  c.clearRect(0,0,p.w,p.h);backdrop(c,p);p.columns.forEach(col=>bay(c,p,col));
  if(p.targets.length)p.targets.forEach(t=>button(c,p,t));
  else label(c,'可使用下方原生控制',p.w/2,p.h-30,{size:13});
}
