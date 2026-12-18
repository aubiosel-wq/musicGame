// 3D working board: fixed printed time × contact position × lift, plus a
// precision lens. It never receives a target solution or a checked grade.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const limits=s=>s?.rail??[0,12];
const finite=Number.isFinite;
const categories={sound:'发声弓',retake:'无声预备'};
const positions=(lo,hi)=>Array.from({length:hi-lo+1},(_,i)=>i+lo);
const uniq=a=>[...new Set(a)].filter(finite).sort((x,y)=>x-y);
function around(choices,current){
  if(choices.length<=3)return choices;
  const i=choices.indexOf(current);
  const near=i>=0?i:choices.reduce((b,v,index)=>Math.abs(v-current)<Math.abs(choices[b]-current)?index:b,0);
  return choices.slice(clamp(near-1,0,choices.length-3),clamp(near-1,0,choices.length-3)+3);
}
function safeSelection(meta,selection={}){
  const [lo,hi]=limits(meta);
  const s={which:selection.which==='end'?'end':'start',mode:selection.mode==='retake'?'retake':'sound',dir:selection.dir==='U'?'U':'D'};
  s.start=finite(selection.start)?clamp(selection.start,0,meta.ticks):null;
  s.end=finite(selection.end)?clamp(selection.end,0,meta.ticks):null;
  s.from=finite(selection.from)?clamp(selection.from,lo,hi):null;
  s.to=finite(selection.to)?clamp(selection.to,lo,hi):null;
  return s;
}
function projector(w,h,meta){
  const [lo,hi]=limits(meta),end=meta.ticks||24;
  const front=h*.42,depth=Math.min(130,h*.235),a=20,b=w-22;
  return (t,p,lift=0)=>{
    const v=(p-lo)/(hi-lo||1),u=t/end;
    return {x:a+u*(b-a)+v*(w*.112-u*w*.185),y:front-v*depth+u*(13+v*5)-lift*(1-.29*v)};
  };
}
export function projectBowingControls(w,h,view){
  if(w<194||h<390||!view?.meta)return {controls:[],project:()=>null,selection:null};
  const meta=view.meta,s=safeSelection(meta,view.selection),[lo,hi]=limits(meta),project=projector(w,h,meta);
  const isStart=s.which==='start',tick=isStart?s.start:s.end,pos=isStart?s.from:s.to;
  const set=s.mode==='retake'?meta.retakeTicks:isStart?meta.strokeStarts:meta.strokeEnds;
  const times=around(uniq(set??positions(0,meta.ticks)),tick??0);
  const columns=times.map((_,i)=>w/2+(i-(times.length-1)/2)*57);
  const rows=around(positions(lo,hi),pos??meta.initial??0).reverse();
  const moveY=h-156,d=49;
  const controls=rows.flatMap((p,row)=>times.map((t,col)=>{
    const x=columns[col],y=moveY+row*d,sq=46;
    return {kind:'endpoint',which:s.which,tick:t,position:p,x,y,width:sq,height:sq,left:x-sq/2,right:x+sq/2,top:y-sq/2,bottom:y+sq/2,col,row,focus:p===pos&&t===tick};
  }));
  return {controls,project,selection:s,active:{tick,pos},times,rows};
}

const NS='http://www.w3.org/2000/svg',LETT='CDEFGAB';
const DUR={1:'八分',2:'四分',3:'附点四分',4:'二分',6:'附点二分',8:'全'};
function svgNode(doc,tag,attrs,text){
  const n=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
  if(text!==undefined)n.textContent=text;return n;
}
function yNote(n,top){
  const s=/^([CDEFGAB])(?:[♯♭#b])?(-?\d+)$/.exec(n??'');
  return s?top+32-(Number(s[2])*7+LETT.indexOf(s[1])-30)*4:top+16;
}
export function printedBowingScore(meta){
  if(!meta)return {svg:null,description:[],marks:[],title:''};
  const title=meta.title??'弓段练习';
  const description=(meta.score??[]).map(n=>n.start+'–'+n.end+' 格：'+(DUR[n.end-n.start]??(n.end-n.start)+' 格的')+(n.rest?'休止符':'音符 '+n.note)+'。');
  const marks=(meta.groups??[]).filter(g=>g.printedDirection||g.slur).map(g=>g.start+'–'+g.end+' 格：'+(g.slur?'连线':'')+(g.slur&&g.printedDirection?'；':'')+(g.printedDirection==='D'?'D 下弓':g.printedDirection==='U'?'U 上弓':'')+'。');
  description.push(...marks.map(m=>'印刷记号：'+m));
  if(typeof document==='undefined')return {svg:null,description,marks,title};
  const doc=document,BARS=2,breaks=Math.ceil(meta.bars.length/BARS);
  const svg=svgNode(doc,'svg',{viewBox:'0 0 330 '+(24+breaks*100),'aria-hidden':'true'});
  const add=(tag,a,t)=>svg.appendChild(svgNode(doc,tag,a,t));
  const line=(x1,y1,x2,y2,w=1)=>add('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':w});
  const dot=(cx,cy,r=1.9)=>add('circle',{cx,cy,r,fill:'currentColor'});
  const text=(x,y,t,size=10,extra={})=>add('text',{x,y,fill:'currentColor','font-family':'system-ui,sans-serif','font-size':size,...extra},t);
  const path=(d,w=1.65)=>add('path',{d,fill:'none',stroke:'currentColor','stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round'});
  for(let i=0;i<breaks;i++){
    const bars=meta.bars.slice(i*BARS,(i+1)*BARS),a=bars[0].start,b=bars.at(-1).end;
    const sg=100*i,top=sg+58,x=t=>82+(t-a)*(234/(BARS*meta.barTicks));
    const right=x(b),sEnd=Math.min(315,right);
    for(let k=0;k<5;k++)line(15,top+k*8,sEnd,top+k*8);
    path('M28 '+(top+43)+' c8 2 10-10 6-21 l-6-23 c-3-8-1-14 4-18 c7 6 1 16-6 22 c-13 9-8 22 2 21 c10-2 12-14 4-15 c-5-1-9 4-7 7 m3 24 q-5 2-3 5 q2 3 6 0');
    if(meta.key==='D major'){
      for(const [xx,yy] of [[42,top],[53,top+12]]){line(xx-1,yy-6,xx-1,yy+7,1.25);line(xx+2,yy-7,xx+2,yy+6,1.25);line(xx-3,yy,xx+5,yy-2,1.5);line(xx-3,yy+4,xx+5,yy+2,1.5);}
    }else if(meta.key==='F major')path('M47 '+(top+6)+' v16 q8-3 6-7 q-1-4-6 0');
    const sgNum=String(meta.meter??'4/4').split('/');
    text(65,top+13,sgNum[0],12,{'font-weight':'750'});text(65,top+27,sgNum[1],12,{'font-weight':'750'});
    for(const bar of bars){
      line(x(bar.end),top,x(bar.end),top+32,bar.end===meta.ticks?2.7:1.1);text(x(bar.start)+6,top-30,String(bar.id)+' 小节',9);
    }
    for(const n of meta.score.filter(n=>n.start>=a&&n.start<b)){
      const xx=x(n.start)+12,len=n.end-n.start;
      if(n.rest){
        const cy=top+16;
        if(len===4||len===8)add('rect',{x:xx-4,y:len===4?cy-4:cy,width:10,height:4,fill:'currentColor','data-rest':n.start});
        else if(len===2||len===3){path('M'+(xx-1)+' '+(cy-9)+' l5 8-5 5 q-4 6 3 8',2.15);if(len===3)dot(xx+10,cy);}
        else{dot(xx-2,cy-3,2.3);path('M'+(xx-2)+' '+(cy-3)+' q2 7 7-1 l-5 15');}
        continue;
      }
      const y=yNote(n.note,top),dir=y<top+16?1:-1,sx=xx-dir*4.5;
      for(let q=top-8;q>=y;q-=8)line(xx-8,q,xx+8,q);
      for(let q=top+40;q<=y;q+=8)line(xx-8,q,xx+8,q);
      add('ellipse',{cx:xx,cy:y,rx:5,ry:3.65,transform:'rotate(-20 '+xx+' '+y+')',fill:len>=4?'none':'currentColor',stroke:'currentColor','stroke-width':1.55,'data-midi':n.midi,'data-tick':n.start,'data-duration':len});
      if(len!==8)line(sx,y,sx,y+dir*23,1.4);
      if(len===1)path('M'+sx+' '+(y+dir*23)+' q4 '+(-dir*4)+' 6 '+(-dir*9)+' q2 '+(-dir*4)+' 0 '+(-dir*7));
      if(len===3||len===6)dot(xx+10,(y-top)%8===0?y-4:y,1.6);
    }
    for(const g of meta.groups??[]){
      if(g.start>=a&&g.start<b&&g.printedDirection){
        const xx=x(g.start)+12,yy=top-21;
        if(g.printedDirection==='D'){line(xx-5,yy,xx+5,yy,2.2);line(xx-4,yy,xx-4,yy+7,1.4);line(xx+4,yy,xx+4,yy+7,1.4);}
        else path('M'+(xx-5)+' '+yy+' l5 8 5-8');
      }
      if(g.slur&&g.start<b&&g.end>a){
        const last=meta.score.filter(n=>!n.rest&&n.start>=g.start&&n.start<g.end).at(-1);
        const l=g.start<a?x(a)+3:x(g.start)+10,r=g.end>b?x(b)-4:x(last?.start??g.end)+14;
        path('M'+l+' '+(top-4)+' Q'+((l+r)/2)+' '+(top-21)+' '+r+' '+(top-4),1.45);
      }
    }
  }
  return {svg,description,marks,title};
}

const COLORS={dark:'#293740',paper:'#a5a694',steel:'#61828b',copper:'#edb980',lift:'#bce1e0',ink:'#f4e7ce',note:'#d3d8c8',joint:'#978973'};
function trace(ctx,ps,color,width,dash=[]){
  if(ps.length<2)return;ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.lineWidth=width;ctx.strokeStyle=color;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function polygon(ctx,ps,color,outline,width=1){
  if(!ps.length)return;ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=color;ctx.fill();
  if(outline){ctx.lineWidth=width;ctx.strokeStyle=outline;ctx.stroke();}
}
function pill(ctx,x,y,w,h,r,fill,stroke,weight=1){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=weight;ctx.strokeStyle=stroke;ctx.stroke();}}
function tx(ctx,s,x,y,color,size,weight='600',align='center'){ctx.fillStyle=color;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillText(s,x,y);}
function disk(ctx,x,y,r,fill,c){ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();if(c){ctx.lineWidth=1.45;ctx.strokeStyle=c;ctx.stroke();}}
function movingStroke(ctx,project,it,rest,kind,active,preview=false){
  if(![it?.start,it?.end,it?.from,it?.to].every(finite))return;
  const lifted=kind==='retake',travel=it.end-it.start,lv=lifted?(preview?17:22):4;
  const a=project(it.start,it.from,lv),b=project(it.end,it.to,lv);
  const c=preview?'#f3e0ac':lifted?COLORS.lift:COLORS.copper;
  if(lifted){
    trace(ctx,[project(it.start,it.from),project(it.end,it.to)],'#182d3c',3,[2,5]);
    trace(ctx,[project(it.start,it.from),a],c,1.5,[2,3]);trace(ctx,[project(it.end,it.to),b],c,1.5,[2,3]);
  }
  const canSpan=!lifted&&travel>0&&Array.isArray(rest)&&it.start<rest[1]&&it.end>rest[0];
  if(canSpan){
    const p=t=>project(t,it.from+(it.to-it.from)*(t-it.start)/travel,lv);
    const from=Math.max(it.start,rest[0]),to=Math.min(it.end,rest[1]);
    if(from>it.start)trace(ctx,[a,p(from)],c,active?5:3,preview?[2,4]:[]);
    if(to<it.end)trace(ctx,[p(to),b],c,active?5:3,preview?[2,4]:[]);
    trace(ctx,[p(from),p(to)],'#a0acab',1,[2,3]);
  }else{
    trace(ctx,[a,b],'#172630',active?8:6);
    trace(ctx,[a,b],c,preview?2:active?5:3,lifted?[7,4]:preview?[2,4]:[]);
  }
  disk(ctx,a.x,a.y,preview?6:3.2,preview?COLORS.dark:c,c);disk(ctx,b.x,b.y,preview?6:3.2,preview?COLORS.dark:c,c);
  if(!preview&&Math.hypot(b.x-a.x,b.y-a.y)>20){
    const m={x:.48*a.x+.52*b.x,y:.48*a.y+.52*b.y};
    const angle=Math.atan2(b.y-a.y,b.x-a.x);
    const q=d=>({x:m.x-Math.cos(angle+d)*7,y:m.y-Math.sin(angle+d)*7});
    trace(ctx,[q(-.58),m,q(.58)],lifted?'#f4ffff':'#362c28',1.8);
  }
}

function paint(ctx,w,h,view,focus){
  const g=projectBowingControls(w,h,view);if(!g.selection)return;
  const {project:P,controls,selection,rows,times}=g,meta=view.meta,[lo,hi]=limits(meta),ticks=meta.ticks;
  const background=ctx.createLinearGradient(0,0,0,h);
  background.addColorStop(0,'#243642');background.addColorStop(.51,'#202a33');background.addColorStop(1,'#303f46');
  ctx.fillStyle=background;ctx.fillRect(0,0,w,h);
  tx(ctx,'弓段工作台',15,23,COLORS.ink,14,'750','left');
  tx(ctx,w<340?'谱面时间 →':'固定谱面时值 →',w-14,23,'#d8ebe4',11,'700','right');
  const sheet=(a,b,p,q,l=0)=>[P(a,p,l),P(b,p,l),P(b,q,l),P(a,q,l)];
  polygon(ctx,sheet(0,ticks,lo,hi,-13),'#24323b','#a19a84');
  polygon(ctx,[P(0,lo),P(ticks,lo),P(ticks,lo,-13),P(0,lo,-13)],'#65584c','#8e846d');
  polygon(ctx,[P(ticks,lo),P(ticks,hi),P(ticks,hi,-13),P(ticks,lo,-13)],'#415257','#8f9383');
  const wood=ctx.createLinearGradient(0,h*.20,0,h*.5);wood.addColorStop(0,'#597175');wood.addColorStop(.62,'#536a69');wood.addColorStop(1,'#607471');
  polygon(ctx,sheet(0,ticks,lo,hi),wood,'#b9ac8f',1.5);
  if(Array.isArray(meta.rest))polygon(ctx,sheet(meta.rest[0],meta.rest[1],lo,hi),'#354d5d','#96a4a7',1.15);
  for(let p=lo;p<=hi;p++){
    trace(ctx,[P(0,p),P(ticks,p)],p%3===0?'#a3aca1':'#728884',p%3===0?1.05:.55);
  }
  for(let i=0;i<=ticks;i++){
    const bar=meta.bars.some(b=>b.start===i||b.end===i);
    trace(ctx,[P(i,lo),P(i,hi)],bar?'#d9c6a1':'#8b9d94',bar?1.9:i%2===0?.8:.45);
    if(bar){const a=P(i,lo);tx(ctx,String(i),a.x,a.y+21,'#eff0d6',10,'700');}
  }
  const mid=P(ticks/2,hi);
  tx(ctx,'弓尖 '+hi,P(0,hi).x,mid.y-28,'#d7e2d7',11,'700');
  tx(ctx,'弓根 '+lo,P(0,lo).x+8,P(0,lo).y+38,'#e8d6b8',11,'700');
  const rest=meta.rest;
  if(Array.isArray(rest)){
    const mp=P((rest[0]+rest[1])/2,hi);
    tx(ctx,'休止',mp.x,mp.y-13,'#e5ede7',10,'750');
  }
  for(const n of meta.score){
    if(n.rest)continue;
    trace(ctx,[P(n.start+.07,hi,5),P(n.end-.07,hi,5)],COLORS.note,3);
    const t=P(n.start,hi,5);disk(ctx,t.x,t.y,2.35,'#fff1ce');
  }
  if(finite(view.playingTick)){
    const t=clamp(view.playingTick,0,ticks);trace(ctx,[P(t,lo,2),P(t,hi,2)],'#f2e4b7',1.6);
  }
  for(const it of view.draft?.strokes??[])movingStroke(ctx,P,it,rest,'sound',it.id===view.selectedStroke);
  if(view.draft?.retake)movingStroke(ctx,P,view.draft.retake,rest,'retake',view.selectedStroke==='retake');
  movingStroke(ctx,P,selection,rest,selection.mode,false,true);
  for(const [k,t,p] of [['起',selection.start,selection.from],['止',selection.end,selection.to]]){
    if(t===null||p===null)continue;
    const a=P(t,p,selection.mode==='retake'?17:4),picked=(k==='起')===(selection.which==='start');
    disk(ctx,a.x,a.y,9,picked?'#f4d2a2':'#31424b','#f4d2a2');
    tx(ctx,k,a.x,a.y,picked?'#25292a':'#fbebca',10,'750');
  }
  const start=P(0,meta.initial??lo,1);disk(ctx,start.x,start.y,3.8,'#e7e7dc','#2d3c42');
  const top=h-224;
  pill(ctx,12,top,w-24,209,8,'#24343e','#998d79',1);
  tx(ctx,(selection.which==='start'?'起点':'止点')+' · '+categories[selection.mode],23,top+16,'#efd7b2',13,'750','left');
  if(g.active.tick!==null&&g.active.pos!==null){
    const a=P(g.active.tick,g.active.pos,selection.mode==='retake'?17:4);
    trace(ctx,[a,{x:clamp(a.x,24,w-24),y:top-8}], '#c0b18e',1,[3,4]);
  }
  times.forEach((n,i)=>tx(ctx,'时 '+n,controls[i].x,top+34,'#dce5df',11,'700'));
  for(const cell of controls){
    const cursor=focus&&focus.tick===cell.tick&&focus.position===cell.position;
    const fg=cell.focus?'#f5d7ac':'#374e58';
    pill(ctx,cell.left,cell.top,cell.width,cell.height,6,fg,cursor?'#f9f7db':'#afbab1',cursor?2.8:1.1);
    tx(ctx,'弓 '+cell.position,cell.x,cell.y,cell.focus?'#252f33':'#f2eee0',13,'740');
  }
  tx(ctx,rows.length?'只选择坐标，写入需确认':'无可选坐标',w/2,h-24,'#d7e0d7',11,'650');
}

export function mountBowingRail(canvas,{onPick,onPreview}={}){
  if(!canvas?.getContext)return null;
  let ctx;try{ctx=canvas.getContext('2d');}catch{return null;}if(!ctx)return null;
  const d=canvas.ownerDocument,win=d.defaultView;
  let view=null,focus=null,active=null,key='',dead=false,suspended=false,visible=false;
  function box(){const r=canvas.getBoundingClientRect();return {r,w:r.width-canvas.clientLeft*2,h:r.height-canvas.clientTop*2};}
  const good=({r,w,h})=>!dead&&!suspended&&visible&&!d.hidden&&!canvas.hidden&&w>=194&&h>=390&&r.top<win.innerHeight&&r.bottom>0&&r.left<win.innerWidth&&r.right>0;
  function draw(){
    if(!view)return;
    const b=box(),{w,h}=b;if(!good(b))return;
    const dpr=Math.min(2,win.devicePixelRatio||1);
    const k=JSON.stringify([w,h,dpr,view.meta?.id,view.selection,view.draft,view.selectedStroke,view.playingTick,focus]);
    if(k===key)return;
    key=k;const W=Math.round(w*dpr),H=Math.round(h*dpr);
    if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
    ctx.setTransform(W/w,0,0,H/h,0,0);paint(ctx,w,h,view,focus);
  }
  function lookup(e){
    const b=box();if(!view||!good(b))return null;
    const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
    return projectBowingControls(b.w,b.h,view).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom);
  }
  const eq=(a,b)=>a?.which===b?.which&&a?.tick===b?.tick&&a?.position===b?.position;
  const report=(c,fn)=>fn?.({kind:'endpoint',which:c.which,tick:c.tick,position:c.position});
  const down=e=>{
    if(!e.isTrusted)return;
    if(!e.isPrimary||e.button!==0){active=null;return;}
    const c=lookup(e);active=c?{c,p:e.pointerId,x:e.clientX,y:e.clientY}:null;
  };
  const move=e=>{if(active?.p===e.pointerId&&Math.hypot(e.clientX-active.x,e.clientY-active.y)>8)active=null;};
  const clear=()=>{active=null;};
  const up=e=>{
    if(!e.isTrusted)return;
    const c=lookup(e),a=active;active=null;
    if(c&&a?.p===e.pointerId&&eq(a.c,c)&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<=8)report(c,onPick);
  };
  const keyboard=e=>{
    const commands=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '];
    if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey||!commands.includes(e.key)||!view)return;
    const b=box();if(!good(b))return;
    const cs=projectBowingControls(b.w,b.h,view).controls;if(!cs.length)return;
    const c=cs.find(q=>eq(q,focus)),picked=cs.find(q=>q.focus)??cs[Math.floor(cs.length/2)];
    if(c&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(!e.repeat)report(c,onPick);return;}
    if(!e.key.startsWith('Arrow'))return;
    e.preventDefault();
    const i=c??picked,dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,dy=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0;
    focus=cs.find(q=>q.col===i.col+dx&&q.row===i.row+dy)??i;
    report(focus,onPreview);draw();
  };
  const blur=()=>{focus=null;active=null;draw();};
  const listeners={pointerdown:down,pointermove:move,pointerup:up,pointercancel:clear,pointerleave:clear,keydown:keyboard,blur};
  for(const [k,fn] of Object.entries(listeners))canvas.addEventListener(k,fn);
  const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);if(visible)draw();else active=null;}):null;
  if(io)io.observe(canvas);else visible=true;
  const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
  if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
  return {render(next){if(next?.selection?.which!==view?.selection?.which||next?.selection?.mode!==view?.selection?.mode){focus=null;active=null;}view=next;draw();},
    suspend(){suspended=true;active=null;},resume(){if(!dead){suspended=false;draw();}},
    dispose(){dead=true;active=null;for(const [k,fn] of Object.entries(listeners))canvas.removeEventListener(k,fn);io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}
  };
}
