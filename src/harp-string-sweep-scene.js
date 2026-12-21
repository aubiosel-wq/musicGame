// Exact plates: their visible faces and hit rectangles share these coordinates.
// Portrait mode rotates the schematic rack into seven reachable spaced rows.
const LETTERS=['C','D','E','F','G','A','B'];
const isPortrait=width=>width<470;
export function sweepStringTargets(width,height) {
  if(!(Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0)) return [];
  const narrow=isPortrait(width);
  return LETTERS.map((letter,i)=>({
    id:letter+'4',
    x:narrow?width*(.625+.024*i):width*(.12+.125*i),
    y:narrow?height*(.16+.107*i):height*(.72-.041*i),
    width:narrow?Math.min(width*.37,110):Math.min(width*.108,73),
    height:narrow?height*.099:Math.min(height*.17,58),
  }));
}
export function sweepStringHit(x,y,width,height) {
  if(!Number.isFinite(x)||!Number.isFinite(y)) return null;
  return sweepStringTargets(width,height).find(p=>
    Math.abs(p.x-x)<=p.width/2&&Math.abs(p.y-y)<=p.height/2)?.id??null;
}
const mix=(a,b,t)=>a+(b-a)*t;

export function paintSweepRack(ctx,width,height,{strings,route,direction,active,progress,reduce=false}) {
  const w=width,h=height,narrow=isPortrait(w),targets=sweepStringTargets(w,h),c=ctx;
  const coord=new Map(targets.map(p=>[p.id,p]));
  const fillPath=(points,fill,stroke,weight=1,close=!!fill)=>{
    c.beginPath();
    points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(close)c.closePath();
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=weight;c.stroke();}
  };
  const xy=(points,fill,stroke,weight)=>fillPath(points.map(([x,y])=>[x*w,y*h]),fill,stroke,weight);
  const text=(value,x,y,{color='#e7f3e8',size=12,weight=600,align='left',max}={})=>{
    c.font=weight+' '+size+'px ui-monospace, system-ui, sans-serif';c.textBaseline='middle';c.textAlign=align;c.fillStyle=color;
    if(max)c.fillText(value,x,y,max);else c.fillText(value,x,y);
  };
  const dot=(x,y,r,fill,stroke)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
  };
  const bg=c.createLinearGradient(0,0,w,h);
  bg.addColorStop(0,'#172d26');bg.addColorStop(.54,'#234338');bg.addColorStop(1,'#0d1c19');
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  const lamp=c.createRadialGradient(w*.30,h*.12,0,w*.30,h*.12,w*.82);
  lamp.addColorStop(0,'#d9c89138');lamp.addColorStop(.52,'#8da98812');lamp.addColorStop(1,'#45564900');
  c.fillStyle=lamp;c.fillRect(0,0,w,h);
  for(let i=0;i<13;i++) {
    const t=i/12;
    xy([[.23+t*.54,.11],[t,1]],null,'#acc9ad22');
    xy([[.02,.12+.88*t*t],[.99,.12+.88*t*t]],null,'#9fbda21a');
  }
  const wood=c.createLinearGradient(w*.16,h*.20,w*.85,h*.95);
  wood.addColorStop(0,'#765a3b');wood.addColorStop(.62,'#4f4938');wood.addColorStop(1,'#373b30');
  const platform=narrow?[[.075,.105],[.85,.088],[.959,.853],[.255,.882]]:[[.07,.28],[.812,.13],[.958,.585],[.186,.83]];
  const fascia=platform.map(([x,y],i)=>[x-(i>1?.025:0),y+(i>1?.059:0)]);
  xy([platform[3],platform[2],fascia[2],fascia[3]],'#222c24','#72725a');
  xy([platform[1],platform[2],fascia[2],[platform[1][0]-.018,platform[1][1]+.05]],'#202c24','#72725a');
  xy(platform,wood,'#b49867',1.4);
  for(let i=0;i<6;i++) {
    const t=(i+1)/7;
    xy([[mix(platform[0][0],platform[3][0],t),mix(platform[0][1],platform[3][1],t)],
        [mix(platform[1][0],platform[2][0],t),mix(platform[1][1],platform[2][1],t)]],null,'#bba77635');
  }
  const topRail=targets.map((p,i)=>[narrow?w*(.14+i*.012):p.x+w*.034,narrow?p.y-h*.018:h*(.32-i*.027)]);
  const railInk='#d1b06f';
  fillPath(topRail,null,'#13251c',11);
  fillPath(topRail,null,'#534d38',8);
  fillPath(topRail,null,railInk,2.3);
  for(const [i,p] of targets.entries()){
    const string=strings[p.id], pos=string?.position??0;
    const anchor=topRail[i], peg=[anchor[0]+(narrow?0:pos*3),anchor[1]+(narrow?pos*4:pos*4)];
    const plateStart=narrow?[p.x-p.width*.43,p.y]:[p.x,p.y-p.height*.39];
    fillPath([anchor,plateStart],null,'#15241e',4);
    // Every same-pitch pluck keeps its own wire and own anchoring peg.
    c.save();
    if(string?.midi==null)c.setLineDash([4,4]);
    const isActive=active===p.id;
    if(isActive&&!reduce){
      const middle=[mix(peg[0],plateStart[0],.51),mix(peg[1],plateStart[1],.51)];
      if(narrow)middle[1]+=Math.sin(progress*Math.PI*6)*3.2;else middle[0]+=Math.sin(progress*Math.PI*6)*3.2;
      fillPath([peg,middle,plateStart],null,'#ffe29f',2.7);
    }else fillPath([peg,plateStart],null,isActive?'#ffe29f':string?.midi==null?'#c9baa0':pos===0?'#e0dab4':'#e7c184',isActive?2.5:1.36);
    c.restore();
    dot(peg[0],peg[1],3,isActive?'#fff2c8':'#d3b579','#192821');
  }
  // Groove beside the plates tracks actual selection history, not target order.
  const legs=route.map(id=>coord.get(id)).filter(Boolean).map(p=>narrow?[p.x-p.width*.57,p.y]:[p.x,p.y+p.height*.64]);
  c.save();c.lineJoin='round';c.lineCap='round';
  if(legs.length>1){fillPath(legs,null,'#142923',5);fillPath(legs,null,'#ffce91',1.9);}
  for(const [x,y] of legs)dot(x,y,2.7,'#ffdb9d','#1c3024');
  c.restore();
  const history=new Map();
  route.forEach((id,index)=>{if(!history.has(id))history.set(id,[]);history.get(id).push(index+1);});
  for(const p of targets) {
    const string=strings[p.id], sequence=history.get(p.id), isActive=active===p.id;
    const [lx,ty,rx,by]=[p.x-p.width/2,p.y-p.height/2,p.x+p.width/2,p.y+p.height/2];
    const brass=c.createLinearGradient(lx,ty,rx,by);
    brass.addColorStop(0,isActive?'#756a44':sequence?'#5e5840':'#34574a');
    brass.addColorStop(1,isActive?'#67593a':sequence?'#454d38':'#244438');
    fillPath([[lx,ty],[rx-6,ty],[rx,ty+6],[rx,by],[lx,by]],brass,isActive||sequence?'#ffe3a3':'#a3c8b0',isActive?2.3:sequence?1.7:1);
    fillPath([[lx,by],[rx,by],[rx-3,by+5],[lx,by+5]],'#1a2c24',sequence?'#a08450':'#4b7361');
    text(p.id,p.x,p.y-p.height*.17,{align:'center',size:narrow?13:14,weight:820});
    const label=string?.midi==null?'实音未定':string.spelling+' · '+string.midi;
    text(label,p.x,p.y+p.height*.21,{align:'center',size:narrow?10.4:10.2,color:'#d5e8d9',max:p.width-7});
    if(sequence) {
      const tag=sequence.join('·'),tx=narrow?lx-14:p.x,ty2=narrow?p.y:by+14;
      const r=sequence.length>1?9:7;
      dot(tx,ty2,r,'#ffce91','#243329');
      text(tag,tx,ty2,{align:'center',size:8.5,weight:850,color:'#22281d',max:r*2-2});
    }
  }
  const directionText=direction==='down'?'B 弦 → C 弦':'C 弦 → B 弦';
  text('七弦 · 中央弦架',w*.07,h*.055,{color:'#ddf0e5',size:12,weight:770});
  text(directionText,w*.93,h*.95,{align:'right',color:'#ffcf97',size:12,weight:720});
  text('弦号 ≠ 音级',w*.07,h*.95,{color:'#c5d9ce',size:11});
}
