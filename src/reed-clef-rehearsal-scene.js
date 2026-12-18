import {STEP_MIN,STEP_MAX,CLEFS,PARTS,ledgerSteps} from './reed-clef-rehearsal-model.js';
const corners=(x,z,l,w,h=0)=>[[x,z,h],[x+l,z,h],[x+l,z+w,h],[x,z+w,h]];
const clamp=(a,l,r)=>Math.min(r,Math.max(l,a));
export function geometry(w,h,beats){
 const project=([x,z,y=0])=>{
  const k=.69+.30*z;
  return [w*(.5+(x-.5)*k*.94),h*(.185+.755*z-y*k)];
 };
 const poly=(x,z,l,d,y=0)=>corners(x,z,l,d,y).map(project);
 const col=i=>.20+.755*(i+.5)/beats;
 const depth=step=>.205+(STEP_MAX-step)*.0303;
 const point=(i,step)=>project([col(i),depth(step),.046]);
 function stepOf(y){
  let value=0,dist=Infinity;
  for(let s=STEP_MIN;s<=STEP_MAX;s++){
   const d=Math.abs(y-point(0,s)[1]);if(d<dist){value=s;dist=d;}
  }
  return value;
 }
 function colOf(x,y){
  const step=stepOf(y);let j=0,dist=Infinity;
  for(let i=0;i<beats;i++){const d=Math.abs(x-point(i,step)[0]);if(d<dist){j=i;dist=d;}}
  return j;
 }
 return {project,poly,point,col,depth,colOf,stepOf};
}
export function mountStaff(canvas,events){
 let ctx;
 try{ctx=canvas.getContext('2d');}catch{}
 if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='reed-perspective';
 let state,grid,hold=null;
 function render(v){
  state=v;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);const g=geometry(w,h,v.brief.beats);grid=g;
  function shape(top,fill,stroke=null){
   ctx.beginPath();ctx.moveTo(...top[0]);for(const p of top.slice(1))ctx.lineTo(...p);ctx.closePath();
   ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
  }
  function box(x,z,l,d,y,t,b,s,edge){
   const p=g.poly(x,z,l,d,y),q=g.poly(x,z,l,d);
   shape([p[1],q[1],q[2],p[2]],s);shape([p[3],p[2],q[2],q[3]],b);shape(p,t,edge);
  }
  function line(a,b,color,size=1){
   ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineWidth=size;ctx.strokeStyle=color;ctx.stroke();
  }
  function text(t,pt,color,size=11,align='center'){
   ctx.font='650 '+size+'px ui-monospace,monospace';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(t,...pt);
  }
  const bg=ctx.createLinearGradient(0,0,w*.45,h);
  bg.addColorStop(0,'#14293a');bg.addColorStop(.53,'#394843');bg.addColorStop(1,'#101c28');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(w*.54,h*.18,0,w*.54,h*.18,h*.58);glow.addColorStop(0,'#ffce986e');glow.addColorStop(1,'#7d857700');
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,h*.78);
  box(.045,.004,.908,.145,.074,'#46565a','#27343a','#252e35','#a2ada9');
  text(PARTS[v.part].tag+'  ·  M.'+(v.start/v.brief.beats+1),g.project([.5,.082,.084]),PARTS[v.part].color,w<340?13:16);
  box(.035,.175,.93,.779,.038,'#34474d','#182933','#19303a','#859b9b');
  const staffTop=g.depth(8),staffBottom=g.depth(0);
  shape(g.poly(.069,staffTop-.031,.86,staffBottom-staffTop+.062,.046),'#e6dbc2');
  const anchor=CLEFS[v.clef].anchorStep;
  for(let s=0;s<=8;s+=2){
   const z=g.depth(s);
   line(g.project([.09,z,.046]),g.project([.924,z,.046]),s===anchor?'#5f5576':'#333943',s===anchor?1.7:1);
  }
  const cl={bass:'F',tenor:'C',treble:'G'}[v.clef];
  text(cl,g.project([.13,g.depth(anchor),.048]),'#354453',w<350?17:22);
  for(let i=0;i<v.brief.beats;i++){
   const x=g.col(i);
   if(i+v.start===v.selected){
    shape(g.poly(x-.068,.191,.136,.688,.047),'#9cd7c04e','#afd9ccaa');
   }
   text(String(i+1),g.project([x,.923,.044]),'#f0e9df',w<400?11:12);
   const row=v.rows[i];if(!row?.glyph)continue;
   const step=row.glyph.step,pt=g.point(i,step),acc=row.glyph.acc;
   for(const s of ledgerSteps(step)){
    const d=g.depth(s);line(g.project([x-.048,d,.047]),g.project([x+.053,d,.047]),'#dbd0b6',1.5);
   }
   const body=step>=0&&step<=8?'#20343a':'#f2dfc2';
   ctx.fillStyle=body;ctx.beginPath();ctx.ellipse(pt[0],pt[1],w<340?6:7,w<340?3.6:4.6,-.26,0,Math.PI*2);ctx.fill();
   line([pt[0]+5,pt[1]],[pt[0]+5,pt[1]-15],body,1.35);
   if(row.len===.5)line([pt[0]+5,pt[1]-15],[pt[0]+10,pt[1]-10],body,1.25);
   if(acc)text({'-2':'𝄫','-1':'♭','1':'♯','2':'𝄪'}[acc],[pt[0]-12,pt[1]],body,w<380?12:14);
  }
  if(v.playing)text('监听',g.project([.15,.913,.046]),'#ffd9aa',10);
 }
 const xy=e=>{
  const r=canvas.getBoundingClientRect();
  return [(e.clientX-r.left)*canvas.clientWidth/r.width,(e.clientY-r.top)*canvas.clientHeight/r.height];
 };
 canvas.addEventListener('pointerdown',e=>{
  if(!grid||!state||hold||!e.isPrimary||e.button!==0)return;
  const [x,y]=xy(e),w=canvas.clientWidth;
  if(x<.14*w||x>.94*w||y<grid.point(0,STEP_MAX)[1]-12||y>grid.point(0,STEP_MIN)[1]+20)return;
  const beat=state.start+grid.colOf(x,y);
  hold={id:e.pointerId,y,moved:false,beat};
  canvas.setPointerCapture(e.pointerId);events('select',beat);
 });
 canvas.addEventListener('pointermove',e=>{
  if(hold?.id!==e.pointerId)return;
  const [,y]=xy(e);
  if(!hold.moved&&Math.abs(y-hold.y)<4)return;
  hold.moved=true;events('step',hold.beat,clamp(grid.stepOf(y),STEP_MIN,STEP_MAX));
 });
 const done=e=>{if(hold?.id===e.pointerId)hold=null;};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,done);
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(state)render(state);}).observe(canvas);
 else window.addEventListener('resize',()=>{if(state)render(state);});
 return {render};
}
