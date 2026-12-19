const gold='#ffd696', aqua='#a8e6db', pale='#e9e7f4', ink='#23304a';
const WORD_KIND={ipa:'只预选 IPA',carry:'只预选过线方式',bridge:'只预选辅音时点'};
const rect=(x,y,w,h)=>({x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
const key=c=>c?c.kind+':'+String(c.value):null;
export function sceneLayout(w,h,{meta,index,kind,draft,pending}={}){
 if(!meta||w<245||h<450)return null;
 const left=35,right=w-22,tx=t=>left+t/meta.tickCount*(right-left);
 const lanes=meta.parts.map((p,i)=>({...p, active:i===index,y:124+i*105,atX:tx(p.at),tieX:tx(p.tie),nextX:tx(p.next),
  endX:tx(p.end),loX:tx(p.bridgeLo),hiX:tx(p.bridgeHi),bridgeX:draft.rows[i].bridge===null?null:tx(draft.rows[i].bridge)}));
 const p=lanes[index], handoff=[null,...new Set([p.at,p.tie,...Array.from({length:p.bridgeHi-p.bridgeLo+3},(_,i)=>p.bridgeLo-1+i),p.next])];
 const values=kind==='ipa'?[...meta.options,null]:kind==='carry'?[...meta.carry,null]:handoff;
 const chipW=Math.min(106,(w-23)/4),rows=Math.ceil(values.length/4);
 const picks=values.map((value,i)=>{
  const col=i%4,row=Math.floor(i/4),cols=Math.min(4,values.length-row*4);
  return {kind,value,selected:value===pending,...rect(w/2+(col-(cols-1)/2)*chipW,h-26-(rows-row-1)*51,chipW-5,44)};
 });
 return {w,h,left,right,tx,lanes,picks,targets:[...lanes.map(({y},i)=>({kind:'lane',value:i,...rect(w/2,y-35,w-34,46)})),...picks]};
}
function path(ctx,points,fill,stroke,width=1){
 ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
}
function box(ctx,x,y,w,h,fill,stroke=null,r=8){
 ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
 ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=1;ctx.strokeStyle=stroke;ctx.stroke();}
}
function text(ctx,t,x,y,size=12,color=pale,center=false,max=Infinity,weight=660){
 ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.fillStyle=color;ctx.textAlign=center?'center':'left';ctx.textBaseline='middle';
 if(Number.isFinite(max))ctx.fillText(t,x,y,max);else ctx.fillText(t,x,y);
}
const caption=(c)=>c.value===null?'清除':c.kind==='ipa'?'['+c.value+']':c.kind==='carry'?
 c.value==='continue'?'续住':'再起音':'格 '+c.value;
function paint(ctx,layout,view,focus){
 const {w,h,tx,lanes,picks}=layout;
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#414a63');bg.addColorStop(.40,'#293b58');bg.addColorStop(1,'#1a233d');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const wash=ctx.createRadialGradient(w*.55,82,5,w*.55,105,w*.7);
 wash.addColorStop(0,'#cfba9439');wash.addColorStop(1,'#c8b9bc00');ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
 path(ctx,[[w*.38,53],[w*.62,53],[w-8,h-116],[8,h-116]],'#7cb5bd25','#a5c3c45e');
 for(const depth of [.22,.43,.68,.87]){
  const y=53+(h-169)*depth,edge=w*.38*(1-depth)+8*depth;
  path(ctx,[[edge,y],[w-edge,y]],null,'#cdd4ce68');
 }
 for(const j of [.15,.36,.63,.83]){
  const a=w*(.38+.24*j),b=8+(w-16)*j;path(ctx,[[a,53],[b,h-116]],null,'#b3c0ca4e');
 }
 text(ctx,'两条词义 · 同一原谱时钟',w/2,27,14,gold,true,w-22,750);
 for(const [i,l] of lanes.entries()){
  const accent=i===0?gold:aqua,y=l.y,d=view.draft.rows[i];
  box(ctx,15,y-56,w-30,79,l.active?'#243650e5':'#273249c2',l.active?accent:'#8da0b3');
  text(ctx,l.word,26,y-37,16,accent,false,w*.45,760);text(ctx,l.gloss,Math.max(83,w*.30),y-37,11,pale,false,w*.25);
  const score=d.ipa?'['+d.ipa+']':'未写 IPA';
  text(ctx,score,w*.66,y-37,12,accent,true,w*.23);
  text(ctx,d.carry==='continue'?'续住':d.carry==='restart'?'再起音':'未写跨线',w*.83,y-37,10,pale,true,w*.26);
  path(ctx,[[tx(0),y],[tx(view.meta.tickCount),y]],null,'#a9bec7aa',1.2);
  for(let t=0;t<=view.meta.tickCount;t+=4){
   path(ctx,[[tx(t),y-4],[tx(t),y+9]],null,'#bbc4d280');
   text(ctx,String(t),tx(t),y+16,9,pale,true,19,600);
  }
  box(ctx,l.loX-2,y-12,Math.max(7,l.hiX-l.loX+4),23,'#c3eece36','#bde1cf',4);
  function prism(a,b,col){
   path(ctx,[[a,y-4],[b,y-4],[b+4,y-9],[a+4,y-9]],col,'#e2e4cb99');
   path(ctx,[[a,y-4],[b,y-4],[b,y+2],[a,y+2]],col,'#18283a');
  }
  prism(l.atX,l.nextX,accent);prism(l.nextX,l.endX,'#afb9cc');
  path(ctx,[[l.tieX,y-14],[l.tieX,y+9]],null,'#fff0d3',1.7);
  if(d.carry==='restart')path(ctx,[[l.tieX,y-20],[l.tieX-4,y-12],[l.tieX+4,y-12]],'#ff9391',null);
  if(l.bridgeX!==null)path(ctx,[[l.bridgeX,y-19],[l.bridgeX+4,y-15],[l.bridgeX,y-11],[l.bridgeX-4,y-15]],'#fff0b6','#192132',1.1);
  if(l.active&&view.kind==='bridge'&&view.pending!==null){
   const x=tx(view.pending);path(ctx,[[x,y-13],[x,y+9]],null,'#faf3dd91',2);
  }
 }
 const first=picks[0];
 text(ctx,WORD_KIND[view.kind]+' · 写入前不改谱',w/2,first.top-16,12,pale,true,w-20);
 for(const c of picks){
  box(ctx,c.left,c.top,c.w,c.h,c.selected?'#e8c988':'#49637b',key(c)===focus?'#fff6d3':'#a7becb',7);
  text(ctx,caption(c),c.x,c.y,12,c.selected?ink:pale,true,c.w-8);
 }
}
export function mountScene(canvas,{onPick,onPreview}){
 const off={available:false,render(){},suspend(){},resume(){}};
 let ctx;try{ctx=canvas.getContext('2d');}catch{return off;}if(!ctx)return off;
 let v,pressed,focus=null,away=false,tag='';
 const w=()=>canvas.clientWidth,h=()=>canvas.clientHeight,win=canvas.ownerDocument.defaultView;
 const visible=()=>{const r=canvas.getBoundingClientRect();return !away&&!canvas.hidden&&r.bottom>0&&r.top<win.innerHeight&&!document.hidden;};
 const scene=()=>visible()?sceneLayout(w(),h(),v):null;
 const draw=()=>{
  const l=scene();if(!l)return;
  const sig=JSON.stringify([l.w,l.h,v,key(focus),win.devicePixelRatio]);if(tag===sig)return;tag=sig;
  const scale=Math.min(2,win.devicePixelRatio||1),pw=Math.round(l.w*scale),ph=Math.round(l.h*scale);
  if(canvas.width!==pw)canvas.width=pw;if(canvas.height!==ph)canvas.height=ph;
  ctx.setTransform(pw/l.w,0,0,ph/l.h,0,0);paint(ctx,l,v,key(focus));
 };
 function locate(e){
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left-canvas.clientLeft,y=e.clientY-r.top-canvas.clientTop;
  return scene()?.targets.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom);
 }
 function preview(c){if(key(c)===key(focus))return;focus=c??null;onPreview?.(c?c.kind==='lane'?v.meta.parts[c.value].word:caption(c):'');draw();}
 canvas.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.isPrimary&&e.button===0){const c=locate(e);pressed=c?{id:e.pointerId,key:key(c),x:e.clientX,y:e.clientY}:null;}});
 canvas.addEventListener('pointermove',e=>{if(!e.isTrusted)return;if(pressed&&Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y)>8)pressed=null;if(!pressed&&e.pointerType==='mouse')preview(locate(e));});
 canvas.addEventListener('pointerup',e=>{if(!e.isTrusted)return;const p=pressed,c=locate(e);pressed=null;
  if(c&&p?.id===e.pointerId&&p.key===key(c)&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8)onPick(c);
 });
 canvas.addEventListener('pointercancel',()=>{pressed=null;});
 canvas.addEventListener('pointerleave',()=>{pressed=null;preview(null);});
 canvas.addEventListener('blur',()=>{pressed=null;preview(null);});
 canvas.addEventListener('keydown',e=>{
  if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  const l=scene();if(!l)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault();let i=l.targets.findIndex(c=>key(c)===key(focus));if(i<0)i=1;
   preview(l.targets[Math.max(0,Math.min(l.targets.length-1,i+(e.key==='ArrowRight'?1:-1)))]);
  }else if((e.key==='Enter'||e.key===' ')&&focus){e.preventDefault();onPick(focus);}
 });
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(draw):null;
 io?.observe(canvas);const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;ro?.observe(canvas);
 if(!io)win.addEventListener('scroll',draw,{passive:true});
 if(!ro)win.addEventListener('resize',draw,{passive:true});
 return{available:true,render(view){if(v?.index!==view.index||v?.kind!==view.kind)preview(null);v=view;draw();},
  suspend(){away=true;pressed=null;preview(null);},resume(){away=false;draw();}};
}
