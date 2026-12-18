const position=i=>({x:(i%3-1)*4.65,z:i<3?14:4.65});
const projection=(w,h)=>{
  const f=Math.min(w*1.48,h*2.02),cos=Math.cos(.60),sin=Math.sin(.60);
  return ([x,y,z])=>{const Y=y-10.8,Z=z+18.25,D=Z*cos-Y*sin;return [w*.5+x*f/D,h*.85-(Y*cos+Z*sin)*f/D];};
};
export function soundcheckPoint(w,h,i){const{x,z}=position(i);return projection(w,h)([x,.6,z]);}
function shape(ctx,project,list,fill,stroke,width=.75){
  ctx.beginPath();
  for(const [i,pt] of list.entries()){const [x,y]=project(pt);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function drawRoom(ctx,p,w,h){
  const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#181b2b');bg.addColorStop(.60,'#453645');bg.addColorStop(1,'#191f2f');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const wash=ctx.createRadialGradient(w*.51,h*.21,3,w*.51,h*.23,w*.50);
  wash.addColorStop(0,'#fdac6f52');wash.addColorStop(1,'#90549b00');ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
  shape(ctx,p,[[-14,0,-4],[14,0,-4],[14,0,24],[-14,0,24]],'#394151','#927c7c');
  for(let x=-14;x<=14;x+=1.4)shape(ctx,p,[[x,.025,-4],[x,.025,24]],null,'#586277');
  for(let z=-4;z<=24;z+=1.9)shape(ctx,p,[[-14,.045,z],[14,.045,z]],null,'#576475');
  shape(ctx,p,[[-14,0,24],[14,0,24],[14,6,24],[-14,6,24]],'#332d3e','#9b7a77');
  for(let x=-14;x<=14;x+=1.1)shape(ctx,p,[[x,.2,23.95],[x,5.85,23.95]],null,'#574358');
  for(const x of [-10.3,10.3]){
    shape(ctx,p,[[x-.72,0,13],[x+.72,0,13],[x+.72,4.1,13],[x-.72,4.1,13]],'#493e53','#977c82');
    shape(ctx,p,[[x,.40,12.95],[x,3.8,12.95]],null,'#f5c286',2);
  }
}
export function mountSoundcheck(canvas,choose){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native fallback */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView,b=canvas.ownerDocument.createElement('canvas');let bg;
  try{bg=b.getContext('2d',{alpha:false});}catch{/* redraw */}
  let w=0,h=0,dpr=0,project,state;
  function draw(){
    if(!state)return;
    const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nd=Math.min(win.devicePixelRatio||1,2,1600/nw);
    if(nw!==w||nh!==h||nd!==dpr){
      w=nw;h=nh;dpr=nd;project=projection(w,h);
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
      if(bg){b.width=canvas.width;b.height=canvas.height;bg.setTransform(dpr,0,0,dpr,0,0);drawRoom(bg,project,w,h);}
    }
    if(bg)ctx.drawImage(b,0,0,w,h);else drawRoom(ctx,project,w,h);
    ctx.textAlign='center';ctx.textBaseline='middle';
    for(let i=0;i<6;i++){
      const{x,z}=position(i), q=(d,y,v)=>[x+d,y,z+v],on=i===state.selected,edited=state.changed[i];
      shape(ctx,project,[q(-1.52,0,-1.22),q(1.52,0,-1.22),q(1.52,.42,-1.22),q(-1.52,.42,-1.22)],'#242b3d','#818895');
      shape(ctx,project,[q(-1.52,.42,-1.22),q(1.52,.42,-1.22),q(1.52,.42,1.22),q(-1.52,.42,1.22)],on?'#6c5459':'#495264',on?'#f6cca6':'#a4a7b8',on?1.8:.9);
      shape(ctx,project,[q(-.84,.60,-.45),q(.84,.60,-.45),q(.84,.60,.50),q(-.84,.60,.50)],edited?'#a4d1cb':'#9aa8b6',edited?'#e3f0d7':'#c7d8dc');
      const [tx,ty]=project(q(0,.9,0));
      ctx.fillStyle='#181e29';ctx.font='790 '+Math.min(20,Math.max(11,w*.041))+'px system-ui';ctx.fillText(String(i+1),tx,ty);
      if(edited){const [u,v]=project(q(0,.67,-.87));ctx.fillStyle='#ffe0aa';ctx.font='760 10px system-ui';ctx.fillText('已编辑',u,v);}
    }
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.isPrimary===false||!state)return;
    const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*w/r.width,y=(e.clientY-r.top)*h/r.height;
    let pick=-1,best=Math.min(44,Math.max(19,w*.078));
    for(let i=0;i<6;i++){const[u,v]=soundcheckPoint(w,h,i),dist=Math.hypot(u-x,v-y);if(dist<best){pick=i;best=dist;}}
    if(pick>=0){e.preventDefault();choose(pick);}
  });
  if(win.ResizeObserver)new win.ResizeObserver(draw).observe(canvas);else win.addEventListener('resize',draw);
  return {render(next){state=next;draw();}};
}
