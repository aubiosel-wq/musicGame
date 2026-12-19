// The scene consumes only the four public gates and the user's draft.
// Keep actual bass height separate from octave-invariant root dial position.
const NS='http://www.w3.org/2000/svg';
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const STRIDE=4,ROLES={bass:'实音低音',root:'根音音级'},REL={same:'相同',moves:'移动'};
const PAIR=['I','II'];
const n=x=>Number.isInteger(x),clamp=(value,a,b)=>Math.min(b,Math.max(a,value));
const pc=m=>((m%12)+12)%12, nm=(m,s)=>n(m)?(s??NAMES[pc(m)])+(Math.floor(m/12)-1):'未写';
const relation=(v)=>REL[v]??'未写';
const role=(v)=>v==='root'?'root':'bass';
const tool=(v)=>v==='relations'?'relations':'pins';
const id=c=>c&&[c.kind,c.role??c.area??c.slot??c.pair??c.midi??c.relation??c.page??'-'].join(':');
const P=(x,y)=>({x,y});
const position=(meta,i)=>meta.slots[i]?.label??('第 '+(i+1)+' 个位置');
const pairLabel=(meta,i)=>meta.pairs[i]?.label??('比较 '+PAIR[i]);
const pinStyle={bass:'#a9debe',root:'#f3cd80'};
const sizeOK=(w,h)=>w>=247&&h>=486;
const vec=(obj,k)=>Array.isArray(obj?.[k])?obj[k]:[];
const areaKey=i=>({1:'role',2:'context',3:'choice'})[i];
function selectRoot(pitches,selection){
 if(!pitches.length)return [];
 const old=selection.midi;
 const sets=Array.from({length:12},(_,c)=>pitches.filter(p=>pc(p)===c));
 // Preserve an already selected representative register when using the dial.
 // The explicit native pitch selector can choose a different hearing octave.
 const oct=n(old)?Math.floor(old/12):Math.floor(pitches[0]/12);
 return sets.flatMap((a,c)=>{
  const midi=a.find(p=>Math.floor(p/12)===oct)??a[0];
  return midi==null?[]:[{kind:'pitch',midi,pc:c,label:NAMES[c],selected:n(old)&&pc(old)===c}];
 });
}
export function projectRootBass(w,h,view,{page=0,area='context'}={}){
 const {meta,draft,selection:s={}}=view??{};
 if(!meta||!sizeOK(w,h))return {w,h,area,tool:'pins',controls:[],items:[],positions:[],pages:0,page:0};
 area=['role','context','choice'].includes(area)?area:'context';
 const mode=tool(view.tool),field=role(s.role),slots=meta.slots,pairs=meta.pairs,T=meta.durationMs;
 const uiRadius=Math.min(22,(w-54)/15.4),y0=Math.min(180,h*.339),base=h-207,
       clock={x:25,y:153,r:w-25},floorX=t=>clock.x+(clock.r-clock.x)*t/T;
 const midi=vec(meta,'bassPitches'),bottom=midi[0]??40,top=midi.at(-1)??69;
 const railTop=y0+21,railBottom=base-41,yBass=m=>railBottom-(railBottom-railTop)*(m-bottom)/Math.max(1,top-bottom);
 const first=slots[0]?.atMs??0,last=slots.at(-1)?.atMs??1;
 const positions=slots.map(({index:i,atMs,endMs,pair})=>{
  const x=36+(w-72)*(atMs-first)/Math.max(1,last-first);
  const pin=draft?.pins?.[i]??{},bass=n(pin.bass?.midi)?pin.bass.midi:null,root=n(pin.root?.midi)?pin.root.midi:null;
  const radius=uiRadius,ring={x,y:base-6,rx:radius,ry:radius*.46};
  const dial=c=>P(ring.x+Math.cos(Math.PI*c/6-Math.PI/2)*ring.rx,ring.y+Math.sin(Math.PI*c/6-Math.PI/2)*ring.ry);
  return {index:i,pair,atMs,endMs,x,t0:floorX(atMs),t1:floorX(endMs),rail:{x:x-4,top:railTop,bottom:railBottom},ring,
   bassY:bass==null?null:yBass(bass),rootClass:root==null?null:pc(root),rootPoint:root==null?null:dial(pc(root)),
   dialPoints:Array.from({length:12},(_,c)=>dial(c)),bass:pin.bass,root:pin.root};
 });
 let items=[];
 if(area==='role')items=['bass','root'].map(r=>({kind:'role',role:r,label:r==='bass'?'实音低音':'根音音级',selected:field===r}));
 else if(area==='context')items=mode==='pins'?slots.map(({index:i})=>({kind:'slot',slot:i,label:'位置 '+(i+1),selected:s.slot===i})):
  pairs.map((_,i)=>({kind:'pair',pair:i,label:pairLabel(meta,i),selected:s.pair===i}));
 else if(mode==='relations')items=[{kind:'relation',relation:null,label:'清空',selected:s.relation==null},...Object.entries(REL)
  .map(([r,label])=>({kind:'relation',relation:r,label,selected:r===s.relation}))];
 else items=[{kind:'pitch',midi:null,label:'清空',selected:s.midi==null},
  ...(field==='bass'?midi.map(m=>({kind:'pitch',midi:m,label:nm(m),selected:s.midi===m})):selectRoot(vec(meta,'rootPitches'),s))];
 const pages=Math.max(1,Math.ceil(items.length/STRIDE)),p=clamp(n(page)?page:0,0,pages-1),controls=[];
 function hit(c,x,y,w=46,h=46){controls.push({...c,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});}
 const bw=Math.min(w*.39,180),ty=h-114,pad=Math.min(w*.217,106);
 for(const [i,r] of ['bass','root'].entries())hit({kind:'role',role:r,label:r==='bass'?'实际低音':'和弦根音',selected:field===r},w*(i===0?.26:.74),39,bw,46);
 for(const [i,a] of ['context','choice'].entries())hit({kind:'area',area:a,selected:area===a,label:a==='context'?mode==='pins'?'和弦时位':'比较组':mode==='pins'?'候选音':'关系选项'},w*(i===0?.26:.74),94,bw,46);
 if(area!=='role'){
  const row=items.slice(p*STRIDE,(p+1)*STRIDE),gap=Math.min(83,(w-27)/4);
  for(const [i,it] of row.entries())hit(it,w/2+(i-(row.length-1)/2)*gap,ty,area==='context'&&row.length===2?Math.min(w*.192,gap-4):46);
 }
 if(p>0)hit({kind:'page',page:p-1,direction:-1,label:'上一页'},w*.22,h-49,pad);
 if(p+1<pages)hit({kind:'page',page:p+1,direction:1,label:'下一页'},w*.78,h-49,pad);
 return {w,h,tool:mode,role:field,area,page:p,pages,items,controls,positions,clock,yBass,base,railTop,railBottom};
}

function make(doc,tag,a={},content=null){
 const e=doc.createElementNS(NS,tag);
 for(const [k,v] of Object.entries(a))e.setAttribute(k,String(v));
 if(content!=null)e.textContent=content;
 return e;
}
export function printedRootBass(meta,draft){
 const desc=[];
 if(!meta)return {svg:null,description:desc};
 const rows=meta.slots.map(({index,atMs,endMs})=>({index,atMs,endMs,...draft?.pins?.[index]}));
 for(const {index,atMs,endMs,bass,root} of rows){
  const b=bass?nm(bass.midi,bass.spelling):'未写';
  const r=root?(root.spelling??NAMES[pc(root.midi)])+'；试听 '+nm(root.midi,root.spelling):'未写';
  desc.push(position(meta,index)+'，'+atMs+'–'+endMs+'毫秒；实际低音 '+b+'，根音 '+r+'。');
 }
 for(const [i,p] of meta.pairs.entries()){
  const a=draft?.relations?.[i]??{};
  desc.push(p.label+'：实际低音 '+relation(a.bass)+'，根音 '+relation(a.root)+'。');
 }
 if(typeof document==='undefined')return {svg:null,description:desc};
 const root=make(document,'svg',{viewBox:'0 0 360 243','aria-hidden':'true',xmlns:NS});
 const now=(tag,a,t)=>root.append(make(document,tag,a,t));
 const stroke='#6c8172',ink='#193b30',gold='#735119',f='#ead9b4';
 const tx=(s,x,y,z=12,color=ink,anchor='middle',weight=650)=>now('text',{x,y,fill:color,'text-anchor':anchor,'font-size':z,
   'font-family':'system-ui,sans-serif','font-weight':weight},s);
 now('rect',{x:8,y:8,width:344,height:227,rx:13,fill:'#f5ecd7',stroke});
 tx('实际低音 · 八度',19,29,12,ink,'start');tx('根音 · 音级',341,29,12,gold,'end');
 const px=t=>30+t*300/meta.durationMs;
 now('line',{x1:px(0),x2:px(meta.durationMs),y1:56,y2:56,stroke,'stroke-width':2});
 for(const {index,atMs,endMs,bass,root:note} of rows){
  const x=58+index*81,g=make(document,'g',{'data-chord':index,'data-at-ms':atMs,'data-end-ms':endMs});
  root.append(g);
  g.append(make(document,'path',{d:'M '+px(atMs)+' 56 H '+px(endMs),stroke:index<2?'#547e64':'#af7635','stroke-width':5,'stroke-linecap':'round'}));
  g.append(make(document,'rect',{x:x-35,y:73,width:70,height:109,rx:7,stroke,fill:index<2?'#eef2df':'#f6e9ca'}));
  tx(String(index+1),x,94,12);tx(bass?nm(bass.midi,bass.spelling):'—',x,117,15,ink);
  now('line',{x1:x-22,x2:x+22,y1:130,y2:130,stroke:'#91a18e','stroke-width':1});
  tx(note?note.spelling??NAMES[pc(note.midi)]:'—',x,153,15,gold);
  tx(note?'听 '+nm(note.midi,note.spelling):'根音',x,171,9,gold);
 }
 for(const [i,p] of meta.pairs.entries()){
  const start=18+i*163,a=draft?.relations?.[i]??{};
  now('rect',{x:start,y:198,width:156,height:26,rx:6,fill:f,stroke});
  tx('比较 '+PAIR[i]+' · '+relation(a.bass)+' / '+relation(a.root),start+78,215,10);
 }
 return {svg:root,description:desc};
}

const palette={dark:'#1a332b',ink:'#09241b',mint:'#a8e1bd',paper:'#fff0d4',cream:'#d9d9b7',muted:'#aac2ab',rim:'#638a76',brass:'#ecc47e'};
function line(ctx,arr,stroke,w=1){
 ctx.beginPath();ctx.moveTo(arr[0].x,arr[0].y);for(const q of arr.slice(1))ctx.lineTo(q.x,q.y);
 ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();
}
function poly(ctx,arr,fill,stroke=null,w=1){
 ctx.beginPath();ctx.moveTo(arr[0].x,arr[0].y);for(const q of arr.slice(1))ctx.lineTo(q.x,q.y);ctx.closePath();
 ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}
}
function box(ctx,x,y,w,h,r,fill,stroke=null,sw=1){
 ctx.beginPath();if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
 ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=sw;ctx.stroke();}
}
function oval(ctx,x,y,rx,ry,fill,stroke=null,w=1){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);if(fill){ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}
}
function text(ctx,s,x,y,color=palette.paper,z=12,weight=640,align='center',max=null){
 ctx.font=weight+' '+z+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
 if(max==null)ctx.fillText(s,x,y);else ctx.fillText(s,x,y,max);
}
function drawBackdrop(ctx,g){
 const {w,h,base}=g,ink=ctx.createLinearGradient(0,0,0,h);
 ink.addColorStop(0,'#284638');ink.addColorStop(.4,'#315748');ink.addColorStop(.72,'#1d3d32');ink.addColorStop(1,'#102b24');
 ctx.fillStyle=ink;ctx.fillRect(0,0,w,h);
 const bright=ctx.createRadialGradient(.25*w,.2*h,5,.32*w,.28*h,w*.63);
 bright.addColorStop(0,'#b7c99a3b');bright.addColorStop(1,'#81967a00');
 ctx.fillStyle=bright;ctx.fillRect(0,0,w,h);
 // Quiet arch and floor lines give a real stage reference without moving content.
 const fy=base-56,l=w*.12,r=w*.88;
 ctx.beginPath();ctx.moveTo(l,fy);ctx.lineTo(l,178);ctx.quadraticCurveTo(w/2,123,r,178);ctx.lineTo(r,fy);
 ctx.strokeStyle='#b1d3b24d';ctx.lineWidth=1.3;ctx.stroke();
 ctx.beginPath();ctx.moveTo(l+8,fy);ctx.lineTo(l+8,182);ctx.quadraticCurveTo(w/2,137,r-8,182);ctx.lineTo(r-8,fy);
 ctx.strokeStyle='#b1d3b23d';ctx.stroke();
 const depth=h-135;
 poly(ctx,[P(w*.16,fy),P(w*.84,fy),P(w-7,depth),P(7,depth)],'#87ac8330','#9fbc8d66');
 for(let i=1;i<8;i++){const v=i/8;line(ctx,[P(w*.16+w*.68*v,fy),P(7+(w-14)*v,depth)],'#a3c59a2b');}
 for(const d of [.22,.5,.73,1]){
  const y=fy+(depth-fy)*d;line(ctx,[P(l*(1-d)+7*d,y),P(r*(1-d)+(w-7)*d,y)],'#9fbc8d3b');
 }
}
function drawClock(ctx,g){
 const {clock,positions,w}=g;
 line(ctx,[P(clock.x,clock.y),P(clock.r,clock.y)],'#dde8ca6b',1.15);
 for(const p of positions){
  const c=p.pair===0?'#9cd9ac':'#eec581';
  line(ctx,[P(p.t0,clock.y),P(p.t1,clock.y)],c,4);
  oval(ctx,p.t0,clock.y,2.3,2.3,'#fff1cf');
 }
 text(ctx,'同一原谱时钟',w/2,131,palette.cream,11,670);
}
function drawPinStage(ctx,g,view){
 const {positions,base,w}=g,s=view.selection??{};
 for(const p of positions){
  const active=p.index===(s.slot??0),{x,rail,ring}=p,bw=Math.min(37, (w-42)/8);
  // Discrete, time-indexed 3D pedestals under the same source timeline.
  const top=[P(x-bw+8,base-20),P(x+bw-8,base-20),P(x+bw,base+3),P(x-bw,base+3)];
  oval(ctx,x,base+8,bw+2,9,'#0b211a77');
  poly(ctx,[top[3],top[2],P(x+bw,base+15),P(x-bw,base+15)],active?'#537a62':'#335443','#97b49b83');
  poly(ctx,top,active?'#6e9174':'#4e735b',active?'#e3e3b3':'#9abc9d',active?1.45:1);
  line(ctx,[P(x-bw+4,base+10),P(x+bw-4,base+10)],'#a0bda062');
  // Bass literal MIDI y and root class position are not interchangeable.
  line(ctx,[P(rail.x,rail.top),P(rail.x,rail.bottom)],'#d1dac295',1.2);
  line(ctx,[P(rail.x+4,rail.top+4),P(rail.x+4,rail.bottom+4)],'#7fab9165',1);
  for(const m of [40,45,48,52,57,60,64,69]){
   const y=g.yBass(m);
   if(y>=rail.top-1&&y<=rail.bottom+1)line(ctx,[P(rail.x-5,y),P(rail.x+4,y)],'#c6ddbd86',1);
  }
  if(p.bassY!=null){
   const y=p.bassY;
   poly(ctx,[P(rail.x-10,y),P(rail.x-5,y-4),P(rail.x+10,y-4),P(rail.x+13,y),P(rail.x+7,y+5),P(rail.x-5,y+5)],pinStyle.bass,'#f0f1c8');
   line(ctx,[P(rail.x+12,y),P(x+bw-1,y)],'#c2e8ca9a');
  }else oval(ctx,rail.x,rail.bottom,3,2.5,'#e6edce70');
  oval(ctx,ring.x,ring.y,ring.rx,ring.ry,'#2b4839','#e6bc77a3');
  p.dialPoints.forEach(({x,y},c)=>oval(ctx,x,y,c===p.rootClass?3.4:1.12,c===p.rootClass?3.0:1.08,c===p.rootClass?pinStyle.root:'#e4c48293'));
  if(p.rootPoint)line(ctx,[P(ring.x,ring.y),p.rootPoint],pinStyle.root,1.55);
  text(ctx,String(p.index+1),x,base+28,active?'#fff1c3':palette.cream,11,720);
  text(ctx,(p.bass?nm(p.bass.midi,p.bass.spelling):'–')+'  /  '+(p.root?p.root.spelling??NAMES[p.rootClass]:'–'),x,base+46,palette.paper,10,650,'center',bw*2+10);
 }
}
function drawRelations(ctx,g,view){
 const {w,base}=g,ys=[197,247],top=183,bottom=base+4,pw=Math.min(196,w*.423),s=view.selection??{};
 for(const j of [0,1]){
  const cx=w*(j===0?.265:.735),active=s.pair===j,r=view.draft?.relations?.[j]??{};
  poly(ctx,[P(cx-pw/2+6,top),P(cx+pw/2-6,top),P(cx+pw/2+1,bottom+8),P(cx-pw/2-1,bottom+8)],'#1a382e','#94b09678');
  box(ctx,cx-pw/2,top,pw,bottom-top+2,9,active?'#365747':'#264539',active?'#e5cb8f':'#759c7d',active?1.7:1);
  text(ctx,'比较 '+PAIR[j],cx,ys[0]+4,palette.brass,13,720);
  text(ctx,j===0?'位置 1 → 2':'位置 3 → 4',cx,ys[0]+28,palette.cream,10);
  const lowY=ys[1]+1,rootY=lowY+31;
  line(ctx,[P(cx-pw*.38,lowY-13),P(cx+pw*.38,lowY-13)],'#b6caaf61');
  text(ctx,'低音 · '+relation(r.bass),cx,lowY,pinStyle.bass,12,680);
  text(ctx,'根音 · '+relation(r.root),cx,rootY,pinStyle.root,12,680);
 }
 text(ctx,'两项分别写入，互不推断',w/2,base+33,palette.cream,10);
}
function drawKeys(ctx,g,view,focus){
 const {w,h,tool,area,page,pages,role:r}=g;
 box(ctx,7,h-153,w-14,144,11,'#102b249a','#9bc2a274');
 for(const c of g.controls){
  const on=id(c)===focus,mark=c.selected;
  const color=mark?(c.kind==='role'&&c.role==='bass'?'#bfe6c6':'#f6d292'):(c.kind==='page'?'#294739':'#365748');
  box(ctx,c.left+1,c.top+1,c.w-2,c.h-2,8,color,on?'#fff0ce':mark?'#f9e9ba':'#8fac93',on?2.6:1);
  if(mark)line(ctx,[P(c.left+11,c.bottom-6),P(c.right-11,c.bottom-6)],'#173a31a0',1.25);
  const label=c.label??'';
  text(ctx,label,c.x,c.y,mark?'#123527':palette.paper,label.length>4?10.7:12.15,705,'center',c.w-6);
 }
 const hLabel=area==='role'?'对象已选，切到下一个编辑区':area==='context'?tool==='pins'?'选择实际发生时位':'选择比较组':
  tool==='relations'?'对这支针判断移动或相同':r==='bass'?'实际音高保留八度':'根音同名八度共用一个环位';
 text(ctx,hLabel,w/2,h-143,palette.cream,10.5,650,'center',w-24);
 text(ctx,pages>1?(page+1)+' / '+pages:'先选，再写入',w/2,h-49,palette.cream,10.4,660);
 text(ctx,'舞台预选不改变草稿',w/2,h-14,palette.muted,9.5,610);
}
function paint(ctx,w,h,view,ui,focus){
 const g=projectRootBass(w,h,view,ui);if(!g.positions.length)return;
 drawBackdrop(ctx,g);drawClock(ctx,g);
 if(g.tool==='relations')drawRelations(ctx,g,view);else drawPinStage(ctx,g,view);
 drawKeys(ctx,g,view,focus);
}

const actions=['slot','role','pitch','pair','relation'];
function publicPick(c){
 if(!c)return null;
 if(actions.includes(c.kind))return {kind:c.kind,[c.kind]:c[c.kind]};
 return {kind:c.kind,[c.kind]:c[c.kind]};
}
function previewText(c,view){
 const {meta,tool:t,selection:s={}}=view;
 const who=ROLES[role(s.role)],context=tool(t)==='pins'?position(meta,s.slot??0):pairLabel(meta,s.pair??0);
 if(c.kind==='slot')return position(meta,c.slot)+' · '+who+'（回车只选择）';
 if(c.kind==='pair')return pairLabel(meta,c.pair)+' · '+who+'（回车只选择）';
 if(c.kind==='role')return ROLES[c.role]+' · 单独编辑';
 if(c.kind==='pitch')return context+' · '+who+' '+(c.midi==null?'清空':role(s.role)==='root'?NAMES[pc(c.midi)]+'，试听 '+nm(c.midi):nm(c.midi))+'（回车只选择）';
 if(c.kind==='relation')return context+' · '+who+' '+(c.relation==null?'清空':REL[c.relation])+'（回车只选择）';
 return c.label??'';
}
export function mountRootBass(canvas,{onPick,onPreview}={}){
 const unavailable={available:false,render(){},suspend(){},resume(){},dispose(){}};
 if(!canvas?.getContext)return unavailable;
 let ctx;
 try{ctx=canvas.getContext('2d');}catch{return unavailable;}
 if(!ctx)return unavailable;
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let view=null,ui={area:'context',page:0},focus=null,down=null,signature='',suspended=false,dead=false;
 function size(){return {width:canvas.clientWidth,height:canvas.clientHeight,rect:canvas.getBoundingClientRect()};}
 function visible({width,height,rect}){
  return !!view?.meta&&!dead&&!suspended&&!doc.hidden&&!canvas.hidden&&sizeOK(width,height)&&rect.bottom>0&&rect.top<win.innerHeight&&rect.left<win.innerWidth&&rect.right>0;
 }
 function draw(){
  const q=size();if(!visible(q))return;
  const {width:w,height:h}=q,scale=Math.min(2,win.devicePixelRatio||1),{meta,draft,selection}=view;
  const sig=JSON.stringify([w,h,scale,meta.id,view.tool,selection,draft?.pins,draft?.relations,ui,id(focus)]);
  if(sig===signature)return;signature=sig;
  const pw=Math.round(w*scale),ph=Math.round(h*scale);
  if(canvas.width!==pw)canvas.width=pw;if(canvas.height!==ph)canvas.height=ph;
  ctx.setTransform(pw/w,0,0,ph/h,0,0);paint(ctx,w,h,view,ui,id(focus));
 }
 function get(){const q=size();return visible(q)?projectRootBass(q.width,q.height,view,ui):null;}
 function target(e){
  const q=size();if(!visible(q))return null;
  const x=e.clientX-q.rect.left-canvas.clientLeft,y=e.clientY-q.rect.top-canvas.clientTop;
  return projectRootBass(q.width,q.height,view,ui).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom)??null;
 }
 function publicPreview(c){
  if(id(c)===id(focus))return;
  focus=c;
  if(c)onPreview?.({...publicPick(c),text:previewText(c,view)});else onPreview?.({kind:'clear',text:''});
  draw();
 }
 function list(g){return g?.items??[];}
 function align(){
  const q=get();if(!q)return;
  const i=q.items.findIndex(x=>x.selected);ui={...ui,page:i<0?0:Math.floor(i/STRIDE)};
 }
 function chooseArea(area){
  ui={area,page:0};align();publicPreview(null);
  const q=get();if(q)publicPreview(q.items.find(c=>c.selected)??q.items[q.page*STRIDE]??null);
  draw();
 }
 function pageTo(next,last=false){
  const q=get();if(!q)return;
  const p=clamp(next,0,q.pages-1);if(p===q.page)return;
  ui={...ui,page:p};const items=list(get());
  publicPreview(items[Math.min(items.length-1,p*STRIDE+(last?STRIDE-1:0))]??null);draw();
 }
 function choose(c){
  if(!c)return;
  if(c.kind==='page'){pageTo(c.page,c.direction<0);return;}
  if(c.kind==='area'){chooseArea(c.area);return;}
  if(c.kind==='role'){
   publicPreview(null);onPick?.(publicPick(c));ui={area:'context',page:0};align();draw();return;
  }
  publicPreview(null);onPick?.(publicPick(c));draw();
 }
 const onDown=e=>{
  if(!e.isTrusted||e.button!==0||!e.isPrimary)return;
  const c=target(e);down=c?{id:e.pointerId,key:id(c),x:e.clientX,y:e.clientY}:null;
 };
 const onMove=e=>{
  if(!e.isTrusted)return;
  if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)down=null;
  if(e.pointerType==='mouse'&&!down)publicPreview(target(e));
 };
 const onUp=e=>{
  if(!e.isTrusted)return;
  const c=target(e),p=down;down=null;
  if(c&&p?.id===e.pointerId&&p.key===id(c)&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8)choose(c);
 };
 const cancel=()=>{down=null;};
 const blur=()=>{cancel();publicPreview(null);};
 const key=e=>{
  if(!e.isTrusted||e.metaKey||e.ctrlKey||e.altKey||!visible(size()))return;
  const k=e.key,g=get();
  if(['1','2','3'].includes(k)){e.preventDefault();chooseArea(areaKey(k));return;}
  if(k==='PageUp'||k==='PageDown'){e.preventDefault();pageTo(g.page+(k==='PageDown'?1:-1),k==='PageUp');return;}
  if(k==='ArrowRight'||k==='ArrowLeft'){
   e.preventDefault();const items=list(g);if(!items.length)return;
   let i=items.findIndex(c=>id(c)===id(focus));if(i<0)i=g.page*STRIDE;
   i=clamp(i+(k==='ArrowRight'?1:-1),0,items.length-1);ui={...ui,page:Math.floor(i/STRIDE)};publicPreview(items[i]);return;
  }
  if((k==='Enter'||k===' ')&&focus){e.preventDefault();if(!e.repeat)choose(focus);}
 };
 const events={pointerdown:onDown,pointermove:onMove,pointerup:onUp,pointercancel:cancel,pointerleave:blur,keydown:key,blur};
 for(const [k,f] of Object.entries(events))canvas.addEventListener(k,f);
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(()=>draw()):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 if(io)io.observe(canvas);else win.addEventListener('scroll',draw,{passive:true});
 return {available:true,render(next){
  const before=view;view=next;
  if(before?.meta?.id!==next?.meta?.id||tool(before?.tool)!==tool(next?.tool)){
   ui={area:'context',page:0};publicPreview(null);cancel();align();
  }else if(before?.selection?.role!==next?.selection?.role||
   ui.area==='choice'&&before?.selection?.midi!==next?.selection?.midi||
   ui.area==='context'&&before?.selection?.slot!==next?.selection?.slot){cancel();align();}
  draw();
 },suspend(){suspended=true;blur();},resume(){suspended=false;draw();},dispose(){
  dead=true;cancel();ro?.disconnect();io?.disconnect();
  for(const [k,f] of Object.entries(events))canvas.removeEventListener(k,f);
  if(!ro)win.removeEventListener('resize',draw);if(!io)win.removeEventListener('scroll',draw);
 }};
}
