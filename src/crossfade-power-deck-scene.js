import { fadeGains } from './crossfade-power-deck-model.js';

const teal='#81e9f8', amber='#ffb477', mint='#dcf8ff', silver='#afc9dc';
const font='system-ui,-apple-system,"PingFang SC",sans-serif';
const moduleIds=['linear','equal-power'];
const moduleNames={linear:'线性淡化','equal-power':'等功率淡化'};

export function crossfadeLayout(width,height) {
  const inset=Math.min(24,Math.max(8,width*.065));
  const gap=Math.min(18,Math.max(8,width*.038));
  const w=Math.max(0,(width-2*inset-gap)/2);
  const h=Math.min(96,Math.max(56,height*.233));
  const y=Math.max(0,height-inset-h);
  const modules=moduleIds.map((id,i)=>({id,x:inset+i*(w+gap),y,w,h}));
  const depthX=Math.min(47,width*.105), depthY=Math.min(47,y*.22);
  const start=Math.max(34,width*.13), end=width-start;
  const floor=y-40-depthY/2, amp=Math.max(31,(y-106)*.79);
  const project=(time,depth,gain=0)=>[
    start+(end-start)*time+(depth-.5)*depthX*(.86+.3*time),
    floor+(depth-.5)*depthY*(.86+.26*time)+(time-.5)*10-gain*amp*(.83+.24*time)
  ];
  return {modules,project};
}

export function crossfadeHit(layout,x,y) {
  return layout.modules.find(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h)?.id??null;
}

function path(ctx,points,{stroke,fill,width=1,close=false,dash=[]}={}) {
  if(!points.length)return;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
  if(close)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){
    ctx.lineWidth=width;
    ctx.strokeStyle=stroke;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function round(ctx,x,y,w,h,r,fill,stroke,width=1) {
  if(w<=0||h<=0)return;
  ctx.beginPath();
  ctx.roundRect(x,y,w,h,Math.min(r,w/2,h/2));
  ctx.fillStyle=fill;
  ctx.fill();
  if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
}
function label(ctx,text,x,y,{color=silver,size=12,weight=600,align='left',max}={}) {
  ctx.fillStyle=color;
  ctx.font=weight+' '+size+'px '+font;
  ctx.textAlign=align;
  ctx.textBaseline='middle';
  if(max)ctx.fillText(text,x,y,max);else ctx.fillText(text,x,y);
}

function plotCurve(ctx,curve,point,channel,color,{glow=false,width=2}={}) {
  const points=Array.from({length:33},(_,i)=>point(i/32,channel,fadeGains(curve,i/32)[channel]));
  if(glow)path(ctx,points,{stroke:channel===0?'#83eff93e':'#ffae663e',width:7});
  path(ctx,points,{stroke:color,width});
}

function plotStage(ctx,width,layout,curve) {
  const {project:P}=layout;
  const floor=[P(-.08,-.06),P(1.075,-.06),P(1.075,1.09),P(-.08,1.09)];
  path(ctx,[floor[0],floor[3],floor[2],floor[1]],{close:true,fill:'#060d19'});
  path(ctx,floor.map(([x,y])=>[x,y+7]),{close:true,fill:'#080f1c',stroke:'#263149'});
  path(ctx,floor,{close:true,fill:'#17283c',stroke:'#4e6b86'});
  for(let d=0;d<=4;d++){
    const depth=d/4;
    path(ctx,[P(0,depth),P(1,depth)],{stroke:'#38516e'});
  }
  for(let t=0;t<=8;t++){
    const time=t/8;
    path(ctx,[P(time,-.05),P(time,1.08)],{stroke:'#38516e'});
  }
  const strip=[P(.445,-.06),P(.555,-.06),P(.555,1.09),P(.445,1.09)];
  path(ctx,strip,{close:true,fill:'#a68fed43',stroke:'#b7a9ff'});
  const gate=[P(.5,-.08,0),P(.5,1.1,0),P(.5,1.1,1.03),P(.5,-.08,1.03)];
  path(ctx,gate,{close:true,fill:'#9e89eb1f',stroke:'#b7a8f4',dash:[4,4]});
  [0,1].forEach(channel=>{
    const color=channel===0?teal:amber;
    path(ctx,[P(0,channel),P(1,channel)],{stroke:channel===0?'#4e97ad':'#b57954',width:2});
    const [x0,y0]=P(-.02,channel),[x1,y1]=P(1.01,channel);
    const railLabelX=x0-7;
    label(ctx,channel===0?'A 轨':'B 轨',Math.max(32,railLabelX),y0+(railLabelX<32?-12:1),{align:'right',color,size:11,max:29});
    ctx.beginPath();ctx.arc(x1,y1,2.5,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
    if(!curve)return;
    plotCurve(ctx,curve,P,channel,color,{glow:true,width:3});
    const g=fadeGains(curve,.5)[channel];
    const [x,y]=P(.5,channel,g);
    path(ctx,[P(.5,channel,0),[x,y]],{stroke:color,dash:[3,3]});
    ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
    ctx.strokeStyle='#091322';ctx.lineWidth=1.5;ctx.stroke();
    label(ctx,g.toFixed(3),x+(channel===0?-8:8),y-8,{color,size:11,align:channel===0?'right':'left'});
  });
  path(ctx,[P(0,0,0),P(0,0,1.04)],{stroke:'#628099',dash:[2,4]});
  path(ctx,[P(1,1,0),P(1,1,1.04)],{stroke:'#628099',dash:[2,4]});
  const [x,y]=P(.5,.5,1.04);
  label(ctx,'会合窗',x,y-11,{align:'center',color:'#ddd4ff',size:12,weight:750});
  const labelY=layout.modules[0].y-14;
  label(ctx,'A 主导',P(0,.5)[0],labelY,{align:'center',size:11});
  label(ctx,'B 主导',P(1,.5)[0],labelY,{align:'center',size:11});
  label(ctx,'渐变进度',width/2,labelY,{align:'center',size:11,color:'#dde0f5'});
  if(!curve){
    const [cx,cy]=P(.5,.5,.52);
    round(ctx,cx-50,cy-14,100,28,7,'#111d31','#635b88');
    label(ctx,'尚未装桥',cx,cy,{align:'center',color:'#dfd4fa',size:12});
  }
}

function plotModule(ctx,m,picked,applied) {
  const {id,x,y,w,h}=m;
  const selected=picked===id,latched=applied===id;
  const panel=ctx.createLinearGradient(x,y,x+w,y+h);
  panel.addColorStop(0,selected?'#194158':'#192d44');
  panel.addColorStop(1,selected?'#142f44':'#0e1c2e');
  if(selected)round(ctx,x-3,y-3,w+6,h+6,10,'#254c61');
  round(ctx,x,y,w,h,8,panel,selected?teal:'#607990',selected?2:1);
  const title=moduleNames[id];
  const left=x+8,right=x+w-8;
  label(ctx,title,left,y+13,{color:mint,weight:750,size:w<107?11:13,max:w-16});
  const graphY=y+25, graphH=Math.max(12,h-47);
  const graph=(t,_depth,gain)=>[left+(right-left)*t,graphY+(1-gain)*graphH];
  path(ctx,[graph(.5,0,0),graph(.5,0,1)],{stroke:'#a59add',dash:[2,3]});
  for(let c=0;c<2;c++)plotCurve(ctx,id,graph,c,c===0?teal:amber);
  label(ctx,latched?(selected?'已装 · 选中':'已装入'):(selected?'已选中':'点按选中'),left,y+h-10,{color:latched||selected?teal:silver,size:10,max:w-16});
}

export function paintCrossfade(ctx,width,height,{picked=null,curve=null}={}) {
  const layout=crossfadeLayout(width,height);
  if(width<90||height<100)return layout;
  const bg=ctx.createLinearGradient(0,0,width,height);
  bg.addColorStop(0,'#173047');
  bg.addColorStop(.6,'#111b31');
  bg.addColorStop(1,'#151b2e');
  ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
  ctx.fillStyle='#8fb0cd55';
  for(let row=0;row<6;row++)for(let col=0;col<14;col++){
    const x=10+col*(width-19)/13, y=14+row*21;
    ctx.fillRect(x,y,1,1);
  }
  label(ctx,'A/B · GAIN BRIDGE',14,17,{color:'#a8cde1',size:10,weight:750});
  plotStage(ctx,width,layout,curve);
  for(const m of layout.modules)plotModule(ctx,m,picked,curve);
  return layout;
}
