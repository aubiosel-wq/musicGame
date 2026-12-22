import { prepareSceneHitRegions } from './scene-hit-regions.js';

const boards=[
  {id:'word',label:'词牌席',x:-1.32,z:3.31,tint:'#abdcc8',index:'01'},
  {id:'contacts',label:'接触舱',x:0,z:1.5,tint:'#ffdca4',index:'02'},
  {id:'anchor',label:'元音谱灯',x:1.32,z:3.31,tint:'#edb5ae',index:'03'},
];
const paper='#f8ede1',dim='#a5c2b7',edge='#638b77',amber='#ffdfa6';
function polygon(g,pts,fill,stroke,width=1){
  g.beginPath();g.moveTo(...pts[0]);for(const p of pts.slice(1))g.lineTo(...p);g.closePath();
  if(fill){g.fillStyle=fill;g.fill();}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
}
function line(g,pts,stroke,width=1){
  g.beginPath();g.moveTo(...pts[0]);for(const p of pts.slice(1))g.lineTo(...p);
  g.lineWidth=width;g.strokeStyle=stroke;g.stroke();
}
function write(g,s,x,y,color,size=12,bold=650,align='center'){
  g.font=bold+' '+size+'px system-ui,sans-serif';g.fillStyle=color;g.textBaseline='middle';g.textAlign=align;
  g.fillText(s,x,y);
}
function illuminate(g,x,y,r,inner){
  const halo=g.createRadialGradient(x,y,0,x,y,r);
  halo.addColorStop(0,inner);halo.addColorStop(1,'rgba(255,221,158,0)');
  g.fillStyle=halo;g.fillRect(x-r,y-r,r*2,r*2);
}
function room(g,w,h,at){
  const wall=g.createLinearGradient(0,0,0,h);
  wall.addColorStop(0,'#243d34');wall.addColorStop(.57,'#14271f');wall.addColorStop(1,'#172820');
  g.fillStyle=wall;g.fillRect(0,0,w,h);
  illuminate(g,w/2,h*.165,h*.49,'rgba(241,210,147,.13)');
  polygon(g,[at(-2.24,5.6),at(2.24,5.6),at(2.24,0),at(-2.24,0)],'#21372d','#5b7565');
  for(let x=-2.1;x<=2.1;x+=.42)line(g,[at(x,5.6),at(x,0)],'#3d5a4a');
  for(const z of [.12,.5,1,1.6,2.3,3.2,4.2,5.6])line(g,[at(-2.24,z),at(2.24,z)],'#3d5a4a');
  for(const z of [5.7,4.3,2.9]){
    const p=at(-2.24,z),q=at(2.24,z),up=h*(.24+.12*(1-z/6));
    line(g,[p,[p[0],p[1]-up],[w/2,p[1]-up-18],[q[0],q[1]-up],q],'#587668',1.2);
    line(g,[[p[0]+4,p[1]-up+8],[w/2,p[1]-up-9],[q[0]-4,q[1]-up+8]],'#334f42');
  }
  const walk=[[0,.2],[0,1.5],[-1.32,3.31],[0,1.5],[1.32,3.31]].map(([x,z])=>at(x,z));
  line(g,walk,'#8ea489',2.3);line(g,walk,'#4b6657',.7);
}
function instrument(g,w,h,state){
  const left=14,right=w-14,top=h-85,bottom=h-12,y=top+44;
  polygon(g,[[left+8,top],[right-8,top],[right,bottom],[left,bottom]],'#12251e','#607c6c');
  const musical=state.study, draft=state.draft;
  if(state.station==='word'){
    write(g,musical.words[state.word].text,w/2,top+29,amber,25,800);
    write(g,'词牌 · 比较元音间的 r',w/2,top+56,dim,11);
    return;
  }
  const focusStart=musical.onsetMs-140, focusEnd=musical.onsetMs+61;
  const at=ms=>left+20+(right-left-40)*(ms-focusStart)/(focusEnd-focusStart);
  write(g,state.station==='contacts'?'开口 / 接触时序':'伴奏网格 / 元音落点',w/2,top+16,dim,11);
  line(g,[[at(focusStart),y],[at(focusEnd),y]],'#94beb0',1.3);
  const cue=at(musical.onsetMs);
  line(g,[[cue,y-11],[cue,y+11]],amber,2);
  if(state.station==='contacts'){
    const pattern=musical.patternOptions.find(p=>p.id===draft.pattern);
    if(!pattern){write(g,'尚未放置接触',w/2,y+13,dim,10);return;}
    for(const {atMs,endMs} of pattern.closures){
      const a=at(atMs),b=at(endMs);
      polygon(g,[[a,y-8],[b,y-8],[b,y+8],[a,y+8]],'#deae7c','#ffe5b5');
    }
  }else if(draft.onsetMs!==null){
    const d=at(draft.onsetMs);
    polygon(g,[[d,y-12],[d+5,y-4],[d,y+4],[d-5,y-4]],'#e9b8ae','#ffe5b5');
  }else write(g,'还没有写入元音',w/2,y+13,dim,10);
}
export function createSpanishRhoticScene(canvas,{choose,onMode}){
  const monochrome=matchMedia('(forced-colors: active)');
  let ctx=null,state,hitRegions=null,pickWidth=0,pickHeight=0,lastMode,frame=0;
  try{ctx=canvas.getContext('2d');}catch{/* native route stays available */}
  function draw(){
    if(!state)return;
    hitRegions=null;canvas.dataset.targets='[]';
    const targets=[];
    const base=Boolean(ctx)&&!monochrome.matches;
    canvas.hidden=!base;
    const w=canvas.clientWidth,h=canvas.clientHeight,ok=base&&w>=204&&h>=240;
    canvas.hidden=!ok;
    if(!ok){reportMode(false);return;}
    const dpr=Math.min(2.5,devicePixelRatio||1),px=Math.round(w*dpr),py=Math.round(h*dpr);
    if(canvas.width!==px)canvas.width=px;if(canvas.height!==py)canvas.height=py;
    const g=ctx;
    g.setTransform(px/w,0,0,py/h,0,0);
    const at=(x,z)=>{const k=2.68/(2.68+z);return [w/2+x*w*.224*k,h*.122+h*.65*k];};
    room(g,w,h,at);
    for(const board of boards){
      const [x0,y0]=at(board.x,board.z),x=x0,y=y0-(board.id==='contacts'?7:22);
      const selected=state.station===board.id, width=Math.min(w*.245,121), height=46;
      const gold=selected?amber:edge;
      const a=[[x-width/2+7,y-21],[x+width/2-7,y-21],[x+width/2-2,y+19],[x-width/2+2,y+19]];
      const target={id:board.id,x,y,w:width,h:height};
      targets.push(target);
      if(selected)illuminate(g,x,y+9,w*.18,'rgba(255,230,178,.24)');
      polygon(g,a.map(([a,b])=>[a,b+5]),'#10221a',gold);
      polygon(g,a,selected?'#4c5641':'#293f34',gold,selected?2:1);
      write(g,board.index,x,y-9,board.tint,9,740);
      write(g,board.label,x,y+7,selected?amber:paper,w<330?12:13,760);
    }
    instrument(g,w,h,state);
    canvas.dataset.station=state.station;
    hitRegions=prepareSceneHitRegions(targets,{width:w,height:h,origin:'center'});
    pickWidth=w;pickHeight=h;
    reportMode(Boolean(hitRegions));
    canvas.dataset.targets=JSON.stringify(targets);
  }
  function reportMode(ok){if(ok!==lastMode){lastMode=ok;onMode(ok);}}
  canvas.addEventListener('click',event=>{
    if(!hitRegions||canvas.hidden||monochrome.matches||canvas.clientWidth!==pickWidth||canvas.clientHeight!==pickHeight)return;
    const box=canvas.getBoundingClientRect();
    const x=event.clientX-box.left-canvas.clientLeft,y=event.clientY-box.top-canvas.clientTop;
    const id=hitRegions.pick(x,y);
    if(id)choose(id);
  });
  function deferred(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});}
  if(typeof ResizeObserver==='function')new ResizeObserver(deferred).observe(canvas.parentElement);
  else addEventListener('resize',deferred);
  monochrome.addEventListener('change',deferred);
  return {render(next){state=next;draw();}};
}
