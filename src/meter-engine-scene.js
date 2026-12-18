import { BAR,SIZE } from './meter-engine-model.js';
const P=(x,y,z)=>[x,y,z];
function trace(ctx,points,fill,stroke,width=1,close=true){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if(close)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
const cell=(i)=>({x:(i%BAR-2.5)*2.66,z:i<BAR?12:4.7});
function lens(w,h){
  const angle=.54,c=Math.cos(angle),s=Math.sin(angle),f=Math.min(w*1.07,h*1.95);
  const p=([x,y,z])=>{
    const vertical=y-10.6,forward=z+11.5,depth=forward*c-vertical*s;
    return [w*.5+f*x/depth,h*.59-f*(vertical*c+forward*s)/depth];
  };
  return p;
}
export function meterTileTargets(w,h){
  const project=lens(w,h);
  return Array.from({length:SIZE},(_,i)=>{
    const {x,z}=cell(i),[u,v]=project(P(x,.54,z));
    const spacing=project(P(x+2.66,.54,z))[0]-u;
    return {i,x:u,y:v,halfX:spacing*.48,halfY:Math.max(16,spacing*.51)};
  });
}
function stage(ctx,p,w,h){
  const bg=ctx.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,'#242332');bg.addColorStop(.44,'#171f2a');bg.addColorStop(1,'#141b25');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const fog=ctx.createRadialGradient(w*.55,h*.20,1,w*.55,h*.20,w*.7);
  fog.addColorStop(0,'#47999161');fog.addColorStop(1,'#3a6d7500');
  ctx.fillStyle=fog;ctx.fillRect(0,0,w,h);
  const plane=(points,fill,stroke,width,close)=>trace(ctx,points.map(p),fill,stroke,width,close);
  plane([P(-12,0,1),P(12,0,1),P(12,0,22),P(-12,0,22)],'#202d3a','#597377');
  for(let x=-12;x<=12;x+=1.33)plane([P(x,.01,1),P(x,.01,22)],null,'#394e5c',.8,false);
  for(let z=1;z<=22;z+=1.55)plane([P(-12,.01,z),P(12,.01,z)],null,'#394e5c',.8,false);
  const walls=['#273844','#334852'];
  for(const side of [-1,1]){
    const x=side*9.6;
    plane([P(x,0,2.5),P(x,0,21),P(x,5.1,21),P(x,5.1,2.5)],walls[0],'#59817c');
    plane([P(x,3.6,2.5),P(x,3.6,21),P(x,4,21),P(x,4,2.5)],walls[1],'#6a9183');
    for(const z of [4,7.8,11.6,15.4,19.2]){
      plane([P(x-side*.18,.25,z),P(x-side*.18,4.8,z)],null,'#92a58d',3.2,false);
    }
  }
  for(const row of [12,4.7]){
    plane([P(-8.6,.19,row-1.22),P(8.6,.19,row-1.22),P(8.6,.3,row+1.22),P(-8.6,.3,row+1.22)],'#374e5b','#86a6a0',1.4);
    plane([P(-8.6,.31,row),P(8.6,.31,row)],null,'#a9c2a8',1.8,false);
    plane([P(-8.6,.23,row-1.02),P(8.6,.23,row-1.02)],null,'#ad8969',1.2,false);
  }
}
function tile(ctx,p,i,hit,note,data){
  const {x,z}=cell(i),on=data.beats.has(i),sync=data.marks.has(i),guide=data.guide.has(i);
  const lower=(y)=>[P(x-1.08,y,z-.7),P(x-.78,y,z-.99),P(x+.78,y,z-.99),P(x+1.08,y,z-.7),
    P(x+1.03,y,z+.65),P(x+.7,y,z+.87),P(x-.7,y,z+.87),P(x-1.03,y,z+.65)];
  const traceWorld=(points,fill,stroke,width,close)=>trace(ctx,points.map(p),fill,stroke,width,close);
  const bottom=lower(.27),top=lower(.51),rim=sync?'#ffe2aa':on?'#a6f0d6':guide?'#aeb9c4':'#72939e';
  traceWorld([bottom[1],bottom[2],bottom[3],top[3],top[2],top[1]],'#253749',rim,.8);
  traceWorld(top,sync?'#a05839':on?'#2f806f':note?'#466675':'#2c4350',rim,(sync||on)?1.8:1.1);
  if(on){
    traceWorld([P(x-1.06,.53,z+.57),P(x-1.06,1.68,z+.57),P(x+1.06,1.68,z+.57),P(x+1.06,.53,z+.57)],
      '#9bf6d42b','#b5f3d4',1.15,false);
    traceWorld([P(x-.91,1.68,z+.57),P(x+.91,1.68,z+.57)],null,'#ceffeb',1.75,false);
  }
  if(note&&note.len===2){
    traceWorld([P(x,.53,z-.13),P(x+.61,.53,z-.13),P(x+.76,.53,z+.03),P(x+.61,.53,z+.2),P(x,.53,z+.2)],'#d7c4a4',null,.9);
  }
  if(guide){
    ctx.setLineDash([2,3]);
    traceWorld([P(x-.9,.525,z-.74),P(x+.9,.525,z-.74),P(x+.92,.525,z+.67),P(x-.92,.525,z+.67)],null,'#e8efec',1.55);
    ctx.setLineDash([]);
  }
  const size=Math.round(Math.max(11,Math.min(16,hit.halfX*.83)));
  ctx.fillStyle=note?'#fef0d6':'#d1dde1';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`800 ${size}px system-ui`;
  ctx.fillText(String(i+1),hit.x,hit.y);
}
export function mountMeterScene(canvas,choose){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native draft remains equivalent */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView;
  let data,targets=[],w=0,h=0,dpr;
  function draw(){
    if(!data)return;
    const b=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(b.width)),height=Math.max(1,Math.round(b.height));
    const density=Math.min(2,win.devicePixelRatio||1,1600/width);
    if(w!==width||h!==height||dpr!==density){
      w=width;h=height;dpr=density;
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
      targets=meterTileTargets(w,h);
    }
    const p=lens(w,h);
    stage(ctx,p,w,h);
    const notes=new Map(data.notes.map((note)=>[note.at,note]));
    for(const hit of targets)tile(ctx,p,hit.i,hit,notes.get(hit.i),data);
  }
  canvas.addEventListener('click',(e)=>{
    const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*w/b.width,y=(e.clientY-b.top)*h/b.height;
    const hit=targets.find((t)=>Math.abs(x-t.x)<=t.halfX&&Math.abs(y-t.y)<=t.halfY);
    if(hit)choose(hit.i);
  });
  if(win.ResizeObserver)new win.ResizeObserver(draw).observe(canvas);
  else win.addEventListener('resize',draw);
  return {render(next){data=next;draw();}};
}
