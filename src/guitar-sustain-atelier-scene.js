const hues=['#edc58c','#a8d8d1','#d5bcf5','#acd2a7'];
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
function hit(kind,value,x,y,w=44,h=44){
 return {kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
}
export function projectGuitarSustain(w,h,study,{tool='position',page=null}={}){
 const top=65,bottom=Math.min(h-129,337),dy=(bottom-top)/5;
 const bounds={left:68,right:w-23,top,bottom};
 const stringTargets=study.strings.map((s,i)=>({...hit('string',s.id,31,top+i*dy),row:i}));
 const values=tool==='release'?study.releaseTicks:Array.from({length:Math.max(15,study.window.maxFret)+1},(_,i)=>i);
 const count=Math.max(3,Math.min(8,Math.floor((w-25)/49))),pages=Math.max(1,Math.ceil(values.length/count));
 const def=tool==='release'?0:Math.floor(study.window.minFret/count);
 const shown=clamp(Number.isInteger(page)?page:def,0,pages-1),now=values.slice(shown*count,shown*count+count);
 const step=Math.min(69,Math.floor((w-23)/count)),cx=w/2;
 const choiceTargets=now.map((value,i)=>({...hit(tool==='release'?'release':'fret',value,cx+(i-(now.length-1)/2)*step,h-76),index:i}));
 const nav=pages>1?[hit('page',-1,cx-75,h-23,59),hit('page',1,cx+75,h-23,59)]:[];
 return {w,h,tool,count,pages,page:shown,bounds,stringTargets,choiceTargets,nav,targets:[...stringTargets,...choiceTargets,...nav]};
}
export function hitGuitarSustain(p,x,y){
 return p.targets.find(t=>t.left<=x&&x<=t.right&&t.top<=y&&y<=t.bottom)??null;
}
function path(c,pts,fill,stroke,width=1,dash=[]){
 c.beginPath();for(let i=0;i<pts.length;i++)(i?c.lineTo:c.moveTo).call(c,pts[i][0],pts[i][1]);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
}
function label(c,s,x,y,ink='#f9e9cb',size=12,max=500){
 c.font='600 '+size+'px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;c.fillText(s,x,y,max);
}
function oval(c,x,y,rx,ry,fill,stroke){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);
 if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function button(c,t,copy,selected,focus){
 c.fillStyle=selected?'#f1ce93':'#38515b';c.fillRect(t.left,t.top,t.w,t.h);
 c.strokeStyle=focus?'#fff1b7':'#819a9f';c.strokeRect(t.left+.5,t.top+.5,t.w-1,t.h-1);
 label(c,copy,t.x,t.y,selected?'#2b313e':'#e4eacd',12,t.w-4);
}
export function drawGuitarSustain(c,p,study,draft,{note,tool,pendingPosition,pendingRelease,focus,report}){
 const {w,h,bounds,nav}=p,{left,right,top,bottom}=bounds;
 const base=c.createLinearGradient(0,0,w,h);base.addColorStop(0,'#314f59');base.addColorStop(.54,'#1d373e');base.addColorStop(1,'#20283c');
 c.fillStyle=base;c.fillRect(0,0,w,h);
 const halo=c.createRadialGradient(w*.45,h*.42,7,w*.45,h*.42,w*.75);
 halo.addColorStop(0,'#c9ae722d');halo.addColorStop(1,'#c9ae7200');
 c.fillStyle=halo;c.fillRect(0,0,w,h);
 const x=(t,row=0)=>left+(right-left)*t/study.maxTick+(row-2.5)*1.45;
 const shifted=(t,row)=>[x(t,row),p.stringTargets[row].y];
 path(c,[[left-16,top-18],[right+2,top-19],[right+14,bottom+17],[left-8,bottom+19]],'#36535a','#a2a68b');
 path(c,[[left-15,bottom+18],[right+14,bottom+17],[right+9,bottom+25],[left-17,bottom+29]],'#243a4b','#637f82');
 for(let t=0;t<=study.maxTick;t++){
  path(c,[[x(t)-0.5,top-18],[x(t,5),bottom+17]],null,t%2?'#62858a65':'#4a7178',1);
  label(c,String(t),x(t,0),top-33,'#cddcce',10,24);
 }
 for(const [r,s] of p.stringTargets.entries()){
  const y=s.y;
  path(c,[[x(0,r)-8,y],[x(study.maxTick,r)+7,y]],null,r<3?'#d6c89e':'#b8cfd1',2.2-.22*r);
  button(c,s,String(s.value),pendingPosition.string===s.value,focus?.kind==='string'&&focus.value===s.value);
 }
 const original=study.notes[note],active=draft.notes[note],selectedRow=p.stringTargets.findIndex(t=>t.value===pendingPosition.string);
 for(const [i,n] of draft.notes.entries()){
  const row=p.stringTargets.findIndex(t=>t.value===n.string);if(row===-1||n.fret===null)continue;
  const start=study.notes[i].startTick,end=n.releaseTick;
  const a=shifted(start,row),ink=hues[i],actual=report?.notes[i].actualEndTick??null;
  const shown=actual===null?end:actual;
  if(Number.isFinite(shown)&&shown>start)path(c,[a,shifted(shown,row)],null,ink,i===note?8:6);
  if(actual!==null){
   if(actual>start)path(c,[a,shifted(actual,row)],null,'#f7e4bc',3);
   if(actual<end){
    // Draw the absent tail just below its string. A later real note must
    // not paint over the visible evidence that this earlier tone ended.
    const z=shifted(actual,row),close=shifted(end,row),ghostY=z[1]+12;
    path(c,[z,[z[0],ghostY]],null,'#e9a888',1);
    path(c,[[z[0],ghostY],[close[0],ghostY]],null,'#f5b289',2,[4,3]);
    label(c,'×',z[0],z[1]-10,'#ffca9b',11);
   }
  }
  oval(c,a[0],a[1],8,7,'#302d3d',ink);label(c,String(i+1),a[0],a[1],ink,9);
 }
 if(tool==='release'&&Number.isInteger(pendingRelease)){
  const a=selectedRow>=0?selectedRow:p.stringTargets.findIndex(t=>t.value===active.string);
  const row=a>=0?a:2,y=p.stringTargets[row].y;
  path(c,[[x(pendingRelease,0),top-16],[x(pendingRelease,5),bottom+13]],null,'#ffda9c',1.4,[3,4]);
  if(pendingRelease>=original.startTick)oval(c,x(pendingRelease,row),y,5,4,'#ffe7aa');
 }
 const markerLine=h-107;
 path(c,[[11,markerLine],[w-11,markerLine]],null,'#718c91');
 label(c,(tool==='release'?'松弦刻（写入后生效）':'品位（写入后生效）')+' · 音位 '+(note+1),w/2,markerLine-9,'#ffe1a4',11,w-22);
 for(const t of p.choiceTargets){
  const selected=t.kind==='fret'?pendingPosition.fret===t.value:pendingRelease===t.value;
  button(c,t,t.kind==='fret'?(t.value===0?'0 空弦':t.value+' 品'):t.value+' 刻',selected,focus?.kind===t.kind&&focus.value===t.value);
 }
 for(const t of nav)button(c,t,t.value<0?'前一窗':'后一窗',false,false);
 label(c,(p.page+1)+' / '+p.pages,w/2,h-23,'#d2dfd8',11);
}
