// Static perspective projection. X measures material width, Z separates working
// benches, and Y gives the same units visible thickness. Hit scopes do not write.
const bays = [
  {id:5,a:-4.45,b:-.15,near:5.95,far:8.5,short:'05'},
  {id:6,a:.15,b:4.45,near:5.95,far:8.5,short:'06'},
];
const locked = [
  {a:-7.35,b:-4,near:12.6,far:16,short:'01–02',name:'基本乐思'},
  {a:-3.65,b:-.3,near:12.6,far:16,short:'03–04',name:'同一乐思再呈示'},
  {a:3.9,b:7.3,near:12.6,far:16,short:'07–08',name:'写定终止'},
];
const H=.47;
function project(x,y,z) {
  const s=12/(7+z);
  return [.5+x*.105*s,.155+(6.65-y)*.112*s];
}
const center=b=>project((b.a+b.b)/2,H,(b.near+b.far)/2);
export const sentenceStops=Object.freeze(bays.map(b=>Object.freeze({bar:b.id,x:center(b)[0],y:center(b)[1]})));
export function sentenceHit(x,y,width,height){
  if(!Number.isFinite(x)||!Number.isFinite(y)||!(width>0&&height>0))return null;
  for(const bay of bays){
    const [cx,cy]=center(bay);
    const e1=project(bay.a,H,bay.near),e2=project(bay.b,H,bay.near),e3=project(bay.a,H,bay.far);
    if(Math.abs(x-cx)<=Math.max(22/width,Math.min(.176,(e2[0]-e1[0])*.51))
       &&Math.abs(y-cy)<=Math.max(22/height,Math.abs(e3[1]-e1[1])*.67))return bay.id;
  }
  return null;
}

export function paintSentence(ctx,w,h,{bar,span,placed}){
  const c=ctx,W=w,Hh=h, px=p=>[p[0]*W,p[1]*Hh];
  const min=Math.min(W,Hh);
  function path(points,{fill=null,stroke=null,width=1}={}){
    c.beginPath(); points.forEach((p,i)=>{const q=px(p);if(i)c.lineTo(...q);else c.moveTo(...q);});
    if(fill){c.closePath();c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  }
  const solid=(pts,fill,stroke=null,width=1)=>path(pts.map(p=>project(...p)),{fill,stroke,width});
  const line=(a,b,stroke,width=1)=>solid([a,b],null,stroke,width);
  function label(text,p,color,size,bold=false){
    c.fillStyle=color;c.font=(bold?'700 ':'')+Math.round(size)+'px system-ui,sans-serif';
    c.textBaseline='middle';c.textAlign='center';c.fillText(text,...px(p));
  }
  function prism(box,theme,{selected=false,written=false}={}){
    const {a,b,near:n,far:f}=box;
    solid([[a,0,n],[b,0,n],[b,H,n],[a,H,n]],theme.front,theme.rim,1);
    solid([[b,0,n],[b,0,f],[b,H,f],[b,H,n]],theme.side,theme.rim,1);
    solid([[a,H,n],[b,H,n],[b,H,f],[a,H,f]],theme.top,selected?'#fff0c6':theme.rim,selected?Math.max(2,min*.013):Math.max(1,min*.005));
    const inset=.25;
    line([a+inset,H+.006,n+.35],[b-inset,H+.006,n+.35],written?'#dceedd':theme.rim,Math.max(1,min*.006));
    line([a+inset,H+.006,f-.34],[b-inset,H+.006,f-.34],theme.rim,1);
  }
  const dawn=c.createLinearGradient(0,0,W,Hh);
  dawn.addColorStop(0,'#302438');dawn.addColorStop(.55,'#27283b');dawn.addColorStop(1,'#1b1928');
  c.fillStyle=dawn;c.fillRect(0,0,W,Hh);
  const light=c.createRadialGradient(W*.49,Hh*.48,0,W*.49,Hh*.48,Hh*.74);
  light.addColorStop(0,'#99705c39');light.addColorStop(1,'#26243a00');
  c.fillStyle=light;c.fillRect(0,0,W,Hh);
  const up=.014;
  solid([[-8,up,5.2],[8,up,5.2],[8,up,23.8],[-8,up,23.8]],'#29273c','#634d62',1.4);
  for(let i=-7.5;i<=7.5;i+=1.5)line([i,up,5.2],[i,up,23.8],'#57465a91');
  for(let i=6.4;i<23.8;i+=1.2)line([-8,up,i],[8,up,i],'#57465a91');
  const rail=['#d79b72','#f5cc94'];
  for(const dx of [-.065,.065]){
    const routes=[
      [[-5.7+dx,up,12.6],[-5.7+dx,up,10.4],[-1.9+dx,up,10.4],[-1.9+dx,up,8.45]],
      [[-1.97+dx,up,12.6],[-1.97+dx,up,10.6],[-1.97+dx,up,8.45]],
      [[1.97+dx,up,8.45],[1.97+dx,up,10.5],[5.6+dx,up,10.5],[5.6+dx,up,12.6]],
    ];
    for(const route of routes)solid(route,null,dx<0?rail[0]:rail[1],Math.max(1,min*.006));
  }
  for(const b of locked){
    const cadence=b.short==='07–08';
    prism(b,cadence?{top:'#664d52',side:'#473445',front:'#3b2c3e',rim:'#bd8d83'}:{top:'#594e6d',side:'#3f3657',front:'#332b49',rim:'#ae91ab'});
    const p=center(b);
    label(b.short,p,'#fff0d6',min*.061,true);
    label(b.name,[p[0],p[1]-.049],'#fff0d6',min*.039,true);
  }
  const ink={top:'#544568',side:'#3f3356',front:'#372d48',rim:'#b291b4'};
  const writtenInk={top:'#405b60',side:'#2f444d',front:'#293941',rim:'#aedbcb'};
  const focused={top:'#80634e',side:'#604b49',front:'#513c41',rim:'#ffdd9d'};
  const two=span==='whole';
  if(two){
    const whole={a:bays[0].a,b:bays[1].b,near:bays[0].near,far:bays[0].far};
    prism(whole,writtenInk,{written:true});
    // A single physical plate, with two destination marks laid onto it. These
    // marks locate bars inside the span; they do not imply a second unit.
    label('05–06 连作一段',project(0,H,8.0),'#dcfce7',min*.056,true);
  }
  for(const b of bays){
    const cursor=bar===b.id, id=placed[b.id];
    if(!two)prism(b,cursor?focused:id?writtenInk:ink,{selected:cursor,written:!!id});
    const p=center(b);
    if(two && cursor){
      const e=.125,dy=.064;
      path([[p[0]-e,p[1]-dy],[p[0]+e,p[1]-dy],[p[0]+e,p[1]+dy],[p[0]-e,p[1]+dy],[p[0]-e,p[1]-dy]],
           {stroke:'#fff0c6',width:Math.max(2,min*.009)});
    }
    label(b.short,[p[0],p[1]+.016],(two||id)?'#e9ffeb':'#fff0d6',min*.085,true);
    if(!two){
      const short=id?'已放入':'空工位';
      label(short,[p[0],p[1]-.054],id?'#e1f9ed':'#fff0d6',min*.049,true);
    }
  }
  label('FORM   /   08 BARS',[.5,.086],'#ffdfac',min*.051,true);
  label(two?'一个连续单位，跨过两个小节':'两个可独立装配的工位',[.5,.934],'#f6ddc5',min*.052,true);
}
