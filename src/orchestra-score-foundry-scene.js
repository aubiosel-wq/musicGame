// Read-only stage: projected chairs, four-bar desk, and source time.
const FAMILIES=Object.freeze([
  {id:'brass',label:'铜管',ink:'#f6c88b',face:'#a66641',side:'left',back:true},
  {id:'percussion',label:'打击乐',ink:'#e4ceef',face:'#72708d',side:'right',back:true},
  {id:'strings',label:'弦乐',ink:'#f4c1b8',face:'#975b61',side:'left',back:false},
  {id:'woodwinds',label:'木管',ink:'#b9ebdb',face:'#477e78',side:'right',back:false},
]);
const F=new Map(FAMILIES.map(x=>[x.id,x]));
const SCORE_ORDER=['woodwinds','brass','percussion','strings'];
const MIDS=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const lerp=(a,b,p)=>a+(b-a)*p;
const valid=Number.isFinite;
const mid=t=>[t.x+t.w/2,t.y+t.h/2];
const halfOpen=(a,b,t)=>valid(a)&&valid(b)&&a<=t&&t<b;
const tickLabel=['A','B','C','D'];
const stableArchitecture=new WeakMap();
const pool=study=>Array.isArray(study?.roster)?study.roster:[];

function buttonTargets(w,list,y,{gap=7,inset=9,height=44,limit=144,kind}){
  if(!list.length)return [];
  const n=list.length,width=Math.min(limit,(w-inset*2-gap*(n-1))/n);
  if(width<44)return [];
  const start=(w-width*n-gap*(n-1))/2;
  return list.map((item,i)=>({kind,value:item.value,label:item.label,accent:item.accent,x:start+i*(width+gap),y,w:width,h:height}));
}
function worldProject(w,x,z,y=0){
  const s=Math.min(w/9.6,77)*8.2/(z+8.2);
  return [w/2+x*s,245-z*28-y*s];
}
function fieldRows(study,score,part,family){
  const raw=Array.isArray(score?.parts)?score.parts:[];
  const byId=new Map(raw.map(x=>[x.id,x]));
  if(part){
    const seat=pool(study).find(x=>x.id===part);
    if(seat){
      const found=byId.get(seat.id);
      return [{id:seat.id,label:seat.id,ink:F.get(seat.family)?.ink??'#f5e2bb',seat,events:found?.events??[],cues:found?.cues??[]}];
    }
  }
  if(F.has(family))return pool(study).filter(x=>x.family===family).map(seat=>{
    const found=byId.get(seat.id);
    return {id:seat.id,label:seat.id,ink:F.get(seat.family).ink,seat,events:found?.events??[],cues:found?.cues??[]};
  });
  return SCORE_ORDER.map(id=>({id,label:F.get(id).label,ink:F.get(id).ink,
    events:raw.filter(p=>p.family===id).flatMap(p=>p.events??[]),cues:raw.filter(p=>p.family===id).flatMap(p=>p.cues??[])}));
}
export function projectOrchestraScoreFoundry(w,h,study,view={}){
  const targets=[],seats=pool(study);
  const part=seats.find(p=>p.id===view.part)??null;
  const family=part?.family??(F.has(view.family)?view.family:null);
  const segment=Number.isInteger(view.segment)?clamp(view.segment,0,3):0;
  const barTicks=valid(study?.barTicks)&&study.barTicks>0?study.barTicks:8;
  const partChairs=family?seats.filter(p=>p.family===family):[];
  const chairs=FAMILIES.flatMap(f=>{
    const roster=seats.filter(s=>s.family===f.id),x0=f.side==='left'?-4.54:.95;
    const z=f.back?4.03:.72,y=f.back?.40:.10;
    return roster.map((s,i)=>{
      const n=Math.min(roster.length,4),col=i%4,row=Math.floor(i/4);
      return {seat:s,point:worldProject(w,x0+(n===1?1.4:col*3.55/(n-1)),z+row*.81+.085*Math.sin(col*.9),y+.13)};
    });
  });
  const overviewY=351,deskTop=407,deskBottom=Math.max(deskTop+70,h-32);
  const x0=part?43:47,x1=Math.max(x0+5,w-14),start=segment*4*barTicks,end=start+4*barTicks;
  if(valid(w)&&valid(h)&&w>=222&&h>=540){
    for(const back of [true,false]){
      const list=FAMILIES.filter(f=>f.back===back).map(f=>({value:f.id,label:f.label,accent:f.ink}));
      const pair=buttonTargets(w,list,back?35:139,{kind:'family',gap:13,inset:18,limit:106});
      targets.push(...pair.map((t,i)=>({...t,x:w*(i?.745:.255)-t.w/2})));
    }
    const rows=w>=550?8:4;
    for(let i=0;i<partChairs.length;i+=rows){
      const group=partChairs.slice(i,i+rows).map(s=>({value:s.id,label:s.id,accent:F.get(s.family).ink}));
      targets.push(...buttonTargets(w,group,246+(i/rows)*49,{kind:'part',limit:77}));
    }
    targets.push(...buttonTargets(w,tickLabel.map((s,i)=>({value:i,label:s,accent:'#f6d5a0'})),overviewY,{kind:'segment',limit:240,height:44}));
  }
  const rows=fieldRows(study,view.score,part?.id,family);
  return {width:w,height:h,segment,barTicks,startTick:start,endTick:end,family,part:part?.id??null,chairs,targets,rows,overviewY,
    desk:{x0,x1,top:deskTop+33,bottom:deskBottom}};
}
export function hitOrchestraScoreFoundry(shape,x,y){
  if(!valid(x)||!valid(y))return null;
  return shape?.targets?.find(t=>t.x<=x&&x<t.x+t.w&&t.y<=y&&y<t.y+t.h)??null;
}
function box(c,x,y,w,h,r,fill,stroke=null){
  if(w<=0||h<=0)return;
  const q=Math.min(r,w*.49,h*.49);
  c.beginPath();c.moveTo(x+q,y);c.lineTo(x+w-q,y);c.quadraticCurveTo(x+w,y,x+w,y+q);
  c.lineTo(x+w,y+h-q);c.quadraticCurveTo(x+w,y+h,x+w-q,y+h);
  c.lineTo(x+q,y+h);c.quadraticCurveTo(x,y+h,x,y+h-q);
  c.lineTo(x,y+q);c.quadraticCurveTo(x,y,x+q,y);c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function path(c,points,fill,stroke=null,lineWidth=1){
  c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
  if(fill){c.closePath();c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=lineWidth;c.stroke();}
}
function txt(c,label,x,y,color='#f4e6d2',size=13,align='left',weight=690){
  c.font=weight+' '+size+'px system-ui, sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(label,x,y);
}
function orb(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();}
function ellipse(c,x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();}
function wash(c,x,y,r,near){const g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,near);g.addColorStop(1,'#27302d00');return g;}
function disc(c,p,r,fill,top){
  ellipse(c,p[0],p[1]+3,r,.34*r,'#151c22');ellipse(c,p[0],p[1],r,.33*r,fill);
  if(top)ellipse(c,p[0],p[1]-.8,r*.74,.19*r,top);
}

function architecture(c,w,h){
  const bg=c.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,'#252e3b');bg.addColorStop(.44,'#37444f');bg.addColorStop(1,'#222e3c');c.fillStyle=bg;c.fillRect(0,0,w,h);
  c.fillStyle=wash(c,w*.5,86,Math.min(320,w*.53),'#efd3ae2d');c.fillRect(0,0,w,251);
  const q=(x,z,y)=>worldProject(w,x,z,y);
  const world=(xz,fill,stroke=null,lw=1)=>path(c,xz.map(p=>q(...p)),fill,stroke,lw);
  // Rear pilasters, warm coves, and a tessellated floor below the tier faces.
  for(let i=0;i<13;i++){
    const u=i/12,x=u*w,bend=Math.abs(u-.5);
    path(c,[[x,0],[x-bend*12,82-bend*39]],null,i%3===0?'#957b6473':'#65594f71',i%3===0?3:1);
  }
  world([[-5.45,6.73],[5.45,6.73],[5.45,-.23],[-5.45,-.23]],'#554a4a','#8f7c6e');
  for(let i=0;i<19;i++){
    const z=-.20+i*.382;world([[-5.43,z],[5.43,z]],null,i%4===0?'#b89a7465':'#6e5e59',i%4===0?1.25:1);
  }
  world([[-.45,-.17],[-.40,6.70],[.40,6.70],[.45,-.17]],'#35464c','#a9967a');
  for(const f of FAMILIES){
    const left=f.side==='left',x=left?-5.22:.53,right=left?-.53:5.22,front=f.back?3.76:.42,back=f.back?6.39:3.21,y=f.back?.42:.13;
    world([[x,front,y-.13],[right,front,y-.13],[right,front,y],[x,front,y]],'#30343c','#87725d');
    world([[x,front,y],[right,front,y],[right-.20,back,y],[x+.20,back,y]],f.face,'#e2c49c',1.04);
    world([[x+.12,front+.16,y],[right-.12,front+.16,y]],null,'#eed9b5a1');
    world([[x+.13,front+.49,y],[right-.13,front+.49,y]],null,'#2a303f83');
    world([[x+.13,front+.93,y],[right-.13,front+.93,y]],null,'#2a303f83');
  }
  const podium=q(0,.44,.09),r=Math.min(w*.094,46);
  ellipse(c,podium[0],podium[1]+5,r,r*.255,'#1e2830');ellipse(c,podium[0],podium[1],r,r*.218,'#b88855');ellipse(c,podium[0],podium[1]-2,r*.86,r*.160,'#e4bc84');
  path(c,[[podium[0]-r*.6,podium[1]-9],[podium[0]+r*.56,podium[1]-9]],null,'#94704b');
}
function backdrop(c,w,h){
  const dpr=Math.min(1.5,Math.max(1,c.getTransform?.()?.a??1)), own=c.canvas;
  if(!own||typeof document==='undefined'||Math.ceil(w*dpr)*Math.ceil(h*dpr)>1100000){architecture(c,w,h);return;}
  let cached=stableArchitecture.get(own);
  if(cached?.w!==w||cached?.h!==h||cached?.dpr!==dpr){
    const canvas=document.createElement('canvas');canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);
    const ctx=canvas.getContext('2d');
    if(!ctx){architecture(c,w,h);return;}
    ctx.scale(dpr,dpr);architecture(ctx,w,h);cached={w,h,dpr,canvas};stableArchitecture.set(own,cached);
  }
  c.drawImage(cached.canvas,0,0,w*dpr,h*dpr,0,0,w,h);
}
function publicTime(study,tick){
  const tempos=study?.tempos??[];let ms=0;
  for(let i=0;i<tempos.length;i++){
    const t=tempos[i];if(tick<=t.tick)break;
    ms+=(Math.min(tick,tempos[i+1]?.tick??tick)-t.tick)*30000/t.bpm;
  }
  return ms;
}
function actualTick(study,play){
  const p=play?.plan,e=play?.elapsedMs;
  if(!p||!valid(e)||e<0||e>=p.durationMs||!valid(p.startTick)||!valid(p.endTick)||!Array.isArray(study.tempos)||!study.tempos.length)return null;
  const target=publicTime(study,p.startTick)+e;
  for(let i=study.tempos.length-1;i>=0;i--){
    const t=study.tempos[i],base=publicTime(study,t.tick);
    if(target>=base)return clamp(t.tick+(target-base)*t.bpm/30000,p.startTick,p.endTick);
  }
  return null;
}
function liveSeats(play){
  if(!play?.plan||play.visual||!valid(play.elapsedMs)||play.elapsedMs<0||play.elapsedMs>=play.plan.durationMs||!Array.isArray(play.plan.events))return new Set();
  return new Set(play.plan.events.filter(e=>e.kind!=='cue'&&e.silent!==true&&halfOpen(e.atMs,e.atMs+e.durationMs,play.elapsedMs)).map(e=>e.partId));
}
function glyph(c,chair,hot,focused){
  const {seat,point:[x,y]}=chair,accent=F.get(seat.family).ink,r=seat.family==='percussion'?6.8:5.4;
  if(hot){c.fillStyle=wash(c,x,y-8,r*3,accent+'9a');c.fillRect(x-r*3,y-8-r*3,r*6,r*6);}
  if(focused)disc(c,[x,y+4],r+4,accent,null);
  disc(c,[x,y+2],r+1,'#27303a','#8d7161');box(c,x-r*.76,y-7.5,r*1.52,10,1.5,'#35445a','#d1bea279');
  if(seat.family==='percussion')ellipse(c,x,y-4,r*.98,r*.45,hot?accent:'#eedbc5');
  else if(seat.family==='strings')path(c,[[x-2,y-9],[x+4,y-4],[x+1,y]],null,hot?accent:'#eebdaf',1.55);
  else if(seat.family==='brass')path(c,[[x-3,y-5],[x+1,y-5],[x+4,y-7],[x+4,y-3],[x+1,y-5]],null,hot?accent:'#eacc9b',1.4);
  else path(c,[[x-3,y-3],[x+3,y-8]],null,hot?accent:'#cdede4',1.6);
  if(hot)orb(c,x,y-10,1.8,'#fff1ce');
}
function labelPitch(e,written){
  if(e.kind==='unpitched')return '无定音';
  if(written&&e.written?.step)return e.written.step+(e.written.alter===1?'♯':e.written.alter===-1?'♭':'')+e.written.octave;
  const m=written?e.written?.midi:e.concertMidi;
  return Number.isInteger(m)?MIDS[((m%12)+12)%12]+(Math.floor(m/12)-1):'';
}
function eventPitch(e,written){return written?e.written?.midi:e.concertMidi;}

function timeline(c,w,h,s,study,view){
  const d=s.desk,written=view.pitch==='written',rows=s.rows;
  const bar=s.barTicks,from=s.startTick,to=s.endTick,gx=t=>lerp(d.x0,d.x1,(t-from)/(to-from));
  const count=rows.length||1,rowH=(d.bottom-d.top)/count;
  let current=actualTick(study,view.play);
  if(view.reducedMotion&&current!==null)current=Math.floor(current/(study.ticksPerQuarter||2))*(study.ticksPerQuarter||2);
  box(c,7,401,w-14,h-411,9,'#213341','#af9d7f');
  const header=s.part?s.part+' · '+(written?'书写音':'实音'):s.family?(F.get(s.family).label+' · 编号谱表'):'四家族 · 事件总览';
  txt(c,header,16,416,'#ffe6be',12);
  const tempo=Array.isArray(study?.tempos)?[...study.tempos].reverse().find(t=>t.tick<=from)?.bpm:null;
  if(tempo)txt(c,'♩ '+tempo,w-17,416,'#f2ddc1',11,'right');
  for(let i=0;i<4;i++){
    const left=gx(from+i*bar),right=gx(from+(i+1)*bar);
    txt(c,'m'+(from/bar+i+1),left+(right-left)*.5,d.top-9,'#e6d6bd',10,'center');
  }
  for(let i=0;i<count;i++){c.fillStyle=i%2===0?'#2d4050':'#314756';c.fillRect(8,d.top+i*rowH,w-16,rowH);}
  for(let i=0;i<=4;i++){
    const x=gx(from+i*bar);path(c,[[x,d.top],[x,d.bottom]],null,'#bcae8c',i===0||i===4?1.1:.78);
  }
  for(let i=0;i<4;i++){
    const x=gx(from+i*bar+bar*.5);path(c,[[x,d.top],[x,d.bottom]],null,'#78898c',.65);
  }
  for(const [i,row] of rows.entries()){
    const y=d.top+i*rowH,bottom=y+rowH;
    txt(c,row.label,14,y+rowH*.5,row.ink,count>=7?9.5:11);
    path(c,[[8,bottom],[w-8,bottom]],null,'#72858a',.65);
    const visible=row.events.filter(e=>e.startTick<to&&from<e.endTick),cues=row.cues.filter(e=>e.startTick<to&&from<e.endTick);
    const one=!!s.part,vals=[...visible,...cues].map(e=>eventPitch(e,written)).filter(valid);
    const lo=vals.length?Math.min(...vals)-2:0,hi=vals.length?Math.max(...vals)+2:1;
    const yy=e=>{
      const p=eventPitch(e,written);
      if(one&&valid(p))return lerp(bottom-10,y+11,(p-lo)/(hi-lo));
      if(one)return y+rowH*.53;
      if(e.role==='lead')return y+rowH*.22;
      if(e.role==='support')return y+rowH*.45;
      return y+rowH*.73;
    };
    for(const e of visible){
      const a=gx(clamp(e.startTick,from,to)),b=gx(clamp(e.endTick,from,to)),line=yy(e);
      const th=one?4.8:clamp(rowH*.15,1.7,3.4),inherited=e.role==='frame'||e.role==='root';
      if(e.kind==='unpitched'){
        path(c,[[a,line],[a+3,line-3],[a+6,line],[a+3,line+3]],row.ink);
        path(c,[[Math.min(a+7,b),line],[b,line]],null,row.ink,1.8);
      }else{
        box(c,a,line-th/2,Math.max(.8,b-a),th,1.2,row.ink+(inherited?'92':''));
        if(e.startTick>=from)orb(c,a+Math.min(2,(b-a)*.3),line,Math.min(th*.66,(b-a)*.35),'#fcf0da');
        if(e.endTick>to)path(c,[[b-5,line-2.6],[b,line],[b-5,line+2.6]],null,'#fff0d8',1);
      }
      if(one&&b-a>=36){const name=labelPitch(e,written);if(name)txt(c,name,(a+b)*.5,line-9,row.ink,9.5,'center');}
    }
    for(const e of cues){
      const a=gx(clamp(e.startTick,from,to)),b=gx(clamp(e.endTick,from,to)),line=one?yy(e):y+rowH*.25;
      box(c,a,line-4,Math.max(2,b-a),8,1.5,null,'#fff3d2');
      if(one&&b-a>=30)txt(c,'提示 · '+labelPitch(e,written),(a+b)*.5,line-10,'#fff3d2',9.5,'center');
    }
  }
  if(current!==null&&from<=current&&current<to){
    const x=gx(current);path(c,[[x,d.top-1],[x,d.bottom]],null,'#fff1c6',1.7);
  }
  txt(c,w>=440?'实线：谱面事件（含固定骨架）  /  空框：静默提示，不发声':'实线：谱面事件  /  空框：静默提示',14,h-19,'#ecdac1',10);
}
export function drawOrchestraScoreFoundry(c,w,h,study,view={}){
  const s=view.projection??projectOrchestraScoreFoundry(w,h,study,view);
  if(!c||!study||!valid(w)||!valid(h)||w<222||h<540)return s;
  c.save();backdrop(c,w,h);
  const active=liveSeats(view.play);
  for(const ch of s.chairs)glyph(c,ch,active.has(ch.seat.id),s.part===ch.seat.id);
  txt(c,'潮塔 / 排演席',12,20,'#ffe6be',12);
  txt(c,'23 个编号席位',w-12,20,'#f1dbc1',11,'right');
  for(const t of s.targets.filter(t=>t.kind==='family')){
    const selected=s.family===t.value,[cx,cy]=mid(t);
    box(c,t.x,t.y+2,t.w,t.h,6,'#1b2734a0');box(c,t.x,t.y,t.w,t.h,6,selected?t.accent:'#2a3948ed',t.accent);
    txt(c,t.label,cx,cy-3,selected?'#25343e':t.accent,13,'center',780);
    txt(c,pool(study).filter(q=>q.family===t.value).length+' 席',cx,cy+11,selected?'#364651':'#fbebd5',9.5,'center',640);
  }
  if(!s.family){
    box(c,10,249,w-20,67,7,'#2a3a47','#857c70');
    txt(c,'先选一个家族，再查看编号席位。',w*.5,272,'#f7e4cc',12,'center');
    txt(c,'只查看，不改变写谱与试排。',w*.5,293,'#dfcebb',11,'center');
  }
  for(const t of s.targets.filter(t=>t.kind==='part')){
    const selected=s.part===t.value,[cx,cy]=mid(t),ink=t.accent;
    box(c,t.x,t.y,t.w,t.h,6,selected?ink:'#324455',ink);txt(c,t.label,cx,cy,selected?'#243744':ink,12,'center',770);
  }
  const current=actualTick(study,view.play);
  for(const t of s.targets.filter(t=>t.kind==='segment')){
    const i=t.value,selected=s.segment===i,[cx,cy]=mid(t),playing=current!==null&&Math.floor(current/(4*s.barTicks))===i;
    box(c,t.x,t.y,t.w,t.h,5,selected?'#e9c58e':'#324351',playing?'#fff1c4':'#d4ba94');
    txt(c,t.label,cx,cy-5,selected?'#233646':'#ffe5b7',14,'center',800);
    txt(c,(i*4+1)+'–'+(i*4+4),cx,cy+10,selected?'#374655':'#e5d8c7',9.7,'center',680);
    if(playing)orb(c,t.x+t.w-6,t.y+6,2,'#fcf1d8');
  }
  timeline(c,w,h,s,study,view);c.restore();return s;
}
