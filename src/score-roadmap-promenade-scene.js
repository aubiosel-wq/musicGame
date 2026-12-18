// Deliberately consumes only printed information and the player's own location.
const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
const fmt=x=>Math.round(x*100)/100;
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const goodPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const MARKS={forwardRepeat:'|:',backwardRepeat:':|',ending:'选段',segno:'Segno',toCoda:'To Coda',dalSegno:'D.S.',coda:'Coda',final:'终止'};
function placeText(n){return n==='end'?'结束台':'第 '+n+' 小节';}

function makeCamera(w,h,point){
  const [x,z]=point;
  const eye=[x-1.2,4.18,z-6.55],aim=[x+.84,.15,z+.2];
  const f=unit(sub(aim,eye)),r=unit(cross([0,1,0],f)),u=cross(f,r);
  const focal=Math.min(w*1.16,h*1.28);
  return {eye,project(x,y,z){
    const d=sub([x,y,z],eye),depth=dot(d,f);
    if(depth<.18)return null;
    return {x:w*.50+focal*dot(d,r)/depth,y:h*.47-focal*dot(d,u)/depth,depth,scale:focal/depth};
  }};
}

export function projectPromenadeControls(w,h,view){
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<128||h<145||!view?.meta)return {gates:[],project:()=>null,camera:null};
  const point=goodPoint(view.point)?view.point:view.meta.points?.[view.current];
  if(!goodPoint(point))return {gates:[],project:()=>null,camera:null};
  const camera=makeCamera(w,h,point),project=camera.project,size=48;
  if(view.moving)return {gates:[],project,camera};
  const edges=(Array.isArray(view.reachable)?view.reachable:[]).filter(edge=>edge?.from===view.current&&edge.points?.length>=2&&edge.points.every(goodPoint));
  const candidates=edges.map(edge=>{
    const [a,b]=edge.points,d=unit(sub(b,a));
    const foot=[a[0]+d[0]*.86,a[1]+d[1]*.86];
    return {edge,foot,anchor:project(foot[0],.22,foot[1])};
  }).filter(x=>x.anchor);
  candidates.sort((a,b)=>a.anchor.x-b.anchor.x||String(a.edge.id).localeCompare(String(b.edge.id)));
  // Gate signs hang above their own hinged floor plate; the leader preserves
  // the actual endpoint when adjacent signs need breathing room on a phone.
  const L=12+size/2,R=w-12-size/2,spacing=size+9,halfNeed=(candidates.length-1)*spacing/2;
  const anchorAverage=candidates.reduce((a,b)=>a+b.anchor.x,0)/Math.max(1,candidates.length);
  const middle=cl(anchorAverage,L+halfNeed,R-halfNeed);
  const allowed=(R-L)>=2*halfNeed;
  const gates=candidates.map(({edge,foot,anchor},i)=>{
    const spread=allowed?middle+(i-(candidates.length-1)/2)*spacing:cl(anchor.x,L,R);
    const x=cl(spread+(allowed?cl(anchor.x-spread,-3,3):0),L,R);
    const y=cl(anchor.y-57+(allowed?0:i*55),66,h-42);
    return {kind:'gate',id:edge.id,from:edge.from,to:edge.to,foot,anchor,x,y,width:size,height:size,
      left:x-size/2,right:x+size/2,top:y-size/2,bottom:y+size/2};
  });
  return {gates,project,camera};
}

const NS='http://www.w3.org/2000/svg';
function element(doc,tag,attrs,text){
  const n=doc.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
  if(text!==undefined)n.textContent=text;
  return n;
}
const TIMES={1:'八分',2:'四分',3:'附点四分',4:'二分',6:'附点二分'};
const LETTERS='CDEFGAB';
function yOf(name,base,top){
  const s=/^([CDEFGAB])(?:[♭♯])?(-?\d+)$/.exec(name??'');
  return s?top+32-((Number(s[2])*7+LETTERS.indexOf(s[1]))-base)*4:top+16;
}
export function printedMeasure(meta,current){
  const bar=meta?.bars?.find?.(b=>b.id===current);
  const title=placeText(current);
  if(!bar)return {svg:null,description:current==='end'?['结束台不增加演奏小节。']:[],marks:[],title};
  const marks=bar.marks.map(m=>m.text);
  const description=['upper','lower'].map(part=> (part==='upper'?'高声部：':'低声部：')+
    bar.notes[part].map(n=>'第 '+(n.at+1)+' 个八分单位：'+(TIMES[n.duration]??n.duration+' 个八分单位')+(n.rest?'休止符':'音符 '+n.note)).join('；')+'。');
  if(typeof document==='undefined')return {svg:null,description,marks,title};
  const doc=document, svg=element(doc,'svg',{viewBox:'0 0 328 160','aria-hidden':'true','data-measure':current});
  const add=(tag,a,t)=>svg.appendChild(element(doc,tag,a,t));
  const line=(x1,y1,x2,y2,sw=1)=>add('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':sw});
  const dotAt=(cx,cy,r=1.85)=>add('circle',{cx,cy,r,fill:'currentColor'});
  const txt=(x,y,t,sz=11,a={})=>add('text',{x,y,'font-family':'system-ui,sans-serif','font-size':sz,fill:'currentColor',...a},t);
  const path=(d,w=1.85)=>add('path',{d,stroke:'currentColor','stroke-width':w,fill:'none','stroke-linecap':'round','stroke-linejoin':'round'});
  const treble=t=>path('M29 '+(t+53)+' c10 3 10-11 6-24 l-7-28 c-2-6 2-13 5-14 c7 7 1 17-6 24 c-15 12-10 23 0 23 c12 0 15-14 5-17 c-6-2-11 4-8 9 m5 23 q-5 0-5 4 q1 5 6 4',1.85);
  const bass=t=>{path('M18 '+(t+29)+' q17-8 16-19 q-1-8-10-7 q-6 1-6 6 q0 4 4 4',2.2);dotAt(22,t+11,2.45);dotAt(40,t+8,1.8);dotAt(40,t+16,1.8);};
  const flat=(x,y)=>path('M'+x+' '+(y-10)+' v16 q8-4 7-7 q-1-4-7 0',1.6);
  const left=14,right=312,start=103,noteSpan=187;
  const has=m=>bar.marks.some(k=>k.kind===m);
  const textMark=(kind,x,y)=>{const m=bar.marks.find(k=>k.kind===kind);if(m)txt(x,y,MARKS[m.kind],11,{'font-weight':'700'});};
  if(has('ending')){
    const m=bar.marks.find(k=>k.kind==='ending');
    path('M91 22 V11 H300'+(m.target==='1'?' V22':''));
    txt(98,23,m.target+'.',12,{'font-weight':'700'});
  }
  const coda=(x,y)=>{add('circle',{cx:x,cy:y,r:5,fill:'none',stroke:'currentColor','stroke-width':1.55});line(x-8,y,x+8,y,1.4);line(x,y-8,x,y+8,1.4);};
  if(has('segno')){
    path('M32 8 c-8-5-14 4-7 7 c7 3 3 9-5 7');
    line(20,22,34,9,1.4);dotAt(21,9,1.35);dotAt(34,20,1.35);
    textMark('segno',40,16);
  }
  if(has('coda')){coda(23,14);textMark('coda',37,15);}
  if(has('toCoda')){textMark('toCoda',241,151);coda(301,147);}
  if(has('dalSegno'))txt(230,151,'D.S. al Coda',11,{'font-weight':'700'});
  const sig=String(meta.meter??'').split('/');
  for(const [part,t,base] of [['upper',42,30],['lower',100,18]]){
    for(let i=0;i<5;i++)line(left,t+i*8,right,t+i*8);
    if(part==='upper')treble(t);else bass(t);
    if(meta.key==='F major')flat(49,yOf(part==='upper'?'B♭4':'B♭2',base,t));
    txt(62,t+14,sig[0]??'',13,{'font-weight':'700'});
    txt(62,t+27,sig[1]??'',13,{'font-weight':'700'});
    if(has('forwardRepeat')){line(77,t,77,t+32,3);line(82,t,82,t+32);dotAt(88,t+12);dotAt(88,t+20);}
    for(const n of bar.notes[part]){
      const x=fmt(start+noteSpan*n.at/bar.ticks);
      if(n.rest){
        // This edition contains eighth rests; their flag is not a note head.
        if(n.duration===1){dotAt(x-2,t+13,2.4);path('M'+(x-2)+' '+(t+13)+' q1 6 7-1 l-5 15',1.6);}
        else txt(x,t+23,'休',11);
        continue;
      }
      const y=yOf(n.note,base,t),dir=y<t+16?1:-1,sx=x-dir*4.6;
      for(let q=t+40;q<=y;q+=8)line(x-8,q,x+8,q);
      for(let q=t-8;q>=y;q-=8)line(x-8,q,x+8,q);
      add('ellipse',{cx:x,cy:y,rx:5.25,ry:3.6,transform:'rotate(-20 '+x+' '+y+')',fill:n.duration>=4?'none':'currentColor',stroke:'currentColor','stroke-width':1.8,'data-tick':n.at,'data-duration':n.duration,'data-midi':n.midi});
      line(sx,y,sx,y+dir*23,1.4);
      if(n.duration===1)path('M'+sx+' '+(y+dir*23)+' q4 '+(-dir*5)+' 6 '+(-dir*9)+' q2 '+(-dir*4)+' 1 '+(-dir*7),1.5);
      if(n.duration===3||n.duration===6)dotAt(x+10,(y-t)%8===0?y-4:y,1.7);
    }
    if(has('backwardRepeat')){dotAt(right-9,t+12);dotAt(right-9,t+20);line(right-5,t,right-5,t+32);line(right,t,right,t+32,3);}
    else if(has('final')){line(right-5,t,right-5,t+32);line(right,t,right,t+32,3.4);}
    else line(right,t,right,t+32,1.5);
  }
  line(left,42,left,132,1.6);
  return {svg,description,marks,title};
}

function polygon(ctx,points,fill,stroke,weight=1){
  if(points.length<2||points.some(x=>!x))return;
  ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke();}
}
function stroke(ctx,points,color,weight=1,dash=[]){
  if(points.length<2||points.some(x=>!x))return;
  ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function plate(ctx,project,x,z,r,height,top,edge,line){
  const floor=[[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]],surface=floor.map(([a,b])=>project(a,height,b));
  over(ctx,project,floor.map(([a,b])=>[a+.11,-.004,b-.07]),'#253541');
  for(const [i,j] of [[2,3],[1,2],[0,1],[3,0]]){
    const p=floor[i],q=floor[j];
    polygon(ctx,[surface[i],surface[j],project(q[0],0,q[1]),project(p[0],0,p[1])],edge,line,.65);
  }
  polygon(ctx,surface,top,line,1);
}
function over(ctx,project,v,fill,outline,w){polygon(ctx,v.map(p=>project(...p)),fill,outline,w);}
function text(ctx,t,x,y,color,size,weight='600',align='center'){
  ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(t,x,y);
}
function rounded(ctx,x,y,w,h,r,fill,strokeColor,weight=1){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
  if(strokeColor){ctx.lineWidth=weight;ctx.strokeStyle=strokeColor;ctx.stroke();}
}
function paint(ctx,w,h,view,focused){
  const {project,camera,gates}=projectPromenadeControls(w,h,view);
  if(!camera)return;
  const [cx,cz]=view.point??view.meta.points[view.current];
  const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#142a34');bg.addColorStop(.59,'#2b4752');bg.addColorStop(1,'#162431');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  // Coherent low-sheen slate slabs, inked rail channels and brass joints,
  // not a second copy of the native button list.
  for(let z=7;z>=-5;z-=1)for(let x=Math.ceil(cx+9);x>=Math.floor(cx-8);x--){
    if(z<=cz-6)continue;
    const color= (Math.abs(x+2*z)%4===0)?'#36515a':(Math.abs(x+z)%2===0?'#314b54':'#324e58');
    over(ctx,project,[[x,-.028,z],[x+1,-.028,z],[x+1,-.028,z+1],[x,-.028,z+1]],color,'#263e49',.8);
  }
  const farZ=4.6, posts=[];
  for(let x=-8;x<=8;x+=2){
    const p=project(x,0,farZ);if(p&&p.x> -70&&p.x<w+70)posts.push(x);
  }
  for(const x of posts){
    for(const d of [.05,.67,1.42]){
      const p=project(x,d,farZ),q=project(x+1.96,d,farZ);
      stroke(ctx,[p,q],d===.67?'#78918d':'#4b696e',d===.67?2.1:1.3);
    }
    plate(ctx,project,x,farZ,.13,.19,'#819386','#465c5d','#40565d');
    const q=project(x,1.71,farZ),p=project(x,.13,farZ);
    stroke(ctx,[p,q],'#a48b68',3.25);
    if(q&&Math.abs(x)%4===0){const glow=ctx.createRadialGradient(q.x,q.y,1,q.x,q.y,28);glow.addColorStop(0,'#e1b8725a');glow.addColorStop(1,'#e1b87200');ctx.fillStyle=glow;ctx.fillRect(q.x-28,q.y-28,56,56);rounded(ctx,q.x-3,q.y-4,6,8,1,'#edd39d');}
  }
  const visibleEdges=Object.values(view.meta.corridors??{});
  for(const edge of visibleEdges){
    if(!edge.points?.every(goodPoint))continue;
    for(let i=1;i<edge.points.length;i++){
      const a=edge.points[i-1],b=edge.points[i],dir=unit(sub(b,a)),n=[-dir[1]*.15,dir[0]*.15];
      const corners=[[a[0]+n[0],.002,a[1]+n[1]],[b[0]+n[0],.002,b[1]+n[1]],[b[0]-n[0],.002,b[1]-n[1]],[a[0]-n[0],.002,a[1]-n[1]]];
      over(ctx,project,corners,'#223843','#76827a',1.05);
      stroke(ctx,[project(a[0],.014,a[1]),project(b[0],.014,b[1])],'#a68f71',1,[2,5]);
    }
  }
  const locations=Object.entries(view.meta.points??{}).filter(([,p])=>goodPoint(p)).map(([id,p])=>({id,p,screen:project(p[0],.24,p[1])})).filter(o=>o.screen&&o.screen.x> -30&&o.screen.x<w+30&&o.screen.y>8&&o.screen.y<h+10).sort((a,b)=>b.screen.depth-a.screen.depth);
  const bars=new Map((view.meta.bars??[]).map(b=>[String(b.id),b]));
  for(const {id,p:[x,z],screen} of locations){
    const here=String(view.current)===id,tag=(bars.get(id)?.marks??[]).map(m=>m.kind==='ending'?m.target+'.':MARKS[m.kind]).filter(Boolean)[0];
    plate(ctx,project,x,z,.34,.105,here?'#d1b789':'#788786',here?'#866242':'#41575f',here?'#f1d19b':'#72857d');
    const title=id==='end'?'终':id;
    // Local press gates in screen-space carry the actual next labels; distant
    // carved bar numbers never become accidental hit targets.
    const rowSize=cl(screen.scale*.19,11,16);
    text(ctx,title,screen.x,screen.y+2,here?'#1c292d':'#101f27',rowSize,'800');
    // A landmark badge only transcribes a printed symbol.
    if(tag&&(here||w>=570)){
      const size=here?11:10;
      ctx.font='700 '+size+'px system-ui,sans-serif';const tw=Math.max(24,ctx.measureText(tag).width+12);
      rounded(ctx,screen.x-tw/2,screen.y+14,tw,18,4,'#172c36','#778779',1);
      text(ctx,tag,screen.x,screen.y+23,'#f4e4bd',size,'700');
    }
  }
  for(const g of gates){
    const f=g.foot,focus=focused===g.id;
    plate(ctx,project,f[0],f[1],.135,.11,'#d3bb88','#80694c','#e7c99b');
    stroke(ctx,[g.anchor,{x:g.x,y:g.bottom}],focus?'#f3dbab':'#baa98a',1.35);
    rounded(ctx,g.left,g.top,g.width,g.height,7,focus?'#f1d399':'#18313d',focus?'#fbebcc':'#e3c89b',focus?2.25:1.3);
    text(ctx,g.to==='end'?'终':String(g.to),g.x,g.y-3,focus?'#162e39':'#fff1d4',17,'800');
    text(ctx,'门',g.x,g.y+14,focus?'#2f4244':'#cbd4cc',10.5,'650');
  }
  rounded(ctx,12,12,w<345?106:130,35,6,'#172c38','#92a39b',1);
  text(ctx,view.moving?'沿谱架行走':placeText(view.current),23,29,'#f5e2bb',w<345?12:14,'700','left');
}

export function mountPromenade(canvas,{onPick,onPreview}={}){
  if(!canvas?.getContext)return null;
  let ctx;try{ctx=canvas.getContext('2d');}catch{return null;}if(!ctx)return null;
  let view=null,focus=null,active=null,dead=false,suspended=false,visible=false,key='';
  const d=canvas.ownerDocument,win=d.defaultView;
  const read=()=>canvas.getBoundingClientRect();
  const drawable=r=>!dead&&!suspended&&visible&&!canvas.hidden&&!d.hidden&&r.width>=128&&r.height>=145&&r.top<win.innerHeight&&r.bottom>0&&r.left<win.innerWidth&&r.right>0;
  function size(){
    const r=read();
    return {r,w:r.width-canvas.clientLeft*2,h:r.height-canvas.clientTop*2};
  }
  function draw(){
    if(!view)return;
    const {r,w,h}=size();
    if(!drawable(r))return;
    const dpr=Math.min(2,win.devicePixelRatio||1);
    const k=JSON.stringify([w,h,dpr,view.meta?.id,view.current,view.point,view.moving,view.reachable?.map(e=>e.id),focus]);
    if(k===key)return;key=k;
    const cw=Math.round(w*dpr),ch=Math.round(h*dpr);
    if(canvas.width!==cw)canvas.width=cw;if(canvas.height!==ch)canvas.height=ch;
    ctx.setTransform(cw/w,0,0,ch/h,0,0);
    paint(ctx,w,h,view,focus);
  }
  function controls(){
    const {r,w,h}=size();
    if(!view||!drawable(r))return {r,gates:[]};
    return {r,gates:projectPromenadeControls(w,h,view).gates};
  }
  function hit(e){
    const {r,gates}=controls(),x=e.clientX-r.left-canvas.clientLeft,y=e.clientY-r.top-canvas.clientTop;
    return gates.find(o=>x>=o.left&&x<=o.right&&y>=o.top&&y<=o.bottom);
  }
  const emit=g=>{if(g)onPick?.({kind:'gate',id:g.id,from:g.from,to:g.to});};
  const down=e=>{
    if(!e.isTrusted)return;
    if(!e.isPrimary||e.button!==0){active=null;return;}
    const g=hit(e);active=g?{pointer:e.pointerId,id:g.id,x:e.clientX,y:e.clientY}:null;
  };
  const move=e=>{if(active?.pointer===e.pointerId&&Math.hypot(e.clientX-active.x,e.clientY-active.y)>8)active=null;};
  const exit=()=>{active=null;};
  const up=e=>{
    if(!e.isTrusted)return;
    const g=hit(e),a=active;active=null;
    if(a?.pointer===e.pointerId&&g?.id===a.id&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<=8)emit(g);
  };
  const keyboard=e=>{
    if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey)return;
    const {gates}=controls();if(!gates.length)return;
    const i=gates.findIndex(g=>g.id===focus);
    if(['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].includes(e.key)){
      e.preventDefault();
      const dir=e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1;
      const g=gates[i<0?(dir<0?gates.length-1:0):(i+dir+gates.length)%gates.length];
      focus=g.id;onPreview?.({kind:'gate',id:g.id,from:g.from,to:g.to});draw();
    }else if((e.key==='Enter'||e.key===' ')&&i>=0&&!e.repeat){e.preventDefault();emit(gates[i]);}
  };
  const blur=()=>{focus=null;active=null;draw();};
  const listeners={pointerdown:down,pointermove:move,pointerup:up,pointercancel:exit,pointerleave:exit,keydown:keyboard,blur};
  for(const [name,fn] of Object.entries(listeners))canvas.addEventListener(name,fn);
  const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(entries=>{
    visible=entries.some(e=>e.isIntersecting);if(!visible)active=null;else draw();
  }):null;
  if(io)io.observe(canvas);else visible=true;
  const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
  if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
  return {render(next){if(next?.current!==view?.current)focus=null;view=next;if(view?.moving)active=null;draw();},
    suspend(){suspended=true;active=null;},
    resume(){if(dead)return;suspended=false;draw();},
    dispose(){dead=true;active=null;for(const [name,fn] of Object.entries(listeners))canvas.removeEventListener(name,fn);io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}
  };
}
