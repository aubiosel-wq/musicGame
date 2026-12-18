const v=(x,y,z)=>[x,y,z];
function draw(ctx,pts,fill,stroke,width=1,closed=true){
  ctx.beginPath();
  pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function view(w,h){
  const eye=14.1,pitch=.57,c=Math.cos(pitch),s=Math.sin(pitch),f=Math.min(w*1.42,h*2.39);
  return ([x,y,z])=>{
    const a=y-eye,b=z+15.5,depth=b*c-a*s;
    return [w*.5+x*f/depth,h*.63-(a*c+b*s)*f/depth];
  };
}
const curve=(beat,dx=0,y=.115)=>v(Math.sin(beat*.42-.54)*2.1+dx,y,4.2+beat*.99);
function circle(x,y,z,r){
  return Array.from({length:28},(_,i)=>{
    const theta=i*Math.PI/14;return v(x+r*Math.cos(theta),y,z+r*.68*Math.sin(theta));
  });
}
function world(ctx,p,w,h){
  const g=ctx.createLinearGradient(0,0,w,h);
  g.addColorStop(0,'#141a2b');g.addColorStop(.54,'#2c3543');g.addColorStop(1,'#192b31');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(w*.53,h*.28,2,w*.53,h*.28,w*.52);
  glow.addColorStop(0,'#5aa99854');glow.addColorStop(1,'#5aa99800');
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  const face=(pts,fill,border,width)=>draw(ctx,pts.map(p),fill,border,width);
  const line=(pts,border,width)=>draw(ctx,pts.map(p),null,border,width,false);
  face([v(-16,0,-3),v(16,0,-3),v(12,0,29),v(-12,0,29)],'#1e2c39','#56707f');
  for(let x=-15;x<=15;x+=1.55)line([v(x,0,-3),v(x,0,29)],'#344954',.78);
  for(let z=-3;z<=29;z+=1.48)line([v(-15,0,z),v(15,0,z)],'#3a5159',.8);
  for(const sign of [-1,1]){
    const x=8.8*sign;
    face([v(x,0,-1),v(x,0,26),v(x,5.7,26),v(x,5.7,-1)],'#233441','#506676');
    for(let z=.2;z<=24;z+=3.3){
      line([v(x,0,z),v(x,5.7,z)],'#748b91',2.8);
      line([v(x-sign*.13,2.3,z+.12),v(x-sign*.13,4.9,z+.12)],'#b0aa8b',.9);
    }
    line([v(x,3.3,-1),v(x,3.3,26)],'#708c86',1.35);
  }
  face([v(-8.5,.2,24.1),v(8.5,.2,24.1),v(8.5,5.7,24.1),v(-8.5,5.7,24.1)],'#263542','#587784');
  for(const sign of [-1,1]){
    const x=5.7*sign,z=20.8;
    face([v(x-1.8,.1,z),v(x+1.8,.1,z),v(x+1.5,.37,z+2),v(x-1.5,.37,z+2)],'#514b4c','#ad9187');
    for(let k=-1;k<=1;k++){
      const x2=x+k*.94;
      face([v(x2-.34,1.1,z),v(x2+.34,1.1,z),v(x2+.32,1.62,z),v(x2-.32,1.62,z)],'#596e77','#94ada3');
      line([v(x2,.25,z+.04),v(x2,1.1,z+.04)],'#b5b897',1.65);
      face(circle(x2,.29,z+.45,.40),'#99756b','#caac9b');
    }
  }
  const arch=[v(-3,.2,24),v(-3,2.7,24),v(-2.4,3.7,24),v(0,4.35,24),v(2.4,3.7,24),v(3,2.7,24),v(3,.2,24)];
  face(arch,'#3b5f65','#9cb9af',2.25);
  const rim=arch.map(([x,y,z])=>v(x*.82,y*.88,z-.06));
  face(rim,'#263945','#819f95',1.12);
  for(let i=-2;i<=2;i++)line([v(i*.72,.25,23.9),v(i*.58,3.5-Math.abs(i)*.30,23.9)],'#638a88',1.25);
}
function pathway(ctx,p,exercise,beat){
  const face=(pts,fill,border,width)=>draw(ctx,pts.map(p),fill,border,width);
  const line=(pts,border,width)=>draw(ctx,pts.map(p),null,border,width,false);
  const rail=Array.from({length:73},(_,i)=>i/4);
  face([...rail.map(b=>curve(b,-.74)),...rail.map(b=>curve(b,.74)).reverse()],'#3c5160ab','#839f9a',1.15);
  line(rail.map(b=>curve(b,-.66,.142)),'#c4ae8a',1.14);
  line(rail.map(b=>curve(b,.66,.142)),'#c4ae8a',1.14);
  for(let k=0;k<18;k++)line([curve(k,-.56,.15),curve(k,.56,.15)],k<2?'#97a7ab':'#80aeaa',.8);
  for(const {beat:b} of exercise){
    const [x,y,z]=curve(b);
    face(circle(x,y+.025,z,1.05),'#846d5e95','#f3cb9f',1.45);
    line([v(x-1.12,.15,z),v(x-1.12,1.54,z),v(x+1.12,1.54,z),v(x+1.12,.15,z)],'#fabd88',1.5);
  }
  if(!Number.isFinite(beat))return;
  const [x,,z]=curve(beat);
  face(circle(x,.19,z,.76),'#b6e7c55a','#efffd3',1.18);
  const [screenX,screenY]=p(v(x,.66,z));
  const strength=Math.max(4,(p(v(x+1,.66,z))[0]-screenX)*.31);
  const pulse=ctx.createRadialGradient(screenX,screenY,0,screenX,screenY,strength*2.9);
  pulse.addColorStop(0,'#ffedbd');pulse.addColorStop(.33,'#baf3d8aa');pulse.addColorStop(1,'#abefdc00');
  ctx.fillStyle=pulse;ctx.fillRect(screenX-strength*2.9,screenY-strength*2.9,strength*5.8,strength*5.8);
  ctx.beginPath();ctx.arc(screenX,screenY,strength,0,2*Math.PI);ctx.fillStyle='#e8ffde';ctx.fill();
}
function entryTarget(p){
  const [x,y]=p(v(0,.56,3.3)),[edge]=p(v(1,.56,3.3));
  const r=Math.max(23,(edge-x)*1.7);
  return {x,y,r,ry:Math.max(22,r*.64),scale:edge-x};
}
export const tempoEntryTarget=(w,h)=>entryTarget(view(w,h));
function pad(ctx,p,armed,played){
  const x=0,z=3.3;
  draw(ctx,circle(x,.14,z,2.0).map(p),'#152632','#527785',1.05);
  draw(ctx,circle(x,.48,z,1.68).map(p),played?'#c49466':armed?'#345e5e':'#344653',played?'#fff1cb':armed?'#b7edde':'#9daeae',1.46);
  const target=entryTarget(p),font=Math.min(17,Math.max(10,target.scale*.66));
  ctx.font=`800 ${font}px system-ui`;ctx.fillStyle='#f8eacb';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('入场',target.x,target.y+1);
  return target;
}
export function mountTempoScene(canvas,onCue){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native entry remains equivalent */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView,bg=canvas.ownerDocument.createElement('canvas');
  let cached;try{cached=bg.getContext('2d',{alpha:false});}catch{/* main canvas still works */}
  let data,w=0,h=0,dpr,p,target;
  function redraw(resize=false){
    if(!data)return;
    if(!w||resize){
      const b=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(b.width)),height=Math.max(1,Math.round(b.height));
      const density=Math.min(2,win.devicePixelRatio||1,1600/width);
      if(w!==width||h!==height||dpr!==density){
        w=width;h=height;dpr=density;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);p=view(w,h);
        ctx.setTransform(dpr,0,0,dpr,0,0);
        if(cached){bg.width=canvas.width;bg.height=canvas.height;cached.setTransform(dpr,0,0,dpr,0,0);world(cached,p,w,h);}
      }
    }
    if(cached)ctx.drawImage(bg,0,0,w,h);else world(ctx,p,w,h);
    if(data.guided)pathway(ctx,p,data.targets,data.beat);
    target=pad(ctx,p,data.armed,data.played);
    if(data.guided&&Number.isFinite(data.beat))canvas.dataset.beat=data.beat.toFixed(5);
    else delete canvas.dataset.beat;
  }
  canvas.addEventListener('pointerdown',(event)=>{
    if(!target||event.button!==0||event.isPrimary===false)return;
    const b=canvas.getBoundingClientRect(),x=(event.clientX-b.left)*w/b.width,y=(event.clientY-b.top)*h/b.height;
    if(Math.abs(x-target.x)<=target.r&&Math.abs(y-target.y)<=target.ry){event.preventDefault();onCue(event);}
  });
  const resize=()=>redraw(true);
  if(win.ResizeObserver)new win.ResizeObserver(resize).observe(canvas);
  else win.addEventListener('resize',resize);
  return {render(dataNext){data=dataNext;redraw();}};
}
