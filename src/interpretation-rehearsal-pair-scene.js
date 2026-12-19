// Both stations have a spatial sound path; the underlying score uses true time.
export const INTERPRETATION_BANK_SIZE=4;
const clamp=(a,min,max)=>Math.max(min,Math.min(max,a));
const target=(kind,value,x,y,w=44,h=44)=>({kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
const stations=['dry','hall'];
export function projectInterpretationRehearsal(w,h,view={}){
 const study=view.study??{},notes=(study.notes??[]).slice((view.noteBank??0)*4,((view.noteBank??0)+1)*4),
  values=(view.values??[]).slice((view.valueBank??0)*4,((view.valueBank??0)+1)*4);
 const room=stations.map((k,i)=>target('room',k,w*(i===0?.245:.755),79,Math.min(99,w*.42),46));
 const bank=(arr,y,kind,value)=>arr.map((n,i)=>target(kind,value(n),arr.length===1?w/2:25+(w-50)*i/(arr.length-1),y,44,44));
 const notesRail=bank(notes,h-111,'note',n=>n.id),valueRail=bank(values,h-47,'value',n=>n),left=29,right=w-18;
 const clockStart=Math.max(247,h*.49),clockEnd=h-153,timeX=t=>left+(right-left)*t/Math.max(1,study.durationMs??2800);
 return {w,h,room,notesRail,valueRail,targets:[...room,...notesRail,...valueRail],left,right,clockStart,clockEnd,timeX};
}
export function hitInterpretationRehearsal(p,x,y){return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom);}
function path(c,points,fill,stroke,width=1,dash=[]){
 c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
}
function text(c,s,x,y,ink='#fff1d4',size=11,align='center',weight=650){
 c.textAlign=align;c.fillStyle=ink;c.font=weight+' '+size+'px system-ui,sans-serif';c.fillText(s,x,y);
}
function box(c,x,y,w,h,fill,stroke,r=6){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function chip(c,t,s,active,edited=false){
 box(c,t.left,t.top,t.w,t.h,active?'#efd19a':'#435866',active?'#fff3c4':'#a5b4b0');
 text(c,s,t.x,t.y+4,active?'#323143':'#fcf0dc',10,'center',710);
 if(edited){c.fillStyle=active?'#754d3d':'#e7b486';c.fillRect(t.right-8,t.top+6,3,3);}
}
function dot(c,x,y,r,ink,outline){
 c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=ink;c.fill();if(outline){c.strokeStyle=outline;c.lineWidth=1;c.stroke();}
}
const live=(e,ms)=>Number.isFinite(ms)&&e.atMs<=ms&&ms<e.atMs+e.durationMs;
function spaces(c,p,v){
 const {w,clockStart}=p,base=clockStart-16,mid=w/2,pad=w*.018,l=pad,r=mid-pad;
 // Felt: shallow square box, visible deep acoustic baffles and no reflective arches.
 let g=c.createLinearGradient(l,33,r,base);g.addColorStop(0,'#385360');g.addColorStop(1,'#243745');
 path(c,[[l,44],[r,44],[r-10,base],[l+5,base]],g,'#829eaa');
 path(c,[[l,44],[l+23,65],[l+16,base-15],[l+5,base]],'#304650','#81979d');
 for(let i=0;i<6;i++){
  const x=l+27+i*(Math.max(15,r-l-43)/5);
  path(c,[[x,105],[x+4,110],[x+3,base-23],[x-2,base-17]],i%2?'#395560':'#304550','#79949b73');
 }
 path(c,[[l+13,base-5],[r-12,base-5]],null,'#8ca7a5');
 for(const i of [1,2,3])path(c,[[l+22,base-i*10],[r-18,base-i*10]],null,'#71959459');
 // Hall: real curved hood silhouette, receding cedar beams and a separate wall.
 const a=mid+pad,z=w-pad,hx=(a+z)/2;
 g=c.createLinearGradient(a,31,z,base);g.addColorStop(0,'#65534a');g.addColorStop(1,'#3b4851');
 path(c,[[a+7,base],[a+4,83],[a+16,56],[hx-13,38],[hx+15,38],[z-17,56],[z-3,83],[z-8,base]],g,'#c39e81');
 path(c,[[a+15,base-8],[a+15,88],[hx-14,51],[hx+13,51],[z-15,88],[z-14,base-8]],'#425563','#dcc096');
 for(let i=0;i<5;i++){
  const x=a+21+i*(Math.max(17,z-a-42)/4);path(c,[[x,105],[x,base-9]],null,'#b38c6d8c',1.5);
 }
 path(c,[[a+12,base-4],[hx,base-19],[z-12,base-4]],'#574841','#9c887c');
 for(const seat of p.room)chip(c,seat,seat.value==='dry'?'近场听音间':'木饰反射厅',v.station===seat.value);
 const selected=p.room.find(t=>t.value===v.station),lx=selected.x,ly=base-22,from={x:lx-31,y:ly-25};
 // Listener at the currently scoped station. Paths pulse only from the launched plan.
 const e=v.playingEvents??[],sounds=e.filter(o=>live(o,v.playMs)),direct=sounds.some(o=>o.voice==='direct'),
  short=sounds.some(o=>o.voice==='reflection'&&o.delayMs<100),late=sounds.some(o=>o.voice==='reflection'&&o.delayMs>=100);
 if(v.station==='hall'){
  path(c,[[from.x,from.y],[lx+8,ly-56],[lx,ly]],null,short?'#a4efd9':'#8baaa294',short?2:1,[3,3]);
  path(c,[[from.x,from.y],[lx+37,ly-58],[lx+39,ly-17],[lx,ly]],null,late?'#ffd1a0':'#b1968192',late?2.5:1,[4,3]);
  text(c,'短反射',lx-6,ly-57,short?'#c1ffed':'#c5ded6',9);
  text(c,'晚反射',lx+29,ly-69,late?'#ffd4a6':'#ead5c5',9);
 }else text(c,'直达 · 无反射复制',lx,ly-58,'#cde0dc',9);
 path(c,[[from.x,from.y],[lx,ly]],null,direct?'#fce1a5':'#d8d4b385',direct?2.4:1);
 dot(c,from.x,from.y,4,direct?'#fff0bc':'#859292','#d8c7a9');
 dot(c,lx,ly-9,5,'#f0c590','#fff0ce');
 box(c,lx-10,ly-3,20,10,'#65868a','#d5dfcc',4);
 text(c,(!direct&&(short||late))?'反射仍在到达':'当前听位',lx,base-2,!direct&&(short||late)?'#ffe0a6':'#e9e7d0',9);
 return sounds;
}
export function drawInterpretationRehearsal(c,p,v){
 const {w,h,left,right,clockStart,clockEnd,timeX}=p,s=v.study;
 const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#253843');grad.addColorStop(.55,'#465769');grad.addColorStop(1,'#26394a');c.fillStyle=grad;c.fillRect(0,0,w,h);
 text(c,'同一张谱 / 两处能听见的空间',w/2,26,'#ffe1b0',12);
 const sounds=spaces(c,p,v),actual=v.plan?.notes??s.notes,metrics=v.plan?.metrics;
 c.fillStyle='#263c4d';c.fillRect(0,clockStart,w,clockEnd-clockStart+10);
 const rails=clockEnd-clockStart,yn={upper:clockStart+Math.max(35,rails*.29),lower:clockStart+Math.max(58,rails*.59)},stop=metrics?.pause?.endMs??s.anchors?.downbeatMs,pause=metrics?.pause?.startMs??s.anchors?.pauseStartMs;
 if(Number.isFinite(pause)&&Number.isFinite(stop)){
  c.fillStyle='#b58f613d';c.fillRect(timeX(pause),clockStart+18,timeX(stop)-timeX(pause),clockEnd-clockStart-17);
  path(c,[[timeX(stop),clockStart+17],[timeX(stop),clockEnd+3]],null,'#f1cf8f',1.5,[3,3]);
  text(c,'固定入口',timeX(stop),clockEnd+9,'#ffe0a0',9);
 }
 text(c,(v.mode==='fixed'?'固定谱面':v.mode==='control'?'单项对照':'当前写入')+' · 上下声部',left,clockStart+13,'#e7ddce',10,'left');
 for(const [k,y]of Object.entries(yn)){
  text(c,k==='upper'?'上':'下',left-7,y+4,'#e1e4d9',10,'right');
  path(c,[[left,y],[right,y]],null,'#718993');
 }
 for(const n of actual??[]){
  const x=timeX(n.atMs),end=timeX(n.atMs+n.durationMs),y=yn[n.part],ink=n.part==='upper'?'#a5e5d4':'#eecc95',sel=n.id===v.note;
  const playing=sounds.some(e=>e.noteId===n.id&&e.voice==='direct');
  path(c,[[x,y],[end,y]],null,playing?'#fff2b6':ink,sel?6:4);
  dot(c,x,y,sel?3.6:2.4,ink,sel?'#fff1ba':null);
 }
 for(const e of (v.plan?.events??[]).filter(o=>o.voice==='reflection')){
  const y=yn[e.part]+5,x=timeX(e.atMs),end=timeX(e.atMs+e.durationMs),active=sounds.includes(e);
  path(c,[[x,y],[end,y]],null,active?'#ffcf91':'#d2a66988',active?2.2:1,[3,3]);
 }
 if(Number.isFinite(v.playMs)){
  const x=timeX(clamp(v.playMs,0,s.durationMs));path(c,[[x,clockStart+17],[x,clockEnd+3]],null,'#fff1b8',1.3);
 }
 for(const t of p.notesRail)chip(c,t,t.value.toUpperCase(),t.value===v.note,v.edited?.includes(t.value));
 for(const q of p.valueRail)chip(c,q,v.valueLabel(q.value),q.value===v.value);
 text(c,'谱片可预选 · 数值写入才改变草稿',w/2,h-9,'#f3dfc1',10);
}
