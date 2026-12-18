// The diagram accepts public time/voice choices and authored entries only.
// It never reads the lower reference, target composite, expected handoff, or grading.
const NS='http://www.w3.org/2000/svg',VOICES=['A','B'],PITCHES=['L','M','H'],PER=5;
const tools=['notes','cue','landing'],cap=(x,l,h)=>Math.max(l,Math.min(h,x));
const shown=t=>String(t+1);
const toolName={notes:'写两架',cue:'标起句会合',landing:'标最后会合'};
function key(voice,tick){return voice+':'+tick;}
function written(d){return new Map((d?.rows??[]).map(r=>[key(r.voice,r.tick),r.pitch]));}
const goodTick=(meta,t)=>Number.isInteger(t)&&meta.ticks.includes(t);
function makeProject(w,meta){
 const length=w-58;
 return (tick,voice)=>{
  const i=voice==='B'?1:0,unit=tick/meta.tickCount;
  return {x:35+length*unit+i*(4-1.4*unit),y:58+42*i+unit*8};
 };
}
export function projectInterlock(w,h,view){
 if(!view?.meta||w<256||h<435)return {controls:[],project:()=>null};
 const meta=view.meta,selection=view.selection??{},tool=tools.includes(view.tool)?view.tool:'notes',map=written(view.draft);
 const pageCount=Math.ceil(meta.tickCount/PER),defaultPage=goodTick(meta,selection.tick)?Math.floor(selection.tick/PER):0;
 const page=cap(Number.isInteger(view.page)?view.page:defaultPage,0,pageCount-1),ticks=meta.ticks.slice(page*PER,(page+1)*PER),project=makeProject(w,meta);
 const step=Math.min(61,(w-51)/Math.max(1,PER-1)),controls=[],sz=46,planeTop=h-310;
 const add=(a,x,y,width=sz,height=sz)=>controls.push({...a,x,y,width,height,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2});
 if(page>0)add({kind:'page',page:page-1,direction:-1},36,planeTop+21);
 if(page+1<pageCount)add({kind:'page',page:page+1,direction:1},w-36,planeTop+21);
 for(const [j,tick] of ticks.entries()){
  const x=w/2+(j-(ticks.length-1)/2)*step;
  if(tool==='notes'){
   for(const [i,voice] of VOICES.entries()){
    add({kind:'cell',voice,tick,point:project(tick,voice),pitch:map.get(key(voice,tick)),selected:selection.voice===voice&&selection.tick===tick},
     x,planeTop+82+i*55);
   }
  }else add({kind:'witness',point:tool,tick,anchor:project(tick,'B'),selected:view.draft?.witness?.[tool]===tick},x,planeTop+108);
 }
 if(tool==='notes'){
  for(const [i,pitch] of PITCHES.entries())add({kind:'pitch',pitch,selected:selection.pitch===pitch},w/2+(i-1)*64,h-59,51,46);
 }
 return {controls,project,tool,page,pageCount,ticks,planeTop};
}
function node(doc,tag,attrs,t){
 const n=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs??{}))n.setAttribute(k,String(v));
 if(t!==undefined)n.textContent=t;return n;
}
export function printedInterlockDraft(meta,draft){
 if(!meta)return {svg:null,description:[]};
 const map=written(draft),anchors=draft?.witness??{};
 const description=meta.ticks.map(t=>{
  const names=VOICES.map(v=>v+' 架 '+(map.get(key(v,t))??'未写音'));
  return '第 '+shown(t)+' 格 · '+names.join('；')+'。'+
   (anchors.cue===t?'你标的起句会合。':'')+(anchors.landing===t?'你标的最后会合。':'');
 });
 if(typeof document==='undefined')return {svg:null,description};
 const doc=document,S=doc.createElement('div');S.setAttribute('aria-hidden','true');
 for(let i=0;i<meta.ticks.length;i+=6){
  const run=meta.ticks.slice(i,i+6),svg=node(doc,'svg',{viewBox:'0 0 335 82','aria-hidden':'true','data-start-tick':i});
  S.append(svg);
  const add=(tag,a,t)=>svg.appendChild(node(doc,tag,a,t)),xx=j=>49+47*j;
  const text=(a,y,t,size=10,w='650',align='middle')=>add('text',{x:a,y,fill:'currentColor','font-family':'system-ui,sans-serif','font-size':size,
   'text-anchor':align,'font-weight':w},t);
  const divider=(x,y1,y2)=>add('line',{x1:x,y1,x2:x,y2,stroke:'currentColor','stroke-width':'.8','stroke-opacity':'.55'});
  add('rect',{x:10,y:24,width:315,height:49,rx:4,fill:'none',stroke:'currentColor','stroke-width':'.8','stroke-opacity':'.55'});
  text(23,39,'A',11,'760');text(23,61,'B',11,'760');
  for(const [j,tick] of run.entries()){
   const x=xx(j)+13,cut=xx(j)-9;divider(cut,23,71);text(x,12,shown(tick),9,'750');
   for(const [z,v] of VOICES.entries()){
    const pitch=map.get(key(v,tick)),y=37+24*z;
    if(pitch){
     add('rect',{x:x-14,y:y-9,width:28,height:17,rx:3,fill:'currentColor','fill-opacity':'.13',stroke:'currentColor','stroke-width':'1','data-pitch':pitch,'data-voice':v,'data-tick':tick});
     text(x,y+3,pitch,11,'790');
    }else text(x,y+3,'·',11,'650');
   }
   if(anchors.cue===tick||anchors.landing===tick)text(x,20,(anchors.cue===tick?'起':'')+(anchors.landing===tick?'末':''),6.7,'740');
  }
 }
 return {svg:S,description};
}

const INK='#f5ebd4',COPPER='#eac59a',FROST='#d0ded6';
function shape(ctx,v,fill,stroke,w=1){
 ctx.beginPath();v.forEach((g,i)=>i?ctx.lineTo(g.x,g.y):ctx.moveTo(g.x,g.y));ctx.closePath();
 if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}
}
function box(ctx,x,y,w,h,r,fill,edge,weight=1){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
 if(edge){ctx.strokeStyle=edge;ctx.lineWidth=weight;ctx.stroke();}
}
function line(ctx,v,col,w=1,dash=[]){
 if(!v.length)return;ctx.beginPath();v.forEach((g,i)=>i?ctx.lineTo(g.x,g.y):ctx.moveTo(g.x,g.y));
 ctx.strokeStyle=col;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function dot(ctx,p,r,c,edge,w=1){
 ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=w;ctx.stroke();}
}
function txt(ctx,t,x,y,c,sz=11,w='650',align='center'){
 ctx.fillStyle=c;ctx.font=w+' '+sz+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,x,y);
}
const cid=c=>c?(c.kind==='cell'?'c:'+c.voice+':'+c.tick:c.kind==='pitch'?'p:'+c.pitch:c.kind==='witness'?'w:'+c.point+':'+c.tick:'pg:'+c.page):null;
function upperRack(ctx,w,stage,view){
 const {project:P,ticks}=stage,{meta,draft}=view,sel=view.selection??{},time=(Number(meta.stepMs??(meta.step*1000)));
 txt(ctx,'双架草稿 · 绝对时格',13,18,INK,12.8,'760','left');txt(ctx,Math.round(time)+' ms / 格',w-14,18,FROST,10,'715','right');
 for(const v of VOICES){
  const a=P(0,v),z=P(meta.tickCount,v),shift=12;
  shape(ctx,[{x:a.x-7,y:a.y-12},{x:z.x+9,y:z.y-12},{x:z.x+11,y:z.y+shift},{x:a.x-8,y:a.y+shift}],'#536a69','#9eaa97',1);
  shape(ctx,[{x:a.x-8,y:a.y+shift},{x:z.x+11,y:z.y+shift},{x:z.x+13,y:z.y+shift+6},{x:a.x-7,y:a.y+shift+6}],'#35494d','#758980',.8);
  txt(ctx,v,16,a.y,INK,12,'820');
  for(const t of meta.ticks){
   const q=P(t,v),j=sel.tick===t&&sel.voice===v;
   line(ctx,[{x:q.x,y:q.y-9},{x:q.x,y:q.y+9}],j?COPPER:ticks.includes(t)?'#b5b3a1':'#829789',j?1.6:.8);
   if(t%4===0)txt(ctx,shown(t),q.x,q.y-17,FROST,8.7,'720');
  }
 }
 for(const r of draft?.rows??[]){
  if(!goodTick(meta,r.tick)||!VOICES.includes(r.voice))continue;
  const q=P(r.tick,r.voice),j=sel.tick===r.tick&&sel.voice===r.voice;
  const wide=meta.tickCount>16?11:12;
  box(ctx,q.x-wide/2,q.y-7,wide,14,2,j?'#f0cc9e':'#263f48',j?COPPER:'#d7c1a2',1.02);
  txt(ctx,r.pitch,q.x,q.y,j?'#243740':INK,8.6,'790');
 }
 const markers=draft?.witness??{};
 for(const [i,k] of ['cue','landing'].entries())if(goodTick(meta,markers[k])){
  const q=P(markers[k],'B'),y=q.y+15+i*10;
  line(ctx,[q,{x:q.x,y}],i?'#bccbd0':COPPER,1,[2,2]);dot(ctx,{x:q.x,y},5.4,'#304851',i?'#c4d7d8':COPPER,1.2);
  txt(ctx,i?'末':'起',q.x,y,i?'#d9eceb':INK,7.5,'750');
 }
}
function paint(ctx,w,h,view,focus){
 const s=projectInterlock(w,h,view);if(!s.tool)return;
 const sel=view.selection??{},bg=ctx.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#283f4a');bg.addColorStop(.52,'#3a5159');bg.addColorStop(1,'#273c49');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 upperRack(ctx,w,s,view);
 const top=s.planeTop;
 box(ctx,11,top-4,w-22,179,8,'#2b424d','#a69d81',1.08);
 txt(ctx,'第 '+shown(s.ticks[0])+'–'+shown(s.ticks.at(-1))+' 格',w/2,top+14,INK,12,'750');
 txt(ctx,'窗 '+(s.page+1)+' / '+s.pageCount,w/2,top+33,FROST,10,'700');
 if(s.tool==='notes'){
  txt(ctx,'A 架',13,top+54,FROST,9.6,'760','left');txt(ctx,'B 架',13,top+109,FROST,9.6,'760','left');
  const selected=s.controls.find(c=>c.kind==='cell'&&c.selected);
  if(selected){
   const q=selected.point;line(ctx,[q,{x:q.x,y:top-7},{x:selected.x,y:selected.top}], '#c8b699',1.1,[3,4]);
  }
  box(ctx,11,h-128,w-22,110,8,'#3b4c51','#a79b83',1.08);
  txt(ctx,(sel.voice??'A')+' 架 · 格 '+shown(sel.tick??0)+' · 选择音后再写入',w/2,h-109,INK,11.4,'750');
 }else{
  txt(ctx,toolName[s.tool]+' · 选一个绝对时格',w/2,top+67,INK,11.5,'750');
  txt(ctx,'这里只记录你的标记，不替任何架写音。',w/2,h-89,FROST,11,'660');
 }
 for(const c of s.controls){
  const f=cid(c)===focus,on=c.selected,b=on?'#f0c99b':'#415d63',fg=on?'#233741':INK;
  if(c.kind==='pitch'){
   const q=c.pitch==='L'?2:c.pitch==='M'?5:8;
   shape(ctx,[{x:c.left+q,y:c.top+1},{x:c.right-q,y:c.top+1},{x:c.right-2,y:c.bottom-1},{x:c.left+2,y:c.bottom-1}],
    on?'#f1cc9d':'#715e47',f?'#fff0c9':on?COPPER:'#c4aa89',f?2.55:1.2);
   line(ctx,[{x:c.left+8,y:c.bottom-7},{x:c.right-8,y:c.bottom-7}],on?'#b18e68':'#9b8565',1);
   txt(ctx,c.pitch,c.x,c.y,fg,18,'800');
  }else{
   box(ctx,c.left,c.top,c.width,c.height,6,b,f?'#fff1c9':on?COPPER:'#a9b8ad',f?2.5:1.12);
   if(c.kind==='page')txt(ctx,c.direction<0?'‹':'›',c.x,c.y-1,fg,26,'750');
   else{
    txt(ctx,'格 '+shown(c.tick),c.x,c.y-5,fg,11.8,'790');
    txt(ctx,c.kind==='witness'?(on?'已标':'候选'):(c.pitch??'未写'),c.x,c.y+11,fg,9.5,'680');
   }
  }
 }
}
export function mountInterlock(canvas,{onPick,onPreview}={}){
 const none={available:false,render(){},suspend(){},resume(){},dispose(){}};
 if(!canvas?.getContext)return none;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return none;}if(!ctx)return none;
 const d=canvas.ownerDocument,win=d.defaultView;
 let view=null,page=null,focus=null,press=null,k='',live=false,sleep=false,dead=false;
 let zone='grid',cursor=null,focusedControl=null;
 const v=()=>({...view,page});
 function size(){const r=canvas.getBoundingClientRect();return {r,w:r.width-2*canvas.clientLeft,h:r.height-2*canvas.clientTop};}
 const good=({r,w,h})=>!dead&&!sleep&&live&&!d.hidden&&!canvas.hidden&&w>=256&&h>=435&&r.top<win.innerHeight&&r.bottom>0&&r.left<win.innerWidth&&r.right>0;
 function draw(){
  if(!view)return;
  const b=size(),{w,h}=b;if(!good(b))return;
  const ratio=Math.min(2,win.devicePixelRatio||1),j=JSON.stringify([w,h,ratio,view.meta?.id,view.selection,view.tool,view.draft?.rows,view.draft?.witness,page,focus]);
  if(j===k)return;k=j;
  const W=Math.round(w*ratio),H=Math.round(h*ratio);if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
  ctx.setTransform(W/w,0,0,H/h,0,0);paint(ctx,w,h,v(),focus);
 }
 function hit(e){
  const b=size();if(!view||!good(b))return null;
  const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
  return projectInterlock(b.w,b.h,v()).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom);
 }
 const action=c=>c.kind==='cell'?{kind:'cell',voice:c.voice,tick:c.tick}:c.kind==='pitch'?{kind:'pitch',pitch:c.pitch}:
  c.kind==='witness'?{kind:'witness',point:c.point,tick:c.tick}:{kind:'page',page:c.page};
 function preview(c){
  const q=action(c),current=view?.selection??{},rack=current.voice??'A';
  if(c.kind==='cell')return {...q,text:c.voice+' 架 · 第 '+shown(c.tick)+' 格 · 回车选格，不写入'};
  if(c.kind==='pitch')return {...q,voice:rack,tick:current.tick??0,text:rack+' 架 · 第 '+shown(current.tick??0)+' 格 · 回车选 '+c.pitch+'，不写入'};
  if(c.kind==='witness')return {...q,text:toolName[c.point]+' · 第 '+shown(c.tick)+' 格 · 回车只设标记'};
  const firstTick=c.page*PER,lastTick=Math.min(view.meta.tickCount-1,firstTick+PER-1);
  return {...q,firstTick,lastTick,text:'第 '+shown(firstTick)+'–'+shown(lastTick)+' 格 · 回车只翻窗'};
 }
 function clearPreview(){
  if(focus!==null)onPreview?.({kind:'clear',text:''});
  focus=null;focusedControl=null;zone='grid';
 }
 function focusOn(c){
  if(!c)return;
  if(c.kind==='cell'||c.kind==='witness')cursor={voice:c.voice??cursor?.voice??view.selection?.voice??'A',tick:c.tick};
  focusedControl=c;focus=cid(c);
  onPreview?.(preview(c));draw();
 }
 function gridAnchor(stage){
  const want=cursor??view.selection??{},tick=stage.ticks.includes(want.tick)?want.tick:stage.ticks[0];
  return {voice:VOICES.includes(want.voice)?want.voice:'A',tick};
 }
 function focusGrid(stage,anchor=gridAnchor(stage)){
  const c=stage.controls.find(x=>x.tick===anchor.tick&&(stage.tool==='notes'?x.kind==='cell'&&x.voice===anchor.voice:x.kind==='witness'));
  if(c)focusOn(c);
 }
 const choose=(c,keyboard=false)=>{
  if(c.kind==='page'){
   page=c.page;press=null;
   if(keyboard){
    zone='grid';const b=size(),stage=projectInterlock(b.w,b.h,v());focusGrid(stage);
   }else{clearPreview();draw();}
   return;
  }
  if(!keyboard)clearPreview();
  onPick?.(action(c));if(!keyboard)draw();
 };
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
  if(c&&p?.p===e.pointerId&&cid(c)===p.id&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8)choose(c);
 };
 const keyboard=e=>{
  if(!e.isTrusted||e.altKey||e.metaKey||e.ctrlKey)return;
  const b=size();if(!view||!good(b))return;
  const stage=projectInterlock(b.w,b.h,v());
  if(!stage.controls.length)return;
  const k=e.key,axis=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  if(k==='1'){e.preventDefault();zone='grid';focusGrid(stage);return;}
  if(k==='2'&&stage.tool==='notes'){
   e.preventDefault();zone='pitch';
   const notes=stage.controls.filter(c=>c.kind==='pitch');
   focusOn(notes.find(c=>c.pitch===view.selection?.pitch)??notes[0]);return;
  }
  if(k==='3'){
   e.preventDefault();zone='page';
   const nav=stage.controls.filter(c=>c.kind==='page');
   focusOn(nav.find(c=>c.direction===1)??nav[0]);return;
  }
  if((k==='Enter'||k===' ')&&focusedControl){
   e.preventDefault();if(!e.repeat)choose(focusedControl,true);return;
  }
  if(!axis.includes(k))return;
  const horizontal=k==='ArrowLeft'||k==='ArrowRight';
  if(zone==='pitch'||zone==='page'){
   if(!horizontal)return;e.preventDefault();
   const candidates=stage.controls.filter(c=>c.kind===zone),direction=k==='ArrowLeft'?-1:1;
   if(zone==='page')focusOn(candidates.find(c=>c.direction===direction)??focusedControl??candidates[0]);
   else{
    const i=candidates.findIndex(c=>cid(c)===focus);
    focusOn(candidates[i<0?0:cap(i+direction,0,candidates.length-1)]);
   }
   return;
  }
  if(!horizontal&&stage.tool!=='notes')return;e.preventDefault();
  const anchor=gridAnchor(stage);
  if(horizontal){
   anchor.tick=cap(anchor.tick+(k==='ArrowLeft'?-1:1),0,view.meta.tickCount-1);
   page=Math.floor(anchor.tick/PER);
  }else anchor.voice=k==='ArrowUp'?'A':'B';
  focusGrid(projectInterlock(b.w,b.h,v()),anchor);
 };
 const blur=()=>{clearPreview();cursor=null;press=null;draw();};
 const ls={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,pointerleave:cancel,blur,keydown:keyboard};
 for(const [n,f] of Object.entries(ls))canvas.addEventListener(n,f);
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(entries=>{live=entries.some(e=>e.isIntersecting);if(live)draw();else press=null;}):null;
 if(io)io.observe(canvas);else live=true;
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 return {available:true,render(next){
  if(next?.meta?.id!==view?.meta?.id){page=null;clearPreview();cursor=null;press=null;}
  else if(next?.selection?.tick!==view?.selection?.tick&&goodTick(next.meta,next.selection?.tick))page=Math.floor(next.selection.tick/PER);
  if(next?.tool!==view?.tool){clearPreview();cursor=null;press=null;}
  view=next;draw();
 },suspend(){sleep=true;press=null;clearPreview();cursor=null;},resume(){if(!dead){sleep=false;draw();}},
 dispose(){dead=true;press=null;for(const [n,f] of Object.entries(ls))canvas.removeEventListener(n,f);io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}};
}
