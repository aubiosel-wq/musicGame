// Original procedural conservatory scene. Reads the public study and the
// player's written row only; never a grade, reference route or reference audio.
const SEATS = Object.freeze([
  { id:'flute', name:'长笛席', x:-2.62 },
  { id:'principal', name:'单簧管首席', x:2.62 },
]);
const NOTE = ['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const bySeat = id => SEATS.find(s => s.id === id);
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const within = (n,a,b) => Number.isInteger(n)&&n>=a&&n<=b;
const ink = Object.freeze({
  pale:'#f5e7d2', soft:'#d7dcd1', brass:'#f0c794', mint:'#a6d9c5', lilac:'#d9cae8',
  dark:'#27383d', tile:'#32454e', grid:'#667a7b', border:'#ad9c84',
});
const key = (m) => within(m,0,127) ? NOTE[m%12]+(Math.floor(m/12)-1) : '–';
function box(value,x,y,w,h=44) {
  return {kind:'monitor',value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
}
export function projectClarinetSectionArticulation(w,h,study,view={}) {
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||study?.barTicks!==24)return null;
  const monitor=bySeat(view.monitor)?.id??'guides', bar=view.bar===1?1:0;
  const deck=Math.min(w-16,620), s=Math.min(deck,h*1.18,350), middle=w/2;
  const cx=monitor==='flute'?-.38:monitor==='principal'?.38:0;
  const P=(x,y,z)=>{
    const g=s/(z+6.9);return [middle+(x-cx)*g,Math.min(45,h*.14)+(1.74-y)*g];
  };
  const available=w>=216&&h>=326;
  const dock=Math.min(deck*.24,s*.262+4), bw=Math.min(140,(deck-44)/2);
  return {w,h,bar,monitor,available,P,targets:available?[
    box('flute',middle-dock,92,bw),box('principal',middle+dock,92,bw),
  ]:[],rail:{left:28,right:w-14,rows:[188,232,276]}};
}
export function hitClarinetSectionArticulation(shape,x,y) {
  if(!shape?.available||!Number.isFinite(x)||!Number.isFinite(y)||
    x<0||y<0||x>=shape.w||y>=shape.h)return null;
  return shape.targets.find(t=>t.left<=x&&x<t.right&&t.top<=y&&y<t.bottom)??null;
}
function edge(c,a,s,width=1) {
  c.beginPath();c.moveTo(...a[0]);for(const p of a.slice(1))c.lineTo(...p);
  c.lineWidth=width;c.strokeStyle=s;c.stroke();
}
function poly(c,a,fill,stroke) {
  c.beginPath();c.moveTo(...a[0]);for(const p of a.slice(1))c.lineTo(...p);c.closePath();
  c.fillStyle=fill;c.fill();
  if(stroke){c.lineWidth=1;c.strokeStyle=stroke;c.stroke();}
}
function rect(c,x,y,w,h,fill,stroke) {
  if(w<=0||h<=0)return;
  if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.strokeRect(x,y,w,h);}
}
function txt(c,t,x,y,fill=ink.pale,size=11,align='left',max=Infinity,weight=670) {
  c.font=weight+' '+size+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign=align;c.fillStyle=fill;
  if(Number.isFinite(max))c.fillText(t,x,y,max);else c.fillText(t,x,y);
}
function oval(c,x,y,rx,ry,fill) {
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();
}
function room(c,p) {
  const {P,w,h}=p,mid=w/2;
  const wash=c.createLinearGradient(0,0,0,h);
  wash.addColorStop(0,'#273a44');wash.addColorStop(.42,'#4e605d');wash.addColorStop(1,'#283943');
  rect(c,0,0,w,h,wash);
  const gleam=c.createRadialGradient(mid,36,0,mid,36,Math.min(255,w*.53));
  gleam.addColorStop(0,'#d4b58b45');gleam.addColorStop(1,'#273a4400');
  rect(c,0,0,w,166,gleam);
  const V=(q,f,e)=>poly(c,q.map(r=>P(...r)),f,e);
  V([[-4.3,0,5.8],[4.3,0,5.8],[4.3,2.27,5.8],[-4.3,2.27,5.8]],'#56645f','#a3957b');
  for(const x of [-4.0,-3.16,-2.32,-1.48,-.64,.20,1.04,1.88,2.72,3.56])
    edge(c,[P(x,.07,5.77),P(x,2.16,5.77)],'#bea78e68',.9);
  V([[-4.3,0,5.8],[4.3,0,5.8],[4.3,0,.1],[-4.3,0,.1]],'#695a4b','#b39a7a');
  for(let z=.35;z<5.7;z+=.61)edge(c,[P(-4.3,.013,z),P(4.3,.013,z)],'#c3a88575',.75);
  for(let x=-3.5;x<=3.51;x+=.70)edge(c,[P(x,.016,.1),P(x,.016,5.8)],'#2e3d4061',.85);
  V([[-.57,.026,4.5],[.57,.026,4.5],[.57,.026,.15],[-.57,.026,.15]],'#445251','#a79374');
  for(const {x} of SEATS) {
    const z=3.1,[sx,sy]=P(x,0,z);
    oval(c,sx,sy+1.5,Math.min(30,w*.102),4.5,'#283536ad');
    V([[x-.37,.46,z],[x+.50,.46,z],[x+.50,.46,z+.43],[x-.37,.46,z+.43]],'#9b7f61','#d6b292');
    for(const dx of [-.32,.43])edge(c,[P(x+dx,.46,z+.02),P(x+dx,0,z+.02)],'#d1a982',1.35);
    const u=x-.12;
    edge(c,[P(u,0,z-.30),P(u,.98,z-.30)],'#d2ba98',1.35);
    V([[u-.29,.84,z-.30],[u+.29,.84,z-.30],[u+.29,1.09,z-.19],[u-.29,1.09,z-.19]],'#374953','#d0b694');
  }
  const z=.65;
  for(const x of [-.41,.41])edge(c,[P(x,.59,z),P(x,0,z)],'#c99c70',1.4);
  V([[-.59,.52,z-.18],[.59,.52,z-.18],[.55,.73,z+.21],[-.55,.73,z+.21]],'#9e7952','#e3bb8b');
  V([[-.37,.55,z-.12],[.37,.55,z-.12],[.35,.71,z+.15],[-.35,.71,z+.15]],'#e2d7ba','#c49874');
  edge(c,[P(0,.551,z-.12),P(0,.712,z+.15)],'#8e795e',1);
  for(const t of p.targets) {
    const spec=bySeat(t.value), mark=P(spec.x,.85,3.1), hot=p.monitor===t.value;
    edge(c,[mark,[t.x,t.top+4]],hot?ink.brass:'#c5b79a',1.15);
    rect(c,t.left+2,t.top+3,t.w,t.h,'#17232b90');
    rect(c,t.left,t.top,t.w,t.h,hot?ink.brass:ink.tile,hot?'#ffe1b0':ink.border);
    txt(c,spec.name,t.x,t.y-6,hot?ink.dark:ink.pale,12,'center',t.w-12,740);
    txt(c,hot?'已选听位':'选择听位',t.x,t.y+10,hot?ink.dark:ink.soft,9.8,'center',t.w-12);
  }
  rect(c,0,0,w,27,'#25363fe8');
  txt(c,'二席接句 · 轮廓与时值',10,14,ink.brass,11);
  txt(c,'3/8 · 同速',w-10,14,ink.pale,10.5,'right');
}
function authored(study,bar,draft) {
  const r=Array.isArray(draft)?draft[bar]:null;
  const head=within(r?.headGate,1,7)?r.headGate:null, gate=within(r?.runGate,1,3)?r.runGate:null;
  const shift=within(r?.shift,-1,1)?r.shift:null;
  const clock=study.startTicks;
  const points=shift!==null && Array.isArray(clock)
    ? clock.slice(1,5).filter(t=>within(t+shift,0,23)).map(t=>t+shift) : [];
  return {head,gate,shift,points,anchor:bySeat(r?.anchor)?.name??null};
}
function timeOnDesk(p,study,view) {
  const play=view.play,ms=play?.elapsedMs;
  if(!play||play.id!==study.id||play.running===false||!Number.isFinite(ms)||
    ms<0||ms>=study.durationMs||!Number.isFinite(study.tickMs)||study.tickMs<=0)return null;
  const t=ms/study.tickMs-p.bar*study.barTicks;
  if(t<0||t>=study.barTicks)return null;
  return {tick:view.reducedMotion?Math.floor(t):t,visual:play.visual===true};
}
function duration(c,x,y,start,end,fill) {
  const a=x(start), b=x(end);rect(c,a,y-4,b-a,8,fill);
  edge(c,[[a,y-6],[a,y+6]],'#eee4c9',1);
  edge(c,[[b,y-5],[b,y+5]],fill,1);
}
function desk(c,p,study,view) {
  const {left:l,right:r,rows}=p.rail,w=p.w,h=p.h;
  const x=t=>l+(r-l)*clamp(t/24,0,1);
  const {head,gate,shift,points,anchor}=authored(study,p.bar,view.draft);
  const cursor=timeOnDesk(p,study,view), written=study.written?.[p.bar];
  rect(c,8,129,w-16,h-138,'#293b45','#a08e79');
  txt(c,'二席谱架 · 第 '+(p.bar+1)+' 小节',14,141,ink.brass,10.5,'left',w*.49);
  txt(c,anchor?'写入跟随：'+anchor:'跟随席尚未写入',w-13,141,ink.soft,9.8,'right',w*.47);
  if(Array.isArray(written))txt(c,'本席写谱 '+written.map(key).join('  '),14,155,ink.pale,10.2,'left',w-27);
  for(const t of [0,8,16,24]) {
    const u=x(t);
    for(const y of rows)edge(c,[[u,y-7],[u,y+7]],ink.grid,1);
    txt(c,String(t),u,297,ink.soft,9.5,'center');
  }
  const desc=[
    ['首音长度',head===null?'未写入':head+' 格',ink.mint],
    ['短群起点',shift===null?'未写入':'第 '+(points[0]??'–')+' 格 · 偏移 '+(shift>0?'+':'')+shift,ink.brass],
    ['每个短音长度',gate===null?'未写入':gate+' 格'+(shift===null?' · 等起点':''),ink.lilac],
  ];
  for(const [i,y] of rows.entries()){
    const [name,measure,col]=desc[i];
    txt(c,name,14,y-16,col,10.7,'left',w*.45);
    txt(c,measure,w-13,y-16,ink.soft,9.7,'right',w*.49);
    edge(c,[[l,y],[r,y]],'#778783',1.15);
  }
  if(head!==null)duration(c,x,rows[0],0,head,ink.mint);
  for(const start of points) {
    const u=x(start),y=rows[1];
    poly(c,[[u,y-6],[u+3.8,y],[u,y+6],[u-3.8,y]],'#334550',ink.brass);
    if(gate!==null&&start+gate<=24)duration(c,x,rows[2],start,start+gate,ink.lilac);
  }
  if(cursor){
    for(const y of rows)edge(c,[[x(cursor.tick),y-8],[x(cursor.tick),y+9]],'#fff3d6',1.35);
  }
  txt(c,cursor?(cursor.visual?'静默时轴':'共用时轴'):'横向按小节内格位 · 只画当前稿',w/2,h-14,ink.soft,9.7,'center',w-28);
}
export function drawClarinetSectionArticulation(c,shape,study,view={}) {
  if(!c||!shape?.available||!study)return shape;
  c.save();room(c,shape);desk(c,shape,study,view);c.restore();return shape;
}
