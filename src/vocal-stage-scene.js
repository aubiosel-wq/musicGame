const v=(x,y,z)=>[x,y,z];
function path(ctx,pts,fill,stroke,width=1,close=true){
  ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
  for(const [x,y] of pts.slice(1))ctx.lineTo(x,y);
  if(close)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function world(ctx,p){
  const face=(pts,fill,stroke,width)=>path(ctx,pts.map(p),fill,stroke,width);
  const line=(pts,stroke,width)=>path(ctx,pts.map(p),null,stroke,width,false);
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
  const f=Math.min(w*1.31,h*2.92),c=Math.cos(.43),s=Math.sin(.43);
  return ([x,y,z])=>{
    const a=y-10.65,b=z+18.8,d=b*c-a*s;
    return [w/2+x*f/d,h*.60-(a*c+b*s)*f/d];
  };
}
function halo(ctx,x,y,r,color,alpha){
  const grad=ctx.createRadialGradient(x,y,0,x,y,0+r);
  grad.addColorStop(0,color+alpha);grad.addColorStop(1,color+'00');
  ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,2*r,2*r);
}
function theatre(ctx,w,h,p){
  const {face,line,box}=world(ctx,p);
  const wash=ctx.createLinearGradient(0,0,0,h);
  wash.addColorStop(0,'#231d33');wash.addColorStop(.52,'#2b273f');wash.addColorStop(1,'#211d2e');
  ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
  face([v(-12,0,16),v(12,0,16),v(12,9,16),v(-12,9,16)],'#493047','#8b686d');
  for(let i=0;i<37;i++){
    const x=(i-18)*.57,z=15.62+(i%3)*.12;
    const b=Math.min(8.4,7.82+Math.abs(i-18)*.05);
    face([v(x-.28,.48,z),v(x+.28,.48,z),v(x+.27,b,z+.12),v(x-.25,b,z+.13)],
      ['#4c3046','#644054','#58374f'][i%3],'#79516558',.6);
  }
  for(const side of [-1,1]){
    face([v(side*10.5,.2,3),v(side*9.7,.2,15.7),v(side*9.7,8.3,15.7),v(side*10.5,9.7,3)],
      '#2c293e','#6b5368');
    for(const z of [3,7,11,15]){
      box(side*9.98,.1,z,.43,7.9,.45,['#655265','#4f3d53','#765d6c'],'#786071');
      line([v(side*9.75,2.6,z-.23),v(side*9.75,6.1,z-.23)],'#d7a685',1.1);
    }
  }
  for(const z of [15,12,9,6]){
    const rail=[v(-10,6.5,z),v(-4.6,7.6,z),v(0,8.1,z),v(4.6,7.6,z),v(10,6.5,z)];
    line(rail,'#504053',3);line(rail,'#a27574',.8);
  }
  for(let i=0;i<17;i++){
    const x=(i-8)*1.14;
    face([v(x-.57,.46,4.2),v(x+.57,.46,4.2),v(x+.57,.46,15.9),v(x-.57,.46,15.9)],
      ['#695054','#79575a','#6c4e55','#624a53'][i%4],'#443642',.7);
  }
  face([v(-9.7,0,4.2),v(9.7,0,4.2),v(9.7,.46,4.2),v(-9.7,.46,4.2)],'#544050','#866871');
  for(let i=0;i<15;i++){
    const q=p(v((i-7)*1.13,.48,4.21));
    halo(ctx,q[0],q[1],Math.max(3,w*.012),'#f4c58a','94');
  }
  for(const x of [-8.6,-6.7,6.7,8.6]) box(x,0,1,.9,.38,.7,['#433746','#2d2435','#4b3648']);
}
function within(pos,points){
  let hit=false;const [x,y]=pos;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
export function mountVocalStage(canvas,select){
  let ctx;
  try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native syllable controls still work */}
  if(!ctx){canvas.dataset.vocalRenderer='unavailable';return{render(){},dispose(){}};}
  canvas.dataset.vocalRenderer='perspective';
  const win=canvas.ownerDocument.defaultView,buffer=canvas.ownerDocument.createElement('canvas');
  const cache=buffer.getContext('2d',{alpha:false});
  let state,dims='',p,dead=false,picks=[];
  function draw(){
    if(dead||!state)return;
    const bounds=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(bounds.width)),h=Math.max(1,Math.round(bounds.height));
    const ratio=Math.min(win.devicePixelRatio||1,2,1660/w),size=[w,h,ratio].join('/');
    if(size!==dims){
      dims=size;p=camera(w,h);
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);
      if(cache){buffer.width=canvas.width;buffer.height=canvas.height;cache.setTransform(ratio,0,0,ratio,0,0);theatre(cache,w,h,p);}
    }
    if(cache)ctx.drawImage(buffer,0,0,w,h);else theatre(ctx,w,h,p);
    const {plan,active,playing}=state,{face,line,box}=world(ctx,p);
    const scale=16.1/Math.max(16,plan.total),x0=-8.05,z=8.5;
    face([v(x0,.483,z-1.3),v(x0+scale*Math.max(16,plan.total),.483,z-1.3),
      v(x0+scale*Math.max(16,plan.total),.483,z+1.3),v(x0,.483,z+1.3)],'#242130bd','#ab847e');
    for(let beat=0;beat<=plan.total;beat+=2){
      const x=x0+beat*scale;
      line([v(x,.49,z-1.17),v(x,.49,z+1.17)],beat%8===0?'#dcb796':'#937982',beat%8===0?1.4:.8);
    }
    picks=[];
    for(const e of plan.events){
      const x=x0+(e.start+e.length/2)*scale, len=e.length*scale;
      const color=e.accent?'#f1c88d':'#c6afd9';
      const elev=e.accent?1.06:.67,selected=e.index===active,lit=e.index===playing;
      const north=z+.89,south=z-.89;
      box(x,.52,z,Math.max(.50,len-.08),elev,1.76,
        lit?['#fff4be','#edbb87','#c3928d']:selected?['#a988ae','#68516e','#94788f']:
          e.accent?['#a37b6b','#7a5461','#996869']:['#756482','#4c415b','#66516f'],selected?'#f5dab1':color);
      const edge=[v(x-len*.5,.50,north),v(x+len*.5,.50,north),
        v(x+len*.5,.51+elev,south),v(x-len*.5,.51+elev,south)].map(p);
      const [sx,sy]=p(v(x,.52+elev,south-.13));
      if(lit)halo(ctx,sx,sy,Math.max(9,w*.041),'#f4d69b','54');
      const font=Math.round(Math.max(8,Math.min(15,w*.018)));
      ctx.font=`740 ${font}px system-ui,sans-serif`;
      ctx.textAlign='center';ctx.textBaseline='middle';
      const tagWidth=ctx.measureText(e.token.text).width+6;
      ctx.fillStyle='#292436';ctx.fillRect(sx-tagWidth/2,sy-2,tagWidth,font+2);
      ctx.fillStyle=selected||lit?'#ffedcd':color;
      ctx.fillText(e.token.text,sx,sy+font*.33);
      picks.push({e,edge,sx,sy});
      if(e.rest){
        const a=x0+e.stop*scale,b=a+e.rest*scale;
        const rest=[v(a+.05,.502,z-1.12),v(b-.05,.502,z-1.12),v(b-.05,.502,z+1.12),v(a+.05,.502,z+1.12)];
        ctx.setLineDash([3,3]);face(rest,'#172a3a','#a6d4ca',1.35);ctx.setLineDash([]);
        const q=p(v((a+b)/2,.503,z-1.2));ctx.fillStyle='#c5efdf';ctx.font=`700 ${font}px system-ui,sans-serif`;
        ctx.fillText('∥',q[0],q[1]+4);
      }
    }
  }
  function onPointer(event){
    const rect=canvas.getBoundingClientRect(),at=[event.clientX-rect.left,event.clientY-rect.top];
    const hit=picks.find(({edge})=>within(at,edge))??picks.find(({sx,sy})=>Math.hypot(at[0]-sx,at[1]-sy)<15);
    if(hit)select(hit.e.index);
  }
  canvas.addEventListener('pointerup',onPointer);
  const size=win.ResizeObserver?new win.ResizeObserver(draw):null;
  if(size)size.observe(canvas);else win.addEventListener('resize',draw);
  return {
    render(next){state=next;draw();},
    dispose(){dead=true;size?.disconnect();if(!size)win.removeEventListener('resize',draw);canvas.removeEventListener('pointerup',onPointer);},
  };
}
