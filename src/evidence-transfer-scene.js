// Draws an isometric hall with separate stations and a common observation
// pane. Hit targets and traveler path use the same projected floor plane.
const halls=[
  {id:'rhythm',label:'拍脉轨道',short:'拍',rim:'#b5d6a5'},
  {id:'flute',label:'频带闸门',short:'频',rim:'#b2d6d4'},
  {id:'interval',label:'谱字升降台',short:'谱',rim:'#d0c4e2'},
];
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const find=(a,id)=>a.find(row=>row.id===id);
export function projectEvidenceTransfer(w,h,view={}){
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<224||h<355||w>4000||h>3000)return null;
  const m=clamp(w*.06,12,34),gap=clamp(w*.035,7,22),span=w-2*m;
  const foot=Math.round(h*.528), padTop=Math.round(h*.342), d=clamp(w*.027,7,15);
  const padW=(span-gap*2)/3,padH=52;
  const benches=halls.map((st,i)=>({
    ...st,x:m+i*(gap+padW),y:padTop,w:padW,h:padH,cx:m+i*(gap+padW)+padW/2,
  }));
  const at=id=>{
    const st=find(benches,id);
    return st?{x:st.cx,y:st.y+st.h+11}:{x:w/2,y:foot+21};
  };
  const {from,to,progress=1}=view.walk??{};
  const start=at(from??view.station),end=at(to??view.station),cross={x:w/2,y:foot+21};
  const walk=Boolean(view.walk),t=clamp(progress,0,1);
  const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const traveler=walk?(t<.5?lerp(start,cross,t*2):lerp(cross,end,(t-.5)*2)):at(view.station);
  return{
    w,h,m,gap,d,foot,benches,targets:benches.filter(r=>r.w>=44),traveler,
    station:view.station??null,hover:view.hover??null,to,walk,
    board:{x:m,y:Math.max(padTop+padH+32,Math.round(h*.655)),w:span},
    witness:view.witness??null, progress:clamp(view.playProgress??0,0,1),
    side:view.side??null, completed:view.completed??false,
  };
}
export function hitEvidenceTransfer(p,x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  return p?.targets.find(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h)??null;
}
function poly(c,points,fill,edge){
  c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();
  c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function line(c,points,color,width=1,dash=[]){
  c.beginPath();c.setLineDash(dash);c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
}
function label(c,s,x,y,{ink='#e7dfcb',size=11,align='center',max=600}={}){
  c.fillStyle=ink;c.font='690 '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';
  c.fillText(s,x,y,max);
}
function disc(c,x,y,r,fill,edge){
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill();
  if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function solid(c,x,y,w,h,d,fill,edge='#8ba197'){
  poly(c,[[x,y],[x+w,y],[x+w+d,y-d],[x+d,y-d]],'#456457',edge);
  poly(c,[[x+w,y],[x+w+d,y-d],[x+w+d,y+h-d],[x+w,y+h]],'#274439',edge);
  poly(c,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],fill,edge);
}
function landscape(c,p){
  const {w,h,d,m,foot,benches}=p;
  const gradient=c.createLinearGradient(w*.2,0,w*.64,h);
  gradient.addColorStop(0,'#445c51');gradient.addColorStop(.45,'#2a423c');gradient.addColorStop(1,'#182d2b');
  c.fillStyle=gradient;c.fillRect(0,0,w,h);
  const y=Math.round(h*.224);
  poly(c,[[m*1.5,y],[w-m*1.5,y],[w-4,foot+21],[4,foot+21]],'#355048','#769185');
  for(let i=0;i<=10;i++){
    line(c,[[m*1.5+(w-3*m)*i/10,y],[4+(w-8)*i/10,foot+21]],'#557168');
  }
  for(let i=1;i<=5;i++){
    const f=(i/6)**1.35,j=y+(foot+21-y)*f,l=m*1.5*(1-f)+4*f;
    line(c,[[l,j],[w-l,j]],'#557168');
  }
  const center=[w/2,foot+21];
  for(const st of benches){
    const here=st.id===p.station||st.id===p.to;
    line(c,[center,[st.cx,st.y+st.h+11]],here?'#f1d197':'#9aaa95',here?2:1,[5,6]);
    const x=st.x+st.w*.14, altarY=st.y-13, altarW=st.w*.67;
    solid(c,x,altarY,altarW,8,d,'#2e4a40');
    const topY=altarY-11;
    if(st.id==='rhythm'){
      line(c,[[x+5,topY],[x+altarW-3,topY]],st.rim,2);
      for(let i=0;i<5;i++){
        const tick=x+7+(altarW-12)*i/4;
        line(c,[[tick,topY-5],[tick,topY+5]],st.rim,1.5);
      }
    }else if(st.id==='flute'){
      for(let i=0;i<3;i++){
        const left=x+7+(altarW-14)*i/3;
        solid(c,left,topY-3,5,8,d*.34,'#8abbb1','#afd9d0');
      }
    }else {
      const cx=x+altarW/2;
      line(c,[[cx-7,topY-9],[cx-7,topY+7],[cx+9,topY+7],[cx+9,topY-9]],st.rim,2);
      line(c,[[cx-7,topY-2],[cx+9,topY-2]],st.rim,2);
    }
    solid(c,st.x,st.y,st.w,st.h,d,here?'#f0d699':st.id===p.hover?'#556f63':'#354e47',here?'#ffedb5':'#b3c5b2');
    label(c,st.label,st.cx,st.y+20,{ink:here?'#23342b':'#fff0d0',size:w<370?11:13,max:st.w-5});
    label(c,here?(p.walk?'前往':'已到站'):'选择',st.cx,st.y+37,{ink:here?'#364335':st.rim,size:9,max:st.w-7});
  }
  const {x,y:ty}=p.traveler;
  disc(c,x,ty,6,'#ffe2a6','#244137');
  label(c,'证据换轨厅',w/2,24,{ink:'#ffe8b4',size:15,max:w-20});
  label(c,'每块门牌只会换站，不会播放或判定',w/2,47,{ink:'#d1ded2',size:10,max:w-20});
}
const read=(x)=>Number.parseFloat(String(x));
function panel(c,p){
  const {x,y,w}=p.board,bottom=p.h-15,right=x+w;
  const depth=Math.min(7,p.d);
  solid(c,x,y,w,bottom-y,depth,'#203832','#829e90');
  const witness=p.witness;
  if(!witness){
    const msg=p.walk?'正在换站':p.side?'正在呈现 '+p.side.toUpperCase():p.station?'比较完成后，打开一张证据卡':'入厅 · 请选择一站';
    label(c,msg,x+w/2,y+25,{ink:'#e6d6a7',size:13,max:w-14});
    const base=bottom-23;
    line(c,[[x+19,base],[right-19,base]],'#76988a',2);
    if(p.side)line(c,[[x+19,base],[x+19+(w-38)*p.progress,base]],'#ebcf97',3);
    return;
  }
  label(c,witness.title,x+w/2,y+16,{ink:'#ffe3a2',size:12,max:w-13});
  const rows=witness.rows, aTone='#c0dcbf', bTone='#c7cde1';
  if(witness.id==='click-grid'){
    const ticks=rows.slice(1);
    const positive=ticks.flatMap(r=>[read(r.a),read(r.b)]).filter(Number.isFinite);
    const diagram=witness.diagram;
    const horizon=diagram?.kind==='ticks'?diagram.durationMs:Math.max(1,...positive);
    const left=x+36,end=right-15;
    for(const [i,key]of ['a','b'].entries()){
      const rail=y+43+i*27, ink=i?bTone:aTone;
      label(c,key.toUpperCase(),x+16,rail,{ink});
      line(c,[[left,rail],[end,rail]],'#8ba59a');
      for(const ms of diagram?.kind==='ticks'?diagram[key]:ticks.map(row=>read(row[key]))){
        if(!Number.isFinite(ms))continue;
        const q=left+(end-left)*ms/horizon;
        line(c,[[q,rail-7],[q,rail+7]],ink,2);
      }
    }
  }else if(witness.id==='partial-floor'||witness.id==='upper-strength'){
    const bins=rows.filter(r=>['f','2f','4f'].includes(r.label));
    const base=bottom-24, total=w-34;
    const peak=Math.max(.13,...bins.flatMap(r=>[read(r.a),read(r.b)]));
    for(const [i,r]of bins.entries()){
      const mid=x+17+total*(i+.5)/bins.length;
      const amplitude=[read(r.a),read(r.b)];
      for(const [j,value]of amplitude.entries()){
        const height=(base-y-32)*value/peak,off=j?-1:1;
        line(c,[[mid+off*5,base],[mid+off*5,base-height]],j?bTone:aTone,6);
        if(value===0)disc(c,mid+off*5,base,2,j?bTone:aTone);
      }
      label(c,r.label,mid,bottom-11,{size:9});
    }
    line(c,[[x+15,base+1],[right-15,base+1]],'#8da79a');
  }else if(witness.id==='written-spelling'){
    const low=rows[0],upper=rows[1];
    for(const [i,key]of ['a','b'].entries()){
      const mid=x+w*(.27+i*.46), lower=bottom-25, ink=i?bTone:aTone;
      for(let rung=0;rung<=11;rung++)line(c,[[mid-w*.16,lower-rung*4.3],[mid+w*.16,lower-rung*4.3]],rung%7===0?'#90aca3':'#54746b');
      const named=String(upper?.[key]??''), names=witness.diagram;
      const distance=names?.kind==='spelling'?names[key].staffIndex-names.lower.staffIndex:9+i;
      const ny=lower-4.3*clamp(distance,0,12);
      solid(c,mid-17,ny-8,34,16,3,'#54766b',ink);
      label(c,named,mid,ny,{ink:'#fff5d6',size:10,max:32});
      label(c,String(low?.[key]??''),mid,lower+4,{ink,size:9});
      label(c,key.toUpperCase(),mid,bottom-7,{ink,size:9});
    }
  }else{
    const r=rows[0];
    label(c,r?.label??'',x+w/2,y+42,{ink:'#d7e5d4',size:11,max:w-15});
    label(c,'A · '+(r?.a??''),x+w*.23,y+66,{ink:aTone,max:w*.42});
    label(c,'B · '+(r?.b??''),x+w*.77,y+66,{ink:bTone,max:w*.42});
  }
}

export function drawEvidenceTransfer(c,p){
  if(!p)return;
  landscape(c,p);panel(c,p);
}
