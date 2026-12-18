// Only the authored centers and public candidate lists enter the chambers.
// The apparatus never receives a reference spectrum, playback clock, or grade.
const K=['f1','f2'],SIZE=5,NS='http://www.w3.org/2000/svg',LET='CDEFGAB';
const finite=Number.isFinite;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const format=n=>String(Number(n.toFixed(2)));
function bandOf(meta,id){return meta?.bands?.find(b=>b.id===id);}
function validValues(b){return (b?.values??[]).filter(finite);}
function indexPage(b,hz){return Math.max(0,Math.floor(validValues(b).indexOf(hz)/SIZE));}
export function projectResonanceControls(w,h,view){
 if(!view?.meta||w<256||h<453)return {controls:[],chambers:[]};
 const chambers=[],controls=[],each=(h-26)/2,side=37,axisX=w/2,sz=46,step=Math.min(56,(w-51)/4);
 const add=(data,x,y,width=sz,height=sz)=>controls.push({...data,x,y,width,height,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2});
 for(const [i,id] of K.entries()){
  const band=bandOf(view.meta,id),list=validValues(band);if(!list.length)continue;
  const base=18+i*each,pageCount=Math.ceil(list.length/SIZE),defaultPage=indexPage(band,view.draft?.[id]);
  const page=clamp(Number.isInteger(view.pages?.[id])?view.pages[id]:defaultPage,0,pageCount-1),ys=base+79;
  const x0=48,x1=w-29,
   hzX=hz=>x0+(x1-x0)*(hz-band.lo)/(band.hi-band.lo),
   marker=finite(view.draft?.[id])&&list.includes(view.draft[id])?{x:hzX(view.draft[id]),y:ys}:null;
  const activeAxis=view.draft?.axis===id,axisY=base+26;
  chambers.push({id,band,list,page,pageCount,base,ys,x0,x1,marker,hzX,activeAxis});
  add({kind:'axis',axis:id,selected:activeAxis},axisX,axisY,104,46);
  const chunk=list.slice(page*SIZE,(page+1)*SIZE);
  for(const [j,hz] of chunk.entries()){
   add({kind:'band',band:id,hz,point:{x:hzX(hz),y:ys},selected:marker&&view.draft[id]===hz},
    w/2+(j-(chunk.length-1)/2)*step,base+133);
  }
  if(page>0)add({kind:'page',band:id,page:page-1,dir:-1},side,base+184);
  if(page+1<pageCount)add({kind:'page',band:id,page:page+1,dir:1},w-side,base+184);
 }
 return {controls,chambers};
}
function svg(doc,t,a={},x){
 const n=doc.createElementNS(NS,t);
 for(const [k,v] of Object.entries(a))n.setAttribute(k,String(v));if(x!==undefined)n.textContent=x;return n;
}
function readPitch(name){
 const m=/^([CDEFGAB])([♭♯#b]?)(-?\d+)$/.exec(name??'');
 return m?{y:70-(Number(m[3])*7+LET.indexOf(m[1])-18)*4,acc:m[2]==='#'?'♯':m[2]==='b'?'♭':m[2]}:{y:54,acc:''};
}
export function printedResonancePhrase(meta){
 const description=(meta?.notes??[]).map(n=>n.note+' · '+format(n.start)+' 到 '+format(n.end)+' 秒（保持 '+format(n.end-n.start)+' 秒）。');
 if(typeof document==='undefined'||!meta)return {svg:null,description};
 const doc=document,root=svg(doc,'svg',{viewBox:'0 0 340 136','aria-hidden':'true'}),x=t=>52+(316-52)*t/meta.seconds;
 const add=(tag,a,t)=>root.appendChild(svg(doc,tag,a,t));
 const L=(x1,y1,x2,y2,w=1)=>add('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':w});
 const P=(d,w=1.6)=>add('path',{d,fill:'none',stroke:'currentColor','stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round'});
 const T=(a,b,t,s=10,w='650')=>add('text',{x:a,y:b,fill:'currentColor','font-family':'system-ui,sans-serif','font-size':s,'font-weight':w},t);
 const C=(cx,cy,r)=>add('circle',{cx,cy,r,fill:'currentColor'});
 T(17,16,'实音 · 相同起止',11,'800');
 for(let i=0;i<5;i++)L(16,38+i*8,325,38+i*8,.9);
 P('M19 65 q17-6 17-16 q0-9-10-7 q-6 1-6 7 q0 3 4 4',2.05);C(24,50,2.15);C(43,46,1.7);C(43,54,1.7);
 L(16,38,16,70,1.15);L(325,38,325,70,1.4);
 L(x(0),108,x(meta.seconds),108,1);
 for(const t of [0,meta.seconds*.5,meta.seconds]){
  const q=x(t);L(q,106,q,112);
  T(t===meta.seconds?q-24:q-3,125,format(t)+(t===meta.seconds?' s':''),9.6,'700');
 }
 for(const n of meta.notes){
  const q=readPitch(n.note),xx=x(n.start)+3,yy=q.y;
  for(let i=30;i>=yy;i-=8)L(xx-7,i,xx+7,i);
  for(let i=78;i<=yy;i+=8)L(xx-7,i,xx+7,i);
  if(q.acc==='♭'){const a=xx-9;P('M'+a+' '+(yy-9)+' v15 q8-4 6-7 q-1-4-6 0',1.45);}
  if(q.acc==='♯'){const a=xx-9;L(a-1,yy-7,a-1,yy+7,1.25);L(a+2,yy-8,a+2,yy+6,1.25);L(a-4,yy-1,a+5,yy-3,1.4);L(a-4,yy+4,a+5,yy+2,1.4);}
  add('ellipse',{cx:xx,cy:yy,rx:5,ry:3.8,fill:'none',stroke:'currentColor','stroke-width':1.85,'data-midi':n.midi,'data-start':n.start,'data-end':n.end});
  T(xx-7,91,n.note,10.2,'760');
  add('rect',{x:x(n.start),y:98,width:x(n.end)-x(n.start),height:6,rx:2,fill:'currentColor','data-phrase-span':n.id});
 }
 return {svg:root,description};
}
function p(ctx,poly,color,edge,w=1){
 ctx.beginPath();poly.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.closePath();
 if(color){ctx.fillStyle=color;ctx.fill();}if(edge){ctx.lineWidth=w;ctx.strokeStyle=edge;ctx.stroke();}
}
function box(ctx,x,y,w,h,r,color,edge,weight=1){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=color;ctx.fill();if(edge){ctx.lineWidth=weight;ctx.strokeStyle=edge;ctx.stroke();}
}
function line(ctx,pts,c,w=1,dash=[]){
 if(!pts.length)return;ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));
 ctx.lineWidth=w;ctx.strokeStyle=c;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function disk(ctx,a,r,c,e,w=1){
 ctx.beginPath();ctx.arc(a.x,a.y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();if(e){ctx.strokeStyle=e;ctx.lineWidth=w;ctx.stroke();}
}
function txt(ctx,t,x,y,c,s=11,weight='660',align='center'){
 ctx.fillStyle=c;ctx.font=weight+' '+s+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,x,y);
}
const TINT={f1:'#b8dad2',f2:'#e6c49b'},WARM='#f4d6a6',CREAM='#f5edda',SOFT='#ceded5';
const idOf=c=>c?c.kind==='axis'?'a:'+c.axis:c.kind==='band'?'b:'+c.band+':'+c.hz:'p:'+c.band+':'+c.page:null;
function drawChamber(ctx,w,ch){
 const {id,band,x0,x1,ys,base,hzX,marker}=ch,metal=TINT[id];
 const q0={x:x0-11,y:ys-16},q1={x:x1+3,y:ys-16},q2={x:x1+8,y:ys+12},q3={x:x0-8,y:ys+12};
 p(ctx,[q3,q2,{x:q2.x+3,y:q2.y+7},{x:q3.x+3,y:q3.y+7}],'#283c47','#8a9790');
 const finish=ctx.createLinearGradient(0,ys-16,0,ys+15);finish.addColorStop(0,'#758a88');finish.addColorStop(.53,'#4e6870');finish.addColorStop(1,'#607574');
 p(ctx,[q0,q1,q2,q3],finish,'#a0aba1',1);
 for(let i=1;i<15;i++){
  const px=x0+(x1-x0)*i/15;
  line(ctx,[{x:px,y:ys-15},{x:px+4,y:ys+11}],'#92a098',i%3===0?1:.5);
 }
 line(ctx,[{x:x0-8,y:ys},{x:x1+7,y:ys}],'#253d47',5.6);
 line(ctx,[{x:x0,y:ys},{x:x1,y:ys}],metal,1.75);
 line(ctx,[{x:17,y:ys+7},{x:x0-11,y:ys+7}],'#a6babc',1.75);
 disk(ctx,{x:20,y:ys+6},4.2,'#28404b','#d7d9c4',1.2);
 const t=[band.lo,band.hi];
 for(const [i,n] of t.entries()){
  const x=hzX(n);line(ctx,[{x,y:ys+3},{x,y:ys+13}],metal,1);
  txt(ctx,String(n)+(i?' Hz':''),x,ys+22,CREAM,9.6,'730');
 }
 if(marker){
  const m={x:marker.x,y:marker.y-5};
  box(ctx,m.x-5,m.y-11,10,21,3,'#eaca9f','#f8e2b2',1.1);
  line(ctx,[{x:m.x,y:m.y-13},{x:m.x,y:m.y+10}],'#53524b',1.1);
  disk(ctx,marker,3.4,'#2b4650',WARM,1.4);
 }
 txt(ctx,id==='f1'?'低带':'高带',13,base+26,metal,11,'770','left');
 if(marker)txt(ctx,bandOfDisplay(ch,marker),w-13,base+26,CREAM,10.4,'720','right');
}
function bandOfDisplay(ch,p){return String(Math.round(ch.band.lo+(p.x-ch.x0)*(ch.band.hi-ch.band.lo)/(ch.x1-ch.x0)))+' Hz';}
function paint(ctx,w,h,view,focus){
 const g=projectResonanceControls(w,h,view);
 const bg=ctx.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#263d49');bg.addColorStop(.55,'#354e5d');bg.addColorStop(1,'#233845');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const [a,b]=g.chambers;
 if(a&&b){
  const stem=[{x:17,y:a.ys-18},{x:17,y:b.ys+17}];
  line(ctx,stem,'#253740',7);
  line(ctx,stem,'#a1b6b5',2.05);
  // Constant periodic motif: independent of edition, notes, timbre target, and playback.
  for(let i=0;i<4;i++){
   const y=a.ys+29+i*33;
   box(ctx,12,y,10,12,3,'#4e6870','#a5b8b3',.8);
  }
 }
 for(const c of g.chambers){
  drawChamber(ctx,w,c);
  txt(ctx,'第 '+(c.page+1)+' / '+c.pageCount+' 组 · 可选中心',w/2,c.base+184,SOFT,10.2,'700');
 }
 for(const c of g.controls.filter(c=>c.kind==='band')){
  const t=c.point, yy=c.top-3;
  line(ctx,[t,{x:t.x,y:yy-4},{x:c.x,y:c.top}],c.selected?'#e6cb9c':'#a5bab0',c.selected?1.4:.85,c.selected?[]:[3,4]);
 }
 for(const c of g.controls){
  const f=idOf(c)===focus,on=c.selected;
  box(ctx,c.left,c.top,c.width,c.height,6,on?'#f0cea5':c.kind==='axis'?'#304f5a':'#435e66',
   f?'#fff0ca':on?WARM:'#a5b4a9',f?2.6:1.14);
  const color=on?'#263b42':CREAM;
  if(c.kind==='band'){
   txt(ctx,String(c.hz),c.x,c.y-2,color,12,'790');
   txt(ctx,'Hz',c.x,c.y+13,color,9,'720');
  }else if(c.kind==='axis')txt(ctx,(on?'已声明 ':'声明 ')+c.axis.toUpperCase(),c.x,c.y,color,12,'775');
  else txt(ctx,c.dir<0?'‹':'›',c.x,c.y-1,color,25,'750');
 }
}
export function mountResonanceBridge(canvas,{onPick,onPreview}={}){
 const unavailable={available:false,render(){},suspend(){},resume(){},dispose(){}};
 if(!canvas?.getContext)return unavailable;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return unavailable;}if(!ctx)return unavailable;
 const d=canvas.ownerDocument,win=d.defaultView;
 let view=null,pages={},focus=null,press=null,k='',visible=false,sleep=false,dead=false;
 function dims(){const r=canvas.getBoundingClientRect();return {r,w:r.width-2*canvas.clientLeft,h:r.height-2*canvas.clientTop};}
 const good=({r,w,h})=>!dead&&!sleep&&visible&&!d.hidden&&!canvas.hidden&&w>=256&&h>=453&&r.top<win.innerHeight&&r.bottom>0&&r.left<win.innerWidth&&r.right>0;
 const v=()=>({...view,pages});
 function draw(){
  if(!view)return;
  const b=dims(),{w,h}=b;if(!good(b))return;
  const ratio=Math.min(2,win.devicePixelRatio||1),j=JSON.stringify([w,h,ratio,view.meta?.id,view.draft?.f1,view.draft?.f2,view.draft?.axis,pages,focus]);
  if(j===k)return;k=j;
  const W=Math.round(w*ratio),H=Math.round(h*ratio);if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
  ctx.setTransform(W/w,0,0,H/h,0,0);paint(ctx,w,h,v(),focus);
 }
 function hit(e){
  const b=dims();if(!view||!good(b))return null;
  const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
  return projectResonanceControls(b.w,b.h,v()).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom);
 }
 const action=c=>c.kind==='axis'?{kind:'axis',axis:c.axis}:c.kind==='band'?{kind:'band',band:c.band,hz:c.hz}:{kind:'page',band:c.band,page:c.page};
 function select(c){
  if(c.kind==='page'){pages={...pages,[c.band]:c.page};press=null;focus=null;draw();return;}
  onPick?.(action(c));
 }
 const down=e=>{
  if(!e.isTrusted)return;
  if(e.button!==0||!e.isPrimary){press=null;return;}
  const c=hit(e);press=c?{id:idOf(c),x:e.clientX,y:e.clientY,p:e.pointerId}:null;
 };
 const move=e=>{if(press?.p===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)press=null;};
 const clear=()=>{press=null;};
 const up=e=>{
  if(!e.isTrusted)return;const c=hit(e),p=press;press=null;
  if(c&&p?.p===e.pointerId&&idOf(c)===p.id&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8)select(c);
 };
 const keyboard=e=>{
  if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey)return;
  const b=dims();if(!view||!good(b))return;
  const cs=projectResonanceControls(b.w,b.h,v()).controls;if(!cs.length)return;
  const j=cs.findIndex(c=>idOf(c)===focus);
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();const m=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1;
   const c=cs[j<0?(m<0?cs.length-1:0):(j+m+cs.length)%cs.length];focus=idOf(c);onPreview?.(action(c));draw();
  }else if(j>=0&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(!e.repeat)select(cs[j]);}
 };
 const blur=()=>{focus=null;press=null;draw();};
 const listeners={pointerdown:down,pointermove:move,pointerup:up,pointercancel:clear,pointerleave:clear,keydown:keyboard,blur};
 for(const [n,f] of Object.entries(listeners))canvas.addEventListener(n,f);
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(e=>{visible=e.some(q=>q.isIntersecting);if(visible)draw();else press=null;}):null;
 if(io)io.observe(canvas);else visible=true;
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 return {available:true,render(next){
  if(next?.meta?.id!==view?.meta?.id){pages={};focus=null;press=null;}
  else for(const id of K)if(next?.draft?.[id]!==view?.draft?.[id])pages={...pages,[id]:indexPage(bandOf(next.meta,id),next.draft[id])};
  view=next;draw();
 },suspend(){sleep=true;press=null;},resume(){if(!dead){sleep=false;draw();}},
  dispose(){dead=true;press=null;for(const [n,f] of Object.entries(listeners))canvas.removeEventListener(n,f);io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}
 };
}
