const keys=['quarter','triplet-quarter','dotted-quarter'];
const plateName=['四分音符','四分三连音','附点四分音符'];
const signatures=['1 × 旧拍','⅔ × 旧拍','1½ × 旧拍'];
const colors={old:'#8cd5f0',witness:'#ffd28a',choice:'#c4b4ff',new:'#a3f5bc'};
const textColor='#ecf7f5';
const font='system-ui,-apple-system,"PingFang SC",sans-serif';

export function metricPivotLayout(width,height) {
  const inset=Math.max(8,Math.min(20,width*.046));
  const gap=Math.max(6,Math.min(16,width*.029));
  const w=Math.max(0,(width-2*inset-2*gap)/3);
  const h=Math.max(58,Math.min(81,height*.215));
  const y=Math.max(0,height-h-inset);
  return {plates:keys.map((id,i)=>({id,x:inset+i*(w+gap),y,w,h})), floorEnd:y-44};
}
export function metricPivotHit(layout,x,y) {
  return layout.plates.find(p=>x>=p.x&&x<p.x+p.w&&y>=p.y&&y<p.y+p.h)?.id??null;
}

function mark(ctx,t,x,y,{size=12,color=textColor,align='left',bold=false,max}={}) {
  ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
  ctx.font=(bold?'760':'580')+' '+size+'px '+font;
  if(max!=null)ctx.fillText(t,x,y,max);else ctx.fillText(t,x,y);
}
function poly(ctx,points,{fill,stroke,width=1,dash=[],close=false}={}) {
  if(!points.length)return;
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(const p of points.slice(1))ctx.lineTo(...p);
  if(close)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);}
}
function rect(ctx,x,y,w,h,fill,stroke) {
  if(w<1||h<1)return;
  ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(9,w/2,h/2));
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.2;ctx.stroke();}
}
function beacon(ctx,base,color,raise,style) {
  const [x,y]=base;
  poly(ctx,[[x,y],[x,y-raise]],{stroke:color,width:1.6,dash:style==='choice'?[3,2]:[]});
  ctx.beginPath();ctx.ellipse(x,y,4.5,2,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  if(style==='old') {
    rect(ctx,x-3,y-raise-3,6,6,color);
  } else if(style==='witness') {
    poly(ctx,[[x,y-raise-6],[x+5,y-raise],[x,y-raise+6],[x-5,y-raise]],{fill:color,close:true});
  } else if(style==='choice') {
    poly(ctx,[[x,y-raise-5],[x+5,y-raise],[x,y-raise+5],[x-5,y-raise]],{stroke:color,close:true});
  } else {
    ctx.beginPath();ctx.arc(x,y-raise,4.7,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
}

export function paintMetricPivot(ctx,width,height,{
  seamFrame=1,totalFrames=2,
  old=[],witness=[],choice=[],arrival=[],picked=null,applied=null,
}={}) {
  const layout=metricPivotLayout(width,height);
  if(width<90||height<120)return layout;
  const bg=ctx.createLinearGradient(0,0,width,height);
  bg.addColorStop(0,'#183d40');bg.addColorStop(.66,'#102735');bg.addColorStop(1,'#212639');
  ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
  for(let row=0;row<5;row++)for(let col=0;col<14;col++){
    ctx.fillStyle='#a5d8cf4e';ctx.fillRect(11+col*(width-22)/13,13+row*20,1,1);
  }
  const left=Math.max(18,width*.060),right=width-left;
  const depthSize=Math.min(151,Math.max(103,layout.floorEnd-76));
  const front=layout.floorEnd-4;
  const back=front-depthSize;
  const p=(frame,depth,raise=0)=>{
    const t=frame/Math.max(1,totalFrames-1);
    return [left+(right-left)*t,back+depthSize*depth+(t-.5)*14-raise];
  };
  const depth={old:.13,witness:.37,choice:.64,new:.87};
  const outline=[p(0,0),p(totalFrames-1,0),p(totalFrames-1,1),p(0,1)];
  poly(ctx,outline.map(([x,y])=>[x,y+6]),{fill:'#080e17',stroke:'#587b86',close:true});
  poly(ctx,outline,{fill:'#1b3944',stroke:'#6f969b',close:true});
  for(let f=0;f<=10;f++){
    const frame=(totalFrames-1)*f/10;
    poly(ctx,[p(frame,0),p(frame,1)],{stroke:'#436973'});
  }
  const gate=[p(seamFrame,.02),p(seamFrame,.98),p(seamFrame,.98,57),p(seamFrame,.02,57)];
  if(seamFrame>0&&seamFrame<totalFrames)
    poly(ctx,gate,{fill:'#ffe2a126',stroke:'#ffe2a1',dash:[3,3],close:true});
  const [sx,sy]=p(seamFrame,.02,57);
  if(seamFrame>0&&seamFrame<totalFrames)
    mark(ctx,'交接桥头',Math.max(36,Math.min(width-36,sx)),Math.max(32,sy-8),{align:'center',color:'#ffdfa4',bold:true,max:72});
  const rails=[
    {name:'旧拍',id:'old',events:old,raise:9},
    {name:'原工单',id:'witness',events:witness,raise:12},
    {name:'草稿交接',id:'choice',events:choice,raise:13},
    {name:'新拍',id:'new',events:arrival,raise:15},
  ];
  for(const {name,id,events,raise} of rails){
    const z=depth[id], inbound=id==='new';
    const start=inbound?seamFrame:0,end=inbound?totalFrames-1:seamFrame;
    const color=colors[id];
    poly(ctx,[p(start,z),p(end,z)],{stroke:color,width:1.7,dash:id==='choice'?[6,4]:[]});
    const [labelX,labelY]=p(inbound?totalFrames-1:0,z);
    mark(ctx,name,inbound?labelX-10:labelX+10,labelY-14,{color,size:width<320?9.8:12,align:inbound?'right':'left',bold:true,max:52});
    for(const f of events)beacon(ctx,p(f,z),color,raise,id);
  }
  mark(ctx,'共用时间轴',left,22,{color:'#acd8db',size:10});
  mark(ctx,'实际时间 →',right,22,{align:'right',color:'#acd8db',size:10});
  const axis=layout.plates[0].y-23;
  mark(ctx,'桥前：旧脉冲',left,axis,{color:'#c4dadd',size:10});
  mark(ctx,'桥后：新节拍',right,axis,{align:'right',color:'#c4dadd',size:10});
  for(const [i,{id,x,y,w,h}] of layout.plates.entries()){
    const selected=picked===id, installed=applied===id;
    rect(ctx,x,y+3,w,h,'#091b28');
    rect(ctx,x,y,w,h,selected?'#24534b':'#19343e',selected?'#9ff5da':'#638f9a');
    mark(ctx,plateName[i],x+w/2,y+15,{align:'center',bold:true,size:w<88?10:13,max:w-10});
    mark(ctx,signatures[i],x+w/2,y+h/2+1,{align:'center',color:'#d1edf0',size:w<88?10:12,max:w-10});
    mark(ctx,installed?'已装入':selected?'已选中':'点按选中',x+w/2,y+h-11,{align:'center',color:installed||selected?'#a8f8ca':'#9fbbc4',size:9.5,max:w-10});
  }
  return layout;
}
