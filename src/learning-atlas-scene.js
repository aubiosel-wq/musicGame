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
function material(ctx,p,from,to,stops){
  const [a,b]=[p(from),p(to)];
  const g=ctx.createLinearGradient(a[0],a[1],b[0],b[1]);
  for(const [at,color] of stops)g.addColorStop(at,color);
  return g;
}
function archProfile(x,y,z,span,height,order=16){
  return Array.from({length:order+1},(_,i)=>{
    const t=Math.PI*i/order;
    return v(x+span*Math.cos(t),y+height*Math.sin(t),z);
  });
}
function backdrop(ctx,w,h,p,color){
  const {face,line,box}=world(ctx,p),last=22;
  const sky=ctx.createLinearGradient(0,0,w,h);
  sky.addColorStop(0,'#221e30');sky.addColorStop(.57,'#14232d');sky.addColorStop(1,'#1a2635');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  halo(ctx,w*.52,h*.31,w*.52,color,'34');
  face([v(-22,0,-10),v(22,0,-10),v(18,0,last+4),v(-18,0,last+4)],
    material(ctx,p,v(0,0,-7),v(0,0,last),[[0,'#283947'],[.46,'#303c4b'],[1,'#141e2a']]));
  // Distinct cut stone blocks are stable at all DPRs, without relying on
  // network textures, randomness, or a frame loop.
  for(let z=-8,i=0;z<last+3;z+=2.12,i++){
    for(let x=-18,j=0;x<18;x+=1.89,j++){
      const moon=((i*17+j*31)%13).toString(16).padStart(2,'0');
      face([v(x+.02,.002,z+.01),v(x+1.84,.002,z+.01),v(x+1.84,.002,z+2.06),v(x+.02,.002,z+2.06)],'#b5dae8'+moon);
    }
  }
  for(let x=-19;x<=19;x+=1.9)line([v(x,0,-9),v(x,0,last+3)],'#3b515b',.83);
  for(let z=-9;z<last+4;z+=2.15)line([v(-19,0,z),v(19,0,z)],'#344a56',.83);
  face([v(-1.5,.007,-7),v(1.5,.007,-7),v(1.15,.007,last),v(-1.15,.007,last)],
    material(ctx,p,v(-1.4,0,7),v(1.4,0,7),[[0,'#a6906847'],[.12,'#334651'],[.82,'#374552'],[1,'#b7aa7739']]),'#718890');
  for(const side of [-1,1]){
    line([v(side*1.42,.011,-7),v(side*1.08,.011,last)],'#142532',2);
    line([v(side*1.37,.017,-7),v(side*1.03,.017,last)],'#c3bf954d',.72);
  }
  for(const side of [-1,1]){
    face([v(side*10.5,0,1),v(side*10.5,0,last),v(side*10.5,7,last),v(side*10.5,8.2,1)],'#202b36','#55606c');
    for(let z=last-1.6;z>1;z-=3.9){
      const wall=side*10.28,b=side*10.39;
      face([v(wall,1.1,z+.64),v(wall,1.1,z+2.14),v(wall,4.73,z+2.14),v(wall,5.14,z+1.39),v(wall,4.73,z+.64)],
        material(ctx,p,v(wall,1.1,z+1.39),v(wall,5.14,z+1.39),[[0,'#152737'],[.75,color+'4a'],[1,'#dbccab43']]),'#b6a07888',.75);
      const window=p(v(wall,3.51,z+1.39));
      halo(ctx,window[0],window[1],Math.max(11,w*.047),color,'28');
      line([v(wall,1.34,z+1.39),v(wall,4.94,z+1.39)],'#d9ccb863',.83);
      box(b,0,z,.61,.29,.58,['#8a8e88','#4b5560','#798898'],'#556c79');
      box(b,.28,z,.33,5.8,.37,['#99aaa8','#4f626b','#7c8994'],'#455662');
      box(b,6.08,z,.57,.28,.56,['#909d96','#586a73','#869fa3'],'#607981');
      line([v(side*10.14,.57,z-.14),v(side*10.14,5.99,z-.14)],'#c6c2a976',1.1);
    }
  }
  for(let x=-10;x<=10;x+=1.25)box(x,0,last,.86,6.7,.55,['#56646d','#424a56','#6b6b6c'],'#604e59');
  for(let z=last;z>=4;z-=4.3){
    const soffit=archProfile(0,6.08,z,10.35,3.31),rim=archProfile(0,6.13,z-.38,10.4,3.53);
    face([...soffit,...rim.toReversed()],'#49515d','#70808e',.71);
    line(soffit,'#9eabac',.74);
    for(let i=1;i<soffit.length;i++){
      if(i%2===0)line([soffit[i],rim[i]],'#1f303c',.76);
    }
    const lamp=p(v(0,8.3,z-.13));
    halo(ctx,lamp[0],lamp[1],Math.max(12,w*.056),color,'47');
    line([v(0,9.4,z-.13),v(0,8.49,z-.13)],'#d0baa5',.91);
    face([v(-.19,8.52,z-.13),v(.19,8.52,z-.13),v(.25,8.29,z-.13),v(-.25,8.29,z-.13)],
      '#ffdfaa','#dac196',.7);
  }
  face(ring(0,.027,-.5,2.4),'#3a4551','#9b9f89',1.2);
  const pts=Array.from({length:16},(_,i)=>{
    const angle=i*Math.PI/8,r=i%2===0?1.85:.85;
    return v(r*Math.cos(angle),.035,-.50+r*.65*Math.sin(angle));
  });
  face(pts,'#a896686e','#c9b58e',.9);
}
// A neutral, ground-plane penumbra binds the stone plinth to the floor. It is
// painted below both route lines and portals, not over their hit labels.
function footingShadow(ctx,p,{x,z}){
  // The aisle lamps sit behind the plinths: keep the contact dense under the
  // sill and let it fall forward and outward across the nearest paving seam.
  const sx=x+Math.sign(x)*.44, sz=z-.81;
  const [cx,cy]=p(v(sx,.024,sz));
  const rx=(p(v(sx+1.99,.024,sz))[0]-p(v(sx-1.99,.024,sz))[0])*.5;
  const ry=(p(v(sx,.024,sz-1.92))[1]-p(v(sx,.024,sz+1.92))[1])*.5;
  ctx.save();ctx.translate(cx,cy);ctx.scale(rx,ry);
  const shade=ctx.createRadialGradient(0,0,.12,0,0,1);
  shade.addColorStop(0,'#070f18e3');
  shade.addColorStop(.58,'#070f18b8');
  shade.addColorStop(.83,'#070f184d');
  shade.addColorStop(1,'#070f1800');
  ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}
function gate(ctx,p,room,target,selected,alternate,bookmark,opened){
  const {x,z,color}=room;
  const {face,line,box}=world(ctx,p);
  const near=z-1.05;
  face(ring(x,.042,z-1.04,1.49),selected?color+'42':'#17212ab8',selected?'#ffe6ac':color+'6d',selected?1.9:.8);
  box(x,.06,z,2.4,2.65,2.1,
    [material(ctx,p,v(x-1.18,2.71,z),v(x+1.18,2.71,z),[[0,'#99a4a2'],[.32,'#566e7c'],[1,'#354957']]),
      material(ctx,p,v(x,.08,near),v(x,2.65,near),[[0,'#243747'],[.54,'#435969'],[1,'#768489']]),'#485d6e'],color+'83');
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
    const l=x+side*.97;
    box(l,.12,near-.045,.25,.21,.17,['#adab95','#626f74','#7d8889'],color+'77');
    box(l,.36,near-.038,.18,1.94,.13,['#b2aaa0','#5e747f','#8294a0'],color+'59');
    box(l,2.31,near-.042,.27,.16,.19,['#c3b99b','#788c93','#9a9c95'],color+'aa');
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
  const doc=canvas.ownerDocument,win=doc.defaultView;
  const highContrast=win.matchMedia?.('(forced-colors: active)');
  const buffer=canvas.ownerDocument.createElement('canvas');
  let cache;
  try{cache=buffer.getContext('2d',{alpha:false});}catch{/* main canvas can draw the court directly */}
  const watchesViewport=typeof win.IntersectionObserver==='function';
  let model,project,geometry,dims='',dead=false,targets=[],dirty=false,inViewport=!watchesViewport;
  function measure(box=canvas.getBoundingClientRect()){
    const w=Math.max(1,Math.round(box.width)),h=Math.max(1,Math.round(box.height));
    return {w,h,px:Math.min(win.devicePixelRatio||1,2,1680/w)};
  }
  function updateGeometry(next){
    if(!geometry||geometry.w!==next.w||geometry.h!==next.h||geometry.px!==next.px)dirty=true;
    geometry=next;
  }
  function redraw(demand=false){
    if(!model||dead||doc.hidden||!dirty||(!inViewport&&!demand))return;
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
    if(!highContrast?.matches)for(const room of rooms)footingShadow(ctx,project,room);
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
    dirty=false;
  }
  function pointer(event){
    const bounds=canvas.getBoundingClientRect();
    // A first pointer may arrive in the same frame as scrolling, before the
    // observer notified us. Activate against the current spread and geometry.
    updateGeometry(measure(bounds));
    if(bounds.bottom>0&&bounds.top<win.innerHeight&&bounds.right>0&&bounds.left<win.innerWidth)redraw(true);
    const x=(event.clientX-bounds.left)*Math.round(bounds.width)/bounds.width;
    const y=(event.clientY-bounds.top)*Math.round(bounds.height)/bounds.height;
    const target=targets.find((hit)=>x>=hit.left&&x<=hit.left+hit.width&&y>=hit.top&&y<=hit.top+hit.height);
    if(target)choose(target.id);
  }
  canvas.addEventListener('click',pointer);
  function resizeCanvas(){
    if(!inViewport||doc.hidden){geometry=null;dirty=true;return;}
    updateGeometry(measure());
    redraw();
  }
  const resize=win.ResizeObserver?new win.ResizeObserver(resizeCanvas):null;
  const viewport=watchesViewport?new win.IntersectionObserver(([entry])=>{
    if(!entry)return;
    inViewport=entry.isIntersecting;
    if(inViewport)resizeCanvas();
  }):null;
  if(resize)resize.observe(canvas);
  else win.addEventListener('resize',resizeCanvas);
  viewport?.observe(canvas);
  function invalidate(){dirty=true;redraw();}
  highContrast?.addEventListener?.('change',invalidate);
  doc.addEventListener('visibilitychange',resizeCanvas);
  return {
    render(next){model=next;invalidate();},
    dispose(){
      dead=true;highContrast?.removeEventListener?.('change',invalidate);
      viewport?.disconnect();resize?.disconnect();
      if(!resize)win.removeEventListener('resize',resizeCanvas);
      doc.removeEventListener('visibilitychange',resizeCanvas);
      canvas.removeEventListener('click',pointer);
    },
  };
}
