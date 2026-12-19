const accent=['#ffcb94','#b4dfcf','#d8c3f3'];
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
function target(x,y,w=44,h=44){
 return {x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
}
export function projectGuitarBoard(w,h,study,{position='low',page=null}={}){
 const strings=study.strings,window=study.windows.find(a=>a.id===position)??study.windows[0];
 const max=Math.max(...study.windows.map(x=>x.maxFret)),count=Math.max(3,Math.min(8,Math.floor((w-52)/49)));
 const pages=Math.ceil((max+1)/count),view=clamp(Number.isInteger(page)?page:Math.floor(window.minFret/count),0,pages-1);
 const frets=Array.from({length:Math.min(count,max+1-view*count)},(_,i)=>view*count+i);
 const x0=w*.548,step=Math.min(70,(w-52)/count),y0=Math.max(82,Math.min(105,h*.185));
 const dy=(Math.min(y0+5*56,h-110)-y0)/5;
 const cells=strings.flatMap((string,i)=>frets.map((fret,k)=>{
  const x=x0+(k-(frets.length-1)/2)*step+(i-2.5)*2.2,y=y0+i*dy;
  return {kind:'cell',string:string.id,fret,row:i,col:k,...target(x,y),inWindow:fret>=window.minFret&&fret<=window.maxFret};
 }));
 const nav=pages>1?[
  {kind:'page',value:-1,...target(w/2-78,h-46,62),label:'更低品'},
  {kind:'page',value:1,...target(w/2+78,h-46,62),label:'更高品'},
 ]:[];
 return {w,h,x0,y0,dy,step,count,pages,page:view,frets,cells,nav,targets:[...cells,...nav],window};
}
export function hitGuitarBoard(layout,x,y){
 return layout.targets.find(t=>t.left<=x&&x<=t.right&&t.top<=y&&y<=t.bottom)??null;
}
function path(ctx,pts,fill,stroke,width=1){
 ctx.beginPath();for(let i=0;i<pts.length;i++)(i?ctx.lineTo:ctx.moveTo).call(ctx,pts[i][0],pts[i][1]);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function oval(ctx,x,y,rx,ry,fill,stroke){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function label(ctx,str,x,y,c='#f9e4c3',size=13,max){
 ctx.font='600 '+size+'px system-ui';ctx.fillStyle=c;ctx.textAlign='center';ctx.textBaseline='middle';
 if(max)ctx.fillText(str,x,y,max);else ctx.fillText(str,x,y);
}
function rect(ctx,t,fill,stroke){
 ctx.fillStyle=fill;ctx.fillRect(t.left,t.top,t.w,t.h);
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.strokeRect(t.left+.5,t.top+.5,t.w-1,t.h-1);}
}
export function drawGuitarBoard(ctx,g,meta,draft,view){
 const {w,h,x0,y0,dy,step,frets}=g,display=view.position==='high'?draft.voicings[1]:draft.voicings[0];
 const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#583d4c');bg.addColorStop(.45,'#332739');bg.addColorStop(1,'#202639');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const glow=ctx.createRadialGradient(x0,y0+120,4,x0,y0+120,Math.max(120,w*.75));
 glow.addColorStop(0,'#ebaa6745');glow.addColorStop(1,'#c5916500');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 const maxDX=(frets.length-1)*step/2,right=Math.min(w-15,x0+maxDX+step*.48),left=Math.max(38,x0-maxDX-step*.5),tail=y0+5*dy;
 path(ctx,[[left-21,y0-21],[right+5,y0-19],[right+10,tail+28],[left-10,tail+34]],'#281e31','#a58285');
 path(ctx,[[left-18,y0-28],[right,y0-27],[right+9,tail+21],[left-9,tail+25]],'#6b4643','#ce9b74');
 path(ctx,[[left-13,y0-21],[right-3,y0-21],[right+8,tail+14],[left-4,tail+14]],'#604047','#83574e');
 for(let i=0;i<14;i++){
  const y=y0-15+i*(tail-y0+24)/14;
  path(ctx,[[left-10,y],[x0-19,y+Math.sin(i)*2],[right+4,y+1]],null,i%2?'#aa80624c':'#dcc09431');
 }
 for(const [i,fret] of frets.entries()){
  const x=x0+(i-(frets.length-1)/2)*step,
   begin=x-5.5+step*.44,end=x+5.5+step*.44;
  path(ctx,[[begin,y0-19],[end,tail+14]],null,'#d3aa8b',1.6);
  path(ctx,[[begin+2,y0-19],[end+2,tail+14]],null,'#2c2528',1);
  const proper=fret>=g.window.minFret&&fret<=g.window.maxFret;
  label(ctx,fret===0?'0 空弦':String(fret),x-5.5,y0-39,proper?'#ffe1a7':'#c5afb7',fret===0?10:12,step-2);
  if([3,5,7,9,12,15].includes(fret))oval(ctx,x,y0+dy*2.5,4.2,4.2,'#e8b99375');
 }
 for(const [i,s] of meta.strings.entries()){
  const y=y0+i*dy;
  path(ctx,[[left-17,y],[right+7,y]],null,i<3?'#e3cfa5':'#ead6c7',2.3-i*.24);
  label(ctx,String(s.id),17,y,'#fae9c3',13);
  if(w>367)label(ctx,s.pitch??'',37,y,'#d0b6ab',10);
 }
 for(const a of g.cells){
  const picked=view.pending?.string===a.string&&view.pending?.fret===a.fret;
  const focus=view.focus?.string===a.string&&view.focus?.fret===a.fret;
  const notes=display.notes.map((n,i)=>n.string===a.string&&n.fret===a.fret?i:-1).filter(i=>i!==-1);
  if(picked||focus)rect(ctx,a,picked?'#d9af7752':'#53425530','#ffe0a5');
  if(notes.length){
   oval(ctx,a.x,a.y,14,11,'#33283c',accent[notes[0]]);
   label(ctx,notes.map(i=>i+1).join('·'),a.x,a.y,accent[notes[0]],11,25);
  }else if(picked){oval(ctx,a.x,a.y,4.5,4.5,'#ffdb9b');}
 }
 const by=h-79;
 path(ctx,[[12,by],[w-12,by]],null,'#b6988d');
 label(ctx,(view.position==='high'?'B · 高把位':'A · 低把位')+' / 音位 '+(view.voice+1),x0,by+9,'#ffdb9b',11,w-40);
 for(const item of g.nav){
  rect(ctx,item,'#423b53','#b095a5');label(ctx,item.label,item.x,item.y,'#fce6c7',11);
 }
 label(ctx,(g.page+1)+' / '+g.pages,w/2,h-45,'#ead8c1',12);
}
