// Two public bar banks, selected position, and only the learner's own cards.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const atNote=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const note=m=>atNote[((m%12)+12)%12]+(Math.floor(m/12)-1);
const colors={attack:'#f2c891',carry:'#c6e6d4',rest:'#d0d4ee',unwritten:'#d5c6b4'};
const backdropCache=new WeakMap();
function bank(w,values,top,kind,limit=102){
  const n=values.length,gap=6;
  if(!n)return [];
  const width=Math.min(limit,(w-16-gap*(n-1))/n);
  if(width<44)return [];
  const first=(w-width*n-gap*(n-1))/2;
  return values.map((value,i)=>{
    const left=first+i*(width+gap);
    return {kind,value,left,right:left+width,top,bottom:top+44,x:left+width/2,y:top+22,w:width,h:44};
  });
}
export function projectRoteToNoteClassroom(w,h,study,view={}){
  if(!Number.isFinite(w)||!Number.isFinite(h)||!study)return null;
  const targets=[],tiles=Array.isArray(view.draft?.tiles)?view.draft.tiles:[],cols=w>=16+study.barTicks*44+(study.barTicks-1)*6?study.barTicks:study.barTicks/2;
  const cards=Array.from({length:study.ticks},(_,i)=>tiles.find(t=>t.at<=i&&i<t.at+t.ticks)??null);
  if(w>=216&&h>=540){
    targets.push(...bank(w,study.pulseOptions,226,'pulse',116));
    for(let i=0;i<study.ticks;i+=cols){
      const row=Array.from({length:Math.min(cols,study.ticks-i)},(_,j)=>i+j);
      const opticalGap=i>=study.barTicks?7:0;
      targets.push(...bank(w,row,311+Math.floor(i/cols)*49+opticalGap,'position'));
    }
  }
  return {w,h,targets,cards,cols,selectedAt:view.selectedAt??view.selectedTick??null,selectedPulse:view.selectedPulse??null};
}
export function hitRoteToNoteClassroom(shape,x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  return shape?.targets?.find(t=>t.left<=x&&x<t.right&&t.top<=y&&y<t.bottom)??null;
}
function line(c,pts,color,lw=1){
  c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);
  c.strokeStyle=color;c.lineWidth=lw;c.stroke();
}
function surface(c,pts,fill,edge=null){
  c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.closePath();
  c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function box(c,x,y,w,h,r,fill,edge=null){
  const s=Math.min(r,w/2,h/2);
  c.beginPath();c.moveTo(x+s,y);c.lineTo(x+w-s,y);c.quadraticCurveTo(x+w,y,x+w,y+s);
  c.lineTo(x+w,y+h-s);c.quadraticCurveTo(x+w,y+h,x+w-s,y+h);
  c.lineTo(x+s,y+h);c.quadraticCurveTo(x,y+h,x,y+h-s);
  c.lineTo(x,y+s);c.quadraticCurveTo(x,y,x+s,y);c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function label(c,s,x,y,ink='#f8e4cc',size=12,align='left',weight=680){
  c.font=weight+' '+size+'px system-ui, sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=ink;c.fillText(s,x,y);
}
function lamp(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#24313c00');return g;
}
function orb(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();}
function projectWorld(w,x,y,z){
  const f=Math.min(w*.069,60)*10/(10+z);
  return [w/2+x*f,196-z*24-y*f];
}
function architecture(c,w,h,id){
  const b=c.createLinearGradient(0,0,0,h),warm=id==='guide';
  b.addColorStop(0,warm?'#332e3c':'#293643');b.addColorStop(.48,warm?'#4b424a':'#354953');b.addColorStop(1,'#233540');c.fillStyle=b;c.fillRect(0,0,w,h);
  c.fillStyle=lamp(c,w*.49,83,Math.min(w*.43,250),warm?'#f2bd774f':'#a8dae247');c.fillRect(0,0,w,195);
  const p=(x,y,z)=>projectWorld(w,x,y,z),world=(pts,f,e)=>surface(c,pts.map(q=>p(...q)),f,e);
  for(let j=0;j<11;j++){
    const x=w*j/10;
    line(c,[[x,0],[x+(w/2-x)*.23,87]],j%2?'#b49b796b':'#6d6667',j%2?1:2);
  }
  world([[-6,0,6],[6,0,6],[6,0,-.26],[-6,0,-.26]],warm?'#735648':'#536465','#ada48b');
  for(let j=0;j<13;j++){
    const z=-.24+j*.50;
    line(c,[p(-6,0,z),p(6,0,z)],j%3?'#282c3b70':'#b5a389',j%3?1:1.35);
  }
  world([[-.36,0,6],[.36,0,6],[.43,0,-.26],[-.43,0,-.26]],'#293f4e','#bdab89');
  // Two work surfaces at different fore/aft positions.
  for(const [x,z,front,top] of [[-2.4,3.4,'#795449','#c29066'],[2.4,1.6,'#395464','#6f8f91']]){
    for(const side of [-1,1])world([[x+side*1.2,0,z-.58],[x+side*1.2+.15,0,z-.58],[x+side*1.2+.15,.83,z-.58],[x+side*1.2,.83,z-.58]],'#303642','#ad9d85');
    world([[x-1.6,.83,z-.64],[x+1.6,.83,z-.64],[x+1.6,.70,z-.64],[x-1.6,.70,z-.64]],front,'#d4b28b');
    world([[x-1.6,.83,z-.64],[x+1.6,.83,z-.64],[x+1.5,.83,z+.57],[x-1.5,.83,z+.57]],top,'#d4b28b');
  }
  // A closed listening folio has no answer marks.
  world([[-3.28,.87,3.28],[-1.61,.87,3.28],[-1.72,1.22,3.86],[-3.18,1.22,3.86]],'#665063','#e8caa7');
  line(c,[p(-2.43,.87,3.28),p(-2.44,1.22,3.86)],'#edd8ac',1.2);
  world([[1.38,.88,1.24],[3.42,.88,1.24],[3.15,.88,1.87],[1.59,.88,1.87]],'#e2ccab','#f8e3bf');
  line(c,[p(2.35,.88,1.24),p(2.37,.88,1.87)],'#736756',1.15);
  const [lx,ly]=p(-2.34,1.9,3.65),[rx,ry]=p(2.38,1.9,2.02);
  box(c,lx-35,ly-11,70,22,5,'#2b3445','#ebb981');label(c,'听辨席',lx,ly+1,'#ffe0b0',11,'center');
  box(c,rx-35,ry-11,70,22,5,'#283d48','#b5dcd3');label(c,'读谱桌',rx,ry+1,'#dcf6e8',11,'center');
  box(c,8,282,w-16,h-292,8,'#2a3c4b','#a9987c');
  line(c,[[13,285],[w-13,285]],'#ecd1a0',1.1);
}
function backdrop(c,w,h,id){
  const dpr=Math.min(1.4,Math.max(1,c.getTransform?.()?.a??1)),own=c.canvas;
  if(!own||typeof document==='undefined'||Math.ceil(w*dpr)*Math.ceil(h*dpr)>1000000){architecture(c,w,h,id);return;}
  let cache=backdropCache.get(own);
  if(cache?.w!==w||cache?.h!==h||cache?.id!==id||cache?.dpr!==dpr){
    const a=document.createElement('canvas');a.width=Math.ceil(w*dpr);a.height=Math.ceil(h*dpr);
    const g=a.getContext('2d');if(!g){architecture(c,w,h,id);return;}
    g.scale(dpr,dpr);architecture(g,w,h,id);cache={canvas:a,w,h,id,dpr};backdropCache.set(own,cache);
  }
  c.drawImage(cache.canvas,0,0,w*dpr,h*dpr,0,0,w,h);
}

function currentOwn(study,play){
  if(!play||!['readback','pulse'].includes(play.scope)||play.plan?.scope!==play.scope||play.plan?.id!==study.id||
     !Number.isFinite(play.elapsedMs)||!Number.isFinite(play.plan.countMs)||play.elapsedMs<play.plan.countMs)return null;
  const at=(play.elapsedMs-play.plan.countMs)/study.tickMs,index=Math.floor(at);
  if(!Number.isFinite(at)||index<0||index>=study.ticks)return null;
  const role=play.scope==='readback'?'phrase':'pulse';
  const sounding=!play.visual&&Array.isArray(play.plan.events)&&play.plan.events.some(e=>
    e.role===role&&e.startMs<=play.elapsedMs&&play.elapsedMs<e.endMs);
  return {index,at,scope:play.scope,sounding};
}
function drawPulse(c,p,study,view,own){
  const d=view.draft,pulse=study.pulseOptions.includes(d?.pulse)?d.pulse:null;
  label(c,'我的拍距',15,194,'#ffe2b7',12);
  label(c,pulse===null?'未写':pulse+' 格一拍',p.w-15,194,'#ecdbc2',11,'right');
  const x=i=>16+(p.w-32)*i/study.ticks;
  box(c,16,204,p.w-32,12,3,'#263744','#a99278');
  for(let i=0;i<=study.ticks;i++){
    if(pulse!==null&&i<study.ticks&&i%pulse===0){
      const end=Math.min(i+pulse,study.ticks);
      box(c,x(i)+.4,205,Math.max(1,x(end)-x(i)-.8),10,2,'#806b56');orb(c,x(i)+3,210,1.55,'#ffe3b5');
    }
    const divider=i%study.barTicks===0;
    line(c,[[x(i),204],[x(i),216]],divider?'#f2d7ad':'#a18d7b',divider?1.45:.65);
  }
  if(own?.scope==='pulse'){
    const xx=x(view.reducedMotion?own.index:own.at);
    line(c,[[xx,202],[xx,217]],own.sounding?'#fff5cb':'#dfeddd',1.8);
  }
  for(const t of p.targets.filter(t=>t.kind==='pulse')){
    const picked=p.selectedPulse===t.value,isWritten=t.value===pulse;
    box(c,t.left,t.top,t.w,t.h,6,picked?'#f0d3a4':'#354857',isWritten?'#ffe1af':'#a99b87');
    label(c,t.value+' 格',t.x,t.y-4,picked?'#263745':'#ffe8c8',13,'center',775);
    if(isWritten||picked)label(c,isWritten?'已写':'预选',t.x,t.y+11,picked?'#364451':'#e8dcca',9.5,'center');
  }
}
function drawCards(c,p,study,own){
  label(c,'两小节 · 谱卡',15,297,'#ffe6c0',12);
  label(c,'只显示已写入',p.w-15,297,'#dacdbb',10.5,'right');
  for(const t of p.targets.filter(t=>t.kind==='position')){
    const card=p.cards[t.value],start=card?.at===t.value;
    const selected=p.selectedAt===t.value,live=own?.scope==='readback'&&t.value===own.index;
    const tone=card?colors[card.kind]:colors.unwritten;
    const fill=card?({attack:'#5d483f',carry:'#345752',rest:'#485069'})[card.kind]:'#293d4a';
    const bar=Math.floor(t.value/study.barTicks)+1,local=t.value%study.barTicks+1;
    box(c,t.left,t.top,t.w,t.h,5,selected?'#f0d4a8':fill,live?(own.sounding?'#fff5c5':'#edf2df'):(card?tone:'#87968f'));
    if(live)line(c,[[t.left+5,t.bottom-3],[t.right-5,t.bottom-3]],own.sounding?'#ffe09a':'#c5e0db',1.85);
    label(c,bar+'·'+local,t.x,t.top+11,selected?'#37424c':'#f1ddc1',9.4,'center');
    let text='未写';
    if(card)text=!start?'同一张卡':card.kind==='attack'?note(card.midi)+' 起':card.kind==='carry'?'延续':'休止';
    label(c,text,t.x,t.top+28,selected?'#213441':tone,10.5,'center',725);
  }
  label(c,'起＝新起音 / 延续≠再起 / 休止须写',p.w*.5,p.h-19,'#e6d7c5',10,'center');
}
export function drawRoteToNoteClassroom(c,p,study,view={}){
  if(!c||!p||!study||p.w<216||p.h<540)return p;
  c.save();backdrop(c,p.w,p.h,study.id);
  label(c,'听辨 / 写谱',12,17,'#ffdeb0',12);
  label(c,study.meter+' · 两小节',p.w-12,17,'#ecdbc0',11,'right');
  const own=currentOwn(study,view.play);
  drawPulse(c,p,study,view,own);drawCards(c,p,study,own);c.restore();
  return p;
}
