// One unchanged printed score and an authored piano draft. X is a printed tick,
// NOT a measured performance time. This renderer never consumes either take.
const NS='http://www.w3.org/2000/svg',DIATONIC='CDEFGAB';
const PANELS=['return','carry','close'];
const SHORT={return:'随唱接入',carry:'钢琴领入',close:'合收尾音'};
const EDGE={start:'起音',end:'收键',pitch:'和声音'};
const OFFSET=n=>Number.isFinite(n)?(n>=0?'+':'')+n+' ms':'未选毫秒';
const KEYS=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const note=n=>Number.isInteger(n)?KEYS[n%12]+(Math.floor(n/12)-1):'未选';
const clip=(x,a,b)=>Math.min(b,Math.max(a,x));
const point=(x,y)=>({x,y});
const anchorShort=a=>a?.kind==='grid'?'格 '+a.tick:(a?.id?.split(':')[0]??'').toUpperCase()+' '+(a?.kind==='on'?'起':'收');
function el(doc,tag,attrs={},text){
 const n=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!=null)n.textContent=text;return n;
}
function staffIndex(n){
 const m=/^([A-G])([♯♭#b]?)(-?\d+)$/.exec(n??'');
 return m?{v:7*Number(m[3])+DIATONIC.indexOf(m[1]),sign:m[2]}:{v:34,sign:''};
}
export function printedCollaborativePiano(meta){
 const description=meta?[
  meta.key+' · '+meta.meter+'/4，'+meta.barCount+' 个小节。以下全部是零起算的原谱八分格，非某一演示时点。',
  ...meta.score.map(n=>n.id.toUpperCase()+' · '+n.note+' · 第 '+n.at+' 格起、到 '+n.end+' 格止。')
 ]:[];
 if(typeof document==='undefined'||!meta)return {svg:null,description};
 const doc=document,staff=el(doc,'svg',{viewBox:'0 0 364 132','aria-hidden':'true'});
 const put=(t,a,s)=>staff.append(el(doc,t,a,s));
 const line=(x1,y1,x2,y2,w=1)=>put('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':w});
 const text=(x,y,s,size=10,extra={})=>put('text',{x,y,fill:'currentColor','font-size':size,'font-weight':720,'font-family':'system-ui,sans-serif',...extra},s);
 const x=t=>51+298*t/meta.tickCount;
 text(12,18,meta.key+' · '+meta.meter+'/4　固定原谱',11);
 for(let i=0;i<5;i++)line(11,33+8*i,350,33+8*i,.93);
 put('path',{d:'M22 78 c9 5 13-6 9-17 l-5-17 c-4-8-4-17 3-20 c6 6 1 16-6 21 c-16 11-6 22 5 20 c7-2 7-14 0-14 c-6 0-8 6-6 9',fill:'none',stroke:'currentColor','stroke-width':1.45,'stroke-linecap':'round'});
 for(let t=0;t<=meta.tickCount;t+=meta.meter*2){const u=x(t);line(u,33,u,65,t===meta.tickCount?1.5:.92);line(u,95,u,100);text(u,116,String(t),9,{'text-anchor':'middle'});}
 line(x(0),98,x(meta.tickCount),98,.92);
 text(12,116,'原谱格',9);
 for(const n of meta.score){
  const p=staffIndex(n.note),y=65-4*(p.v-30),u=x(n.at)+5;
  for(let z=25;z>=y;z-=8)line(u-6,z,u+6,z,.85);
  for(let z=73;z<=y;z+=8)line(u-6,z,u+6,z,.85);
  if(p.sign)text(u-12,y+2,p.sign,10);
  put('ellipse',{cx:u,cy:y,rx:4.75,ry:3.2,fill:'none',stroke:'currentColor','stroke-width':1.6,
   'data-id':n.id,'data-midi':n.midi,'data-at':n.at,'data-end':n.end});
  put('rect',{x:x(n.at),y:84,width:x(n.end)-x(n.at),height:5.8,rx:1.7,fill:'currentColor',
   'data-id':n.id,'data-length':n.end-n.at});
  if(x(n.end)-x(n.at)>20)text((x(n.at)+x(n.end))/2,79,n.id.toUpperCase(),7.8,{'text-anchor':'middle'});
 }
 return {svg:staff,description};
}
const CHUNK=4,order={grid:0,on:1,off:2};
const sorted=meta=>[...meta.anchors].sort((a,b)=>a.tick-b.tick||(order[a.kind]??3)-(order[b.kind]??3)||a.id.localeCompare(b.id));
export function projectCollaborativePiano(w,h,v,page=0){
 if(!v?.meta||w<244||h<462)return {controls:[],pages:0,page:0};
 const {meta,selection={}}=v,panel=PANELS.includes(selection.panel)?selection.panel:'return';
 const edge=selection.edge==='end'&&panel==='return'?'start':selection.edge??'start';
 const x=(tick,depth=0)=>35+depth*6+(w-64-depth*8)*tick/meta.tickCount;
 const sounding=tick=>point(x(tick),h*.362+tick/meta.tickCount*11);
 const piano=tick=>point(x(tick,1),h*.535+tick/meta.tickCount*13);
 const anchors=sorted(meta),pages=Math.max(1,Math.ceil(anchors.length/CHUNK)),pageId=clip(page,0,pages-1);
 const y=h-100,targets=[];
 function hit(data,cx,cy,width=46,height=46){
  targets.push({...data,x:cx,y:cy,w:width,h:height,left:cx-width/2,right:cx+width/2,top:cy-height/2,bottom:cy+height/2});
 }
 const u=Math.min(183,w*.295),pos=i=>w*.5+(i-1)*u*1.1;
 PANELS.forEach((p,i)=>hit({kind:'panel',panel:p,selected:panel===p},pos(i),35,u));
 ['start','end','pitch'].forEach((k,i)=>{
  if(k==='end'&&panel==='return')return;
  hit({kind:'edge',edge:k,selected:edge===k},pos(i),88,u);
 });
 if(edge==='pitch'){
  const width=Math.min(w*.41,159);
  for(const i of [0,1])hit({kind:'pitch-slot',pitchSlot:i,selected:selection.pitchSlot===i},w*(i===0?.26:.74),y+18,width,62);
 }else{
  const step=Math.min(78,(w-32)/4.10);
  anchors.slice(pageId*CHUNK,pageId*CHUNK+CHUNK).forEach((a,i)=>
   hit({kind:'anchor',anchor:a.id,tick:a.tick,source:a.kind,label:a.label,display:anchorShort(a),point:piano(a.tick),selected:selection.anchor===a.id},w/2+(i-1.5)*step,y));
  const pageW=Math.min(124,w*.29);
  if(pageId>0)hit({kind:'page',page:pageId-1,dir:-1},w*.215,y+50,pageW);
  if(pageId+1<pages)hit({kind:'page',page:pageId+1,dir:1},w*.785,y+50,pageW);
 }
 return {controls:targets,pages,page:pageId,anchors,panel,edge,sounding,piano,tray:y};
}
const TOP='#f6e8d4',FOG='#c6ddd4',WOOD='#bd906c',EDGEGOLD='#ebc796';
function poly(ctx,pts,fill='',border='',w=1){
 ctx.beginPath();pts.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
 if(fill){ctx.fillStyle=fill;ctx.fill();}if(border){ctx.strokeStyle=border;ctx.lineWidth=w;ctx.stroke();}
}
function path(ctx,pts,stroke,width=1,dash=[]){
 ctx.beginPath();pts.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function round(ctx,x,y,w,h,r,fill,stroke,weight=1){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke();}
}
function label(ctx,s,x,y,c=TOP,px=11,wt=690,align='center',max){
 ctx.fillStyle=c;ctx.font=wt+' '+px+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';
 if(Number.isFinite(max))ctx.fillText(s,x,y,max);else ctx.fillText(s,x,y);
}
const side=(p,dy,dx=0)=>point(p.x+dx,p.y+dy);
const key=c=>c?.kind==='panel'?'p:'+c.panel:c?.kind==='edge'?'e:'+c.edge:c?.kind==='anchor'?'a:'+c.anchor:c?.kind==='pitch-slot'?'s:'+c.pitchSlot:c?.kind==='page'?'g:'+c.dir:null;
function slab(ctx,a,b,top,face,drop=9,depth=5){
 poly(ctx,[a,b,side(b,drop),side(a,drop)],face,'#738783');
 poly(ctx,[a,b,side(b,-depth,4),side(a,-depth,4)],top,'#9aa9a0');
 poly(ctx,[b,side(b,-depth,4),side(b,drop,4),side(b,drop)],'#30464c','#89978d');
}
function leaf(ctx,a,b,c,lower,dx=0){
 poly(ctx,[side(a,-12,dx),side(b,-12,dx),side(b,-4,dx),side(a,-4,dx)],c,'#c9b588',1);
 poly(ctx,[side(a,-4,dx),side(b,-4,dx),side(b,1,dx),side(a,1,dx)],lower,'#756b55',.78);
}
function paint(ctx,w,h,v,page,focus){
 const g=projectCollaborativePiano(w,h,v,page);if(!g.pages)return;
 const {meta,selection:s={},draft}=v,N=meta.tickCount;
 const current=draft?.panels?.[g.panel]??{},frame=meta.panels.find(p=>p.id===g.panel);
 const bg=ctx.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#213642');bg.addColorStop(.51,'#395864');bg.addColorStop(1,'#283e4b');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const lip=h*.269,foot=h*.669;
 const halo=ctx.createRadialGradient(w*.51,lip+30,2,w*.51,lip+30,w*.72);
 halo.addColorStop(0,'#a8c4ae4a');halo.addColorStop(1,'#33546300');
 poly(ctx,[point(32,lip),point(w-32,lip),point(w-8,foot),point(8,foot)],halo,'#789695');
 const ground=ctx.createLinearGradient(0,lip,0,foot);
 ground.addColorStop(0,'#273b470c');ground.addColorStop(1,'#2439449c');
 poly(ctx,[point(32,lip),point(w-32,lip),point(w-8,foot),point(8,foot)],ground);
 for(let i=0;i<=6;i++){
  path(ctx,[point(34+(w-68)*i/6,lip+1),point(10+(w-20)*i/6,foot-1)],'#73969a58',.85);
 }
 for(const k of [.33,.61,1])path(ctx,[point(32-24*k,lip+(foot-lip)*k),point(w-32+24*k,lip+(foot-lip)*k)],'#a0b2a453',.86);
 const a=g.sounding(0),b=g.sounding(N),d=g.piano(0),e=g.piano(N);
 for(const z of [a,b,d,e]){
  const q=side(z,58,z.x<w/2?-8:8);
  poly(ctx,[side(z,3,-3),side(z,3,2),side(q,0,4),q],'#9e835a','#5a786e',.85);
  path(ctx,[side(q,0,-7),side(q,0,10)],'#1e323e',4.3);
 }
 label(ctx,'原谱歌唱线',22,a.y-27,FOG,10.8,760,'left');
 label(ctx,'原谱格 ≠ 演示秒数',w-20,a.y-27,FOG,9.2,670,'right');
 slab(ctx,a,b,'#5f7a79','#344d55',10,5);
 for(const n of meta.score){
  const l=g.sounding(n.at),r=g.sounding(n.end);
  leaf(ctx,l,r,'#d5e0c8','#6f8880');
  if(r.x-l.x>16)label(ctx,n.note,(l.x+r.x)/2,(l.y+r.y)/2-8,'#203c44',8.5,790);
 }
 for(let t=0;t<=N;t+=meta.meter*2){
  const q=g.sounding(t);
  path(ctx,[side(q,-14),side(q,13)],'#d1ddd0',.9);
  label(ctx,String(t),q.x,q.y+20,FOG,9,730);
 }
 label(ctx,'自写钢琴 · '+(frame?.bassNote??note(frame?.bass))+' 固定低音',19,d.y-27,TOP,11,770,'left');
 slab(ctx,d,e,'#77918b','#41535a',11,8);
 // Tiny ivory teeth describe the object's surface only, not playable keys.
 for(let i=0;i<=16;i++){
  const u=g.piano(i*N/16);path(ctx,[side(u,2),side(u,8)],'#eadabd9e',1);
 }
 const A=g.anchors.find(x=>x.id===current.start?.anchor),B=g.anchors.find(x=>x.id===current.end?.anchor);
 if(A&&B&&A.tick!==B.tick){
  const l=g.piano(A.tick),r=g.piano(B.tick);
  leaf(ctx,l,r,'#edc694','#a87959');
 }
 const fence=(anchor,value,dy,what)=>{
  if(!anchor)return;
  const p=g.piano(anchor.tick);
  path(ctx,[side(p,-17),side(p,14)],EDGEGOLD,2.15);
  round(ctx,p.x-3,p.y-20,6,6,2,EDGEGOLD,'');
  const remaining=Math.max(30,Math.min(118,w*.43));
  const call=clip(p.x,remaining*.52+10,w-remaining*.52-10),y=(g.piano(0).y+g.piano(N).y)/2+dy;
  path(ctx,[side(p,14),point(p.x,y-7),point(call,y-7)],'#d0ad81',.86,[2,2]);
  label(ctx,what+' '+anchorShort(anchor)+' '+OFFSET(value),call,y,TOP,9.2,760,'center',remaining);
 };
 fence(A,current.start?.offsetMs,27,'起');
 fence(B,current.end?.offsetMs,43,'收');
 const footText=g.panel==='return'?'起点后固定 '+(frame?.gateMs??'')+' ms，长度不占原谱格':''+
  (A&&B?'连带只连接自写锚点，不表示演示实际持续':'空白表示尚未写入起音或收键');
 label(ctx,footText,w/2,h*.685,FOG,9.3,650,'center',w-28);
 const selection=g.controls.find(c=>c.kind==='anchor'&&(key(c)===focus||c.selected));
 if(selection){
  const p=selection.point,lower=g.tray-27;
  path(ctx,[side(p,9),point(p.x,lower-1),point(selection.x,lower)],EDGEGOLD,1.17,[3,4]);
 }
 round(ctx,10,g.tray-43,w-20,119,9,'#2d4654','#849f9d',1.2);
 const head=g.edge==='pitch'?'选择和声音槽 · 音高在上方填写':
  SHORT[g.panel]+' · '+EDGE[g.edge]+'的原谱锚点';
 label(ctx,head,w/2,g.tray-33,TOP,11.2,770,'center',w-32);
 if(g.edge!=='pitch')label(ctx,(g.page+1)+' / '+g.pages,w/2,g.tray+50,FOG,10.2,730);
 for(const c of g.controls){
  const f=key(c)===focus,hot=c.selected,fill=hot?'#f0c89d':c.kind==='pitch-slot'?'#c7d9cd':c.kind==='panel'?'#45616b':'#3b5562',ink=hot||c.kind==='pitch-slot'?'#263b43':TOP;
  if(c.kind==='pitch-slot'||c.kind==='panel')round(ctx,c.left,c.top+4,c.w,c.h,6,'#213744','#738d90');
  round(ctx,c.left,c.top,c.w,c.h,6,fill,f?'#fff0cf':hot?EDGEGOLD:'#abc0b9',f?2.9:1.1);
  if(c.kind==='panel')label(ctx,SHORT[c.panel],c.x,c.y,ink,12.1,760,'center',c.w-7);
  else if(c.kind==='edge')label(ctx,EDGE[c.edge],c.x,c.y,ink,12.1,740);
  else if(c.kind==='page')label(ctx,c.dir===-1?'← 上一页':'下一页 →',c.x,c.y,ink,11.5,700);
  else if(c.kind==='pitch-slot'){
   label(ctx,'上方音 '+(c.pitchSlot+1),c.x,c.y-8,ink,11,760);
   label(ctx,note(current.pitches?.[c.pitchSlot]),c.x,c.y+12,ink,14,800);
  }else{
   label(ctx,c.display,c.x,c.y-5,ink,12,770,'center',c.w-6);
   label(ctx,'原谱 '+c.tick,c.x,c.y+12,ink,8.7,650);
  }
 }
}
const pick=c=>{
 if(c.kind==='panel')return {kind:c.kind,panel:c.panel};
 if(c.kind==='edge')return {kind:c.kind,edge:c.edge};
 if(c.kind==='anchor')return {kind:c.kind,anchor:c.anchor};
 if(c.kind==='pitch-slot')return {kind:c.kind,pitchSlot:c.pitchSlot};
 return {kind:'page',page:c.page};
};
export function mountCollaborativePiano(canvas,{onPick,onPreview}={}){
 const unavailable={available:false,render(){},suspend(){},resume(){},dispose(){}};
 if(!canvas?.getContext)return unavailable;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return unavailable;}if(!ctx)return unavailable;
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let v=null,page=0,focus=null,group=3,press=null,last='',intersecting=false,suspended=false,dead=false;
 const size=()=>{
  const r=canvas.getBoundingClientRect();
  return {r,w:canvas.clientWidth,h:canvas.clientHeight};
 };
 const ready=({r,w,h})=>!!v?.meta&&!dead&&!suspended&&!doc.hidden&&!canvas.hidden&&intersecting&&w>=244&&h>=462&&
  r.top<win.innerHeight&&r.bottom>0&&r.left<win.innerWidth&&r.right>0;
 const project=({w,h})=>projectCollaborativePiano(w,h,v,page);
 function draw(){
  const b=size(),{w,h}=b;if(!ready(b))return;
  const dpr=Math.min(2,win.devicePixelRatio||1),s=v.selection??{};
  // Explicitly omit take, reference evidence, grade, audio clocks and authored
  // reference programs. A/B is only a transport choice, not a paint mode.
  const sig=JSON.stringify([w,h,dpr,v.meta.id,page,s.panel,s.edge,s.anchor,s.offsetMs,s.pitchSlot,s.midi,v.draft?.panels,key(focus)]);
  if(sig===last)return;last=sig;
  const W=Math.round(w*dpr),H=Math.round(h*dpr);if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
  ctx.setTransform(W/w,0,0,H/h,0,0);paint(ctx,w,h,v,page,key(focus));
 }
 function hit(e){
  const b=size();if(!ready(b))return null;
  const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
  // Use the current browser rect: ordinary scroll can move the stage without
  // a resize. A fresh hit uses the exact geometry last painted for this view.
  return project(b).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom);
 }
 function preview(c){
  if(!c)return;
  focus=c;
  const s=v.selection??{},p=c.panel??s.panel??'return',prefix=SHORT[p]+' · ';
  const text=c.kind==='anchor'?prefix+EDGE[s.edge??'start']+' · '+c.label+' · '+OFFSET(s.offsetMs)+'（回车只选锚点）':
   c.kind==='edge'?prefix+EDGE[c.edge]+'（回车只选编辑位置）':
   c.kind==='pitch-slot'?prefix+'和声音 '+(c.pitchSlot+1)+' · '+note(v.draft?.panels?.[p]?.pitches?.[c.pitchSlot])+'（回车只选音槽）':
   c.kind==='panel'?prefix+'回车选择任务':'第 '+(c.page+1)+' 页原谱锚点';
  onPreview?.({...pick(c),text});draw();
 }
 function clear(emit=true){
  const f=focus;focus=null;group=3;
  if(emit&&f)onPreview?.({kind:'clear',text:''});
 }
 function pageBy(q,fromEnd=false){
  const b=size();if(!ready(b))return;
  const g=project(b),p=clip(q,0,g.pages-1);
  if(p===page)return;
  page=p;group=3;
  const row=project(b).controls.filter(c=>c.kind==='anchor');
  preview(fromEnd?row.at(-1):row[0]);draw();
 }
 function choose(c){
  if(c.kind==='page'){pageBy(c.page,c.dir===-1);return;}
  clear();onPick?.(pick(c));draw();
 }
 const down=e=>{
  if(!e.isTrusted)return;
  if(e.button!==0||!e.isPrimary){press=null;return;}
  const c=hit(e);press=c?{k:key(c),id:e.pointerId,x:e.clientX,y:e.clientY}:null;
 };
 const cancel=()=>{press=null;};
 const move=e=>{if(press?.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)cancel();};
 const up=e=>{
  if(!e.isTrusted)return;
  const c=hit(e),before=press;cancel();
  if(c&&before?.id===e.pointerId&&before.k===key(c)&&Math.hypot(e.clientX-before.x,e.clientY-before.y)<=8)choose(c);
 };
 const blur=()=>{clear();cancel();draw();};
 const downKey=e=>{
  if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey)return;
  const b=size();if(!ready(b))return;const g=project(b),k=e.key;
  const local=()=>{
   const kinds=group===1?['panel']:group===2?['edge']:['anchor','pitch-slot'];
   return project(b).controls.filter(x=>kinds.includes(x.kind));
  };
  if(k==='1'||k==='2'||k==='3'){
   e.preventDefault();group=Number(k);
   const list=local();preview(list.find(c=>c.selected)??list[0]);return;
  }
  if(g.edge!=='pitch'&&(k==='PageUp'||k==='PageDown')){
   e.preventDefault();pageBy(g.page+(k==='PageUp'?-1:1),k==='PageUp');return;
  }
  if(k==='ArrowLeft'||k==='ArrowRight'){
   e.preventDefault();const direction=k==='ArrowLeft'?-1:1,list=local();
   const chosen=list.find(c=>key(c)===key(focus))??list.find(c=>c.selected)??list[0];if(!chosen)return;
   if(chosen.kind==='anchor'){
    const index=g.anchors.findIndex(a=>a.id===chosen.anchor),at=clip(index+direction,0,g.anchors.length-1);
    page=Math.floor(at/CHUNK);preview(project(b).controls.find(c=>c.anchor===g.anchors[at].id));
   }else preview(list[clip(list.indexOf(chosen)+direction,0,list.length-1)]);
   return;
  }
  if(focus&&(k==='Enter'||k===' ')){e.preventDefault();if(!e.repeat)choose(focus);}
 };
 const ls={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,pointerleave:cancel,keydown:downKey,blur};
 for(const [n,f] of Object.entries(ls))canvas.addEventListener(n,f);
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(entries=>{
  intersecting=entries.some(e=>e.isIntersecting);
  if(intersecting)draw();else cancel();
 }):null;
 if(io)io.observe(canvas);else intersecting=true;
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 return {available:true,
  render(next){
   const choice=next?.selection,old=v?.selection;
   if(next?.meta?.id!==v?.meta?.id){page=0;clear();cancel();}
   else if(choice?.panel!==old?.panel||choice?.edge!==old?.edge){clear();cancel();}
   if(choice?.anchor&&next?.meta&&(choice.anchor!==old?.anchor||choice.panel!==old?.panel||choice.edge!==old?.edge)){
    const index=sorted(next.meta).findIndex(a=>a.id===choice.anchor);
    if(index>=0)page=Math.floor(index/CHUNK);
   }
   v=next;draw();
  },
  suspend(){suspended=true;cancel();clear();},
  resume(){if(!dead){suspended=false;draw();}},
  dispose(){dead=true;cancel();for(const [n,f] of Object.entries(ls))canvas.removeEventListener(n,f);io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}
 };
}
