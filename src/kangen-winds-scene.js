// Pedagogical listening floor, not a model of a historical venue or seating order.
// Only authored selections and a uniform ruler enter the renderer; never the blind reference.
const IDs=['A','B','C'];
const positions={A:[-2.37,0,.90],B:[0,0,1.34],C:[2.37,0,.90]};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const unit=a=>{const t=Math.hypot(...a);return a.map(x=>x/t);};
const pos=(x,y,z)=>[x,y,z];
const letter=t=>IDs.includes(t)?t:'A';

function normalize(view){
 const raw=Array.isArray(view?.ticks)?view.ticks.slice(0,40):
  Number.isInteger(view?.ticks)?Array.from({length:clamp(view.ticks,0,40)},(_,i)=>i):[];
 const ticks=[...new Set(raw.filter(x=>Number.isFinite(x)&&x>=0&&x<=1000))].sort((a,b)=>a-b),station=letter(view?.station);
 // Fractional entry selections from the native control remain at their actual times on the full ruler.
 const selected=Number.isFinite(view?.selectedTick)&&view.selectedTick>=ticks[0]&&view.selectedTick<=(ticks.at(-1)+.5)?view.selectedTick:null;
 return {ticks,station,selected,marker:view?.marker==='breath'?'breath':'entry'};
}
function camera(w,h,station){
 const [x,,z]=positions[station],eye=[x*.83,3.25,-5.0+(z-.9)*.55],at=[0,.57,2.03];
 const fwd=unit(sub(at,eye)),right=unit(cross([0,1,0],fwd)),up=unit(cross(fwd,right));
 const focal=Math.min(w*1.015,h*1.13);
 return p=>{
  const delta=sub(p,eye),depth=Math.max(.35,dot(delta,fwd));
  return [w*.5+focal*dot(delta,right)/depth,h*.368-focal*dot(delta,up)/depth,depth];
 };
}
const region=(kind,x,y,width,height,rest)=>({kind,x,y,width,height,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2,...rest});
export function projectKangenControls(w,h,view){
 const state=normalize(view),project=camera(w,h,state.station),index=IDs.indexOf(state.station);
 const stations=IDs.map((station,i)=>{
  const world=positions[station],p=project(world);
  return region('station',p[0],p[1]-8,46,46,{station,world:[...world],active:i===index,reachable:Math.abs(i-index)===1});
 });
 const pageSize=clamp(Math.floor((w-4)/44.35)-2,1,w>=600?8:w>=365?6:4),pageCount=Math.max(1,Math.ceil(state.ticks.length/pageSize));
 const focusIndex=state.selected===null?0:Math.max(0,state.ticks.findLastIndex(t=>t<=state.selected));
 const page=clamp(Number.isInteger(view?.timelinePage)?view.timelinePage:Math.floor(focusIndex/pageSize),0,pageCount-1);
 const columns=pageSize+2,spread=Math.min(86,(w-5)/columns),pickW=Math.min(58,Math.max(44,spread-1)),y=h*.893;
 const firstX=w*.5-spread*(columns-1)/2;
 const ticks=state.ticks.slice(page*pageSize,(page+1)*pageSize).map((tick,i)=>
  region('tick',firstX+(i+1)*spread,y,pickW,44,{tick,active:state.selected===tick}));
 const pageTargets=state.ticks.length?[
  region('page',firstX,y,pickW,44,{direction:-1,enabled:page>0}),
  region('page',firstX+(columns-1)*spread,y,pickW,44,{direction:1,enabled:page<pageCount-1}),
 ]:[];
 const from=state.ticks[0]??0,to=state.ticks.at(-1)??1,step=state.ticks.length>=2?state.ticks.at(-1)-state.ticks.at(-2):1;
 const rulerL=w*.066,rulerR=w*.934,tail=to+step;
 const tickX=t=>rulerL+clamp((t-from)/Math.max(1,tail-from),0,1)*(rulerR-rulerL);
 return {state,project,stations,ticks,pageTargets,page,pageCount,pageSize,tickX,rulerL,rulerR};
}

function line(c,points,stroke,weight=1,fill=null){
 c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.lineWidth=weight;c.strokeStyle=stroke;c.stroke();}
}
const poly=(c,g,points,fill,stroke=null,weight=1)=>line(c,points.map(g.project),stroke,weight,fill);
function round(c,x,y,w,h,r,fill,stroke=null,width=1){
 const R=Math.min(r,w/2,h/2);
 c.beginPath();c.moveTo(x+R,y);c.arcTo(x+w,y,x+w,y+h,R);c.arcTo(x+w,y+h,x,y+h,R);c.arcTo(x,y+h,x,y,R);c.arcTo(x,y,x+w,y,R);c.closePath();
 c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function text(c,s,x,y,color,size=12,weight=720,align='center',max){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
 if(max)c.fillText(s,x,y,max);else c.fillText(s,x,y);
}
function grad(c,x,y,x2,y2,stops){
 const q=c.createLinearGradient(x,y,x2,y2);for(const [p,k] of stops)q.addColorStop(p,k);return q;
}
function box(c,g,x,y,z,w,h,d,{face='#796057',side='#4f4043',top='#9b7960',edge='#a78b74'}={}){
 const x2=x+w,y2=y+h,z2=z+d;
 poly(c,g,[pos(x,y,z),pos(x2,y,z),pos(x2,y2,z),pos(x,y2,z)],face,edge,.62);
 poly(c,g,[pos(x2,y,z),pos(x2,y,z2),pos(x2,y2,z2),pos(x2,y2,z)],side,edge,.55);
 poly(c,g,[pos(x,y2,z),pos(x2,y2,z),pos(x2,y2,z2),pos(x,y2,z2)],top,edge,.58);
}
function worldRoom(c,g,w,h){
 const wallZ=7.2,floorL=-6.60,floorR=6.60,roof=3.65;
 c.fillStyle=grad(c,0,0,0,h,[[0,'#303541'],[.50,'#69706d'],[1,'#28383f']]);c.fillRect(0,0,w,h);
 const sunset=c.createRadialGradient(w*.47,h*.285,2,w*.47,h*.285,Math.min(w*.72,h*.58));
 sunset.addColorStop(0,'#d4a67669');sunset.addColorStop(1,'#bd8a5c00');c.fillStyle=sunset;c.fillRect(0,0,w,h);
 // Frame and back light share a single world and depth; no instrument or performer's silhouette.
 poly(c,g,[pos(floorL,0,wallZ),pos(floorR,0,wallZ),pos(floorR,roof,wallZ),pos(floorL,roof,wallZ)],'#887769','#c4a98b',1);
 poly(c,g,[pos(floorL,0,-2.9),pos(floorL,roof,-2.9),pos(floorL,roof,wallZ),pos(floorL,0,wallZ)],'#544947','#927b68',.85);
 poly(c,g,[pos(floorR,0,-2.9),pos(floorR,roof,-2.9),pos(floorR,roof,wallZ),pos(floorR,0,wallZ)],'#544947','#927b68',.85);
 for(let b=0;b<13;b++){
  const x=floorL+.14+b*1.01,z=wallZ-.018;
  const fill=['#c0a787','#bea283','#c4ae91','#b69b83'][b%4];
  poly(c,g,[pos(x,.38,z),pos(x+.86,.38,z),pos(x+.86,2.95,z),pos(x,2.95,z)],fill,'#9f8875',.66);
  for(let j=1;j<=4;j++){
   const yy=.38+j*.51;
   poly(c,g,[pos(x,yy,z-.01),pos(x+.86,yy,z-.01)],null,'#887467aa',.79);
  }
 }
 for(const x of [-6.58,-4.44,-2.24,0,2.21,4.42,6.57]){
  box(c,g,x-.072,.15,wallZ-.27,.145,3.26,.28,{face:'#765c50',side:'#4f3e43',top:'#9c7760',edge:'#b29985'});
 }
 for(const y of [.27,1.46,2.96,3.34])
  box(c,g,floorL,y,wallZ-.36,floorR-floorL,.085,.28,{face:'#796353',side:'#4f4645',top:'#ae9073',edge:'#ab937b'});
 // Actual projected floor boards; gently varied normal colour, lamp glow over whole plate.
 const wood=['#766052','#7d6455','#745f53','#826757','#765d4f','#806956','#796054'];
 for(let row=0;row<19;row++){
  const x0=floorL+row*.70,x1=Math.min(floorR,x0+.698);if(x0>=x1)break;
  poly(c,g,[pos(x0,0,-2.9),pos(x1,0,-2.9),pos(x1,0,wallZ),pos(x0,0,wallZ)],wood[row%wood.length],'#534c49',.87);
  for(let z=-2.5+(row%4)*.79;z<wallZ;z+=3.05)
   poly(c,g,[pos(x0,0,z),pos(x1,0,z)],null,'#a689705f',.68);
 }
 const boardLight=c.createRadialGradient(w*.49,h*.46,1,w*.49,h*.46,w*.54);
 boardLight.addColorStop(0,'#eabb8a45');boardLight.addColorStop(1,'#bf885300');c.fillStyle=boardLight;c.fillRect(0,0,w,h*.694);
 box(c,g,-4.15,.012,5.62,8.30,.155,1.15,{face:'#6b5549',side:'#4b4245',top:'#967758',edge:'#ac9071'});
 box(c,g,-4.36,.012,5.28,8.72,.07,.34,{face:'#73594c',side:'#4b4447',top:'#aa8765',edge:'#a88d74'});
 for(const x of [-4.65,4.65]){
  box(c,g,x-.11,0,2.49,.23,3.45,.30,{face:'#74594e',side:'#4d3f41',top:'#9a735a',edge:'#b09579'});
  box(c,g,x-.20,0,2.35,.40,.15,.54,{face:'#65524a',side:'#50423e',top:'#9a775e',edge:'#ab8b71'});
 }
 // Two unbroken rails over the bay, joined at the same visible depth as their columns.
 for(const z of [2.50,5.17])box(c,g,-5.22,3.39,z,10.44,.17,.27,{face:'#68534b',side:'#4e4243',top:'#92745e',edge:'#a88b72'});
}
function disk(g,center,radius,height=0){
 return Array.from({length:27},(_,i)=>{
  const t=i*Math.PI/13;return g.project([center[0]+radius*Math.cos(t),height,center[2]+radius*Math.sin(t)]);
 });
}
function floorMarks(c,g,w,h){
 const active=g.state.station;
 // Fixed identical route markings; nothing shows which stem might sound from a point.
 for(const [a,b] of [['A','B'],['B','C']]){
  const A=positions[a],B=positions[b],points=[];
  for(let k=0;k<=3;k++){
   const u=k/3;points.push(g.project([A[0]*(1-u)+B[0]*u,.010,A[2]*(1-u)+B[2]*u]));
  }
  c.save();c.setLineDash([4,5]);line(c,points,'#f1d3a399',1.08);c.restore();
 }
 for(const st of [...g.stations].sort((a,b)=>g.project(b.world)[2]-g.project(a.world)[2])){
  const [x,,z]=st.world;
  line(c,disk(g,[x+.074,0,z-.10],.47,.014),null,1,'#231f2585');
  line(c,disk(g,st.world,.424,.025),'#dac295',1.13,'#42464a');
  line(c,disk(g,st.world,.308,.034),'#a99b83',.75,'#586169');
  if(st.station===active)line(c,disk(g,st.world,.518,.037),'#d7f0de',1.80);
 }
 // Same compact readout plaque on each point. The outline indicates only actual camera location.
 for(const st of g.stations){
  const lx=st.x-12,ly=st.y-22;
  round(c,lx+2,ly+3,24,25,3,'#242832','#78675e',.8);
  round(c,lx,ly,24,25,3,'#343f46',st.active?'#ccead9':'#dfc39b',st.active?1.75:1);
  text(c,st.station,st.x,ly+12.4,'#f5ecd9',12,800);
 }
 text(c,'听位 '+active+' · 相邻移动',w*.5,h*.671,'#fae7cd',w<400?10.6:12.9,740,'center',w*.92);
}
const tickName=t=>Number.isInteger(t)?String(t).padStart(2,'0'):String(t);
function timeline(c,g,w,h){
 const top=h*.706,band=h*.245, ruler=h*.795;
 c.fillStyle=grad(c,0,top,0,h,[[0,'#273a44'],[1,'#303742']]);c.fillRect(0,top,w,h-top);
 line(c,[[0,top],[w,top]],'#d1ab85',1.36);
 const {state:s}=g;
 text(c,'统一时间尺 · 不显示参考入声',w*.5,h*.746,'#ecd7bb',w<410?10.8:13.2,740,'center',w*.92);
 line(c,[[g.rulerL,ruler],[g.rulerR,ruler]],'#bdac9b',1.08);
 for(const t of s.ticks){
  const x=g.tickX(t);
  line(c,[[x,ruler-3],[x,ruler+3]],'#a5b0ae',.91);
 }
 if(s.selected!==null){
  const x=g.tickX(s.selected);
  line(c,[[x,ruler-9],[x,ruler+7]],'#f9deb4',1.45);
  line(c,[[x-3.6,ruler-9],[x+3.6,ruler-9],[x,ruler-4]],'#f9deb4',.7,'#f9deb4');
 }
 for(const a of [...g.pageTargets,...g.ticks]){
  const off=a.kind==='page'&&!a.enabled,on=a.kind==='tick'&&a.active,keyW=a.width-4,keyH=33;
  const zx=a.x-keyW/2,zy=a.y-keyH/2;
  round(c,zx+1,zy+3,keyW,keyH,5,'#212a36','#736d70',.7);
  round(c,zx,zy,keyW,keyH,5,on?'#e6c49a':off?'#363b46':'#465762',on?'#ffe3b3':off?'#8b827b':'#aeb9b0',on?1.5:.82);
  const label=a.kind==='page'?a.direction<0?'‹':'›':tickName(a.tick);
  text(c,label,a.x,a.y,on?'#292833':off?'#b3a7a0':'#f2e7d8',a.kind==='page'?19:(w<400?11:13),780);
 }
 const mark=s.marker==='breath'?'换气':'入声';
 const bottom=s.ticks.length?'第 '+(g.page+1)+' / '+g.pageCount+' 段 · '+mark+(s.selected===null?'未填写':' '+tickName(s.selected)+' 格'):'等待装入时间尺';
 text(c,bottom,w*.5,top+band+h*.022,'#d8c6b4',w<410?10.3:12,690,'center',w*.94);
}
const contains=(p,x,y)=>x>=p.left&&x<=p.right&&y>=p.top&&y<=p.bottom;
const same=(a,b)=>a&&b&&a.kind===b.kind&&a.station===b.station&&a.tick===b.tick&&a.direction===b.direction;
export function mountKangen(canvas,{onPick=()=>{},onStep=()=>{}}={}){
 let c;
 try{c=canvas.getContext('2d',{alpha:false});}catch{/* native controls remain complete */}
 if(!c){canvas.dataset.renderer='unavailable';return null;}
 canvas.dataset.renderer='perspective';
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let view={},cursorPage=null,press=null,key=null,disposed=false,suspended=false;
 const reset=()=>{press=null;};
 const available=()=>!disposed&&!suspended&&!doc.hidden&&!canvas.hidden&&canvas.isConnected;
 function geo(r){return projectKangenControls(r.width,r.height,{...view,timelinePage:cursorPage??view.timelinePage});}
 const onScreen=r=>r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<win.innerWidth&&r.top<win.innerHeight;
 function paint(){
  if(!available())return;
  const r=canvas.getBoundingClientRect(),w=r.width,h=r.height;if(w<1||h<1)return;
  const g=geo(r),d=Math.min(2,win.devicePixelRatio||1,1720/w),a=Math.round(w*d),b=Math.round(h*d);
  canvas.dataset.timelinePage=String(g.page);
  const k=JSON.stringify([w,h,a,b,g.state,g.page]);if(k===key)return;key=k;
  if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b;
  c.setTransform(a/w,0,0,b/h,0,0);
  worldRoom(c,g,w,h);floorMarks(c,g,w,h);timeline(c,g,w,h);
 }
 function render(next=view){
  const old=normalize(view),rep=normalize(next);
  if(old.selected!==rep.selected||old.ticks.length!==rep.ticks.length||Number.isInteger(next.timelinePage))cursorPage=null;
  view=next;paint();
 }
 function locate(e){
  if(!available()||!e.isTrusted||e.clientX<0||e.clientY<0||e.clientX>=win.innerWidth||e.clientY>=win.innerHeight)return null;
  const r=canvas.getBoundingClientRect();if(!onScreen(r))return null;
  const x=e.clientX-r.left,y=e.clientY-r.top,g=geo(r);
  return [...g.pageTargets.filter(t=>t.enabled),...g.ticks,...g.stations.filter(s=>s.reachable)].find(v=>contains(v,x,y))??null;
 }
 const moved=e=>Math.hypot(e.clientX-press.x,e.clientY-press.y)>10;
 const down=e=>{
  reset();if(!e.isTrusted||e.isPrimary===false||e.button!==0)return;
  const hit=locate(e);if(hit)press={hit,id:e.pointerId,x:e.clientX,y:e.clientY};
 };
 const move=e=>{if(press?.id===e.pointerId&&moved(e))reset();};
 const release=e=>{
  if(press?.id!==e.pointerId)return;
  const old=press.hit,hit=moved(e)?null:locate(e);reset();
  if(!same(hit,old))return;
  if(hit.kind==='page'){
   cursorPage=geo(canvas.getBoundingClientRect()).page+hit.direction;paint();return;
  }
  onPick(hit.kind==='station'?{kind:'station',station:hit.station}:{kind:'tick',tick:hit.tick});
 };
 const arrows=e=>{
  if(!e.isTrusted||!available()||!onScreen(canvas.getBoundingClientRect())||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  const i=IDs.indexOf(letter(view.station)),d=e.key==='ArrowLeft'?-1:1;
  if(IDs[i+d])onStep(d);
 };
 const events=[['pointerdown',down],['pointermove',move],['pointerup',release],['pointercancel',reset],['pointerleave',reset],['keydown',arrows]];
 for(const [name,fn] of events)canvas.addEventListener(name,fn);
 const resize=()=>paint(),ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(resize):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',resize);
 return {render,suspend(){suspended=true;reset();},resume(){suspended=false;paint();},dispose(){
  disposed=true;reset();ro?.disconnect();if(!ro)win.removeEventListener('resize',resize);
  for(const [name,fn] of events)canvas.removeEventListener(name,fn);
 }};
}
