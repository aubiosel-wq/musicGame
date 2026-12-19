// Raw dots and 4x finite-sinc estimates share the same physical time axis.
const fits=(w,h)=>w>=246&&h>=480,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),key=c=>c&&(c.kind+':'+(c.value??'_'));
export const verdictLabel=x=>x==='within'?'未过上限':x==='above'?'超过上限':'未写';
export const gainLabel=x=>x==null?'未写':(x>0?'+':'')+x.toFixed(Number.isInteger(x)?0:1)+' dB';
export const pointLabel=q=>'点 '+Math.floor(q/4)+(q%4===0?'（原采样）':' + '+q%4+'/4');
export function projectPeakLab(w,h,view,{page=0}={}){
 const {meta,wave,tool,region}=view??{};
 if(!meta||!wave||!fits(w,h))return {controls:[],items:[],p:0,pages:0};
 const left=28,right=w-22,top=100,bottom=303,full=region==null,start=full?wave.startFrame:region,end=full?wave.endFrame:region+1;
 const x=f=>left+(f-start)/(end-start)*(right-left),scale=1.43,y=v=>top+(scale-v)/(scale*2)*(bottom-top);
 const raw=wave.samples.filter(s=>s.frame>=start&&s.frame<=end).map(s=>({...s,x:x(s.frame),y:y(s.value)})),
  line=view.overlay?wave.reconstructed.filter(s=>s.frame>=start&&s.frame<=end).map(s=>({...s,x:x(s.frame),y:y(s.value)})):[];
 const windows=Array.from({length:wave.endFrame-wave.startFrame},(_,i)=>wave.startFrame+i);
 let items=tool==='gain'?meta.gainSteps.map(n=>({kind:'value',value:n,label:gainLabel(n)})):
  tool==='decision'?meta.verdicts.map(v=>({kind:'value',value:v,label:verdictLabel(v)})):
  full?windows.map((v,i)=>({kind:'region',value:v,label:'段 '+(i+1)})):
  Array.from({length:4},(_,i)=>({kind:'value',value:'q'+(4*region+i),label:i===0?'原点':i+'/4'}));
 if(tool!=='interval')items=[{kind:'value',value:null,label:'清空'},...items];
 const controls=[],count=4,pages=Math.max(1,Math.ceil(items.length/count)),p=clamp(page,0,pages-1);
 const hit=(v,x,y,w,h)=>controls.push({...v,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
 if(tool==='interval'){
  hit({kind:'region',value:null,label:'全窗口',selected:full},w*.23,h-151,Math.min(104,w*.36),44);
  hit({kind:'value',value:'none',label:'无过线点',selected:view.pending==='none'},w*.74,h-151,Math.min(112,w*.39),44);
  if(full&&(right-left)/windows.length>=46)windows.forEach((r,i)=>hit({kind:'region',value:r,label:'相邻段 '+(i+1),track:true},
   x(r+.5),bottom-26,(right-left)/windows.length-1,44));
  if(!full)for(let i=1;i<4;i++)hit({kind:'value',value:'q'+(4*region+i),label:'相邻样点间 '+i+'/4',track:true},x(region+i/4),bottom-26,44,44);
 }
 const row=items.slice(p*count,(p+1)*count),ww=Math.min(98,(w-25)/4-2);
 row.forEach((c,i)=>hit({...c,selected:c.kind==='value'&&c.value===view.pending},w/2+(i-(row.length-1)/2)*(ww+5),h-91,ww,44));
 if(p>0)hit({kind:'page',value:p-1,label:'上一页'},w*.20,h-36,Math.min(95,w*.25),44);
 if(p+1<pages)hit({kind:'page',value:p+1,label:'下一页'},w*.80,h-36,Math.min(95,w*.25),44);
 return {w,h,view,left,right,top,bottom,start,end,x,y,raw,line,controls,items,p,pages,count,full};
}
function path(ctx,points,stroke,fill,width=1){
 ctx.beginPath();ctx.moveTo(...points[0]);for(const point of points.slice(1))ctx.lineTo(...point);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function card(ctx,x,y,w,h,fill,stroke){
 ctx.beginPath();if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,8);else ctx.rect(x,y,w,h);
 ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();
}
function txt(ctx,s,x,y,c='#fff1d9',size=11,max){
 ctx.fillStyle=c;ctx.font='650 '+size+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 if(max)ctx.fillText(s,x,y,max);else ctx.fillText(s,x,y);
}
function render(ctx,g,focus){
 if(!g.controls.length)return;
 const {w,h,view,left,right,top,bottom,start,end,y,x}=g;
 const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#354d63');bg.addColorStop(.51,'#283d56');bg.addColorStop(1,'#182a45');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 shapeStage(ctx,w,h,bottom);
 txt(ctx,view.channel==='left'?'左声道 · 只看固定参考信号':'右声道 · 只看固定参考信号',w/2,32,'#ffe0ac',13,w-30);
 txt(ctx,g.full?'全窗口 · 12 个相邻样点段':'局部 · 第 '+start+' 和 '+end+' 个原样点之间',w/2,58,'#cce1ec',10,w-24);
 const a=10**(view.meta.ceilingDbtp/20);
 card(ctx,left-5,top-5,right-left+10,bottom-top+10,'#263c56','#91adc4');
 for(const v of [-1,-.5,0,.5,1])path(ctx,[[left,y(v)],[right,y(v)]],'#9aacc26c',null,v===0?1.5:.65);
 ctx.setLineDash([4,4]);for(const v of [-a,a])path(ctx,[[left,y(v)],[right,y(v)]],'#e9a6a1bf',null,1.2);ctx.setLineDash([]);
 txt(ctx,'虚线：同幅值交付基准',w/2,82,'#eeb9ba',10,w-25);
 for(const s of g.raw)path(ctx,[[s.x,top],[s.x,bottom]],'#6687a66b');
 if(g.line.length>1)path(ctx,g.line.map(s=>[s.x,s.y]),'#ffd294',null,2.3);
 for(const s of g.raw){
  ctx.beginPath();ctx.arc(s.x,s.y,4.2,0,Math.PI*2);ctx.fillStyle='#273d57';ctx.fill();ctx.strokeStyle='#a6e8ed';ctx.lineWidth=2;ctx.stroke();
 }
 if(view.overlay&&!g.full){
  for(const p of g.line.filter(q=>q.isBetween)){
   path(ctx,[[p.x,bottom-24],[p.x,bottom-9]],'#c9b792',null,1.4);
   txt(ctx,(p.quarterIndex%4)+'/4',p.x,bottom-28,'#f0d7aa',9);
  }
 }
 const choice=typeof view.pending==='string'&&view.pending.startsWith('q')?Number(view.pending.slice(1)):null;
 if(view.tool==='interval'&&choice!=null&&choice>=4*start&&choice<=4*end){
  const cx=x(choice/4);
  path(ctx,[[cx,top],[cx,bottom]],'#d3fff0',null,1.4);
  path(ctx,[[cx,bottom-9],[cx+5,bottom-4],[cx,bottom+1],[cx-5,bottom-4]],'#ebf9df','#293e52');
 }
 txt(ctx,'○ 原样点 '+(view.overlay?'／ 金色曲线：4×重建估计':'／ 重建已隐藏'),w/2,bottom+27,'#d5eaf1',10,w-19);
 for(const c of g.controls){
  if(c.track){
   if(key(c)===focus){path(ctx,[[c.left,c.bottom-2],[c.right,c.bottom-2]],'#e5f7e8',null,3);}
   continue;
  }
  const f=key(c)===focus;
  card(ctx,c.left+1,c.top+1,c.w-2,c.h-2,c.selected?'#ffda9d':f?'#546b82':'#344f6c',f?'#ffdda9':'#9cb7cb');
  txt(ctx,c.label,c.x,c.y,c.selected?'#2d4153':'#fff0d8',c.label.length>6?9.5:11,c.w-7);
 }
 txt(ctx,g.pages>1?(g.p+1)+' / '+g.pages:'确认后才写入',w/2,h-36,'#ecd1a9',10,80);
}
function shapeStage(ctx,w,h,y){
 const bottom=h-58;
 path(ctx,[[w*.34,y],[w*.66,y],[w-12,bottom],[12,bottom]],'#889ca651','#a3c1d080');
 for(let i=1;i<=4;i++)path(ctx,[[w*.34+i*w*.32/5,y],[12+i*(w-24)/5,bottom]],'#a6c3cb65');
}
export function mountPeakLab(canvas,{onPick,onPreview}={}){
 const fallback={available:false,render(){},suspend(){},resume(){}};let ctx;
 try{ctx=canvas.getContext('2d');}catch{return fallback;}if(!ctx)return fallback;
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let view,pg=0,focus=null,away=false,down=null,hash='';
 const box=()=>({w:canvas.clientWidth,h:canvas.clientHeight,r:canvas.getBoundingClientRect()});
 const shown=b=>!!view&&!away&&!doc.hidden&&!canvas.hidden&&fits(b.w,b.h)&&b.r.bottom>0&&b.r.top<win.innerHeight&&b.r.right>0&&b.r.left<win.innerWidth;
 const projection=b=>projectPeakLab(b.w,b.h,view,{page:pg});
 function draw(){
  const b=box();if(!shown(b))return;
  const dpr=Math.min(2,win.devicePixelRatio||1),ww=Math.round(b.w*dpr),hh=Math.round(b.h*dpr),
   sig=JSON.stringify([b.w,b.h,dpr,view.meta.id,view.take,view.channel,view.tool,view.overlay,view.region,view.pending,pg,key(focus)]);
  if(sig===hash)return;
  if(canvas.width!==ww)canvas.width=ww;if(canvas.height!==hh)canvas.height=hh;
  ctx.setTransform(ww/b.w,0,0,hh/b.h,0,0);render(ctx,projection(b),key(focus));hash=sig;
 }
 function preview(c){if(key(c)===key(focus))return;focus=c;onPreview?.(c?.label??'');draw();}
 function choose(c){if(c.kind==='page'){pg=c.value;preview(null);draw();return;}preview(null);onPick?.(c);draw();}
 function clear(){down=null;preview(null);}
 function hit(e){
  const b=box();if(!shown(b))return null;
  const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
  return projection(b).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom)??null;
 }
 canvas.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.isPrimary&&e.button===0){const c=hit(e);down=c?{id:e.pointerId,key:key(c),x:e.clientX,y:e.clientY}:null;}});
 canvas.addEventListener('pointermove',e=>{if(!e.isTrusted)return;if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)down=null;if(e.pointerType==='mouse'&&!down)preview(hit(e));});
 canvas.addEventListener('pointerup',e=>{if(!e.isTrusted)return;const c=hit(e),p=down;down=null;if(c&&p?.id===e.pointerId&&p.key===key(c)&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8)choose(c);});
 for(const type of ['pointercancel','pointerleave','blur'])canvas.addEventListener(type,clear);
 canvas.addEventListener('keydown',e=>{
  const b=box();if(!e.isTrusted||e.ctrlKey||e.altKey||e.metaKey||!shown(b))return;
  const g=projection(b);
  if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();choose({kind:'page',value:clamp(g.p+(e.key==='PageDown'?1:-1),0,g.pages-1)});return;}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();const i=g.items.findIndex(v=>key(v)===key(focus)),n=clamp(i+(e.key==='ArrowRight'?1:-1),0,g.items.length-1);
   pg=Math.floor(n/g.count);preview(g.items[n]);return;
  }
  if((e.key==='Enter'||e.key===' ')&&focus){e.preventDefault();if(!e.repeat)choose(focus);}
 });
 if(win.IntersectionObserver){const io=new win.IntersectionObserver(draw);io.observe(canvas);}else win.addEventListener('scroll',draw,{passive:true});
 if(win.ResizeObserver){const ro=new win.ResizeObserver(draw);ro.observe(canvas);}else win.addEventListener('resize',draw,{passive:true});
 return {available:true,render(next){
  const prev=view;view=next;if(prev?.meta.id!==next.meta.id||prev?.take!==next.take||prev?.channel!==next.channel||prev?.tool!==next.tool||prev?.region!==next.region){pg=0;clear();}
  draw();
 },suspend(){away=true;clear();},resume(){away=false;draw();}};
}
