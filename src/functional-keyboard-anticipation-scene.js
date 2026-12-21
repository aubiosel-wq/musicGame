const camera=(w,h)=>(x,y,z)=>{
  const depth=1+z*.083;
  return [w/2+x*w*.071*depth,h*.53+z*h*.133-y*h*.161*depth];
};
const quad=(p,x1,x2,y,z1,z2)=>[p(x1,y,z1),p(x2,y,z1),p(x2,y,z2),p(x1,y,z2)];
const range=(w,h,exercise)=>{
  const p=camera(w,h),left=exercise.prior.atBeat-.40,right=exercise.releaseBeat+.28;
  return {p,t:(beat)=>-5.05+10.10*(beat-left)/(right-left)};
};
const colorOfBeat=(seg)=>({prior:'#a3bac0',early:'#f8c988',landing:'#abebd6',carry:'#f7e1a1'})[seg]||'#b8d3d3';
export function anticipationStageTargets(w,h,exercise){
  const {p}=range(w,h,exercise),spread=8.3/exercise.choices.length;
  const slots=['entry','landing'].map((id,i)=>{
    const x=i===0?-2.55:2.55,z=.63,y=.27;
    return {id,center:p(x,y,z+.35),polygon:quad(p,x-1.36,x+1.36,y,z,z+.72)};
  });
  return {slots,keys:exercise.choices.map((midi,i)=>{
    const x=-4.15+spread*(i+.5),z=1.81,y=.48;
    return {midi,center:p(x,y,z+.38),polygon:quad(p,x-spread*.43,x+spread*.43,y,z,z+.76)};
  })};
}
function paintPoly(ctx,points,fill,stroke,width=1,open=false){
  ctx.beginPath();
  for(const [i,[x,y]] of points.entries()){if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
  if(!open)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function label(ctx,w,text,at,color='#f1e9d3',size=1){
  ctx.font='720 '+Math.round(Math.max(10,Math.min(18,w*.026))*size)+'px system-ui,sans-serif';
  ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(text,...at);
}
function circle(ctx,[x,y],r,fill,stroke){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.25;ctx.stroke();}
}
function inside(x,y,poly){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [ax,ay]=poly[i],[bx,by]=poly[j];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)hit=!hit;
  }
  return hit;
}
function shortPitch(exercise,midi){
  if(exercise.pitchNames?.[midi])return exercise.pitchNames[midi];
  const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
  return names[((midi%12)+12)%12]+(Math.floor(midi/12)-1);
}
export function mountAnticipationStage(canvas,{onSlot,onPitch}){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* equivalent native controls below */}
  if(!ctx){canvas.dataset.fkaRenderer='unavailable';return {render(){}};}
  canvas.dataset.fkaRenderer='perspective';
  const win=canvas.ownerDocument.defaultView;
  let state,targets,width=0,height=0,DPR=1;
  function redraw(){
    if(!state||!canvas.clientWidth||!canvas.clientHeight)return;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,win.devicePixelRatio||1,1670/w);
    if(width!==w||height!==h||DPR!==dpr){
      width=w;height=h;DPR=dpr;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const {exercise,draft,active,plan,beat}=state,{p,t}=range(w,h,exercise),edge=t(exercise.boundaryBeat);
    targets=anticipationStageTargets(w,h,exercise);
    const wall=ctx.createLinearGradient(0,0,w,h);wall.addColorStop(0,'#253241');wall.addColorStop(.5,'#263e4d');wall.addColorStop(1,'#222d3c');
    ctx.fillStyle=wall;ctx.fillRect(0,0,w,h);
    const canopy=ctx.createRadialGradient(w*.5,h*.24,0,w*.5,h*.24,w*.62);
    canopy.addColorStop(0,'#ffd39c38');canopy.addColorStop(1,'#ffd39c00');ctx.fillStyle=canopy;ctx.fillRect(0,0,w,h);
    const face=(x1,x2,y,z1,z2,fill,stroke)=>paintPoly(ctx,quad(p,x1,x2,y,z1,z2),fill,stroke);
    const line=(points,ink,weight)=>paintPoly(ctx,points.map(q=>p(...q)),null,ink,weight,true);
    face(-6.45,6.45,0,-2.95,2.75,'#293946','#657482');
    for(let x=-5.5;x<6;x+=1.1)line([[x,0,-2.95],[x,0,2.75]],'#425566',.8);
    for(let z=-2.6;z<2.76;z+=.60)line([[-6.45,0,z],[6.45,0,z]],'#425566',.8);
    for(const [i,symbol] of [exercise.initial.symbol,exercise.next.symbol].entries()){
      const x=i===0?-3.25:3.25,ink=i?'#c1f0e5':'#f7dfb3';
      const plate=[p(x-1.30,.62,-1.96),p(x+1.30,.62,-1.96),p(x+1.30,1.70,-1.96),p(x-1.30,1.70,-1.96)];
      paintPoly(ctx,plate,i?'#385e63':'#634d46',ink,1.1);
      label(ctx,w,symbol,p(x,1.16,-1.96),ink,1.2);
      line([[x-1.30,0,-1.96],[x-1.30,1.70,-1.96]],ink,1);line([[x+1.30,0,-1.96],[x+1.30,1.70,-1.96]],ink,1);
    }
    face(-5.25,edge,.025,-1.17,.39,'#4b4445','#a4816d');
    face(edge,5.25,.025,-1.17,.39,'#37535b','#7ba2a3');
    line([[edge,.08,-1.35],[edge,.08,.43]],'#ffd7a1',2.25);
    for(const value of exercise.entryOptions){
      const x=t(value);
      line([[x,.06,.16],[x,.06,.37]],value===draft.entryBeat?'#ffdfaa':'#b5c6c6',1.25);
    }
    const drawEvents=plan?.events?.filter(({role})=>role==='line')??[];
    for(const ev of drawEvents){
      const x1=t(ev.atBeat),x2=t(ev.atBeat+ev.lengthBeats),ink=colorOfBeat(ev.segment);
      if(x1===x2)continue;
      face(x1,x2,.24,-.78,-.13,ink,'#e5ece3');
      paintPoly(ctx,[p(x1,0,-.13),p(x2,0,-.13),p(x2,.24,-.13),p(x1,.24,-.13)],'#536a72','#aaa992');
      circle(ctx,p(x1,.285,-.43),Math.max(3,w*.0085),'#263c48','#fff7d6');
      if(x2-x1>.50)label(ctx,w,shortPitch(exercise,ev.midi),p((x1+x2)/2,.31,-.47),'#26343e',.90);
      if(ev.segment==='carry'&&x1<edge&&x2>edge){
        // This crossing has no second marker, matching a single envelope.
        line([[edge,.255,-.70],[edge,.255,-.24]],'#5f553d',1.4);
      }
    }
    if(Number.isFinite(beat)){
      const x=t(beat);
      if(x>=-5.25&&x<=5.25)line([[x,.33,-1.22],[x,.33,.38]],'#f1ffea',1.6);
    }
    for(const item of targets.slots){
      const enabled=draft.join!=='late'||item.id!=='entry';
      const canUse=enabled&&(draft.join!=='hold'||item.id!=='landing');
      const hi=active===item.id&&canUse;
      paintPoly(ctx,item.polygon,hi?'#eac48e':canUse?'#405d69':'#394753',hi?'#ffe2b6':'#899fa9',hi?1.5:1);
      label(ctx,w,item.id==='entry'?'早键':'边界键',item.center,hi?'#263747':'#dbe5de',.96);
    }
    const activeMidi=active==='entry'?draft.entryMidi:draft.landingMidi;
    for(const item of targets.keys){
      const hi=item.midi===activeMidi,x=item.center[0],y=item.center[1];
      const dark=shortPitch(exercise,item.midi).includes('♯')||shortPitch(exercise,item.midi).includes('♭');
      paintPoly(ctx,item.polygon.map(([px,py])=>[px,py+4]),'#3e4852','#6d8891');
      paintPoly(ctx,item.polygon,hi?'#b8eadc':dark?'#344456':'#e9dbc3',hi?'#e0fff1':dark?'#9db1bf':'#bca991',hi?1.6:1);
      label(ctx,w,shortPitch(exercise,item.midi),[x,y],hi||!dark?'#263747':'#f5e9d5',1);
    }
    label(ctx,w,'换和弦',p(edge,.13,-1.46),'#fff0ce',.92);
  }
  canvas.addEventListener('click',event=>{
    if(!targets)return;
    const {left,top}=canvas.getBoundingClientRect(),x=event.clientX-left,y=event.clientY-top;
    const slot=targets.slots.find(t=>inside(x,y,t.polygon));if(slot){onSlot(slot.id);return;}
    const key=targets.keys.find(t=>inside(x,y,t.polygon));if(key)onPitch(key.midi);
  });
  if(typeof win.ResizeObserver==='function')new win.ResizeObserver(redraw).observe(canvas);
  else win.addEventListener('resize',redraw);
  return {render(next){state=next;redraw();}};
}
