// Original note clock and authored word-boundary chips, not hidden lexical
// classes, reference offsets, scores, or playback positions.
const NS='http://www.w3.org/2000/svg',LET='CDEFGAB';
const LIST=['a','b'];
const DEC=[['link','连诵'],['no-link','不连诵']];
const finite=Number.isFinite;
const name=l=>String(l??'a').toUpperCase();
const lab=(meta,l)=>meta.lanes.find(q=>q.id===l)?.text??'';
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
function node(doc,tag,a={},t){
 const q=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(a))q.setAttribute(k,String(v));if(t!==undefined)q.textContent=t;return q;
}
function pitchOf(n,base,top){
 const m=/^([A-G])([♯♭#b]?)(-?\d+)$/.exec(n??'');
 return m?{y:top+32-(Number(m[3])*7+LET.indexOf(m[1])-base)*4,acc:m[2]}:{y:top+16,acc:''};
}
export function printedFrenchBoundary(meta,lane='a'){
 if(!meta)return {svg:null,description:[]};
 const heading={before:'词轨 '+name(lane)+' · ',phrase:lab(meta,lane),after:'。两条轨道使用相同的固定音符与时点。'};
 const description=[
  heading.before+heading.phrase+heading.after,
  ...['nucleus','piano'].flatMap((s,i)=>(meta[s]??[]).map(n=>(i?'钢琴':'音核')+' '+n.note+' · '+n.startMs+'–'+n.endMs+' ms，持续 '+(n.endMs-n.startMs)+' ms。'))
 ];
 if(typeof document==='undefined')return {svg:null,description,heading};
 const doc=document,root=node(doc,'svg',{viewBox:'0 0 350 183','aria-hidden':'true'}),x=t=>55+278*t/meta.durationMs;
 const a=(tag,v,t)=>root.appendChild(node(doc,tag,v,t));
 const L=(x1,y1,x2,y2,w=1)=>a('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':w});
 const P=(d,w=1.55)=>a('path',{d,fill:'none',stroke:'currentColor','stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round'});
 const C=(cx,cy,r)=>a('circle',{cx,cy,r,fill:'currentColor'});
 const T=(xx,y,t,s=10,w='670',extra={})=>a('text',{x:xx,y,fill:'currentColor','font-family':'system-ui,sans-serif','font-size':s,'font-weight':w,...extra},t);
 T(14,17,name(lane)+' · '+lab(meta,lane),13,'790');
 for(const [i,set] of ['nucleus','piano'].entries()){
  const top=i?107:42,base=i?18:30;
  T(15,top-9,i?'钢琴':'音核',9.7,'760');
  for(let j=0;j<5;j++)L(15,top+j*8,333,top+j*8,.91);
  L(15,top,15,top+32,1);L(333,top,333,top+32,1.2);
  if(i){P('M17 '+(top+28)+' q16-8 16-19 q0-8-8-5 q-5 0-5 6 q0 4 4 4',1.9);C(23,top+11,2.2);C(39,top+9,1.65);C(39,top+16,1.65);}
  else P('M30 '+(top+40)+' c8 3 10-9 6-22 l-6-20 c-3-8-1-14 4-18 c7 7 2 17-6 23 c-13 10-8 22 1 21 c10-1 12-13 4-16 c-5-1-9 4-7 8',1.55);
  for(const n of meta[set]){
   const {acc,y}=pitchOf(n.note,base,top),xx=x(n.startMs)+4;
   for(let o=top-8;o>=y;o-=8)L(xx-7,o,xx+7,o,.9);
   for(let o=top+40;o<=y;o+=8)L(xx-7,o,xx+7,o,.9);
   if(acc==='♭'||acc==='b'){const d=xx-9;P('M'+d+' '+(y-8)+' v13 q8-4 5.5-7 q-1-3-5.5 0',1.25);}
   if(acc==='♯'||acc==='#'){const z=xx-9;L(z-1,y-6,z-1,y+6,1.17);L(z+2,y-7,z+2,y+5,1.17);L(z-4,y-1,z+5,y-3,1.4);L(z-4,y+3,z+5,y+1,1.4);}
   a('ellipse',{cx:xx,cy:y,rx:4.8,ry:3.45,fill:'none',stroke:'currentColor','stroke-width':1.7,
    'data-stem':set,'data-midi':n.midi,'data-start-ms':n.startMs,'data-end-ms':n.endMs});
   a('rect',{x:x(n.startMs),y:top+39,width:x(n.endMs)-x(n.startMs),height:5.5,rx:2,
    fill:'currentColor','data-stem-time':set});
  }
 }
 L(x(0),161,x(meta.durationMs),161);
 for(const t of [0,meta.durationMs/2,meta.durationMs]){
  L(x(t),158,x(t),164);T(x(t),175,t.toFixed(0)+(t===meta.durationMs?' ms':''),9.4,'700',{'text-anchor':t===meta.durationMs?'end':'middle'});
 }
 return {svg:root,description,heading};
}
export function projectFrenchBoundaryControls(w,h,view){
 if(!view?.meta||w<244||h<446)return {controls:[],project:()=>null};
 const {meta}=view,lane=view.lane==='b'?'b':'a',x0=44,x1=w-21,{railStartMs,railEndMs}=meta.window;
 const split=h*.384,gap=45,dock=h-111;
 const project=(t,id='a')=>{
  const k=id==='b'?1:0,p=(t-railStartMs)/(railEndMs-railStartMs);
  return {x:x0+k*3+(x1-x0-k*4)*p,y:split+k*gap+14*p};
 };
 const target=[],stage=(v,x,y,width=46,height=46)=>target.push({...v,x,y,width,height,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2});
 const laneW=Math.min(178,w*.415),dW=Math.min(154,w*.38);
 for(const [i,id] of LIST.entries()){
  stage({kind:'lane',lane:id,label:lab(meta,id),selected:lane===id},w*(i===0?.252:.748),35,laneW,46);
 }
 for(const [i,[decision,label]] of DEC.entries()){
  stage({kind:'decision',decision,label,lane,selected:view.selection?.decision===decision},w*.50+(i===0?-dW*.53:dW*.53),h-185,dW,46);
 }
 for(const [i,startMs] of meta.detents.entries()){
  const row=Math.floor(i/4),col=i%4,step=Math.min(64,(w-45)/4.20);
  stage({kind:'place',startMs,lane,point:project(startMs,lane),selected:view.selection?.decision==='link'&&view.selection?.startMs===startMs},w/2+(col-1.5)*step,dock+row*50);
 }
 return {controls:target,project,lane,dock,split};
}

const CREAM='#f7e9d1',WARM='#f1c897',COOL='#bedad3',STONE='#a8b9ad';
function shape(ctx,points,fill,edge,w=1){
 ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
 if(fill){ctx.fillStyle=fill;ctx.fill();}if(edge){ctx.strokeStyle=edge;ctx.lineWidth=w;ctx.stroke();}
}
function box(ctx,x,y,w,h,r,fill,edge,weight=1){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=weight;ctx.stroke();}
}
function stroke(ctx,items,c,w=1,dash=[]){
 if(items.length<2)return;ctx.beginPath();items.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
 ctx.strokeStyle=c;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function txt(ctx,t,x,y,c,size=11,weight='650',align='center'){
 ctx.fillStyle=c;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,x,y);
}
const cid=c=>c?(c.kind==='lane'?'l:'+c.lane:c.kind==='decision'?'d:'+c.decision:'p:'+c.startMs):null;
function ribbon(ctx,a,b,h,fill,edge,dash=[]){
 const graph=[{x:a.x,y:a.y-h},{x:b.x,y:b.y-h},{x:b.x,y:b.y},{x:a.x,y:a.y}];
 shape(ctx,graph,fill,edge,1.1);
 if(dash.length)stroke(ctx,[...graph,graph[0]],edge,1.8,dash);
}
function paint(ctx,w,h,view,focus){
 const g=projectFrenchBoundaryControls(w,h,view);if(!g.lane)return;
 const {meta,draft}=view,P=g.project,W=meta.window;
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#223743');bg.addColorStop(.57,'#415760');bg.addColorStop(1,'#2a404e');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const x=t=>35+(w-55)*t/meta.durationMs;
 txt(ctx,'固定原谱 · 同一时钟',16,74,CREAM,12,'760','left');
 for(const [j,s] of ['nucleus','piano'].entries()){
  const yy=95+j*21;txt(ctx,j?'琴':'核',15,yy,COOL,9,'770');
  stroke(ctx,[{x:x(0),y:yy},{x:x(meta.durationMs),y:yy}],'#7c9b9c',1.2);
  for(const e of meta[s]){
   const a={x:x(e.startMs),y:yy},b={x:x(e.endMs),y:yy};ribbon(ctx,a,b,8,j?'#b8cfc3':'#dec293','#6c7b72');
   if(b.x-a.x>27)txt(ctx,e.note,(a.x+b.x)/2,yy-4.5,'#263943',8,'790');
  }
 }
 txt(ctx,'0 ms',35,133,COOL,8.5,'660','left');txt(ctx,meta.durationMs+' ms',w-18,133,COOL,8.5,'660','right');
 const outer=[P(W.railStartMs,'a'),P(W.railEndMs,'a'),P(W.railEndMs,'b'),P(W.railStartMs,'b')];
 shape(ctx,outer.map((z,i)=>({x:z.x+(i<2?0:3)+(i===0||i===3?-10:8),y:z.y+(i<2?-26:16)})),'#425d67','#9aaea4',1.1);
 txt(ctx,'词界放大 · 180 ms',16,155,CREAM,11.3,'750','left');
 for(const id of LIST){
  const a=P(W.railStartMs,id),b=P(W.railEndMs,id),from=P(W.fromMs,id),to=P(W.toMs,id);
  const k=id===g.lane,d=draft?.rows?.[id];
  txt(ctx,name(id),18,a.y-3,k?WARM:COOL,11.5,'800');
  ribbon(ctx,a,b,8,'#314854','#a6b4a8');
  ribbon(ctx,a,from,8,'#b6c1ab','#dadeb9');ribbon(ctx,to,b,8,'#b6c1ab','#dadeb9');
  for(const q of [from,to])stroke(ctx,[{x:q.x,y:q.y-15},{x:q.x,y:q.y+7}],'#f1d6a8',1.12);
  if(id==='a'){
   txt(ctx,String(W.fromMs),from.x,from.y+12,CREAM,9.4,'750');
   txt(ctx,String(W.toMs),to.x,to.y+12,CREAM,9.4,'750');
  }
  if(d?.decision==='link'&&finite(d.startMs)){
   const q=P(d.startMs,id),r=P(d.startMs+meta.markerMs,id);
   ribbon(ctx,{x:q.x,y:q.y-11},{x:r.x,y:r.y-11},14,'#d8b083','#f8d8a9');
   txt(ctx,'60 ms',(q.x+r.x)/2,(q.y+r.y)/2-18,'#26343a',9.1,'810');
  }else if(d?.decision==='no-link'){
   txt(ctx,'保持分开',(from.x+to.x)/2,(from.y+to.y)/2-14,CREAM,9.5,'750');
  }
 }
 const S=view.selection??{},authored=draft?.rows?.[g.lane];
 if(S.decision==='link'&&finite(S.startMs)&&!(authored?.decision==='link'&&S.startMs===authored.startMs)){
  const a=P(S.startMs,g.lane),b=P(S.startMs+meta.markerMs,g.lane);
  ribbon(ctx,{x:a.x,y:a.y-10},{x:b.x,y:b.y-10},13,'#e4d2a02e','#fae3b2',[3,3]);
 }
 const current=g.controls.find(c=>c.kind==='place'&&(c.selected||cid(c)===focus));
 if(current){
  const a=current.point;
  stroke(ctx,[a,{x:a.x,y:g.dock-44},{x:current.x,y:current.top}], '#cdbea2',1.15,[3,4]);
 }
 box(ctx,11,g.dock-44,w-22,123,8,'#2b424e','#9c9b84',1.1);
 txt(ctx,name(g.lane)+' 轨 · 标记起点（ms）',w/2,g.dock-33,CREAM,11.2,'760');
 for(const c of g.controls){
  const f=focus===cid(c),chosen=c.selected,col=chosen?'#f0cb9c':'#405b64',fg=chosen?'#283b42':CREAM;
  box(ctx,c.left,c.top,c.width,c.height,6,col,f?'#fff0cd':chosen?WARM:STONE,f?2.7:1.13);
  if(c.kind==='lane'){
   txt(ctx,name(c.lane)+' 轨',c.x,c.y-7,fg,10.5,'770');txt(ctx,c.label,c.x,c.y+10,fg,13,'760');
  }else if(c.kind==='decision')txt(ctx,c.label,c.x,c.y,fg,13,'770');
  else{txt(ctx,String(c.startMs),c.x,c.y-4,fg,13,'790');txt(ctx,'ms',c.x,c.y+12,fg,9,'670');}
 }
}
export function mountFrenchBoundary(canvas,{onPick,onPreview}={}){
 const none={available:false,render(){},suspend(){},resume(){},dispose(){}};
 if(!canvas?.getContext)return none;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return none;}if(!ctx)return none;
 const d=canvas.ownerDocument,win=d.defaultView;
 let view=null,focused=null,zone='place',press=null,signature='',live=false,away=false,dead=false;
 function dims(){const r=canvas.getBoundingClientRect();return {r,w:r.width-2*canvas.clientLeft,h:r.height-2*canvas.clientTop};}
 const good=({r,w,h})=>!dead&&!away&&live&&!d.hidden&&!canvas.hidden&&w>=244&&h>=446&&r.top<win.innerHeight&&r.bottom>0&&r.left<win.innerWidth&&r.right>0;
 const action=c=>c.kind==='lane'?{kind:'lane',lane:c.lane}:c.kind==='decision'?{kind:'decision',decision:c.decision}:{kind:'place',startMs:c.startMs};
 function draw(){
  if(!view)return;
  const b=dims(),{w,h}=b;if(!good(b))return;
  const r=Math.min(2,win.devicePixelRatio||1),s=JSON.stringify([w,h,r,view.meta?.id,view.lane,view.selection,view.draft?.rows,cid(focused)]);
  if(signature===s)return;signature=s;
  const W=Math.round(w*r),H=Math.round(h*r);if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
  ctx.setTransform(W/w,0,0,H/h,0,0);paint(ctx,w,h,view,cid(focused));
 }
 function hit(e){
  const b=dims();if(!view||!good(b))return null;
  const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
  return projectFrenchBoundaryControls(b.w,b.h,view).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom);
 }
 function preview(c){
  if(!c)return;
  focused=c;const p=action(c),id=c.lane??view.lane;
  const before=name(id)+' · ',phrase=lab(view.meta,id),after=c.kind==='lane'?' · 回车选择词轨':
   c.kind==='decision'?' · '+c.label+'（回车只选择）':' · '+c.startMs+'–'+(c.startMs+view.meta.markerMs)+' ms（回车只选起点）';
  onPreview?.({...p,text:before+phrase+after,notice:{before,phrase,after}});draw();
 }
 function clearPreview(){
  if(focused)onPreview?.({kind:'clear',text:''});
  focused=null;zone='place';
 }
 const down=e=>{
  if(!e.isTrusted)return;
  if(e.button!==0||!e.isPrimary){press=null;return;}
  const c=hit(e);press=c?{id:cid(c),p:e.pointerId,x:e.clientX,y:e.clientY}:null;
 };
 const move=e=>{if(press?.p===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)press=null;};
 const cancel=()=>{press=null;};
 const up=e=>{
  if(!e.isTrusted)return;
  const c=hit(e),p=press;press=null;
  if(c&&p?.p===e.pointerId&&cid(c)===p.id&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8){
   clearPreview();onPick?.(action(c));draw();
  }
 };
 const keyboard=e=>{
  if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey)return;
  const b=dims();if(!view||!good(b))return;
  const g=projectFrenchBoundaryControls(b.w,b.h,view),k=e.key;
  if(k==='1'||k==='2'||k==='3'||k==='ArrowUp'||k==='ArrowDown'){
   e.preventDefault();zone=k==='1'?'place':k==='2'?'decision':'lane';
   const group=g.controls.filter(c=>c.kind===zone);
   preview(k==='ArrowUp'?group[0]:k==='ArrowDown'?group.at(-1):group.find(c=>c.selected)??group[0]);return;
  }
  if(k==='ArrowLeft'||k==='ArrowRight'){
   e.preventDefault();const group=g.controls.filter(c=>c.kind===zone),i=group.findIndex(c=>cid(c)===cid(focused));
   preview(group[clip((i<0?Math.max(0,group.findIndex(c=>c.selected)):i)+(k==='ArrowLeft'?-1:1),0,group.length-1)]);return;
  }
  if(focused&&(k==='Enter'||k===' ')){e.preventDefault();if(!e.repeat)onPick?.(action(focused));}
 };
 const blur=()=>{clearPreview();press=null;draw();};
 const ls={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,pointerleave:cancel,keydown:keyboard,blur};
 for(const [n,f] of Object.entries(ls))canvas.addEventListener(n,f);
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(e=>{live=e.some(x=>x.isIntersecting);if(live)draw();else press=null;}):null;
 if(io)io.observe(canvas);else live=true;
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 return {available:true,render(next){if(next?.meta?.id!==view?.meta?.id||next?.lane!==view?.lane){clearPreview();press=null;}view=next;draw();},
  suspend(){away=true;press=null;clearPreview();},resume(){if(!dead){away=false;draw();}},
  dispose(){dead=true;press=null;for(const [n,f] of Object.entries(ls))canvas.removeEventListener(n,f);io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}
 };
}
