// Isometric cabinet: screen points generated from one orthographic projection so
// drawing and pointer targets share the same source of truth at any width.
const palette=['#f0cc8d','#c3e8ce','#c5c8fa','#f6bfa4'];
const project=(w,h,[x,y,z])=>{
  const scale=Math.min(w/13,h/8.1);
  return [w*.50+(x-z*.54)*scale,h*.54+(z*.39-y)*scale];
};
export function archiveTargets(w,h){
  return [
    ...Array.from({length:4},(_,i)=>({type:'dock',index:i,world:[-3.9+2.6*i,1.02,1.03]})),
    ...Array.from({length:3},(_,i)=>({type:'source',index:i,world:[-3.1+3.1*i,2.5,-3.03]})),
  ].map(x=>{const [left,top]=project(w,h,x.world);return {...x,x:left,y:top};});
}
function vector(ctx,w,h,points,fill,stroke){
  ctx.beginPath();points.forEach((pt,i)=>{const [x,y]=project(w,h,pt);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
  ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
}
function box(ctx,w,h,x,y,z,sx,sy,sz,colors){
  const x2=x+sx,y2=y+sy,z2=z+sz;
  vector(ctx,w,h,[[x,y,z2],[x2,y,z2],[x2,y2,z2],[x,y2,z2]],colors[1],'#758f86');
  vector(ctx,w,h,[[x2,y,z],[x2,y,z2],[x2,y2,z2],[x2,y2,z]],colors[2],'#758f86');
  vector(ctx,w,h,[[x,y2,z],[x2,y2,z],[x2,y2,z2],[x,y2,z2]],colors[0],'#758f86');
}
export function mountArchive(canvas,onSelect){
  const ctx=canvas.getContext('2d');
  if(!ctx){canvas.dataset.raRenderer='unavailable';return {render(){}};}
  canvas.dataset.raRenderer='isometric';
  let frame={};let hit=[];
  function render(next=frame){
    frame=next;
    const bounds=canvas.getBoundingClientRect(),w=Math.round(bounds.width),h=Math.round(bounds.height);
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#304845');sky.addColorStop(1,'#122528');
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    vector(ctx,w,h,[[-6.8,-.4,-3.8],[6.8,-.4,-3.8],[6.8,-.4,4.6],[-6.8,-.4,4.6]],'#243c3c','#6c9388');
    for(let i=0;i<7;i++){
      const x=-6.8+i*2.26;
      vector(ctx,w,h,[[x,-.41,-3.8],[x,-.41,4.6]],null,'#3d5856');
    }
    box(ctx,w,h,-5.2,0,-.4,10.4,.52,2.95,['#50716a','#314e4d','#263e3d']);
    box(ctx,w,h,-5.2,0,-3.70,10.4,1.90,1.33,['#435f5b','#2c4945','#243c3a']);
    hit=archiveTargets(w,h);const scale=Math.min(w/13,h/8.1);
    for(const dock of hit){
      const {type,index,world:[x,y,z]}=dock,color=type==='dock'?palette[index]:'#b5ddd0';
      const isSource=type==='source';
      const chosen=isSource?frame.source===index:frame.active===index;
      const mounted=isSource?chosen:frame.loaded?.[index];
      box(ctx,w,h,x-(isSource?1.09:.92),isSource?1.90:.56,z-.52,
        isSource?2.18:1.84,isSource?.33:.47,1.04,[chosen?color:'#4d7169',mounted?'#627c6e':'#38534d','#304a43']);
      if(isSource){
        box(ctx,w,h,x-.88,2.24,z-.45,1.73,.20,.82,[mounted?'#eecb89':'#c5decd','#627a66','#506758']);
      }
      const tag=isSource?('目 '+(index+1)):['出处','演者','许可','交接'][index];
      const [cx,cy]=[dock.x,dock.y];
      ctx.save();ctx.fillStyle=chosen?'#28372d':'#162c2a';ctx.strokeStyle=chosen?'#f3daa4':color;
      ctx.beginPath();ctx.roundRect(cx-22,cy-11,44,22,5);ctx.fill();ctx.stroke();
      ctx.font='700 '+Math.max(10,Math.min(13,scale*.46))+'px system-ui';ctx.textAlign='center';
      ctx.textBaseline='middle';ctx.fillStyle=chosen?'#ffedbc':color;ctx.fillText(tag,cx,cy);ctx.restore();
    }
    ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.font='11px monospace';ctx.fillStyle='#c5e6d3';
    ctx.fillText('DOCUMENT SCAN  /  PROVENANCE DOCK',10,17);
  }
  new ResizeObserver(()=>render()).observe(canvas);
  canvas.addEventListener('click',event=>{
    const bounds=canvas.getBoundingClientRect(),x=event.clientX-bounds.left,y=event.clientY-bounds.top;
    const match=hit.map(hit=>[hit,Math.hypot(x-hit.x,y-hit.y)])
      .filter(([,distance])=>distance<=30).sort((a,b)=>a[1]-b[1])[0]?.[0];
    if(match)onSelect(match.type,match.index);
  });
  return {render};
}
