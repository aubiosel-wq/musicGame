// Small perspective rehearsal court. Every projected choice has a labeled HTML twin.
function camera(w,h){
  const focal=Math.min(w*1.29,h*2.25), tilt=.55, s=Math.sin(tilt),c=Math.cos(tilt);
  return ([x,y,z])=>{
    const sh=y-9, d=z+13;
    const depth=d*c-sh*s;
    return [w/2+focal*x/depth,h*.48-focal*(sh*c+d*s)/depth+focal*.20];
  };
}
export function courtLayout(w,h,count){
  const project=camera(w,h);
  const layout=count===3?[[-3.5,.75],[3.5,.75],[0,6.7]]:[[-3.8,.2],[3.8,.2],[-3.3,6.0],[3.3,6.0]];
  const seats=layout.map(([x,z],index)=>{
    const [cx,cy]=project([x,.75,z]);
    const left=Math.max(0,cx-24),top=Math.max(0,cy-23);
    return {index,x,z,cx,cy,left,top,width:48,height:46};
  });
  return {project,seats};
}
function polygon(ctx,pts,fill,stroke,width=1){
  ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
}
function line(ctx,pts,stroke,width=1){
  ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();
}
function label(ctx,text,x,y,size,color='#fbecd2'){
  ctx.font='720 '+size+'px system-ui, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=color;ctx.fillText(text,x,y);
}
function glow(ctx,x,y,r,core,end){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,core);g.addColorStop(1,end);
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
}
export function renderCourt(ctx,w,h,lab,plan,select){
  const {project:p,seats}=courtLayout(w,h,lab.groups.length);
  const world=(pts,fill,stroke,width)=>polygon(ctx,pts.map(p),fill,stroke,width);
  const l=(pts,stroke,width)=>line(ctx,pts.map(p),stroke,width);
  const bg=ctx.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,lab.id==='guide'?'#172233':'#24253f');bg.addColorStop(.65,'#202b35');bg.addColorStop(1,'#121921');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  glow(ctx,w*.48,h*.23,w*.49,lab.id==='guide'?'#ac83523a':'#9483bb3c','#00000000');
  world([[-13,0,-2],[13,0,-2],[13,0,17],[-13,0,17]],'#263337','#807768');
  for(let z=-1;z<=17;z+=1.65)l([[-13,.02,z],[13,.02,z]],'#8ba29a33',.7);
  for(let x=-12;x<=12;x+=1.5)l([[x,.02,-2],[x,.02,17]],'#92a8a03a',.65);
  for(const sign of [-1,1]){
    world([[sign*9,0,-1],[sign*9,0,16],[sign*9,7,16],[sign*9,8,-1]],'#27303a','#69666a');
    for(let z=0;z<16;z+=1.2)l([[sign*8.98,.1,z],[sign*8.98,7.6,z]],'#90827690',1);
    world([[sign*9,6,0],[sign*9,6,16],[sign*8.55,6.38,16],[sign*8.55,6.38,0]],'#635248','#b39b70');
  }
  world([[-9,0,16],[9,0,16],[9,7,16],[-9,7,16]],'#26333b','#a0927c');
  for(let x=-8.7;x<9;x+=.35)l([[x,0,15.99],[x,7,15.99]],'#bda2885e',.75);
  const x0=-6.9,x1=6.9,z=15.82;
  for(const [i,form] of ['text','board'].entries()){
    const floor=3.55-i*1.68;
    world([[x0,floor,z],[x1,floor,z],[x1,floor+1.38,z],[x0,floor+1.38,z]],i===0?'#35483c':'#3b3d58',i===0?'#a6bfaa':'#bbaccf');
    const [lx,ly]=p([x0+1.63,floor+.69,z-.05]);
    label(ctx,form==='text'?'文字稿':'图形稿',lx,ly,Math.max(10,Math.min(15,w*.022)));
    l([[x0+3.05,floor+.18,z-.03],[x0+3.05,floor+1.21,z-.03]],'#d6ceb67c',.8);
    const slots=plan.drafts[form],unit=(x1-x0-3.75)/slots.length;
    slots.forEach((c,k)=>{
      const x=x0+3.30+k*unit, y=floor+.39+(c.pitch?((c.pitch-57)/19)*.53:0);
      const ink=c.kind==='rest'?'#142124':c.kind==='hold'?'#e2d2a4':i===0?'#ccebc9':'#e3d0fc';
      if(c.kind==='hold'){
        l([[x,y,z-.03],[x+unit*.69,y,z-.03]],ink,1.85);
      }else{
        world([[x,y,z-.04],[x+unit*.56,y,z-.04],[x+unit*.56,y+.23,z-.04],[x,y+.23,z-.04]],ink,null);
      }
    });
  }
  const beam=seats[select];
  if(beam){
    const {x,z:at}=beam;
    world([[-.20,.07,13.6],[.20,.07,13.6],[x+.34,.07,at+1],[x-.34,.07,at+1]],'#cdab6952');
  }
  for(const hit of [...seats].reverse()){
    const {x,z:at,cx,cy,index}=hit,choice=plan.assignments[lab.groups[index].id];
    const edge=index===select?'#ffe0aa':'#95826e',a=1.36,b=1.05;
    world([[x-a,0,at-b],[x+a,0,at-b],[x+a,0,at+b],[x-a,0,at+b]],'#403332','#756757');
    world([[x-a,0,at-b],[x+a,0,at-b],[x+a,.53,at-b],[x-a,.53,at-b]],'#47372f',edge);
    world([[x-a,.53,at-b],[x+a,.53,at-b],[x+a,.53,at+b],[x-a,.53,at+b]],'#7a6751',edge);
    world([[x-.88,.54,at-.62],[x+.88,.54,at-.62],[x+.88,1.30,at+.26],[x-.88,1.30,at+.26]],choice?.form==='board'?'#554a70':'#294241',edge);
    if(index===select)glow(ctx,cx,cy,31,'#e4af5b65','#e4af5b00');
    const pad=choice?.slot?String(choice.slot)+'轮':'待排';
    ctx.fillStyle='#18232b';ctx.fillRect(cx-30,cy-9,60,25);
    ctx.strokeStyle=edge;ctx.strokeRect(cx-30,cy-9,60,25);
    label(ctx,lab.groups[index].name,cx,cy-2,11);
    label(ctx,pad,cx,cy+10,9,index===select?'#ffe0aa':'#cfddd9');
  }
  return seats;
}
export function mountCourt(canvas,choose){
  let ctx;try {ctx=canvas.getContext('2d');} catch {}
  if(!ctx)return {available:false,draw(){}};
  let targets=[], state, width=0,height=0;
  function layout(){
    if(!state)return;
    const r=canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
    if(!r.width||!r.height)return;
    width=r.width;height=r.height;
    const w=Math.round(width*dpr),h=Math.round(height*dpr);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    ctx.setTransform(w/width,0,0,h/height,0,0);
    targets=renderCourt(ctx,width,height,...state);
  }
  canvas.addEventListener('click',e=>{
    const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*width/r.width,y=(e.clientY-r.top)*height/r.height;
    const hit=targets.filter(o=>x>=o.left&&x<=o.left+o.width&&y>=o.top&&y<=o.top+o.height)
      .sort((a,b)=>Math.hypot(a.cx-x,a.cy-y)-Math.hypot(b.cx-x,b.cy-y))[0];
    if(hit)choose(hit.index);
  });
  if(window.ResizeObserver)new ResizeObserver(layout).observe(canvas);
  else window.addEventListener('resize',layout);
  return {available:true,draw(...args){state=args;layout();}};
}
