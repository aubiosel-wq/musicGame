import {secondsAtTick} from './part-page-turn-studio-model.js';

const SVG='http://www.w3.org/2000/svg', key=v=>v&&(v.kind+':'+(v.value??'_'));
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const fits=(w,h)=>w>=245&&h>=482;
const pitches=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],diatonic=[0,0,1,2,2,3,3,4,5,5,6,6];
export const partNoteName=m=>pitches[((m%12)+12)%12]+(Math.floor(m/12)-1);
export const tickLabel=(meta,t)=>{
 const bar=Math.floor(t/meta.ticksPerMeasure)+1,local=t%meta.ticksPerMeasure,beat=Math.floor(local/meta.ticksPerBeat)+1,sub=local%meta.ticksPerBeat;
 return '第 '+bar+' 小节第 '+beat+' 拍'+(sub?'后半':'');
};
export function projectPageTurnStudio(w,h,view,{page=0}={}){
 const {meta,draft,hinge,tool,pending}=view??{};
 if(!meta||!fits(w,h))return {controls:[],items:[],count:4,p:0,pages:0};
 const left=23,right=w-25,clock=secondsAtTick(meta.id,meta.totalTicks),x=t=>left+secondsAtTick(meta.id,t)/clock*(right-left);
 const note=meta.part.map(n=>({...n,x:x(n.startTick),end:x(n.endTick)}));
 const rest=meta.boundaries.flatMap(b=>Number.isFinite(b.restStartTick)&&Number.isFinite(b.restEndTick)&&b.restEndTick>b.restStartTick?
  [{x:x(b.restStartTick),end:x(b.restEndTick),after:b.afterMeasure}]:[]);
 const edge=(m)=>meta.measures.find(b=>b.number===m)?.endTick;
 const turns=draft.turns.map(t=>({...t,paper:t.afterMeasure==null?null:x(edge(t.afterMeasure)),at:t.tick==null?null:x(t.tick)}));
 const items=[{kind:'value',value:null,label:'清空'},...(tool==='break'?
  meta.boundaries.map(b=>({kind:'value',value:b.afterMeasure,label:'小节 '+b.afterMeasure,full:'第 '+b.afterMeasure+' 小节之后',t:b.tick})):
  meta.turnSlots.map(s=>({kind:'value',value:s.tick,label:'格 '+s.tick,full:tickLabel(meta,s.tick)+' · '+s.seconds.toFixed(2)+' 秒',t:s.tick})))];
 const controls=[],count=4,pages=Math.max(1,Math.ceil(items.length/count)),p=clamp(page,0,pages-1);
 const add=(c,x,y,w,h)=>controls.push({...c,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
 // Direct full-score paper hinges and audible-clock rest starts. Fine slots
 // that would clash on a narrow screen are still available in the paged rail.
 if(w>=530){
  const possible=tool==='break'?items.slice(1):
   meta.boundaries.flatMap(b=>items.filter(i=>i.value===b.restStartTick));
  const direct=[];
  for(const candidate of possible){const v=x(candidate.t);
   if(v>20&&v<w-20&&direct.every(d=>Math.abs(d.x-v)>=46)){
    const p={...candidate,x:v};direct.push(p);
    add({...p,track:true,selected:p.value===pending},v,tool==='break'?260:221,44,44);
   }
  }
 }
 const strip=items.slice(p*count,(p+1)*count),ww=Math.min((w-23)/4-3,111);
 strip.forEach((v,i)=>add({...v,selected:v.value===pending},w/2+(i-(strip.length-1)/2)*(ww+5),h-92,ww,44));
 if(p>0)add({kind:'page',value:p-1,label:'上一页'},w*.2,h-36,Math.min(w*.24,100),44);
 if(p+1<pages)add({kind:'page',value:p+1,label:'下一页'},w*.8,h-36,Math.min(w*.24,100),44);
 return {w,h,view,hinge,tool,left,right,x,clock,note,rest,turns,items,controls,p,pages,count};
}
function shape(ctx,points,stroke,fill,width=1){
 ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function card(ctx,x,y,w,h,fill,stroke,width=1){
 ctx.beginPath();if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,7);else ctx.rect(x,y,w,h);
 ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();
}
function txt(ctx,t,x,y,color='#fff1d8',size=11,max){
 ctx.fillStyle=color;ctx.font='650 '+size+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 if(max)ctx.fillText(t,x,y,max);else ctx.fillText(t,x,y);
}
function paint(ctx,g,focus){
 if(!g.controls.length)return;
 const {w,h,view,left,right,x}=g;
 const grad=ctx.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#465963');grad.addColorStop(.5,'#344f60');grad.addColorStop(1,'#213649');
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 const highlight=ctx.createRadialGradient(w*.52,75,0,w*.52,75,w*.7);
 highlight.addColorStop(0,'#d4a67570');highlight.addColorStop(1,'#cfaa6300');ctx.fillStyle=highlight;ctx.fillRect(0,0,w,h);
 txt(ctx,view.turning?'手离开原页 · 正在翻页':'正在摆放第 '+view.page+' 页',w/2,32,'#ffe0ac',12,w-25);
 const cap=w-35,y0=61,F=65,pages=3,spread=cap/pages;
 for(let i=0;i<pages;i++){
  const a=17+i*spread,v=i===view.page-1;
  const B=F-(v?0:8),z=y0+(v?0:8);
  shape(ctx,[[a,z],[a+spread-8,z],[a+spread-4,z+B],[a+3,z+B]],v?'#ffe2a0':'#a9b7b5',v?'#e9d4ad':'#9caea9',v?2:1);
  for(let n=1;n<=4;n++)shape(ctx,[[a+10,z+n*10],[a+spread-16,z+n*10]],'#584d554f');
  txt(ctx,String(i+1),a+spread*.50,z+14,v?'#4b3d33':'#41554e',11);
 }
 const horizon=148,z1=h-146;
 shape(ctx,[[w*.32,horizon],[w*.68,horizon],[w-12,z1],[12,z1]],'#c1c9b23d','#acbdb991');
 for(let i=1;i<7;i++)shape(ctx,[[w*.32+i*w*.36/7,horizon],[12+i*(w-24)/7,z1]],'#a1b8b977');
 card(ctx,left-5,153,right-left+10,127,'#284455','#a5bcbf');
 txt(ctx,'固定原谱 · 时间轴（秒）',w/2,171,'#e6d1b4',10,w-20);
 for(const r of g.rest){
  if(r.end-r.x>0)card(ctx,r.x,193,r.end-r.x,55,'#b2d9c360','#bfdfc696');
 }
 for(const m of view.meta.measures){
  const u=x(m.startTick);shape(ctx,[[u,181],[u,268]],'#c2d7d765',null,.8);
  if(w>=530||m.number%2===1)txt(ctx,String(m.number),u+5,268,'#decbb5',9.5);
 }
 for(const n of g.note){
  const y=205+(84-n.midi)*.55;const pos=Number.isFinite(y)?clamp(y,185,245):216;
  shape(ctx,[[n.x,pos],[n.end,pos]],'#f4d1a3',null,2.5);
  if(n.attack)shape(ctx,[[n.x-3,pos],[n.x,pos-3],[n.x+3,pos],[n.x,pos+3]],'#e8d9bd','#e8d9bd');
 }
 for(const c of view.meta.cues){
  const u=x(c.tick);
  shape(ctx,[[u-4,191],[u+4,191],[u,184]],'#ffdbc1','#e1a999');
  txt(ctx,c.label,u,181,'#ffe8c8',8.5);
 }
 for(const [i,t] of g.turns.entries()){
  const lead=i===g.hinge?'#ffd694':'#b6e3d4';
  if(t.paper!=null){
   shape(ctx,[[t.paper-4,246],[t.paper-4,182],[t.paper+6,191],[t.paper+4,246]],'#f1e3c8',lead);
   txt(ctx,String(i+1),t.paper+2,253,'#f7e8cb',8);
  }
  if(t.at!=null){
   const x=t.at;
   shape(ctx,[[x,225],[x,241]],lead,null,2);
   shape(ctx,[[x,220],[x+4,225],[x,230],[x-4,225]],lead,'#324d62');
  }
 }
 if(view.pending!=null){
  const t=g.tool==='break'?view.meta.boundaries.find(v=>v.afterMeasure===view.pending)?.tick:view.pending;
  if(Number.isFinite(t)){const p=x(t);ctx.setLineDash([4,3]);shape(ctx,[[p,181],[p,275]],'#fff4d7',null,1.5);ctx.setLineDash([]);}
 }
 txt(ctx,'铰链 '+(g.hinge+1)+(g.tool==='break'?' · 选页末小节':' · 选这个铰链的预约时点'),w/2,h-163,'#ffe1a7',11,w-16);
 card(ctx,8,h-145,w-16,136,'#263d4d','#a3b7b7');
 for(const c of g.controls){
  const f=key(c)===focus;
  if(c.track){if(f)shape(ctx,[[c.left+1,c.bottom-2],[c.right-1,c.bottom-2]],'#ffe0a4',null,3);continue;}
  card(ctx,c.left+1,c.top+1,c.w-2,c.h-2,c.selected?'#efd4a1':f?'#597180':'#3c586c',f?'#ffe1a8':'#a2bcc0');
  txt(ctx,c.label,c.x,c.y,c.selected?'#33404b':'#f7edda',c.label.length>6?9.5:11,c.w-6);
 }
 txt(ctx,g.pages>1?(g.p+1)+' / '+g.pages:'确认后才写入',w/2,h-36,'#edd7a9',10,82);
}
function sv(doc,tag,attributes={},content){
 const e=doc.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attributes))e.setAttribute(k,String(v));if(content!=null)e.textContent=content;return e;
}
export function printedPartPage(meta,first,last,doc=document){
 const measures=meta.measures.filter(m=>m.number>=first&&m.number<=last),groups=[];
 for(let i=0;i<measures.length;i+=4)groups.push(measures.slice(i,i+4));
 const W=488,H=Math.max(92,groups.length*91+12),paper=sv(doc,'svg',{viewBox:'0 0 '+W+' '+H,'aria-hidden':'true'});
 const add=(tag,a,t)=>{const e=sv(doc,tag,a,t);paper.append(e);return e;};
 add('rect',{x:0,y:0,width:W,height:H,fill:'#f7efdc'});
 groups.forEach((ms,i)=>{
  const start=ms[0].startTick,end=ms.at(-1).endTick,top=16+i*91,baseline=top+45,x=t=>28+(t-start)/(end-start)*(W-53);
  for(let k=0;k<5;k++)add('line',{x1:20,x2:W-17,y1:baseline-k*6,y2:baseline-k*6,stroke:'#8c7b6e','stroke-width':.75});
  for(const m of ms){
   const u=x(m.startTick);
   add('line',{x1:u,x2:u,y1:baseline-25,y2:baseline+2,stroke:'#77685b','stroke-width':.7});
   add('text',{x:u+3,y:top+6,fill:'#684f40','font-size':10,'font-family':'system-ui'},String(m.number));
  }
  const visible=meta.part.filter(n=>n.startTick<end&&n.endTick>start);
  let gapStart=start;
  const restTo=endTick=>{
   if(endTick<=gapStart)return;
   const a=x(gapStart),z=x(endTick);
   add('path',{d:'M '+a+' '+(baseline+10)+' H '+z,'stroke-dasharray':'2 2',stroke:'#6c9e87','stroke-width':1.3,fill:'none','data-rest-start':gapStart,'data-rest-end':endTick});
  };
  for(const n of visible){restTo(Math.min(end,n.startTick));gapStart=Math.max(gapStart,n.endTick);}
  restTo(end);
  for(const c of meta.cues.filter(c=>c.tick>=start&&c.tick<end)){
   const u=x(c.tick),y=top+21,mark=add('g',{'data-cue-id':c.id,'data-cue-tick':c.tick});
   mark.append(sv(doc,'path',{d:'M '+(u-3)+' '+y+' H '+(u+3)+' L '+u+' '+(y+4)+' Z',fill:'#bc815f',stroke:'#8b593f'}));
   mark.append(sv(doc,'text',{x:u,y:y-2,fill:'#854e37','font-size':8,'font-family':'system-ui','text-anchor':'middle'},c.label));
  }
  for(const n of visible){
   const a=Math.max(n.startTick,start),z=Math.min(n.endTick,end),attack=n.attack&&n.startTick>=start,
    midi=n.midi,steps=Math.floor(midi/12)*7+diatonic[((midi%12)+12)%12],
    y=baseline-(steps-(5*7+2))*3;
   const voice=add('g',{'data-note-id':n.id,'data-midi':n.midi,'data-source-start':n.startTick,'data-source-end':n.endTick,'data-attack':String(attack)});
   voice.append(sv(doc,'path',{d:'M '+x(a)+' '+y+' H '+x(z),stroke:'#a06b57','stroke-width':1.2,'fill':'none'}));
   if(n.startTick<start)voice.append(sv(doc,'path',{d:'M '+x(a)+' '+(y+8)+' Q '+(x(a)+6)+' '+(y+9)+' '+(x(a)+10)+' '+(y+3),stroke:'#a06b57',fill:'none','data-tie-continuation':'in'}));
   if(n.endTick>end)voice.append(sv(doc,'path',{d:'M '+(x(z)-10)+' '+(y+3)+' Q '+(x(z)-6)+' '+(y+9)+' '+x(z)+' '+(y+8),stroke:'#a06b57',fill:'none','data-tie-continuation':'out'}));
   for(const tie of n.tieTicks.filter(t=>t>a&&t<z)){
    voice.append(sv(doc,'path',{d:'M '+(x(tie)-7)+' '+(y+5)+' Q '+x(tie)+' '+(y+12)+' '+(x(tie)+7)+' '+(y+5),stroke:'#a06b57',fill:'none','data-tie-tick':tie}));
   }
   if(attack){
    voice.append(sv(doc,'ellipse',{cx:x(a),cy:y,rx:4.1,ry:2.6,fill:'#613f40',stroke:'#553639','stroke-width':.8}));
    const sign=n.pitch.match(/[♯♭]/)?.[0];
    if(sign)voice.append(sv(doc,'text',{x:x(a)-7,y:y+2,fill:'#62444a','font-size':9,'text-anchor':'middle','data-accidental':sign},sign));
    if(y>baseline+2||y<baseline-25)voice.append(sv(doc,'line',{x1:x(a)-6,x2:x(a)+6,y1:y,y2:y,stroke:'#695648','stroke-width':.8}));
   }
  }
  add('line',{x1:x(end),x2:x(end),y1:baseline-25,y2:baseline+2,stroke:'#77685b'});
  add('text',{x:23,y:top+72,fill:'#6a5042','font-size':9,'font-family':'system-ui'},'音头起音　横线持续　虚线主奏休止　字母固定提示');
 });
 return paper;
}
export function mountPageTurnStudio(canvas,{onPick,onPreview}={}){
 const fallback={available:false,render(){},suspend(){},resume(){}};let ctx;
 try{ctx=canvas.getContext('2d');}catch{return fallback;}if(!ctx)return fallback;
 const doc=canvas.ownerDocument,win=doc.defaultView;let view,pg=0,focus=null,down=null,away=false,hash='';
 const box=()=>({w:canvas.clientWidth,h:canvas.clientHeight,r:canvas.getBoundingClientRect()});
 const seen=b=>!!view&&!away&&!doc.hidden&&!canvas.hidden&&fits(b.w,b.h)&&b.r.bottom>0&&b.r.top<win.innerHeight&&b.r.right>0&&b.r.left<win.innerWidth;
 const project=b=>projectPageTurnStudio(b.w,b.h,view,{page:pg});
 function draw(){
  const b=box();if(!seen(b))return;
  const d=Math.min(2,win.devicePixelRatio||1),w=Math.round(b.w*d),h=Math.round(b.h*d),sig=JSON.stringify([b.w,b.h,d,view.meta.id,
   view.draft.turns,view.page,view.turning,view.hinge,view.tool,view.pending,pg,key(focus)]);
  if(sig===hash)return;
  if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
  ctx.setTransform(w/b.w,0,0,h/b.h,0,0);paint(ctx,project(b),key(focus));hash=sig;
 }
 function preview(v){if(key(v)===key(focus))return;focus=v;onPreview?.(v?.full??v?.label??'');draw();}
 function choose(v){if(v.kind==='page'){pg=v.value;preview(null);draw();return;}preview(null);onPick?.(v.value);draw();}
 function clear(){down=null;preview(null);}
 function hit(e){const b=box();if(!seen(b))return null;const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
  return project(b).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom)??null;}
 canvas.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.isPrimary&&e.button===0){const c=hit(e);down=c?{id:e.pointerId,key:key(c),x:e.clientX,y:e.clientY}:null;}});
 canvas.addEventListener('pointermove',e=>{if(!e.isTrusted)return;if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)down=null;
  if(e.pointerType==='mouse'&&!down)preview(hit(e));});
 canvas.addEventListener('pointerup',e=>{if(!e.isTrusted)return;const c=hit(e),d=down;down=null;if(c&&d?.id===e.pointerId&&d.key===key(c)&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<=8)choose(c);});
 for(const k of ['pointercancel','pointerleave','blur'])canvas.addEventListener(k,clear);
 canvas.addEventListener('keydown',e=>{
  const b=box();if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey||!seen(b))return;
  const g=project(b);
  if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();choose({kind:'page',value:clamp(g.p+(e.key==='PageDown'?1:-1),0,g.pages-1)});return;}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();const i=g.items.findIndex(v=>key(v)===key(focus)),n=clamp(i+(e.key==='ArrowRight'?1:-1),0,g.items.length-1);
   pg=Math.floor(n/g.count);preview(g.items[n]);return;
  }
  if((e.key==='Enter'||e.key===' ')&&focus){e.preventDefault();if(!e.repeat)choose(focus);}
 });
 if(win.IntersectionObserver){const io=new win.IntersectionObserver(draw);io.observe(canvas);}else win.addEventListener('scroll',draw,{passive:true});
 if(win.ResizeObserver){const ro=new win.ResizeObserver(draw);ro.observe(canvas);}else win.addEventListener('resize',draw,{passive:true});
 return {available:true,render(v){const previous=view;view=v;if(previous?.meta.id!==v.meta.id||previous?.hinge!==v.hinge||previous?.tool!==v.tool){pg=0;clear();}draw();},
  suspend(){away=true;clear();},resume(){away=false;draw();}};
}
