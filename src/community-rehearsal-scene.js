export function deskGeometry(w,h,c){
 const y=h*.62,x=w*.11,spread=w*.78,total=c.meter*c.bars;
 const events=c.guide.map(v=>({...v,x:x+(v.tick+.5)*spread/total,y,r: Math.max(15,Math.min(23,spread/total*.48))}));
 return {x,y,spread,total,events,vanish:[w*.5,h*.24] };
}
export function drawDesk(ctx,w,h,c,{mark,active,contrast}){
 const {x,y,spread,total,events,vanish}=deskGeometry(w,h,c);
 ctx.clearRect(0,0,w,h);
 const matte=ctx.createLinearGradient(0,0,0,h);matte.addColorStop(0,'#182b39');matte.addColorStop(1,'#100e1b');
 ctx.fillStyle=contrast?'#000':matte;ctx.fillRect(0,0,w,h);
 function line(...pts){ctx.beginPath();pts.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.stroke();}
 ctx.lineWidth=1;ctx.strokeStyle=contrast?'#777':'#37505a';
 for(let i=-4;i<=4;i++)line(vanish,[w*.5+i*w*.26,h]);
 for(const p of [.34,.51,.67,.85])line([0,h*p],[w,h*p]);
 for(const side of [-1,1]){
  const p=w*.5+side*w*.17;ctx.beginPath();ctx.ellipse(p,h*.32,w*.117,h*.056,side*-.16,0,Math.PI*2);
  ctx.fillStyle=contrast?'#fff':'#7fabaa';ctx.fill();ctx.lineWidth=2;
  ctx.strokeStyle=contrast?'#fff':'#87bdc5';line([p,h*.32],[p+side*w*.06,h*.47]);
 }
 ctx.strokeStyle=contrast?'#fff':'#b9dedc';ctx.lineWidth=3;line([x,y],[x+spread,y]);ctx.font='12px system-ui';ctx.textAlign='center';
 for(let i=0;i<total;i++){
  const q=x+(i+.5)*spread/total;
  ctx.strokeStyle=i%c.meter===0?(contrast?'#fff':'#e2fffc'):(contrast?'#777':'#777fa3');
  line([q,y-3],[q,y+(i%c.meter===0?13:6)]);
 }
 for(const e of events){
  ctx.beginPath();ctx.arc(e.x,e.y-e.r*1.05,e.r*.8,0,Math.PI*2);
  ctx.fillStyle=active===e.tick?'#fff3a3':mark===e.tick?'#8ef4d8':contrast?'#000':'#245663';ctx.fill();
  ctx.strokeStyle=contrast?'#fff':e.role==='entry'?'#9ce8d9':'#4ca0a5';ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle=contrast&&active!==e.tick&&mark!==e.tick?'#fff':active===e.tick||mark===e.tick?'#071c20':'#fff';
  ctx.fillText(e.group==='second'?'接':e.role==='entry'?'入':e.role==='cut'?'停':'备',e.x,e.y-e.r*.8);
  ctx.fillStyle='#f5f8f8';ctx.fillText(String(e.tick+1),e.x,e.y+31);
 }
}
