import {REGISTER,SLOTS,noteName,isBlack,pitchClass} from './functional-keyboard-model.js';
const p3=(x,y,z)=>[x,y,z];
const allKeys=[];
let white=0;
for(let n=REGISTER[0];n<=REGISTER[1];n++){
  if(isBlack(n))allKeys.push({note:n,x:white-7,dark:true});
  else allKeys.push({note:n,x:white++-6.5,dark:false});
}
const keys=[...allKeys.filter(k=>!k.dark),...allKeys.filter(k=>k.dark)];
function polygon(ctx,pts,fill,line,width=1,close=true){
  ctx.beginPath();for(const [i,[x,y]] of pts.entries())i?ctx.lineTo(x,y):ctx.moveTo(x,y);
  if(close)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(line){ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke();}
}
function perspective(w,h){
  const zoom=Math.min(w*1.32,h*2.15);
  const c=Math.cos(.52),s=Math.sin(.52);
  return ([x,y,z])=>{
    const a=y-8.7,b=z+14.7,depth=b*c-a*s;
    return [w*.5+x*zoom/depth,h*.99-(a*c+b*s)*zoom/depth];
  };
}
function outline(p,key){
  const {x,dark}=key,a=x-(dark?.31:.475),b=x+(dark?.31:.475),near=dark?5.73:2.25,far=8.71,y=dark?1.59:1.23;
  return {area:[p3(a,y,near),p3(b,y,near),p3(b,y,far),p3(a,y,far)].map(p),
    front:[p3(a,y-.16,near),p3(b,y-.16,near),p3(b,y,near),p3(a,y,near)].map(p),
    label:p(p3(x,y+.02,dark?near+.36:near+.67)),center:p(p3(x,y,dark?near+.72:near+.8))};
}
function slotPoint(p,i){
  const slot=SLOTS[i],x=(slot.bar-1.5)*4.44+([-1.14,0,1.14][[0,2,3].indexOf(slot.beat)]);
  const y=3.22,z=13.4;
  const corners=[p3(x-.47,y-.31,z),p3(x+.47,y-.31,z),p3(x+.47,y+.31,z),p3(x-.47,y+.31,z)].map(p);
  return {i,area:corners,center:p(p3(x,y,z))};
}
export function keyboardStageTargets(w,h){
  const camera=perspective(w,h);
  return {keys:keys.map(key=>({...key,...outline(camera,key)})).reverse(),slots:SLOTS.map((_,i)=>slotPoint(camera,i))};
}
function inside(x,y,area){
  let hit=false;
  for(let i=0,j=area.length-1;i<area.length;j=i++){
    const [ax,ay]=area[i],[bx,by]=area[j];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)hit=!hit;
  }
  return hit;
}
function background(ctx,p,w,h){
  const light=ctx.createLinearGradient(0,0,w,h);
  light.addColorStop(0,'#1a222c');light.addColorStop(.50,'#2e2337');light.addColorStop(1,'#1d2637');
  ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
  const haze=ctx.createRadialGradient(w*.55,h*.25,0,w*.55,h*.25,w*.69);
  haze.addColorStop(0,'#b28b7263');haze.addColorStop(1,'#a1797100');ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);
  const face=(pts,fill,stroke,width)=>polygon(ctx,pts.map(p),fill,stroke,width);
  const line=(pts,stroke,width)=>polygon(ctx,pts.map(p),null,stroke,width,false);
  face([p3(-15,0,0),p3(15,0,0),p3(13,0,26),p3(-13,0,26)],'#29333e','#6f7384');
  for(let n=-15;n<=15;n+=1.65)line([p3(n,.01,0),p3(n,.01,26)],'#435264',.78);
  for(let z=0;z<=26;z+=1.95)line([p3(-15,.01,z),p3(15,.01,z)],'#435264',.78);
  for(const k of [-1,1]){
    face([p3(k*10,0,5),p3(k*10,0,25),p3(k*10,7,25),p3(k*10,7,5)],'#343845','#605969');
    for(let z=5;z<=24;z+=3.35){
      line([p3(k*9.92,0,z),p3(k*9.92,7,z)],'#768489',2);
      line([p3(k*9.89,3.7,z+.25),p3(k*9.89,5.95,z+.25)],'#b8ac8c',2);
    }
  }
  face([p3(-9.4,.3,13.55),p3(9.4,.3,13.55),p3(9.4,5.38,13.55),p3(-9.4,5.38,13.55)],'#2f3c48','#ab8a75',1.8);
  face([p3(-9.4,5.38,13.55),p3(9.4,5.38,13.55),p3(9.4,5.73,14.3),p3(-9.4,5.73,14.3)],'#6c5754','#ca9e77',1.1);
  face([p3(-7.42,1.05,1.98),p3(7.42,1.05,1.98),p3(7.7,1.2,8.95),p3(-7.7,1.2,8.95)],'#473a47','#b49a84');
  face([p3(-7.42,.4,1.98),p3(7.42,.4,1.98),p3(7.42,1.05,1.98),p3(-7.42,1.05,1.98)],'#3a2938','#af8167');
  line([p3(-7.36,.55,1.96),p3(7.36,.55,1.96)],'#c69874',1.35);
  face([p3(-8,1.33,8.65),p3(8,1.33,8.65),p3(8,1.93,9.15),p3(-8,1.93,9.15)],'#59424e','#bd9c7c');
  for(let n=-7.4;n<=7.4;n+=.34)line([p3(n,1.94,9.2),p3(n*.91,1.78,13.04)],n%3===0?'#e9b674':'#9b856f',.95);
}
function showKeys(ctx,w,geometry,state){
  for(const {note,dark,area,front,label} of [...geometry].reverse()){
    const held=state.note===note,base=dark?'#2b3041':'#e7dac4',rim=held?'#e3ffef':dark?'#8094a0':'#888780';
    const suggestion=state.guides.includes(pitchClass(note));
    const grad=ctx.createLinearGradient(area[3][0],area[3][1],area[1][0],area[1][1]);
    grad.addColorStop(0,held?'#a1dbcb':suggestion?'#c8945a':base);
    grad.addColorStop(1,held?'#e8fff0':suggestion?'#ffe0a3':dark?'#242d3a':'#fff1db');
    polygon(ctx,front,dark?'#171b25':'#a99b8d',rim,.7);
    polygon(ctx,area,grad,rim,held?1.6:.85);
    if(!dark||w>=590){
      ctx.font=`700 ${Math.round(Math.max(9,Math.min(14,w*.024)))}px system-ui`;
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=dark&&!held&&!suggestion?'#faeedb':'#30323c';
      ctx.fillText(noteName(note),label[0],label[1]);
    }
  }
}
function showSlots(ctx,p,w,geometry,state){
  const size=Math.round(Math.max(10,Math.min(20,w*.036)));
  for(const [i,bar] of state.bars.entries()){
    const x=(i-1.5)*4.44,z=13.42;
    polygon(ctx,[p3(x-2,2.5,z),p3(x+2,2.5,z),p3(x+2,5.13,z),p3(x-2,5.13,z)].map(p),'#3d5661','#a49180',1.05);
    const [a,b]=p(p3(x,4.47,z-.07)),[c,d]=p(p3(x,3.86,z-.07));
    ctx.font=`750 ${size}px system-ui`;ctx.fillStyle='#ffe2b7';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(bar.symbol,a,b);
    ctx.font=`710 ${Math.max(9,Math.round(size*.65))}px system-ui`;ctx.fillStyle='#cae4df';ctx.fillText(bar.roman,c,d);
  }
  for(const target of geometry){
    const {i,area,center}=target,selected=state.selected===i,sounding=state.current===i,filled=Number.isInteger(state.draft[i]);
    polygon(ctx,area,sounding?'#b6e5d0':selected?'#f0c697':filled?'#4e7a76':'#2a3c4b',
      sounding?'#f4ffdf':selected?'#ffecbe':'#a1b8b2',selected?1.55:1);
    ctx.font=`730 ${Math.max(9,Math.round(size*.59))}px system-ui`;ctx.fillStyle=sounding||selected?'#243544':'#f6ede0';
    ctx.fillText(String(SLOTS[i].beat+1),center[0],center[1]);
  }
}
export function mountFunctionalStage(canvas,{note,slot}){
  let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* accessible keyboard is complete */}
  if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
  canvas.dataset.renderer='perspective';
  const win=canvas.ownerDocument.defaultView,buffer=canvas.ownerDocument.createElement('canvas');
  let cache;try{cache=buffer.getContext('2d',{alpha:false});}catch{/* direct drawing remains available */}
  let data,w=0,h=0,dpr,p,geometry;
  function render(resize=false){
    if(!data)return;
    if(!w||resize){
      const b=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(b.width)),height=Math.max(1,Math.round(b.height));
      const ratio=Math.min(2,win.devicePixelRatio||1,1680/width);
      if(width!==w||height!==h||ratio!==dpr){
        w=width;h=height;dpr=ratio;p=perspective(w,h);geometry=keyboardStageTargets(w,h);
        canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
        if(cache){buffer.width=canvas.width;buffer.height=canvas.height;cache.setTransform(dpr,0,0,dpr,0,0);background(cache,p,w,h);}
      }
    }
    if(cache)ctx.drawImage(buffer,0,0,w,h);else background(ctx,p,w,h);
    showSlots(ctx,p,w,geometry.slots,data);
    showKeys(ctx,w,geometry.keys,data);
  }
  canvas.addEventListener('pointerdown',(e)=>{
    if(!geometry||e.button!==0||e.isPrimary===false)return;
    const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*w/b.width,y=(e.clientY-b.top)*h/b.height;
    const key=geometry.keys.find(k=>inside(x,y,k.area));
    if(key){e.preventDefault();note(key.note);return;}
    const selected=geometry.slots.find(s=>inside(x,y,s.area));
    if(selected){e.preventDefault();slot(selected.i);}
  });
  if(win.ResizeObserver)new win.ResizeObserver(()=>render(true)).observe(canvas);
  else win.addEventListener('resize',()=>render(true));
  return {render(next){data=next;render();}};
}
