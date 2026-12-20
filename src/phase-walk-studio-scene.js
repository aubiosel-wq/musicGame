// A perspective rehearsal desk over two material loop transports.
// Only the native controller and the signed audition plan supply writes and clock information.
const PI = Math.PI;
const TAU = PI * 2;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const mod = (n, m) => ((n % m) + m) % m;
const pitches = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const brass = { rim:'#b8894d', light:'#f3ce8b', dark:'#513627', lift:'#f6dfae', dim:'#2e2625', ink:'#231d22' };
const teal = { rim:'#609c9b', light:'#aee1ce', dark:'#2c5053', lift:'#d0eee1', dim:'#20363b', ink:'#1c3232' };

const fill = (c, color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
function poly(c, points, color, edge, width = 1) {
  c.beginPath();
  points.forEach(([x,y],i)=>i ? c.lineTo(x,y) : c.moveTo(x,y));
  c.closePath();
  if (color) { c.fillStyle = color; c.fill(); }
  if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(); }
}
function line(c, points, color, width = 1, dash = []) {
  c.beginPath(); c.setLineDash(dash);
  points.forEach(([x,y],i)=>i ? c.lineTo(x,y) : c.moveTo(x,y));
  c.strokeStyle=color; c.lineWidth=width; c.stroke();
  if(dash.length)c.setLineDash([]);
}
function ellipse(c,x,y,rx,ry,color,stroke,width=1) {
  c.beginPath(); c.ellipse(x,y,rx,ry,0,0,TAU);
  if(color){c.fillStyle=color;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function text(c,label,x,y,color='#f6ead9',size=13,weight=650,align='center') {
  c.fillStyle=color;c.font=weight+' '+size+'px system-ui,Sans-Serif';c.textAlign=align;c.textBaseline='middle';c.fillText(label,x,y);
}
function gradient(c,x1,y1,x2,y2,stops) {
  const g=c.createLinearGradient(x1,y1,x2,y2);
  stops.forEach(([at,col])=>g.addColorStop(at,col));
  return g;
}
function glow(c,x,y,r,color) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,'#ffffff00');
  fill(c,g,x-r,y-r,2*r,2*r);
}

export function projectPhaseWalkStudio(w,h,study,view={}) {
  if (!(Number.isFinite(w)&&Number.isFinite(h)&&w>0&&h>0)) return null;
  const tight=w<510, center=w/2, boardY=h-128;
  const rx=tight?Math.min(104,w*.251):Math.min(144,w*.207);
  const ry=rx*(tight?.46:.49);
  const rearY=tight?Math.max(105,h*.235):Math.max(124,h*.34);
  const frontY=tight?Math.max(218,h*.495):Math.max(159,h*.419);
  const wheels=[
    {voice:'reference',x:w*(tight?.371:.278),y:rearY,rx,ry},
    {voice:'moving',x:w*(tight?.628:.710),y:frontY,rx,ry},
  ];
  const deckInset=8, gap=5, tileWidth=Math.min(95,(w-2*deckInset-3*gap)/4);
  const tiles=tileWidth>=44 ? Array.from({length:4},(_,i)=>{
    const left=center-(4*tileWidth+3*gap)/2+i*(tileWidth+gap),top=h-85;
    return {kind:'checkpoint',value:i,x:left+tileWidth/2,y:top+25,w:tileWidth,h:50,left,right:left+tileWidth,top,bottom:top+50};
  }):[];
  return {w,h,tight,center,boardY,wheels,targets:tiles};
}

export function hitPhaseWalkStudio(p,x,y) {
  if(!p||!Number.isFinite(x)||!Number.isFinite(y))return null;
  return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)||null;
}

function gallery(c,p) {
  const {w,h,center:x,boardY:b,tight}=p;
  fill(c,gradient(c,0,0,w,h,[[0,'#1c262b'],[.39,'#45514d'],[.76,'#29333b'],[1,'#1e292e']]),0,0,w,h);
  // Warm soffit lamps and three receding architecture planes.
  const vanY=h*.17;
  for(const dir of [-1,1]){
    const edge=dir===-1?0:w;
    poly(c,[[edge,0],[x+dir*w*.19,0],[x+dir*w*.27,vanY+.06*h],[edge,b+11]],dir<0?'#292c31':'#283136','#84948844');
    for(let i=0;i<5;i++){
      const a=i/5;
      const near=x+dir*w*(.12+.38*a), far=x+dir*w*(.08+.235*a);
      line(c,[[near,0],[far,h*.215],[edge,b-(1-a)*h*.19]],i%2?'#b6ad8d38':'#798b8469',i===4?2.2:1);
    }
  }
  poly(c,[[x-w*.161,0],[x+w*.161,0],[x+w*.28,46],[x-w*.28,46]],'#202c3288','#7f89896e');
  fill(c,gradient(c,0,26,w,26,[[0,'#ffdd9800'],[.4,'#eecb74aa'],[.6,'#acd5bfaa'],[1,'#afd6bd00']]),0,35,w,2);
  glow(c,w*.31,74,Math.min(w*.35,173),'#c7a16b4a');
  glow(c,w*.70,h*.30,Math.min(w*.31,190),'#9edcd040');
  for (const d of [-1,1]) {
    poly(c,[[x+30*d,43],[x+34*d,43],[x+d*w*.48,b+17],[x+d*w*.43,b+17]],d<0?'#d4b27318':'#aad6c818');
  }
  const upper=b-(tight?41:33);
  poly(c,[[w*.13,upper],[w*.87,upper],[w-4,b+16],[4,b+16]],'#374547','#84968d');
  for(let i=0;i<=10;i++)line(c,[[w*(.13+.074*i),upper],[4+(w-8)*i/10,b+16]],'#8ba39652');
  line(c,[[w*.08,b-16],[w*.92,b-16]],'#96a09977');
  poly(c,[[5,b+8],[w-5,b+8],[w-2,h-12],[2,h-12]],'#252f36','#68757a');
  poly(c,[[8,b+2],[w-8,b+2],[w-3,b+23],[3,b+23]],gradient(c,0,b,0,b+24,[[0,'#536562'],[.72,'#34424a'],[1,'#25313b']]),'#9aab9f');
  fill(c,'#20292c',5,h-12,w-10,12);
}

function clockFor(play,voice) {
  if (!play?.plan || !Number.isFinite(play.elapsedMs) ||
      !['reference','moving','both'].includes(play.scope) || (play.scope!==voice&&play.scope!=='both')) return null;
  const ms=play.elapsedMs;
  const cycle=play.plan.cycles?.[voice]?.find(c=>Number.isFinite(c.startMs)&&Number.isFinite(c.endMs)&&ms>=c.startMs&&ms<c.endMs);
  if (!cycle || cycle.endMs<=cycle.startMs) return null;
  const now = play.plan.events?.find(e=>e.voice===voice&&e.cycle===cycle.index&&
    Number.isFinite(e.atMs)&&Number.isFinite(e.endMs)&&ms>=e.atMs&&ms<e.endMs);
  return {fraction:clamp((ms-cycle.startMs)/(cycle.endMs-cycle.startMs),0,1), index:cycle.index, note:now?.index??null};
}
function pitchName(midi) {
  return Number.isInteger(midi)?pitches[mod(midi,12)]+(Math.floor(midi/12)-1):'休';
}
function roll(c,g,cell,clock,dimUntilPlanned,reduced) {
  const {x,y,rx,ry,voice}=g, warm=voice==='reference', mat=warm?brass:teal;
  const title=warm?'固定轨':'移动轨', count=cell.length, tau=TAU/count;
  const actual = !!clock, angle=(actual&&!reduced?clock.fraction:0)*TAU;
  const shadow=rx*.95;
  ellipse(c,x+2,y+ry*.68,shadow,ry*.75,'#11191b90');
  // The retaining axle and housing are stationary while the notched face can turn.
  poly(c,[[x-rx*.58,y+4],[x-rx*.50,y+ry+14],[x+rx*.49,y+ry+14],[x+rx*.61,y+1]],mat.dark,'#0e181ca2');
  ellipse(c,x,y+8,rx,ry,mat.dark,'#162325',2);
  ellipse(c,x,y,rx,ry,gradient(c,x-rx,y-ry,x+rx,y+ry,
    [[0,mat.light],[.20,mat.rim],[.45,mat.dark],[.68,mat.rim],[1,mat.light]]),'#18252a',2.2);
  ellipse(c,x,y,rx*.88,ry*.87,mat.dim,mat.light,1.2);
  ellipse(c,x,y,rx*.68,ry*.65,'#182226',mat.rim,1.2);
  for(let i=0;i<count*4;i++){
    const a=(i/(count*4))*TAU-PI/2-angle;
    line(c,[[x+Math.cos(a)*rx*.86,y+Math.sin(a)*ry*.86],[x+Math.cos(a)*rx*.97,y+Math.sin(a)*ry*.97]],
      i%4===0?mat.light:mat.rim,i%4===0?1.45:1);
  }
  for(let i=0;i<count;i++){
    const a=i*tau-PI/2-angle,z=Math.sin(a),nx=x+Math.cos(a)*rx*.70,ny=y+z*ry*.64;
    const lit=actual&&clock.note===i&&cell[i]!==null;
    // Two tracks always carry the same source cell, including etched rests;
    // an unrendered moving scope cannot activate a cell.
    const slabW=Math.max(22,Math.min(42,rx*.38)), slabH=Math.max(14,Math.min(18,rx*.25));
    const visibleInk=lit?mat.ink:(!dimUntilPlanned||actual)?mat.lift:'#c2cdcd';
    if(lit)glow(c,nx,ny,Math.min(32,rx*.52),warm?'#ffe1a9ba':'#b0ebd7bf');
    poly(c,[[nx-slabW*.47,ny-slabH*.52],[nx+slabW*.47,ny-slabH*.52],[nx+slabW*.51,ny+slabH*.48],[nx-slabW*.51,ny+slabH*.48]],
      lit?mat.lift:mat.dim,lit?mat.light:(!dimUntilPlanned||actual)?mat.rim:'#738f90',lit?2:1);
    text(c,pitchName(cell[i]),nx,ny,visibleInk,rx>95?11.2:9.3,725);
  }
  ellipse(c,x,y,rx*.315,ry*.418,'#232e31',mat.rim,1.25);
  text(c,title,x,y-1,mat.lift,rx>90?13:11,740);
  // This fixed head marks where each real clock's written subdivisions pass.
  const readY=y-ry-.5;
  poly(c,[[x-9,readY-13],[x+9,readY-13],[x+7,readY-4],[x,readY+4],[x-7,readY-4]],
    actual?mat.light:'#26343a',mat.light,1.1);
  if(actual)ellipse(c,x,readY-8,2.1,2.1,mat.ink);
}

function quarterLabel(units,unit) {
  if(!Number.isInteger(units))return '未写';
  if(units===0)return '对齐';
  const n=Math.abs(units),whole=Math.floor(n/unit),rest=n%unit;
  const short=unit===4?['','¼','½','¾'][rest]: (rest?rest+'/'+unit:'');
  return (units>0?'+':'−')+(whole||(!short?'0':''))+short+' 格';
}

function bench(c,p,study,view) {
  const {w,h,boardY:b,targets}=p;
  const keep=view.baselineDraft;
  const baseline=Array.isArray(keep?.phases)&&keep.phases.length===study.modulationCycles&&
    keep.phases.every(Number.isInteger)&&['lock','continue'].includes(keep.finish)?keep.phases:null;
  text(c,baseline?'虚线保留稿 · 实线当前稿':'相位边界 · 当前写法',w/2,b+(baseline?10:15),'#f5ddba',12,745);
  if(!targets.length)return;
  const first=targets[0],last=targets.at(-1);
  line(c,[[first.left-3,h-95],[last.right+3,h-95]],'#7ea7a2',1.1);
  for(const t of targets) {
    const {x,top,left,right,bottom,value}=t;
    const units=view.draft?.phases?.[value];
    const sel=view.selectedCheckpoint===value;
    const swing=Number.isInteger(units)?clamp(units/(study.unitsPerSubdivision||4),-2,2):null;
    if(baseline) {
      const xx=x+clamp(baseline[value]/(study.unitsPerSubdivision||4),-2,2)*6;
      line(c,[[x-12,h-105],[x+12,h-105]],'#d4c5e7',1,[3,2]);
      ellipse(c,xx,h-105,3.2,3.2,'#26333a','#e6d8fa',1.25);
    }
    // Each real draft marker is displaced along its own tiny lead rail.
    line(c,[[x-12,h-95],[x+12,h-95]],'#718681',1.6);
    if(swing!==null) {
      const xx=x+swing*6;
      ellipse(c,xx,h-95,3.5,3.5,swing>=0?'#bde1c9':'#f1d09e','#2b4047',1);
    } else ellipse(c,x,h-95,2.4,2.4,null,'#7b938a');
    poly(c,[[left+4,top+1],[right-4,top+1],[right,bottom-5],[right-4,bottom],[left+4,bottom],[left,bottom-5]],
      sel?'#ebd1a1':'#263a42',sel?'#fff2ce':'#748e8b',sel?2:1.25);
    text(c,'第 '+(value+1)+' 道',x,top+16,sel?'#232d30':'#f5ecdc',12,745);
    text(c,quarterLabel(units,study.unitsPerSubdivision||4),x,top+34,sel?'#26363a':'#c7e4da',11,720);
  }
  const tail=view.draft?.finish;
  text(c,tail==='lock'?'尾段：照原步长，偏移保持':tail==='continue'?'尾段：沿最近一次实际漂移继续':'尾段尚未写入',
    w/2,h-19,'#d7e4da',11,650);
}

export function drawPhaseWalkStudio(c,p,study,view={}) {
  if(!c||!p||!Array.isArray(study?.cell)||study.cell.length<2)return;
  const {w,h,tight}=p;
  gallery(c,p);
  text(c,'双轨循环 / '+study.cell.length+' 格',w/2,21,'#f1d7a7',12,770);
  const activeReference=clockFor(view.play,'reference');
  const activeMoving=clockFor(view.play,'moving');
  const noAuthoredPhase=!view.draft?.phases?.some(Number.isInteger);
  roll(c,p.wheels[0],study.cell,activeReference,false,!!view.reducedMotion);
  roll(c,p.wheels[1],study.cell,activeMoving,noAuthoredPhase,!!view.reducedMotion);
  const legendY=p.boardY-(tight?20:52);
  const chip=(label,x,color)=>{ellipse(c,x-27,legendY,3,3,color);text(c,label,x-20,legendY,color,11,730,'left');};
  chip('固定时钟',w*.289,'#f7d9a4');
  chip('写入时钟',w*.699,'#c2e9d8');
  bench(c,p,study,view);
}
