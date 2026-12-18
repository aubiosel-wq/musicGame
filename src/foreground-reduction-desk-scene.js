// Immutable notation and geometric references to existing source events.
// No curricular rubric states enter the visual view.
const NS='http://www.w3.org/2000/svg',LET='CDEFGAB';
const VOICES=['upper','inner','bass'],VN={upper:'上声',inner:'内声',bass:'低音'};
const D={.25:'十六分',.5:'八分',.75:'附点八分',1:'四分',1.5:'附点四分',2:'二分',3:'附点二分',4:'全'};
const finite=Number.isFinite;
const cap=(a,l,h)=>Math.max(l,Math.min(h,a));
function svgNode(doc,tag,attrs={},t){
 const n=doc.createElementNS(NS,tag);
 for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(t!==undefined)n.textContent=t;return n;
}
function pitchName(n,base,top){
 const m=/^([CDEFGAB])([♭♯#b]?)(-?\d+)$/.exec(n??'');
 return m?{y:top+32-(Number(m[3])*7+LET.indexOf(m[1])-base)*4,letter:m[1],oct:m[3],acc:m[2]==='b'?'♭':m[2]==='#'?'♯':m[2]}:
  {y:top+16,letter:'C',oct:'4',acc:''};
}
const format=n=>Number.isInteger(n)?String(n):String(Number(n.toFixed(2)));
const duration=n=>D[n.duration]??format(n.duration)+' 拍的';
function textRows(meta,parts,reduced){
 return VOICES.flatMap(v=>(parts?.[v]??[]).map(n=>{
  const start='第 '+n.bar+' 小节第 '+format(n.beat)+' 拍';
  if(n.rest){
   return VN[v]+' · '+start+'：'+format(n.duration)+' 拍'+
    (reduced&&n.sourceRest===false?'未保留的原谱材料（不是原谱休止）':'原谱休止')+'。';
  }
  const value=n.written?.length>1?format(n.duration)+' 拍，用连线合记':duration(n)+'音符';
  return VN[v]+' · '+start+' · '+(n.sourceId??n.id)+'：'+value+' '+n.note+'。';
 }));
}
function buildScore(meta,parts,reduced){
 const doc=document,meter=meta.meter,minor=String(meta.key).startsWith('G'),sig=minor?{B:'♭',E:'♭'}:{};
 const tray=doc.createElement('div'),scope=reduced?'reduced':'source';
 tray.className='frd-tray';tray.tabIndex=0;tray.setAttribute('role','group');
 tray.setAttribute('aria-label',(reduced?'还原':'原谱')+'谱面，横向查看 '+meta.bars.length+' 小节，文字谱见下方');
 for(const bar of meta.bars){
  const S=svgNode(doc,'svg',{viewBox:'0 0 364 220','aria-hidden':'true','data-bar':bar.id}),x=t=>72+284*(t-bar.start)/(bar.end-bar.start);
  tray.append(S);
  const add=(tag,a,t)=>S.appendChild(svgNode(doc,tag,a,t));
  const L=(x1,y1,x2,y2,sw=1)=>add('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':sw});
  const P=(d,w=1.6,a={})=>add('path',{d,fill:'none',stroke:'currentColor','stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round',...a});
  const C=(cx,cy,r)=>add('circle',{cx,cy,r,fill:'currentColor'});
  const T=(xx,y,t,sz=10,a={})=>add('text',{x:xx,y,fill:'currentColor','font-family':'system-ui,sans-serif','font-size':sz,...a},t);
  const hatch='frd-'+scope+'-gap-'+bar.id;
  if(reduced){
   const defs=add('defs',{}),pattern=svgNode(doc,'pattern',{id:hatch,patternUnits:'userSpaceOnUse',width:5,height:5});
   pattern.append(svgNode(doc,'path',{d:'M-1 1L1 -1M0 5L5 0M4 6L6 4',fill:'none',stroke:'currentColor','stroke-opacity':'.34','stroke-width':'.75'}));defs.append(pattern);
  }
  T(14,17,(reduced?'还原':'原谱')+' · 第 '+bar.id+' 小节',12,{'font-weight':800});
  const flat=(a,b)=>P('M'+a+' '+(b-8)+' v14 q8-4 6-7 q-1-4-6 0',1.35);
  const sharp=(a,b)=>{L(a-1,b-6,a-1,b+7,1.2);L(a+2,b-7,a+2,b+6,1.2);L(a-4,b-1,a+5,b-3,1.4);L(a-4,b+3,a+5,b+1,1.4);};
  const natural=(a,b)=>P('M'+(a-2)+' '+(b-8)+' v13 l5-2 v-12 m0 5 l-5 2 m5 5 v5',1.3);
  for(const [i,v] of VOICES.entries()){
   const top=42+i*57,base=v==='upper'?30:18,k=v==='upper';
   T(44,top-13,VN[v],9.4,{'font-weight':'750'});
   for(let j=0;j<5;j++)L(14,top+j*8,357,top+j*8,.9);
   L(14,top,14,top+32,1);L(357,top,357,top+32,bar.id===meta.bars.length?2.7:1.3);
   if(k)P('M27 '+(top+38)+' c7 2 10-8 6-21 l-6-21 c-2-7 0-12 4-16 c6 5 1 15-6 21 c-12 9-8 20 1 20 c9-1 11-12 4-14 c-5-2-8 3-7 7 m3 21 q-4 3-2 5 q2 3 6 0',1.45);
   else{P('M17 '+(top+27)+' q15-7 15-18 q0-7-8-5 q-5 0-5 6 q0 4 4 4',1.9);C(23,top+11,2.15);C(37,top+9,1.65);C(37,top+16,1.65);}
   if(minor){
    flat(43,pitchName(k?'B♭4':'B♭2',base,top).y);
    flat(50,pitchName(k?'E♭5':'E♭3',base,top).y);
   }
   T(61,top+13,meter.num,11.2,{'font-weight':'750'});T(61,top+27,meter.den,11.2,{'font-weight':'750'});
   const state=new Map();
   for(const n of parts?.[v]??[]){
    if(n.end<=bar.start||n.start>=bar.end)continue;
    if(n.rest&&reduced&&n.sourceRest===false){
     const left=Math.max(bar.start,n.start),right=Math.min(bar.end,n.end),a=x(left)+2,w=Math.max(1,x(right)-a-2);
     add('rect',{x:a,y:top+10,width:w,height:13,rx:2,fill:'url(#'+hatch+')',stroke:'currentColor',
       'stroke-opacity':'.47','stroke-width':'.72','data-omitted':n.id,'data-start':left});
     if(w>27)T(a+w*.5,top+20,'省',9,{'text-anchor':'middle','font-weight':'720'});
     continue;
    }
    for(const [j,part] of (n.written??[]).entries()){
     if(part.start<bar.start||part.start>=bar.end)continue;
     const xx=x(part.start)+7,len=part.duration,mid=top+16;
     if(n.rest){
      const g=add('g',{'data-source-rest':'true','data-start':part.start});
      const clip=(tag,a)=>g.append(svgNode(doc,tag,a));
      if(len>=2)clip('rect',{x:xx-4,y:mid+(len===4?0:-4),width:9,height:4,fill:'currentColor'});
      else if(len===1||len===1.5)clip('path',{d:'M'+(xx-1)+' '+(mid-9)+' l5 8-5 5 q-4 6 3 8',fill:'none',stroke:'currentColor','stroke-width':2.05,'stroke-linecap':'round'});
      else{
       const loops=len===.25?2:1;
       for(let f=0;f<loops;f++){
        clip('circle',{cx:xx-1.8,cy:mid-4+f*5,r:2.04,fill:'currentColor'});
        clip('path',{d:'M'+(xx-1.8)+' '+(mid-4+f*5)+' q2 6 6.7-1 l-5 13',fill:'none',stroke:'currentColor','stroke-width':1.5,'stroke-linecap':'round'});
       }
      }
      if(len===.75||len===1.5||len===3)clip('circle',{cx:xx+9,cy:mid-3,r:1.65,fill:'currentColor'});
      continue;
     }
     const q=pitchName(n.note,base,top),y=q.y,d=y<mid?1:-1,sx=xx-d*4.25,accKey=q.letter+q.oct;
     const pre=state.get(accKey)??sig[q.letter]??'';
     if(!part.tieIn&&pre!==q.acc){
      if(q.acc==='♯')sharp(xx-10,y);else if(q.acc==='♭')flat(xx-10,y);else natural(xx-10,y);
     }
     if(!part.tieIn)state.set(accKey,q.acc);
     for(let ly=top-8;ly>=y;ly-=8)L(xx-7,ly,xx+7,ly,.92);
     for(let ly=top+40;ly<=y;ly+=8)L(xx-7,ly,xx+7,ly,.92);
     add('ellipse',{cx:xx,cy:y,rx:4.65,ry:3.35,transform:'rotate(-20 '+xx+' '+y+')',fill:len>=2?'none':'currentColor',stroke:'currentColor','stroke-width':1.5,
       'data-source-id':n.sourceId??n.id,'data-start':part.start,'data-voice':v,'data-continuation':part.tieIn?'true':'false'});
     if(len<4)L(sx,y,sx,y+d*20.5,1.4);
     for(let f=0;f<(len===.25?2:len<=.75?1:0);f++){
      const p=y+d*(20.5-f*5.2);P('M'+sx+' '+p+' q3 '+(-d*3)+' 5 '+(-d*7)+' q2 '+(-d*3)+' 1 '+(-d*6));
     }
     if(len===.75||len===1.5||len===3)C(xx+8.8,(y-top)%8===0?y-3.5:y,1.6);
     const yy=y+(d>0?-5.5:5.5);
     if(part.tieOut){
      const dest=n.written[j+1],to=dest?.start<bar.end?x(dest.start)+4:354;
      P('M'+(xx+3)+' '+yy+' Q'+((xx+to)/2)+' '+(yy-d*12)+' '+to+' '+yy,1.45,{'data-tie':'true'});
     }
     if(part.tieIn&&n.written[j-1]?.start<bar.start)P('M73 '+yy+' Q'+((73+xx)/2)+' '+(yy-d*8)+' '+(xx-3)+' '+yy,1.45,{'data-tie':'continued'});
    }
   }
  }
 }
 return tray;
}
export function printedForegroundScore(meta,reductionScore){
 if(!meta)return {svg:null,description:[],reduction:null,reductionText:[]};
 const available=typeof document!=='undefined',r=reductionScore?.score??{};
 return {svg:available?buildScore(meta,meta.score,false):null,description:textRows(meta,meta.score,false),
  reduction:available?buildScore(meta,r,true):null,reductionText:textRows(meta,r,true)};
}

function sourceProject(w,meta){
 const axis=w-51;
 return (time,voice)=>{
  const k=VOICES.indexOf(voice),t=time/meta.total;
  return {x:34+axis*t+(k-1)*(2.9-1.1*t),y:53+27*k+12*t};
 };
}
export function projectForegroundControls(w,h,view){
 if(!view?.meta||w<256||h<462)return {controls:[],project:()=>null};
 const {meta}=view,F=meta.frames,ix=Math.max(0,F.findIndex(f=>f.id===(view.browse??view.frame))),browse=F[ix];
 const pp=sourceProject(w,meta),controls=[],s=46;
 const cellStep=Math.min(59,(w-51)/4),pageTop=h-228;
 const add=(a,x,y)=>controls.push({...a,x,y,width:s,height:s,left:x-s/2,right:x+s/2,top:y-s/2,bottom:y+s/2});
 for(const [i,f] of F.entries())for(const [j,lane] of ['upper','bass'].entries()){
  add({kind:'window',frame:f.id,lane,number:i+1,point:pp((f.start+f.end)/2,lane),
   selected:view.frame===f.id&&view.lane===lane,filled:(view.draft?.rows??[]).some(r=>r.frame===f.id&&r.lane===lane)},w/2+(i-2)*cellStep,160+j*50);
 }
 if(ix>0)add({kind:'browse',frame:F[ix-1].id,delta:-1},36,pageTop+24);
 if(ix+1<F.length)add({kind:'browse',frame:F[ix+1].id,delta:1},w-36,pageTop+24);
 for(const [i,v] of VOICES.entries()){
  const list=meta.events.filter(e=>e.voice===v&&e.start>=browse.start&&e.start<browse.end);
  for(const [j,e] of list.entries()){
   add({kind:'source',sourceId:e.id,voice:v,note:e.note,start:e.start,end:e.end,point:pp(e.start,v),
    selected:view.sourceId===e.id},w/2+(j-(list.length-1)/2)*cellStep,pageTop+82+i*49);
  }
 }
 return {controls,project:pp,browse,ix,pageTop};
}
const BRASS='#f2cd9a',LIGHT='#f5ecd2',FROST='#c4ded5',TINT={upper:'#e7cb9e',inner:'#b9ced1',bass:'#b7cbbb'};
function poly(ctx,v,fill,stroke,w=1){
 ctx.beginPath();v.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
 if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.lineWidth=w;ctx.strokeStyle=stroke;ctx.stroke();}
}
function pill(ctx,x,y,w,h,r,fill,edge,weight=1){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=weight;ctx.stroke();}
}
function trace(ctx,ps,c,w=1,dash=[]){
 if(ps.length<2)return;ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
 ctx.strokeStyle=c;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function dot(ctx,p,r,c,edge){
 ctx.beginPath();ctx.arc(p.x,p.y,r,0,2*Math.PI);ctx.fillStyle=c;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=1.4;ctx.stroke();}
}
function tx(ctx,t,x,y,c,size=11,weight='650',align='center'){
 ctx.fillStyle=c;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,x,y);
}
const identity=c=>c?(c.kind==='window'?'cell:'+c.frame+':'+c.lane:c.kind==='source'?'source:'+c.sourceId:'browse:'+c.frame):null;
function paint(ctx,w,h,view,focus){
 const g=projectForegroundControls(w,h,view);if(!g.browse)return;
 const {project:P,controls,pageTop}=g,{meta}=view;
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#253d48');bg.addColorStop(.55,'#354e59');bg.addColorStop(1,'#263942');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 tx(ctx,'原谱绝对时间 · 三层',13,18,LIGHT,13,'750','left');
 tx(ctx,'拍 →',w-15,18,FROST,11,'750','right');
 const a=P(0,'upper'),b=P(meta.total,'upper'),c=P(meta.total,'bass'),z=P(0,'bass');
 poly(ctx,[{x:a.x-8,y:a.y-12},{x:b.x+9,y:b.y-12},{x:c.x+11,y:c.y+15},{x:z.x-12,y:z.y+15}],'#485f66','#92a49b');
 const chosen=meta.frames.find(f=>f.id===view.frame);
 if(chosen){
  const l=P(chosen.start,'upper'),r=P(chosen.end,'upper'),m=P(chosen.end,'bass'),n=P(chosen.start,'bass');
  poly(ctx,[{x:l.x,y:l.y-9},{x:r.x,y:r.y-9},{x:m.x,y:m.y+10},{x:n.x,y:n.y+10}],'#d7bc8a2a','#b4ab91',.9);
 }
 for(const [i,f] of meta.frames.entries()){
  const l=P(f.start,'upper'),r=P(f.end,'upper'),y=(l.y+r.y)/2-14;
  const c=chosen?.id===f.id?BRASS:'#adbbb0';
  trace(ctx,[{x:l.x,y:y+4},{x:l.x,y},{x:r.x,y},{x:r.x,y:y+4}],c,.95);
  tx(ctx,String(i+1),(l.x+r.x)/2,y-5,c,8.7,'760');
 }
 for(const bar of meta.bars){
  const l=P(bar.start,'upper'),r=P(bar.start,'bass');
  trace(ctx,[{x:l.x,y:l.y-8},{x:r.x,y:r.y+11}],'#92a79f',1.05);
 }
 for(const v of VOICES){
  const a=P(0,v),b=P(meta.total,v);
  trace(ctx,[{x:a.x,y:a.y+3},{x:b.x,y:b.y+3}],'#243d46',6.6);
  trace(ctx,[a,b],'#89a4a0',1.25);
  tx(ctx,VN[v].slice(0,1),15,a.y,LIGHT,10.5,'770');
 }
 for(const e of meta.events){
  const a=P(e.start,e.voice),b=P(e.end,e.voice),focus=e.id===view.sourceId,tint=TINT[e.voice];
  trace(ctx,[a,b],focus?'#ffdd9c':tint,focus?4:2.35);
  dot(ctx,a,focus?4:2,'#263c48',focus?BRASS:tint);
 }
 const chosenSource=controls.find(x=>x.kind==='source'&&x.selected);
 if(chosenSource){
  const s=chosenSource.point;
  // Measured time is the anchor, not a new onset to be graded.
  trace(ctx,[s,{x:cap(s.x,16,w-16),y:pageTop-8},{x:chosenSource.x,y:chosenSource.top+2}],'#cab98b',1.15,[4,4]);
 }
 pill(ctx,10,pageTop,w-20,h-pageTop-11,8,'#273e49','#a29981',1.15);
 tx(ctx,'源窗 '+(g.ix+1)+' · '+g.browse.label,w/2,pageTop+18,LIGHT,12,'750');
 tx(ctx,format(g.browse.start)+'–'+format(g.browse.end)+' 拍 · 只浏览',w/2,pageTop+35,FROST,9.5,'670');
 for(const [i,v] of VOICES.entries())tx(ctx,VN[v],14,pageTop+57+i*49,TINT[v],9.25,'770','left');
 for(const q of controls){
  const hot=identity(q)===focus;
  const fill=q.selected?'#f1cb9a':q.kind==='browse'?'#3a545d':q.kind==='window'?'#314954':'#3e5960';
  const ink=q.selected?'#25363c':LIGHT;
  pill(ctx,q.left,q.top,q.width,q.height,6,fill,hot?'#fff1c9':q.selected?BRASS:'#aab5aa',hot?2.6:1.12);
  if(q.kind==='window'){
   tx(ctx,VN[q.lane]+' '+q.number,q.x,q.y-5,ink,11.1,'780');
   tx(ctx,q.filled?'已有引用':'目标格',q.x,q.y+11,ink,8.4,'660');
  }else if(q.kind==='source'){
   tx(ctx,q.note,q.x,q.y-5,ink,12.1,'790');
   tx(ctx,q.sourceId+'·'+format(q.start),q.x,q.y+11,ink,8.6,'700');
  }else tx(ctx,q.delta<0?'‹':'›',q.x,q.y-1,ink,26,'750');
 }
}
export function mountForegroundDesk(canvas,{onPick,onPreview}={}){
 const unavailable={available:false,render(){},suspend(){},resume(){},dispose(){}};
 if(!canvas?.getContext)return unavailable;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return unavailable;}if(!ctx)return unavailable;
 const d=canvas.ownerDocument,win=d.defaultView;
 let view=null,browse=null,focus=null,press=null,k='',live=false,dead=false,sleep=false;
 const current=()=>({...view,browse:browse??view?.frame});
 function box(){const r=canvas.getBoundingClientRect();return {r,w:r.width-2*canvas.clientLeft,h:r.height-2*canvas.clientTop};}
 const good=({r,w,h})=>!dead&&!sleep&&live&&!d.hidden&&!canvas.hidden&&w>=256&&h>=462&&r.top<win.innerHeight&&r.bottom>0&&r.left<win.innerWidth&&r.right>0;
 function draw(){
  if(!view)return;
  const b=box(),{w,h}=b;if(!good(b))return;
  const ratio=Math.min(2,win.devicePixelRatio||1),j=JSON.stringify([w,h,ratio,view.meta?.id,view.frame,view.lane,view.sourceId,view.draft?.rows,browse,focus]);
  if(j===k)return;k=j;
  const Width=Math.round(w*ratio),Height=Math.round(h*ratio);if(canvas.width!==Width)canvas.width=Width;if(canvas.height!==Height)canvas.height=Height;
  ctx.setTransform(Width/w,0,0,Height/h,0,0);paint(ctx,w,h,current(),focus);
 }
 function hit(e){
  const b=box();if(!view||!good(b))return null;
  const x=e.clientX-b.r.left-canvas.clientLeft,y=e.clientY-b.r.top-canvas.clientTop;
  return projectForegroundControls(b.w,b.h,current()).controls.find(q=>x>=q.left&&x<=q.right&&y>=q.top&&y<=q.bottom);
 }
 const edge=c=>c.kind==='window'?{kind:'window',frame:c.frame,lane:c.lane}:c.kind==='source'?{kind:'source',sourceId:c.sourceId}:{kind:'browse',frame:c.frame};
 function choose(c){
  if(c.kind==='browse'){browse=c.frame;focus=null;press=null;draw();return;}
  onPick?.(edge(c));
 }
 const down=e=>{
  if(!e.isTrusted)return;
  if(e.button!==0||!e.isPrimary){press=null;return;}
  const c=hit(e);press=c?{id:identity(c),x:e.clientX,y:e.clientY,p:e.pointerId}:null;
 };
 const move=e=>{if(press?.p===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)press=null;};
 const clear=()=>{press=null;};
 const up=e=>{
  if(!e.isTrusted)return;const a=press,c=hit(e);press=null;
  if(c&&a?.p===e.pointerId&&identity(c)===a.id&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<=8)choose(c);
 };
 const keyboard=e=>{
  if(!e.isTrusted||e.altKey||e.metaKey||e.ctrlKey)return;
  const b=box();if(!view||!good(b))return;
  const cs=projectForegroundControls(b.w,b.h,current()).controls;if(!cs.length)return;
  const i=cs.findIndex(c=>identity(c)===focus);
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();const step=e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1;
   const c=cs[i<0?(step<0?cs.length-1:0):(i+step+cs.length)%cs.length];focus=identity(c);onPreview?.(edge(c));draw();
  }else if(i>=0&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(!e.repeat)choose(cs[i]);}
 };
 const blur=()=>{focus=null;press=null;draw();};
 const ls={pointerdown:down,pointermove:move,pointerup:up,pointercancel:clear,pointerleave:clear,blur,keydown:keyboard};
 for(const [name,fn] of Object.entries(ls))canvas.addEventListener(name,fn);
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(entries=>{live=entries.some(e=>e.isIntersecting);if(live)draw();else press=null;}):null;
 if(io)io.observe(canvas);else live=true;
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 return {available:true,render(next){if(next?.meta?.id!==view?.meta?.id||next?.frame!==view?.frame){browse=next?.frame;focus=null;press=null;}view=next;draw();},
  suspend(){sleep=true;press=null;},resume(){if(!dead){sleep=false;draw();}},
  dispose(){dead=true;press=null;for(const [name,fn] of Object.entries(ls))canvas.removeEventListener(name,fn);io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}
 };
}
