import {pitchName} from './brass-breath-studio-model.js';
const v=(x,y,z)=>[x,y,z];
function shape(ctx,pts,fill,stroke,width=1,closed=true){
  ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function lens(w,h){
  const c=Math.cos(.56),s=Math.sin(.56),f=Math.min(w*1.25,h*2.08);
  return ([x,y,z])=>{
    const a=y-11.85,b=z+16.5,depth=b*c-a*s;
    return [w*.5+x*f/depth,h*.88-(a*c+b*s)*f/depth];
  };
}
const coord=(i)=>[(i%6-2.5)*2.64,i<6?12.6:4.75];
export function brassTargets(w,h){
  const p=lens(w,h);
  return Array.from({length:12},(_,i)=>{
    const [x,z]=coord(i),center=p(v(x,.67,z));
    const face=[v(x-1.16,.58,z-1.13),v(x+1.16,.58,z-1.13),v(x+1.16,.58,z+1.13),v(x-1.16,.58,z+1.13)].map(p);
    return {i,x,z,center,face};
  });
}
function inside(x,y,area){
  let hit=false;
  for(let i=0,j=area.length-1;i<area.length;j=i++){
    const [a,b]=area[i],[c,d]=area[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
function hall(ctx,p,w,h){
  const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#2d293d');g.addColorStop(.55,'#45565e');g.addColorStop(1,'#2a3644');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const light=ctx.createRadialGradient(w*.48,h*.29,0,w*.48,h*.29,w*.67);
  light.addColorStop(0,'#eac28655');light.addColorStop(1,'#9c967700');ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
  const world=(pts,fill,stroke,width)=>shape(ctx,pts.map(p),fill,stroke,width);
  const line=(pts,stroke,width)=>shape(ctx,pts.map(p),null,stroke,width,false);
  world([v(-15,0,-2),v(15,0,-2),v(12,0,24),v(-12,0,24)],'#2e424d','#748a8b');
  for(let x=-15;x<=15;x+=1.65)line([v(x,.01,-2),v(x,.01,24)],'#4a5c68',.8);
  for(let z=-2;z<=24;z+=1.65)line([v(-15,.01,z),v(15,.01,z)],'#495965',.8);
  for(const direction of [-1,1]){
    const x=direction*10.46;
    world([v(x,0,1),v(x,0,23),v(x,7.25,23),v(x,7.25,1)],'#3c4b57','#778b91');
    for(let z=2;z<22;z+=3.65){
      line([v(x,0,z),v(x,7.25,z)],'#86949a',2.1);
      line([v(x-direction*.15,4.0,z+.24),v(x-direction*.15,6.14,z+.24)],'#ebc392',1.55);
    }
  }
  world([v(-10,0,21.9),v(10,0,21.9),v(10,6.7,21.9),v(-10,6.7,21.9)],'#465e63','#8f9b91');
  for(let x=-8.5;x<=8.5;x+=2.13){
    const pt=[v(x-.86,1.7,21.84),v(x+.86,1.7,21.84),v(x+.86,5.18,21.84),v(x,5.92,21.84),v(x-.86,5.18,21.84)];
    world(pt,'#4c6870','#9bac99');
  }
  for(const z of [4.75,12.6]){
    world([v(-7.97,.12,z-1.22),v(7.97,.12,z-1.22),v(7.97,.12,z+1.22),v(-7.97,.12,z+1.22)],'#435b66','#9eb0a4');
    line([v(-7.85,.14,z-.97),v(7.85,.14,z-.97)],'#b18d72',1.05);
  }
}
function tile(ctx,p,hit,data,w){
  const {i,x,z,face,center}=hit,original=data.room.notes[i],draft=data.notes[i];
  const entry=original.at===data.room.entry,active=data.index===i,edited=original.len!==draft.len;
  const accent=entry?'#baf4d7':active?'#ffe0a5':'#9bb3b2';
  shape(ctx,[v(x-1.16,.19,z-1.13),v(x+1.16,.19,z-1.13),v(x+1.16,.58,z-1.13),v(x-1.16,.58,z-1.13)].map(p),'#2b3d50',accent);
  shape(ctx,face,entry?'#5f8c78':edited?'#8c6959':active?'#655b66':'#485f6b',accent,active||entry?1.96:1.03);
  const d=(fraction)=>p(v(x-1+2*fraction,.624,z+.64));
  shape(ctx,[d(0),d(1)],null,'#b4b6a7',1.17,false);
  shape(ctx,[d(0),d(draft.len/5)],null,edited?'#ffd4a4':'#aadac6',2.66,false);
  const [u,y]=center;
  ctx.font=`760 ${Math.max(8,Math.min(16,Math.round(w*.027)))}px system-ui`;ctx.fillStyle='#f4eedb';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(entry?'入 '+pitchName(original.pitch):pitchName(original.pitch),u,y+1);
}
export function mountBreath(canvas,{select,cut}){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native editor works */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView,bg=canvas.ownerDocument.createElement('canvas');let cache;
  try{cache=bg.getContext('2d',{alpha:false});}catch{/* direct backdrop */}
  let data,w=0,h=0,dpr,p,targets,gesture;
  function draw(resize=false){
    if(!data)return;
    if(!w||resize){
      const box=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(box.width)),height=Math.max(1,Math.round(box.height)),density=Math.min(2,win.devicePixelRatio||1,1600/width);
      if(w!==width||h!==height||dpr!==density){
        w=width;h=height;dpr=density;p=lens(w,h);targets=brassTargets(w,h);
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
        if(cache){bg.width=canvas.width;bg.height=canvas.height;cache.setTransform(dpr,0,0,dpr,0,0);hall(cache,p,w,h);}
      }
    }
    if(cache)ctx.drawImage(bg,0,0,w,h);else hall(ctx,p,w,h);
    for(const item of targets)tile(ctx,p,item,data,w);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!targets||e.button!==0||e.isPrimary===false)return;
    const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*w/b.width,y=(e.clientY-b.top)*h/b.height;
    const target=targets.find(t=>inside(x,y,t.face));
    if(!target)return;
    e.preventDefault();select(target.i);gesture={x:e.clientX,id:e.pointerId,note:target.i};
    try{canvas.setPointerCapture(e.pointerId);}catch{/* tap still works */}
  });
  const release=e=>{
    if(e.pointerId!==gesture?.id)return;
    const before=gesture;gesture=null;
    if(e.type==='pointerup'&&Math.abs(e.clientX-before.x)>10)cut(e.clientX<before.x?Math.min(2,Math.max(1,Math.round((before.x-e.clientX)/19))):0);
  };
  canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);
  const resize=()=>draw(true);
  if(win.ResizeObserver)new win.ResizeObserver(resize).observe(canvas);else win.addEventListener('resize',resize);
  return {render(next){data=next;draw();}};
}
