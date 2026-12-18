// One score clock, identity-preserving registers, and an editable A line.
// Rendering accepts only public printed fields and committed user-authored data.
const NS='http://www.w3.org/2000/svg';
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','G♯','A','B♭','B'];
const LETTER='CDEFGAB',CHUNK=4;
const median=(x,a,b)=>Math.max(a,Math.min(b,x));
const pt=(x,y)=>({x,y});
const add=(a,dx=0,dy=0)=>pt(a.x+dx,a.y+dy);
const integer=Number.isInteger;
const NOTE=n=>integer(n)?NAMES[((n%12)+12)%12]+(Math.floor(n/12)-1):'空白';
const sign=n=>(n>=0?'+':'')+n;
const dir=p=>p?.line?.toUpperCase()+' '+(p?.delta>0?'↑':'↓');
const AREA={slot:'时格',pitch:'音高',tie:'连接'};
const CAN_LINK=(a,b)=>Boolean(a&&b&&a.tieOut&&integer(a.midi)&&a.midi===b.midi&&a.end===b.at);
const MODE=v=>(typeof v==='string'?v:v?.view)==='exchanged'?'exchanged':'original';

export function octaveVisual(meta,draft,edition='original'){
 if(!meta)return {a:[],b:[],attackA:[],attackB:[],move:null};
 const move=MODE(edition)==='exchanged'?meta.placements.find(p=>p.id===draft?.placement)??null:null;
 const rows=(line,items)=>items.map(item=>{
  const m=item.midi;if(!integer(m))return {...item,line,midi:null,note:null};
  const midi=m+(move?.line===line?move.delta:0);return {...item,line,midi,note:NOTE(midi)};
 });
 const a=rows('a',meta.lowerSlots.map((slot,i)=>({...slot,midi:draft?.lower?.[i]?.midi??null,tieOut:draft?.lower?.[i]?.tieOut===true})));
 const b=rows('b',meta.upper.map(n=>({...n,tieOut:false})));
 const groups=notes=>{
  const result=[];
  for(const [i,row] of notes.entries()){
   if(!integer(row.midi))continue;
   if(CAN_LINK(notes[i-1],row)){
    const last=result.at(-1);last.end=row.end;last.joints.push(row.at);last.ids.push(row.id);
   }else result.push({line:row.line,at:row.at,end:row.end,midi:row.midi,note:row.note,ids:[row.id],joints:[]});
  }
  return result;
 };
 return {a,b,attackA:groups(a),attackB:groups(b),move};
}
function make(doc,t,attrs={},s){
 const e=doc.createElementNS(NS,t);for(const [n,v] of Object.entries(attrs))e.setAttribute(n,String(v));if(s!=null)e.textContent=s;return e;
}
function staffPitch(n){
 const m=/^([A-G])([♯♭]?)(-?\d+)$/.exec(n??'');
 return m?{n:Number(m[3])*7+LETTER.indexOf(m[1]),acc:m[2]}:{n:32,acc:''};
}
export function printedOctaveExchange(meta,draft,view='original'){
 const edition=MODE(view),p=octaveVisual(meta,draft,edition);
 const description=meta?[
  (edition==='original'?'原位':p.move?p.move.label:'尚未写入八度摆位，仍显示原位')+' · '+meta.key+' · '+meta.meter+'/4。时格从 0 开始。',
  ...[p.a,p.b].flatMap(notes=>notes.map((n,i)=>n.line.toUpperCase()+' · '+n.id.toUpperCase()+' · 原谱格 '+n.at+'–'+n.end+' · '+(n.note??'空白')+
   (CAN_LINK(n,notes[i+1])?' · 同音跨到下一格，下一格不重起':CAN_LINK(notes[i-1],n)?' · 承接上音，不重起':
    n.tieOut?' · 已请求向后连结，但没有可连续发声的同音相邻片':'。')))
 ]:[];
 if(typeof document==='undefined'||!meta)return {svg:null,description};
 const doc=document,root=make(doc,'svg',{viewBox:'0 0 363 218','aria-hidden':'true'}),x=t=>51+301*t/meta.tickCount;
 const put=(t,a,s)=>root.append(make(doc,t,a,s));
 const L=(x1,y1,x2,y2,w=1)=>put('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':w});
 const T=(u,y,s,px=10,extra={})=>put('text',{x:u,y,fill:'currentColor','font-size':px,'font-family':'system-ui,sans-serif','font-weight':710,...extra},s);
 T(12,15,(edition==='original'?'原位':p.move?dir(p.move)+'12，原谱格不变':'未摆位，显示原位')+' · '+meta.meter+'/4',11);
 for(const [i,rows] of [p.b,p.a].entries()){
  const base=41+i*77;
  // Time strips below each staff preserve actual written interval lengths.
  const pitches=rows.filter(n=>integer(n.midi)).map(n=>n.midi);
  const treble=pitches.length?(Math.min(...pitches)+Math.max(...pitches))/2>=59:i===0;
  const pitchBase=treble?30:18,Y=m=>base+30-3.75*(staffPitch(m).n-pitchBase);
  T(10,base-7,(i?'A 自写线':'B 固定线'),9.2);
  for(let j=0;j<5;j++)L(10,base+7.5*j,351,base+7.5*j,.82);
  if(!treble)put('path',{d:'M17 '+(base+26)+' q16-8 16-17 q0-7-7-4 q-5 0-5 5 q0 4 4 4',stroke:'currentColor','stroke-width':1.8,fill:'none'});
  if(!treble)for(const t of [7,14])put('circle',{cx:37,cy:base+t,r:1.55,fill:'currentColor'});
  if(treble)put('path',{d:'M22 '+(base+39)+' c8 5 12-7 8-17 l-5-17 c-3-8-4-16 3-19 c6 6 0 16-6 22 c-12 10-6 21 5 18 c7-2 5-12-1-12 c-5 0-8 6-4 8',stroke:'currentColor','stroke-width':1.5,fill:'none'});
  for(let t=0;t<=meta.tickCount;t+=meta.meter*2)L(x(t),base,x(t),base+30,1);
  for(const [j,n] of rows.entries()){
   if(!integer(n.midi))continue;
   const u=x(n.at)+5,y=Y(n.note),k=staffPitch(n.note),r=x(n.end);
   for(let z=base-7.5;z>=y-.1;z-=7.5)L(u-6.5,z,u+6.5,z,.82);
   for(let z=base+37.5;z<=y+.1;z+=7.5)L(u-6.5,z,u+6.5,z,.82);
   if(k.acc)T(u-12,y+3,k.acc,10.2);
   put('ellipse',{cx:u,cy:y,rx:4.55,ry:3.15,fill:'none',stroke:'currentColor','stroke-width':1.6,
    'data-id':n.id,'data-line':n.line,'data-midi':n.midi,'data-at':n.at,'data-end':n.end,
    'data-attack':CAN_LINK(rows[j-1],n)?'held':'start'});
   put('rect',{x:x(n.at),y:base+56,width:r-x(n.at),height:4.6,rx:1.5,fill:'currentColor',opacity:'.76','data-rail':n.line});
   if(CAN_LINK(n,rows[j+1])){
    // A clear tighter arc on the duration rail avoids ledger collisions at
    // extreme exchanged pitches. The two noteheads remain the written values.
    put('path',{d:'M'+(r-6)+' '+(base+55)+' q6-6 12 0',stroke:'currentColor','stroke-width':1.75,fill:'none','data-tie-at':n.end});
   }
  }
 }
 L(x(0),194,x(meta.tickCount),194,.92);T(11,208,'原谱格',9);
 for(let t=0;t<=meta.tickCount;t+=meta.meter*2){L(x(t),191,x(t),198);T(x(t),207,String(t),9,{'text-anchor':'middle'});}
 return {svg:root,description};
}
const TOOL=v=>['ink','witness','placement'].includes(v?.tool)?v.tool:'ink';
const AREA_KEYS=['slot','pitch','tie'];
const at=(notes,t)=>notes.find(n=>n.at<=t&&t<n.end)??null;
function gapLabel(a,b){
 if(!integer(a?.midi)||!integer(b?.midi))return '—';
 const delta=Math.abs(a.midi-b.midi),aa=staffPitch(a.note).n,bb=staffPitch(b.note).n,degree=Math.abs(aa-bb)+1;
 return delta===5&&degree===4?'P4 · 5半音':delta===7&&degree===5?'P5 · 7半音':delta+'半音';
}
export function projectOctaveExchange(w,h,v,ui={}){
 if(!v?.meta||w<244||h<493)return {controls:[],pages:0,page:0};
 const {meta,draft,selection={}}=v,T=meta.tickCount,tool=TOOL(v),mode=MODE(v),area=AREA_KEYS.includes(ui.focusArea)?ui.focusArea:'slot';
 const range=[Math.min(meta.range[0],...meta.upper.map(n=>n.midi))-13,Math.max(meta.range[1],...meta.upper.map(n=>n.midi))+13];
 const y=m=>h-255-(m-range[0])*(h-350)/(range[1]-range[0]);
 const x=t=>34+(w-60)*t/T,z=(m,t)=>pt(x(t),y(m)+t/T*6);
 const original=octaveVisual(meta,draft,'original'),exchanged=octaveVisual(meta,draft,'exchanged'),rows=mode==='exchanged'?exchanged:original;
 const activeTick=tool==='witness'&&integer(selection.witnessTick)?selection.witnessTick:(meta.lowerSlots[selection.slot??0]?.at??0);
 const orig=[at(original.a,activeTick),at(original.b,activeTick)],other=[at(exchanged.a,activeTick),at(exchanged.b,activeTick)];
 const metrics={tick:activeTick,original:gapLabel(...orig),exchanged:gapLabel(...other),
  bass:integer(orig[0]?.midi)&&integer(orig[1]?.midi)?(orig[0].midi===orig[1].midi?'同高':orig[0].midi<orig[1].midi?'A':'B'):'',
  newBass:integer(other[0]?.midi)&&integer(other[1]?.midi)?(other[0].midi===other[1].midi?'同高':other[0].midi<other[1].midi?'A':'B'):''};
 let items=[];
 if(tool==='witness')items=Array.from({length:T},(_,tick)=>({kind:'witness',tick,selected:tick===selection.witnessTick}));
 else if(tool==='placement')items=meta.placements.map(p=>({kind:'placement',placement:p.id,line:p.line,delta:p.delta,label:p.label,selected:selection.placement===p.id}));
 else if(area==='tie'&&(selection.slot??0)<meta.lowerSlots.length-1)items=[false,true].map(tieOut=>({kind:'tie',tieOut,selected:!!selection.tieOut===tieOut}));
 else if(area==='pitch')items=[null,...meta.allowedPitches].map(midi=>({kind:'pitch',midi,selected:selection.midi===midi}));
 else if(area==='slot')items=meta.lowerSlots.map((n,slot)=>({kind:'slot',slot,tick:n.at,selected:selection.slot===slot}));
 const pages=Math.max(1,Math.ceil(items.length/CHUNK)),page=median(ui.page??0,0,pages-1),y0=h-109,controls=[];
 function hit(p,cx,cy,wid=46,hei=46){
  controls.push({...p,x:cx,y:cy,w:wid,h:hei,left:cx-wid/2,right:cx+wid/2,top:cy-hei/2,bottom:cy+hei/2});
 }
 if(tool==='ink'){
  const aw=Math.min(149,w*.286);
  AREA_KEYS.forEach((a,i)=>hit({kind:'area',area:a,selected:area===a},w*.5+(i-1)*aw*1.09,y0-64,aw));
 }
 const wide=tool==='ink'&&area==='tie',step=Math.min(79,(w-34)/4.10);
 items.slice(page*CHUNK,page*CHUNK+CHUNK).forEach((p,i)=>hit(p,wide?w*(i===0?.275:.725):w/2+(i-1.5)*step,y0,wide?Math.min(159,w*.385):46));
 const pw=Math.min(122,w*.28);
 if(page>0)hit({kind:'page',page:page-1,dir:-1},w*.21,y0+51,pw);
 if(page+1<pages)hit({kind:'page',page:page+1,dir:1},w*.79,y0+51,pw);
 return {controls,items,page,pages,mode,tool,area,range,x,y,z,rows,original,exchanged,metrics,tray:y0};
}
const TOP='#f7ecd9',MINT='#c6dfd6',INK='#233b48',GOLD='#ebc693',BIRCH='#809d9a';
const TONE={a:{top:'#e9bf89',face:'#9f704e',side:'#7d5845'},b:{top:'#b9dccd',face:'#628a83',side:'#4a6d6e'}};
function poly(ctx,ps,fill='',stroke='',w=1){
 ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
 if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}
}
function line(ctx,ps,stroke,w=1,dash=[]){
 ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
 ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function pill(ctx,x,y,w,h,r,fill,stroke,weight=1){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke();}
}
function t(ctx,s,x,y,c=TOP,size=11,weight=690,align='center',width){
 ctx.fillStyle=c;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';
 if(Number.isFinite(width))ctx.fillText(s,x,y,width);else ctx.fillText(s,x,y);
}
const id=c=>!c?null:c.kind==='slot'?'s:'+c.slot:c.kind==='pitch'?'m:'+c.midi:c.kind==='tie'?'t:'+c.tieOut:
 c.kind==='placement'?'r:'+c.placement:c.kind==='witness'?'w:'+c.tick:c.kind==='area'?'a:'+c.area:'p:'+c.dir;
function beam(ctx,a,b,style){
 const face=style.face,top=style.top;
 poly(ctx,[a,b,add(b,0,8),add(a,0,8)],face,'#879e96',.92);
 poly(ctx,[a,b,add(b,4,-5),add(a,4,-5)],top,'#c1cdb8',.92);
 poly(ctx,[b,add(b,4,-5),add(b,4,4),add(b,0,8)],style.side,'#a0aa97',.92);
}
function attackRails(ctx,g,groups,selected){
 for(const n of groups){
  const a=add(g.z(n.midi,n.at),2,0),b=add(g.z(n.midi,n.end),-1,0),p=TONE[n.line];
  beam(ctx,a,b,p);
  // One milled collar per actual onset, no collar at an internal sustained tie.
  if(n.line==='a'){
   line(ctx,[add(a,1,-6),add(a,1,10)],'#f7e6bb',2.3);
   line(ctx,[add(a,3,-1),add(a,3,5)],'#e1bd8f',.9);
  }else{
   poly(ctx,[add(a,1,-7),add(a,6,-5),add(a,1,-2),add(a,-4,-5)],'#d8ede0','#537770',.75);
   line(ctx,[add(a,1,-2),add(a,1,8)],'#d8ede0',1.7);
  }
  if(b.x-a.x>25)t(ctx,n.note,(a.x+b.x)/2,(a.y+b.y)/2+2.5, n.line==='a'?'#fff0dd':'#eaf7ee',9,750);
  for(const j of n.joints){
   const q=g.z(n.midi,j);
   line(ctx,[add(q,-7,2),add(q,-4,-8),add(q,4,-8),add(q,7,2)],'#ffdfae',1.6);
  }
  if(n.ids.includes(selected))line(ctx,[add(a,-1,-9),add(b,1,-9)],'#fff0cc',1.4,[3,3]);
 }
}
function paint(ctx,w,h,v,ui,focus){
 const g=projectOctaveExchange(w,h,v,ui);if(!g.pages)return;
 const {meta,draft,selection:s={}}=v,N=meta.tickCount,top=89,bottom=h-250;
 const bg=ctx.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#263c4b');bg.addColorStop(.56,'#486872');bg.addColorStop(1,'#253d4e');
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 const bay=ctx.createLinearGradient(0,top,0,bottom);
 bay.addColorStop(0,'#2c4857');bay.addColorStop(.55,'#45636e');bay.addColorStop(1,'#3a515c');
 const a=pt(29,top),b=pt(w-26,top),c=pt(w-16,bottom),d=pt(19,bottom);
 poly(ctx,[a,b,c,d],bay,'#9ab6ae',1);
 poly(ctx,[a,d,add(d,-8,-3),add(a,-6,-4)],'#46616a','#88a7a3');
 poly(ctx,[b,add(b,9,-4),add(c,9,-3),c],'#395864','#95aaa4');
 const vmode=g.mode==='original'?'原位 · 没有移动':g.rows.move?g.rows.move.label:'换位视图 · 尚未写入摆位';
 t(ctx,vmode,w/2,23,TOP,14.8,790,'center',w-28);
 t(ctx,'A 方帽 · 自写线',w*.26,52,GOLD,11,765,'center',w*.45);
 t(ctx,'B 尖帽 · 固定线',w*.74,52,MINT,11,765,'center',w*.45);
 const baseM=Math.ceil(g.range[0]/12)*12;
 for(let m=baseM;m<=g.range[1];m+=6){
  const p0=g.z(m,0),p1=g.z(m,N);
  line(ctx,[p0,p1],m%12===0?'#a6c1b5':'#809d9c75',m%12===0?1.12:.74);
  if(m%12===0)t(ctx,NOTE(m),p0.x-5,p0.y,MINT,8.3,720,'right');
 }
 for(let tick=0;tick<=N;tick++){
  const xx=g.x(tick),a=pt(xx,top+1),b=pt(xx,bottom+1);
  if(tick%(meta.meter*2)===0){
   line(ctx,[a,b],'#cae0d333',1.04);
   line(ctx,[add(b,0,-6),add(b,0,7)],'#c8decf',1.24);
   t(ctx,String(tick),xx,bottom+15,MINT,9,760);
  }else if(tick%2===0)line(ctx,[add(a,0,20),add(b,0,0)],'#91aaa759',.71,[2,3]);
 }
 if(integer(draft?.witnessTick)){
  const x=g.x(draft.witnessTick);
  line(ctx,[pt(x,top-7),pt(x,bottom+4)],'#ebd8ac',1.21,[3,4]);
  poly(ctx,[pt(x,top-9),pt(x+5,top-15),pt(x-5,top-15)],'#e9cc9d','#e9cc9d',1);
 }
 const selected=meta.lowerSlots[s.slot??0],groupA=g.rows.attackA,groupB=g.rows.attackB;
 attackRails(ctx,g,groupB,null);attackRails(ctx,g,groupA,selected?.id);
 const planned=meta.lowerSlots[s.slot??0];
 const shownTick=g.metrics.tick,visualA=at(g.rows.a,shownTick),visualB=at(g.rows.b,shownTick);
 if(integer(visualA?.midi)&&integer(visualB?.midi)){
  const a=g.z(visualA.midi,shownTick),b=g.z(visualB.midi,shownTick),x=a.x-9;
  line(ctx,[add(a,-4),pt(x,a.y),pt(x,b.y),add(b,-4)],'#d3e6d9',1.14);
 }
 if(g.tool==='ink'&&planned){
  const x=g.x(planned.at),x2=g.x(planned.end);
  line(ctx,[pt(x,bottom+3),pt(x2,bottom+3)],'#efd0a5',1.65);
 }
 const old=g.metrics.original+(g.metrics.bass?' · 低 '+g.metrics.bass:'');
 const newer=g.exchanged.move?g.metrics.exchanged+(g.metrics.newBass?' · 低 '+g.metrics.newBass:''):'未写摆位';
 t(ctx,'格 '+shownTick+'　原位 '+old,w/2,bottom+32,TOP,10.2,750,'center',w-27);
 t(ctx,'换位 '+newer,w/2,bottom+47,MINT,10.2,740,'center',w-27);
 const head=g.tool==='placement'?'选轨道与方向；写入才移动':g.tool==='witness'?'选证据原谱格；写入才标记':
  g.area==='tie'?(g.items.length?'连接选择只写 A 线':'最后音位没有后接音'):g.area==='pitch'?'选 A 线原位音高':'选 A 线音位';
 // Time selection is visibly tethered to exactly the same grid regardless
 // of pitch transposition. Pitch/tie/placement do not pretend to alter time.
 const current=g.controls.find(p=>(p.kind==='slot'||p.kind==='witness')&&(id(p)===focus||p.selected));
 if(current){
  const x=g.x(current.tick);line(ctx,[pt(x,bottom+8),pt(x,g.tray-31),pt(current.x,g.tray-27)],'#e7ca9e',1.1,[2.5,4]);
 }
 pill(ctx,9,g.tray-39,w-18,120,8,'#2b4555','#93acaa',1.12);
 t(ctx,head,w/2,g.tray-31,TOP,10.4,750,'center',w-25);
 if(g.pages>1)t(ctx,(g.page+1)+' / '+g.pages,w/2,g.tray+51,MINT,10.1,730);
 for(const q of g.controls){
  const selected=q.selected,focusHere=id(q)===focus,bg=selected?'#e9c696':q.kind==='area'?'#3b5966':'#415e6a',ink=selected?INK:TOP;
  pill(ctx,q.left,q.top,q.w,q.h,6,bg,focusHere?'#fff1c8':selected?GOLD:BIRCH,focusHere?2.75:1.14);
  if(q.kind==='area')t(ctx,AREA[q.area],q.x,q.y,ink,12,765);
  else if(q.kind==='page')t(ctx,q.dir<0?'← 上一页':'下一页 →',q.x,q.y,ink,11.4,730);
  else if(q.kind==='placement'){
   t(ctx,dir(q),q.x,q.y-6,ink,13.1,790);t(ctx,sign(q.delta)+'半音',q.x,q.y+12,ink,8.6,730);
  }else if(q.kind==='witness')t(ctx,'格 '+q.tick,q.x,q.y,ink,12,765);
  else if(q.kind==='pitch')t(ctx,NOTE(q.midi),q.x,q.y,ink,12.8,770);
  else if(q.kind==='tie')t(ctx,q.tieOut?'接到下一音':'分开／另起',q.x,q.y,ink,11.65,760,'center',q.w-6);
  else{
   const p=draft?.lower?.[q.slot];
   t(ctx,'格 '+q.tick,q.x,q.y-6,ink,11.5,760);t(ctx,NOTE(p?.midi),q.x,q.y+11,ink,9,700);
  }
 }
}
function action(c){
 if(c.kind==='slot')return {kind:'slot',slot:c.slot};
 if(c.kind==='pitch')return {kind:'pitch',midi:c.midi};
 if(c.kind==='tie')return {kind:'tie',tieOut:c.tieOut};
 if(c.kind==='placement')return {kind:'placement',placement:c.placement};
 if(c.kind==='witness')return {kind:'witness',tick:c.tick};
 if(c.kind==='area')return {kind:'area',area:c.area};
 return {kind:'page',page:c.page};
}
export function mountOctaveExchange(canvas,{onPick,onPreview}={}){
 const unavailable={available:false,render(){},suspend(){},resume(){},dispose(){}};
 if(!canvas?.getContext)return unavailable;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return unavailable;}if(!ctx)return unavailable;
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let view=null,ui={page:0,focusArea:'slot'},focus=null,pressed=null,signature='',live=false,suspended=false,dead=false;
 const size=()=>{
  const r=canvas.getBoundingClientRect();
  return {r,w:canvas.clientWidth,h:canvas.clientHeight};
 };
 const ready=({r,w,h})=>!!view?.meta&&!dead&&!suspended&&!doc.hidden&&!canvas.hidden&&live&&w>=244&&h>=493&&r.bottom>0&&r.top<win.innerHeight&&r.right>0&&r.left<win.innerWidth;
 const projection=({w,h})=>projectOctaveExchange(w,h,view,ui);
 function draw(){
  const b=size(),{w,h}=b;if(!ready(b))return;
  const r=Math.min(2,win.devicePixelRatio||1),s=view.selection??{};
  const marks=JSON.stringify([w,h,r,view.meta.id,MODE(view),TOOL(view),s.slot,s.midi,s.tieOut,s.placement,s.witnessTick,
   view.draft?.lower,view.draft?.placement,view.draft?.witnessTick,ui.page,ui.focusArea,id(focus)]);
  if(marks===signature)return;signature=marks;
  const W=Math.round(w*r),H=Math.round(h*r);if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
  ctx.setTransform(W/w,0,0,H/h,0,0);paint(ctx,w,h,view,ui,id(focus));
 }
 function hit(e){
  const b=size();if(!ready(b))return null;
  const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
  return projection(b).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom);
 }
 function preview(c){
  if(!c)return;
  focus=c;
  const s=view.selection??{},slot=view.meta.lowerSlots[c.slot??s.slot??0],atText=slot?'格 '+slot.at+'–'+slot.end:'';
  const shown=MODE(view)==='exchanged'?view.meta.placements.find(p=>p.id===view.draft?.placement&&p.line==='a'):null,
   base=c.kind==='pitch'?c.midi:c.kind==='slot'?view.draft?.lower?.[c.slot]?.midi:s.midi;
  const pitch=NOTE(base)+(shown&&integer(base)?' → '+NOTE(base+shown.delta):'');
  const text=c.kind==='slot'||c.kind==='pitch'?'A · '+atText+' · '+pitch+'（回车只选择）':
   c.kind==='tie'?'A · '+atText+' · '+(c.tieOut?'连接下一音':'分开，下一音另起')+'（回车只选择）':
   c.kind==='placement'?c.label+' · '+sign(c.delta)+' 半音（回车只选择）':
   c.kind==='witness'?'证据 · 原谱格 '+c.tick+'（回车只选择）':
   c.kind==='area'?'编辑 '+AREA[c.area]:'原谱窗 '+(c.page+1);
  onPreview?.({...action(c),text});draw();
 }
 function clear(emit=true){
  const f=focus;focus=null;
  if(emit&&f)onPreview?.({kind:'clear',text:''});
 }
 const activeChoices=g=>g.controls.filter(c=>!['page','area'].includes(c.kind));
 function chooseFirst(last=false){
  const b=size();if(!ready(b))return;
  const q=activeChoices(projection(b));
  clear();preview(last?q.at(-1):q.find(c=>c.selected)??q[0]);draw();
 }
 function alignToDraft(){
  if(!view?.meta)return;
  const s=view.selection??{},tool=TOOL(view);
  if(tool==='ink'&&ui.focusArea==='slot'&&integer(s.slot))ui.page=Math.floor(s.slot/CHUNK);
  else if(tool==='ink'&&ui.focusArea==='pitch'){
   const i=[null,...view.meta.allowedPitches].indexOf(s.midi);if(i>=0)ui.page=Math.floor(i/CHUNK);
  }else if(tool==='witness'&&integer(s.witnessTick))ui.page=Math.floor(s.witnessTick/CHUNK);
 }
 function areaTo(area){
  ui={page:0,focusArea:area};alignToDraft();chooseFirst();
 }
 function changePage(p,direction=false){
  const b=size();if(!ready(b))return;
  const page=median(p,0,projection(b).pages-1);if(ui.page===page)return;
  ui={...ui,page};chooseFirst(direction);
 }
 function choose(c){
  if(c.kind==='page'){changePage(c.page,c.dir<0);return;}
  if(c.kind==='area'){areaTo(c.area);return;}
  clear();onPick?.(action(c));draw();
 }
 const down=e=>{
  if(!e.isTrusted)return;
  if(e.button!==0||!e.isPrimary){pressed=null;return;}
  const c=hit(e);pressed=c?{key:id(c),i:e.pointerId,x:e.clientX,y:e.clientY}:null;
 };
 const cancel=()=>{pressed=null;};
 const move=e=>{if(pressed?.i===e.pointerId&&Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y)>8)cancel();};
 const up=e=>{
  if(!e.isTrusted)return;
  const c=hit(e),q=pressed;cancel();
  if(c&&q?.i===e.pointerId&&q.key===id(c)&&Math.hypot(e.clientX-q.x,e.clientY-q.y)<=8)choose(c);
 };
 const blur=()=>{clear();cancel();draw();};
 const key=e=>{
  if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey)return;
  const b=size();if(!ready(b))return;const g=projection(b),k=e.key;
  if(g.tool==='ink'&&['1','2','3'].includes(k)){
   e.preventDefault();areaTo(AREA_KEYS[Number(k)-1]);return;
  }
  if(k==='PageUp'||k==='PageDown'){
   e.preventDefault();changePage(g.page+(k==='PageUp'?-1:1),k==='PageUp');return;
  }
  if(k==='ArrowLeft'||k==='ArrowRight'){
   e.preventDefault();const row=activeChoices(g),c=row.find(x=>id(x)===id(focus))??row.find(x=>x.selected)??row[0];
   if(!c)return;
   const index=g.items.findIndex(x=>id(x)===id(c)),i=median(index+(k==='ArrowLeft'?-1:1),0,g.items.length-1);
   ui={...ui,page:Math.floor(i/CHUNK)};preview(activeChoices(projection(b)).find(x=>id(x)===id(g.items[i])));return;
  }
  if(focus&&(k==='Enter'||k===' ')){e.preventDefault();if(!e.repeat)choose(focus);}
 };
 const events={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,pointerleave:cancel,keydown:key,blur};
 for(const [n,f] of Object.entries(events))canvas.addEventListener(n,f);
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(entries=>{
  live=entries.some(s=>s.isIntersecting);if(live)draw();else cancel();
 }):null;
 if(io)io.observe(canvas);else live=true;
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 return {available:true,render(next){
  const old=view,s=next?.selection??{},p=old?.selection??{},changed=next?.meta?.id!==old?.meta?.id;
  view=next;
  if(changed||TOOL(next)!==TOOL(old)){ui={page:0,focusArea:'slot'};clear();cancel();alignToDraft();}
  else if(s.slot!==p.slot||s.midi!==p.midi||s.witnessTick!==p.witnessTick){cancel();alignToDraft();}
  draw();
 },suspend(){suspended=true;cancel();clear();},
 resume(){if(!dead){suspended=false;draw();}},
 dispose(){dead=true;cancel();for(const [n,f] of Object.entries(events))canvas.removeEventListener(n,f);io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}
 };
}
