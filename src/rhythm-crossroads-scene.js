const eye = [2.7, 7.1, -14.4];
const norm = (a) => a.map((v) => v / Math.hypot(...a));
const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const front = norm(eye.map((v) => -v));
const right = norm(cross([0, 1, 0], front));
const up = cross(front, right);
const names = ['Ⅰ', 'Ⅱ', 'Ⅲ'];
const seatBase = [[-4.3, .55, 1.3], [0, .55, 2.7], [4.45, .55, 1.3]];
const colors = ['#eac58b', '#a2ded2', '#b8bce9'];

function projection(w, h) {
  const scale = Math.min(w / 14.9, h / 8.65) * Math.hypot(...eye);
  return (a) => {
    const d = a.map((n, i) => n - eye[i]);
    const depth = dot(d, front);
    return [w * .5 + scale * dot(d, right) / depth, h * .51 - scale * dot(d, up) / depth];
  };
}
function poly(ctx, points, fill, edge) {
  ctx.beginPath(); ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  if (edge) { ctx.lineWidth = .8; ctx.strokeStyle = edge; ctx.stroke(); }
}
function line(ctx, points, color, width = 1) {
  ctx.beginPath(); ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}
function circle(x, y, z, radius, count = 32) {
  return Array.from({ length: count }, (_, i) => {
    const angle = i / count * Math.PI * 2;
    return [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius];
  });
}
function block(ctx, p, x, y, z, w, h, depth, tint) {
  const a = [[x-w,y,z-depth],[x+w,y,z-depth],[x+w,y+h,z-depth],[x-w,y+h,z-depth],
    [x-w,y,z+depth],[x+w,y,z+depth],[x+w,y+h,z+depth],[x-w,y+h,z+depth]].map(p);
  poly(ctx, [a[1], a[5], a[6], a[2]], '#263945', tint);
  poly(ctx, [a[3], a[2], a[6], a[7]], '#435b64', tint);
  poly(ctx, a.slice(0, 4), '#314952', tint);
}
function environment(ctx, w, h, p) {
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0,'#15242f'); gradient.addColorStop(.5,'#34434d'); gradient.addColorStop(1,'#221f31');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
  const floor = [[-8,-.82,-5.7],[8,-.82,-5.7],[8,-.82,5.7],[-8,-.82,5.7]].map(p);
  poly(ctx, floor, '#283941', '#678087');
  for (let i=-7;i<=7;i++) line(ctx, [[i,-.815,-5.7],[i,-.815,5.7]].map(p),'#a1b4b524');
  for (let i=-5;i<=5;i++) line(ctx, [[-8,-.814,i],[8,-.814,i]].map(p),'#a1b4b524');
  for (let i=-7;i<=7;i++) block(ctx,p,i,-.8,5.5,.12,4.45,.12,'#607783');
  for(let i=0;i<3;i++) {
    const [x,,z]=seatBase[i];
    const rim=circle(x,-.26,z,1.22).map(p);
    poly(ctx,rim,'#40565b',colors[i]);
    block(ctx,p,x,-.28,z,.72,.9,.58,colors[i]);
    const item=circle(x,.78,z, i===1?.51:.42).map(p);
    poly(ctx,item,colors[i]+'7a',colors[i]);
    const tall=p([x,2.45,z]);
    const light=ctx.createRadialGradient(tall[0],tall[1],1,tall[0],tall[1],w*.14);
    light.addColorStop(0,colors[i]+'35');light.addColorStop(1,colors[i]+'00');
    ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
  }
}
export function mountCrossroads(canvas) {
  const ctx=canvas.getContext('2d',{alpha:false});
  const base=document.createElement('canvas');
  const bg=base.getContext('2d',{alpha:false});
  if(!ctx||!bg)return { available:false, render(){}, pick(){return null;}, dispose(){} };
  let w=0,h=0,d=0,p,state={};
  const cellX=(i,n)=>-6.0+(i+.5)*12/n;
  function draw(){
    const rect=canvas.getBoundingClientRect(), dpr=Math.min(2,window.devicePixelRatio||1);
    if(!rect.width||!rect.height)return;
    if(rect.width!==w||rect.height!==h||dpr!==d){
      w=rect.width;h=rect.height;d=dpr;
      base.width=canvas.width=Math.max(1,Math.round(w*d));
      base.height=canvas.height=Math.max(1,Math.round(h*d));
      p=projection(w,h);
      bg.setTransform(d,0,0,d,0,0);
      environment(bg,w,h,p);
    }
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(base,0,0);ctx.setTransform(d,0,0,d,0,0);
    const { size=16, mark=[], guide=[], active=-1, cursor=0, seat=-1, flashes=[], reduced=false }=state;
    for(let i=0;i<3;i++){
      const [x,y,z]=seatBase[i];
      const high=seat===i||flashes.includes(i);
      const rim=circle(x,.77,z,.55).map(p);
      poly(ctx,rim,colors[i]+(high?'bd':'60'),colors[i]);
      const glyph=p([x,y+1.38,z]);
      ctx.fillStyle=colors[i];ctx.font='800 '+Math.max(13,Math.round(w*.022))+'px monospace';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(names[i],...glyph);
    }
    const off=12/size;
    for(let i=0;i<size;i++){
      const x=cellX(i,size), y=-.40, z=-3.0;
      const tint=mark.includes(i)?'#a9e6d7':i===cursor?'#f7dfad':'#738c96';
      const rose=mark.includes(i)? .39: .17;
      block(ctx,p,x,y,z,off*.45,rose,.73,tint);
      if(guide.includes(i)){
        const jewel=p([x,y+.77,z+.40]);ctx.beginPath();ctx.arc(...jewel,4,0,Math.PI*2);ctx.fillStyle='#ffce89';ctx.fill();
      }
      if(!reduced && i===active) {
        const edge = [[x-off*.43,y+.41,z-.77],[x+off*.43,y+.41,z-.77]].map(p);
        line(ctx,edge,'#fff0cf',2.1);
      }
      if(size===7||i%2===0){
        const label=p([x,y-.08,z-.98]);
        ctx.fillStyle='#ecd9ce';ctx.font='700 '+Math.max(9,Math.round(w*.013))+'px monospace';
        ctx.fillText(String(size===16? Math.floor(i%8/2)+1:i+1),...label);
      }
    }
    if(size===16)line(ctx,[[0,-.43,-4.14],[0,-.42,-1.85]].map(p),'#f1bc9579',1.4);
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(draw):null;
  if(observer)observer.observe(canvas);else window.addEventListener('resize',draw);
  draw();
  return {
    available:true,
    render(next){state=next;draw();},
    pick(clientX,clientY){
      if(!p)return null;
      const r=canvas.getBoundingClientRect();
      const x=clientX-r.left,y=clientY-r.top;
      let best=null,distance=30;
      const n=state.size||16;
      for(let i=0;i<n;i++){
        const d=Math.hypot(...p([cellX(i,n),-.17,-3]).map((v,j)=>v-[x,y][j]));
        if(d<distance){distance=d;best={step:i};}
      }
      for(let i=0;i<3;i++){
        const [sx,sy,sz]=seatBase[i];
        const d=Math.hypot(...p([sx,sy+1.05,sz]).map((v,j)=>v-[x,y][j]));
        if(d<distance){distance=d;best={seat:i};}
      }
      return best;
    },
    dispose(){observer?.disconnect();if(!observer)window.removeEventListener('resize',draw);},
  };
}
