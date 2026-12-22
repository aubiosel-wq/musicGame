// A compact perspective bridge for an authored repeat seam. No answer key enters the renderer.
const inside = (x, y, m) => x >= m.left && x < m.right && y >= m.top && y < m.bottom;
export function projectPickupLoop(width, height, closureChoices) {
  const cols = width >= 260 ? 4 : 2;
  const rows = Math.ceil(closureChoices.length / cols);
  const gap = 7, h = 44, pad = 10;
  const w = Math.min(90, (width - 2 * pad - (cols - 1) * gap) / cols);
  const x0 = (width - cols * w - (cols - 1) * gap) / 2;
  const y0 = height - pad - rows * h - (rows - 1) * gap;
  return { choices: closureChoices.map((ticks,i) => {
    const left = x0 + (i % cols) * (w + gap);
    const top = y0 + Math.floor(i / cols) * (h + gap);
    return {ticks, x:left + w / 2, y:top + h / 2, width:w, height:h, left, top, right:left+w, bottom:top+h};
  }), labelY:y0-15, floorY:y0-32 };
}
function line(ctx, points, color, size = 1) {
  ctx.beginPath();
  points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.strokeStyle=color; ctx.lineWidth=size; ctx.stroke();
}
function shape(ctx, points, color) {
  ctx.beginPath();
  points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function label(ctx, copy, x, y, color = '#f4efdc', size = 12, align = 'center') {
  ctx.font = '650 ' + size + 'px system-ui, sans-serif'; ctx.fillStyle=color;
  ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(copy,x,y);
}
function marker(ctx,x,y,diamond,color) {
  if (diamond) return shape(ctx,[[x,y-5],[x+5,y],[x,y+5],[x-5,y]],color);
  ctx.beginPath();ctx.arc(x,y,4.5,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
}
function draw(ctx, width, height, view) {
  const {choices,labelY,floorY}=projectPickupLoop(width,height,view.closureChoices);
  const back=ctx.createLinearGradient(0,0,0,height);
  back.addColorStop(0,'#273744');back.addColorStop(.57,'#17333c');back.addColorStop(1,'#213640');
  ctx.fillStyle=back;ctx.fillRect(0,0,width,height);

  // A receding deck and raised seam keep the route separate from the metric ruler.
  const rowY=floorY-76, topY=Math.max(62,rowY-65), nearL=width*.07, nearR=width*.93;
  const farL=width*.24, farR=width*.76;
  shape(ctx,[[farL,topY],[farR,topY],[nearR,rowY],[nearL,rowY]],'#36515b');
  for(let n=0;n<=6;n++){
    const t=n/6;
    line(ctx,[[farL+(farR-farL)*t,topY],[nearL+(nearR-nearL)*t,rowY]],'#75918f',1);
  }
  for(let n=0;n<=4;n++){
    const t=n/4, left=farL+(nearL-farL)*t, right=farR+(nearR-farR)*t;
    line(ctx,[[left,topY+(rowY-topY)*t],[right,topY+(rowY-topY)*t]],'#718a89',1);
  }
  const loop=[[width*.83,rowY-11],[width*.92,topY+6],[width*.89,topY-24],
    [width*.12,topY-24],[width*.08,topY+6],[width*.16,rowY-11]];
  line(ctx,loop,view.plan?'#f5cf8e':'#8eaaa5',view.plan?3:1.5);
  shape(ctx,[[width*.16,rowY-7],[width*.12,rowY-14],[width*.17,rowY-20]],view.plan?'#f5cf8e':'#8eaaa5');
  label(ctx,'入口',width*.20,rowY+13);
  label(ctx,'完整小节',width*.50,rowY+13);
  label(ctx,'尾段',width*.80,rowY+13);
  label(ctx,view.plan?'绕回入口 · 已预演':'绕回入口 · 等待预演',width*.5,Math.max(20,topY-40),'#e2ecd9',13);

  const left=width*.12,right=width*.88,y=floorY-8;
  if(view.plan){
    const {reopenPhase}=view.plan;
    const startPhase=(view.meterTicks-view.pickupTicks)%view.meterTicks;
    const pitch = phase => left + (right-left) * phase/(view.meterTicks-1);
    line(ctx,[[left,y],[right,y]],'#a2b8aa',1.4);
    for(let phase=0;phase<view.meterTicks;phase++){
      const x=pitch(phase);
      line(ctx,[[x,y-4],[x,y+4]],'#b6c7bb',1);
      label(ctx,String(phase),x,y+13,'#dce6d9',10);
    }
    const startX=pitch(startPhase), reopenX=pitch(reopenPhase);
    line(ctx,[[startX,y-19],[startX,y]],'#648f8b',1);
    line(ctx,[[reopenX,y-8],[reopenX,y]],'#b1976b',1);
    marker(ctx,startX,y-20,false,'#89ece0');
    marker(ctx,reopenX,y-8,true,'#ffd286');
    label(ctx,'○ 首轮   ◆ 再入　·　拍位格',width*.5,y-36,'#e2ecd9',11);
  }else{
    label(ctx,'入口处的拍位会在预演后出现',width*.5,y-5,'#dae5d9',11);
  }
  choices.forEach(m=>{
    const on=m.ticks===view.closure;
    ctx.fillStyle=on?'#efd09b':'#263e47';ctx.fillRect(m.left,m.top,m.width,m.height);
    ctx.strokeStyle=on?'#f7e4be':'#9baea7';ctx.lineWidth=on?2:1;
    ctx.strokeRect(m.left+1,m.top+1,m.width-2,m.height-2);
    label(ctx,m.ticks + ' 格',m.x,m.y,on?'#232b30':'#fbf4e5',14);
  });
}
export function mountPickupLoop(canvas, choose) {
  let ctx;
  try { ctx=canvas.getContext('2d'); } catch { return null; }
  if (!ctx) return null;
  let view=null, press=null;
  const cancel=()=>{press=null;};
  const paint=()=>{
    if (!view || canvas.hidden) return;
    const {width,height}=canvas.getBoundingClientRect();
    if (width<133 || height<260) return;
    const dpr=Math.min(2,window.devicePixelRatio||1), w=Math.ceil(width*dpr),h=Math.ceil(height*dpr);
    if(canvas.width!==w) canvas.width=w;
    if(canvas.height!==h) canvas.height=h;
    ctx.setTransform(w/width,0,0,h/height,0,0);
    draw(ctx,width,height,view);
  };
  const hit=e=>{
    if(!view||!e.isTrusted||canvas.hidden) return null;
    const r=canvas.getBoundingClientRect();
    return projectPickupLoop(r.width,r.height,view.closureChoices).choices
      .find(m=>inside(e.clientX-r.left,e.clientY-r.top,m))?.ticks ?? null;
  };
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isTrusted||e.button!==0||e.isPrimary===false) return;
    cancel();
    const value=hit(e); if(value!==null) press={id:e.pointerId,value,x:e.clientX,y:e.clientY};
  });
  const moved=e=>Math.hypot(press.x-e.clientX,press.y-e.clientY)>10;
  canvas.addEventListener('pointermove',e=>{if(e.pointerId===press?.id&&moved(e)) cancel();});
  canvas.addEventListener('pointerup',e=>{
    if(!e.isTrusted||e.pointerId!==press?.id) return;
    const value=hit(e)===press.value&&!moved(e)?press.value:null; cancel();
    if(value!==null) choose(value);
  });
  canvas.addEventListener('pointercancel',cancel);
  canvas.addEventListener('pointerleave',cancel);
  if(typeof ResizeObserver==='function') new ResizeObserver(paint).observe(canvas);
  else window.addEventListener('resize',paint);
  return {render(next){view=next;paint();},cancel};
}
