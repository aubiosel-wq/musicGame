const v=(x,y,z)=>[x,y,z];
function drawPath(ctx,points,fill,stroke,width=1,close=true){
  ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
  for(const [x,y] of points.slice(1))ctx.lineTo(x,y);
  if(close)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function world(ctx,p){
  const face=(pts,fill,stroke,width)=>drawPath(ctx,pts.map(p),fill,stroke,width);
  const line=(pts,stroke,width)=>drawPath(ctx,pts.map(p),null,stroke,width,false);
  const box=(x,y,z,w,h,d,[top,front,side],stroke)=>{
    const l=x-w/2,r=x+w/2,a=z-d/2,b=z+d/2,t=y+h;
    face([v(l,t,a),v(r,t,a),v(r,t,b),v(l,t,b)],top,stroke);
    face([v(l,y,a),v(r,y,a),v(r,t,a),v(l,t,a)],front,stroke);
    const q=x>0?l:r;
    face([v(q,y,a),v(q,y,b),v(q,t,b),v(q,t,a)],side,stroke);
  };
  return {face,line,box};
}
function camera(w,h){
  // A fixed two-row court preserves the same muscle memory across districts.
  const focal=Math.min(w*1.55,h*2.65),pitch=.56,c=Math.cos(pitch),s=Math.sin(pitch);
  const projection=([x,y,z])=>{
    const a=y-16.8,b=z+15.3,depth=b*c-a*s;
    return [x*focal/depth,-(a*c+b*s)*focal/depth];
  };
  const center=(projection(v(0,1.17,5.5-1.14))[1]+projection(v(0,1.17,16.8-1.14))[1])/2;
  return (point)=>{
    const [x,y]=projection(point);
    return [w/2+x,h*.51+y-center];
  };
}
function portalTarget(p,{id,x,z}){
  const near=z-1.14,center=p(v(x,1.17,near));
  const width=Math.max(44,p(v(x+1.33,1.17,near))[0]-p(v(x-1.33,1.17,near))[0]);
  const height=Math.max(44,(center[1]-p(v(x,2.71,near))[1])*2);
  return {id,x:center[0],y:center[1],left:center[0]-width/2,top:center[1]-height/2,width,height};
}
export function atlasPortalTargets(width,height,rooms){
  const project=camera(width,height);
  return rooms.map((room)=>portalTarget(project,room));
}
function halo(ctx,x,y,r,color,alpha){
  const grad=ctx.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,color+alpha);grad.addColorStop(1,color+'00');
  ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,2*r,2*r);
}
const ring=(x,y,z,r)=>Array.from({length:24},(_,i)=>{
  const theta=i*Math.PI/12;
  return v(x+Math.cos(theta)*r,y,z+Math.sin(theta)*r*.67);
});
function backdrop(ctx,w,h,p,color){
  const {face,line,box}=world(ctx,p),last=22;
  const sky=ctx.createLinearGradient(0,0,w,h);
  sky.addColorStop(0,'#221e30');sky.addColorStop(.57,'#14232d');sky.addColorStop(1,'#1a2635');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  halo(ctx,w*.52,h*.31,w*.52,color,'34');
  face([v(-22,0,-10),v(22,0,-10),v(18,0,last+4),v(-18,0,last+4)],'#202e39');
  for(let x=-19;x<=19;x+=1.9)line([v(x,0,-9),v(x,0,last+3)],'#3b515b',.83);
  for(let z=-9;z<last+4;z+=2.15)line([v(-19,0,z),v(19,0,z)],'#344a56',.83);
  face([v(-1.5,.007,-7),v(1.5,.007,-7),v(1.15,.007,last),v(-1.15,.007,last)],'#2e3c49','#68838a');
  for(const side of [-1,1]){
    face([v(side*10.5,0,1),v(side*10.5,0,last),v(side*10.5,7,last),v(side*10.5,8.2,1)],'#202b36','#55606c');
    for(let z=2;z<last;z+=3.9){
      box(side*10.34,0,z,.33,6.3,.39,['#58616e','#414a55','#65727b'],'#45515d');
      line([v(side*10.15,2.5,z-.18),v(side*10.15,5.8,z-.18)],'#b8b293',1.3);
    }
  }
  for(let x=-10;x<=10;x+=1.25)box(x,0,last,.86,6.7,.55,['#56646d','#424a56','#6b6b6c'],'#604e59');
  for(let z=last;z>=4;z-=4.3){
    const arch=[v(-10.4,6.1,z),v(-5.4,7.65,z),v(0,8,z),v(5.4,7.65,z),v(10.4,6.1,z)];
    line(arch,'#374655',2.5);line(arch,'#626f7b',.75);
  }
  face(ring(0,.027,-.5,2.4),'#3a4551','#9b9f89',1.2);
  const pts=Array.from({length:16},(_,i)=>{
    const angle=i*Math.PI/8,r=i%2===0?1.85:.85;
    return v(r*Math.cos(angle),.035,-.50+r*.65*Math.sin(angle));
  });
  face(pts,'#a896686e','#c9b58e',.9);
}
function gate(ctx,p,room,target,selected,alternate,bookmark,opened){
  const {x,z,color}=room;
  const {face,line,box}=world(ctx,p);
  const near=z-1.05;
  face(ring(x,.042,z-1.04,1.49),selected?color+'42':'#17212ab8',selected?'#ffe6ac':color+'6d',selected?1.9:.8);
  box(x,.06,z,2.4,2.65,2.1,['#536573','#354553','#425566'],color+'83');
  face([v(x-1.32,2.68,near+.01),v(x+1.32,2.68,near+.01),v(x+.67,3.11,z+.20),v(x-.67,3.11,z+.20)],
    selected?'#a99b82':'#64707e',color+'8e');
  const arch=[
    v(x-.75,.12,near-.04),v(x+.75,.12,near-.04),v(x+.75,1.75,near-.04),
    v(x+.51,2.09,near-.04),v(x,2.22,near-.04),v(x-.51,2.09,near-.04),v(x-.75,1.75,near-.04),
  ];
  const aperture=arch.map(p),center=p(v(x,1.02,near-.04));
  const grad=ctx.createLinearGradient(center[0],aperture[0][1],center[0],aperture[4][1]);
  grad.addColorStop(0,selected?color+'db':'#224351');
  grad.addColorStop(1,selected?'#304755':alternate?color+'6e':'#273042');
  drawPath(ctx,aperture,grad,selected?'#ffdfa2':color,selected?2:1.12);
  for(const side of [-1,1]){
    line([v(x+side*.95,.34,near-.06),v(x+side*.95,2.41,near-.06)],color+'a4',1.2);
    line([v(x+side*.24,.45,near-.08),v(x+side*.24,1.8,near-.08)],color+'56',.65);
  }
  if(selected){halo(ctx,center[0],center[1],Math.max(15,Math.abs(aperture[1][0]-aperture[0][0])*1.25),color,'44');}
  const screen=[target.x,target.y];
  const size=Math.round(Math.max(13,Math.min(19,target.width*.31)));
  ctx.font=`750 ${size}px system-ui, sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#151e28';ctx.fillRect(screen[0]-size*.94,screen[1]-size*.71,size*1.88,size*1.42);
  ctx.fillStyle=selected?'#fff1cb':color;
  ctx.fillText(String(room.rank).padStart(2,'0'),screen[0],screen[1]);
  if(bookmark||opened){
    const dot=p(v(x+.7,2.48,near-.03));
    ctx.fillStyle=bookmark?'#ffe3a4':'#b0e5d2';
    ctx.beginPath();ctx.arc(dot[0],dot[1],bookmark?3.1:2.4,0,2*Math.PI);ctx.fill();
  }
}
export function mountLearningAtlas(canvas,choose){
  let ctx;
  try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* mirrored links remain usable */}
  if(!ctx){canvas.dataset.atlasRenderer='unavailable';return{render(){},dispose(){}};}
  canvas.dataset.atlasRenderer='perspective';
  const win=canvas.ownerDocument.defaultView;
  const buffer=canvas.ownerDocument.createElement('canvas');
  let cache;
  try{cache=buffer.getContext('2d',{alpha:false});}catch{/* main canvas can draw the court directly */}
  let model,project,geometry,dims='',dead=false,targets=[];
  function measure(){
    const box=canvas.getBoundingClientRect();
    const w=Math.max(1,Math.round(box.width)),h=Math.max(1,Math.round(box.height));
    return {w,h,px:Math.min(win.devicePixelRatio||1,2,1680/w)};
  }
  function redraw(){
    if(!model||dead)return;
    const {rooms,selected,state,suggestions,color='#8dc8c5'}=model;
    // Changing a room does not need to synchronously remeasure the native UI.
    const {w,h,px}=geometry??=measure(),size=[w,h,px,color].join('/');
    if(size!==dims){
      dims=size;project=camera(w,h);
      canvas.width=Math.round(w*px);canvas.height=Math.round(h*px);ctx.setTransform(px,0,0,px,0,0);
      if(cache){
        buffer.width=canvas.width;buffer.height=canvas.height;cache.setTransform(px,0,0,px,0,0);
        backdrop(cache,w,h,project,color);
      }
    }
    if(cache)ctx.drawImage(buffer,0,0,w,h);else backdrop(ctx,w,h,project,color);
    const current=rooms.find(({id})=>id===selected),{line}=world(ctx,project);
    if(current){
      const path=[v(0,.065,-.5),v(0,.065,current.z-2.24),v(current.x,.065,current.z-2.24),v(current.x,.065,current.z-1.05)];
      line(path,'#d1bd9660',7);line(path,'#f5d99d',1.85);
      if(suggestions){
        ctx.setLineDash([4,4]);
        for(const before of rooms.filter(({id})=>current.before.includes(id))){
          line([v(before.x,.09,before.z-1.06),v(before.x,.09,before.z-2.23),
            v(current.x,.09,current.z-2.20),v(current.x,.09,current.z-1.04)],'#b0e4da',1.55);
        }
        ctx.setLineDash([]);
      }
    }
    const paint=rooms.slice().sort((a,b)=>b.z-a.z);
    targets=paint.map((room)=>{
      const target=portalTarget(project,room);
      gate(ctx,project,room,target,room.id===selected,suggestions&&current?.before.includes(room.id),
        state.bookmarks.includes(room.id),state.visits.includes(room.id));
      return target;
    }).reverse();
  }
  function pointer(event){
    const bounds=canvas.getBoundingClientRect();
    const x=(event.clientX-bounds.left)*Math.round(bounds.width)/bounds.width;
    const y=(event.clientY-bounds.top)*Math.round(bounds.height)/bounds.height;
    const target=targets.find((hit)=>x>=hit.left&&x<=hit.left+hit.width&&y>=hit.top&&y<=hit.top+hit.height);
    if(target)choose(target.id);
  }
  canvas.addEventListener('click',pointer);
  const resizeCanvas=()=>{geometry=measure();redraw();};
  const resize=win.ResizeObserver?new win.ResizeObserver(resizeCanvas):null;
  if(resize)resize.observe(canvas);
  else win.addEventListener('resize',resizeCanvas);
  return {
    render(next){model=next;redraw();},
    dispose(){dead=true;resize?.disconnect();if(!resize)win.removeEventListener('resize',resizeCanvas);canvas.removeEventListener('click',pointer);},
  };
}
