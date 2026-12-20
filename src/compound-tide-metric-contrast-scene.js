// Broadside tide compass: equal geometry, whether A or B was heard.
// The renderer has no audio, meter key or study inputs.
const PALETTE={pale:'#f0f0e1',soft:'#d9e2dd',a:'#edbf97',b:'#a3dcd4',ink:'#273f4c',mark:'#e9cfac'};
const idx=(n)=>Number.isInteger(n)&&n>=0&&n<12;
const slots=(a)=>new Set(Array.isArray(a)?a.filter(idx):[]);
function rectFor(i,row,x,y,w){
 const h=44;
 return {kind:'cell',value:row*6+i,row,index:i,x:x+w/2,y,w,h,left:x,right:x+w,top:y-h/2,bottom:y+h/2};
}
export function projectTideMetricContrast(w,h){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return null;
 const available=w>=282&&h>=270,targets=[],centers=[88,178];
 const space=Math.min(w-8,562),left=(w-space)/2,cell=(space-10)/6;
 if(available)for(const [j,y] of centers.entries())for(let i=0;i<6;i++)
   targets.push(rectFor(i,j,left+i*(cell+2),y,cell));
 return {w,h,available,targets,centers,left,right:w-left};
}
export function hitTideMetricContrast(p,x,y){
 if(!p?.available||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=p.w||y>=p.h)return null;
 return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)??null;
}
function line(c,points,color,width=1){
 c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
 c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function fill(c,x,y,w,h,f,e){
 if(w<=0||h<=0)return;c.fillStyle=f;c.fillRect(x,y,w,h);
 if(e){c.strokeStyle=e;c.lineWidth=1;c.strokeRect(x,y,w,h);}
}
function shape(c,points,f,e){
 c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
 c.closePath();c.fillStyle=f;c.fill();if(e){c.strokeStyle=e;c.lineWidth=1;c.stroke();}
}
function txt(c,s,x,y,f=PALETTE.pale,z=11,align='left',weight=650){
 c.font=weight+' '+z+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=f;c.fillText(s,x,y);
}
function room(c,p){
 const {w,h,left:L,right:R}=p;
 const wash=c.createLinearGradient(0,0,0,h);
 wash.addColorStop(0,'#243749');wash.addColorStop(.54,'#4c6977');wash.addColorStop(1,'#264e61');
 fill(c,0,0,w,h,wash);
 shape(c,[[0,29],[w,29],[w,44],[0,44]],'#304b61','#53697a');
 for(const x of [L+2,R-2]){
  line(c,[[x,31],[x,245]],'#8cabac80',2);
  fill(c,x-3,37,6,7,'#b3c8bc');
 }
 for(const y of p.centers){
  shape(c,[[L,y-23],[R,y-23],[R+3,y+22],[L-3,y+22]],'#4b7180','#abbbb5');
  shape(c,[[L-3,y+22],[R+3,y+22],[R+3,y+27],[L-3,y+27]],'#254a5d','#819a9f');
 }
}
function outline(c,x,y,variant){
 if(variant==='a'){
  const d=4.1;shape(c,[[x,y-d],[x+d,y],[x,y+d],[x-d,y]],'#315463',PALETTE.a);
 }else{
  c.beginPath();c.arc(x,y,4.0,0,2*Math.PI);c.strokeStyle=PALETTE.b;c.lineWidth=1.25;c.stroke();
 }
}
export function drawTideMetricContrast(c,shapeData,view={}){
 if(!c||!shapeData?.available)return shapeData;
 const p=shapeData, marks=slots(view.marks), take=view.take==='b'?'B':'A';
 const reveal=view.reveal, visibleCompare=!!(reveal&&Array.isArray(reveal.a)&&Array.isArray(reveal.b));
 const a=visibleCompare?slots(reveal.a):null,b=visibleCompare?slots(reveal.b):null;
 const focus=idx(view.focusIndex)?view.focusIndex:null;
 c.save();room(c,p);
 txt(c,'双潮闸 · 排练 '+take,10,16,PALETTE.pale,11.3);
 txt(c,'两小节 · 每小节六等格',p.w-10,16,PALETTE.soft,10.2,'right');
 for(const [row,y] of p.centers.entries())txt(c,'第 '+(row+1)+' 小节',p.left+5,y-31,PALETTE.soft,10);
 for(const t of p.targets){
  const own=marks.has(t.value);
  const inset=Math.min(4,t.w*.09),x=t.left+inset,ww=t.w-2*inset;
  shape(c,[[x+1,t.y-15],[x+ww-1,t.y-15],[x+ww,t.y+15],[x,t.y+15]],own?PALETTE.mark:'#557986',own?'#ffe7b2':'#b4c9c4');
  fill(c,x,t.y+15,ww,3,own?'#8b6c53':'#325365');
  txt(c,String(t.index+1),t.x,t.y-3,own?'#223c42':PALETTE.pale,13,'center',750);
  if(own)shape(c,[[t.x,t.y+5],[t.x+4,t.y+10],[t.x-4,t.y+10]],'#32515a');
  if(focus===t.value){c.strokeStyle='#fff0cd';c.lineWidth=2;c.strokeRect(t.left+1.25,t.top+1.25,t.w-2.5,41.5);}
  if(visibleCompare){
   if(a.has(t.value))outline(c,t.x,t.y+35,'a');
   if(b.has(t.value))outline(c,t.x,t.y+48,'b');
  }
 }
 if(visibleCompare){
  outline(c,19,p.h-16,'a');txt(c,'A 实际大拍',29,p.h-16,PALETTE.a,9.8);
  outline(c,p.w*.52,p.h-16,'b');txt(c,'B 实际大拍',p.w*.52+10,p.h-16,PALETTE.b,9.8);
 }else{
  txt(c,'只显示你放的标记，播放不会改变这里。',p.w/2,p.h-16,PALETTE.soft,10,'center');
 }
 c.restore();return p;
}
