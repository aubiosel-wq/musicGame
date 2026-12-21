const mint='#8ee8da', copper='#ffc18e', lit='#f1d0ff', subdued='#b5cbe0', near='#ecf7ff';
const font='system-ui,-apple-system,"PingFang SC",sans-serif';

export function ringSidebandLayout(width,height,{lowerChoices,upperChoices}) {
  const edge=Math.min(73,Math.max(28,width*.12));
  const gap=Math.min(17,Math.max(8,width*.042));
  const tileW=(width-edge*2-gap)/2;
  const tileY=124, tileH=54;
  const paths=['add','multiply'].map((value,i)=>({
    axis:'path',value,x:edge+i*(tileW+gap),y:tileY,w:tileW,h:tileH
  }));
  const displayed=[...new Set([...lowerChoices,...upperChoices])].sort((a,b)=>a-b);
  const hz=(f)=>edge+((f-displayed[0])/(displayed.at(-1)-displayed[0]))*(width-2*edge);
  const distance=Math.min(...displayed.slice(1).map((f,i)=>hz(f)-hz(displayed[i])));
  const probeW=Math.max(1,Math.min(69,distance-5));
  const rows=[{axis:'lower',choices:lowerChoices,y:height-133},
    {axis:'upper',choices:upperChoices,y:height-58}];
  const probes=rows.flatMap(({axis,choices,y})=>choices.map(value=>({
    axis,value,x:hz(value)-probeW/2,y,w:probeW,h:46
  })));
  return {edge,paths,rows,probes,targets:[...paths,...probes],hz};
}

export function ringSidebandHit(layout,x,y) {
  return layout.targets.find(t=>x>=t.x && y>=t.y && x<t.x+t.w && y<t.y+t.h)??null;
}

function trace(ctx,points,{fill,stroke,width=1,closed=false,dash=[]}={}) {
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(const p of points.slice(1))ctx.lineTo(...p);
  if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);}
}
function rect(ctx,x,y,w,h,corner,fill,stroke,width=1) {
  if(w<=0||h<=0)return;
  ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(corner,w/2,h/2));
  ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function text(ctx,copy,x,y,{color=near,size=11,weight=650,align='left',max}={}) {
  ctx.font=weight+' '+size+'px '+font;
  ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
  if(max)ctx.fillText(copy,x,y,max);else ctx.fillText(copy,x,y);
}
function dot(ctx,x,y,r,fill,stroke,shape='circle') {
  ctx.beginPath();
  if(shape==='diamond'){
    ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();
  } else ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.2;ctx.stroke();}
}
function pipe(ctx,points,color,{active=true}={}) {
  trace(ctx,points,{stroke:'#101b2b',width:8});
  if(active)trace(ctx,points,{stroke:color+'37',width:7});
  trace(ctx,points,{stroke:color,width:active?2.25:1.1,dash:active?[]:[4,4]});
}
function inputCapsule(ctx,center,y,w,{id,frequency,color,shape}) {
  const x=center-w/2;
  const gradient=ctx.createLinearGradient(x,y,x,y+35);
  gradient.addColorStop(0,'#273e53');gradient.addColorStop(1,'#132439');
  rect(ctx,x+3,y+6,w,35,7,'#0b1525','#3d5368');
  trace(ctx,[[x+w-3,y+2],[x+w+3,y+8],[x+w+3,y+41],[x+w-3,y+34]],{fill:'#102032',stroke:'#41596e',closed:true});
  rect(ctx,x,y,w,35,7,gradient,'#5f8194');
  dot(ctx,x+13,y+17.5,4.2,color,'#f4f8ff',shape);
  text(ctx,id+' '+frequency+' Hz',x+23,y+17.5,{color,weight:760,max:w-28});
  const waveW=w-10, waveX=x+5,waveY=y+52;
  trace(ctx,[[waveX,waveY],[waveX+waveW,waveY]],{stroke:'#4e6982'});
  const cycles=frequency/105;
  const points=Array.from({length:82},(_,i)=>[waveX+waveW*i/81,waveY-5*Math.sin(2*Math.PI*cycles*i/81)]);
  trace(ctx,points,{stroke:color,width:1.45});
}
function junction(ctx,layout,width,draft) {
  const branchY=113, center=width/2;
  for(const p of layout.paths) {
    const {x,y,w,h,value}=p, cx=x+w/2, selected=draft.path===value;
    // The installed module alone completes the signal from the upper bus to the output.
    pipe(ctx,[[center,branchY-5],[center,branchY],[cx,branchY],[cx,y]],selected?mint:'#758aa0',{active:selected});
    pipe(ctx,[[cx,y+h],[cx,y+h+10],[center,y+h+26]],selected?lit:'#758aa0',{active:selected});
    trace(ctx,[[x,y+h-3],[x+w,y+h-3],[x+w+4,y+h+4],[x+4,y+h+4]],{fill:'#0b1829',stroke:'#43617c',closed:true});
    const g=ctx.createLinearGradient(x,y,x+w,y+h);
    g.addColorStop(0,selected?'#2a5559':'#263c53');g.addColorStop(1,selected?'#193e50':'#162438');
    rect(ctx,x,y,w,h,8,g,selected?mint:'#6b869e',selected?2:1);
    const mark=value==='add'?'＋':'×';
    text(ctx,mark,x+15,y+20,{color:selected?mint:near,size:16,weight:850,align:'center',max:17});
    text(ctx,value==='add'?'相加':'相乘',x+27,y+20,{color:selected?mint:near,size:13,weight:760,max:w-34});
    text(ctx,selected?'当前接法':'点按装入',x+10,y+40,{color:selected?mint:subdued,size:10,max:w-20});
  }
  dot(ctx,center,branchY-5,4.8,'#d8c8e8','#f5f0ff','diamond');
  dot(ctx,center,layout.paths[0].y+layout.paths[0].h+26,4.2,draft.path?lit:'#697c8e','#d7e2f1');
}
function outputRail(ctx,layout,width,draft,row) {
  const {axis,y}=row,{edge}=layout,isLower=axis==='lower';
  const col=isLower?mint:lit, selected=isLower?draft.lowerHz:draft.upperHz;
  const top=y-6,left=edge-11,right=width-edge+11,lower=y+39;
  trace(ctx,[[left,top],[right,top],[right-9,lower],[left+9,lower]],{closed:true,fill:'#263850',stroke:'#607893'});
  trace(ctx,[[left+9,lower],[right-9,lower],[right-9,lower+5],[left+9,lower+5]],{closed:true,fill:'#101d31',stroke:'#445d78'});
  trace(ctx,[[left+4,y+14],[right-4,y+14]],{stroke:'#8299ab'});
  const labelY=y-16;
  text(ctx,isLower?'低边带探头':'高边带探头',12,labelY,{color:col,size:12,weight:800});
  const status=selected==null?'未安放':'已安放';
  text(ctx,status,width-12,labelY,{color:selected==null?subdued:col,align:'right',size:10,weight:680});
  for (const p of layout.probes.filter(item=>item.axis===axis)){
    const cx=p.x+p.w/2, isActive=selected===p.value;
    if(isActive){
      // Raised hardware marks a player hypothesis; it never encodes correctness.
      trace(ctx,[[cx+5,y+22],[cx-4,y+13],[cx-4,y-2],[cx+3,y+5]],{stroke:col,fill:'#473c5b',closed:true,width:1.5});
      dot(ctx,cx-4,y-2,4.2,col,'#f9eeff','diamond');
    }
    rect(ctx,p.x,y+4,p.w,35,6,isActive?'#2b4058':'#17283d',isActive?col:'#627e98',isActive?2:1);
    if(isActive)trace(ctx,[[cx-6,y+8],[cx+6,y+8]],{stroke:col,width:2});
    text(ctx,p.value+' Hz',cx,y+22,{color:isActive?col:near,align:'center',weight:isActive?820:650,size:p.w<51?10:11,max:p.w-5});
  }
}

export function paintRingSideband(ctx,width,height,{item,draft}) {
  const layout=ringSidebandLayout(width,height,item);
  const bg=ctx.createLinearGradient(0,0,width,height);
  bg.addColorStop(0,'#203b4b');bg.addColorStop(.58,'#142133');bg.addColorStop(1,'#211d37');
  ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
  for(let y=8;y<height;y+=15)for(let x=8;x<width;x+=17){
    ctx.fillStyle='#b8dcf258';ctx.fillRect(x,y,1,1);
  }
  const lineTop=26, lineBottom=height-12, l=layout.edge/2, r=width-l;
  trace(ctx,[[l+15,lineTop],[r-15,lineTop],[r,lineBottom],[l,lineBottom]],{fill:'#182a3b77',stroke:'#527081',closed:true});
  trace(ctx,[[l+3,lineBottom-3],[r-3,lineBottom-3]],{stroke:'#8e9eb178'});
  text(ctx,'INPUT BUS / A · B',12,15,{color:'#b9d7e6',size:10,weight:800});
  const left=width*.245,right=width*.755,cap=Math.min(135,width*.39),center=width/2;
  for(const [cx,id,hz,color,shape] of [[left,'A',item.aHz,mint,'diamond'],[right,'B',item.bHz,copper,'circle']]){
    pipe(ctx,[[cx,65],[cx,87],[cx*.67+center*.33,99],[center,108]],color);
    inputCapsule(ctx,cx,29,cap,{id,frequency:hz,color,shape});
  }
  junction(ctx,layout,width,draft);
  const lineStart=layout.paths[0].y+layout.paths[0].h+30;
  const outputEnd=layout.rows[0].y-21;
  if(outputEnd>lineStart)pipe(ctx,[[center,lineStart],[center,outputEnd]],draft.path?lit:'#657995',{active:Boolean(draft.path)});
  for(const row of layout.rows)outputRail(ctx,layout,width,draft,row);
  return layout;
}
