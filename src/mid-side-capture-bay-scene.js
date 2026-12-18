// Projection of the task's public virtual stage and the user's actual draft.
// Signed lobe shapes are diagrams, not a second copy of the audio model.
const rad=d=>d*Math.PI/180;
const norm=d=>((d+180)%360+360)%360-180;
const finite=Number.isFinite;
const hl=d=>[Math.sin(rad(d)),Math.cos(rad(d))];
const plus=(p,v,k=1)=>[p[0]+v[0]*k,p[1]+v[1]*k];
const isPos=p=>Array.isArray(p)&&p.length===2&&p.every(finite);
const capName=x=>x==='side'?'Side':'Mid';
const sig=s=>s===1?'+':s===-1?'−':'断';
const labels={coincident:'中央',leftSleeve:'左套',rightSleeve:'右套',backSleeve:'后套'};
const alias={C:'中央声源',L:'左声源',R:'右声源'};
function branchOf(b){
  const f=typeof b==='string'?b.split('-'):[b?.channel,b?.source];
  return {channel:f[0]==='R'?'R':'L',source:f[1]==='side'?'side':'mid'};
}
function displayAngle(v){
  const n=norm(v);
  return (n>0?'+':n<0?'−':'')+Math.abs(n)+'°';
}
function projection(w,h){
  const base=Math.min(w/8.4,83),v=h*.071;
  return ([x,z],lift=0)=>({x:w*.475+base*((x-.35)*(1-.052*z)+z*.135),y:h*.402-v*z+x*base*.092-lift*(1-.045*z)});
}
export function projectMidSideControls(w,h,view){
  if(!view?.meta||w<218||h<400)return {controls:[],project:()=>null};
  const {meta}=view,slots=Object.values(meta.mounts??{}).filter(m=>isPos(m.pos)),project=projection(w,h);
  const active=view.active==='side'?'side':'mid',draft=view.draft??{},selected=draft[active]??{};
  const tool=['mount','yaw','patch'].includes(view.tool)?view.tool:'mount',branch=branchOf(view.branch),controls=[];
  const top=h-225,sz=46;
  const push=(d,x,y)=> controls.push({...d,x,y,width:sz,height:sz,left:x-sz/2,right:x+sz/2,top:y-sz/2,bottom:y+sz/2});
  if(tool==='mount'){
    const ordered=slots.map(m=>({...m,point:project(m.pos)})).sort((a,b)=>a.point.x-b.point.x||a.point.y-b.point.y);
    for(const [i,m] of ordered.entries()){
      const x=w/2+(i-(ordered.length-1)/2)*53,y=top+101;
      push({kind:'slot',capsule:active,slot:m.id,point:m.point,selected:selected.slot===m.id,label:labels[m.id]??m.label},x,y);
    }
  }else if(tool==='yaw'){
    // Nearby world yaw detents can be only 15° apart in the second room.
    // All detents have the same physical hand size; the hub and glyphs map
    // their true angles rather than crowding touch targets around a circle.
    const offers=[...new Set(meta.yaws??[])].filter(finite)
      .sort((a,b)=>norm(a-meta.frontYaw)-norm(b-meta.frontYaw));
    const capacity=Math.max(1,Math.floor((w-64)/50)+1),cols=Math.min(capacity,Math.ceil(offers.length/2));
    const rowCount=cols?Math.ceil(offers.length/cols):0;
    for(let row=0;row<rowCount;row++){
      const values=offers.slice(row*cols,(row+1)*cols);
      for(const [col,yaw] of values.entries()){
        const angle=norm(yaw-meta.frontYaw),glyph=hl(angle);
        push({kind:'yaw',capsule:active,yaw,angle,glyph,selected:selected.yaw===yaw,label:displayAngle(angle)},
          w/2+(col-(values.length-1)/2)*50,top+(rowCount>2?77:91)+row*49);
      }
    }
  }else{
    const arr=draft[branch.channel],i=branch.source==='mid'?0:1;
    for(const [j,sign] of (meta.branchSigns??[-1,0,1]).entries()){
      push({kind:'polarity',channel:branch.channel,source:branch.source,sign,selected:arr?.[i]===sign,label:sig(sign)},w/2+(j-1)*61,top+163);
    }
  }
  return {controls,project,active,tool,branch,top};
}
function shape(ctx,ps,fill,stroke,weight=1){
  if(ps.length<2||ps.some(p=>!p))return;ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.lineWidth=weight;ctx.strokeStyle=stroke;ctx.stroke();}
}
function thread(ctx,ps,c,w=1,dash=[]){
  if(ps.length<2||ps.some(p=>!p))return;ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.lineWidth=w;ctx.strokeStyle=c;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function box(ctx,x,y,w,h,r,fill,stroke,width=1){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
}
function spot(ctx,p,r,color,edge,width=1){
  ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();if(edge){ctx.lineWidth=width;ctx.strokeStyle=edge;ctx.stroke();}
}
function label(ctx,s,x,y,color=' #f2e7cd',size=12,weight='650',align='center'){
  ctx.fillStyle=color.trim();ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,y);
}
const BRASS='#edc68a',COLD='#b5d9df',PAPER='#f4ead4',MUTED='#bacdc6';
function polar(ctx,P,p,c){
  if(!['cardioid','figure8','omni'].includes(c.pattern))return;
  const k=c.pattern==='figure8'?.83:.78,y=c.yaw,verts=(a,b,fn)=>Array.from({length:25},(_,i)=>{
    const deg=a+(b-a)*i/24;return P(plus(p,hl(y+deg),k*fn(rad(deg))),.8);
  });
  if(c.pattern==='figure8'){
    shape(ctx,verts(-90,90,x=>Math.cos(x)),'#d9aa6855',BRASS,1.55);
    const vv=verts(90,270,x=>-Math.cos(x));shape(ctx,vv,'#8fbdcd3c',COLD,1.4);
    for(const offset of [-24,0,24]){
      const u=hl(y+180+offset);thread(ctx,[P(plus(p,u,.30),1),P(plus(p,u,.65*Math.cos(rad(offset))),1)],'#a7c7c4',.9,[2,2]);
    }
    const qp=P(plus(p,hl(y),k*.79)),qm=P(plus(p,hl(y+180),k*.79));
    for(const [s,q,color] of [['+',qp,BRASS],['−',qm,COLD]]){
      spot(ctx,q,7,'#253b46',color);label(ctx,s,q.x,q.y,color,11,'800');
    }
  }else{
    shape(ctx,verts(0,360,x=>c.pattern==='omni'?.76:.5+.5*Math.cos(x)),c.pattern==='omni'?'#a6bfb333':'#b9d9ce48','#d7e6ce',1.4);
  }
}
function paintWorld(ctx,w,h,g,view){
  const P=g.project,D=view.draft??{},M=view.meta,anchor=M.anchor;
  const pts=[[-3.7,-1.08],[4.65,-1.08],[4.65,4.12],[-3.7,4.12]];
  const wood=ctx.createLinearGradient(0,h*.15,0,h*.47);
  wood.addColorStop(0,'#597779');wood.addColorStop(1,'#3e5b68');
  shape(ctx,pts.map(p=>P(p,-11)),'#293b47','#798f8c');
  shape(ctx,[P(pts[0]),P(pts[1]),P(pts[1],-11),P(pts[0],-11)],'#485a57','#9c957f');
  shape(ctx,pts.map(p=>P(p)),wood,'#9ba69c',1.2);
  for(let z=-1;z<=4;z+=.5)thread(ctx,[P([-3.7,z]),P([4.65,z])],z%1===0?'#82928e':'#607981',z%1===0?1:.65);
  for(let x=-3; x<=4; x+=.5)thread(ctx,[P([x,-1.08]),P([x,4.12])],x%1===0?'#869893':'#5e7680',x%1===0?.9:.6);
  if(isPos(anchor)&&finite(M.frontYaw)){
    const line=hl(M.frontYaw),front=P(plus(anchor,line,1.14)),a=P(plus(anchor,line,.42));
    thread(ctx,[a,front],'#e2daba',1.18,[4,4]);
    for(const da of [-28,28])thread(ctx,[front,P(plus(plus(anchor,line,1.14),hl(M.frontYaw+180+da),.17))],'#e2daba',1.2);
  }
  const candidateCaps=[];
  for(const role of ['mid','side']){
    const c=D[role],p=M.mounts?.[c?.slot]?.pos;
    if(isPos(p)&&finite(c?.yaw)){polar(ctx,P,p,c);candidateCaps.push({role,c,p});}
  }
  for(const m of Object.values(M.mounts??{})){
    if(!isPos(m.pos))continue;
    const q=P(m.pos);spot(ctx,q,4.6,'#2a4149','#e3c58c',1.05);
    const selected=D[g.active]?.slot===m.id;
    if(selected)spot(ctx,q,6.6,'#324651',BRASS,2.1);
  }
  // Speakers are public geometric evidence, not a simulation of real studio devices.
  for(const s of Object.values(M.sources??{}).sort((a,b)=>b.pos?.[1]-a.pos?.[1])){
    if(!isPos(s.pos))continue;
    const p=P(s.pos),cap=P(s.pos,24),size=w<350?17:21;
    thread(ctx,[p,cap],'#273a47',3);
    box(ctx,cap.x-size/2,cap.y-8,size,19,3,'#263d49','#dacaa1',1.15);spot(ctx,{x:cap.x,y:cap.y+2},3.8,'#688b90','#a3ada0');
    label(ctx,s.id??'音',cap.x,cap.y-16,PAPER,11,'800');
  }
  for(const {role,c,p} of candidateCaps){
    const active=role===g.active,from=P(p),lift=role==='side'?35:17,t=P(p,lift);
    const capColor=role==='side'?COLD:BRASS;
    thread(ctx,[from,t],role==='side'?'#9ec1c1':'#bfa781',1.25,role==='side'?[3,3]:[]);
    const tip=P(plus(p,hl(c.yaw),.28),lift),tail=P(plus(p,hl(c.yaw+180),.20),lift);
    thread(ctx,[tail,tip],'#1d2b35',9);thread(ctx,[tail,tip],capColor,5.5);spot(ctx,tip,3.1,'#263d49',capColor);
    const tagX=t.x+(role==='side'?17:-18);
    box(ctx,tagX-9,t.y-8,18,15,4,active?capColor:'#243c46',capColor,active?1.6:.8);
    label(ctx,role==='side'?'S':'M',tagX,t.y-.5,active?'#27343a':PAPER,11,'800');
  }
  label(ctx,'世界坐标 · 场地前方以虚线标记',14,28,PAPER,12,'730','left');
  label(ctx,'C 中央 / L 左 / R 右',w-14,h*.45+13,MUTED,10.5,'650','right');
}
function paintPatch(ctx,w,g,d){
  const {top,branch}=g,start=w*.174,signX=w*.425,joint=w*.745,end=w*.852;
  for(const [ch,y] of [['L',top+57],['R',top+109]]){
    const data=d[ch]??[],active=ch===branch.channel;
    box(ctx,start-13,y-16,end-start+26,40,5,active?'#3e5860':'#2b414d',active?'#e3bc80':'#748f8e',1.1);
    for(const [i,id,tone,yy] of [[0,'M',BRASS,y-4],[1,'S',COLD,y+12]]){
      const sign=data[i]??0,selected=active&&branch.source===(i===0?'mid':'side');
      label(ctx,id,start,yy,tone,11,'800');
      label(ctx,sig(sign),signX,yy,selected?'#fff4d7':tone,11,'800');
      if(sign){
        const dash=sign<0?[4,3]:[],weight=selected?2:1.45;
        thread(ctx,[{x:start+11,y:yy},{x:signX-9,y:yy}],tone,weight,dash);
        thread(ctx,[{x:signX+10,y:yy},{x:joint-10,y:yy},{x:joint,y:y+4}],tone,weight,dash);
      }
      if(ch==='R'&&i===0&&(data[2]??0)!==0){
        const x=signX+((joint-signX)*.56);box(ctx,x-14,yy-6,28,12,2,'#303f48','#e6c490',.7);
        label(ctx,'Δ'+data[2],x,yy,'#f4d6a2',8.5,'780');
      }
    }
    if(data[0]||data[1]){
      thread(ctx,[{x:joint,y:y+4},{x:end-10,y:y+4}],PAPER,1.45);
      spot(ctx,{x:joint,y:y+4},2.6,PAPER);
    }
    label(ctx,ch,end,y+4,PAPER,12,'800');
  }
  label(ctx,capName(branch.source)+' → '+branch.channel+' · 选端子',w/2,top+194,MUTED,10.5,'700');
}
function paint(ctx,w,h,view,focus){
  const g=projectMidSideControls(w,h,view);
  if(!g.project||!g.tool)return;
  const {project:P,controls,top,tool}=g,D=view.draft??{},active=D[g.active]??{};
  const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#1d2e37');grad.addColorStop(.52,'#263e4a');grad.addColorStop(1,'#293942');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  paintWorld(ctx,w,h,g,view);
  box(ctx,12,top,w-24,207,8,'#263944','#9c9a82',1.15);
  label(ctx,tool==='patch'?'有符号接线':capName(g.active)+' · '+(tool==='yaw'?'本地方位盘':'挂点操作'),23,top+15,PAPER,12,'750','left');
  if(tool==='mount'){
    for(const ci of controls){
      thread(ctx,[ci.point,{x:ci.x,y:ci.top-10},{x:ci.x,y:ci.top}],ci.selected?'#eed0a0':'#9cb0aa',ci.selected?1.6:1.15,ci.selected?[]:[3,4]);
    }
    label(ctx,'一个挂点可容纳两个虚拟声学原点',w/2,top+170,MUTED,w<345?10.5:12,'650');
  }
  if(tool==='yaw'){
    const q={x:w/2,y:top+(w<248?36:41)};
    spot(ctx,q,18,'#293e48','#9dad9f',1);
    const bearing=controls.find(c=>c.selected);
    thread(ctx,[{x:q.x,y:q.y-15},{x:q.x,y:q.y+15}],'#7f9392',.85,[2,3]);
    if(bearing){
      const [dx,dz]=bearing.glyph;
      thread(ctx,[q,{x:q.x+dx*16,y:q.y-dz*16}],BRASS,2.2);
    }
    spot(ctx,q,2.8,bearing?BRASS:'#a7b7ad');
    label(ctx,w<340?'局部 0°':'旋转角以场地正面为 0°',w-21,top+15,MUTED,10,'650','right');
  }
  if(tool==='patch')paintPatch(ctx,w,g,D);
  for(const c of controls){
    const key=identity(c),focused=focus===key;
    box(ctx,c.left,c.top,c.width,c.height,6,c.selected?'#eed0a2':'#3e5761',focused?'#fff1ce':c.selected?BRASS:'#aeb8ac',focused?2.7:1.15);
    const tint=c.selected?'#223842':'#f7eee0';
    if(tool==='yaw'){
      const [dx,dz]=c.glyph,y0=c.y-7,tip={x:c.x+8.5*dx,y:y0-8.5*dz};
      const a={x:c.x-5*dx,y:y0+5*dz},tail=(d)=>({x:tip.x-5.5*dx+d*3.4*dz,y:tip.y+5.5*dz+d*3.4*dx});
      thread(ctx,[a,tip],tint,1.4);thread(ctx,[tail(1),tip,tail(-1)],tint,1.4);
      label(ctx,c.label,c.x,c.y+12,tint,11.3,'770');
    }else label(ctx,c.label??'?',c.x,c.y,tint,tool==='patch'?19:12,'770');
  }
}
const identity=c=>c?c.kind==='slot'?'s|'+c.capsule+'|'+c.slot:c.kind==='yaw'?'a|'+c.capsule+'|'+c.yaw:'p|'+c.channel+'|'+c.source+'|'+c.sign:null;
const clean=c=>c.kind==='slot'?{kind:c.kind,capsule:c.capsule,slot:c.slot}:c.kind==='yaw'?{kind:c.kind,capsule:c.capsule,yaw:c.yaw}:{kind:c.kind,channel:c.channel,source:c.source,sign:c.sign};
export function mountMidSide(canvas,{onPick,onPreview}={}){
  if(!canvas?.getContext)return null;
  let ctx;try{ctx=canvas.getContext('2d');}catch{return null;}if(!ctx)return null;
  const d=canvas.ownerDocument,win=d.defaultView;
  let view=null,key='',focus=null,press=null,live=false,suspended=false,disposed=false;
  function dims(){const r=canvas.getBoundingClientRect();return {r,w:r.width-2*canvas.clientLeft,h:r.height-2*canvas.clientTop};}
  const good=({r,w,h})=>!disposed&&!suspended&&live&&!d.hidden&&!canvas.hidden&&w>=218&&h>=400&&r.top<win.innerHeight&&r.bottom>0&&r.left<win.innerWidth&&r.right>0;
  function draw(){
    if(!view)return;
    const v=dims(),{w,h}=v;if(!good(v))return;
    const dpr=Math.min(2,win.devicePixelRatio||1),id=JSON.stringify([w,h,dpr,view.meta?.id,view.draft,view.active,view.tool,view.branch,focus]);
    if(key===id)return;key=id;
    const W=Math.round(w*dpr),H=Math.round(h*dpr);if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
    ctx.setTransform(W/w,0,0,H/h,0,0);paint(ctx,w,h,view,focus);
  }
  function hit(e){
    const b=dims();if(!view||!good(b))return null;
    const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
    return projectMidSideControls(b.w,b.h,view).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom);
  }
  const down=e=>{
    if(!e.isTrusted)return;
    if(!e.isPrimary||e.button!==0){press=null;return;}
    const c=hit(e);press=c?{id:identity(c),x:e.clientX,y:e.clientY,p:e.pointerId}:null;
  };
  const move=e=>{if(press?.p===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)press=null;};
  const cancel=()=>{press=null;};
  const up=e=>{
    if(!e.isTrusted)return;
    const c=hit(e),p=press;press=null;
    if(c&&p?.p===e.pointerId&&p.id===identity(c)&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8)onPick?.(clean(c));
  };
  const keyboard=e=>{
    if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey)return;
    const b=dims();if(!view||!good(b))return;
    const cs=projectMidSideControls(b.w,b.h,view).controls;if(!cs.length)return;
    const ix=cs.findIndex(c=>identity(c)===focus);
    if(e.key.startsWith('Arrow')&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();
      const d=e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1;
      const c=cs[ix<0?(d<0?cs.length-1:0):(ix+d+cs.length)%cs.length];
      focus=identity(c);onPreview?.(clean(c));draw();
    }else if(ix>=0&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(!e.repeat)onPick?.(clean(cs[ix]));}
  };
  const blur=()=>{focus=null;press=null;draw();};
  const ls={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,pointerleave:cancel,keydown:keyboard,blur};
  for(const [k,fn] of Object.entries(ls))canvas.addEventListener(k,fn);
  const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(es=>{live=es.some(e=>e.isIntersecting);if(live)draw();else press=null;}):null;
  if(io)io.observe(canvas);else live=true;
  const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
  return {render(next){
    if(next?.active!==view?.active||next?.tool!==view?.tool||JSON.stringify(next?.branch)!==JSON.stringify(view?.branch)||next?.meta?.id!==view?.meta?.id){focus=null;press=null;}
    view=next;draw();
  },suspend(){suspended=true;press=null;},resume(){if(!disposed){suspended=false;draw();}},
  dispose(){disposed=true;press=null;for(const [k,fn] of Object.entries(ls))canvas.removeEventListener(k,fn);io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}};
}
