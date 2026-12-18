import {WINDOWS} from './restoration-bench-model.js';
const vec=(x,y,z)=>[x,y,z];
function shape(ctx,pts,fill,stroke,width=1,closed=true){
  ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function projection(w,h){
  const c=Math.cos(.59),s=Math.sin(.59),f=Math.min(w*1.28,h*2.01);
  return ([x,y,z])=>{
    const a=y-12.3,b=z+17.8,d=b*c-a*s;
    return [w*.5+x*f/d,h*.91-(a*c+b*s)*f/d];
  };
}
const coords=(i)=>({x:(i%5-2)*3.28,z:[16.1,10.1,4.1][Math.floor(i/5)]});
export function repairTargets(w,h){
  const p=projection(w,h);
  return Array.from({length:WINDOWS},(_,i)=>{
    const {x,z}=coords(i);
    return {i,center:p(vec(x,.57,z)),area:[vec(x-1.47,.48,z-1.03),vec(x+1.47,.48,z-1.03),
      vec(x+1.44,.48,z+1.01),vec(x-1.44,.48,z+1.01)].map(p)};
  });
}
function pointIn(x,y,area){
  let hit=false;
  for(let i=0,j=area.length-1;i<area.length;j=i++){
    const [a,b]=area[i],[c,d]=area[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
function room(ctx,p,w,h){
  const grad=ctx.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#232737');grad.addColorStop(.56,'#394755');grad.addColorStop(1,'#232d3a');
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  const fog=ctx.createRadialGradient(w*.5,h*.27,0,w*.5,h*.27,w*.58);
  fog.addColorStop(0,'#cbb58860');fog.addColorStop(1,'#768b8c00');ctx.fillStyle=fog;ctx.fillRect(0,0,w,h);
  const face=(pts,fill,stroke,width)=>shape(ctx,pts.map(p),fill,stroke,width);
  const line=(pts,stroke,width)=>shape(ctx,pts.map(p),null,stroke,width,false);
  face([vec(-15,0,-2),vec(15,0,-2),vec(13,0,23),vec(-13,0,23)],'#26343f','#6f8291');
  for(let x=-15;x<=15;x+=1.6)line([vec(x,.01,-2),vec(x,.01,23)],'#455563',.8);
  for(let z=-2;z<=23;z+=1.5)line([vec(-15,.01,z),vec(15,.01,z)],'#435262',.8);
  for(const sign of [-1,1]){
    const x=sign*10.7;
    face([vec(x,0,.4),vec(x,0,22),vec(x,8.5,22),vec(x,8.5,.4)],'#3b4857','#6f7c87');
    for(let z=1;z<22;z+=3.6){
      line([vec(x-sign*.11,0,z),vec(x-sign*.11,8.3,z)],'#7d9396',2.1);
      line([vec(x-sign*.19,4.3,z+.23),vec(x-sign*.19,6.2,z+.23)],'#dbbb8f',1.4);
    }
  }
  face([vec(-10,0,21.6),vec(10,0,21.6),vec(10,6.2,21.6),vec(-10,6.2,21.6)],'#3c5962','#8ea498');
  for(let x=-9;x<=9;x+=1.08)line([vec(x,1.1,21.48),vec(x,5.95-Math.abs(x)*.102,21.48)],'#788e8b',1.55);
  for(const z of [4.1,10.1,16.1]){
    face([vec(-8.53,.12,z-1.15),vec(8.53,.12,z-1.15),vec(8.53,.12,z+1.16),vec(-8.53,.12,z+1.16)],'#344c58','#92a49a',1.13);
    line([vec(-8.49,.14,z-.99),vec(8.49,.14,z-.99)],'#d5ac84',1.08);
  }
}
function tile(ctx,p,hit,state,w){
  const selected=state.selected===hit.i,marked=state.marked.includes(hit.i),{x,z}=coords(hit.i);
  const front=[vec(x-1.47,.14,z-1.03),vec(x+1.47,.14,z-1.03),vec(x+1.47,.48,z-1.03),vec(x-1.47,.48,z-1.03)];
  shape(ctx,front.map(p),'#243747','#7b9299');
  shape(ctx,hit.area,marked?'#597c76':selected?'#795e51':'#3d5364',selected?'#ffe1aa':marked?'#c5edda':'#91a5a4',selected?1.96:1.04);
  const level=Math.min(.96,Math.max(.02,(state.peaks[hit.i]??0)*2.7));
  const [u,bottom]=p(vec(x+.86,.54,z+.67)),[,top]=p(vec(x+.86,.54+level*.98,z+.67));
  shape(ctx,[[u,bottom],[u,top]],null,marked?'#ffe6a5':'#b3d5cc',2.35,false);
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font=`790 ${Math.max(9,Math.min(16,Math.round(w*.028)))}px system-ui`;
  ctx.fillStyle=selected?'#fff4c8':'#ecf0e5';ctx.fillText(String(hit.i+1).padStart(2,'0'),hit.center[0],hit.center[1]+1);
}
export function mountRestoration(canvas,select){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native equivalent */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView,bg=canvas.ownerDocument.createElement('canvas');
  let cache;try{cache=bg.getContext('2d',{alpha:false});}catch{/* direct render */}
  let state,w=0,h=0,dpr,p,targets;
  function draw(resize=false){
    if(!state)return;
    if(!w||resize){
      const b=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(b.width)),height=Math.max(1,Math.round(b.height)),density=Math.min(2,win.devicePixelRatio||1,1600/width);
      if(width!==w||height!==h||density!==dpr){
        w=width;h=height;dpr=density;p=projection(w,h);targets=repairTargets(w,h);
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
        if(cache){bg.width=canvas.width;bg.height=canvas.height;cache.setTransform(dpr,0,0,dpr,0,0);room(cache,p,w,h);}
      }
    }
    if(cache)ctx.drawImage(bg,0,0,w,h);else room(ctx,p,w,h);
    for(const hit of targets)tile(ctx,p,hit,state,w);
  }
  canvas.addEventListener('pointerdown',(event)=>{
    if(!targets||event.button!==0||event.isPrimary===false)return;
    const b=canvas.getBoundingClientRect(),x=(event.clientX-b.left)*w/b.width,y=(event.clientY-b.top)*h/b.height;
    const hit=targets.find(node=>pointIn(x,y,node.area));
    if(hit){event.preventDefault();select(hit.i);}
  });
  const resize=()=>draw(true);
  if(win.ResizeObserver)new win.ResizeObserver(resize).observe(canvas);else win.addEventListener('resize',resize);
  return {render(next){state=next;draw();}};
}
