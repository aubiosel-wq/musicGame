// Perspective archive of the immutable declared score. Data onsets, ongoing
// notes and silence are drawn as evidence, never as a verdict or solved pin.
const TAU=2*Math.PI;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const STAFFS=['right','left'];
const pitchNames=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const decor={
 guide:{ink:'#393440',paper:'#ddc7ac',border:'#b89b88',room:['#302b38','#535165','#414354','#2b3343'],
  spotlight:'#d8ab7c66',edge:'#c6ad94'},
 transfer:{ink:'#2e3846',paper:'#d4dccb',border:'#a3b8b8',room:['#282d3c','#4b5a68','#3b4a5b','#263443'],
  spotlight:'#a9d2c476',edge:'#b8c9c4'},
};
const shelves={
 right:{title:'右手谱表',tone:'#efd0a9',wood:'#67515c',shadow:'#3e3649',fill:'#a78173',band:'#ecd9bc'},
 left:{title:'左手谱表',tone:'#bee4d9',wood:'#46666c',shadow:'#344b59',fill:'#779f9e',band:'#c7e8dc'},
};
const pinColors=['#f2d7a9','#c5e7d9'];

function rect(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h);}
function begin(c,points){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));}
function shape(c,points,fill,edge,w=1){
 begin(c,points);c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke();}
}
function line(c,points,color,w=1,dash=[]){
 c.setLineDash(dash);begin(c,points);c.strokeStyle=color;c.lineWidth=w;c.stroke();if(dash.length)c.setLineDash([]);
}
function oval(c,x,y,rx,ry,fill,edge,width=1){
 if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
 if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function text(c,label,x,y,size=11,color='#f3e5d8',weight=680,align='center'){
 c.fillStyle=color;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(label,x,y);
}
function gradient(c,x,y,X,Y,stops){
 const g=c.createLinearGradient(x,y,X,Y);for(const [a,col] of stops)g.addColorStop(a,col);return g;
}
function glow(c,x,y,r,color){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#ffffff00');
 rect(c,g,x-r,y-r,2*r,2*r);
}
function pitch(midi,study){
 return (midi%12===1&&study.id==='transfer'?'C♯':pitchNames[midi%12])+(Math.floor(midi/12)-1);
}
function coordinate(tick,study){
 const q=Math.floor(tick/study.ppq);
 return q<1?'弱起':'第 '+(1+Math.floor((q-1)/study.quartersPerBar))+' 小节';
}

export function projectHistoricalPhraseObservatory(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||!Number.isFinite(study?.durationTicks)||
     study.durationTicks<=0||!Array.isArray(study.anchors)||!Number.isInteger(study.ppq)||study.ppq<=0)return null;
 const full=study.durationTicks,span=view.window;
 const zoom=view.range==='window'&&Number.isFinite(span?.startTick)&&Number.isFinite(span?.endTick)&&
   span.startTick>=0&&span.endTick<=full&&span.startTick<span.endTick;
 const startTick=zoom?span.startTick:0,endTick=zoom?span.endTick:full;
 const compact=w<500,deckY=h-103,x0=compact?20:39,x1=w-x0,depth=compact?8:14;
 const top=66,shelfHeight=Math.max(60,(deckY-47-top-15)/2);
 const tracks=STAFFS.map((staff,i)=>{
  const y=top+i*(shelfHeight+15);
  return {staff,y,h:shelfHeight,pitchTop:y+26,pitchBottom:y+shelfHeight-13};
 });
 const totalPages=Math.max(1,Math.ceil(study.anchors.length/4));
 const markerPage=clamp(Number.isInteger(view.markerPage)?view.markerPage:0,0,totalPages-1);
 const shortlist=study.anchors.slice(markerPage*4,markerPage*4+4);
 const gap=6,unit=Math.min(116,(w-18-3*gap)/4);
 const tiles=[];
 if(unit>=44) {
  const left=(w-(shortlist.length*unit+(shortlist.length-1)*gap))/2;
  for(const [i,current] of shortlist.entries()){
   const l=left+i*(unit+gap),t=h-83;
   tiles.push({kind:'candidate',value:current.id,anchor:current,x:l+unit/2,y:t+23,left:l,right:l+unit,
    top:t,bottom:t+46,w:unit,h:46});
  }
 }
 return {w,h,compact,center:w/2,deckY,x0,x1,depth,tracks,targets:tiles,markerPage,totalPages,startTick,endTick,zoom,
  xAt:tick=>x0+(x1-x0)*(tick-startTick)/(endTick-startTick)};
}

export function hitHistoricalPhraseObservatory(p,x,y){
 if(!p||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)||null;
}
const rows=view=>{
 const score=Array.isArray(view.score)?view.score:view.score?.events;
 return Array.isArray(score)?score.filter(e=>STAFFS.includes(e.staff)&&Number.isInteger(e.midi)&&
  e.midi>=0&&e.midi<=127&&Number.isFinite(e.sourceStartTick)&&Number.isFinite(e.sourceEndTick)&&
  e.sourceStartTick<e.sourceEndTick):[];
};
function tickLine(c,p,study,t){
 const {staff}=t,rail=shelves[staff],b=t.y+t.h,from=p.startTick,to=p.endTick;
 const quarters=(to-from)/study.ppq;
 const stride=p.zoom?1:Math.max(1,Math.ceil(study.measureCount/(p.compact?5:10)));
 for(let tick=Math.ceil(from/study.ppq)*study.ppq;tick<=to;tick+=study.ppq){
  const quarter=Math.floor(tick/study.ppq),measure=quarter<1?'pickup':1+Math.floor((quarter-1)/study.quartersPerBar);
  const strong=quarter===0||(quarter-1)%study.quartersPerBar===0,x=p.xAt(tick);
  if(!strong&&(!p.zoom&&(quarters>26&&quarter%2!==0)))continue;
  line(c,[[x,t.pitchTop-3],[x,t.pitchBottom+4]],strong?'#f1ddbf9c':'#ccced655',strong?1:.56,strong?[]:[2,4]);
  if(staff!=='right')continue;
  if(quarter===0){text(c,'弱起',x+2,b-5,8.5,rail.band,650,'left');continue;}
  if(strong&&to-tick>study.ppq/4&&(measure===1||(measure-1)%stride===0||p.zoom)){
   text(c,p.zoom?coordinate(tick,study):String(measure),x+2,b-5,8.6,rail.band,650,'left');
  }
 }
}
function architecture(c,p,study){
 const m=decor[study.id]??decor.guide,{w,h,center:x,deckY:b}=p;
 rect(c,gradient(c,0,0,w,h,[[0,m.room[0]],[.37,m.room[1]],[.68,m.room[2]],[1,m.room[3]]]),0,0,w,h);
 // A tiered observation desk framed by brushed metal shelves and lens forms.
 for(let i=0;i<4;i++){
  const inset=w*(.035+i*.054),cap=28+i*10;
  line(c,[[inset,b-22],[inset,cap+19],[x*.76+inset*.15,cap],[x*1.24-inset*.15,cap],
    [w-inset,cap+19],[w-inset,b-22]],i%2?m.edge+'6a':'#a9afc26e',i===0?1.75:1.03);
 }
 glow(c,w*.29,h*.28,Math.min(w*.37,151),m.spotlight);
 glow(c,w*.72,h*.46,Math.min(w*.33,175),'#97c5c249');
 const paperY=b-28;
 shape(c,[[p.x0+3,paperY],[p.x1-3,paperY],[w-6,b+8],[6,b+8]],
  gradient(c,0,paperY,0,b+8,[[0,'#686573'],[.53,'#4e5864'],[1,'#374957']]),m.border);
 for(let i=0;i<=10;i++)line(c,[[p.x0+(p.x1-p.x0)*i/10,paperY],[6+(w-12)*i/10,b+8]],'#aebec05c');
 shape(c,[[6,b+4],[w-6,b+4],[w-1,h-12],[1,h-12]],'#344352',m.border);
 rect(c,'#243542',4,h-12,w-8,12);
 const lab=p.zoom?'局部取景 · 四分音符坐标':'全片段 · 四分音符坐标';
 text(c,lab,x,20,13.1,m.paper,770);
 text(c,'实点：新起音 · 边缘箭头：仍延续',x,38,10,'#e9dfd5',690);
}
function shelf(c,p,t,study){
 const m=shelves[t.staff],y=t.y,b=y+t.h,{x0:l,x1:r,depth:d}=p;
 shape(c,[[l-7,y+10],[r-5,y+7],[r+d,b+7],[l+d-5,b+10]],'#1d293c97');
 shape(c,[[l,y],[r,y],[r+d,y+7],[l+d,y+7]],gradient(c,l,y,r,y+5,
  [[0,m.fill],[.51,m.tone],[1,m.fill]]),m.tone,1);
 shape(c,[[l,y+7],[r,y+7],[r,b],[l,b]],gradient(c,l,y,r,b,
  [[0,m.wood],[.62,m.shadow],[1,'#293947']]),m.tone,1);
 shape(c,[[r,y+7],[r+d,y+7],[r+d,b+6],[r,b]],m.shadow,m.fill,.95);
 shape(c,[[l,b],[r,b],[r+d,b+6],[l+d,b+6]],m.fill,'#75818b',.9);
 text(c,m.title,l+7,y+16,11,m.tone,750,'left');
 for(let j=0;j<=4;j++){
  const yy=t.pitchTop+(t.pitchBottom-t.pitchTop)*j/4;
  line(c,[[l,yy],[r,yy]],'#cad5d15f',.58,j===0||j===4?[]:[3,4]);
 }
 tickLine(c,p,study,t);
}
function windowSound(study,play){
 if(!play||play.visual===true||play.plan?.id!==study.id||!Number.isFinite(play.elapsedMs)||
    !Array.isArray(play.plan.events))return [];
 return play.plan.events.filter(n=>play.elapsedMs>=n.atMs&&play.elapsedMs<n.atMs+n.durationMs);
}
function staffRange(score,staff){
 const notes=score.filter(n=>n.staff===staff).map(n=>n.midi);
 if(!notes.length)return [36,96];
 const lo=Math.min(...notes),hi=Math.max(...notes);
 return [lo-2,hi+2];
}
function scoreNote(c,p,t,study,event,range,sound){
 const start=event.sourceStartTick,end=event.sourceEndTick;
 if(end<=p.startTick||start>=p.endTick)return;
 const cutAtStart=start<p.startTick,cutAtEnd=end>p.endTick,at=p.xAt(Math.max(start,p.startTick)),
  to=p.xAt(Math.min(end,p.endTick)),
  y=t.pitchBottom-((event.midi-range[0])/(range[1]-range[0]))*(t.pitchBottom-t.pitchTop);
 const m=shelves[t.staff],hh=p.zoom?4.8:3.3;
 const active=sound.some(n=>n.id===event.id&&n.staff===event.staff&&n.midi===event.midi);
 if(active)glow(c,(at+to)/2,y,Math.min(20,10+(to-at)*.28),m.tone+'9a');
 const length=Math.max(.3,to-at);
 rect(c,active?m.tone:p.zoom?m.fill:m.band+'c2',at,y-hh*.5,length,hh);
 if(!cutAtStart){
  // The one small dot is a source onset, never generated at a clip boundary.
  oval(c,at,y,p.zoom?2.28:1.3,p.zoom?2.28:1.3,active?'#fff2d0':m.tone);
 }else if(p.zoom)line(c,[[at+4,y-2.2],[at,y],[at+4,y+2.2]],m.band,1.05);
 if(cutAtEnd&&p.zoom)line(c,[[to-4,y-2.2],[to,y],[to-4,y+2.2]],m.band,1.05);
 if(p.zoom&&length>=27){
   text(c,pitch(event.midi,study),(at+to)/2,y-5.4,8.1,m.band,680);
 }
}
function rests(score,start,end){
 const sections=score.map(n=>[Math.max(start,n.sourceStartTick),Math.min(end,n.sourceEndTick)])
  .filter(([a,b])=>a<b).sort((u,v)=>u[0]-v[0]||u[1]-v[1]);
 let cursor=start;
 const silent=[];
 for(const [a,b] of sections){if(a>cursor)silent.push([cursor,a]);cursor=Math.max(cursor,b);}
 if(cursor<end)silent.push([cursor,end]);
 return silent;
}
function silenceLine(c,p,score){
 const y=p.deckY-22;
 line(c,[[p.x0,y],[p.x1,y]],'#a5b9bd8f',1);
 if(!score.length)return;
 for(const [start,end] of rests(score,p.startTick,p.endTick)){
  const x=p.xAt(start);
  rect(c,'#c1ddc3',x,y-2.6,p.xAt(end)-x,5.2);
 }
 text(c,'双手静默 · 按谱面事件',p.center,y+11,9.45,'#dce6d4',690);
}
function drawPins(c,p,study,view){
 for(const [i,slot] of (study.markerSlots??[]).entries()){
  const written=view.pins?.[slot.id];
  const mark=study.anchors.find(a=>a.id===written);
  if(!mark||mark.tick<p.startTick||mark.tick>=p.endTick)continue;
  const col=pinColors[i%pinColors.length],x=p.xAt(mark.tick),y=p.tracks[0].pitchTop;
  line(c,[[x,y-4],[x,p.tracks.at(-1).pitchBottom+3]],col+'bb',1.14,[3,5]);
  const dx=(i%2)*8;
  shape(c,[[x-4+dx,y-8],[x+4+dx,y-8],[x+dx,y]],col,'#485663',.85);
 }
}
function actualCursor(c,p,study,view) {
 const play=view.play,plan=play?.plan;
 if(!plan||plan.id!==study.id||!Number.isFinite(play.elapsedMs)||play.elapsedMs<0||
    !Number.isFinite(plan.startTick)||!Number.isFinite(plan.endTick)||!Number.isFinite(plan.ppq)||!Number.isFinite(plan.quarterMs)||
    plan.quarterMs<=0||play.elapsedMs>=plan.durationMs)return;
 const tick=plan.startTick+play.elapsedMs*plan.ppq/plan.quarterMs;
 if(tick<p.startTick||tick>=p.endTick)return;
 const display=view.reducedMotion?Math.max(p.startTick,Math.floor(tick/study.ppq)*study.ppq):tick;
 const x=p.xAt(display),col=play.visual===true?'#e1deca':'#fff2cc';
 for(const t of p.tracks){
  if(plan.scope!=='all'&&plan.scope!==t.staff)continue;
  line(c,[[x,t.pitchTop-3],[x,t.pitchBottom+2]],col,1.35,play.visual===true?[2,4]:[]);
 }
}
function plates(c,p,study,view){
 const m=decor[study.id]??decor.guide;
 const heading=p.deckY+11;
 text(c,'候选坐标 · '+(p.markerPage+1)+' / '+p.totalPages,p.center,heading,10.3,m.paper,735);
 for(const q of p.targets){
  const {anchor:a,left:l,right:r,top:t,bottom:b,x}=q;
  const pending=q.value===view.selectedCandidate,tags=(study.markerSlots??[])
   .flatMap((s,i)=>view.pins?.[s.id]===a.id?[i]:[]);
  const fill=pending?m.paper:'#3b4b60',ink=pending?m.ink:'#f0e3d5';
  shape(c,[[l+4,t],[r-4,t],[r,b-6],[r-4,b],[l+4,b],[l,b-6]],fill,m.border,pending?2:1.12);
  text(c,a.measure+' 小节',x,t+13,11,ink,770);
  text(c,'位置 '+a.quarter,x,t+29,10.3,pending?m.ink:'#dfe1e2',685);
  for(const [j,i] of tags.entries())oval(c,x+(j-(tags.length-1)/2)*8,b-5,2.5,2.3,pinColors[i%pinColors.length],m.ink,.65);
 }
 const textBelow=view.play?.visual===true?'静默读谱 · 不发声':'坐标牌只定位；写入后才有标记';
 text(c,textBelow,p.center,p.h-15,9.75,'#dfe8e5',680);
}
export function drawHistoricalPhraseObservatory(c,p,study,view={}){
 if(!c||!p||!study)return;
 const score=rows(view),active=windowSound(study,view.play);
 architecture(c,p,study);
 for(const t of p.tracks){
  shelf(c,p,t,study);
  const range=staffRange(score,t.staff);
  for(const event of score)if(event.staff===t.staff)scoreNote(c,p,t,study,event,range,active);
 }
 silenceLine(c,p,score);
 drawPins(c,p,study,view);
 actualCursor(c,p,study,view);
 plates(c,p,study,view);
}
