const BAY_IDS=['immediate','retention','transfer'];
const MATERIALS=[
  {ink:'#c8efde',rim:'#82bbaf',top:'#386861',front:'#214541',short:'即测'},
  {ink:'#f9e6b9',rim:'#c5ab79',top:'#716041',front:'#493b2a',short:'延测'},
  {ink:'#e4d5ff',rim:'#ae99ce',top:'#60547a',front:'#3b3550',short:'迁移'},
];

function box(id,x,y,width,height){
  return {id,x,y,width,height,left:x-width/2,top:y-height/2};
}

export function delayAuditGeometry(width,height,arrival,ticketIds){
  const h=height;
  const count=ticketIds.length;
  const columns=width>=494?Math.min(count,8):Math.min(count,4);
  const rows=columns?Math.ceil(count/columns):0;
  const stride=columns?Math.min(94,(width-10)/columns):0;
  const firstY=rows>1?h-105:h-70;
  const tickets=ticketIds.map((id,i)=>{
    const row=Math.floor(i/columns), col=i%columns;
    const inRow=Math.min(columns,count-row*columns);
    return box(id,width/2+(col-(inRow-1)/2)*stride,firstY+row*51,Math.max(44,stride-4),46);
  });

  // A pinhole floor projection. Arrival shifts the vanishing point, not the station order.
  // Every active contact rectangle includes the label and the visible deck face.
  const active=Math.max(0,BAY_IDS.indexOf(arrival));
  const farX=width/2+(active-1)*width*.055;
  const project=(x,z)=>{
    const perspective=1/(1+z*.82);
    return [farX+(width/2-farX+x*width)*perspective,h*.21+h*.40*perspective];
  };
  const places=[[-.48,.54],[0,.75],[.48,.62]];
  const bays=BAY_IDS.map((id,i)=>{
    const [x,y]=project(...places[i]);
    const deck=box(id,x,y-8,Math.min(150,Math.max(46,width*.278)),52);
    return {...deck,z:places[i][1]};
  });
  return {width,height,bays,tickets,project,firstY,stride,columns};
}

function quad(c,points,fill,edge=null){
  c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.closePath();
  c.fillStyle=fill;c.fill();
  if(edge){c.strokeStyle=edge;c.stroke();}
}

function rail(c,points,color,weight=1){
  c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=color;c.lineWidth=weight;c.stroke();c.lineWidth=1;
}

function lettering(c,words,x,y,style={}){
  const {ink='#edf4f4',size=12,align='center',max=400,weight=700}=style;
  c.fillStyle=ink;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';
  c.fillText(words,x,y,max);
}

export function hitDelayAudit(g,x,y){
  if(!g)return null;
  const hit=item=>x>=item.left && x<item.left+item.width && y>=item.top && y<item.top+item.height;
  const ticket=g.tickets.find(hit);
  if(ticket)return {kind:'ticket',id:ticket.id};
  const bay=g.bays.find(hit);
  return bay?{kind:'bay',id:bay.id}:null;
}

export function drawDelayAudit(c,g,s,hover){
  const {width:w,height:h,project,bays,tickets,firstY}=g;
  c.lineJoin='round';c.lineCap='round';
  const atmosphere=c.createLinearGradient(0,0,w,h);
  atmosphere.addColorStop(0,'#243e4d');atmosphere.addColorStop(.54,'#162a3c');atmosphere.addColorStop(1,'#111d2c');
  c.fillStyle=atmosphere;c.fillRect(0,0,w,h);

  // Lighting and oak-panel geometry share the same projected floor as the three docks.
  const backL=project(-.59,2.15),backR=project(.59,2.15);
  quad(c,[[backL[0],50],[backR[0],50],backR,backL],'#243a49','#567181');
  for(let i=-7;i<=7;++i){
    const a=project(i*.074,2.15);
    rail(c,[[a[0],55],a],i%3===0?'#5c7886':'#3e586a',i%3===0?2:1);
  }
  quad(c,[backL,backR,project(.62,-.07),project(-.62,-.07)],'#243948','#658094');
  for(let i=-5;i<=5;++i)rail(c,[project(i*.098,2.15),project(i*.108,-.07)],'#385466');
  for(const z of [.07,.26,.5,.85,1.31,1.74])rail(c,[project(-.61,z),project(.61,z)],'#385466');
  const flood=c.createLinearGradient(backL[0]+5,0,backR[0]-5,0);
  flood.addColorStop(0,'#84aebb12');flood.addColorStop(.5,'#f0cda984');flood.addColorStop(1,'#84aebb12');
  c.fillStyle=flood;c.fillRect(backL[0]+5,52,Math.max(0,backR[0]-backL[0]-10),4);

  // The check is a common reference, not a mandatory prerequisite for each
  // foil. Retention and transfer fork off independently; there is no arrow
  // from retention to transfer, nor does the scene assign transfer a date.
  const [now,later,changed]=bays;
  const junction=[(now.x+later.x)/2,now.y+27];
  const stem=[[now.x,now.y+23],[now.x+7,junction[1]],junction];
  const upper=[junction,[junction[0]+7,later.y+26],[later.x,later.y+26]];
  const lower=[junction,[junction[0]+8,now.y+41],[changed.x-7,now.y+41],[changed.x,changed.y+25]];
  rail(c,stem,'#162839',8);rail(c,upper,'#162839',8);rail(c,lower,'#162839',8);
  rail(c,stem,'#8cb2af',2);rail(c,upper,'#c5ab79',2);rail(c,lower,'#ae99ce',2);
  c.beginPath();c.arc(...junction,3,0,Math.PI*2);c.fillStyle='#dbe4db';c.fill();

  for(const b of [...bays].sort((a,d)=>d.z-a.z)){
    const index=BAY_IDS.indexOf(b.id), m=MATERIALS[index], {x,y,width}=b;
    const edge=width*.44, docked=s.arrival===b.id, queued=s.bay===b.id&&!docked;
    const lit=docked||queued||(hover?.kind==='bay'&&hover.id===b.id);
    const deck=[[x-edge,y+6],[x+edge,y+6],[x+edge*.8,y-19],[x-edge*.8,y-19]];
    quad(c,[[x-edge*1.08,y+22],[x+edge*1.08,y+22],[x+edge*.8,y+12],[x-edge*.8,y+12]],'#142735');
    quad(c,[deck[0],deck[1],[x+edge,y+18],[x-edge,y+18]],m.front,m.rim);
    c.lineWidth=lit?2:1;
    quad(c,deck,docked?m.top:'#304755',lit?m.ink:m.rim);
    c.lineWidth=1;
    lettering(c,m.short,x,y-6,{ink:m.ink,max:width*.78});
    const mark=s.marks[b.id];
    lettering(c,mark?'签 '+mark:(docked?'当前':queued?'预选':'空槽'),x,y+12,{ink:'#f1f7f7',size:9,max:width*.83});
    // A physical evidence ticket appears in a dock only after write, never after preview.
    if(mark){
      quad(c,[[x-6,y-19],[x+5,y-19],[x+7,y-30],[x-8,y-30]],m.ink,'#f6f3ee');
    }else if(docked||queued){
      quad(c,[[x-4,y-26],[x+4,y-26],[x,y-22]],docked?m.ink:'#233745',m.ink);
    }
  }

  lettering(c,'复测排程台',14,23,{align:'left',max:w*.55,size:15});
  lettering(c,'虚构日程 / '+s.round,w-14,23,{ink:'#bacfde',align:'right',max:w*.41,size:10});

  const rows=new Map();
  for(const t of tickets){
    const row=rows.get(t.y)||[];
    row.push(t);rows.set(t.y,row);
  }
  const boardX=(backL[0]+backR[0])/2, boardHalf=Math.min(73,(backR[0]-backL[0])*.49), boardY=81;
  quad(c,[[boardX-boardHalf,boardY-10],[boardX+boardHalf,boardY-10],
    [boardX+boardHalf,boardY+10],[boardX-boardHalf,boardY+10]],'#233848','#6f8997');
  lettering(c,'延测、迁移各自取证',boardX,boardY,{ink:'#d0e6e9',max:boardHalf*2-8,size:10});
  if(firstY>=253)lettering(c,'取签轨',w/2,firstY-32,{ink:'#bfd7e0',max:w-20,size:11});
  for(const [y,row] of rows){
    const l=row[0].left,r=row.at(-1).left+row.at(-1).width;
    quad(c,[[l,y+15],[r,y+15],[r-3,y+22],[l+3,y+22]],'#263747','#637f8d');
  }
  for(const [i,t] of tickets.entries()){
    const {x,y,width}=t, e=width*.47;
    const selected=t.id===s.selectedTicket,isHover=hover?.kind==='ticket'&&hover.id===t.id;
    c.lineWidth=selected||isHover?2:1;
    quad(c,[[x-e,y+17],[x+e,y+17],[x+e*.88,y-16],[x-e*.88,y-16]],
      selected?'#d2eae1':isHover?'#405d6e':'#314b60',selected?'#fbf3d5':'#8da7b9');
    c.lineWidth=1;
    lettering(c,'签 '+(i+1),x,y,{ink:selected?'#1d3444':'#eff6f8',max:width*.8,size:12});
  }
  lettering(c,s.selectedTicket?'预选不写入 · 请确认入槽':'沿时间轨对照三张取证签',w/2,h-15,
    {ink:'#c6d8e3',size:10,max:w-18,weight:550});
}
