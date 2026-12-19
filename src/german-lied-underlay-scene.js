// A score projection. It receives immutable public notation and the learner's
// draft, not solutions, playback clocks, or a graded stress category.
const SVG='http://www.w3.org/2000/svg';
const pads={index:'谱位／单词',value:'音节／讨论点',anchor:'重音起音'};
const toolAreas={underlay:['index','value'],stress:['index','value','anchor'],phrase:['value']};
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),minSize=(w,h)=>w>=245&&h>=480;
const get=(list,id)=>list.find(x=>x.id===id);
export const noteName=midi=>NAMES[((midi%12)+12)%12]+(Math.floor(midi/12)-1);
export const tickName=(meta,t)=>{
 const bar=meta.beatTicks*meta.meter,inner=t%bar,sub=inner%meta.beatTicks;
 return '第 '+(Math.floor(t/bar)+(meta.firstMeasure??1))+' 小节第 '+(Math.floor(inner/meta.beatTicks)+1)+' 拍'+(sub?'＋'+sub+' 格':'');
};
const slotLabel=(meta,n,i)=>'谱位 '+(i+1)+' · '+tickName(meta,n.at)+' · '+(n.attack?'起音 ':'只续响 ')+noteName(n.midi);
const syllables=meta=>meta.words.flatMap(w=>w.syllables);
export const syllableText=(meta,id)=>id==='hold'?'续响':get(syllables(meta),id)?.text??'未写';
export function editorChoices(meta,tool,index){
 const list=meta.noteSlots,word=meta.words[index],bare=(value,label,short=label)=>({value,label,short});
 const indexRows=tool==='underlay'?list.map((n,i)=>bare(i,slotLabel(meta,n,i),'位 '+(i+1))):
  tool==='stress'?meta.words.flatMap((w,i)=>w.stressRequired===false?[]:[bare(i,w.text+' · '+w.gloss,w.text)]):[];
 const clear=bare(null,'清空选择','清空');
 const valueRows=tool==='underlay'?[clear,...syllables(meta).map(s=>bare(s.id,s.text)),bare('hold','不重新起音（续响）','续响')]:
  tool==='stress'?[clear,...(word?.syllables??[]).map(s=>bare(s.id,s.text))]:
  [clear,...meta.phraseChoices.map((p,i)=>bare(p.id,p.label,'讨论 '+(i+1)))];
 const anchorRows=tool==='stress'?[clear,...list.flatMap((n,i)=>n.attack?[bare(n.id,slotLabel(meta,n,i),'位 '+(i+1))]:[])]:[];
 return {index:indexRows,value:valueRows,anchor:anchorRows};
}
const code=c=>c&&(c.kind+':'+(c.kind==='area'?c.area:c.kind==='page'?c.page:c.value??'_'));
export function projectLiedUnderlay(w,h,view,{page=0,area}={}){
 const {meta,tool='underlay',draft,selection={}}=view??{};
 if(!meta||!minSize(w,h))return {w,h,notes:[],controls:[],items:[],page:0,pages:0};
 const areas=toolAreas[tool]??toolAreas.underlay;
 area=areas.includes(area)?area:areas[0];
 const left=26,right=w-21,x=t=>left+t/meta.tickCount*(right-left);
 const lo=Math.min(...meta.noteSlots.map(n=>n.midi))-2,hi=Math.max(...meta.noteSlots.map(n=>n.midi))+2;
 const notes=meta.noteSlots.map((n,i)=>({id:n.id,index:i,at:n.at,end:n.end,x:x(n.at),x2:x(n.end),y:201-(n.midi-lo)/(hi-lo)*66,
  attack:n.attack,midi:n.midi,symbol:syllableText(meta,draft?.underlay?.[i]),assigned:draft?.underlay?.[i]!=null,
  focused:tool==='underlay'?selection.index===i:tool==='stress'&&selection.anchor===n.id,
  stresses:meta.words.flatMap((word,j)=>draft?.stresses?.[j]?.slotId===n.id?[word.text]:[])}));
 const lists=editorChoices(meta,tool,selection.index),items=(lists[area]??[]).map(o=>({...o,kind:area,selected:o.value===(selection[area]??null)}));
 const stride=4,pages=Math.max(1,Math.ceil(items.length/stride)),p=clamp(Number.isInteger(page)?page:0,0,pages-1),controls=[];
 const add=(o,cx,cy,dw,dh)=>controls.push({...o,x:cx,y:cy,w:dw,h:dh,left:cx-dw/2,right:cx+dw/2,top:cy-dh/2,bottom:cy+dh/2});
 const tw=Math.min(126,(w-24)/areas.length-5);
 areas.forEach((a,i)=>add({kind:'area',area:a,label:pads[a],short:pads[a],selected:a===area},w/2+(i-(areas.length-1)/2)*(tw+6),h-155,tw,44));
 const pack=items.slice(p*stride,(p+1)*stride),dw=Math.min((w-30)/4-2,106),gap=dw+5;
 pack.forEach((o,i)=>add(o,w/2+(i-(pack.length-1)/2)*gap,h-98,dw,45));
 const pw=Math.min(102,w*.24);
 if(p>0)add({kind:'page',page:p-1,label:'上一页',short:'上一页'},w*.2,h-41,pw,44);
 if(p+1<pages)add({kind:'page',page:p+1,label:'下一页',short:'下一页'},w*.8,h-41,pw,44);
 // The spatial note itself is a pointer target only when all its minimum-
 // sized hit boxes fit independently. The larger paged rail is always available.
 const directNotes=tool==='underlay'?notes:tool==='stress'?notes.filter(n=>n.attack):[];
 if(w>=620&&directNotes.every((n,i)=>n.x>=22&&n.x<=w-22&&(i===0||n.x-directNotes[i-1].x>=44))){
  for(const n of directNotes)add({kind:tool==='stress'?'anchor':'index',value:tool==='stress'?n.id:n.index,
    label:slotLabel(meta,meta.noteSlots[n.index],n.index),surface:'track'},n.x,n.y,44,44);
 }
 return {w,h,meta,tool,area,areas,left,right,x,notes,items,stride,page:p,pages,controls};
}
function shape(ctx,pts,fill,stroke,lw=1){ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke();}}
function segment(ctx,points,color,width=1){shape(ctx,points,null,color,width);}
function label(ctx,s,x,y,color='#fff0db',size=12,align='center',max){
 ctx.fillStyle=color;ctx.font='650 '+size+'px system-ui,"Noto Sans SC",sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';
 if(max)ctx.fillText(s,x,y,max);else ctx.fillText(s,x,y);
}
function panel(ctx,x,y,w,h,color,edge){
 ctx.beginPath();if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,8);else ctx.rect(x,y,w,h);
 ctx.fillStyle=color;ctx.fill();ctx.lineWidth=1;ctx.strokeStyle=edge;ctx.stroke();
}
function scene(ctx,g,focus){
 const {w,h,meta,notes,x,left,right}=g;if(!g.controls.length)return;
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#44394f');bg.addColorStop(.57,'#2b2d42');bg.addColorStop(1,'#201a33');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const gl=ctx.createRadialGradient(w*.54,110,8,w*.54,110,w*.65);gl.addColorStop(0,'#dfab7670');gl.addColorStop(1,'#b6866700');
 ctx.fillStyle=gl;ctx.fillRect(0,0,w,h);
 const horizon=103,platform=268,floor=h-188;
 shape(ctx,[[w*.25,horizon],[w*.75,horizon],[w-11,floor],[11,floor]],'#78627858','#bf9b986c');
 for(let i=1;i<8;i++)segment(ctx,[[w*.25+i*w*.50/8,horizon],[11+i*(w-22)/8,floor]],'#ba96ba5c');
 for(const p of [.20,.46,.76,1]){const y=horizon+(floor-horizon)*p;segment(ctx,[[w*.25*(1-p)+11*p,y],[w*.75*(1-p)+(w-11)*p,y]],'#d0abb45e');}
 shape(ctx,[[left-10,222],[right+10,222],[right+16,platform],[left-16,platform]],'#463955','#cfad9c');
 shape(ctx,[[left-16,platform],[right+16,platform],[right+16,platform+12],[left-16,platform+12]],'#2a293f','#9f8ea9');
 label(ctx,'谱面的时钟从不移动',w/2,37,'#ffd59f',13);
 label(ctx,'◇ 起音　— 持续　◆ 你写入的词重音',w/2,62,'#ebe1dc',10,'center',w-19);
 segment(ctx,[[left,113],[right,113]],'#ffd7a3b5');
 for(let t=0;t<=meta.tickCount;t++){
  const start=t%(meta.beatTicks*meta.meter)===0,a=x(t);
  segment(ctx,[[a,113],[a,121+(start?5:0)]],start?'#f0c491':'#ad99aa');
  if(start||t===meta.tickCount)label(ctx,String(t),a,98,'#f2d5bd',10);
 }
 if(notes[0]?.at>0){
  const xx=x(notes[0].at/2);
  ctx.setLineDash([3,3]);segment(ctx,[[left,158],[x(notes[0].at),158]],'#e3c49cbf',1.2);ctx.setLineDash([]);
  label(ctx,'休止',xx,148,'#f4dac4',9.5,'center',Math.max(18,x(notes[0].at)-left));
 }
 for(const n of notes){
  const tone=n.focused?'#f9d39c':n.attack?'#dbba9c':'#9fbdbb';
  segment(ctx,[[n.x,n.y+3],[n.x,230]],'#caa2aa55');
  segment(ctx,[[n.x,n.y],[n.x2,n.y]],tone,n.focused?4:2.5);
  const target=g.controls.find(c=>c.surface==='track'&&c.x===n.x);
  if(target&&code(target)===focus)panel(ctx,target.left+1,target.top+1,42,42,'#553e56a6','#ffe0af');
  if(n.attack)shape(ctx,[[n.x,n.y-5],[n.x+5,n.y],[n.x,n.y+5],[n.x-5,n.y]],'#4e354b',tone,1.5);
  if(n.stresses.length)shape(ctx,[[n.x,n.y-21],[n.x+6,n.y-15],[n.x,n.y-9],[n.x-6,n.y-15]],'#9ce7d2','#d9fff1');
  label(ctx,String(n.index+1),n.x,237,n.focused?'#fbe2ac':'#e5c4ac',10);
  if(n.assigned)label(ctx,n.symbol,clamp(n.x,36,w-31),256,'#9de8db',11,'center',35);
 }
 label(ctx,g.tool==='stress'?'重音架 · 音节身份与起音位置分开':g.tool==='phrase'?'讨论架 · 不计入自动评分':'字桥 · 先选实体谱位，再写入音节',w/2,h-199,'#f5d2a8',11,'center',w-20);
 panel(ctx,8,h-182,w-16,174,'#26243ce8','#a0869e');
 for(const c of g.controls){
  if(c.surface==='track')continue;
  const selected=c.selected,color=selected?'#ffdb9e':code(c)===focus?'#785e74':'#40354f';
  panel(ctx,c.left+1,c.top+1,c.w-2,c.h-2,color,code(c)===focus?'#ffddac':selected?'#fff0c3':'#978599');
  label(ctx,c.short,c.x,c.y,selected?'#362740':'#fff2df',c.short.length>6?9.5:11.5,'center',c.w-7);
 }
 label(ctx,g.pages>1?(g.page+1)+' / '+g.pages:'上方确认写入',w/2,h-40,'#e9cfae',10);
}
function sv(doc,tag,attrs={},text){
 const n=doc.createElementNS(SVG,tag);
 for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!=null)n.textContent=text;
 return n;
}
export function printedLiedUnderlay(meta,draft,doc=document){
 const W=360,H=186,x=t=>31+t/meta.tickCount*302,low=Math.min(...meta.noteSlots.map(n=>n.midi))-2,high=Math.max(...meta.noteSlots.map(n=>n.midi))+2;
 const paper=sv(doc,'svg',{viewBox:'0 0 '+W+' '+H,'aria-hidden':'true'});
 const add=(tag,a,s)=>{const e=sv(doc,tag,a,s);paper.append(e);return e;};
 add('rect',{x:6,y:6,width:348,height:H-12,rx:11,fill:'#f5eade',stroke:'#a491ac'});
 const txt=(text,cx,cy,size=11,fill='#372945')=>add('text',{x:cx,y:cy,'text-anchor':'middle','font-size':size,fill,'font-family':'system-ui,sans-serif','font-weight':'650'},text);
 txt('原谱固定 · 源音符与已写入的音节',180,29,12);
 for(let t=0;t<=meta.tickCount;t+=meta.beatTicks){
  add('line',{x1:x(t),x2:x(t),y1:49,y2:164,stroke:'#bdaec0','stroke-dasharray':'2 4',opacity:.75});txt(t,x(t),45,9);
 }
 const initial=meta.noteSlots[0]?.at??0;
 if(initial){
  add('path',{d:'M '+x(0)+' 113 H '+x(initial),stroke:'#8d6a73','stroke-width':1.4,'stroke-dasharray':'3 3','data-source-rest':'initial','data-from':0,'data-to':initial});
  txt('休止',x(initial/2),103,8.5);
 }
 meta.noteSlots.forEach((n,i)=>{
  const y=116-(n.midi-low)/(high-low)*49,
   g=add('g',{'data-note-id':n.id,'data-source-at':n.at,'data-source-end':n.end,'data-midi':n.midi,'data-attack':String(n.attack)});
  g.append(sv(doc,'line',{x1:x(n.at),x2:x(n.end),y1:y,y2:y,stroke:n.attack?'#69436d':'#437873','stroke-width':3,'stroke-linecap':'round'}));
  if(n.attack)g.append(sv(doc,'circle',{cx:x(n.at),cy:y,r:4,fill:'#f5dfc2',stroke:'#684371','stroke-width':1.2}));
  if(draft.underlay[i]!=null){
   const t=txt(syllableText(meta,draft.underlay[i]),clamp(x(n.at),24,336),149,10,'#235a56');
   t.setAttribute('data-underlay-slot',n.id);t.setAttribute('data-syllable',draft.underlay[i]);
  }
  const count=draft.stresses.filter(v=>v?.slotId===n.id).length;
  if(count){
   const xx=x(n.at),yy=y-14;
   const mark=add('path',{d:'M '+xx+' '+(yy-5)+' L '+(xx+5)+' '+yy+' L '+xx+' '+(yy+5)+' L '+(xx-5)+' '+yy+' Z',
    fill:'#41837c',stroke:'#214c48','data-stress-at':n.id,'data-count':count});
   mark.setAttribute('aria-hidden','true');
  }
 });
 txt('没有新起音的持续段不画新音头',180,171,9,'#5c4a66');
 return paper;
}
export function mountLiedUnderlay(canvas,{onPick,onPreview}={}){
 const fallback={available:false,render(){},suspend(){},resume(){}};
 let ctx;try{ctx=canvas.getContext('2d');}catch{return fallback;}if(!ctx)return fallback;
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let view,area='index',page=0,focus=null,down=null,away=false,hash='';
 const box=()=>({w:canvas.clientWidth,h:canvas.clientHeight,rect:canvas.getBoundingClientRect()});
 const seen=b=>!away&&!doc.hidden&&!canvas.hidden&&!!view&&minSize(b.w,b.h)&&b.rect.bottom>0&&b.rect.top<win.innerHeight&&b.rect.left<win.innerWidth&&b.rect.right>0;
 const project=b=>projectLiedUnderlay(b.w,b.h,view,{area,page});
 function draw(){
  const b=box();if(!seen(b))return;
  const scale=Math.min(2,win.devicePixelRatio||1),ww=Math.round(b.w*scale),hh=Math.round(b.h*scale),
   tag=JSON.stringify([ww,hh,view.meta.id,view.tool,view.draft.underlay,view.draft.stresses,view.draft.phrase,view.selection,area,page,code(focus)]);
  if(hash===tag)return;
  if(canvas.width!==ww)canvas.width=ww;if(canvas.height!==hh)canvas.height=hh;
  ctx.setTransform(ww/b.w,0,0,hh/b.h,0,0);scene(ctx,project(b),code(focus));hash=tag;
 }
 function preview(c){
  if(code(c)===code(focus))return;
  focus=c;onPreview?.(c?c.label:'');draw();
 }
 function pick(c){
  if(c.kind==='area'){area=c.area;page=0;focus=null;onPreview?.('');draw();return;}
  if(c.kind==='page'){page=c.page;focus=null;onPreview?.('');draw();return;}
  preview(null);onPick?.({kind:c.kind,value:c.value});draw();
 }
 const hit=e=>{
  const b=box();if(!seen(b))return null;
  const x=e.clientX-b.rect.left-canvas.clientLeft,y=e.clientY-b.rect.top-canvas.clientTop;
  return project(b).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom)??null;
 };
 function cancel(){down=null;preview(null);}
 canvas.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.isPrimary&&e.button===0){const c=hit(e);down=c?{id:e.pointerId,key:code(c),x:e.clientX,y:e.clientY}:null;}});
 canvas.addEventListener('pointermove',e=>{
  if(!e.isTrusted)return;
  if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)down=null;
  if(e.pointerType==='mouse'&&!down)preview(hit(e));
 });
 canvas.addEventListener('pointerup',e=>{
  if(!e.isTrusted)return;
  const c=hit(e),old=down;down=null;
  if(c&&old?.id===e.pointerId&&old.key===code(c)&&Math.hypot(e.clientX-old.x,e.clientY-old.y)<=8)pick(c);
 });
 for(const name of ['pointercancel','pointerleave','blur'])canvas.addEventListener(name,cancel);
 canvas.addEventListener('keydown',e=>{
  const b=box();if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey||!seen(b))return;
  const g=project(b),areaKey={1:'index',2:'value',3:'anchor'}[e.key];
  if(areaKey&&g.areas.includes(areaKey)){e.preventDefault();pick({kind:'area',area:areaKey});return;}
  if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();pick({kind:'page',page:clamp(g.page+(e.key==='PageDown'?1:-1),0,g.pages-1)});return;}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault();if(!g.items.length)return;
   let i=g.items.findIndex(v=>code(v)===code(focus));if(i<0)i=g.page*g.stride+(e.key==='ArrowRight'?-1:0);
   i=clamp(i+(e.key==='ArrowRight'?1:-1),0,g.items.length-1);page=Math.floor(i/g.stride);preview(g.items[i]);return;
  }
  if((e.key==='Enter'||e.key===' ')&&focus){e.preventDefault();if(!e.repeat)pick(focus);}
 });
 if(win.IntersectionObserver){const observer=new win.IntersectionObserver(draw);observer.observe(canvas);}
 else win.addEventListener('scroll',draw,{passive:true});
 if(win.ResizeObserver){const observer=new win.ResizeObserver(draw);observer.observe(canvas);}
 else win.addEventListener('resize',draw,{passive:true});
 return {available:true,render(next){
  const previous=view;view=next;
  if(previous?.meta.id!==next.meta.id||previous?.tool!==next.tool){
   area=(toolAreas[next.tool]??toolAreas.underlay)[0];page=0;focus=null;down=null;onPreview?.('');
  }else if(previous?.selection.index!==next.selection.index&&area!=='index'){focus=null;page=0;down=null;onPreview?.('');}
  draw();
 },suspend(){away=true;cancel();},resume(){away=false;draw();}};
}
