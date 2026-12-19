// The stage is a shallow perspective room over an unwarped, accurately scaled tick rail.
// Geometry and painting share the same targets; synthesized positions are not measured acoustics.
const chairs=['p1','p2','p3','p4'];
const chairColor={p1:'#9bd5e1',p2:'#77b7d2',p3:'#ecc188',p4:'#d99a78'};
const ink='#fff0cf', quiet='#cedfde';
const coords=(kind,value,x,y,w=44,h=44)=>({kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});

export function projectViolinUnisonHandoff(w,h,view={}){
 const study=view.study??{},rail=view.rail==='cue'?'cue':'entry',ticks=rail==='cue'?study.cueSlots:study.onsetSlots;
 const left=33,right=w-18,areaTop=Math.max(187,h*.405),areaBottom=h-92;
 const project=t=>left+(right-left)*t/Math.max(1,study.totalTicks??12);
 const seats=chairs.map((id,i)=>{
  const z=i%2,side=i<2?-1:1;
  return coords('player',id,w/2+side*w*(z===0?.205:.32),z===0?Math.max(54,areaTop*.32):Math.max(111,areaTop*.63),44,44);
 });
 const slots=(Array.isArray(ticks)?ticks:[]).map((t,i)=>coords('tick',t,ticks.length===1?w/2:25+(w-50)*i/(ticks.length-1),h-47,44,44));
 const trackYs=chairs.map((_,i)=>areaTop+24+(areaBottom-areaTop-33)*i/3);
 return {width:w,height:h,targets:[...seats,...slots],seats,slots,trackYs,left,right,areaTop,areaBottom,project,rail};
}
export function hitViolinUnisonHandoff(scene,x,y){return scene.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom);}
const tx=(c,s,x,y,color=ink,align='center',size=12,weight=650)=>{c.fillStyle=color;c.textAlign=align;c.font=weight+' '+size+'px system-ui,sans-serif';c.fillText(s,x,y);};
const line=(c,x,y,X,Y,color,width=1)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();};
function polygon(c,points,color,edge){c.fillStyle=color;c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);c.closePath();c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function plate(c,t,selected,active){
 c.fillStyle=active?'#fff1b3':selected?'#efd096':'#344b55';c.strokeStyle=active?'#fff9db':selected?'#fff1bf':'#9eb9ba';c.lineWidth=selected?2:1;
 c.beginPath();c.roundRect(t.left,t.top,t.w,t.h,8);c.fill();c.stroke();
}
function targetTime(e,study){
 return [(e.atMs??e.startTick*study.tickMs)/study.tickMs,((e.atMs??e.startTick*study.tickMs)+(e.durationMs??(e.endTick-e.startTick)*study.tickMs))/study.tickMs];
}
function drawLamp(c,seat,evidence){
 const x=seat.right-8,y=seat.top+8;
 if(evidence?.active){
  const glow=c.createRadialGradient(x,y,0,x,y,evidence.attack?13:8);
  glow.addColorStop(0,evidence.attack?'#ffe5a68c':'#a6ead268');glow.addColorStop(1,'#fff0ad00');
  c.fillStyle=glow;c.fillRect(x-13,y-13,26,26);
 }
 if(evidence?.heldAcross&&!evidence.attack){
  polygon(c,[[x,y-4],[x+4,y],[x,y+4],[x-4,y]],'#b3f0d0','#33594f');
 }else{
  c.beginPath();c.arc(x,y,3,0,2*Math.PI);c.fillStyle=evidence?.attack?'#ffe6af':evidence?.active?'#a8eacf':'#839397';c.fill();
 }
 if(evidence?.attack){
  c.beginPath();c.arc(x,y,6.1,0,2*Math.PI);c.strokeStyle='#ffedbe';c.lineWidth=1.3;c.stroke();
 }
}
export function drawViolinUnisonHandoff(ctx,w,h,view){
 const scene=projectViolinUnisonHandoff(w,h,view),{study}=view;
 const {left,right,areaTop,areaBottom,trackYs,project}=scene;
 const field=ctx.createLinearGradient(0,0,0,h);field.addColorStop(0,'#24383f');field.addColorStop(.48,'#2f5051');field.addColorStop(1,'#172a37');ctx.fillStyle=field;ctx.fillRect(0,0,w,h);
 if(view.backplate){
  // Architecture occupies only the old upper room; the clock rail stays matte.
  ctx.drawImage(view.backplate,0,0,w,areaTop);
  const wash=ctx.createLinearGradient(0,0,0,areaTop);
  wash.addColorStop(0,'#192b37a8');wash.addColorStop(.42,'#22303e36');wash.addColorStop(1,'#172b38a6');
  ctx.fillStyle=wash;ctx.fillRect(0,0,w,areaTop);
 }else{
  const light=ctx.createRadialGradient(w/2,areaTop*.32,1,w/2,areaTop*.4,w*.64);light.addColorStop(0,'#74765766');light.addColorStop(1,'#17293000');ctx.fillStyle=light;ctx.fillRect(0,0,w,areaTop);
  polygon(ctx,[[w*.28,29],[w*.72,29],[w-1,areaTop-5],[1,areaTop-5]],'#3a4c50','#739187');
  for(let i=0;i<=12;i++)line(ctx,w*(.29+i*.034),31,w*i/12,areaTop-6,i%3?'#56736a':'#7e8873');
  for(const f of [.25,.49,.76,.94]){const y=29+(areaTop-34)*f,edge=(w*.28)*(1-f);line(ctx,edge,y,w-edge,y,'#78918766');}
 }
 for(const i of [0,1]){
  const sign=i===0?-1:1,cx=w/2+sign*w*.27,q=w*.105,y=areaTop*.45;
  polygon(ctx,[[cx-q,y],[cx+q,y],[cx+q*1.25,y+20],[cx-q*1.25,y+20]],'#6f5952','#dbad86');
  line(ctx,cx-q,y+20,cx-q*.8,y+34,'#b4876a',2);line(ctx,cx+q,y+20,cx+q*.8,y+34,'#b4876a',2);
  const dy=areaTop-25;tx(ctx,'0'+(i+1)+' / 谱桌',cx,dy,'#fff0cf','center',11);
 }
 tx(ctx,'两桌排练 / 每张椅子有自己的弓路',w/2,19,quiet,'center',11);
 const lamps=Array.isArray(view.lamps)?view.lamps:[],events=Array.isArray(view.events)?view.events:[];
 for(const seat of scene.seats){
  const lamp=lamps.find(l=>l.player===seat.value),selected=seat.value===view.player;
  ctx.fillStyle='#14232ba3';ctx.beginPath();ctx.ellipse(seat.x,seat.y+17,30,9,0,0,2*Math.PI);ctx.fill();
  plate(ctx,seat,selected,false);
  tx(ctx,seat.value.toUpperCase(),seat.x,seat.y+4,selected?'#283b42':ink);
  ctx.fillStyle=chairColor[seat.value];ctx.fillRect(seat.x-8,seat.y+11,16,3);drawLamp(ctx,seat,lamp);
 }
 const br=areaTop-2;ctx.fillStyle='#1f3643';ctx.fillRect(0,br,w,areaBottom-br+8);
 tx(ctx,'接缝弓路 / '+(view.take==='fixed'?'固定总谱':view.take==='b'?'B':'A'),left,areaTop+10,quiet,'left',11);
 const seam=project(study.seamTick),max=study.totalTicks;
 for(const t of [0,study.seamTick,max]){
  const x=project(t);line(ctx,x,areaTop+18,x,areaBottom,t===study.seamTick?'#ecc68e':'#627b84',t===study.seamTick?2:1);
  tx(ctx,t===study.seamTick?'归齐 · t'+t:'t'+t,x,areaBottom+16,t===study.seamTick?'#ffdc9d':quiet,t===max?'right':t===0?'left':'center',10);
 }
 if(Number.isInteger(view.cueTick)){
  const cx=project(view.cueTick);ctx.save();ctx.setLineDash([3,4]);line(ctx,cx,areaTop+20,cx,areaBottom,'#9de4d8',2);ctx.restore();
  const cy=areaTop+20;polygon(ctx,[[cx,cy],[cx+4,cy+5],[cx,cy+10],[cx-4,cy+5]],'#9de4d8');
 }
 for(const [i,id] of chairs.entries()){
  const y=trackYs[i],color=chairColor[id],selected=id===view.player,lamp=lamps.find(l=>l.player===id);
  if(selected){ctx.fillStyle='#5071795c';ctx.fillRect(2,y-8,w-4,16);}
  tx(ctx,id.toUpperCase(),left-4,y+4,color,'right',10,selected?800:650);
  line(ctx,left,y,right,y,'#7c9497',1);
  for(const e of events.filter(e=>e.player===id)){
   const [from,to]=targetTime(e,study);
   if(!Number.isFinite(from)||!Number.isFinite(to)||from<0||from>=to)continue;
   const x=project(from),end=project(to),active=lamp?.active&&lamp.eventId===e.id;
   const isLow=e.part==='low',laneY=y+(to<=study.seamTick||from<study.seamTick?(isLow?3:-3):0);
   line(ctx,x,laneY,end,laneY,active?'#fff0b4':color,active?7:4);
   ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,laneY,3.3,0,Math.PI*2);ctx.fill();
   if(active&&lamp.attack){ctx.beginPath();ctx.arc(x,laneY,6,0,2*Math.PI);ctx.strokeStyle='#ffeabc';ctx.lineWidth=1;ctx.stroke();}
   if(from<study.seamTick&&to>study.seamTick){
    const kink=y-laneY;ctx.strokeStyle=active?'#fff0b4':color;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(seam-7,laneY-5);ctx.quadraticCurveTo(seam,laneY-11+kink,seam+7,laneY-5);ctx.stroke();
   }
  }
 }
 if(Number.isFinite(view.playMs)){const x=project(Math.max(0,Math.min(max,view.playMs/study.tickMs)));line(ctx,x,areaTop+21,x,areaBottom,'#fff1bf',1.5);}
 tx(ctx,scene.rail==='cue'?'准备提示 · 不发声':'起音时点 · 预选不写入',w/2,h-9,quiet,'center',11);
 const value=scene.rail==='cue'?view.selectedCue:view.selectedTick;
 if(Number.isInteger(value)){
  // Relate the enlarged hit bank to its true (unmagnified) score clock.
  const tickX=project(value),button=scene.slots.find(t=>t.value===value);
  if(button){
   ctx.save();ctx.setLineDash([2,3]);line(ctx,tickX,areaBottom-7,tickX,areaBottom+3,'#fff2bc');
   line(ctx,tickX,areaBottom+3,button.x,button.top-3,'#dacc94');ctx.restore();
   polygon(ctx,[[tickX,areaBottom-9],[tickX+3,areaBottom-5],[tickX-3,areaBottom-5]],'#fff0ac');
  }
 }
 for(const t of scene.slots){const selected=Number(value)===t.value&&value!==null;plate(ctx,t,selected,false);tx(ctx,'t'+t.value,t.x,t.y+4,selected?'#263846':ink);}
 return scene;
}
