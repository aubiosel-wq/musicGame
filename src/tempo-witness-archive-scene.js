// A tabletop archive, note-unit caliper, and common eighth-slot timing scale.
const hit=(kind,value,x,y,w=44,h=44)=>({kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
export function projectTempoWitnessArchive(w,h,view={}){
 const s=view.study??{},roles=s.roles??[],cards=s.cards??[],units=s.units??[];
 const wide=Math.max(44,Math.min(116,w*.235)),slots=roles.map((o,i)=>hit('role',o.id,
  i<3?w*(i+1)/4:w*(i-2)/3, i<3?90:150,wide,44));
 // Constant seven-card drawer allocation: does not jump between cases.
 const inventory=cards.map((o,i)=>hit('card',o.id,25+(w-50)*(i%4)/3, i<4?228:286,44,44));
 const unitChips=units.slice(0,4).map((o,i,a)=>hit('unit',o.id,w*(i+1)/(a.length+1),h-55,Math.max(44,Math.min(100,w/(a.length+1)-7)),44));
 const ab=['a','b'].map((k,i)=>hit('reading',k,w*(i===0?.22:.78),h-115,Math.min(82,w*.35),44));
 return {w,h,slots,inventory,unitChips,ab,targets:[...slots,...inventory,...unitChips,...ab],trackY:Math.max(354,h-168),trackL:20,trackR:w-20};
}
export function hitTempoWitnessArchive(p,x,y){return p.targets.find(q=>x>=q.left&&x<=q.right&&y>=q.top&&y<=q.bottom)??null;}
const caption={
 written:'明确写载', missing:'单位缺失', proposal:'后世解析',
 recording:'演奏记录', 'other-section':'不同段落',
};
function polygon(c,a,fill,ink,width=1,dash=[]){
 c.beginPath();c.moveTo(...a[0]);for(const v of a.slice(1))c.lineTo(...v);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}if(ink){c.lineWidth=width;c.strokeStyle=ink;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
}
function box(c,x,y,w,h,fill,ink,r=5){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(ink){c.strokeStyle=ink;c.lineWidth=1;c.stroke();}
}
function txt(c,s,x,y,color='#fff1d7',px=11,align='center',weight=650){
 c.textAlign=align;c.fillStyle=color;c.font=weight+' '+px+'px system-ui,sans-serif';c.fillText(s,x,y);
}
function dot(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();}
function short(o){return o?.id?.includes('quarter')?'附点四分':o?.id?.includes('half')?'附点二分':o?.label??'';}
export function drawTempoWitnessArchive(c,p,v){
 const {w,h,trackL,trackR,trackY}=p,wide=w>430,y0=38,y1=310;
 const wall=c.createLinearGradient(0,0,0,h);wall.addColorStop(0,'#343943');wall.addColorStop(.36,'#595648');wall.addColorStop(.70,'#393e40');wall.addColorStop(1,'#33373d');c.fillStyle=wall;c.fillRect(0,0,w,h);
 const wood=c.createLinearGradient(0,y0,0,y1);wood.addColorStop(0,'#78644f');wood.addColorStop(.75,'#52483e');wood.addColorStop(1,'#403a36');
 polygon(c,[[w*.1,y0],[w*.9,y0],[w-3,y1],[3,y1]],wood,'#ba9e75');
 polygon(c,[[3,y1],[w-3,y1],[w-14,y1+19],[14,y1+19]],'#322f32','#aa8d75');
 for(let i=1;i<=5;i++)polygon(c,[[w*i/6,y0],[3+(w-6)*i/6,y1]],null,'#ae8c633b',.8);
 txt(c,'年代档标与证言桌',w/2,26,'#ffe2ac',13);
 // Recessed evidence desks with original labels; the rows get a seal only after writing.
 for(const a of p.slots){
  const x=a.left,y=a.top,act=a.value===v.role,cards=v.assignments?.filter(d=>d.role===a.value)??[];
  polygon(c,[[x-5,y+11],[a.right+5,y+11],[a.right+2,a.bottom+7],[x-3,a.bottom+7]],'#403838','#9e805f');
  box(c,x,y,a.w,a.h,act?'#e8c996':'#4a4743',act?'#ffe1aa':'#a59178',7);
  txt(c,caption[a.value]??a.value,a.x,a.y+1,act?'#363338':'#f4ddbb',wide?11:10);
  for(let i=0;i<Math.min(cards.length,5);i++){
   const cx=a.x+(i-(Math.min(cards.length,5)-1)/2)*10, index=v.study.cards.findIndex(d=>d.id===cards[i].id);
   box(c,cx-4,a.y+6,8,10,act?'#715548':'#debd8d',null,1);
   txt(c,String(index+1),cx,a.y+13,act?'#fff4da':'#473d34',6);
  }
 }
 const yRail=207;
 polygon(c,[[9,yRail-22],[w-9,yRail-22],[w-12,312],[12,312]],'#4c493f','#ac8f69');
 const card=v.study.cards.find(k=>k.id===v.card),cardLine=card?(card.date+' · '+card.title):'史料抽屉';
 txt(c,cardLine.length>(wide?36:27)?cardLine.slice(0,wide?35:26)+'…':cardLine,w/2,yRail-6,'#f5dfb2',10);
 for(const [i,a] of p.inventory.entries()){
  const on=a.value===v.card,r=v.assignments?.find(d=>d.id===a.value)?.role;
  box(c,a.left,a.top,a.w,a.h,on?'#ecd0a0':'#5b5448',on?'#ffe6b5':'#aa987f',6);
  const col=on?'#44383b':'#f6e4c5';
  txt(c,String(i+1).padStart(2,'0'),a.x,a.y+4,col,13);
  if(r)dot(c,a.right-7,a.top+7,3,on?'#6e664c':'#dbc492');
 }
 const l=trackL,r=trackR,step=(r-l)/12,plan=v.plan;
 box(c,l-9,trackY-14,r-l+18,36,'#343d40','#827e6c',5);
 for(let i=0;i<=12;i++){
  const x=l+step*i;
  polygon(c,[[x,trackY-7],[x,trackY+7]],null,i%6?'#8c958b':'#e6c694',i%6?1:1.45);
 }
 if(plan?.kind==='synthetic'){
  for(const note of plan.events.filter(n=>n.voice==='phrase')){
   const x=l+step*note.atEighth,y=trackY+7;
   dot(c,x,y,2.5,'#bfdec9');
  }
  for(const pulse of plan.events.filter(n=>n.voice==='pulse')){
   const x=l+step*pulse.atEighth;dot(c,x,trackY-6,3.8,'#fed49a');
  }
  if(Number.isFinite(v.playMs)){
   const x=l+step*Math.min(12,Math.max(0,v.playMs/plan.eighthMs));
   polygon(c,[[x,trackY-12],[x,trackY+14]],null,'#fff0b8',2);
  }
 }else if(plan?.kind==='recording'&&Number.isFinite(v.playMs)){
  // Separate transport only. Never map a real performance to any numbered pulse.
  for(let i=0;i<=12;i++)box(c,l+step*i-1,trackY-7,3,14,'#4c5351',null,1);
  const end=l+(r-l)*Math.min(1,Math.max(0,v.playMs/plan.durationMs));
  polygon(c,[[l,trackY],[end,trackY]],null,'#f5ce8e',2);dot(c,end,trackY,3,'#ffe3af');
 }
 const railText=plan?.kind==='recording'?'后世录音进度 · 不套用单位尺':plan?.kind==='synthetic'?'彩点为计拍 · 圆点为固定节奏':'两遍六个八分格 · 等待写入单位';
 txt(c,railText,w/2,trackY+17,'#efdec1',9);
 for(const a of p.ab){
  const selected=v.reading===a.value;
  box(c,a.left,a.top,a.w,a.h,selected?'#d7b986':'#48504c',selected?'#ffe5ac':'#919c89',6);
  txt(c,'换算 '+a.value.toUpperCase(),a.x,a.y+4,selected?'#3b3838':'#e3eedc',11);
 }
 for(const a of p.unitChips){
  const on=a.value===v.unit;
  box(c,a.left,a.top,a.w,a.h,on?'#e7cc9c':'#464d47',on?'#fff1c4':'#9c9d8b',5);
  txt(c,short(v.study.units.find(u=>u.id===a.value)),a.x,a.y+4,on?'#3d3c36':'#edebd5',10);
 }
 txt(c,'按音符单位量秒，不替史料裁决',w/2,h-10,'#efddbb',10);
}
