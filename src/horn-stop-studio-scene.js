import {prepareSceneHitRegions} from './scene-hit-regions.js';

const stations=[
 {id:'hand',no:'01',name:'喇叭口手位',color:'#edbf81',x:-2.15},
 {id:'finger',no:'02',name:'指法升降台',color:'#c9cf9a',x:0},
 {id:'prediction',no:'03',name:'预测发声',color:'#addacf',x:2.15},
];
const short={
 hand:{open:'常规开音',half:'半手塞',full:'完全手塞'},
 finger:{lower:'低半音',written:'用谱音',higher:'高半音'},
 prediction:{below:'低于参考',match:'同高',above:'高于参考'},
};
const pitchLevel={lower:-1,written:0,higher:1,below:-1,match:0,above:1};
const ink='#fcf0d6';
function path(g,points,fill,stroke,width=1){
 g.beginPath();g.moveTo(...points[0]);
 for(const p of points.slice(1))g.lineTo(...p);
 if(fill){g.closePath();g.fillStyle=fill;g.fill();}
 if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
}
const line=(g,points,color,width=1)=>path(g,points,null,color,width);
function dot(g,x,y,r,color){
 g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=color;g.fill();
}
function words(g,text,x,y,size=12,color=ink,weight=650){
 g.font=weight+' '+size+'px system-ui,sans-serif';g.fillStyle=color;g.textAlign='center';g.textBaseline='middle';g.fillText(text,x,y);
}
function plinth(g,p,x,y,z,w,d,h,top,face,edge){
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1]],proj=(height)=>corners.map(([u,v])=>p(x+u*w/2,height,z+v*d/2));
 const a=proj(y+h),b=proj(y);
 path(g,[a[0],a[1],b[1],b[0]],face,edge);
 path(g,[a[1],a[2],b[2],b[1]],face,edge);
 path(g,a,top,edge);
}
function hall(g,w,h,p){
 const sky=g.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#20302e');sky.addColorStop(.49,'#435247');sky.addColorStop(1,'#172f2d');
 g.fillStyle=sky;g.fillRect(0,0,w,h);
 const spot=g.createRadialGradient(w*.44,h*.27,5,w*.47,h*.33,w*.72);
 spot.addColorStop(0,'#d8ab7045');spot.addColorStop(.48,'#ad956530');spot.addColorStop(1,'#51443600');
 g.fillStyle=spot;g.fillRect(0,0,w,h);
 path(g,[p(-3.8,-.19,11),p(3.8,-.19,11),p(3.75,-.19,0),p(-3.75,-.19,0)],'#263c35','#668676');
 for(const z of [0,.45,1,1.65,2.6,3.65,4.9,6.6,8.55,11]){
  const a=p(-3.72,-.178,z),b=p(3.72,-.178,z);
  line(g,[a,b],'#507267',1);
 }
 for(const x of [-3.2,-2.4,-1.6,-.8,0,.8,1.6,2.4,3.2])line(g,[p(x,-.177,0),p(x,-.177,11)],'#4f6d60');
 for(const [i,z] of [10.8,8.4,6.15,4.3,2.65].entries()){
  const arch=[p(-3.18,0,z),p(-3.18,1.28,z),p(-2.49,1.79,z),p(0,2.09,z),p(2.49,1.79,z),p(3.18,1.28,z),p(3.18,0,z)];
  line(g,arch,i%2?'#7f8c68':'#9a9870',i<2?1:1.7);
  for(const x of [-2.89,2.89]){
   const a=p(x,1.48,z);dot(g,...a,i<2?1.4:2.2,'#f5c88d');
   line(g,[p(x,.04,z),a],'#748b71');
  }
 }
 words(g,'F HORN   /   REHEARSAL BAY',w/2,17,10,'#f6c990',760);
}
function bell(g,p,x,y,z,hand){
 // The aperture is a section of a projected brass flare; the graphic shows
 // relative coverage, not a performer hand position or a fingering diagram.
 const center=p(x,y,z),back=p(x-.34,y+.11,z+1);
 const [cx,cy]=center,rx=Math.abs(p(x+.49,y,z)[0]-cx),ry=Math.abs(p(x,y+.41,z)[1]-cy);
 const [bx,by]=back;
 const brass=g.createLinearGradient(bx,cy+ry,bx,cy-ry);
 brass.addColorStop(0,'#754b31');brass.addColorStop(.44,'#c8975a');brass.addColorStop(.74,'#f3cd8b');brass.addColorStop(1,'#a77a45');
 g.beginPath();g.moveTo(bx-4,by-5);g.bezierCurveTo(bx+5,by-7,cx-8,cy-ry,cx+rx*.64,cy-ry*.79);
 g.lineTo(cx+rx*.75,cy+ry*.72);g.bezierCurveTo(cx-1,cy+ry,bx+2,by+5,bx-4,by+5);g.closePath();g.fillStyle=brass;g.fill();g.strokeStyle='#f5c98b';g.lineWidth=1;g.stroke();
 line(g,[p(x-.45,y+.10,z+.8),p(x-.66,y+.22,z+.62),p(x-.59,y+.38,z+.27),p(x-.40,y+.39,z+.15)],'#b07842',3);
 g.save();g.translate(cx,cy);g.rotate(.17);
 g.beginPath();g.ellipse(0,0,rx,ry,0,0,2*Math.PI);g.fillStyle='#4a3228';g.fill();
 g.save();g.clip();g.scale(rx,ry);
 const inner=g.createRadialGradient(-.27,-.1,.08,.05,0,1);
 inner.addColorStop(0,'#3b3026');inner.addColorStop(.68,'#64503c');inner.addColorStop(1,'#ad814f');
 g.fillStyle=inner;g.fillRect(-1,-1,2,2);
 if(hand){
  const coverage={open:.17,half:.53,full:1}[hand],left=1-2*coverage;
  g.beginPath();g.moveTo(left,.92);g.bezierCurveTo(left-.25,.55,left-.27,-.15,left-.07,-.33);
  g.bezierCurveTo(left-.06,-.78,left+.13,-.91,left+.28,-.82);
  g.bezierCurveTo(left+.57,-.65,left+.71,-.37,1.13,-.38);g.lineTo(1.13,1);g.closePath();
  g.fillStyle='#efd29a';
  if(hand==='full')g.fillRect(-1,-1,2,2);else g.fill();
  g.beginPath();g.moveTo(left+.11,.66);g.quadraticCurveTo(left+.55,.16,1.09,.12);
  g.lineWidth=.07;g.strokeStyle='#a47351';g.stroke();
 }
 g.restore();g.beginPath();g.ellipse(0,0,rx,ry,0,0,2*Math.PI);g.strokeStyle='#f0c47e';g.lineWidth=2.5;g.stroke();g.restore();
}
function elevator(g,p,x,z,value){
 for(const s of [-.36,.36])line(g,[p(x+s,.12,z+.19),p(x+s,1,z+.19)],'#bcc598',1.5);
 for(const h of [.32,.55,.78])line(g,[p(x-.32,h,z+.14),p(x+.32,h,z+.14)],'#8c9b79');
 const level=.55+(pitchLevel[value]??0)*.23;
 plinth(g,p,x,level,z,.55,.42,.06,value?'#d4d5a4':'#697968','#637965','#e0e5b9');
}
function prediction(g,p,x,z,value){
 const targetY=.55;
 for(const h of [.30,.80])line(g,[p(x-.45,h,z+.15),p(x+.45,h,z+.15)],'#677e6d');
 line(g,[p(x-.55,targetY,z+.15),p(x+.55,targetY,z+.15)],'#a9dfd4',2.2);
 for(const d of [-.4,.4])line(g,[p(x+d,.22,z+.25),p(x+d,.94,z+.25)],'#8cb6a8');
 if(value){
  const [u,v]=p(x,targetY+pitchLevel[value]*.25,z+.29);
  path(g,[[u-7,v],[u,v-6],[u+7,v],[u,v+6]],'#f3ca8f','#493b2b',1.4);
 }
}
function tile(g,x,y,w,h,title,caption,color,active){
 const a=[[x+4,y],[x+w-4,y],[x+w,y+4],[x+w,y+h-5],[x+w-4,y+h],[x+4,y+h],[x,y+h-4],[x,y+4]];
 path(g,a,active?'#53543b':'#213a35',active?'#f5ce92':color,active?2:1);
 if(active)line(g,[[x+7,y+h-5],[x+w-7,y+h-5]],'#f5ce92',1.5);
 words(g,title,x+w/2,y+(caption?17:h/2),w<83?11:13,active?'#fff1d5':ink);
 if(caption)words(g,caption,x+w/2,y+34,9,color,720);
}

export function createHornScene(canvas,frame,{choose,onMode}){
 const forced=matchMedia('(forced-colors: active)');
 let g=null,state=null,layout=null,gesture=null,pending=0,mode;
 try{g=canvas.getContext('2d');}catch{/* Native fallback remains usable. */}
 function show(ok){if(ok!==mode){mode=ok;onMode(ok);}}
 function paint(){
  if(!state)return;
  canvas.dataset.targets='[]';layout=null;
  canvas.hidden=!g||forced.matches||frame.clientWidth<218;
  if(canvas.hidden){show(false);return;}
  const w=canvas.clientWidth,h=canvas.clientHeight,pixel=Math.min(2.5,globalThis.devicePixelRatio||1);
  if(w<218||h<300){canvas.hidden=true;show(false);return;}
  const sw=Math.round(w*pixel),sh=Math.round(h*pixel);
  if(canvas.width!==sw)canvas.width=sw;
  if(canvas.height!==sh)canvas.height=sh;
  g.setTransform(sw/w,0,0,sh/h,0,0);
  const p=(x,y,z)=>{const s=4.7/(4.7+z);return [w/2+(x-z*.026)*w*.206*s,h*.202+(h*.493-y*h*.255)*s];};
  hall(g,w,h,p);
  for(const s of stations){
   const z=2.3,active=state.station===s.id,c=active?'#f5ce96':s.color;
   plinth(g,p,s.x,0,z,1.18,.93,.16,active?'#71836a':'#506b5a','#324c40',c);
   if(s.id==='hand')bell(g,p,s.x,.53,z,state.draft.hand);
   else if(s.id==='finger')elevator(g,p,s.x,z,state.draft.finger);
   else prediction(g,p,s.x,z,state.draft.prediction);
  }
  const targets=[],unit=w/3;
  for(const [i,s] of stations.entries()){
   const cx=unit*(i+.5),y=h*.17+(i===1?0:19),tw=Math.min(141,unit-9),x=cx-tw/2,active=state.station===s.id;
   line(g,[[cx,y+48],p(s.x,.82,2.3)],active?'#f5cf98':'#83988a',active?1.7:.9);
   tile(g,x,y,tw,48,s.name,s.no+' · '+(short[s.id][state.draft[s.id]]||'未布置'),s.color,active);
   targets.push({id:'station-'+s.id,x,y,w:tw,h:48});
  }
  const stageTop=h-94;
  path(g,[[9,stageTop+3],[w-9,stageTop+3],[w-3,h-10],[3,h-10]],'#142824','#8b967a');
  const axis=state.station;
  words(g,'踏板写入   /   '+stations.find(s=>s.id===axis).name,w/2,stageTop+18,11,'#ddc49a');
  const opts=Object.entries(short[axis]),span=(w-20)/opts.length;
  for(const [i,[id,label]] of opts.entries()){
   const tw=Math.min(152,span-7),x=10+span*(i+.5)-tw/2,y=stageTop+29;
   tile(g,x,y,tw,47,label,null,'#829b8a',state.draft[axis]===id);
   targets.push({id:'choice-'+axis+'-'+id,x,y,w:tw,h:47});
  }
  const picks=prepareSceneHitRegions(targets,{width:w,height:h});
  if(!picks||picks.overlaps.length){canvas.hidden=true;show(false);return;}
  layout={w,h,picks};
  canvas.dataset.targets=JSON.stringify(targets);
  show(true);
 }
 function queue(){if(!pending)pending=requestAnimationFrame(()=>{pending=0;paint();});}
 if(typeof ResizeObserver==='function')new ResizeObserver(queue).observe(frame);
 function refresh(){if(pending)cancelAnimationFrame(pending);pending=0;paint();}
 addEventListener('resize',refresh);
 forced.addEventListener('change',refresh);
 function current(){
  if(!layout||canvas.hidden||forced.matches||canvas.clientWidth!==layout.w||canvas.clientHeight!==layout.h)return null;
  const r=canvas.getBoundingClientRect();
  if(Math.abs(r.width-layout.w)>.55||Math.abs(r.height-layout.h)>.55)return null;
  return r;
 }
 canvas.addEventListener('pointerdown',event=>{
  gesture=null;
  if(!event.isTrusted||event.button!==0)return;
  const rect=current();if(!rect)return;
  const id=layout.picks.pick(event.clientX-rect.left,event.clientY-rect.top);
  if(id)gesture={id,w:layout.w,h:layout.h,left:rect.left,top:rect.top,layout};
 });
 canvas.addEventListener('pointercancel',()=>{gesture=null;});
 canvas.addEventListener('click',event=>{
  const old=gesture;gesture=null;
  if(!event.isTrusted||!old)return;
  const rect=current();
  if(!rect||old.layout!==layout||Math.abs(old.left-rect.left)>.55||Math.abs(old.top-rect.top)>.55)return;
  const id=layout.picks.pick(event.clientX-rect.left,event.clientY-rect.top);
  if(id===old.id)choose(id);
 });
 return {render(next){state=next;paint();}};
}
