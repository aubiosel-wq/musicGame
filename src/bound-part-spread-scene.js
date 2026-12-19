const colors=['#f3deb2','#debc9c'];
function hit(kind,value,x,y,w=44,h=44,label=''){
 return {kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2,label};
}
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function projectBoundPartSpread(w,h,study,view={}){
 const tool=view.tool??'layout',edge=view.edge??0,focus=study.edges[edge],cx=w/2;
 const ledgerY=Math.max(245,h-159),paperTop=Math.max(98,h*.175),paperBottom=Math.min(ledgerY-26,paperTop+145);
 const paper={left:Math.max(18,w*.10),right:Math.min(w-18,w*.90),top:paperTop,bottom:paperBottom,cx};
 const xL=(paper.left+cx)/2,xR=(paper.right+cx)/2,mid=(paperTop+paperBottom)/2;
 const layoutChoices=tool==='layout'?[hit('layout',2,xL,mid,Math.min(93,cx*.67),56,'左起'),hit('layout',1,xR,mid,Math.min(93,cx*.67),56,'右起')]:[];
 const edges=tool==='layout'?[]:[hit('edge',0,cx-45,ledgerY-8,80,44,'第一道页边'),hit('edge',1,cx+45,ledgerY-8,80,44,'第二道页边')];
 const cap=Math.max(2,Math.min(6,Math.floor((w-23)/51)));
 const ticks=study.tickSlots.map(x=>x.tick),pages=tool==='turn'?Math.max(1,Math.ceil(ticks.length/cap)):1;
 const boundaryIndex=ticks.indexOf(focus?.boundaryTick);
 const page=clamp(Number.isInteger(view.page)?view.page:Math.floor(Math.max(0,boundaryIndex-2)/cap),0,pages-1);
 const now=ticks.slice(page*cap,page*cap+cap),width=Math.min(62,Math.floor((w-24-(cap-1)*7)/cap));
 const options=tool==='turn'?now.map((t,i)=>hit('turn',t,cx+(i-(now.length-1)/2)*(Math.max(44,width)+7),h-79,Math.max(44,width),44,'刻 '+t)):
  tool==='decision'?[hit('decision','flip',cx-60,h-79,102,44,'实际翻页'),hit('decision','facing',cx+60,h-79,102,44,'只换读对页')]:
   [hit('layout',2,cx-60,h-79,102,44,'页码 2 左起'),hit('layout',1,cx+60,h-79,102,44,'页码 1 右起')];
 const nav=pages>1?[hit('page',-1,cx-74,h-28,60,44,'上一段'),hit('page',1,cx+74,h-28,60,44,'下一段')]:[];
 return {w,h,cx,paper,ledgerY,cap,pages,page,edges,layoutChoices,options,nav,targets:[...layoutChoices,...edges,...options,...nav]};
}
export function hitBoundPartSpread(p,x,y){return p.targets.find(t=>t.left<=x&&x<=t.right&&t.top<=y&&y<=t.bottom)??null;}
function poly(ctx,points,fill,stroke,width=1){
 ctx.beginPath();for(let i=0;i<points.length;i++)(i?ctx.lineTo:ctx.moveTo).call(ctx,points[i][0],points[i][1]);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
}
function text(ctx,s,x,y,fill='#f6e8cb',font=13,max=Infinity){
 ctx.fillStyle=fill;ctx.font='600 '+font+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s,x,y,max);
}
function rect(ctx,x,y,w,h,fill,stroke){
 ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-1,h-1);}
}
function paperProjection(ctx,p,y,visible,layout,meta){
 const {left:l,right:r,cx,top:t,bottom:b}=p,book=[[[l,t+13],[cx,t],[cx,b],[l-8,b+8]],[[cx,t],[r,t+13],[r+8,b+8],[cx,b]]];
 poly(ctx,[[l-13,t+7],[cx,t-7],[r+13,t+7],[r+21,b+20],[cx,b+13],[l-21,b+20]],'#272936','#8d7b79');
 const dash=(l,r,y)=>poly(ctx,[[l,y],[r,y]],null,'#9b715b',.65);
 for(const [side,coords] of book.entries()){
  const leaf=visible[side],left=side===0,x=left?(l+cx)/2:(cx+r)/2;
  poly(ctx,coords,leaf?colors[side]:'#514858',leaf?'#ba9577':'#847285');
  const lift=y.turning&&(y.current===leaf);
  if(lift){
   const a=left?l+9:r-9,k=left?l+36:r-36;
   poly(ctx,[[cx,t],[k,t-21],[a,b-27],[cx,b]],'#f2cca0','#ffdc9d',2);
  }
  if(!leaf){text(ctx,layout?'空面':left?'可选左起':'可选右起',x,(t+b)/2,'#e6d4ba',13);continue;}
  const sheet=meta.pages[leaf-1],beats=meta.source.part.filter(e=>e.startTick>=meta.source.measures[sheet.firstMeasure-1].startTick&&e.startTick<meta.source.measures[sheet.lastMeasure-1].endTick),span=Math.max(32,(r-l)/2-21);
  for(let s=0;s<5;s++)dash(x-span/2,x+span/2,t+49+s*6);
  for(const [i,n] of beats.slice(0,8).entries()){
   const mx=x-span/2+(i+1)*span/9,my=t+64-(n.midi-64)*.7;ctx.beginPath();ctx.ellipse(mx,my,2.8,1.9,-.2,0,Math.PI*2);ctx.fillStyle='#604750';ctx.fill();
  }
  text(ctx,'第 '+leaf+' 张 / 页 '+(layout+leaf-1),x,b-21,'#402e3a',12,span+6);
  if(leaf===y.current)poly(ctx,[[x-30,b-10],[x+30,b-10]],null,'#934e3f',3);
 }
 poly(ctx,[[cx,t-3],[cx,b+2]],null,'#4e3d43',2.5);
}
export function drawBoundPartSpread(ctx,proj,meta,view){
 const {w,h,cx,ledgerY,paper}=proj;
 const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#373248');bg.addColorStop(.52,'#222f44');bg.addColorStop(1,'#181c2a');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const gleam=ctx.createRadialGradient(cx,paper.top+72,4,cx,paper.top+86,w*.61);gleam.addColorStop(0,'#e7b67e53');gleam.addColorStop(1,'#ab765300');ctx.fillStyle=gleam;ctx.fillRect(0,0,w,h);
 for(let i=-6;i<=6;i++)poly(ctx,[[cx+9*i,paper.bottom-22],[cx+i*w*.13,ledgerY+23]],null,'#a48b752a');
 for(let i=0;i<5;i++){const y=paper.bottom-11+i*15;poly(ctx,[[0,y],[w,y]],null,'#abb2bc24');}
 rect(ctx,cx-4,paper.bottom,8,Math.max(17,ledgerY-paper.bottom-16),'#ad8e74');
 poly(ctx,[[cx,paper.bottom+13],[cx-44,ledgerY+8]],null,'#ab9077',3);poly(ctx,[[cx,paper.bottom+13],[cx+45,ledgerY+8]],null,'#ab9077',3);
 const pending=view.tool==='layout'&&Number.isInteger(view.pending)?view.pending:null;
 const layout=pending??view.layout??null,visible=pending?view.pendingVisible:view.visible;
 paperProjection(ctx,paper,view,visible??[null,null],layout,meta);
 text(ctx,'B O U N D    S T A N D',cx,30,'#e0bd89',12);
 text(ctx,view.turning?'实体纸页正在转动':pending?'预览装订 · 尚未写入':view.layout?'当前打开的固定谱面':'请选择起始侧',cx,54,'#f8e3c0',13,w-15);
 rect(ctx,8,ledgerY+24,w-16,h-ledgerY-30,'#253245','#686f84');
 for(const t of [...proj.edges,...proj.options,...proj.nav]){
  const selected=t.kind==='edge'?view.edge===t.value:t.kind===view.tool&&view.pending===t.value;
  const focused=view.focus?.kind===t.kind&&view.focus?.value===t.value;
  rect(ctx,t.left,t.top,t.w,t.h,selected?'#f3d2a0':t.kind==='edge'?'#3f4557':'#354450',focused?'#ffeead':'#91a2b0');
  text(ctx,t.label,t.x,t.y,selected?'#312c35':'#fff0cf',t.w<60?11:12,t.w-7);
 }
 if(view.tool==='turn'){
  const bracket=meta.edges[view.edge];
  text(ctx,'动作时间 / '+(proj.page+1)+'·'+proj.pages+'　页边刻 '+bracket.boundaryTick,cx,ledgerY+40,'#f9dbab',11,w-25);
  const slots=meta.tickSlots.filter(s=>proj.options.some(t=>t.value===s.tick));
  if(slots.length>1){
   const base=slots[0].seconds,total=Math.max(.01,slots.at(-1).seconds-base);
   poly(ctx,[[27,h-112],[w-27,h-112]],null,'#b1a797');
   for(const s of slots){const x=27+(s.seconds-base)/total*(w-54);poly(ctx,[[x,h-115],[x,h-109]],null,'#e9cb95');}
  }
 }else text(ctx,view.tool==='decision'?'看得见的对页不必动手翻':'左右页可选起始侧，写入后才改变谱架',cx,ledgerY+39,'#f2c890',11,w-22);
}
