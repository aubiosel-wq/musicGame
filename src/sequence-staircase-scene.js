const mint='#a2e7da', amber='#ffcf8c', iris='#ded2ff', ink='#eef7ff', slate='#aec9dd';
const face='system-ui,-apple-system,"PingFang SC",sans-serif';

export function sequenceStaircaseLayout(width,height,item) {
  const pad=14, gap=9;
  const groupW=width-2*pad;
  const ruleW=(groupW-gap)/2;
  const paths=['tonal','real'].map((value,i)=>({axis:'rule',value,x:pad+i*(ruleW+gap),y:123,w:ruleW,h:48}));
  const rows=item.choices.map((options,slot)=>{
    const w=(groupW-(options.length-1)*gap)/options.length;
    const y=height-111+60*slot;
    return {slot,y,targets:options.map((note,index)=>({axis:'note',slot,value:note.id,label:note.label,
      x:pad+index*(w+gap),y,w,h:44}))};
  });
  const allNotes=[...item.source,item.anchor,...item.choices.flat()];
  const low=Math.min(...allNotes.map(note=>note.midi)), high=Math.max(...allNotes.map(note=>note.midi));
  // Both terraces share time columns and a pitch-height ruler. Only the
  // terrace origin differs: notes and clips remain on the same rhythmic grid.
  const onsetFrames=item.frames.slice(0,3);
  const extent=onsetFrames[2]-onsetFrames[0];
  const x=(i)=>pad+21+(groupW-42)*(extent>0?(onsetFrames[i]-onsetFrames[0])/extent:i/2);
  const heightOf=(midi,origin)=>origin+76-(midi-low)*(59/Math.max(1,high-low));
  return {width,height,pad,paths,rows,targets:[...paths,...rows.flatMap(row=>row.targets)],low,high,x,heightOf};
}

export function sequenceStaircaseHit(layout,x,y) {
  return layout.targets.find(t=>x>=t.x&&y>=t.y&&x<t.x+t.w&&y<t.y+t.h)??null;
}

function polygon(ctx,points,{closed=false,fill,stroke,w=1,dash=[]}={}) {
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(const p of points.slice(1))ctx.lineTo(...p);
  if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){
    ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
  }
}
function rectangle(ctx,x,y,w,h,r,fill,stroke,line=1) {
  if(w<=0||h<=0)return;
  ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(w/2,h/2,r));
  ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.lineWidth=line;ctx.strokeStyle=stroke;ctx.stroke();}
}
function write(ctx,value,x,y,{color=ink,size=11,weight=700,align='left',max}={}) {
  ctx.font=weight+' '+size+'px '+face;ctx.textBaseline='middle';
  ctx.textAlign=align;ctx.fillStyle=color;
  if(max)ctx.fillText(value,x,y,max);else ctx.fillText(value,x,y);
}
function gradient(ctx,x,y,w,h,top,bottom) {
  const g=ctx.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,top);g.addColorStop(1,bottom);return g;
}

function tile(ctx,target,primary,secondary,color,selected) {
  const {x,y,w,h}=target;
  polygon(ctx,[[x+2,y+h-5],[x+w-1,y+h-5],[x+w+3,y+h+2],[x+7,y+h+2]],{
    closed:true,fill:'#0c1827',stroke:'#425d76'
  });
  rectangle(ctx,x+1,y+1,w-2,h-5,7,gradient(ctx,x,y,w,h,
    selected?'#325150':'#243950',selected?'#234358':'#15263b'),selected?color:'#5a7892',selected?1.8:1);
  if(selected)polygon(ctx,[[x+4,y+8],[x+4,y+h-11]],{stroke:color,w:2});
  write(ctx,primary,x+w/2,y+(secondary?17:20),{
    align:'center',color:selected?color:ink,size:secondary?13:14,weight:780,max:w-13
  });
  if(secondary)write(ctx,secondary,x+w/2,y+33,{align:'center',color:selected?color:slate,size:10,max:w-13});
}

function pitchTile(ctx,x,y,note,color,boardW,{anchor=false}={}) {
  const w=Math.min(60,(boardW-48)/4), a=x-w/2;
  polygon(ctx,[[a-3,y+7],[a+w,y+7],[a+w+5,y+12],[a+4,y+12]],{
    closed:true,fill:'#102035',stroke:'#6b8296'
  });
  rectangle(ctx,a,y-8,w,16,5,'#1e3042',color,anchor?1.9:1.1);
  write(ctx,(anchor?'◇ ':'')+note.label,x,y,{color,size:11,align:'center',weight:760,max:w-5});
}
function terrace(ctx,layout,origin,notes,{title,caption,color,draft=false}) {
  const {width,pad,low,high,x,heightOf}=layout;
  const end=origin+82;
  polygon(ctx,[[pad+8,origin+4],[width-pad-8,origin+4],[width-pad,end],[pad,end]],{
    closed:true,fill:'#1c3144d0',stroke:'#50697e',
  });
  polygon(ctx,[[pad,end],[width-pad,end],[width-pad-5,end+7],[pad+8,end+7]],{
    fill:'#101e30',closed:true,stroke:'#455e74',
  });
  for(let pitch=low;pitch<=high;pitch++){
    const y=heightOf(pitch,origin);
    polygon(ctx,[[pad+5,y],[width-pad-5,y]],{stroke:pitch%12===0?'#7596ae':'#49657c',w:.7,
      dash:pitch%12===0?[]:[3,3]});
  }
  for(let i=0;i<3;i++){
    const col=x(i);
    polygon(ctx,[[col,origin+9],[col,end]],{stroke:'#6e8da0',w:.65,dash:[3,4]});
  }
  write(ctx,title,pad,origin-5,{color,weight:840,max:width*.44});
  write(ctx,caption,width-pad,origin-5,{align:'right',color:slate,max:width*.5,size:10});
  for(let i=0;i<2;i++){
    if(!notes[i]||!notes[i+1])continue;
    const left=x(i),right=x(i+1),mid=left+(right-left)*.54;
    const y1=heightOf(notes[i].midi,origin), y2=heightOf(notes[i+1].midi,origin);
    const points=[[left,y1],[mid,y1],[mid+5,y2],[right,y2]];
    polygon(ctx,points,{stroke:color+'47',w:8});polygon(ctx,points,{stroke:color,w:2});
  }
  notes.forEach((note,i)=>{
    if(note)pitchTile(ctx,x(i),heightOf(note.midi,origin),note,draft&&i===0?amber:color,width,{anchor:draft&&i===0});
    else {
      rectangle(ctx,x(i)-21,end-16,42,13,4,'#13263c','#7591a8');
      write(ctx,'未安放',x(i),end-9,{color:slate,align:'center',size:10,max:36});
    }
  });
}

export function paintSequenceStaircase(ctx,width,height,{item,draft}) {
  const layout=sequenceStaircaseLayout(width,height,item);
  ctx.fillStyle=gradient(ctx,0,0,width,height,'#1f3d48','#201e33');ctx.fillRect(0,0,width,height);
  for(let y=8;y<height;y+=16)for(let x=9;x<width;x+=18){
    ctx.fillStyle='#bad8ee55';ctx.fillRect(x,y,1,1);
  }
  const shifted=[item.anchor,...draft.noteIds.map((id,slot)=>item.choices[slot].find(n=>n.id===id)??null)];
  terrace(ctx,layout,23,item.source,{title:'原动机',caption:'同一节奏轨 · 3 个起音',color:mint});
  for(const t of layout.paths) {
    const cx=t.x+t.w/2,on=draft.rule===t.value;
    polygon(ctx,[[width/2,112],[cx,116],[cx,t.y+7]],{stroke:on?mint:'#627991',w:on?2.4:1.2,dash:on?[]:[3,4]});
    polygon(ctx,[[cx,t.y+t.h-2],[cx,179],[width/2,183]],{stroke:on?iris:'#627991',w:on?2.4:1.2,dash:on?[]:[3,4]});
    tile(ctx,t,t.value==='tonal'?'调内模进':'精确模进',t.value==='tonal'?'按调内级数':'保留半音间距',t.value==='tonal'?mint:iris,on);
  }
  terrace(ctx,layout,207,shifted,{
    title:'搬运草稿',caption:'◇ 固定起点 · 同一发音次序',color:iris,draft:true,
  });
  for(const row of layout.rows) {
    write(ctx,'安放第 '+(row.slot+2)+' 音',layout.pad,row.y-8,{size:11,weight:790,color:iris});
    write(ctx,'选择音牌与写法',width-layout.pad,row.y-8,{size:10,color:slate,align:'right'});
    for(const t of row.targets)tile(ctx,t,t.label,null,iris,draft.noteIds[row.slot]===t.value);
  }
  return layout;
}
