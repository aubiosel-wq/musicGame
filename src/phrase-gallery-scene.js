import { pitchName } from './phrase-gallery-model.js';
export function galleryTargets(w,h,count){
  const row=(num,y,height,mode)=>{const span=Math.min(w-18,460),step=span/num,left=(w-span)/2;return Array.from({length:num},(_,i)=>({mode,id:i,x:left+i*step+1,y,w:step-2,h:height}));};
  return [...row(3,h-57,46,'phrase'),...row(count,h-117,48,'note')];
}
export function mountGallery(canvas,onAction){
  let ctx;
  try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
  if(!ctx)return null;
  let paintFrame=null,state=null,w=0,h=0;
  const path=(pts,fill,stroke)=>{ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}};
  const line=(a,b,c)=>{ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=c;ctx.stroke();};
  const label=(s,x,y,size=12,tint='#f6eccc')=>{ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+size+'px system-ui';ctx.fillStyle=tint;ctx.fillText(s,x,y);};
  function paint(){
    paintFrame=null;if(!state)return;
    const box=canvas.getBoundingClientRect();
    w=Math.round(box.width);h=Math.round(box.height);if(!w||!h)return;
    const dpr=Math.min(2,devicePixelRatio||1);
    const sw=Math.round(w*dpr),sh=Math.round(h*dpr);
    if(canvas.width!==sw||canvas.height!==sh){canvas.width=sw;canvas.height=sh;}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.lineWidth=1;
    const {piece,selected,draft}=state,p=piece.phrases[selected],n=piece.score.slice(p.first,p.last+1);
    const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#1d1b31');bg.addColorStop(.55,'#42304a');bg.addColorStop(1,'#1f1b2f');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    const f=Math.min(w*.092,(h-106)*.205),deck=h-146;
    const pj=([x,y,z])=>{let q=10/(10-z*.85+y*.32);return [w*.5+x*f*q,deck+(z*.44-y*.88)*f*q];};
    const p3=(pts,...colors)=>path(pts.map(pj),...colors);
    const l3=(a,b,c)=>line(pj(a),pj(b),c);
    // Symmetrical choral loft, ribbed panels, recessed response lane.
    p3([[-4.9,0,-2.8],[4.9,0,-2.8],[4.9,3.8,-2.8],[-4.9,3.8,-2.8]],'#352d45','#806173');
    for(let x=-4.8;x<=4.9;x+=.39)l3([x,0,-2.78],[x,3.82,-2.78],Math.abs(Math.round(x*10)%3)?'#6b5267aa':'#a9848070');
    p3([[-4.9,0,-2.8],[4.9,0,-2.8],[4.9,0,1.05],[-4.9,0,1.05]],'#352e44','#887582');
    for(let x=-4.8;x<=4.9;x+=.48)l3([x,0,-2.76],[x,0,1.02],'#8e718368');
    for(let z=-2.65;z<1.06;z+=.37)l3([-4.8,0,z],[4.8,0,z],'#81677a78');
    const span=8.2,origin=selected*piece.meter*4,ticks=piece.meter*4,tx=t=>-span/2+(t-origin)/ticks*span;
    const ribbon=(a,b,y,z,front,top)=>{const x=tx(a),e=tx(b);if(e<=x)return;
      p3([[x,y,z],[e,y,z],[e,y+.16,z],[x,y+.16,z]],front,'#b49a8e82');
      p3([[x,y+.16,z],[e,y+.16,z],[e,y+.16,z-.34],[x,y+.16,z-.34]],top,'#dbc1a276');
    };
    for(const row of piece.harmony){
      if(row[0]<origin||row[0]>=origin+ticks)continue;
      ribbon(row[0],row[0]+row[1],.55,-1.85,'#34585a','#71a6a0');
    }
    ribbon(...p.reply,.85,-1.2,'#397672','#8dd1bd');
    let prev=null;
    n.forEach((note,j)=>{
      const k=p.first+j,choice=draft[selected],start=note.at+(j===0?choice.entry:0),end=note.at+note.dur+(j===n.length-1?choice.release:0),y=1.12+(note.midi-60)*.105;
      if(prev){const [oldx,oldy]=prev;l3([oldx,oldy,-.05],[tx(start),y,-.05],'#e8ba9b8f');}
      ribbon(start,end,y,.04,k===choice.peak?'#b1783c':'#805170',k===choice.peak?'#f5ce84':'#d79bbb');
      prev=[tx(Math.max(start,end)),y];
    });
    const a=pj([-.36,3.72,-2.55]);label('原谱方向  /  '+(selected+1)+'',a[0],a[1],11,'#ffe1ac');
    const b=pj([(tx(p.reply[0])+tx(p.reply[1]))/2,.66,-1.2]);label('回应',b[0],b[1]-12,10,'#b9f3dc');
    const k=galleryTargets(w,h,n.length);
    for(const target of k){
      const isNote=target.mode==='note',lit=isNote?draft[selected].peak===p.first+target.id:selected===target.id;
      const {x,y,w:width,h:height}=target,inset=7;
      path([[x,y+inset],[x+5,y],[x+width-5,y],[x+width,y+inset]],lit?'#e2b36f':'#97748c','#bd9b9b');
      ctx.fillStyle=lit?'#75502e':'#423249';ctx.fillRect(x,y+inset,width,height-inset);
      ctx.strokeStyle=lit?'#f2c681':'#9d7b96';ctx.strokeRect(x+.5,y+inset+.5,width-1,height-inset-1);
      label(isNote?pitchName(n[target.id].midi):'乐句 '+(target.id+1),x+width/2,y+27,isNote?13:12);
    }
    canvas.dataset.renderer='perspective';canvas.dataset.phrase=String(selected);
  }
  const redraw=()=>{if(!paintFrame)paintFrame=requestAnimationFrame(paint);};
  canvas.addEventListener('click',e=>{
    if(!state)return;
    const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,p=state.piece.phrases[state.selected];
    const hit=galleryTargets(w,h,p.last-p.first+1).find(t=>x>=t.x&&x<=t.x+t.w&&y>=t.y&&y<=t.y+t.h);
    if(hit)onAction(hit.mode,hit.id);
  });
  if(typeof ResizeObserver==='function')new ResizeObserver(redraw).observe(canvas);else addEventListener('resize',redraw);
  return {update(next){state=next;redraw();}};
}
