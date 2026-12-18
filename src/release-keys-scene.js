// Source score and real player edges are separate. This view never receives
// expected performance events, grade, or a reference playback highlight.
const H=['right','left'];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const handName={right:'右手',left:'左手'};
const goodMidi=n=>Number.isInteger(n)&&n>=0&&n<=127;
const htmlStaff={right:'upper',left:'lower'};
const NS='http://www.w3.org/2000/svg',LETTERS='CDEFGAB';
function allKeys(meta){
  const q=meta?.keys;
  return (Array.isArray(q)?q:Object.values(q??{}).flat()).filter(k=>k&&H.includes(k.hand)&&goodMidi(k.midi));
}
function handKeys(meta,hand){return allKeys(meta).filter(k=>k.hand===hand).sort((a,b)=>a.midi-b.midi);}
function heldList(view,hand){
  const n=(view.held??view.pressed)?.[hand]??(view.held??view.pressed)?.[htmlStaff[hand]];
  if(Array.isArray(n))return n.map(m=>typeof m==='object'?m.midi:m);
  if(n instanceof Set)return [...n];
  if(goodMidi(n))return [n];
  if(goodMidi(n?.midi))return [n.midi];
  return [];
}
export function projectReleaseKeysControls(w,h,view){
  if(!view?.meta||w<244||h<185)return {keys:[],manuals:[]};
  const manuals=H.map((hand,i)=>{
    const raw=handKeys(view.meta,hand),n=raw.length;
    const gap=w<340?4:7,keyW=clamp((w-25-gap*Math.max(0,n-1))/Math.max(1,n),44,76);
    const y=h*(i===0?.29:.73),keyH=clamp(h*.30,46,74),selected=heldList(view,hand);
    const keys=raw.map((k,j)=>{
      const x=w/2+(j-(n-1)/2)*(keyW+gap);
      return {kind:'key',id:k.id??hand+'-'+k.midi,hand,midi:k.midi,code:k.code,key:k.key,note:k.note,
        held:selected.includes(k.midi),x,y,width:keyW,height:keyH,left:x-keyW/2,right:x+keyW/2,top:y-keyH/2,bottom:y+keyH/2};
    });
    return {hand,keys,y,railTop:y-keyH*.53,railBottom:y+keyH*.63};
  });
  return {keys:manuals.flatMap(r=>r.keys),manuals};
}

function node(doc,tag,a,t){const n=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(a))n.setAttribute(k,String(v));if(t!==undefined)n.textContent=t;return n;}
const dt={1:'八分',2:'四分',3:'附点四分',4:'二分',6:'附点二分',8:'全'};
const seq=(meta,h)=>(meta.score?.[h]??[]).slice().sort((a,b)=>a.start-b.start);
const barText=(n)=>n.bar?.id??n.bar;
function staffY(n,base,t){
  const m=/^([CDEFGAB])(?:[♭♯#b])?(-?\d+)$/.exec(n??'');
  return m?t+32-(Number(m[2])*7+LETTERS.indexOf(m[1])-base)*4:t+16;
}
export function printedReleaseKeysScore(meta){
  const description=[],marks=[],title=meta?.title??'双手原谱';
  if(!meta)return {svg:null,description,marks,title};
  for(const h of H)for(const n of seq(meta,h)){
    const dur=dt[n.end-n.start]??(n.end-n.start)+' 格';
    const line=handName[h]+' · 第 '+barText(n)+' 小节 · '+n.start+'–'+n.end+' 格：'+(n.rest?dur+'休止符':dur+'音符 '+n.note)+
      (n.tieOut?'，连到下一个同音':n.tieIn?'，延续上一个音，不重新按键':'')+'。';
    description.push(line);
    if(n.tieOut){
      const b=seq(meta,h).find(q=>q.start===n.end&&q.tieIn&&q.midi===n.midi);
      if(b)marks.push(handName[h]+' '+n.note+' 的连音线跨过第 '+barText(n)+' 与第 '+barText(b)+' 小节之间的小节线。');
    }
  }
  if(typeof document==='undefined')return {svg:null,description,marks,title};
  const doc=document,svg=node(doc,'svg',{viewBox:'0 0 335 178','aria-hidden':'true'});
  const add=(tag,a,t)=>svg.appendChild(node(doc,tag,a,t));
  const L=(x1,y1,x2,y2,w=1)=>add('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':w});
  const P=(d,w=1.7)=>add('path',{d,fill:'none',stroke:'currentColor','stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round'});
  const T=(x,y,t,size=10,attrs={})=>add('text',{x,y,fill:'currentColor','font-family':'system-ui,sans-serif','font-size':size,...attrs},t);
  const C=(cx,cy,r)=>add('circle',{cx,cy,r,fill:'currentColor'});
  const ticks=meta.ticks??Math.max(...meta.bars.map(b=>b.end)),edge=t=>77+(249*t/ticks);
  const right=edge(ticks),meter=String(meta.meter??'4/4').split('/');
  const topR=45,topL=113;
  // The physical barline connects both staves. Rests are independent below it.
  for(const bar of meta.bars){
    const q=edge(bar.end);
    L(q,topR,q,topL+32,bar.end===ticks?2.8:1.12);
    T(edge(bar.start)+5,23,'第 '+bar.id+' 小节',10,{'font-weight':700});
  }
  L(15,topR,15,topL+32,1.25);
  P('M14 46 c-7 1-5 14-5 26 v12 q0 10-6 11 q6 2 6 12 v12 c0 13-2 24 5 26',1.15);
  const modeG=typeof meta.key==='string'&&/^(G\b|G大调)/.test(meta.key);
  for(const [hand,top,base] of [['right',topR,30],['left',topL,18]]){
    T(44,top-14,handName[hand],9.5,{'font-weight':750});
    for(let i=0;i<5;i++)L(15,top+i*8,right,top+i*8,.9);
    if(hand==='right')P('M30 '+(top+43)+' c9 2 11-9 6-23 l-6-20 c-3-8-1-14 4-19 c7 7 2 17-6 23 c-14 11-9 22 1 21 c10-1 13-13 5-16 c-5-2-10 4-8 9 m4 24 q-5 2-3 5 q2 4 6 0');
    else{P('M19 '+(top+28)+' q16-8 16-19 q-1-8-10-5 q-5 1-5 6 q0 4 4 4',2.1);C(24,top+12,2.25);C(41,top+9,1.7);C(41,top+16,1.7);}
    if(modeG){
      const x=48,y=staffY(hand==='right'?'F♯5':'F♯3',base,top);
      L(x-1,y-7,x-1,y+6,1.35);L(x+2,y-8,x+2,y+5,1.35);L(x-4,y-1,x+5,y-3,1.6);L(x-4,y+3,x+5,y+1,1.6);
    }
    T(60,top+13,meter[0],12,{'font-weight':750});T(60,top+27,meter[1],12,{'font-weight':750});
    const notes=seq(meta,hand);
    for(const n of notes){
      const x=edge(n.start)+8,len=n.end-n.start,mid=top+16;
      if(n.rest){
        const group=node(doc,'g',{'data-hand':hand,'data-rest':n.start});
        if(len===4||len===8)group.append(node(doc,'rect',{x:x-4,y:len===4?mid-4:mid,width:9,height:4,fill:'currentColor'}));
        else group.append(node(doc,'path',{d:'M'+(x-1)+' '+(mid-10)+' l5 8-5 5 q-4 6 3 8',fill:'none',stroke:'currentColor','stroke-width':2.15,'stroke-linejoin':'round','stroke-linecap':'round'}));
        if(len===3)group.append(node(doc,'circle',{cx:x+9,cy:mid,r:1.7,fill:'currentColor'}));svg.append(group);continue;
      }
      const y=staffY(n.note,base,top),dir=y<top+16?1:-1,sx=x-dir*4.3;
      for(let z=top-8;z>=y;z-=8)L(x-7,z,x+7,z);
      for(let z=top+40;z<=y;z+=8)L(x-7,z,x+7,z);
      add('ellipse',{cx:x,cy:y,rx:4.75,ry:3.45,transform:'rotate(-20 '+x+' '+y+')',fill:len>=4?'none':'currentColor',stroke:'currentColor','stroke-width':1.55,
        'data-midi':n.midi,'data-tick':n.start,'data-hand':hand});
      if(len<8)L(sx,y,sx,y+dir*22,1.43);
      if(len===1)P('M'+sx+' '+(y+dir*22)+' q4 '+(-dir*4)+' 6 '+(-dir*8)+' q2 '+(-dir*4)+' 0 '+(-dir*7));
      if(len===3||len===6)C(x+8,(y-top)%8===0?y-3.5:y,1.6);
    }
    for(const n of notes.filter(x=>x.tieOut&&!x.rest)){
      const q=notes.find(q=>q.start===n.end&&q.tieIn&&q.midi===n.midi);
      if(!q)continue;
      const x=edge(n.start)+12,z=edge(q.start)+4,y=staffY(n.note,base,top)+5.7;
      add('path',{d:'M'+x+' '+y+' Q'+((x+z)/2)+' '+(y+14)+' '+z+' '+y,fill:'none',stroke:'currentColor','stroke-width':1.85,
        'data-tie':hand,'data-tie-from':n.start,'data-tie-to':q.start});
    }
  }
  return {svg,description,marks,title};
}

function p(ctx,v,fill,s,w=1){
  ctx.beginPath();v.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if(s){ctx.strokeStyle=s;ctx.lineWidth=w;ctx.stroke();}
}
function box(ctx,x,y,w,h,r,fill,stroke,weight=1){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=weight;ctx.strokeStyle=stroke;ctx.stroke();}
}
function line(ctx,x1,y1,x2,y2,c,w=1){
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke();
}
function text(ctx,t,x,y,color,size=12,weight='650',align='center'){
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,x,y);
}
function sharpMidi(m){return [1,3,6,8,10].includes(m%12);}
function keyPaint(ctx,k,c){
  const black=sharpMidi(k.midi),dip=k.held?4:0,L=k.left+1,R=k.right-1,t=k.top+dip,b=k.bottom-1;
  const edge=k.held?'#f9d792':black?'#7e9a9a':'#ddcfb3';
  const shadow=ctx.createLinearGradient(0,t,0,b);
  if(k.held){shadow.addColorStop(0,'#e0ad66');shadow.addColorStop(1,'#f7d9a2');}
  else if(black){shadow.addColorStop(0,'#2d454c');shadow.addColorStop(1,'#425a5d');}
  else{shadow.addColorStop(0,'#aebcb6');shadow.addColorStop(.57,'#e0ddca');shadow.addColorStop(1,'#f1e4c7');}
  p(ctx,[[L,t+9],[R,t+9],[R,b+7],[L,b+7]],k.held?'#9e704c':black?'#24343d':'#8e9081','#243741');
  p(ctx,[[L+4,t],[R-4,t],[R,b],[L,b]],shadow,edge,c?2.6:1);
  line(ctx,L+4,b-6,R-4,b-6,k.held?'#a48455':black?'#739094':'#9d9b89',.9);
  text(ctx,k.note??String(k.midi),k.x,t+23,black&&!k.held?'#f4e7c6':'#273438',14,'800');
  text(ctx,k.held?'按住':(k.key??'').toUpperCase(),k.x,t+42,black&&!k.held?'#d3e5df':'#364241',10.5,'725');
}
function paint(ctx,w,h,view,focus){
  const {manuals}=projectReleaseKeysControls(w,h,view);
  const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#243a47');bg.addColorStop(.48,'#3f5965');bg.addColorStop(1,'#223441');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const active=view.selectedHand??view.hand??'right';
  for(const {keys,hand,railTop,railBottom} of manuals){
    const current=active===hand,cy=railTop-12;
    p(ctx,[[13,railTop-2],[w-13,railTop-2],[w-6,railBottom],[6,railBottom]],'#465b60',current?'#ddba83':'#9aaba3',current?1.45:1);
    p(ctx,[[6,railBottom],[w-6,railBottom],[w-4,railBottom+6],[4,railBottom+6]],'#253743','#7a8f91',.95);
    line(ctx,9,railBottom+3,w-9,railBottom+3,current?'#caba98':'#6b8390',1.4);
    text(ctx,handName[hand]+' · '+(hand==='right'?'高音谱':'低音谱'),13,cy,current?'#f7dda9':'#d3e4df',11.5,'790','left');
    const n=keys.filter(k=>k.held).length;
    text(ctx,n?'实际按住 '+n+' 键':'当前未按',w-13,cy,n?'#fff0bb':'#b9ccc3',10.5,'680','right');
    for(const k of keys)keyPaint(ctx,k,focus===k.id);
  }
}
function edge(k,token,e,inputMode,input,cancelled=false){
  return {kind:'key',id:k.id,hand:k.hand,midi:k.midi,code:k.code,key:k.key,token,input,inputMode,
    timeStamp:e?.timeStamp,cancelled};
}
export function mountReleaseKeys(canvas,{onPress,onRelease,onToggle,onChoose}={}){
  const unavailable={available:false,render(){},suspend(){},resume(){},dispose(){}};
  if(!canvas?.getContext)return unavailable;
  let ctx;try{ctx=canvas.getContext('2d');}catch{return unavailable;}if(!ctx)return unavailable;
  const d=canvas.ownerDocument,win=d.defaultView;
  let view=null,focus=null,key='',visible=false,suspended=false,dead=false;
  const presses=new Map();
  function boxSize(){const r=canvas.getBoundingClientRect();return {r,w:r.width-2*canvas.clientLeft,h:r.height-2*canvas.clientTop};}
  const good=({r,w,h})=>!dead&&!suspended&&visible&&!d.hidden&&!canvas.hidden&&w>=244&&h>=185&&r.top<win.innerHeight&&r.bottom>0&&r.left<win.innerWidth&&r.right>0;
  function draw(){
    if(!view)return;
    const b=boxSize(),{w,h}=b;if(!good(b))return;
    const dpr=Math.min(2,win.devicePixelRatio||1),id=JSON.stringify([w,h,dpr,view.meta?.id,heldList(view,'right'),heldList(view,'left'),view.selectedHand??view.hand,focus]);
    if(key===id)return;key=id;
    const W=Math.round(w*dpr),Hh=Math.round(h*dpr);if(canvas.width!==W)canvas.width=W;if(canvas.height!==Hh)canvas.height=Hh;
    ctx.setTransform(W/w,0,0,Hh/h,0,0);paint(ctx,w,h,view,focus);
  }
  function current(){
    const b=boxSize();return {...b,keys:view&&good(b)?projectReleaseKeysControls(b.w,b.h,view).keys:[]};
  }
  function lookup(e){
    const {keys,r}=current(),x=e.clientX-r.left-canvas.clientLeft,y=e.clientY-r.top-canvas.clientTop;
    return keys.find(k=>x>=k.left&&x<=k.right&&y>=k.top&&y<=k.bottom);
  }
  const down=e=>{
    if(!e.isTrusted||e.button!==0||presses.has(e.pointerId))return;
    const k=lookup(e);if(!k)return;
    const token='projected:'+e.pointerId;
    if(onPress?.(edge(k,token,e,'direct','pointer'))===false)return;
    presses.set(e.pointerId,{k,token});
    try{canvas.setPointerCapture(e.pointerId);}catch{/* window up still closes captured state */}
  };
  function end(e,cancelled=false){
    const rec=presses.get(e.pointerId);
    if(!rec)return;presses.delete(e.pointerId);
    onRelease?.(edge(rec.k,rec.token,e,'direct','pointer',cancelled));
    try{if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);}catch{/* already released */}
  }
  const up=e=>{if(e.isTrusted)end(e);};
  const cancel=e=>{if(e.isTrusted)end(e,true);};
  const clear=()=>{for(const id of [...presses.keys()])end({pointerId:id},true);};
  const keyboard=e=>{
    if(!e.isTrusted||e.altKey||e.metaKey||e.ctrlKey)return;
    const {keys}=current(),previous=keys.find(k=>k.id===focus);
    if(!keys.length)return;
    const active=view.selectedHand??view.hand??'right',p=previous??keys.find(k=>k.hand===active)??keys[0];
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();const hand=e.key==='ArrowUp'?'right':e.key==='ArrowDown'?'left':p.hand;
      const bank=keys.filter(k=>k.hand===hand);if(!bank.length)return;
      const i=bank.findIndex(k=>k.id===p.id);
      const k=i<0?bank.reduce((a,b)=>Math.abs(a.x-p.x)<Math.abs(b.x-p.x)?a:b):bank[clamp(i+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0),0,bank.length-1)];
      focus=k.id;onChoose?.({kind:'key',hand:k.hand,midi:k.midi,id:k.id});draw();
    }else if((e.key==='Enter'||e.key===' ')&&previous&&!e.repeat&&(view.inputMode??view.keyMode)==='sticky'){
      e.preventDefault();onToggle?.(edge(previous,'sticky:canvas:'+previous.id,e,'sticky','keyboard'));
    }
  };
  const blur=()=>{focus=null;draw();};
  canvas.addEventListener('pointerdown',down);canvas.addEventListener('lostpointercapture',cancel);
  canvas.addEventListener('keydown',keyboard);canvas.addEventListener('blur',blur);
  win.addEventListener('pointerup',up,true);win.addEventListener('pointercancel',cancel,true);
  const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(e=>{visible=e.some(x=>x.isIntersecting);if(visible)draw();}):null;
  if(io)io.observe(canvas);else visible=true;
  const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
  if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
  return {available:true,render(next){
    if(next?.meta?.id!==view?.meta?.id){focus=null;clear();}
    view=next;draw();
  },suspend(){suspended=true;clear();},resume(){if(!dead){suspended=false;draw();}},
  dispose(){dead=true;clear();canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('lostpointercapture',cancel);
    canvas.removeEventListener('keydown',keyboard);canvas.removeEventListener('blur',blur);win.removeEventListener('pointerup',up,true);win.removeEventListener('pointercancel',cancel,true);
    io?.disconnect();ro?.disconnect();if(!ro)win.removeEventListener('resize',draw);}
  };
}
