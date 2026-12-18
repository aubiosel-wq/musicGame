const pt=(w,h,x,y,z)=>[w*(.5+x*.067-z*.020),h*(.52+z*.081-y*.129)];
export function tieTargets(w,h,c){
  const perRow=c.bar;
  return Array.from({length:perRow*2},(_,at)=>{
    const row=Math.floor(at/perRow),x=(at%perRow-(perRow-1)/2)*1.63,z=row*2.1-.83;
    const [px,py]=pt(w,h,x,.2,z);
    return {at,x,z,px,py};
  });
}
export function mountTie(canvas,change){
  const ctx=canvas.getContext('2d');
  if(!ctx){canvas.dataset.teRenderer='unavailable';return {render(){}};}
  canvas.dataset.teRenderer='perspective';
  let state,targets=[];
  const colors=['#699ca1','#6c8db3'];
  function render(next=state){
    if(!next)return;state=next;
    const {c,rows,active}=state,b=canvas.getBoundingClientRect(),w=Math.round(b.width),h=Math.round(b.height);
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#304a62');grad.addColorStop(1,'#142b40');
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    targets=tieTargets(w,h,c);
    const plane=(points,fill,line)=>{
      ctx.beginPath();for(const [i,p] of points.entries()){const xy=pt(w,h,...p);i?ctx.lineTo(...xy):ctx.moveTo(...xy);}
      ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}ctx.strokeStyle=line;ctx.stroke();
    };
    for(const item of targets){
      const {at,x,z,px,py}=item,grp=Math.floor((at%c.bar)/c.group),
        boundary=at%c.group===0,chosen=at===active;
      plane([[x-.78,.1,z-.64],[x+.78,.1,z-.64],[x+.78,.1,z+.64],[x-.78,.1,z+.64]],
        chosen?'#f2cf89':colors[grp%2],boundary?'#f7d395':'#a6c0c9');
      plane([[x-.78,.1,z+.64],[x+.78,.1,z+.64],[x+.78,-.1,z+.64],[x-.78,-.1,z+.64]],'#436b83','#9aafba');
      ctx.fillStyle=chosen?'#203447':'#e8f1e6';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='700 11px system-ui';ctx.fillText(String(at+1),px,py+3);
      if(at%c.bar===0){ctx.textAlign='left';ctx.fillStyle='#f5d49d';ctx.fillText('BAR '+(Math.floor(at/c.bar)+1),px-10,py-28);}
    }
    for(const row of rows){
      const a=targets[row.at],b=targets[Math.min(targets.length-1,row.at+row.length-1)];if(!a)continue;
      ctx.lineCap='round';ctx.lineWidth=5;ctx.strokeStyle='#fbda9b';ctx.beginPath();
      ctx.moveTo(a.px,a.py-12);
      if(Math.floor(row.at/c.bar)===Math.floor((row.at+row.length-1)/c.bar))ctx.lineTo(b.px+9,b.py-12);
      else ctx.quadraticCurveTo(w/2,a.py-42,b.px,b.py-12);
      ctx.stroke();
      if(row.tie){
        const k=targets[row.at+row.length];if(k){
          ctx.lineWidth=2;ctx.strokeStyle='#e7f4d3';ctx.beginPath();ctx.moveTo(b.px,b.py-16);
          ctx.quadraticCurveTo((b.px+k.px)*.5,Math.min(b.py,k.py)-49,k.px,k.py-16);ctx.stroke();
        }
      }
    }
    ctx.textBaseline='top';ctx.textAlign='left';ctx.font='11px monospace';ctx.fillStyle='#d4eadf';
    ctx.fillText('NOTE LENGTH  /  TIE LINK  /  '+c.meter,12,12);
  }
  new ResizeObserver(()=>render()).observe(canvas);
  canvas.addEventListener('click',e=>{
    const rect=canvas.getBoundingClientRect();
    const candidates=targets.map(t=>[t,Math.hypot(e.clientX-rect.left-t.px,e.clientY-rect.top-t.py)])
      .filter(([,d])=>d<24).sort((a,b)=>a[1]-b[1]);
    if(candidates.length)change(candidates[0][0].at);
  });
  return {render};
}
