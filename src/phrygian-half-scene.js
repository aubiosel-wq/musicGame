import { prepareSceneHitRegions } from './scene-hit-regions.js';

const stations=[
  {id:'bass',title:'低音坡道',index:'01',x:-1.67,z:3.25,tint:'#a9d8eb'},
  {id:'voicing',title:'四声部架',index:'02',x:0,z:1.24,tint:'#e1c7ff'},
  {id:'phrase',title:'乐句门',index:'03',x:1.67,z:3.25,tint:'#ffdda2'},
];
const pale='#f6edff',muted='#b8caee',gold='#ffdda2';
function polygon(g,pts,fill,stroke,width=1){
  g.beginPath();g.moveTo(...pts[0]);for(const p of pts.slice(1))g.lineTo(...p);g.closePath();
  if(fill){g.fillStyle=fill;g.fill();}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
}
function line(g,pts,color,width=1){
  g.beginPath();g.moveTo(...pts[0]);for(const p of pts.slice(1))g.lineTo(...p);
  g.strokeStyle=color;g.lineWidth=width;g.stroke();
}
function text(g,v,x,y,{size=11,weight=680,color=pale,align='center'}={}){
  g.font=weight+' '+size+'px system-ui,sans-serif';g.fillStyle=color;g.textBaseline='middle';g.textAlign=align;g.fillText(v,x,y);
}
function glow(g,x,y,r,color){
  const halo=g.createRadialGradient(x,y,0,x,y,r);
  halo.addColorStop(0,color);halo.addColorStop(1,'#19284200');
  g.fillStyle=halo;g.fillRect(x-r,y-r,r*2,r*2);
}
function circle(g,x,y,r,fill){
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=fill;g.fill();
}
function architecture(g,w,h,p){
  const wall=g.createLinearGradient(0,0,0,h);
  wall.addColorStop(0,'#263956');wall.addColorStop(.62,'#15233e');wall.addColorStop(1,'#101a31');
  g.fillStyle=wall;g.fillRect(0,0,w,h);glow(g,w*.51,h*.11,h*.55,'#846aa667');
  polygon(g,[p(-2.6,0,7.5),p(2.6,0,7.5),p(2.6,0,0),p(-2.6,0,0)],'#243650','#5c729a');
  for(let x=-2.55;x<=2.56;x+=.34)line(g,[p(x,0,7.5),p(x,0,0)],'#425775');
  for(const z of [.17,.47,.81,1.25,1.75,2.5,3.3,4.4,5.6,7.5])line(g,[p(-2.6,0,z),p(2.6,0,z)],'#425775');
  for(const z of [7.25,5.8,4.5]){
    const points=[p(-2.51,0,z),p(-2.51,1.4,z),p(-1.8,2.15,z),p(0,2.46,z),p(1.8,2.15,z),p(2.51,1.4,z),p(2.51,0,z)];
    line(g,points,'#7b8eae',1.5);
    const inset=[p(-2.39,.1,z),p(-2.39,1.37,z),p(-1.73,2.06,z),p(0,2.35,z),p(1.73,2.06,z),p(2.39,1.37,z),p(2.39,.1,z)];
    line(g,inset,'#4c628a');
  }
  const walk=[p(-1.67,0,3.25),p(0,0,1.24),p(1.67,0,3.25)];
  line(g,walk,'#ab9ac1',3);line(g,walk,'#4085a7',1);
  for(const s of stations){
    const base=[p(s.x-.28,.02,s.z-.26),p(s.x+.28,.02,s.z-.26),p(s.x+.28,.02,s.z+.22),p(s.x-.28,.02,s.z+.22)];
    const top=[p(s.x-.28,.16,s.z-.26),p(s.x+.28,.16,s.z-.26),p(s.x+.28,.16,s.z+.22),p(s.x-.28,.16,s.z+.22)];
    polygon(g,[base[0],base[1],top[1],top[0]],'#28344e','#5b6e95');
    polygon(g,top,'#596e91','#9da7cf');
  }
}
function evidence(g,w,h,state){
  const box={top:h-92,bottom:h-11,left:12,right:w-12};
  const {top,bottom,left,right}=box;
  polygon(g,[[left+7,top],[right-7,top],[right,bottom],[left,bottom]],'#15223b','#7589ad');
  const step=(right-left-30)/4,x=i=>left+15+step*(i+.5),y=top+53;
  const {route,station,notation}=state;
  if(station==='bass'){
    text(g,'第二格 → 第三格 · 低音',w/2,top+16,{color:muted});
    line(g,[[x(1),y-5],[x(2),y+4]],'#9bd5ed',2.5);
    circle(g,x(1),y-5,4,'#afe3fa');circle(g,x(2),y+4,4,'#afe3fa');
    text(g,notation(route.chords[1][0]),x(1)-4,y-16,{size:12});
    text(g,notation(route.chords[2][0]),x(2)+4,y+16,{size:12});
    text(g,'谱格 2',x(0),y,{color:muted});text(g,'谱格 3',x(3),y,{color:muted});
  }else if(station==='voicing'){
    text(g,'第二格 · 从低到高独立读四部',w/2,top+16,{color:muted});
    for(const [i,n] of route.chords[1].entries()){
      line(g,[[x(i),y-13],[x(i),y+14]],'#55749a');
      circle(g,x(i),y-3,3.3,i===0?'#aaddf2':'#e7c4ff');
      text(g,notation(n),x(i),y+13,{size:11});
      text(g,['B','T','A','S'][i],x(i),y-17,{size:9,color:muted});
    }
  }else{
    text(g,'括号属于谱面，不属于声音波形',w/2,top+15,{color:muted});
    const ends=route.phraseEndAfterSlot,by=top+33,lo=x(0)-13,hi=x(ends)+13;
    line(g,[[lo,by+8],[lo,by],[hi,by],[hi,by+8]],gold,2.4);
    for(let i=0;i<4;i++){
      const present=Boolean(route.chords[i]);
      circle(g,x(i),y+2,4,present?(i===2?gold:'#afcdee'):'#5d7295');
      text(g,present?(i===2?'V':String(i+1)):'休止',x(i),y+15,{color:present?pale:muted});
    }
  }
}
export function createPhrygianScene(canvas,{choose,onMode}){
  const forced=matchMedia('(forced-colors: active)');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let ctx=null,state,hitRegions=null,pickWidth=0,pickHeight=0,lastMode,resized=0,motion=0,lastPosition=null,transition=null;
  try{ctx=canvas.getContext('2d');}catch{/* Keep the equivalent native controls. */}
  function draw(now=performance.now()){
    if(!state)return;
    hitRegions=null;canvas.dataset.targets='[]';
    const targets=[];
    const base=Boolean(ctx)&&!forced.matches;
    canvas.hidden=!base;
    const w=canvas.clientWidth,h=canvas.clientHeight,ok=base&&w>=205&&h>=245;
    canvas.hidden=!ok;
    if(!ok){reportMode(false);return;}
    const dpr=Math.min(2.5,window.devicePixelRatio||1),px=Math.round(w*dpr),py=Math.round(h*dpr);
    if(canvas.width!==px)canvas.width=px;if(canvas.height!==py)canvas.height=py;
    const g=ctx;g.setTransform(px/w,0,0,py/h,0,0);
    const p=(x,y,z)=>{const k=3/(3+z);return [w/2+x*w*.224*k,h*.175+(h*.59-y*h*.225)*k];};
    architecture(g,w,h,p);
    const active=stations.find(s=>s.id===state.station);
    let pos=active;
    if(transition&&!reduced.matches){
      const t=Math.max(0,Math.min(1,(now-transition.at)/205)),u=1-(1-t)**3;
      pos={x:transition.from.x*(1-u)+active.x*u,z:transition.from.z*(1-u)+active.z*u};
      if(t===1)transition=null;
    }else transition=null;
    lastPosition=pos;
    const [mx,my]=p(pos.x,0,pos.z);
    glow(g,mx,my,32,'#ecd0ff88');circle(g,mx,my,4,gold);
    for(const s of stations){
      const loc=p(s.x,.43,s.z),x=loc[0],y=loc[1]-(s.id==='voicing'?11:30);
      const width=Math.min(112,Math.max(45,w*.237)),height=46;
      const active=s.id===state.station,accent=active?gold:s.tint;
      const a=x-width/2,b=x+width/2,top=y-height/2,low=y+height/2;
      const pts=[[a+5,top],[b-5,top],[b,low],[a,low]];
      const base=p(s.x,.15,s.z);
      line(g,[[x-5,low],[base[0]-4,base[1]]],accent,1);
      line(g,[[x+5,low],[base[0]+4,base[1]]],accent,1);
      polygon(g,pts,active?'#514761':'#263a59',accent,active?2.3:1.2);
      if(active)line(g,[[a+5,low-4],[b-5,low-4]],accent,1);
      text(g,s.index,x,y-8,{size:9,color:accent});text(g,s.title,x,y+6,{size:width<72?11:13});
      targets.push({id:s.id,x:a,y:top,w:width,h:height});
    }
    evidence(g,w,h,state);
    hitRegions=prepareSceneHitRegions(targets,{width:w,height:h,origin:'top-left'});
    pickWidth=w;pickHeight=h;
    reportMode(Boolean(hitRegions));
    canvas.dataset.targets=JSON.stringify(targets);
  }
  function repaint(ts){
    motion=0;draw(ts);
    if(transition&&!reduced.matches)motion=requestAnimationFrame(repaint);
  }
  function layout(){
    if(resized)cancelAnimationFrame(resized);
    resized=requestAnimationFrame(ts=>{resized=0;draw(ts);});
  }
  const watcher=new ResizeObserver(layout);watcher.observe(canvas);
  forced.addEventListener('change',layout);reduced.addEventListener('change',layout);
  function reportMode(ok){if(ok!==lastMode){lastMode=ok;onMode(ok);}}
  canvas.addEventListener('click',e=>{
    if(!hitRegions||canvas.hidden||forced.matches||canvas.clientWidth!==pickWidth||canvas.clientHeight!==pickHeight)return;
    const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left-canvas.clientLeft,y=e.clientY-rect.top-canvas.clientTop;
    const id=hitRegions.pick(x,y);
    if(id)choose(id);
  });
  return {render(next){
    if(state&&next.station!==state.station&&lastPosition&&!reduced.matches){
      transition={from:lastPosition,at:performance.now()};
    }
    state=next;
    if(motion)cancelAnimationFrame(motion);
    // Repaint immediately so the exact published hit geometry cannot lag
    // behind the visible controls after a native or projected choice.
    repaint(performance.now());
  }};
}
