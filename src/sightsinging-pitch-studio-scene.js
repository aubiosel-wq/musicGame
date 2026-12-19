const tones=['#a6d7d0','#f3ce98','#cfc2ec'];
export function projectSightsingingSeats(w,h,study){
  const low=Math.min(...study.notes.map(n=>n.midi)),high=Math.max(...study.notes.map(n=>n.midi));
  const spread=Math.min(82,h*.28),base=h*.68;
  const targets=study.notes.map((n,i)=>{
    const x=w*(.18+.32*i),y=base-spread*(n.midi-low)/Math.max(1,high-low),width=52,height=50;
    return {kind:'note',id:n.id,index:i,x,y,w:width,h:height,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2};
  });
  return {w,h,targets};
}
export function hitSightsingingSeats(p,x,y){
  return p.targets.find(t=>t.left<=x&&x<=t.right&&t.top<=y&&y<=t.bottom)??null;
}
function path(ctx,poly,fill,line,width=1,dash=[]){
  ctx.beginPath();for(let i=0;i<poly.length;i++)(i?ctx.lineTo:ctx.moveTo).call(ctx,poly[i][0],poly[i][1]);
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
  if(line){ctx.lineWidth=width;ctx.strokeStyle=line;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);}
}
function ellipse(c,x,y,rx,ry,fill,stroke){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function label(c,s,x,y,ink,size,max=500){
  c.font='600 '+size+'px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;c.fillText(s,x,y,max);
}
export function drawSightsingingSeats(c,p,study,{note,progress=0,capturing=false,reduced=false}){
  const {w,h,targets}=p;
  const sky=c.createLinearGradient(0,0,w,h);
  sky.addColorStop(0,'#415661');sky.addColorStop(.63,'#283b50');sky.addColorStop(1,'#29293e');
  c.fillStyle=sky;c.fillRect(0,0,w,h);
  const gleam=c.createRadialGradient(w*.49,h*.45,4,w*.49,h*.45,Math.max(w*.62,h*.52));
  gleam.addColorStop(0,'#b9d1b443');gleam.addColorStop(1,'#b9d1b400');c.fillStyle=gleam;c.fillRect(0,0,w,h);
  for(let i=-5;i<=5;i++)path(c,[[w*.5+i*w*.021,h*.38],[w*.5+i*w*.131,h]],null,'#91afa540');
  for(let i=0;i<5;i++){const y=h*.55+i*h*.108;path(c,[[4,y],[w-4,y]],null,'#b1c6b033');}
  label(c,'SCORE / SELECT A SEAT',w/2,24,'#dddfc4',11,w-28);
  for(const p of targets)ellipse(c,p.x,h*.85,26,7,'#1c2635','#617f86');
  path(c,targets.map(p=>[p.x,p.y]),null,'#ded3a8',1.35,[4,5]);
  for(const p of targets){
    const t=study.notes[p.index],base=h*.83,selected=note===p.index,color=tones[p.index],x=p.x,y=p.y;
    path(c,[[x-18,y+4],[x+19,y+4],[x+19,base],[x-18,base]],'#3f515d','#829495');
    path(c,[[x+19,y+4],[x+26,y-9],[x+26,base-10],[x+19,base]],'#283c4c',color);
    path(c,[[x-26,y-7],[x-18,y+7],[x+19,y+7],[x+26,y-7]],selected?'#f0d092':'#5b6975',color,selected?2:1);
    if(selected)ellipse(c,x,y-1,28,15,null,'#fff0bb');
    label(c,t.pitch,x,y-1,selected?'#32323b':'#f4f3e1',14,50);
    label(c,'音位 '+(p.index+1),x,base+21,'#ebe1c4',10,65);
    if(selected&&capturing){
      path(c,[[x-23,base+35],[x+23,base+35]],null,'#a1a7a2',2);
      if(!reduced)path(c,[[x-23,base+35],[x-23+46*progress,base+35]],null,'#e8cb91',3);
    }
  }
}
