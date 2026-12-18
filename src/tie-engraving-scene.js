import {tiesTo} from './tie-engraving-model.js';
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
  const colors=['#244b51','#304360'];
  function render(next=state){
    if(!next)return;state=next;
    const {c,rows,active}=state,b=canvas.getBoundingClientRect(),w=Math.round(b.width),h=Math.round(b.height);
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#263d46');grad.addColorStop(1,'#12252d');
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    targets=tieTargets(w,h,c);
    const plane=(points,fill,line,width=1)=>{
      ctx.beginPath();for(const [i,p] of points.entries()){const xy=pt(w,h,...p);i?ctx.lineTo(...xy):ctx.moveTo(...xy);}
      ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke();
    };
    for(const item of targets){
      const {at,x,z,px,py}=item,grp=Math.floor((at%c.bar)/c.group),
        boundary=at%c.group===0,chosen=at===active;
      plane([[x-.78,.1,z+.64],[x+.78,.1,z+.64],[x+.78,-.1,z+.64],[x-.78,-.1,z+.64]],'#152d37','#5a777c');
      plane([[x-.78,.1,z-.64],[x+.78,.1,z-.64],[x+.78,.1,z+.64],[x-.78,.1,z+.64]],
        chosen?'#473827':colors[grp%2],chosen?'#ffe0a0':boundary?'#caa673':'#6e989b',chosen?2:1);
      ctx.fillStyle=chosen?'#ffeac0':'#edf1e4';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='700 11px system-ui';ctx.fillText(String(at+1),px,py+3);
      if(at%c.bar===0){
        ctx.textAlign='left';ctx.fillStyle='#f5d49d';
        const labelY=at===0?py-Math.max(28,h*.085):py+h*.091+10;
        ctx.fillText('BAR '+(Math.floor(at/c.bar)+1),Math.max(12,px-10),labelY);
      }
    }
    const starts=new Map(rows.map(row=>[row.at,row]));
    const step=targets[1].px-targets[0].px;
    const edge=Math.min(step*.28,12);
    const rail=t=>t.py-12;
    const gold='#ffdaa0',mint='#bdebd9',pending='#ccd8d1';
    function line(x,y,toX,toY,color,width=2){
      ctx.lineCap='round';ctx.lineWidth=width;ctx.strokeStyle=color;ctx.beginPath();
      ctx.moveTo(x,y);ctx.lineTo(toX,toY);ctx.stroke();
    }
    // Only authored symbols get material. A symbol written across a bar
    // is drawn on two rails but remains one (possibly wrong) symbol.
    for(const row of rows){
      const first=targets[row.at],last=targets[row.at+row.length-1];
      if(!first||!last)continue;
      if(Math.floor(first.at/c.bar)===Math.floor(last.at/c.bar)){
        line(first.px,rail(first),last.px+edge,rail(last),gold,3);
      }else{
        line(first.px,rail(first),targets[c.bar-1].px+edge,rail(first),gold,3);
        line(targets[c.bar].px-edge,rail(last),last.px+edge,rail(last),gold,3);
      }
    }
    // Use the same relation as the printed score and playback. A requested
    // tie with no contiguous symbol is a local pending mark, not a bridge.
    for(const row of rows){
      if(!row.tie)continue;
      const end=targets[row.at+row.length-1],next=starts.get(row.at+row.length),to=targets[next?.at];
      if(!end)continue;
      const endY=rail(end);
      if(!tiesTo(row,next)||!to){
        ctx.setLineDash([1.5,2.3]);line(end.px+edge+3,endY,end.px+edge+11,endY,pending);ctx.setLineDash([]);
      }else if(Math.floor(end.at/c.bar)===Math.floor(to.at/c.bar)){
        ctx.beginPath();ctx.moveTo(end.px+edge,endY);
        ctx.quadraticCurveTo((end.px+edge+to.px)*.5,endY-15,to.px,rail(to));
        ctx.lineWidth=2;ctx.strokeStyle=mint;ctx.stroke();
      }else{
        // Matching wrap stubs leave the middle of both bars clear.
        const x=end.px+edge+5,tx=to.px-edge-5,y=rail(to);
        line(end.px+edge,endY,x+3,endY,mint);
        line(x,endY-3,x+3,endY,mint);line(x,endY+3,x+3,endY,mint);
        line(tx,y,to.px,y,mint);
        line(tx,y,tx+3,y-3,mint);line(tx,y,tx+3,y+3,mint);
      }
    }
    for(const [i,row] of rows.entries()){
      const t=targets[row.at];if(!t)continue;
      const y=rail(t),held=tiesTo(rows[i-1],row);
      ctx.beginPath();
      if(held){
        ctx.moveTo(t.px-4.5,y);ctx.lineTo(t.px,y-4.5);ctx.lineTo(t.px+4.5,y);
        ctx.lineTo(t.px,y+4.5);ctx.closePath();
        ctx.fillStyle='#203740';ctx.fill();ctx.strokeStyle=mint;ctx.lineWidth=1.6;ctx.stroke();
      }else{
        ctx.arc(t.px,y,3.7,0,2*Math.PI);ctx.fillStyle=gold;ctx.fill();
      }
    }
    ctx.textBaseline='top';ctx.textAlign='left';ctx.font='11px monospace';ctx.fillStyle='#edf1e4';
    ctx.fillText('NOTE LENGTH  /  TIE LINK  /  '+c.meter,12,12);
    ctx.font='11px system-ui';ctx.fillText('● 起音   ◇ 连续   ┄ 待接',12,h<210?h-20:28);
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
