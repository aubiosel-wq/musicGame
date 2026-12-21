// Perspective projection of two source-specific time rails and one listening
// bus. A point is attached to its true arrival time and signed coefficient;
// the vertical prism is data, not a hypothetical physical echo path.
export function echoTapTargets(width,height) {
  if (!Number.isFinite(width)||!Number.isFinite(height)||width<110||height<110) return [];
  const w=Math.min(170, .42*width), h=Math.max(44,Math.min(52,.14*height));
  return [{ id:'r1',x:.267*width,y:.923*height,width:w,height:h },
    { id:'r2',x:.733*width,y:.923*height,width:w,height:h }];
}
export function echoHit(x,y,width,height) {
  if (!Number.isFinite(x)||!Number.isFinite(y)) return null;
  return echoTapTargets(width,height).find(p=>Math.abs(x-p.x)<=p.width/2&&Math.abs(y-p.y)<=p.height/2)?.id??null;
}

export function paintEchoDeck(c,w,h,{durationMs,collisionAt,emptyAt,arrivals,selected,delays,gradeShown}) {
  const small=w<390;
  const fs=Math.max(10,Math.min(16,w/31));
  const modelW=[.67,.748,.825], origins=[.166,.132,.101], ys=[.278,.485,.698];
  const zScale=Math.min(44,h*.103);
  const format=n=>n>0?'+'+n:String(n);
  const ink=['#99f0eb','#ffd39a'];
  const dark=['#39878d','#987153'];
  const row=[
    {id:'p1',label:'输入 A',color:ink[0],dark:dark[0]},
    {id:'p2',label:'输入 B',color:ink[1],dark:dark[1]},
    {id:'bus',label:'核对窗',color:'#dcd1fc',dark:'#8075a8'},
  ];
  const map=(at,rail,z=0)=>[w*(origins[rail]+modelW[rail]*at/durationMs),h*ys[rail]-z*zScale];
  const polygon=(points,fill,stroke,weight=1,closed=false)=>{
    c.beginPath();
    points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if (closed||fill) c.closePath();
    if (fill) {c.fillStyle=fill;c.fill();}
    if (stroke){c.strokeStyle=stroke;c.lineWidth=weight;c.stroke();}
  };
  const at=(x,y)=>[w*x,h*y];
  const label=(t,x,y,{color='#f0f6ff',size=fs,align='left',maxWidth=w,weight=690}={})=>{
    c.font=weight+' '+size+'px ui-monospace,system-ui,sans-serif';
    c.fillStyle=color;c.textBaseline='middle';c.textAlign=align;c.fillText(t,x,y,maxWidth);
  };
  const bg=c.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#2b4864');bg.addColorStop(.44,'#1a3148');bg.addColorStop(1,'#101d2d');
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  const light=c.createRadialGradient(w*.22,h*.12,0,w*.22,h*.12,w*.72);
  light.addColorStop(0,'#adc9f04b');light.addColorStop(1,'#9bd4eb00');
  c.fillStyle=light;c.fillRect(0,0,w,h);
  // The plane's perspective tightens as it recedes. Every marked time grid
  // line has the same physical time on both rails, despite screen offset.
  const deck=[at(.166,.177),at(.836,.177),at(.96,.748),at(.055,.748)];
  polygon(deck,'#21394e','#7591ad');
  polygon([at(.055,.748),at(.96,.748),at(.945,.794),at(.069,.794)],'#172c3d','#57728a');
  polygon([at(.836,.177),at(.96,.748),at(.945,.794),at(.826,.209)],'#132535','#49627c');
  const markerStep=durationMs>650?150:125;
  for(let ms=0;ms<=durationMs;ms+=markerStep) {
    const a=map(ms,0), b=map(ms,2);
    polygon([[a[0],h*.183],[b[0],h*.744]],null,'#c1ddfb36');
    label(ms+'',b[0],h*.766,{align:'center',size:fs*.83,color:'#c4d6e9'});
  }
  label('时间 / ms',w*.5,h*.811,{align:'center',color:'#bacde3',size:fs*.82});
  for(const [i,lane] of row.entries()) {
    const [a,y]=map(0,i),[b]=map(durationMs,i);
    polygon([[a,y-11],[b,y-11],[b+6,y+8],[a-4,y+8]],i===2?'#293651':'#263f58','#738ca8');
    polygon([[a-4,y+8],[b+6,y+8],[b+4,y+13],[a-3,y+13]],'#132638','#445c77');
    polygon([[a,y],[b,y]],null,lane.dark,2);
    label(lane.label,a+1,y+28,{color:lane.color,size:fs*.9});
  }
  // Two time fences: the assigned comparison and a checked-empty window.
  for(const [instant,isMain] of [[emptyAt,false],[collisionAt,true]]) {
    if(!Number.isFinite(instant))continue;
    const a=map(instant,0),b=map(instant,2);
    c.save();
    if(!isMain)c.setLineDash([4,4]);
    polygon([[a[0],h*.173],a,map(instant,1),b,[b[0],h*.74]],null,isMain?'#f8e2a8':'#a6bdd487',isMain?2.1:1.25);
    c.restore();
    const suffix=isMain?'核对':'空窗';
    label((small?suffix:suffix+' '+instant+'ms'),a[0],h*(isMain?.147:.116),{align:'center',color:isMain?'#ffdf9b':'#c8d4e4',size:fs*.87});
  }
  const roleOrder={direct:0,d:0,r1:1,r2:2};
  for(const x of arrivals) for(const part of x.parts) {
    const i=part.source==='p1'?0:1;
    const [mx,my]=map(x.at,i);
    const bar=part.gain;
    const dx=roleOrder[part.tap]===0?0:roleOrder[part.tap]===1?-2:2;
    const active=selected===part.tap;
    const half=active?5:3.5, tip=my-bar*zScale;
    const fill=row[i].color;
    polygon([[mx-half+dx,my],[mx+half+dx,my],[mx+half+dx,tip],[mx-half+dx,tip]],fill,active?'#fff1c6':'#b1d8e1',.8);
    polygon([[mx+half+dx,my],[mx+half+dx+3,my-2],[mx+half+dx+3,tip-2],[mx+half+dx,tip]],row[i].dark,null);
    polygon([[mx-4+dx,tip],[mx+4+dx,tip],[mx+7+dx,tip-2],[mx-1+dx,tip-2]],'#e6f9f0',null);
    if(!small||x.at===collisionAt)label(format(bar),mx+dx,tip+(bar>0?-9:9),{align:'center',size:fs*.78,color:fill});
  }
  // Only presence/provenance at the comparison point is drawn before an
  // explicit check; a zero output isn't silently replaced by no arrival.
  const cmp=arrivals.find(x=>x.at===collisionAt);
  if(cmp?.parts.length) {
    const [x,y]=map(collisionAt,2);
    for(const [j,part] of cmp.parts.entries()) {
      const offset=(j-(cmp.parts.length-1)/2)*9;
      c.beginPath();c.arc(x+offset,y,3.2,0,Math.PI*2);c.fillStyle=part.source==='p1'?ink[0]:ink[1];c.fill();
    }
    if(gradeShown)label('合计 '+format(cmp.gain),Math.min(w*.8,x+10),y+31,{size:fs*.85,color:'#f8e2a8'});
  }
  for(const p of echoTapTargets(w,h)) {
    const {x,y,width,height,id}=p, x1=x-width/2,x2=x+width/2,y1=y-height/2,y2=y+height/2, on=selected===id;
    polygon([[x1,y1],[x2-5,y1],[x2,y1+6],[x2,y2],[x1,y2]],on?'#675939':'#253c54',on?'#ffdc9d':'#748ba6',on?2:1);
    polygon([[x1,y2],[x2,y2],[x2-3,y2+4],[x1+3,y2+4]],'#12283a','#4e667d');
    label(id==='r1'?'早反射':'晚反射',x,y-fs*.51,{align:'center',size:fs*.94,color:on?'#fff0c9':'#e4f0ff'});
    label(delays[id]==null?'未设':delays[id]+' ms',x,y+fs*.62,{align:'center',size:fs*.82,color:on?'#ffdf9b':'#b8d1ed'});
  }
}
