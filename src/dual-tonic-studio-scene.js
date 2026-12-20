// Two constructed score terraces share one x clock. Data supplied here are
// a public score brief, the literal user draft and the currently accepted play plan.
const TAU=2*Math.PI;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const colors={
  a:{glow:'#efd1a4',edge:'#b99470',light:'#f7ddb1',face:'#ab745d',body:'#41364a',back:'#513e4f',ink:'#302936'},
  b:{glow:'#bbe2d9',edge:'#79aaa8',light:'#cef1e3',face:'#639e9d',body:'#2e454e',back:'#375b63',ink:'#263a45'},
};
const names=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
function rect(c,col,x,y,w,h){c.fillStyle=col;c.fillRect(x,y,w,h);}
function trace(c,points){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));}
function poly(c,p,col,edge,width=1){
  trace(c,p);c.closePath();if(col){c.fillStyle=col;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function line(c,p,col,w=1,ds=[]){
  c.setLineDash(ds);trace(c,p);c.strokeStyle=col;c.lineWidth=w;c.stroke();if(ds.length)c.setLineDash([]);
}
function ellipse(c,x,y,rx,ry,col,edge,w=1){
  if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
  if(col){c.fillStyle=col;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke();}
}
function tw(c,s,x,y,sz=12,col='#f6ece6',weight=675,align='center'){
  c.fillStyle=col;c.font=weight+' '+sz+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign=align;c.fillText(s,x,y);
}
function grad(c,x,y,X,Y,stops){
  const g=c.createLinearGradient(x,y,X,Y);for(const [v,k] of stops)g.addColorStop(v,k);return g;
}
function glow(c,x,y,r,col){
  const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'#ffffff00');
  rect(c,g,x-r,y-r,2*r,2*r);
}

export function projectDualTonicStudio(w,h,study,view={}){
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||!Number.isInteger(study?.tickCount)||
     study.tickCount<=0||!Array.isArray(study.layers)||study.layers.length!==2)return null;
  const compact=w<525, x0=compact?16:39,x1=w-x0, depth=compact?8:14;
  const hTrack=Math.max(74,(h-235)/2), top=62, separation=27;
  const deck=h-138, gap=5, ct=study.slots?.length??5;
  const tileW=Math.min(107,(w-16-gap*(ct-1))/ct);
  const stacked=[...study.layers].sort((a,b)=>b.range[0]-a.range[0]);
  const lanes=stacked.map((layer,i)=>{
    const y=top+i*(hTrack+separation);
    return {layer:layer.id,tonic:layer.tonicName,trackLabel:layer.label,range:layer.range,
      y,bodyTop:y+25,bodyBottom:y+hTrack-13,h:hTrack,index:i};
  });
  const targets=[];
  if(tileW>=44&&ct===5){
    const l0=(w-(ct*tileW+(ct-1)*gap))/2;
    for(const track of lanes){
      for(let value=0;value<ct;value++){
        const left=l0+value*(tileW+gap),t=h-118+track.index*50;
        targets.push({kind:'slot',value,layer:track.layer,x:left+tileW/2,y:t+22,left,right:left+tileW,
          top:t,bottom:t+44,w:tileW,h:44});
      }
    }
  }
  return {w,h,compact,center:w/2,deck,depth,x0,x1,lanes,targets,
    xAt:tick=>x0+(x1-x0)*(tick/study.tickCount)};
}

export function hitDualTonicStudio(p,x,y){
  if(!p||!Number.isFinite(x)||!Number.isFinite(y))return null;
  return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)||null;
}
function pitchName(n){return names[((n%12)+12)%12]+(Math.floor(n/12)-1);}
function row(draft,layer,index){return draft?.[layer]?.[index]??null;}
function lengthOkay(n,study){
  return Number.isInteger(n?.start)&&n.start>=0&&n.start<study.tickCount&&
    Number.isInteger(n.length)&&n.length>0&&n.start+n.length<=study.tickCount;
}
function full(n,study){
  const r=study.pitchRange??[45,84];
  return Number.isInteger(n?.midi)&&n.midi>=r[0]&&n.midi<=r[1]&&lengthOkay(n,study);
}
function pitchHeight(n,tl,study){
  const [lo,hi]=study.pitchRange??[45,84];
  return tl.bodyBottom-clamp((n-lo)/(hi-lo||1),0,1)*(tl.bodyBottom-tl.bodyTop);
}

function room(c,p,study){
  const {w,h,deck:d,depth}=p,x=w/2;
  rect(c,grad(c,0,0,w,h,[[0,'#252d3d'],[.44,'#494e66'],[.76,'#3b485c'],[1,'#263545']]),0,0,w,h);
  // Angular layered beam portals and contact-shadow ribs, behind the timed ribbons.
  for(let i=0;i<5;i++){
    const inset=w*(.045+i*.049),top=32+i*11,bottom=d-(i*.04*h);
    line(c,[[inset,bottom],[inset,top+31],[x*.76+inset*.15,top],[x*1.24-inset*.15,top],[w-inset,top+31],[w-inset,bottom]],
      i%2?'#b3a9bb53':'#9fade765',i===0?1.9:1.02);
  }
  glow(c,w*.26,h*.30,Math.min(w*.35,163),'#d19a8163');
  glow(c,w*.74,h*.41,Math.min(w*.29,159),'#80c6c250');
  const rim=d-18;
  poly(c,[[p.x0+depth,rim],[p.x1+depth,rim],[w-5,d+6],[5,d+6]],'#434f5f','#a09c9b');
  for(let i=0;i<=10;i++)line(c,[[p.x0+depth+(p.x1-p.x0)*i/10,rim],[5+(w-10)*i/10,d+6]],'#a2b9ca58');
  poly(c,[[6,d+3],[w-6,d+3],[w-2,h-12],[2,h-12]],'#2b3a4a','#748292');
  rect(c,'#1f2b3a',5,h-12,w-10,12);
  const label='双层共用时间 / '+study.meter;
  tw(c,label,x,20,13.3,'#f3d9b5',770);
}

function lane(c,p,study,t){
  const m=colors[t.layer],{x0,x1,depth}=p,y=t.y,b=t.y+t.h;
  poly(c,[[x0-8,y+9],[x1-6,y+9],[x1+depth,b+8],[x0+depth,b+8]],'#1f2a3b73');
  poly(c,[[x0,y],[x1,y],[x1+depth,y+8],[x0+depth,y+8]],
    grad(c,x0,y,x1,y+6,[[0,m.edge],[.55,m.glow],[1,m.edge]]),m.light,1);
  poly(c,[[x0,y+8],[x1,y+8],[x1,b],[x0,b]],
    grad(c,x0,y,x1,b,[[0,m.back],[.62,m.body],[1,'#263644']]),m.edge,1.05);
  poly(c,[[x1,y+8],[x1+depth,y+8],[x1+depth,b+8],[x1,b]],m.body,m.edge,.84);
  poly(c,[[x0,b],[x1,b],[x1+depth,b+8],[x0+depth,b+8]],m.edge,'#5e626c',.8);
  for(let i=0;i<=study.tickCount;i++){
    const x=p.xAt(i),bar=i%study.barTicks===0;
    line(c,[[x,t.bodyTop-3],[x,t.bodyBottom+5]],bar?'#ead7b2a3':'#bcced059',bar?1.4:.64);
  }
  for(let i=0;i<=4;i++){
    const yy=t.bodyTop+(t.bodyBottom-t.bodyTop)*i/4;
    line(c,[[x0,yy],[x1,yy]],'#bed3d266',.56,i===0||i===4?[]:[2,5]);
  }
  const tonic=String(t.tonic??'');
  tw(c,t.layer.toUpperCase()+' · '+tonic+(tonic.includes('调')?'':' 大调'),x0+7,y+16,11,m.light,760,'left');
  tw(c,t.index===0?'上层':'下层',x1-6,y+16,10,m.light,715,'right');
  // These are score boundaries, not the native editor's one-indexed note positions.
  for(const [q,label] of [[0,'起点'],[study.barTicks,'第二小节'],[study.tickCount,'终点']]){
    tw(c,label,p.xAt(q)+(q===0?3:q===study.tickCount?-3:0),b-5,8.7,m.light,650,q===0?'left':q===study.tickCount?'right':'center');
  }
}

function ranges(study,draft){
  const r={};
  for(const k of ['a','b']){
    r[k]=(draft?.[k]??[]).filter(n=>full(n,study)).map(n=>[n.start,n.start+n.length]);
  }
  return r;
}
function overlapTrace(c,p,study,draft){
  const bounds=ranges(study,draft),y=p.lanes[0].y+p.lanes[0].h+22;
  const on=Array.from({length:study.tickCount},(_,i)=>[bounds.a,bounds.b].every(a=>a.some(([s,e])=>s<=i&&i<e)));
  line(c,[[p.x0,y],[p.x1,y]],'#a4b4c591',1.1);
  for(let i=0;i<on.length;i++)if(on[i]){
    const low=p.xAt(i)+.6,high=p.xAt(i+1)-.6;
    rect(c,'#d5edc2',low,y-2.3,Math.max(0,high-low),4.6);
  }
  tw(c,'两层已写时段的交集',p.center,y-10,9.6,'#ecf0cf',690);
}
function activeSources(study,play){
  if(!play||play.visual===true||play.plan?.id!==study.id||play.plan.scope!==play.scope||
     !Number.isFinite(play.elapsedMs)||!Array.isArray(play.plan.events))return [];
  return play.plan.events.filter(e=>colors[e.layer]&&(play.scope==='both'||play.scope===e.layer)&&
    play.elapsedMs>=e.atMs&&play.elapsedMs<e.atMs+e.durationMs);
}
function noteAt(c,p,study,t,n,i,active,chosen){
  if(!n||!Number.isInteger(n.start)||n.start<0||n.start>=study.tickCount)return;
  const m=colors[t.layer],start=p.xAt(n.start),hinge=t.bodyBottom+2;
  if(!full(n,study)){
    // A lone authored beginning is shown as a small pin, not a sounded bar.
    line(c,[[start,hinge-5],[start,hinge+2]],m.light,1.25);
    ellipse(c,start,hinge-5,2.5,2.5,null,m.light);
    return;
  }
  const end=p.xAt(n.start+n.length),yy=pitchHeight(n.midi,t,study);
  const hh=chosen?10:8.5;
  if(active)glow(c,(start+end)/2,yy,Math.min(25,15+(end-start)*.21),m.glow+'a5');
  poly(c,[[start,yy-hh/2],[end,yy-hh/2],[end,yy+hh/2],[start,yy+hh/2]],
    active?m.light:m.face,chosen?'#fff1d0':m.light,chosen?1.9:1);
  strokeTail(c,start,end,yy,hh,m,active);
  if(end-start>25){
    const sz=Math.min(10.5, (end-start)*.235);
    tw(c,pitchName(n.midi),(start+end)/2,yy,sz,active?m.ink:'#fff7eb',760);
  }
  ellipse(c,start,yy,2.55,2.55,active?'#fff3d7':m.light,m.ink,.75);
}
function strokeTail(c,start,end,y,h,m,active){
  line(c,[[start,y+h*.48],[end,y+h*.48]],active?m.light:m.ink,1);
}
function cursor(c,p,study,view){
  const play=view.play;
  if(!['both','a','b'].includes(play?.scope)||play.plan?.id!==study.id||
     !Number.isFinite(play.elapsedMs)||play.elapsedMs<0||play.plan.scope!==play.scope)return;
  const at=clamp(play.elapsedMs/study.tickMs,0,study.tickCount);
  const x=p.xAt(view.reducedMotion?Math.floor(at):at);
  for(const t of p.lanes){
    if(play.scope!=='both'&&t.layer!==play.scope)continue;
    line(c,[[x,t.bodyTop-2],[x,t.bodyBottom+4]],play.visual===true?'#e5dcc0':'#fff2c7',1.42,play.visual===true?[2,3]:[]);
    poly(c,[[x-3,t.bodyTop-6],[x+3,t.bodyTop-6],[x,t.bodyTop-1]],play.visual===true?'#e5dcc0':'#fff2c7');
  }
}
function bench(c,p,view){
  const {w,h,deck}=p;
  tw(c,'选一个音位 · 写入在控件',w/2,deck+8,11.7,'#f2dcb8',750);
  for(const q of p.targets){
    const m=colors[q.layer],n=row(view.draft,q.layer,q.value),active=view.selectedLayer===q.layer&&view.selectedSlot===q.value;
    const {left:l,right:r,top:t,bottom:b,x}=q;
    poly(c,[[l+3,t],[r-3,t],[r,b-4],[r-4,b],[l+4,b],[l,b-4]],
      active?m.light:m.body,active?'#fff1d5':m.edge,active?1.85:1.1);
    tw(c,q.layer.toUpperCase()+' · '+(q.value+1),x,t+13,11.8,active?m.ink:m.light,770);
    const caption=Number.isInteger(n?.midi)?pitchName(n.midi):'未写';
    tw(c,caption,x,t+30,10.6,active?m.ink:'#e9e5e4',690);
  }
  const label=view.play?.visual===true?'只看时间与音高 · 不发声':view.play?.scope==='both'?'当前：两层合听':
    ['a','b'].includes(view.play?.scope)?'当前：只听 '+view.play.scope.toUpperCase():'声音待命';
  tw(c,label,w/2,h-11,9.8,'#d2e3e4',670);
}
export function drawDualTonicStudio(c,p,study,view={}){
  if(!c||!p||!study)return;
  room(c,p,study);
  const events=activeSources(study,view.play);
  for(const t of p.lanes){
    lane(c,p,study,t);
    const entered=view.draft?.[t.layer]??[];
    for(const [i,n] of entered.entries()){
      const current=view.selectedLayer===t.layer&&view.selectedSlot===i;
      if(current)continue;
      noteAt(c,p,study,t,n,i,events.some(e=>e.layer===t.layer&&e.index===i&&e.midi===n?.midi),false);
    }
    const i=view.selectedSlot,n=entered[i];
    if(view.selectedLayer===t.layer)noteAt(c,p,study,t,n,i,events.some(e=>e.layer===t.layer&&e.index===i&&e.midi===n?.midi),true);
  }
  overlapTrace(c,p,study,view.draft);
  cursor(c,p,study,view);
  bench(c,p,view);
}
