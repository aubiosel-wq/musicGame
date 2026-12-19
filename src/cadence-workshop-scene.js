// Projection uses a public clock and only the learner's own markings. Actual
// source events must be explicitly supplied by the controller's notation route.
const NS='http://www.w3.org/2000/svg';
const TICKS=new Set(['promised','actual']);
const CHOICES=new Set(['outcome','grouping']);
const EVENTS=new Set(['bassBefore','bassAt','sopranoBefore','sopranoAt']);
const WORDS={
 promised:'预期到达',actual:'实际收束',outcome:'终止判断',grouping:'乐句归属',
 bassBefore:'低音前证据',bassAt:'低音入点证据',sopranoBefore:'高声部前证据',sopranoAt:'高声部入点证据'
};
const READ={deceptive:'欺骗解决',evaded:'终止回避',backward:'收在前句',forward:'引向后句'};
const LINE={bass:'实际低音',soprano:'高声部',inner:'内声部'};
const ink='#253d56',timber='#f1dbc0',rose='#f0bc97',mint='#afdcd5',paper='#f3e7d2';
const pc=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const P=(x,y)=>({x,y}),int=Number.isInteger,clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const mode=t=>Object.hasOwn(WORDS,t)?t:'promised';
const fits=(w,h)=>w>=245&&h>=486;
const note=n=>int(n)?pc[((n%12)+12)%12]+(Math.floor(n/12)-1):'';
const tickLabel=(m,t)=>m.ticks?.find(x=>x.tick===t)?.label??('格 '+t);
const value=c=>c?.kind==='page'?c.page:c?.[c?.kind];
const cid=c=>c&&c.kind+':'+(value(c)??'_');
const pace=(m,e)=>e.at??e.startTick??e.onsetTick??(Number.isFinite(e.startMs)?Math.round(e.startMs/m.tickMs):null);
const finish=(m,e)=>e.endTick??(Number.isInteger(e.end)&&Number.isInteger(e.at)?e.end:null)??
 (Number.isFinite(e.endMs)?Math.round(e.endMs/m.tickMs):null)??(Number.isInteger(e.length)?pace(m,e)+e.length:null);
function rawEvents(meta,provided){
 const es=Array.isArray(provided)?provided:provided?.events;
 if(!Array.isArray(es))return [];
 // Neutral normalized records, no source augmentation and no grading keys.
 return es.flatMap(e=>{
  const line=e.role??e.line??e.voice,at=pace(meta,e),end=finish(meta,e),midi=e.midi;
  return Object.hasOwn(LINE,line)&&int(at)&&int(end)&&at<end&&at>=0&&end<=meta.tickCount&&int(midi)?
   [{id:String(e.id),line,at,end,midi,note:e.note??note(midi)}]:[];
 });
}
function item(c,kind,selected,meta){
 const obj=c&&typeof c==='object',v=obj?(c[kind]??c.value??c.id):c;
 const label=obj?c.label:null;
 if(kind==='tick'){
  const t=v==null||v===''?null:Number(v);
  return t==null?{kind,tick:null,label:'清空',full:'清空本轨道',selected:selected==null}:
   {kind,tick:t,label:'格 '+t,full:label??tickLabel(meta,t),selected:selected===t};
 }
 const id=v==null||v===''?null:String(v);
 return {kind,[kind]:id,label:id==null?'清空':kind==='choice'?(READ[id]??label??id):id.toUpperCase(),
  full:id==null?'清空本项':label??READ[id]??id.toUpperCase(),selected:(selected??null)===id};
}
export function projectCadenceWorkshop(w,h,view,{page=0,area='choices'}={}){
 const {meta,draft,selection:s={},raw}=view??{},tool=mode(view?.tool);
 if(!meta||!fits(w,h))return {w,h,tool,area,controls:[],items:[],events:[],markers:[],page:0,pages:0};
 const left=33,right=w-25,x=t=>left+t/meta.tickCount*(right-left),markerY={promised:86,actual:145};
 const markers=[...TICKS].map(kind=>{
  const tick=draft?.[kind]??null;
  return {kind,tick,x:tick==null?null:x(tick),y:markerY[kind],shape:kind==='promised'?'diamond':'square'};
 });
 const es=rawEvents(meta,raw),sourceY=(line,m)=>line==='bass'?h*.49-45*(m-37)/38:
  line==='soprano'?h*.64-53*(m-56)/28:h*.56-38*(m-48)/29;
 const events=es.map(e=>({...e,x:x(e.at),x2:x(e.end),y:sourceY(e.line,e.midi)}));
 const kind=TICKS.has(tool)?'tick':CHOICES.has(tool)?'choice':'event';
 let supplied=view?.options;
 if(!Array.isArray(supplied)){
  supplied=kind==='tick'?meta.ticks??[]:kind==='choice'?tool==='outcome'?['deceptive','evaded']:['backward','forward']:[];
 }
 const distinct=[null,...supplied.filter(it=>it!=null)].map(c=>item(c,kind,s[kind],meta)).filter((it,i,a)=>a.findIndex(q=>cid(q)===cid(it))===i)
  .filter(it=>kind!=='tick'||it.tick==null||int(it.tick)&&it.tick>=0&&it.tick<=meta.tickCount);
 const items=supplied.length?distinct:[],compact=kind==='choice'?2:4,pages=Math.max(1,Math.ceil(items.length/compact)),p=clamp(int(page)?page:0,0,pages-1),controls=[];
 const hit=(c,x,y,w=46,h=46)=>controls.push({...c,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
 const row=items.slice(p*compact,(p+1)*compact),gap=kind==='choice'?Math.min(135,(w-20)/2):Math.min(85,(w-26)/4);
 const cw=Math.min(gap-5,kind==='choice'?121:67),pw=Math.min(w*.246,110);
 for(const [i,c] of row.entries())hit(c,w/2+(i-(row.length-1)/2)*gap,h-108,Math.max(46,cw));
 if(p>0)hit({kind:'page',page:p-1,label:'上一页',direction:-1},w*.21,h-47,pw);
 if(p+1<pages)hit({kind:'page',page:p+1,label:'下一页',direction:1},w*.79,h-47,pw);
 return {w,h,tool,area:'choices',controls,items,page:p,pages,compact,events,markers,markerY,left,right,x,hasRaw:es.length>0};
}

function el(doc,t,a={},s=null){
 const n=doc.createElementNS(NS,t);for(const [k,v] of Object.entries(a))n.setAttribute(k,String(v));if(s!=null)n.textContent=s;return n;
}
export function printedCadenceWorkshop(meta,draft,raw=null){
 const description=[];
 if(!meta)return {svg:null,description};
 const source=rawEvents(meta,raw);
 description.push(meta.key+' · '+meta.meter+'/4。每格 '+meta.tickMs+' 毫秒。');
 for(const key of TICKS)description.push(WORDS[key]+'：'+(draft?.[key]==null?'未标记':tickLabel(meta,draft[key])+'（原谱格 '+draft[key]+'）')+'。');
 for(const key of CHOICES)if(draft?.[key]!=null)description.push(WORDS[key]+'：'+(READ[draft[key]]??'未选')+'。');
 for(const key of EVENTS)if(draft?.[key]!=null)description.push(WORDS[key]+'：'+String(draft[key]).toUpperCase()+'。');
 for(const e of source)description.push(LINE[e.line]+' '+e.id.toUpperCase()+' · '+e.note+' · 原谱格 '+e.at+'–'+e.end+'。');
 if(typeof document==='undefined')return {svg:null,description};
 const W=359,H=source.length?274:171,root=el(document,'svg',{viewBox:'0 0 '+W+' '+H,'aria-hidden':'true',xmlns:NS});
 const draw=(t,a,s)=>root.append(el(document,t,a,s));
 const tx=(s,x,y,c=ink,z=12,align='middle')=>draw('text',{x,y,fill:c,'text-anchor':align,'font-size':z,'font-family':'system-ui,sans-serif','font-weight':680},s);
 const x=t=>34+t/meta.tickCount*296,bar=meta.tickCount/meta.barCount;
 draw('rect',{x:7,y:7,width:345,height:H-14,rx:11,fill:paper,stroke:'#818e98'});
 tx('两支标记 / 原谱时钟',179,26,ink,12);
 for(let i=0;i<=meta.barCount;i++){
  const t=i*bar;draw('line',{x1:x(t),x2:x(t),y1:33,y2:146,stroke:'#93a2a9','stroke-width':.73,'stroke-dasharray':'3 3'});
  tx(String(t),x(t),40,ink,9);
 }
 for(const [i,k] of [...TICKS].entries()){
  const y=72+i*52,color=i===0?'#7a4e35':'#346269',t=draft?.[k]??null;
  tx(WORDS[k],34,y-12,color,10,'start');
  draw('line',{x1:x(0),x2:x(meta.tickCount),y1:y,y2:y,stroke:color,'stroke-width':1,'stroke-opacity':.55});
  if(t!=null){
   const p=x(t),points=i===0?[[p,y-6],[p+6,y],[p,y+6],[p-6,y]]:[[p-5,y-5],[p+5,y-5],[p+5,y+5],[p-5,y+5]];
   draw('path',{d:'M '+points.map(q=>q.join(' ')).join(' L ')+' Z',fill:color,stroke:color,'data-marker':k,'data-tick':t});
   tx('格 '+t,clamp(p,49,315),y+16,color,9.7);
  }
 }
 if(source.length){
  tx('仅记谱模式显示固定原谱',179,161,ink,10);
  const v=(l,m)=>l==='bass'?206-(m-37)*1.27:l==='soprano'?250-(m-55)*1.48:226-(m-48)*1.10;
  for(const e of source){
   const y=v(e.line,e.midi),color=e.line==='bass'?'#355d67':e.line==='soprano'?'#805234':'#796b88';
   const ev=el(document,'g',{'data-event':e.id,'data-line':e.line,'data-at':e.at,'data-end':e.end,'data-midi':e.midi});
   ev.append(el(document,'path',{d:'M '+x(e.at)+' '+y+' H '+x(e.end),stroke:color,'stroke-width':1.7,'stroke-linecap':'round'}));
   ev.append(el(document,'ellipse',{cx:x(e.at),cy:y,rx:2.35,ry:1.83,fill:color,stroke:color}));
   root.append(ev);
  }
 }
 return {svg:root,description};
}

function line(ctx,arr,color,w=1){
 ctx.beginPath();ctx.moveTo(arr[0].x,arr[0].y);for(const p of arr.slice(1))ctx.lineTo(p.x,p.y);
 ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();
}
function poly(ctx,arr,fill,stroke=null,w=1){
 ctx.beginPath();ctx.moveTo(arr[0].x,arr[0].y);for(const p of arr.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();
 ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}
}
function rounded(ctx,x,y,w,h,r,fill,stroke=null,sw=1){
 ctx.beginPath();if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
 ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=sw;ctx.stroke();}
}
function dot(ctx,x,y,rx,ry,fill,stroke=null,w=1){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}
}
function text(ctx,s,x,y,color=timber,z=12,w=650,align='center',max=null){
 ctx.font=w+' '+z+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
 if(max==null)ctx.fillText(s,x,y);else ctx.fillText(s,x,y,max);
}
function backdrop(ctx,g){
 const {w,h}=g,k=ctx.createLinearGradient(0,0,0,h);
 k.addColorStop(0,'#476979');k.addColorStop(.34,'#2b465e');k.addColorStop(1,'#192843');
 ctx.fillStyle=k;ctx.fillRect(0,0,w,h);
 const l=ctx.createRadialGradient(w*.52,100,2,w*.52,112,w*.7);
 l.addColorStop(0,'#bdc8a95a');l.addColorStop(1,'#ccb39200');ctx.fillStyle=l;ctx.fillRect(0,0,w,h);
 const a=180,b=h-150;
 poly(ctx,[P(w*.24,a),P(w*.76,a),P(w-6,b),P(6,b)],'#b0c3ab25','#d4ceae66');
 for(let i=1;i<9;i++){
  const x=i/9;line(ctx,[P(w*.24+w*.52*x,a),P(6+(w-12)*x,b)],'#c5d4c43c');
 }
 for(const p of [.21,.43,.66,1]){
  const y=a+(b-a)*p;line(ctx,[P(w*.24*(1-p)+6*p,y),P(w*.76*(1-p)+(w-6)*p,y)],'#a5c2bd72');
 }
 rounded(ctx,7,h-150,w-14,142,12,'#14263ca8','#859ca5');
 // Architectural bay caps are equally placed around the public bar clock.
 const px=w*.07,rx=w-px;
 line(ctx,[P(px,a-12),P(px,198)],'#dfdbc879',1.6);line(ctx,[P(rx,a-12),P(rx,198)],'#dfdbc879',1.6);
}
function drawMarks(ctx,g,meta){
 const {w,left,right,x,markers}=g,bar=meta.tickCount/meta.barCount;
 text(ctx,'一条原谱时钟 · 两个可独立写入的落点',w/2,23,'#f6e2c8',11,700,'center',w-22);
 const tickStroke='#add1cf85';
 for(const {kind,tick,x:mx,y} of markers){
  const expected=kind==='promised',color=expected?rose:mint,fill=expected?'#815d59':'#456f72';
  poly(ctx,[P(left-3,y-4),P(right+3,y-4),P(right+11,y+11),P(left-11,y+11)],fill,'#e0d2b28a',1.1);
  poly(ctx,[P(left-11,y+11),P(right+11,y+11),P(right+11,y+16),P(left-11,y+16)],'#18364a','#9ebeb183');
  text(ctx,(expected?'◆ ':'■ ')+WORDS[kind],left+1,y-20,color,11,690,'left');
  for(let t=0;t<=meta.tickCount;t+=2){
   const px=x(t),b=t%bar===0;
   line(ctx,[P(px,y+2),P(px,y+(b?10:6))],b?color:tickStroke,b?1.2:.8);
  }
  if(tick!=null){
   const shape=expected?[P(mx,y-8),P(mx+7,y-1),P(mx,y+7),P(mx-7,y-1)]:
    [P(mx-6,y-7),P(mx+6,y-7),P(mx+6,y+6),P(mx-6,y+6)];
   poly(ctx,shape,color,'#fff4d5',1.25);
   text(ctx,'格 '+tick,clamp(mx,left+9,right-9),y+24,color,10.5,710);
  }
 }
 ctx.setLineDash([2,4]);
 for(let b=0;b<=meta.barCount;b++){const px=x(b*bar);line(ctx,[P(px,53),P(px,171)],'#adc3c7a0',.85);}
 ctx.setLineDash([]);
}
function drawEvidence(ctx,g,view){
 const {w,h,left,right,events,hasRaw}=g;
 if(!hasRaw){
  const top=207,bottom=h-176,center=(bottom+top)*.5;
  // There are no route-dependent marks or gaps in a blind canvas.
  const guideX=w*.5;
  poly(ctx,[P(w*.34,top),P(w*.66,top),P(w*.7,center+8),P(w*.30,center+8)],'#5d778065','#c2cdb384');
  line(ctx,[P(guideX,top+6),P(guideX,center+46)],'#c3cdb4ad',1);
  const label='原谱轨迹未展开';
  rounded(ctx,w*.14,center+10,w*.72,48,9,'#253e53','#9db6b0');
  text(ctx,label,guideX,center+26,'#e3dcc0',12.2,700);
  text(ctx,'先完整听源声，也可明确改用谱面',guideX,center+45,'#d2ded6',9.8,580,'center',w*.68);
  return;
 }
 text(ctx,'明确展谱 · 原始声部不随草稿改变',w/2,199,'#e9e8d3',10.9,680);
 const selected=new Set([...EVENTS].map(k=>view.draft?.[k]).filter(Boolean));
 const picked=view.selection?.event;
 for(const [l,y,color] of [['bass',h*.49,mint],['soprano',h*.64,rose]]){
  line(ctx,[P(left,y+2),P(right,y+2)],'#d8ddc185',1);
  text(ctx,LINE[l],left+2,y+12,color,10,650,'left');
 }
 for(const e of events){
  const color=e.line==='bass'?mint:e.line==='soprano'?rose:'#c4b5d6',active=selected.has(e.id),focused=picked===e.id;
  line(ctx,[P(e.x+2,e.y+2),P(e.x2+2,e.y+2)],'#132b47c4',active?4:3);
  line(ctx,[P(e.x,e.y),P(e.x2,e.y)],color,active?2.9:1.65);
  dot(ctx,e.x,e.y,2.5,2.15,color,focused?'#fff0c8':null,1.1);
  if(active)dot(ctx,e.x,e.y,4.1,3.7,'#cdd6ac2b',color,.65);
  if(e.line!=='inner'&&(e.x2-e.x>=25||active||focused))text(ctx,e.note,e.x+6,e.y-7,color,8.7,650);
 }
}
function drawButtons(ctx,g,focus){
 const {w,h,items,tool,page,pages}=g;
 text(ctx,WORDS[tool]+' · '+(items.length?'只预选，不写入':'暂无可选证据'),w/2,h-139,'#e3ebde',11,730);
 for(const c of g.controls){
  const selected=c.selected,on=cid(c)===focus;
  const fill=selected?'#f8d19f':c.kind==='page'?'#344d63':'#49637a';
  rounded(ctx,c.left+1,c.top+1,c.w-2,c.h-2,8,fill,on?'#ffedc6':selected?'#f7e4ba':'#a9becb',on?2.55:1);
  if(selected)line(ctx,[P(c.left+12,c.bottom-7),P(c.right-12,c.bottom-7)],'#533d44ac',1.2);
  text(ctx,c.label,c.x,c.y,selected?'#263b4d':'#fff1db',c.label.length>4?10.7:12.2,705,'center',c.w-5);
 }
 if(!items.length)text(ctx,'先完成全段原声或明确打开谱面',w/2,h-103,'#bcd1d5',10.7,620,'center',w-23);
 text(ctx,pages>1?(page+1)+' / '+pages:'用上方「写入」确认',w/2,h-47,'#e3e4d9',10.4,665);
 text(ctx,'草稿不会改变原声音符',w/2,h-14,'#b8c9cd',9.6,595);
}
function paint(ctx,w,h,v,ui,focus){
 const g=projectCadenceWorkshop(w,h,v,ui);if(!g.markers.length)return;
 backdrop(ctx,g);drawMarks(ctx,g,v.meta);drawEvidence(ctx,g,v);drawButtons(ctx,g,focus);
}
function publication(c){return {kind:c.kind,[c.kind]:value(c)};}
function previewText(c,v){
 if(c.kind==='page')return c.label;
 const tool=mode(v.tool);
 return WORDS[tool]+' · '+(c.full??c.label)+'（回车只预选）';
}
export function mountCadenceWorkshop(canvas,{onPick,onPreview}={}){
 const fallback={available:false,render(){},suspend(){},resume(){},dispose(){}};
 if(!canvas?.getContext)return fallback;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return fallback;}if(!ctx)return fallback;
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let view=null,ui={page:0,area:'choices'},focus=null,down=null,hash='',suspended=false,dead=false;
 const box=()=>({w:canvas.clientWidth,h:canvas.clientHeight,r:canvas.getBoundingClientRect()});
 const visible=({w,h,r})=>!!view?.meta&&!dead&&!suspended&&!canvas.hidden&&!doc.hidden&&fits(w,h)&&r.bottom>0&&r.top<win.innerHeight&&r.right>0&&r.left<win.innerWidth;
 function draw(){
  const b=box();if(!visible(b))return;
  const {w,h}=b,scale=Math.min(2,win.devicePixelRatio||1),{meta,draft,selection,raw,options}=view;
  const tag=JSON.stringify([w,h,scale,meta.id,view.tool,selection,ui,cid(focus),
   Object.keys(WORDS).map(k=>draft?.[k]),options,rawEvents(meta,raw)]);
  if(hash===tag)return;hash=tag;
  const sw=Math.round(w*scale),sh=Math.round(h*scale);
  if(canvas.width!==sw)canvas.width=sw;if(canvas.height!==sh)canvas.height=sh;
  ctx.setTransform(sw/w,0,0,sh/h,0,0);paint(ctx,w,h,view,ui,cid(focus));
 }
 function projection(){
  const b=box();return visible(b)?projectCadenceWorkshop(b.w,b.h,view,ui):null;
 }
 function hit(e){
  const b=box();if(!visible(b))return null;
  const g=projectCadenceWorkshop(b.w,b.h,view,ui),
   x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
  return g.controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom)??null;
 }
 function preview(c){
  if(cid(c)===cid(focus))return;focus=c;
  onPreview?.(c?{...publication(c),text:previewText(c,view)}:{kind:'clear',text:''});draw();
 }
 function align(){
  const g=projection();if(!g)return;
  const i=g.items.findIndex(c=>c.selected);ui={...ui,page:i<0?0:Math.floor(i/g.compact)};
 }
 function page(i,back=false){
  const g=projection();if(!g)return;
  i=clamp(i,0,g.pages-1);if(i===g.page)return;
  ui={...ui,page:i};preview(g.items[Math.min(g.items.length-1,i*g.compact+(back?g.compact-1:0))]??null);draw();
 }
 function choose(c){
  if(c.kind==='page'){page(c.page,c.direction<0);return;}
  preview(null);onPick?.(publication(c));draw();
 }
 const cancel=()=>{down=null;};
 const onDown=e=>{
  if(!e.isTrusted||!e.isPrimary||e.button!==0)return;
  const c=hit(e);down=c?{id:e.pointerId,key:cid(c),x:e.clientX,y:e.clientY}:null;
 };
 const onMove=e=>{
  if(!e.isTrusted)return;
  if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)cancel();
  if(e.pointerType==='mouse'&&!down)preview(hit(e));
 };
 const onUp=e=>{
  if(!e.isTrusted)return;
  const c=hit(e),p=down;cancel();
  if(c&&p?.id===e.pointerId&&p.key===cid(c)&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8)choose(c);
 };
 const blur=()=>{cancel();preview(null);};
 const onKey=e=>{
  if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey||!visible(box()))return;
  const k=e.key,g=projection(),row=g.items;
  if(k==='PageUp'||k==='PageDown'){e.preventDefault();page(g.page+(k==='PageDown'?1:-1),k==='PageUp');return;}
  if(k==='ArrowLeft'||k==='ArrowRight'){
   e.preventDefault();if(!row.length)return;
   let i=row.findIndex(c=>cid(c)===cid(focus));if(i<0)i=row.findIndex(c=>c.selected);if(i<0)i=g.page*g.compact;
   i=clamp(i+(k==='ArrowRight'?1:-1),0,row.length-1);ui={...ui,page:Math.floor(i/g.compact)};preview(row[i]);return;
  }
  if((k==='Enter'||k===' ')&&focus){e.preventDefault();if(!e.repeat)choose(focus);}
 };
 const events={pointerdown:onDown,pointermove:onMove,pointerup:onUp,pointercancel:cancel,pointerleave:blur,keydown:onKey,blur};
 for(const [event,fn] of Object.entries(events))canvas.addEventListener(event,fn);
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(draw):null;
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
 if(io)io.observe(canvas);else win.addEventListener('scroll',draw,{passive:true});
 if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 return {available:true,render(next){
  const old=view;view=next;
  if(old?.meta?.id!==next?.meta?.id||old?.tool!==next?.tool){ui={page:0,area:'choices'};preview(null);cancel();align();}
  else if(JSON.stringify(old?.selection)!==JSON.stringify(next?.selection)||
   JSON.stringify(old?.options)!==JSON.stringify(next?.options)){cancel();align();}
  draw();
 },suspend(){suspended=true;blur();},resume(){suspended=false;draw();},dispose(){
  dead=true;cancel();io?.disconnect();ro?.disconnect();
  for(const [event,fn] of Object.entries(events))canvas.removeEventListener(event,fn);
  if(!io)win.removeEventListener('scroll',draw);if(!ro)win.removeEventListener('resize',draw);
 }};
}
