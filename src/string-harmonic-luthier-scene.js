// Immutable sounding score plus a geometric, editable instrument diagram.
// No tuned outcome, grading field, or accepted allocation enters this scene.
const valid=Number.isFinite;
const IDS=['IV','III','II','I'];
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
const NS='http://www.w3.org/2000/svg',LETTERS='CDEFGAB';
const DURS={.5:'八分',1:'四分',1.5:'附点四分',2:'二分',3:'附点二分',4:'全'};
function strings(meta){return (meta?.strings??[]).filter(s=>IDS.includes(s.id)).slice().sort((a,b)=>IDS.indexOf(a.id)-IDS.indexOf(b.id));}
function positions(meta){
  const places=new Map();
  for(const d of meta?.detents??[]){
    if(!valid(d.x))continue;
    // 2/4 is an authored text alias, never another point on the wood.
    if(!places.has(d.x)||d.id==='1/2')places.set(d.x,d);
  }
  return [...places.values()].sort((a,b)=>a.x-b.x);
}
const lookup=(meta,id)=>meta?.detents?.find(d=>d.id===id);
function makeProjector(w,h){
  const base=h*.187,step=h*.112,slant=Math.min(h*.053,w*.075),a=w<340?56:77,b=w-24;
  return (pos,stringIndex=0)=>{
    const n=valid(stringIndex)?stringIndex:0,edge=1-pos;
    return {x:a+(b-a)*pos+n*(6.6*edge-2.5*pos),y:base+step*n+slant*pos-.82*n*pos};
  };
}
export function projectStringHarmonicsControls(w,h,view){
  if(!view?.meta||w<210||h<355)return {controls:[],project:()=>null};
  const meta=view.meta,s=strings(meta),nodes=positions(meta),project=makeProjector(w,h);
  const pick=view.selection??{},tool=view.tool==='node'?'node':'string',current=s.findIndex(x=>x.id===pick.string);
  const active=lookup(meta,pick.detent),controls=[],top=h-163,sz=46;
  const add=(data,x,y)=>controls.push({...data,x,y,width:sz,height:sz,left:x-sz/2,right:x+sz/2,top:y-sz/2,bottom:y+sz/2});
  if(tool==='string'){
    for(const [i,entry] of s.entries()){
      const point=project(0,i);
      add({kind:'string',string:entry.id,label:entry.id,note:entry.note,point,selected:current===i},w<340?30:40,point.y);
    }
  }else{
    const count=3,sep=w<340?59:70;
    for(const [i,node] of nodes.entries()){
      const row=Math.floor(i/count),col=i%count;
      add({kind:'detent',detent:node.id,position:node.x,label:node.id==='0'?'0':node.label??node.id,
        point:current<0?null:project(node.x,current),selected:active?.x===node.x},w/2+(col-1)*sep,top+52+row*52);
    }
  }
  return {controls,project,tool,strings:s,nodes,current,top};
}

function makeNode(doc,tag,attrs={},t){
  const n=doc.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
  if(t!==undefined)n.textContent=t;
  return n;
}
function yPitch(name,top){
  const m=/^([CDEFGAB])(?:[♯♭#b])?(-?\d+)$/.exec(name??'');
  return m?top+32-(Number(m[2])*7+LETTERS.indexOf(m[1])-30)*4:top+16;
}
export function printedHarmonicScore(meta){
  const title=meta?.title??'实音谱',score=meta?.score??[],marks=[];
  const description=score.map(n=>{
    const local='第 '+n.bar+' 小节 · 第 '+n.beat+' 拍';
    const dur=DURS[n.duration]??n.duration+' 拍';
    return local+'：'+dur+(n.rest?'休止符':'实音 '+n.note)+'。';
  });
  if(typeof document==='undefined'||!meta)return {svg:null,description,marks,title};
  const doc=document,svg=makeNode(doc,'svg',{viewBox:'0 0 348 135','aria-hidden':'true'});
  const a=(tag,v,t)=>svg.appendChild(makeNode(doc,tag,v,t));
  const L=(x1,y1,x2,y2,w=1)=>a('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':w});
  const P=(d,w=1.65)=>a('path',{d,fill:'none',stroke:'currentColor','stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round'});
  const C=(cx,cy,r)=>a('circle',{cx,cy,r,fill:'currentColor'});
  const T=(x,y,t,size=10,extra={})=>a('text',{x,y,fill:'currentColor','font-family':'system-ui,sans-serif','font-size':size,...extra},t);
  const top=65,left=16,origin=81,end=333,at=t=>origin+(end-origin)*t/meta.beats;
  for(let i=0;i<5;i++)L(left,top+i*8,end,top+i*8,.95);
  L(left,top,left,top+32,1.2);
  P('M31 '+(top+42)+' c9 3 11-9 6-22 l-6-22 c-3-8-1-14 4-19 c7 7 2 17-6 24 c-14 10-9 22 1 21 c10-1 13-13 5-16 c-5-2-10 4-8 9 m4 24 q-5 2-3 5 q2 4 6 0');
  const major=String(meta.key??''),sig=major.startsWith('D')?[['F♯5',46],['C♯5',55]]:major.startsWith('G')?[['F♯5',49]]:[];
  for(const [note,x] of sig){
    const y=yPitch(note,top);L(x-1,y-7,x-1,y+6,1.25);L(x+2,y-8,x+2,y+5,1.25);L(x-3,y-1,x+5,y-3,1.45);L(x-3,y+3,x+5,y+1,1.45);
  }
  T(65,top+13,meta.meter?.num??'',12,{'font-weight':'800'});
  T(65,top+27,meta.meter?.den??'',12,{'font-weight':'800'});
  for(const bar of meta.bars??[]){
    const x=at(bar.end);L(x,top,x,top+32,bar.end===meta.beats?2.65:1.12);
    T(at(bar.start)+5,20,'第 '+bar.id+' 小节',10,{'font-weight':'750'});
  }
  for(const n of score){
    const x=at(n.at)+7,d=n.duration;
    if(n.rest){
      const cy=top+15,attrs={'data-rest':n.at,'data-duration':d};
      const g=a('g',attrs);
      function add(tag,v){g.appendChild(makeNode(doc,tag,v));}
      if(d===.5){
        add('circle',{cx:x-1.5,cy:cy-3,r:2.55,fill:'currentColor'});
        add('path',{d:'M'+(x-1.5)+' '+(cy-3)+' q2 7 6.6-1 l-5.5 15.5',fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round'});
      }else add('path',{d:'M'+(x-1)+' '+(cy-9)+' l5 8-5 5 q-4 6 3 8',fill:'none',stroke:'currentColor','stroke-width':2.1,'stroke-linecap':'round','stroke-linejoin':'round'});
      continue;
    }
    const y=yPitch(n.note,top),dir=y<top+16?1:-1,sx=x-dir*4.55;
    for(let q=top-8;q>=y;q-=8)L(x-7.2,q,x+7.2,q);
    for(let q=top+40;q<=y;q+=8)L(x-7.2,q,x+7.2,q);
    a('ellipse',{cx:x,cy:y,rx:5.1,ry:3.5,transform:'rotate(-20 '+x+' '+y+')',fill:d>=2?'none':'currentColor',stroke:'currentColor','stroke-width':1.6,
      'data-midi':n.midi,'data-at':n.at,'data-duration':d,'data-id':n.id});
    if(d!==4)L(sx,y,sx,y+dir*23,1.5);
    if(d===.5)P('M'+sx+' '+(y+dir*23)+' q4 '+(-dir*4)+' 6 '+(-dir*9)+' q1 '+(-dir*4)+' 0 '+(-dir*7));
    if(d===1.5||d===3)C(x+10,(y-top)%8===0?y-3.8:y,1.65);
  }
  return {svg,description,marks,title};
}

const BRASS='#f1c996',CREAM='#f6e9d0',COOL='#cedbd6';
const shade=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function poly(ctx,ps,fill,stroke,w=1){
  if(ps.length<2||ps.some(p=>!p))return;
  ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.lineWidth=w;ctx.strokeStyle=stroke;ctx.stroke();}
}
function stroke(ctx,ps,color,w=1,dash=[]){
  if(ps.length<2||ps.some(p=>!p))return;
  ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.strokeStyle=color;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
}
function pill(ctx,x,y,w,h,r,fill,stroke,weight=1){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke();}
}
function disk(ctx,p,r,fill,line,w=1.25){
  ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();if(line){ctx.lineWidth=w;ctx.strokeStyle=line;ctx.stroke();}
}
function tx(ctx,t,x,y,c,size,weight='650',align='center'){
  ctx.fillStyle=c;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,x,y);
}
function paint(ctx,w,h,view,focused){
  const g=projectStringHarmonicsControls(w,h,view);
  if(!g.tool)return;
  const {project:P,tool,top,controls,current}=g;
  const sel=view.selection??{},d=lookup(view.meta,sel.detent);
  const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#273a45');sky.addColorStop(.6,'#3c4b51');sky.addColorStop(1,'#283c45');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  tx(ctx,'木工台 · 四弦实位',14,22,CREAM,13.4,'760','left');
  tx(ctx,'从琴枕量起',w-14,22,COOL,10.5,'700','right');
  const b=[P(-.08,-.43),P(1.05,-.43),P(1.05,3.41),P(-.08,3.41)];
  poly(ctx,b.map(p=>({x:p.x+2,y:p.y+11})),'#29363e','#6b7978');
  const wood=ctx.createLinearGradient(0,b[0].y,0,b[3].y+12);wood.addColorStop(0,'#667472');wood.addColorStop(.47,'#4c5d5c');wood.addColorStop(1,'#556763');
  poly(ctx,b,wood,'#a5977e',1.25);
  poly(ctx,[b[3],b[2],{x:b[2].x+2,y:b[2].y+11},{x:b[3].x+2,y:b[3].y+11}],'#645646','#a89777',1);
  for(let j=0;j<15;j++){
    const y=-.36+j*.255;
    stroke(ctx,[P(-.06,y),P(.99,y)],j%3===0?'#839187':'#5f7371',j%3===0?.75:.49);
  }
  for(const n of g.nodes){
    if(n.x<=0)continue;
    stroke(ctx,[P(n.x,-.37),P(n.x,3.32)],'#9f9f84',.85,[2,4]);
    for(let i=0;i<g.strings.length;i++){
      disk(ctx,P(n.x,i),2.1,'#a7b2a4','#566865',.85);
    }
  }
  for(const x of [0,1]){
    const a=P(x,-.33),b=P(x,3.33),pad=4;
    poly(ctx,[{x:a.x-pad,y:a.y-2},{x:a.x+pad,y:a.y-2},{x:b.x+pad,y:b.y+3},{x:b.x-pad,y:b.y+3}],x===0?'#b9aa8b':'#c8a073','#e5c9a1',1.15);
    tx(ctx,x===0?'琴枕 0':'琴桥',a.x,a.y-13,CREAM,10.5,'740');
  }
  for(const [i,string] of g.strings.entries()){
    const a=P(0,i),z=P(1,i),c=current===i?BRASS:i%2===0?'#d5d1b6':'#b6c3bd';
    stroke(ctx,[{x:a.x,y:a.y+1.8},{x:z.x,y:z.y+1.8}],'#2d454c',3.05);
    stroke(ctx,[a,z],c,current===i?2.55:1.65-i*.16);
    const q=shade(a,z,.91);
    tx(ctx,string.note,q.x,q.y-13,CREAM,11,'730');
    if(tool==='node'){
      pill(ctx,11,a.y-10,33,20,4,current===i?'#e8c698':'#2e444b',current===i?BRASS:'#87938b');
      tx(ctx,string.id,27,a.y,current===i?'#25383c':CREAM,11,'760');
    }
  }
  if(d&&current>=0){
    const q=P(d.x,current),m=sel.method;
    if(m==='touch'){
      const t={x:q.x,y:q.y-13};stroke(ctx,[q,t],'#ead8af',1.25,[2,3]);disk(ctx,t,6.2,'#30444c','#f7dbab',1.7);
    }else if(m==='stop'){
      pill(ctx,q.x-6,q.y-9,12,9,2,'#f0cf98','#6e5942',1.1);stroke(ctx,[q,{x:q.x,y:q.y+6}],'#f8e4ba',1.4);
    }else disk(ctx,q,5.1,'#34494f',BRASS,1.65);
  }
  pill(ctx,12,top,w-24,147,8,'#2a3c46','#988e76',1.1);
  tx(ctx,tool==='node'?(current<0?'位置放大 · 未选琴弦':g.strings[current].id+' 弦 · 位置放大'):'沿弦选择实际挂点',22,top+15,CREAM,12,'750','left');
  if(tool==='string'){
    const chosen=current<0?'尚未选择琴弦':g.strings[current].id+' 弦 · 开放弦 '+g.strings[current].note;
    tx(ctx,chosen,w/2,top+61,BRASS,16,'780');
    tx(ctx,'选弦不写入，也不自动发声',w/2,top+95,COOL,11.7,'650');
  }else{
    for(const c of controls.filter(c=>c.point)){
      const rail=top-7, pivot=clip(c.point.x,19,w-19);
      stroke(ctx,[c.point,{x:pivot,y:rail},{x:c.x,y:c.top+5}],c.selected?'#e8cba4':'#a4b5a7',c.selected?1.5:.9,c.selected?[]:[3,4]);
    }
  }
  for(const c of controls){
    const active=focused===(c.kind==='string'?c.string:c.detent);
    if(c.kind==='string')stroke(ctx,[{x:c.right,y:c.y},c.point],c.selected?BRASS:'#a1a899',1.35);
    pill(ctx,c.left,c.top,c.width,c.height,6,c.selected?'#f1c99b':'#344f57',active?'#ffedc7':c.selected?BRASS:'#a9b2a4',active?2.45:1.15);
    const fg=c.selected?'#23373c':CREAM;
    tx(ctx,c.label,c.x,c.y+(c.kind==='string'?-4:0),fg,c.kind==='string'?13:12,'790');
    if(c.kind==='string')tx(ctx,c.note,c.x,c.y+12,fg,10.4,'680');
  }
}
export function mountStringHarmonics(canvas,{onPick,onPreview}={}){
  const unavailable={available:false,render(){},suspend(){},resume(){},dispose(){}};
  if(!canvas?.getContext)return unavailable;
  let ctx;try{ctx=canvas.getContext('2d');}catch{return unavailable;}if(!ctx)return unavailable;
  const d=canvas.ownerDocument,win=d.defaultView;
  let view=null,key='',focus=null,press=null,live=false,suspended=false,dead=false;
  const identity=c=>c?.string??c?.detent;
  const edge=c=>c.kind==='string'?{kind:'string',string:c.string}:{kind:'detent',detent:c.detent};
  function dims(){const r=canvas.getBoundingClientRect();return {r,w:r.width-2*canvas.clientLeft,h:r.height-2*canvas.clientTop};}
  const good=({r,w,h})=>!dead&&!suspended&&live&&!d.hidden&&!canvas.hidden&&w>=210&&h>=355&&r.top<win.innerHeight&&r.bottom>0&&r.left<win.innerWidth&&r.right>0;
  function draw(){
    if(!view)return;
    const v=dims(),{w,h}=v;if(!good(v))return;
    const dpr=Math.min(2,win.devicePixelRatio||1);
    const k=JSON.stringify([w,h,dpr,view.meta?.id,view.tool,view.selection,focus]);if(k===key)return;key=k;
    const W=Math.round(w*dpr),H=Math.round(h*dpr);if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
    ctx.setTransform(W/w,0,0,H/h,0,0);paint(ctx,w,h,view,focus);
  }
  function which(e){
    const v=dims();if(!view||!good(v))return null;
    const x=e.clientX-v.r.left-canvas.clientLeft,y=e.clientY-v.r.top-canvas.clientTop;
    return projectStringHarmonicsControls(v.w,v.h,view).controls.find(c=>x>=c.left&&x<=c.right&&y>=c.top&&y<=c.bottom);
  }
  const down=e=>{
    if(!e.isTrusted)return;
    if(e.button!==0||!e.isPrimary){press=null;return;}
    const c=which(e);press=c?{id:identity(c),x:e.clientX,y:e.clientY,p:e.pointerId}:null;
  };
  const move=e=>{if(press?.p===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)press=null;};
  const cancel=()=>{press=null;};
  const up=e=>{
    if(!e.isTrusted)return;
    const c=which(e),p=press;press=null;
    if(c&&p?.p===e.pointerId&&p.id===identity(c)&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=8)onPick?.(edge(c));
  };
  const keyboard=e=>{
    if(!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey)return;
    const v=dims();if(!view||!good(v))return;
    const cs=projectStringHarmonicsControls(v.w,v.h,view).controls;if(!cs.length)return;
    const ix=cs.findIndex(c=>identity(c)===focus);
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();const d=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1;
      const c=cs[ix<0?(d<0?cs.length-1:0):(ix+d+cs.length)%cs.length];focus=identity(c);
      onPreview?.(edge(c));draw();
    }else if(ix>=0&&(e.key==='Enter'||e.key===' ')){
      e.preventDefault();if(!e.repeat)onPick?.(edge(cs[ix]));
    }
  };
  const blur=()=>{focus=null;press=null;draw();};
  const ls={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,pointerleave:cancel,keydown:keyboard,blur};
  for(const [name,fn] of Object.entries(ls))canvas.addEventListener(name,fn);
  const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(e=>{live=e.some(i=>i.isIntersecting);if(live)draw();else press=null;}):null;if(io)io.observe(canvas);else live=true;
  const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
  return {available:true,render(next){if(next?.tool!==view?.tool||next?.meta?.id!==view?.meta?.id){focus=null;press=null;}view=next;draw();},
    suspend(){suspended=true;press=null;},resume(){if(!dead){suspended=false;draw();}},
    dispose(){dead=true;press=null;for(const [k,fn] of Object.entries(ls))canvas.removeEventListener(k,fn);io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}
  };
}
