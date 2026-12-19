// Each time column is authored PCM energy, not a generated decoration or a timer.
const BAND=['#91dcc5','#eec180'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const fits=(w,h)=>w>=247&&h>=486;
export const dbLabel=n=>n==null?'未写':(n>0?'+':'')+Number(n).toFixed(Number.isInteger(n)?0:1)+' dB';
export const decisionLabel=v=>v==='deliver'?'可以交付':v==='rework'?'退回重做':'未写';
export const windowLabel=v=>v==='all'?'全段':String(v)+'–'+(Number(v)+2)+' 秒';
const ident=c=>c&&(c.kind+':'+(c.value??'_'));
function menu(meta,tool){
 return [null,...(tool==='gain'?meta.gainSteps:meta.designations)].map(value=>({kind:'value',value,
  label:value==null?'清空':tool==='gain'?dbLabel(value):decisionLabel(value)}));
}
export function projectLoudnessBooth(w,h,view,{page=0}={}){
 const {meta}=view??{};
 if(!meta||!fits(w,h))return {w,h,controls:[],menu:[],wave:[],pages:0,page:0};
 const tool=view.tool,all=menu(meta,tool),each=4,pages=Math.ceil(all.length/each),index=clamp(page,0,pages-1);
 const controls=[],add=(c,x,y,ww,hh)=>controls.push({...c,x,y,w:ww,h:hh,left:x-ww/2,right:x+ww/2,top:y-hh/2,bottom:y+hh/2});
 const left=21,right=w-64,trackX=(second)=>left+second/meta.seconds*(right-left),gainX=w-28;
 const top1=96,top2=180,timeCtrl=287;
 view.meta.tracks.forEach(({id,label},i)=>add({kind:'track',value:id,label:'节目 '+id.toUpperCase(),detail:label,selected:i===view.index},
  w/2+(i-.5)*Math.min(w*.36,136),42,Math.min(w*.32,125),44));
 const gains=meta.gainSteps,low=Math.min(...gains),high=Math.max(...gains),yGain=(v)=>106+(1-(v-low)/Math.max(1,high-low))*132;
 // Only nonoverlapping coarse physical notches are direct hit targets. Fine
 // gains are available in the paged choices and the full native selector.
 if(tool==='gain'&&high>low){
  const chosen=[];
  for(const n of [...gains].sort((a,b)=>b-a)){
   const y=yGain(n),end=yGain(low);
   if(chosen.every(p=>Math.abs(p.y-y)>=44)&&(n===low||n===high||end-y>=44))chosen.push({value:n,y});
  }
  for(const n of chosen)add({kind:'value',value:n.value,label:dbLabel(n.value),rail:true,selected:view.pending===n.value},gainX,n.y,44,44);
 }
 for(let i=0;i<4;i++){
  const a=trackX(i*2),b=trackX((i+1)*2),v=String(i*2);
  add({kind:'window',value:v,label:windowLabel(v),selected:view.window===v},(a+b)/2,timeCtrl,Math.min(b-a-3,105),44);
 }
 add({kind:'window',value:'all',label:'全段',selected:view.window==='all'},gainX,timeCtrl,44,44);
 const strip=all.slice(index*each,(index+1)*each),bw=Math.min(114,(w-22)/4-4),sep=bw+4;
 strip.forEach((c,i)=>add({...c,selected:view.pending===c.value},w/2+(i-(strip.length-1)/2)*sep,h-78,bw,44));
 const pw=Math.min(104,w*.25);
 if(index>0)add({kind:'page',value:index-1,label:'上一页'},w*.20,h-29,pw,44);
 if(index+1<pages)add({kind:'page',value:index+1,label:'下一页'},w*.80,h-29,pw,44);
 const wave=(items)=>items.map(s=>({...s,x:trackX(s.fromMs/1000),x2:trackX(s.toMs/1000)}));
 return {w,h,meta,tool,index,menu:all,pages,page:index,each,controls,source:wave(view.sourceEnergy),draft:wave(view.draftEnergy),window:view.window,
  left,right,gainX,trackX,yGain,top1,top2,timeCtrl,low,high,metrics:view.metrics,preview:view.pending};
}
function shape(ctx,points,fill,stroke,lw=1){
 ctx.beginPath();ctx.moveTo(...points[0]);for(const point of points.slice(1))ctx.lineTo(...point);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}
}
function panel(ctx,x,y,w,h,fill,stroke){
 ctx.beginPath();if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,7);else ctx.rect(x,y,w,h);
 ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();
}
function text(ctx,s,x,y,c='#ffefd5',size=11,align='center',max){
 ctx.fillStyle=c;ctx.font='650 '+size+'px system-ui,"Noto Sans SC",sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';
 if(max)ctx.fillText(s,x,y,max);else ctx.fillText(s,x,y);
}
function heights(db){return db==null?0:clamp((db+65)/68,0,1)*25;}
function waves(ctx,g,arr,y,label){
 const {left,right,trackX}=g,w=right-left;
 panel(ctx,left-3,y,w+6,72,'#213e35','#89a894');
 // Each bucket carries separate signed channel-energy readings, displayed on
 // common dBFS scales around a stable midpoint, plus its independent peak spike.
 const center=y+40;
 if(g.window!=='all'){const at=+g.window;ctx.fillStyle='#ecbc7340';ctx.fillRect(trackX(at),y+1,trackX(at+2)-trackX(at),70);}
 for(const b of arr){
  const ww=Math.max(1,b.x2-b.x-.45),l=heights(b.rmsLeftDbfs),r=heights(b.rmsRightDbfs),peak=heights(b.peakDbfs);
  ctx.fillStyle='#91dcc56f';ctx.fillRect(b.x,center-l,ww,l);
  ctx.fillStyle='#eec1808e';ctx.fillRect(b.x,center,ww,r);
  if(peak>Math.max(l,r)+2)shape(ctx,[[b.x+ww*.5,center-l],[b.x+ww*.5,center-peak]],null,'#fff2d1aa',.6);
 }
 shape(ctx,[[left,center],[right,center]],null,'#c6dac5aa');
 text(ctx,label,left+3,y-8,'#f4d4a6',10,'left');
 if(!arr.length)text(ctx,'尚未写入增益',left+w/2,y+45,'#d9ded0',10,'center',w-7);
}
const number=x=>x==null?'—':(x>0?'+':'')+x.toFixed(1);
function scene(ctx,g,focus){
 if(!g.controls.length)return;
 const {w,h,left,right,gainX,trackX,yGain,top1,top2}=g;
 const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#39483b');bg.addColorStop(.57,'#254238');bg.addColorStop(1,'#1a2929');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const beam=ctx.createRadialGradient(w*.52,85,2,w*.52,85,w*.70);
 beam.addColorStop(0,'#ebbc7260');beam.addColorStop(1,'#e7ac7800');ctx.fillStyle=beam;ctx.fillRect(0,0,w,h);
 const a=g.timeCtrl-27,z=h-137;
 shape(ctx,[[left+18,a],[right-14,a],[w-10,z],[10,z]],'#7b807b30','#c2c3ac65');
 for(let i=0;i<6;i++)shape(ctx,[[left+18+(right-left-32)*i/5,a],[10+(w-20)*i/5,z]],null,'#9bbda95b');
 text(ctx,'左声道 ↑　右声道 ↓　细线：样本峰值',left,78,'#efe2bc',10,'left',right-left+22);
 waves(ctx,g,g.source,top1,'原轨 / 固定节目');
 waves(ctx,g,g.draft,top2,'已写轨 / 同一时钟');
 for(let s=0;s<=g.meta.seconds;s+=2)text(ctx,String(s)+'s',trackX(s),257,'#dbd6bb',9);
 if(g.tool==='gain'){
  const y1=yGain(g.high),y2=yGain(g.low);
  shape(ctx,[[gainX,y1],[gainX,y2]],null,'#e5be818c',2);
  text(ctx,'增益阶',gainX,77,'#ecce9c',10);
  if(Number.isFinite(g.preview)){const yy=yGain(g.preview);shape(ctx,[[gainX-25,yy],[gainX-19,yy-4],[gainX-19,yy+4]],'#a2ebd2');}
 }else text(ctx,'决定',gainX,95,'#ecce9c',10);
 const sample=g.metrics.samplePeakDbfs,lu=g.metrics.lufs,available=w-34;
 const hh=h-151,ml=Math.min(available*.52,180);
 panel(ctx,10,hh-13,ml,28,'#263e32','#a2dfc3');
 text(ctx,'▭ '+number(lu)+' LUFS',10+ml/2,hh,'#b5ebd4',10);
 const center=w-12-(available-ml)/2;
 shape(ctx,[[center-49,hh+10],[center-41,hh-8],[center-33,hh+10]],'#c49862','#f5ce9e');
 text(ctx,number(sample)+' dBFS',center+9,hh,'#ffe0b7',10,'center',77);
 panel(ctx,8,h-133,w-16,125,'#1c302a','#9cae98');
 text(ctx,g.tool==='gain'?'增益精确档 · 先预选再写入':'交付决定 · 先预选再写入',w/2,h-111,'#eec99d',11);
 for(const c of g.controls){
  const focused=ident(c)===focus,p=c.selected;
  panel(ctx,c.left+1,c.top+1,c.w-2,c.h-2,p?'#eac589':c.rail?'#3b4c37':'#375344',focused?'#ffe7b1':p?'#fff1c9':'#8fb39d');
  text(ctx,c.label,c.x,c.y,p?'#27372d':'#fbecd2',c.label.length>7?9:11,'center',c.w-5);
 }
 text(ctx,g.pages>1?(g.page+1)+' / '+g.pages:'独立写入',w/2,h-29,'#e0cda8',10);
}
export function mountLoudnessBooth(canvas,{onPick,onPreview}={}){
 const fallback={available:false,render(){},suspend(){},resume(){}};
 let ctx;try{ctx=canvas.getContext('2d');}catch{return fallback;}if(!ctx)return fallback;
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let view,page=0,focus=null,away=false,down=null,hash='';
 const box=()=>({w:canvas.clientWidth,h:canvas.clientHeight,r:canvas.getBoundingClientRect()});
 const visible=b=>!!view&&!away&&!doc.hidden&&!canvas.hidden&&fits(b.w,b.h)&&b.r.bottom>0&&b.r.top<win.innerHeight&&b.r.right>0&&b.r.left<win.innerWidth;
 const project=b=>projectLoudnessBooth(b.w,b.h,view,{page});
 function draw(){
  const b=box();if(!visible(b))return;
  const dpr=Math.min(2,win.devicePixelRatio||1),ww=Math.round(b.w*dpr),hh=Math.round(b.h*dpr);
  const tag=JSON.stringify([b.w,b.h,dpr,view.meta.id,view.index,view.gain,view.tool,view.pending,view.window,page,ident(focus)]);
  if(hash===tag)return;
  if(canvas.width!==ww)canvas.width=ww;if(canvas.height!==hh)canvas.height=hh;
  ctx.setTransform(ww/b.w,0,0,hh/b.h,0,0);scene(ctx,project(b),ident(focus));hash=tag;
 }
 function preview(c){if(ident(c)===ident(focus))return;focus=c;onPreview?.(c?.label??'');draw();}
 function choose(c){if(c.kind==='page'){page=c.value;preview(null);draw();return;}preview(null);onPick?.(c);draw();}
 function hit(e){
  const b=box();if(!visible(b))return null;
  const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
  return project(b).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom)??null;
 }
 function clear(){down=null;preview(null);}
 canvas.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.isPrimary&&e.button===0){const q=hit(e);down=q?{id:e.pointerId,key:ident(q),x:e.clientX,y:e.clientY}:null;}});
 canvas.addEventListener('pointermove',e=>{if(!e.isTrusted)return;if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)down=null;if(e.pointerType==='mouse'&&!down)preview(hit(e));});
 canvas.addEventListener('pointerup',e=>{if(!e.isTrusted)return;const q=hit(e),p=down;down=null;if(q&&p?.id===e.pointerId&&p.key===ident(q)&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8)choose(q);});
 for(const k of ['pointercancel','pointerleave','blur'])canvas.addEventListener(k,clear);
 canvas.addEventListener('keydown',e=>{
  const b=box();if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey||!visible(b))return;
  const g=project(b),k=e.key;
  if(k==='1'||k==='2'){
   e.preventDefault();preview(g.controls.find(c=>c.kind===(k==='1'?'window':'value')&&!c.rail));return;
  }
  if(k==='PageUp'||k==='PageDown'){e.preventDefault();choose({kind:'page',value:clamp(g.page+(k==='PageDown'?1:-1),0,g.pages-1)});return;}
  if(k==='ArrowLeft'||k==='ArrowRight'){
   e.preventDefault();
   const group=focus?.kind==='window'?g.controls.filter(c=>c.kind==='window'):g.menu,
    i=group.findIndex(c=>ident(c)===ident(focus)),next=clamp(i+(k==='ArrowRight'?1:-1),0,group.length-1);
   if(group===g.menu)page=Math.floor(next/g.each);
   preview(group[next]);return;
  }
  if((k==='Enter'||k===' ')&&focus){e.preventDefault();if(!e.repeat)choose(focus);}
 });
 if(win.IntersectionObserver){const io=new win.IntersectionObserver(draw);io.observe(canvas);}else win.addEventListener('scroll',draw,{passive:true});
 if(win.ResizeObserver){const ro=new win.ResizeObserver(draw);ro.observe(canvas);}else win.addEventListener('resize',draw,{passive:true});
 return {available:true,render(next){
  const prev=view;view=next;
  if(prev?.meta.id!==next.meta.id||prev?.index!==next.index||prev?.tool!==next.tool){page=0;down=null;preview(null);}
  draw();
 },suspend(){away=true;clear();},resume(){away=false;draw();}};
}
