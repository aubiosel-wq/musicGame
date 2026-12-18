import {MAX,MIN,pitchName,analysisName} from './pivot-composition-model.js';
const v=(x,y,z)=>[x,y,z], colors=['#e9ac79','#b7d6ea','#b7e6cb'];
function path(ctx,pts,fill,stroke,width=1,closed=true){
  ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function camera(w,h){
  const angle=.58,c=Math.cos(angle),s=Math.sin(angle),f=Math.min(w*1.21,h*2.04);
  return ([x,y,z])=>{
    const y0=y-12.9,z0=z+16.2,depth=z0*c-y0*s;
    return [w*.5+x*f/depth,h*.94-(y0*c+z0*s)*f/depth];
  };
}
const station=(i)=>({x:(i%3-1)*5.55,z:i<3?13.8:4.85});
function noteLocation(p,i,voice,pitch){
  const box=station(i),x=box.x+(voice-1)*1.41,z=box.z-1.02;
  const lift=Number.isInteger(pitch)?(pitch-65)*.032:0,top=1.54+voice*.35+lift;
  const [centerX,centerY]=p(v(x,top,z)),[edge]=p(v(x+.66,top,z));
  return {i,voice,pitch,x,z,top,center:[centerX,centerY],width:Math.max(13,(edge-centerX)*1.23)};
}
export function compositionTargets(w,h,draft){
  const p=camera(w,h);
  return draft.upper.flatMap((row,i)=>row.map((pitch,voice)=>noteLocation(p,i,voice,pitch)));
}
function hall(ctx,p,w,h){
  const color=ctx.createLinearGradient(0,0,w,h);
  color.addColorStop(0,'#252a3a');color.addColorStop(.52,'#384d59');color.addColorStop(1,'#273647');
  ctx.fillStyle=color;ctx.fillRect(0,0,w,h);
  const flame=ctx.createRadialGradient(w*.51,h*.26,0,w*.51,h*.26,w*.64);
  flame.addColorStop(0,'#d9b58d53');flame.addColorStop(1,'#526f7700');ctx.fillStyle=flame;ctx.fillRect(0,0,w,h);
  const face=(points,fill,stroke,width)=>path(ctx,points.map(p),fill,stroke,width);
  const line=(points,stroke,width)=>path(ctx,points.map(p),null,stroke,width,false);
  face([v(-16,0,-2),v(16,0,-2),v(12,0,25),v(-12,0,25)],'#273a48','#748893');
  for(let x=-15;x<=15;x+=1.6)line([v(x,.01,-2),v(x,.01,25)],'#455a68',.8);
  for(let z=-2;z<=25;z+=1.62)line([v(-15,.01,z),v(15,.01,z)],'#425765',.77);
  for(const s of [-1,1]){
    const x=s*10.4;
    face([v(x,0,1),v(x,0,23),v(x,7.8,23),v(x,7.8,1)],'#3b4855','#849096');
    for(let z=1;z<23;z+=3.64){
      line([v(x-s*.12,0,z),v(x-s*.12,7.75,z)],'#8a9e9d',2.2);
      line([v(x-s*.15,4.15,z+.3),v(x-s*.15,6.32,z+.3)],'#d9bc90',1.45);
    }
  }
  face([v(-9.6,0,21.8),v(9.6,0,21.8),v(9.6,6.2,21.8),v(-9.6,6.2,21.8)],'#425d64','#91a598');
  for(let x=-8;x<=8;x+=1.4)line([v(x,1,21.7),v(x,5.92-Math.abs(x)*.122,21.7)],'#829f96',1.25);
  for(const z of [4.85,13.8]){
    face([v(-8.23,.12,z-1.2),v(8.23,.12,z-1.2),v(8.23,.12,z+1.35),v(-8.23,.12,z+1.35)],'#354d5b','#8fa69b');
    line([v(-8.23,.14,z-.95),v(8.23,.14,z-.95)],'#ae8c79',1.35);
  }
}
function stage(ctx,p,state,targets,w){
  const small=Math.max(9,Math.min(15,Math.round(w*.026))),font=Math.max(10,Math.min(19,Math.round(w*.033)));
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(let i=0;i<6;i++){
    const {x,z}=station(i),lit=state.play===i,active=state.index===i;
    const box=[v(x-2.44,.45,z-1.32),v(x+2.44,.45,z-1.32),v(x+2.44,.45,z+1.07),v(x-2.44,.45,z+1.07)];
    path(ctx,box.map(p),lit?'#527c73':'#435567',active?'#f8d39e':'#91a79f',active?2:1);
    const [a,b]=p(v(x,3.16,z+.38)),[u,y]=p(v(x,.54,z-1.32));
    ctx.font=`810 ${font}px system-ui`;ctx.fillStyle=active?'#ffe7af':'#e1f0df';
    ctx.fillText(String(i+1).padStart(2,'0')+'  '+analysisName(state.room,state.room.bass[i+2],state.chords[i]),a,b);
    ctx.font=`700 ${small}px system-ui`;ctx.fillStyle='#dcddd7';
    ctx.fillText('低音 '+pitchName(state.room.bass[i+2],state.room.flat),u,y+3);
  }
  for(const tone of targets){
    const {x,z,top,voice,i,pitch}=tone,[u,y]=tone.center,color=colors[voice],chose=i===state.index&&voice===state.voice;
    path(ctx,[v(x-.43,.48,z),v(x+.43,.48,z),v(x+.46,top,z),v(x-.46,top,z)].map(p),Number.isInteger(pitch)?color+'98':'#293d4d',color,1.05);
    const wide=Math.max(10,tone.width);
    path(ctx,[[u-wide,y-7],[u+wide,y-7],[u+wide,y+7],[u-wide,y+7]],chose?'#efd4a3':Number.isInteger(pitch)?color:'#334b60',chose?'#ffeac9':color,1.16);
    ctx.font=`760 ${small}px system-ui`;ctx.fillStyle=Number.isInteger(pitch)||chose?'#253544':'#e9ece3';
    ctx.fillText(Number.isInteger(pitch)?pitchName(pitch,state.room.flat):['低','中','高'][voice],u,y);
  }
}
export function mountPivot(canvas,{select,write}){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native route remains complete */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView,bg=canvas.ownerDocument.createElement('canvas');let cache;
  try{cache=bg.getContext('2d',{alpha:false});}catch{/* direct render */}
  let state,w=0,h=0,dpr,p,targets,motion;
  function draw(resize=false){
    if(!state)return;
    if(!w||resize){
      const b=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(b.width)),height=Math.max(1,Math.round(b.height)),density=Math.min(2,win.devicePixelRatio||1,1600/width);
      if(w!==width||h!==height||dpr!==density){
        w=width;h=height;dpr=density;p=camera(w,h);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
        if(cache){bg.width=canvas.width;bg.height=canvas.height;cache.setTransform(dpr,0,0,dpr,0,0);hall(cache,p,w,h);}
      }
    }
    if(cache)ctx.drawImage(bg,0,0,w,h);else hall(ctx,p,w,h);
    targets=compositionTargets(w,h,state.draft);stage(ctx,p,state,targets,w);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!targets||e.button!==0||e.isPrimary===false)return;
    const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*w/b.width,y=(e.clientY-b.top)*h/b.height;
    const node=targets.map(t=>({t,d:Math.hypot(x-t.center[0],y-t.center[1])})).filter(r=>r.d<r.t.width+7).sort((a,b)=>a.d-b.d)[0]?.t;
    if(!node)return;
    e.preventDefault();select(node.i,node.voice);motion={node,start:e.clientY,id:e.pointerId,wrote:false};
    try{canvas.setPointerCapture(e.pointerId);}catch{/* tap still edits selection */}
  });
  canvas.addEventListener('pointermove',e=>{
    if(!motion||e.pointerId!==motion.id)return;
    const diff=Math.round((motion.start-e.clientY)/11),node=motion.node;
    if(diff||motion.wrote){
      const next=Math.max(MIN,Math.min(MAX,(node.pitch??[58,65,72][node.voice])+diff));
      if(state.draft.upper[node.i][node.voice]!==next){write(next,false);motion.wrote=true;}
    }
  });
  const release=e=>{
    if(e.pointerId!==motion?.id)return;
    const old=motion;motion=null;
    if(old.wrote&&e.type==='pointerup')write(state.draft.upper[old.node.i][old.node.voice],true);
  };
  canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);
  const resize=()=>draw(true);
  if(win.ResizeObserver)new win.ResizeObserver(resize).observe(canvas);else win.addEventListener('resize',resize);
  return {render(next){state=next;draw();}};
}
