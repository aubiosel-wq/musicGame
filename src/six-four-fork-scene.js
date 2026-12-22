import { prepareSceneHitRegions } from './scene-hit-regions.js';

const colors = {
  paper:'#e0eeec', dim:'#a8c6c8', gold:'#ffdfa7', brass:'#b89065', sea:'#8dd3c7', rose:'#e4b1ae',
  floor:'#16252e', slate:'#31444d', asphalt:'#172630', lighter:'#37515a',
};
const stops = [
  {id:'bass',name:'低音轨',glyph:'B'},
  {id:'upper',name:'上方轨',glyph:'↑'},
  {id:'kind',name:'句尾台',glyph:'◇'},
];

function shape(g, points, fill, stroke, weight = 1) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (const p of points.slice(1)) g.lineTo(...p);
  g.closePath();
  if (fill) { g.fillStyle=fill; g.fill(); }
  if (stroke) { g.strokeStyle=stroke; g.lineWidth=weight; g.stroke(); }
}
function line(g, points, color, weight = 1) {
  g.beginPath(); g.moveTo(...points[0]);
  for (const p of points.slice(1)) g.lineTo(...p);
  g.strokeStyle=color; g.lineWidth=weight; g.stroke();
}
function label(g, text, x, y, color, size = 11, align='center', weight=680) {
  g.fillStyle=color; g.textAlign=align; g.textBaseline='middle';
  g.font=weight+' '+size+'px system-ui,sans-serif'; g.fillText(text,x,y);
}
function disc(g,x,y,rx,ry,fill,stroke,width=1) {
  g.beginPath(); g.ellipse(x,y,rx,ry,0,0,2*Math.PI);
  if(fill){g.fillStyle=fill;g.fill();}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
}
function splitFloor(g,w,h) {
  const top=h*.24,bottom=h-20,vanish=w/2;
  shape(g,[[0,bottom-50],[w,bottom-50],[w,h],[0,h]],'#17242e');
  for(let i=0;i<11;i++){
    const x=w*i/10;
    line(g,[[vanish+(x-vanish)*.18,top],[x,bottom]],'#344853');
  }
  for(const k of [.20,.30,.42,.56,.72,.88,1]) {
    const y=top+(bottom-top)*k;
    const span=w*(.18+.82*k);
    line(g,[[vanish-span/2,y],[vanish+span/2,y]],'#40555d');
  }
}
function bridge(g,from,to,startWidth,endWidth,active,tint) {
  const vertices=[[from[0]-startWidth,from[1]],[from[0]+startWidth,from[1]],[to[0]+endWidth,to[1]],[to[0]-endWidth,to[1]]];
  shape(g,vertices.map(([x,y])=>[x,y+5]),'#121c24','#41565d');
  shape(g,vertices,active?'#45524e':'#29404a',active?colors.gold:'#5a767d');
  for(const side of [-1,1]){
    line(g,[[from[0]+side*(startWidth-3),from[1]],[to[0]+side*(endWidth-4),to[1]]],active?tint:'#758b90',side===1?1.6:1);
  }
}
function button(g,target,labelText,active,type) {
  const {x,y,w,h}=target, near=y+h/2-3, far=y-h/2+3, inset=7;
  const gold=active?colors.gold:'#77929a';
  const outer=[[x-w/2+inset,far],[x+w/2-inset,far],[x+w/2-2,near],[x-w/2+2,near]];
  shape(g,outer.map(([a,b])=>[a,b+4]),'#151f26',gold);
  shape(g,outer,active?'#40514b':'#243a47',gold,active?2:1.2);
  label(g,labelText,x,y,active?'#ffedcc':colors.paper,type==='route'?14:13,'center',780);
  if(active) {
    const a=x+w/2-12;
    shape(g,[[a-4,far+5],[a+1,far+8],[a-4,far+11]],colors.gold);
  }
}
// Polyline x is score time and y is exact relative semitone motion within its
// own voice. Absolute pitch and event time are written in the native desk.
function trace(g,w,h,state){
  const zone={x1:23,x2:w-23,y:h*.724};
  const xs=state.route.chords.map((_,i)=>zone.x1+(zone.x2-zone.x1)*i/3);
  const mapping=state.station==='bass'?[0]:state.station==='upper'?[2,3]:[0,2,3];
  const step=w<360?2.4:3.2;
  const lanes=mapping.length===1?[0]:mapping.length===2?[5,-6]:[8,0,-8];
  line(g,[[zone.x1,zone.y+16],[zone.x2,zone.y+16]],'#677b7c');
  for(let i=0;i<xs.length;i++){
    line(g,[[xs[i],zone.y+12],[xs[i],zone.y+18]],i===1?colors.gold:'#8da9ab');
  }
  for(const [index,voice] of mapping.entries()){
    const centerPitch=state.route.chords[1][voice];
    const poly=state.route.chords.map((chord,i)=>[xs[i],zone.y+lanes[index]-(chord[voice]-centerPitch)*step]);
    const hue=voice===0?colors.sea:voice===2?colors.gold:colors.rose;
    line(g,poly,hue,1.5);
    for(const [i,[x,y]] of poly.entries())disc(g,x,y,i===1?4:2.7,i===1?4:2.7,i===1?'#213641':hue,hue,1.5);
  }
}

export function createSixFourScene(canvas,{choose,onMode}){
  const forced=matchMedia('(forced-colors: active)');
  let g=null,state,hitRegions=null,pickWidth=0,pickHeight=0,frame=0,lastMode;
  try{g=canvas.getContext('2d');}catch{/* native desk remains available */}
  function draw(){
    if(!state)return;
    hitRegions=null;canvas.dataset.targets='[]';
    const targets=[];
    const supported=Boolean(g)&&!forced.matches;
    canvas.hidden=!supported;
    const box=canvas.getBoundingClientRect();
    const w=box.width,h=box.height;
    const resolved=supported&&w>=230&&h>=254;
    canvas.hidden=!resolved;
    if(!resolved){reportMode(false);return;}
    const scale=Math.min(2.5,globalThis.devicePixelRatio||1);
    const px=Math.round(w*scale),py=Math.round(h*scale);
    if(canvas.width!==px)canvas.width=px;
    if(canvas.height!==py)canvas.height=py;
    g.setTransform(px/w,0,0,py/h,0,0);g.clearRect(0,0,w,h);
    const wash=g.createLinearGradient(0,0,0,h);
    wash.addColorStop(0,'#233844');wash.addColorStop(.43,'#152831');wash.addColorStop(1,'#17232b');
    g.fillStyle=wash;g.fillRect(0,0,w,h);
    const glow=g.createRadialGradient(w*.50,0,3,w*.50,0,Math.max(110,w*.54));
    glow.addColorStop(0,'rgba(255,218,157,.23)');glow.addColorStop(1,'rgba(255,218,157,0)');
    g.fillStyle=glow;g.fillRect(0,0,w,h);
    splitFloor(g,w,h);
    const center=[w/2,h*.33], left=[w*.25,h*.548], right=[w*.75,h*.548];
    const drawBranches=[['a',left,colors.sea],['b',right,colors.rose]];
    bridge(g,[w/2,h*.15],center,13,27,true,colors.gold);
    for(const [id,at,color] of [...drawBranches].sort((a,b)=>Number(a[0]===state.route.id)-Number(b[0]===state.route.id))){
      bridge(g,center,at,12,Math.min(34,w*.115),state.route.id===id,color);
    }
    const ring=Math.min(56,w*.166);
    disc(g,center[0],center[1]+7,ring,13,'#142028',colors.brass);
    disc(g,center[0],center[1],ring,13,'#3c4f50',colors.gold,1.6);
    label(g,'共用 6/4',center[0],center[1],colors.gold,13,'center',810);
    label(g,'共用前序',w/2,24,colors.dim,10);
    const size=Math.min(93,w*.31), bw=Math.min(88,w*.27);
    for(const [id,[x,y]] of drawBranches){
      const target={id,x,y,w:size,h:46};
      targets.push(target);button(g,target,'路线 '+id.toUpperCase(),state.route.id===id,'route');
    }
    trace(g,w,h,state);
    for(const [i,stop] of stops.entries()){
      const x=w*(.18+.32*i),y=h-28;
      const target={id:stop.id,x,y,w:bw,h:44};
      targets.push(target);button(g,target,stop.name,state.station===stop.id,'stop');
    }
    hitRegions=prepareSceneHitRegions(targets,{width:w,height:h,origin:'center'});
    pickWidth=w;pickHeight=h;
    reportMode(Boolean(hitRegions));
    canvas.dataset.targets=JSON.stringify(targets);
    canvas.dataset.route=state.route.id;
    canvas.dataset.station=state.station;
  }
  function reportMode(ok){if(ok!==lastMode){lastMode=ok;onMode(ok);}}
  canvas.addEventListener('click',event=>{
    if(!hitRegions||canvas.hidden||forced.matches)return;
    const box=canvas.getBoundingClientRect();
    if(box.width!==pickWidth||box.height!==pickHeight)return;
    const x=event.clientX-box.left,y=event.clientY-box.top;
    const id=hitRegions.pick(x,y);
    if(id)choose(id);
  });
  const deferred=()=>{
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=0;draw();});
  };
  if(typeof ResizeObserver==='function')new ResizeObserver(deferred).observe(canvas.parentElement);
  else addEventListener('resize',deferred);
  forced.addEventListener('change',deferred);
  return {render(next){state=next;draw();}};
}
